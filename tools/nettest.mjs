// Plays a match with three players over a real relay and checks that all of them see the same world the whole time.
//
//   tools/build.sh && node tools/nettest.mjs            about a minute; SLIME names the compiler when the relay must be built
//   node tools/nettest.mjs quick                        the same with a shorter match
//   node tools/nettest.mjs turn=2                       with ticks that travel in pairs
//   node tools/nettest.mjs relay=wss://example.org      only that a room opens, fills and plays over a relay that runs elsewhere
//
// The players are the real play.wasm with the real web/net.mjs, without drawing. Between them and the relay sits a wire that is slow,
// unsteady and breaks. The match runs several times faster than life, and so does the clock of the players.
import fs from 'node:fs'
import net from 'node:net'
import path from 'node:path'
import {spawn, execFileSync} from 'node:child_process'
import {room, roomText} from '../web/net.mjs'

process.chdir(path.join(import.meta.dirname, '..'))
const args = process.argv.slice(2), quick = args.includes('quick'), abroad = args.find(a => a.startsWith('relay='))?.slice(6), turn = args.find(a => a.startsWith('turn='))?.slice(5) ?? '1'
const wait = ms => new Promise(r => setTimeout(r, ms))
const programs = {play:fs.readFileSync('build/play.wasm')}
const game = JSON.parse(fs.readFileSync('build/game.json')), wire = fs.readFileSync('packages/wire/src/lib.slime', 'utf8')
const [POOL, TAPE] = ['POOL', 'TAPE'].map(n => +wire.match(new RegExp(`pub const ${n}: usize = (\\d+)`))[1])
const module = new WebAssembly.Module(programs.play)
// Words after each order of the tape; see web/device.mjs and web/host.mjs.
const SIZE = {1:3, 2:6, 3:6, 4:1, 5:7, 6:6, 7:2, 8:3, 9:2, 10:5, 11:5, 12:4, 13:4, 14:2, 15:3, 16:1, 20:5, 21:8, 22:2, 23:1, 24:3, 25:2, 26:5}
const TOLD = {wire:0, trouble:1, room:2, seat:3, phase:4, tick:5, have:6, drifts:7, lead:8, stalled:9, rtt:10, hurry:11, delay:12, playing:13}
const failures = []
const expect = (ok, what) => { if (!ok) { failures.push(what); console.error('  WRONG: ' + what) } }

// ---------------------------------------------------------------- the relay
async function relay(port, pace) {
  const bin = 'build/relay/relay', src = ['packages/relay/src', 'packages/net/src', 'packages/sim/src', 'packages/kit/src'].flatMap(d => fs.readdirSync(d).map(f => path.join(d, f)))
  if (!fs.existsSync(bin) || src.some(f => fs.statSync(f).mtimeMs > fs.statSync(bin).mtimeMs))
    execFileSync(process.env.SLIME ?? 'slime', ['build', 'packages/relay', '--backend', 'native', '--release', '-o', 'build/relay'], {stdio:['ignore', 'ignore', 'inherit']})
  const child = spawn(bin, ['--host', '127.0.0.1', '--port', String(port), '--pace', String(pace), '--turn', turn], {env:{SLIME_GRANT_NET:`127.0.0.1:${port}`, SLIME_GRANT_FS_ROOT:'dist', SLIME_GRANT_FS_RO:'1'}, stdio:['ignore', 'pipe', 'inherit']})
  let gone = null
  child.on('exit', (code, signal) => { gone = signal ?? code })
  await new Promise((yes, no) => { child.stdout.once('data', yes); child.once('exit', () => no(Error('The relay did not start'))) })
  const cpu = () => { const f = fs.readFileSync(`/proc/${child.pid}/stat`, 'utf8').split(') ')[1].split(' '); return (+f[11] + +f[12]) * 10 }
  const stop = async () => { if (gone === null) { child.kill('SIGTERM'); await new Promise(r => { child.once('exit', r); setTimeout(() => { child.kill('SIGKILL') }, 3000).unref() }) } return gone }
  process.once('exit', () => { if (gone === null) child.kill('SIGKILL') })
  return {port, stop, cpu, alive:() => gone === null}
}

/// A wire to the relay that takes `lag` milliseconds each way and up to `shake` more. `cut()` breaks every connection on it.
async function slowWire(to, lag, shake) {
  const pairs = new Set(), told = {up:0, down:0}
  let down = false
  const pass = (from, into, way) => {
    const queue = []       // timers may fire out of order; the bytes must not
    let last = 0
    from.on('data', d => {
      told[way] += d.length
      last = Math.max(last, performance.now() + lag + Math.random() * shake)
      queue.push([last, d])
      setTimeout(() => { while (queue.length && queue[0][0] <= performance.now() + 1) { const [, d] = queue.shift(); if (!into.destroyed) into.write(d) } }, Math.ceil(last - performance.now()))
    })
    from.on('end', () => setTimeout(() => into.end(), lag + shake))
    from.on('error', () => into.destroy())
    from.on('close', () => setTimeout(() => into.destroy(), lag + shake))
  }
  const server = net.createServer(a => {
    if (down) { a.destroy(); return }
    const b = net.connect(to, '127.0.0.1'), pair = [a, b]
    a.setNoDelay(true); b.setNoDelay(true)
    pairs.add(pair)
    a.on('close', () => pairs.delete(pair))
    pass(a, b, 'up'); pass(b, a, 'down')
  })
  await new Promise(r => server.listen(0, '127.0.0.1', r))
  return {told, port:server.address().port, cut(ms) { down = true; for (const p of pairs) p.forEach(s => s.destroy()); setTimeout(() => { down = false }, ms) }, close() { for (const p of pairs) p.forEach(s => s.destroy()); server.close() }}
}

// ---------------------------------------------------------------- a player
class Player {
  constructor(name, address, pace, boxes = {}) {
    this.name = name; this.pace = pace; this.sums = new Map(); this.stalls = 0; this.frames = 0; this.busy = 0
    for (const b of ['sessionStorage', 'localStorage']) { const m = new Map(); boxes[b] ??= {getItem:k => m.get(k) ?? null, setItem:(k, v) => m.set(k, v), removeItem:k => m.delete(k)} }
    this.boxes = boxes
    const x = this.x = new WebAssembly.Instance(module).exports
    const slice = n => { const at = x.__slime_bump_alloc(n * 4, 16), ref = x.__slime_bump_alloc(8, 8); new Uint32Array(x.memory.buffer, ref, 2).set([at, n]); return {at, n} }
    this.state = x.__slime_bump_alloc(game.cpu_size_bytes + (4 << 20), 16)       // room to spare: see tools/bundle.mjs
    this.keys = slice(1024); this.post = slice(65536); this.inbox = []
    x.boot(this.state, slice(16).at, 0, 1 + name.length)
    const href = `http://127.0.0.1/?relay=${encodeURIComponent(address)}`
    this.net = room({deliver:w => this.inbox.push(w), page:{href, search:new URL(href).search, protocol:'http:', origin:'http://127.0.0.1'}, program:id => programs[id], boxes})
    this.last = performance.now()
    this.clock = setInterval(() => this.frame(), pace > 1 ? 7 : 1000 / 60)
  }
  told(what) { return this.x.told(this.state, TOLD[what]) }
  press(what, a = 0, b = 0) { this.x.press(this.state, what, a, b) }
  give(kind, x, y, a = 0, target = -1) { this.x.give(this.state, kind, a, target, x, y) }
  frame() {
    const now = performance.now(), dt = Math.min(.1, (now - this.last) / 1000 * this.pace), b = this.x.memory.buffer
    this.last = now
    const k = new Float32Array(b, this.keys.at, 1024), p = new Uint32Array(b, this.post.at, this.post.n)
    k.fill(0, 0, 16)
    k[0] = dt; k[1] = 640; k[2] = 360; k[3] = 1; k[8] = 1; k[10] = this.net.state()
    let n = 0
    while (this.inbox.length && n + this.inbox[0].length + 1 <= p.length) { const m = this.inbox.shift(); p[n] = m.length; p.set(m, n + 1); n += m.length + 1 }
    this.x.frame(this.state, this.keys.at, 1024, this.post.at, n)
    const buffer = this.x.memory.buffer, tape = new Uint32Array(buffer, this.state + POOL * 4, TAPE), [, end] = new Int32Array(buffer, this.state + (POOL + TAPE) * 4, 3)
    for (let i = 0; i < end;) {
      const op = tape[i]
      if (!SIZE[op]) throw Error(`The tape has an order ${op} this test does not know; add it to SIZE`)
      if (op === 22) this.net.send(new Uint8Array(buffer, this.state + tape[i + 1] * 4, tape[i + 2] * 4))
      if (op === 25) { const what = tape[i + 1], a = tape[i + 2] | 0; if (what === 2 || what === 3) this.net.join(a, what === 3); if (what === 4) this.net.leave() }
      i += 1 + SIZE[op]
    }
    this.frames++
    if (this.told('playing')) { if (this.told('tick') < this.tick) this.sums.clear()       // another match, or the same from the start
      this.tick = this.told('tick'); this.sums.set(this.tick, this.x.hash_now(this.state) >>> 0); if (this.told('stalled') > 0) this.stalls++ }
    this.busy += performance.now() - now
  }
  async until(what, ok, seconds = 10) { const end = performance.now() + seconds * 1000; while (!ok(this)) { if (performance.now() > end) { expect(false, `${this.name}: ${what} did not happen in ${seconds} s (${Object.keys(TOLD).map(k => k + ' ' + this.told(k)).join(', ')})`); return false } await wait(15) } return true }
  close() { clearInterval(this.clock); this.net.quit(); }
}
const M = {host:1, join:2, leave:3, sit:4, champ:5, ready:6, bot:7, start:8, again:9, alone:10}
/// Compares every tick two players have both seen. Returns how many.
function agree(a, b) { let n = 0, bad = null
  for (const [t, v] of a.sums) if (b.sums.has(t)) { n++; if (b.sums.get(t) !== v && (bad === null || t < bad)) bad = t }
  expect(bad === null, `${a.name} and ${b.name} see different worlds from tick ${bad} on`)
  return n }

/// Opens a room, brings everyone in and starts. Everyone waits until the match runs.
async function gather(people) {
  const [first, ...rest] = people
  first.press(M.host)
  await first.until('a room', p => p.told('wire') === 2 && p.told('room') > 0)
  const code = first.told('room')
  for (const p of rest) p.press(M.join, code)
  for (const p of rest) await p.until('coming in', q => q.told('wire') === 2 && q.told('room') === code)
  rest[0].press(M.sit, 5)
  await rest[0].until('the other side', p => p.told('seat') === 5)
  people.forEach((p, i) => p.press(M.champ, p.told('seat'), i))
  await wait(150)
  rest.forEach(p => p.press(M.ready, 1))
  first.press(M.bot, -1, 2)
  await wait(300)
  first.press(M.start)
  for (const p of people) await p.until('the match', q => q.told('playing') === 1 && q.told('tick') > 0)
  return code
}
/// Everyone gives orders now and then: mostly walking, sometimes something else, sometimes nonsense.
function fiddle(people) { const t = setInterval(() => { for (const p of people) if (Math.random() < .3) { const r = Math.random(), at = [Math.random() * 176 - 8, Math.random() * 176 - 8]
  if (r < .75) p.give(1, ...at); else if (r < .9) p.give(5, ...at, Math.floor(Math.random() * 7), Math.floor(Math.random() * 40) - 1); else p.give(Math.floor(Math.random() * 20), at[0] * 1e5, NaN, Math.floor(Math.random() * 1000) - 500, Math.floor(Math.random() * 1e9)) } }, 40); return () => clearInterval(t) }

// ---------------------------------------------------------------- hostile visitors
async function hostile(port, code, seconds) {
  const random = n => crypto.getRandomValues(new Uint8Array(n)), end = performance.now() + seconds * 1000
  let sent = 0, opened = 0
  const raw = what => new Promise(done => { const s = net.connect(port, '127.0.0.1', () => { s.write(what); sent++ }); s.on('error', () => {}); s.on('close', done); s.on('data', () => {}); setTimeout(() => s.destroy(), 400) })
  const socket = inside => new Promise(done => { const s = new WebSocket(`ws://127.0.0.1:${port}/ws`); s.binaryType = 'arraybuffer'; s.onopen = async () => { opened++; await inside(s).catch(() => {}); s.close() }; s.onclose = done; s.onerror = done })
  const hello = (build, room) => { const b = new DataView(new ArrayBuffer(26)); b.setUint8(0, 1); b.setUint8(1, 1); [build, 9, 9, 0, 0, room].forEach((v, i) => b.setUint32(2 + 4 * i, v, true)); return b.buffer }
  while (performance.now() < end) await Promise.all([
    raw(random(300)), raw('GET / HTTP/1.1\r\n' + 'X: y\r\n'.repeat(3000)), raw('GET /../../etc/passwd HTTP/1.1\r\n\r\n'), raw('POST /ws HTTP/1.1\r\nContent-Length: 99999999\r\n\r\n'),
    raw('GET /ws HTTP/1.1\r\nHost: a\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: AAAAAAAAAAAAAAAAAAAAAA==\r\n\r\n' + String.fromCharCode(...random(500))),
    socket(async s => { for (let i = 0; i < 40; i++) { s.send(random(1 + Math.random() * 200)); sent++ } await wait(50) }),
    socket(async s => { s.send(hello(1, code)); await wait(50) }),
    // a member of a room of its own that says everything it can, wrongly
    socket(async s => { s.send(hello(77, 0)); await wait(30); for (let i = 0; i < 300; i++) { const b = random(1 + Math.random() * 60); b[0] = 1 + i % 18; s.send(b); sent++ } await wait(50) }),
    socket(async s => { s.send(new Uint8Array(100000)); await wait(100) }),
  ])
  return {sent, opened}
}

// ---------------------------------------------------------------- the evening
const began = performance.now()
let checks = 0
if (abroad) {
  const people = ['Ash', 'Birch'].map(n => new Player(n, abroad, 1))
  const code = await gather(people), stop = fiddle(people)
  await wait(8000)
  stop()
  checks += agree(...people)
  console.log(`Room ${roomText(code)} at ${abroad}: ${people.map(p => `${p.name} at tick ${p.told('tick')}, ${p.told('rtt')} ms there and back, orders after ${p.told('delay')} ms`).join('; ')}`)
  people.forEach(p => p.press(M.leave)); await wait(200); people.forEach(p => p.close())
} else {
  const PACE = 4, LIFE = quick ? 60 : 150
  const base = 20000 + process.pid % 20000
  // 1. several minutes of match over bad wires
  const server = await relay(base, PACE)
  const wires = [await slowWire(base, 1, 1), await slowWire(base, 10, 6), await slowWire(base, 20, 12)]
  const at = i => `ws://127.0.0.1:${wires[i].port}`
  const people = ['Ash', 'Birch', 'Cedar'].map((n, i) => new Player(n, at(i), PACE))
  const [ash, birch, cedar] = people
  const code = await gather(people)
  const start = performance.now(), cpu = server.cpu(), life = () => (performance.now() - start) / 1000 * PACE
  const stop = fiddle(people), later = async t => { while (life() < t) await wait(20) }
  await later(LIFE * .2)
  // 2. a short break: the same page comes back by itself and nobody takes over
  wires[2].cut(300)
  await cedar.until('noticing the break', p => p.told('wire') === 1)
  await cedar.until('coming back', p => p.told('wire') === 2 && p.told('hurry') === 0 && p.told('have') - p.told('tick') < 12)
  const back = life()
  await later(LIFE * .4)
  // 3. a page that is closed for a while, and the link opened in a new tab: a bot plays meanwhile, then the match is played back
  const kept = {localStorage:birch.boxes.localStorage}, sums = birch.sums
  birch.close()
  await wait(3200)
  const again = people[1] = new Player('Birch', at(1), PACE, kept), t0 = performance.now()
  again.press(M.join, code)
  await again.until('the seat back', p => p.told('seat') === 5 && p.told('playing') === 1)
  await again.until('catching up', p => p.told('have') > 0 && p.told('have') - p.told('tick') < 12 && p.told('tick') > 100, 15)
  const caught = {ms:performance.now() - t0, ticks:again.told('tick')}
  expect(agree({name:'Birch before', sums}, ash) > 100, 'Birch and Ash had ticks in common')
  // 4. strangers do their worst while the match goes on
  const bad = await hostile(base, code, quick ? 2 : 4)
  expect(server.alive(), 'the relay lived through hostile visitors')
  await later(LIFE)
  stop()
  const lived = life(), used = server.cpu() - cpu
  await wait(400)
  checks += agree(ash, again) + agree(ash, cedar) + agree(again, cedar)
  for (const p of people) { expect(p.told('drifts') === 0, `${p.name} never drifted`); expect(p.told('tick') > LIFE * 30 - 60, `${p.name} kept up (tick ${p.told('tick')} of ${Math.round(lived * 30)})`) }
  console.log(`${Math.round(lived)} s of match in ${Math.round(lived / PACE)} s, room ${roomText(code)}, ${checks} equal sums of the world at ticks two players both showed`)
  people.forEach((p, i) => console.log(`  ${p.name}: tick ${p.told('tick')}, cushion ${p.told('lead') / 100} ticks, frames without news ${(p.stalls / p.frames * 100).toFixed(1)}%, ${(p.busy / p.frames).toFixed(2)} ms a frame, ${((wires[i].told.down + wires[i].told.up) / lived / 1024).toFixed(2)} KB for a second of match`))
  console.log(`  a break of 0.3 s healed by itself; a page opened again had its seat and was up to date (${caught.ticks} ticks) after ${(caught.ms / 1000).toFixed(1)} s`)
  console.log(`  ${bad.sent} hostile messages over ${bad.opened} sockets; the relay used ${(used / (lived / PACE) / 10).toFixed(1)}% of one core`)
  // 5. leaving: the others go on, and an empty room lets everyone go
  cedar.press(M.leave)
  await cedar.until('leaving', p => p.told('wire') === 0)
  await wait(300)
  expect(ash.told('wire') === 2 && ash.told('playing') === 1, 'the others play on')
  people.forEach(p => p.close())
  wires.forEach(w => w.close())
  expect(await server.stop() === 0, 'the relay closed when asked')

  // 6. at the pace of life: how long an order takes
  const calm = await relay(base + 1, 1)
  await Promise.all((quick ? [[20, 5]] : [[0, 0], [20, 5], [50, 15]]).map(async ([lag, shake]) => {
    const wires = [await slowWire(base + 1, lag, shake), await slowWire(base + 1, lag, shake)], two = wires.map((w, i) => new Player(['Ash', 'Birch'][i], `ws://127.0.0.1:${w.port}`, 1))
    await gather(two)
    await wait(1500)
    const took = []
    for (let i = 0; i < 25; i++) { two[1].give(1, 20 + i, 30); await wait(150 + Math.random() * 40); took.push(two[1].told('delay')) }
    took.sort((a, b) => a - b)
    checks += agree(...two)
    console.log(`  ${lag}-${lag + shake} ms each way: an order is carried out after ${took[12]} ms (nine in ten within ${took[22]}), round trip ${two[1].told('rtt')} ms, cushion ${two[1].told('lead') / 100} ticks, frames without news ${(two[1].stalls / two[1].frames * 100).toFixed(1)}%`)
    expect(took[12] < lag * 2 + shake + 110 && took[12] >= lag * 2, 'orders are carried out soon')
    two.forEach(p => p.close()); wires.forEach(w => w.close())
  }))
  // 7. the page itself
  const page = await fetch(`http://127.0.0.1:${base + 1}/`), body = Buffer.from(await page.arrayBuffer())
  expect(page.status === 200 && body.equals(fs.readFileSync('dist/index.html')), 'the relay serves dist/index.html as it is')
  expect((await fetch(page.url, {headers:{'If-None-Match':page.headers.get('etag')}})).status === 304, 'a browser that has it already is told so')
  expect((await fetch(`http://127.0.0.1:${base + 1}/play.wasm`)).status === 404, 'and nothing else')
  await calm.stop()
}
console.log(`${failures.length ? failures.length + ' things went wrong' : 'All well'}, ${((performance.now() - began) / 1000).toFixed(0)} s`)
process.exit(failures.length ? 1 : 0)
