// Nobody can hear in a terminal, so this measures and draws sound. Build first (tools/build.sh), then:
//   node tools/listen.mjs bank                    makes every sound, prints how long, how big and what looks wrong
//   node tools/listen.mjs table 64..95            numbers for some of them
//   node tools/listen.mjs sheet NAME what...      shots/NAME.png with a spectrogram and the waveform of each
//   node tools/listen.mjs wav what...             shots/WHAT.wav
//   node tools/listen.mjs music calm 60           a minute of the soundtrack in that mood: shots/music-calm.wav and .png
//   node tools/listen.mjs story                   a match in four minutes, with fights and all: shots/story.wav and .png
//   node tools/listen.mjs match 4 300 60 [seed]   what champion 4 hears from minute 5 on, for a minute, in a match of bots
//   node tools/listen.mjs page                    opens dist/index.html in a browser, touches it, and measures what comes out
//   node tools/listen.mjs tune                    is the orchestra in tune, in hundredths of a half tone
//   node tools/listen.mjs speed                   how much of a core the desk takes, quiet, busy, and with five minutes of nonsense
// `what` is a number, a range 64..69, a name from packages/audio/src/names.slime without N_, or champ:3
import fs from 'node:fs'
import crypto from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {createRequire} from 'node:module'
import {wav, measure, loudness, spectrum, paint, Picture} from './ears.mjs'

const source = fs.readFileSync('packages/audio/src/names.slime', 'utf8'), number = {}, name = {}
for (const [, k, v] of source.matchAll(/pub const N_([A-Z_0-9]+): i32 = (\d+)/g)) { number[k] = +v; if (+v >= 16) name[v] = k }
const champs = ['KESSA', 'MOSSGAR', 'YSMERE', 'VEYRA', 'KINDLE', 'THIMBLE', 'AZHUR', 'TOCK', 'HALVARD', 'OOLO', 'SOLENNE', 'VANDA', 'MURMUR'], acts = 'SWING STRIKE CAST-Q CAST-W CAST-E CAST-R LAND-Q LAND-W LAND-E LAND-R MORE-0 MORE-1 MORE-2 MORE-3 CALL FALL'.split(' ')
const beasts = ['GRUMBLE', 'EMBERBACK', 'WISP', 'REEDSTALKER', 'WYRM', 'HOLLOWHORN'], deeds = ['STRIKE', 'POWER', 'DIES', 'WAKES'], magics = ['EMBER', 'FROST', 'STORM', 'WILD', 'ASTRAL', 'SHADE']
const PLAYERS = {}; for (const [, k, v] of fs.readFileSync('packages/audio/src/orchestra.slime', 'utf8').matchAll(/pub const ([A-Z_]+): i32 = (4\d\d)/g)) PLAYERS[k] = +v
export function label(k) {
  if (k >= number.CHAMPIONS && k < number.CHAMPIONS + 160) return champs[k - 200 >> 4] + ' ' + acts[(k - 200) % 16]
  if (k >= number.LATER && k < number.LATER + 48) return champs[10 + (k - number.LATER >> 4)] + ' ' + acts[(k - number.LATER) % 16]
  if (k >= number.LANDS && k < number.LANDS + 8) return ['CROWN', 'PALE'][k - number.LANDS >> 2] + ' ' + ['LAKE', 'AIR', 'LAKE-NOW-AND-THEN', 'AIR-NOW-AND-THEN'][(k - number.LANDS) % 4]
  if (k >= number.BEASTS && k < number.BEASTS + 24) return beasts[k - 112 >> 2] + ' ' + deeds[(k - 112) % 4]
  for (const [base, words] of [[number.HIT_OF, magics], [number.PRIME, magics], [number.SURGE, magics]]) if (k >= base && k < base + 6) return name[base] + ' ' + words[k - base]
  for (const [w, base] of Object.entries(PLAYERS).reverse()) if (k >= base) return w + (k > base || k < 488 ? ' ' + (k - base) : '')
  let b = k; while (b > 0 && !name[b]) b--
  return name[b] + (b < k ? '+' + (k - b) : '')
}
export function kinds(words) {
  return words.flatMap(w => { let m
    if (m = w.match(/^champ:(\d)$/)) return Array.from({length:16}, (_, i) => 200 + m[1] * 16 + i)
    if (m = w.match(/^(\d+)\.\.(\d+)$/)) return Array.from({length:m[2] - m[1] + 1}, (_, i) => +m[1] + i)
    if (/^\d+$/.test(w)) return [+w]
    if (number[w.toUpperCase()] === undefined) throw Error('No sound called ' + w)
    return [number[w.toUpperCase()]] })
}
export async function speaker() {
  const {instance:{exports:x}} = await WebAssembly.instantiate(fs.readFileSync('build/speaker.wasm'))
  const slice = (count, Type) => { const at = x.__slime_bump_alloc(count * Type.BYTES_PER_ELEMENT, 16), ref = x.__slime_bump_alloc(8, 8); new Uint32Array(x.memory.buffer, ref, 2).set([at, count]); return {at, ref, count, get data() { return new Type(x.memory.buffer, at, count) }} }
  const want = slice(3, Int32Array); x.needs(want.ref)
  const needs = [...want.data], list = slice(5120, Int32Array), out = slice(needs[2], Uint32Array), told = slice(5, Int32Array)
  const jobs = [...list.data.slice(0, x.jobs(list.ref))]
  return {x, slice, jobs, needs,
    raw(job) { x.bake(job, out.ref, told.ref); return {told:[...told.data], words:new Uint8Array(x.memory.buffer, out.at, told.data[0] * 4)} },
    /// Makes one sound and unpacks it to 44100 a second, two sides.
    bake(job) {
      const began = performance.now(); x.bake(job, out.ref, told.ref)
      const took = performance.now() - began, [words, n, sides, step, back] = told.data, pcm = new Int16Array(x.memory.buffer, out.at, words * 2), l = new Float32Array(n * step), r = new Float32Array(n * step)
      for (let i = 0; i < n * step; i++) { const u = i / step, k = Math.floor(u), t = u - k, j = k + 1 < n ? k + 1 : back < 0 ? k : back; l[i] = (pcm[k * sides] * (1 - t) + pcm[j * sides] * t) / 32700; r[i] = (pcm[k * sides + sides - 1] * (1 - t) + pcm[j * sides + sides - 1] * t) / 32700 }
      return {l, r, sides, step, back:back * step, bytes:words * 4, took}
    }}
}
/// The desk with the given sounds on its shelf. What was made is kept in build/ for as long as nothing that makes it changes.
export async function desk(want = () => true, rate = 48000) {
  const s = await speaker(), {x} = s, dir = 'packages/audio/src', sha = crypto.createHash('sha1')
  for (const f of fs.readdirSync(dir).sort()) if (!/^(desk|hall|score|sheet|names|lib)\.slime$/.test(f)) sha.update(fs.readFileSync(`${dir}/${f}`))
  const file = `build/bank-${sha.digest('hex').slice(0, 12)}`, known = {}
  if (fs.existsSync(file)) { const b = fs.readFileSync(file), head = b.readUInt32LE(0); Object.assign(known, JSON.parse(b.subarray(4, 4 + head))); known.data = new Uint8Array(b.buffer, b.byteOffset + 4 + head + (-(4 + head) & 3)) }
  const [size, room] = s.needs, state = x.__slime_bump_alloc(size, 16), pcm = x.__slime_bump_alloc(room * 4, 16), told = s.slice(5, Int32Array), l = s.slice(128, Float32Array), r = s.slice(128, Float32Array), eight = s.slice(8, Float32Array)
  const raw = []; let at = 0
  x.open(state, rate, 7)
  for (const job of s.jobs.filter(j => want(j >> 3))) {
    let t, words
    if (known[job]) { t = known[job].t; words = new Uint8Array(known.data.buffer, known.data.byteOffset + known[job].at, t[0] * 4) } else { const b = s.raw(job); t = b.told; words = b.words }
    raw.push([job, t, Uint8Array.from(words)])
    new Uint8Array(x.memory.buffer, pcm + at * 4, t[0] * 4).set(words); told.data.set(t); x.shelve(state, job, at, told.at, 5); at += t[0]
  }
  if (raw.some(([job]) => !known[job])) {
    const all = new Map(Object.keys(known).filter(k => k !== 'data').map(k => [+k, [+k, known[k].t, new Uint8Array(known.data.buffer, known.data.byteOffset + known[k].at, known[k].t[0] * 4)]])); for (const e of raw) all.set(e[0], e)
    const head = {}; let p = 0; for (const [job, t] of all.values()) { head[job] = {t, at:p}; p += t[0] * 4 }
    const h = Buffer.from(JSON.stringify(head)), n = Buffer.alloc(4); n.writeUInt32LE(h.length)
    for (const f of fs.readdirSync('build')) if (f.startsWith('bank-')) fs.rmSync('build/' + f)
    fs.writeFileSync(file, Buffer.concat([n, h, Buffer.alloc(-(4 + h.length) & 3), ...[...all.values()].map(e => e[2])]))
  }
  return {rate, words:at,
    ask(kind, gain = 1, pan = 0, pitch = 1, extra = 0) { x.ask(state, kind, gain, pan, pitch, extra) },
    mood(m) { eight.data.set(m); x.mood(state, eight.at, 8) },
    look() { x.look(state, eight.ref); const [scene, bars, voices, peak, held] = eight.data; return {scene, bars, voices, peak, held} },
    /// `each` is called with the time, `often` times a second.
    run(seconds, each, often = 10) {
      const blocks = Math.floor(seconds * rate / 128), a = new Float32Array(blocks * 128), b = new Float32Array(blocks * 128), every = Math.round(rate / 128 / often)
      let took = 0
      for (let i = 0; i < blocks; i++) {
        if (each && i % every === 0) each(i * 128 / rate, this)
        const began = performance.now(); x.render(state, pcm, at, l.ref, r.ref); took += performance.now() - began
        a.set(l.data, i * 128); b.set(r.data, i * 128)
      }
      return {l:a, r:b, core:took / (seconds * 1000)}
    }}
}
/// The mood of a match, as packages/view/src/ear.slime would send it.
export const moods = {menu:[0, 0, 0, 0, 1, 0, 0, 0], choose:[1, 0, 0, 0, 1, 0, 0, 0], calm:[2, 0, 0, 0, 1, 0, 0, 0], stir:[2, 0, .45, 0, 1, 0, 0, 0], war:[2, 0, 1, 0, 1, 0, 0, 0], wyrm:[2, 0, .2, 0, 1, 0, 0, 1], hollow:[2, 0, .2, 0, 1, 0, 0, 2],
  leyfall:[2, 0, 0, 1, 1, 0, 0, 0], 'leyfall-war':[2, 0, 1, 1, 1, 0, 0, 0], dead:[2, 0, .3, 0, 0, 1, 0, 0], won:[3, 0, 0, 0, 1, 0, 1, 0], lost:[3, 0, 0, 0, 1, 0, -1, 0]}
/// A long stretch, a strip of twenty seconds a line, with its loudness.
function strips(file, l, r, rate, marks = []) {
  const per = 20, lines = Math.ceil(l.length / rate / per), w = 1200, h = 120, pic = new Picture(w + 16, lines * (h + 16) + 8)
  for (let i = 0; i < lines; i++) { const a = i * per * rate, b = Math.min(l.length, a + per * rate), x = l.subarray(a, b), y = r.subarray(a, b)
    pic.text(`${i * per}S ${loudness(x, y, rate, 3).most.toFixed(0)}LU ${marks.filter(([t]) => t >= i * per && t < (i + 1) * per).map(([t, s]) => `${s} ${t.toFixed(0)}`).join('  ')}`, 8, 6 + i * (h + 16))
    paint(pic, 8, 16 + i * (h + 16), w, h, x, y, rate, {seconds:per, top:-24}) }
  pic.save(file)
}
const say = (k, m, s) => `${String(k).padStart(3)} ${label(k).padEnd(20)} ${m.loud.toFixed(1).padStart(6)} LU ${m.peak.toFixed(1).padStart(6)} dB  laptop ${m.small.toFixed(0).padStart(3)}  crest ${m.crest.toFixed(0).padStart(2)}  attack ${String(m.attack).padStart(4)} ms  ${m.sounding.toFixed(2)}/${m.seconds.toFixed(2)} s  ${m.bright.toFixed(0).padStart(5)} Hz  low ${(m.low * 100).toFixed(0).padStart(3)}%  high ${(m.high * 100).toFixed(0).padStart(3)}%  wide ${m.wide.toFixed(2)}  ${s.sides === 2 ? 'st' : 'mo'}/${s.step} ${(s.bytes / 1024).toFixed(0).padStart(4)}k ${s.took.toFixed(0)} ms`
/// A held sound has to go on where it ends as if nothing had happened.
function seam(b) {
  if (b.back < 0) return 0
  let typical = 0; const n = b.l.length; for (let i = b.back + 1; i < n; i++) typical = Math.max(typical, Math.abs(b.l[i] - b.l[i - 1]))
  return Math.abs(b.l[b.back] - b.l[n - 1]) / typical
}
function wrong(m, b) {
  if (b.back >= 0) return seam(b) > 1.2 ? ['the seam clicks'] : []
  const w = []
  if (m.start > .004) w.push('clicks at the start'); if (m.end > .004) w.push('is cut off'); if (m.dc > .002) w.push('dc'); if (m.peak > -.05) w.push('clips')
  if (!Number.isFinite(m.loud) || m.loud < -60) w.push('silent'); if (m.seconds - m.sounding > .8) w.push('long quiet end'); if (m.small < -9) w.push('gone on a laptop')
  return w
}
if (process.argv[1]?.endsWith('listen.mjs')) {
  const [verb, ...rest] = process.argv.slice(2), s = await speaker()
  if (verb === 'music') {
    const [which = 'menu', seconds = 40] = rest, d = await desk(k => k >= 400, 48000)
    d.ask(number.MUSIC_LEVEL, 1)
    for (const name of which === 'all' ? Object.keys(moods) : which.split(',')) {
      const q = which === 'all' || which.includes(',') ? await desk(k => k >= 400, 48000) : d, marks = []; let was = -1, most = 0
      q.ask(number.MUSIC_LEVEL, .6); q.mood(moods[name])
      const {l, r, core} = q.run(+seconds, t => { const k = q.look(); most = Math.max(most, k.voices); if (k.scene !== was) marks.push([t, 'SCENE ' + (was = k.scene)]) })
      const m = measure(l, r, 48000), loud = loudness(l, r, 48000, 3)
      console.log(`${name.padEnd(12)} ${loud.whole.toFixed(1)} LU overall, ${loud.most.toFixed(1)} at most, peak ${m.peak.toFixed(1)} dB, crest ${m.crest.toFixed(0)}, ${m.bright.toFixed(0)} Hz, low ${(m.low * 100).toFixed(0)}%, small ${m.small.toFixed(1)}, wide ${m.wide.toFixed(2)}, ${most} voices, ${(core * 100).toFixed(1)}% of a core`)
      wav(`shots/music-${name}.wav`, l, r, 48000); strips(`shots/music-${name}.png`, l, r, 48000, marks)
    }
  } else if (verb === 'story') {
    const acts = [['menu', 12], ['choose', 14], ['calm', 40], ['stir', 18], ['war', 26], ['calm', 34], ['wyrm', 22], ['war', 14], ['dead', 12], ['leyfall', 26], ['leyfall-war', 26], ['won', 18]], total = acts.reduce((a, b) => a + b[1], 0), out = []
    for (const part of ['music', 'effects', 'both']) {
      const d = await desk(), marks = []; let seed = 5, when = 0, act = -1, until = 0, was = -1, most = 0
      const luck = () => (seed = seed * 16807 % 2147483647) / 2147483647, one = a => a[luck() * a.length | 0], due = {}
      d.ask(number.MUSIC_LEVEL, part === 'effects' ? 0 : .6); d.ask(number.EFFECTS_LEVEL, part === 'music' ? 0 : .8)
      const every = (t, name, gap, f) => { due[name] ??= t + gap * luck(); if (t >= due[name]) { due[name] = t + gap * (.5 + luck()); f() } }
      const {l, r, core} = d.run(total, t => {
        if (t >= until) { act++; d.mood(moods[acts[act][0]]); until += acts[act][1]; if (acts[act][0] === 'calm') d.ask(number.PLACE, .5, .6, 0, 0); if (acts[act][0] === 'dead') d.ask(number.YOU_FELL); if (acts[act][0] === 'won') d.ask(number.WON); if (acts[act][0] === 'leyfall') { d.ask(number.LEYFALL); d.ask(number.WEATHER, 0, 1, .4, 0) } }
        const name = acts[act][0], k = d.look(); most = Math.max(most, k.voices); if (k.scene !== was) marks.push([t, `${name} ${was = k.scene}`])
        const far = () => luck() * .6, pan = () => luck() * 1.4 - .7
        if (/calm|stir|war|wyrm|leyfall/.test(name)) { every(t, 'minion', .35, () => d.ask(one([96, 97, 97, 101]), .5, pan(), 1, far())); every(t, 'gold', 6, () => d.ask(40)); every(t, 'attack', name === 'calm' ? 2.5 : .5, () => { const c = luck() * 10 | 0; d.ask(200 + c * 16, .8, pan(), 1, far()); d.ask(201 + c * 16, .8, pan(), 1, far()) }) }
        if (/stir|war|wyrm/.test(name)) { const w = /war/.test(name) ? .7 : 2; every(t, 'cast', w, () => { const c = luck() * 10 | 0, q = luck() * 3.4 | 0; d.ask(202 + c * 16 + q, .9, pan(), 1, far()) }); every(t, 'land', w, () => { const c = luck() * 10 | 0, q = luck() * 3.4 | 0; d.ask(206 + c * 16 + q, .9, pan(), 1, far()); d.ask(72 + (luck() * 6 | 0), .8, pan(), 1, far()) }) }
        if (/war/.test(name)) { every(t, 'surge', 5, () => d.ask(88 + (luck() * 6 | 0), 1, pan(), 1, far() * .5)); every(t, 'felled', 9, () => d.ask(141)) }
        if (name === 'wyrm') every(t, 'wyrm', 4, () => d.ask(one([128, 129]), .9, pan(), 1, .2))
      })
      const m = measure(l, r, 48000), loud = loudness(l, r, 48000, 3)
      console.log(`${part.padEnd(8)} ${loud.whole.toFixed(1)} LU overall, ${loud.most.toFixed(1)} at most, peak ${m.peak.toFixed(1)} dB, ${most} voices, ${(core * 100).toFixed(1)}% of a core`)
      out.push({l, r}); if (part === 'both') { wav('shots/story.wav', l, r, 48000); strips('shots/story.png', l, r, 48000, marks) }
    }
    let t = 0; for (const [name, long] of acts) { console.log(name.padEnd(12), ...out.map(({l, r}, i) => ['music', 'effects', 'both'][i] + ' ' + loudness(l.subarray(t * 48000, (t + long) * 48000), r.subarray(t * 48000, (t + long) * 48000), 48000).whole.toFixed(1).padStart(6))); t += long }
  } else if (verb === 'match') {
    const [champ = 4, from = 300, long = 60, seed = 3] = rest.map(Number), slime = process.env.SLIME ?? 'slime'
    execFileSync(slime, ['build', 'tools/rehearse', '--offline', '--lib', '--target', 'web', '--release', '--opt', 'speed', '--host-allocator', '--out', 'build'], {stdio:'ignore'})
    const size = JSON.parse(execFileSync(slime, ['inspect', 'layout', 'tools/rehearse', '--type', 'Stand', '--target', 'web', '--json'])), wire = fs.readFileSync('packages/wire/src/lib.slime', 'utf8'), wide = n => +wire.match(new RegExp(`pub const ${n}: usize = (\\d+)`))[1]
    // A megabyte more: rows of bytes take four times what the compiler says (see tools/bundle.mjs).
    const {instance:{exports:x}} = await WebAssembly.instantiate(fs.readFileSync('build/rehearse.wasm')), stand = x.__slime_bump_alloc(size.cpu_size_bytes + (1 << 20), 16), tape = stand + wide('POOL') * 4, end = tape + wide('TAPE') * 4
    x.open(stand, seed, 0, champ)
    for (let t = 0; t < from * 30; t++) x.tick(stand, t > from * 30 - 60 ? 1 : 0)
    const d = await desk(), marks = [], count = {}, loudest = {}; let was = -1, most = 0, orders = 0, ticks = 0, feel = [], hold = []
    d.ask(number.MUSIC_LEVEL, .6); d.ask(number.EFFECTS_LEVEL, .8)
    const {l, r, core} = d.run(long, t => {
      while (ticks < t * 30) { ticks++; x.tick(stand, 1)
        const n = new Int32Array(x.memory.buffer, end, 2)[1], w = new Int32Array(x.memory.buffer, tape, n), f = new Float32Array(x.memory.buffer, tape, n)
        for (let i = 0; i < n;) if (w[i] === 20) { const k = w[i + 1]; d.ask(k, f[i + 2], f[i + 3], f[i + 4], f[i + 5]); if (k > 6) { orders++; count[k] = (count[k] ?? 0) + 1; loudest[k] = Math.max(loudest[k] ?? 0, f[i + 2]) } i += 6 } else if (w[i] === 21) { d.mood(feel = [...f.subarray(i + 1, i + 9)]); i += 9 } else throw Error('Order ' + w[i] + ' in a match without pictures') }
      const k = d.look(); hold.push(k.held); most = Math.max(most, k.voices); if (k.scene !== was) marks.push([t, `SCENE ${was = k.scene} ${feel[2]?.toFixed(1)}`])
    }, 40)
    const m = measure(l, r, 48000), loud = loudness(l, r, 48000, 3)
    console.log(Object.keys(count).sort((a, b) => count[b] - count[a]).map(k => `${label(+k)} ${count[k]} (${loudest[k].toFixed(2)})`).join(', '))
    console.log(`${(orders / long).toFixed(1)} sounds a second; ${loud.whole.toFixed(1)} LU overall, ${loud.most.toFixed(1)} at most, the limiter at work ${(hold.filter(h => h > .02).length / hold.length * 100).toFixed(0)}% of the time and at most by ${(-20 * Math.log10(1 - Math.max(...hold))).toFixed(1)} dB, ${most} voices, ${(core * 100).toFixed(1)}% of a core; ${marks.map(([t, s]) => t.toFixed(0) + ' ' + s).join(', ')}`)
    wav(`shots/match-${champ}-${from}.wav`, l, r, 48000); strips(`shots/match-${champ}-${from}.png`, l, r, 48000, marks)
  } else if (verb === 'page') {
    const {chromium} = createRequire(import.meta.url)('playwright'), browser = await chromium.launch({args:['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']})
    try {
      const page = await browser.newPage({viewport:{width:640, height:360}}); page.on('console', m => /error|warn/.test(m.type()) && !/GPU stall/.test(m.text()) && console.log('  page:', m.text().slice(0, 200))); page.on('pageerror', e => console.log('  page:', e.message))
      // Listens in on whatever goes to the speakers.
      await page.addInitScript(() => { const old = AudioNode.prototype.connect; AudioNode.prototype.connect = function (to, ...rest) { if (to instanceof AudioDestinationNode) { const a = new AnalyserNode(to.context, {fftSize:32768}); old.call(this, a); globalThis.tap = {a, box:to.context, peak() { const v = new Float32Array(a.fftSize); a.getFloatTimeDomainData(v); return v.reduce((m, x) => Math.max(m, Math.abs(x)), 0) }} } return old.call(this, to, ...rest) } })
      await page.goto('file://' + process.cwd() + '/dist/index.html'); await page.waitForFunction(() => globalThis.leyfall?.frame || leyfall.error, null, {timeout:60000})
      console.log('error', await page.evaluate(() => leyfall.error), 'before a touch', await page.evaluate(() => !globalThis.tap))
      // a slow computer needs long until it listens at all: go on touching it until something is heard
      for (let i = 0; i < +(rest[0] ?? 40); i++) { await page.waitForTimeout(1000); if (await page.evaluate(() => !globalThis.tap)) await page.mouse.click(320, 100); console.log(await page.evaluate(() => globalThis.tap && {state:tap.box.state, rate:tap.box.sampleRate, time:+tap.box.currentTime.toFixed(1), late:+(tap.box.outputLatency * 1000).toFixed(0), peak:+tap.peak().toFixed(3)})) }
    } finally { await browser.close() }
  } else if (verb === 'speed') {
    const luck = () => Math.random(), busy = d => { for (let i = 0; i < 3; i++) d.ask(200 + luck() * 160 | 0, 1, luck() * 2 - 1, 1, luck()) }
    for (const [name, seconds, mood, each] of [['silence', 20, [2, 0, 0, 0, 1, 0, 0, 0]], ['a fight', 30, moods.war, (t, d) => busy(d)], ['nonsense', 300, moods.menu, (t, d) => {
      for (let i = 0; i < 4; i++) d.ask(luck() * 660 - 10 | 0, luck() * 3 - .5, luck() * 4 - 2, luck() * 6 - 1, luck() * 3 - 1)
      if (luck() < .02) d.mood(Array.from({length:8}, () => luck() * 5 - 1.5)) }]]) {
      const d = await desk(), q = []; d.ask(number.MUSIC_LEVEL, name === 'silence' ? 0 : .6); d.mood(mood); let most = 0
      const {l, r, core} = d.run(seconds, t => { each?.(t, d); const k = d.look(); most = Math.max(most, k.voices); q.push(k.peak) })
      const ok = l.every(Number.isFinite) && r.every(Number.isFinite)
      console.log(`${name.padEnd(9)} ${(core * 100).toFixed(2)}% of a core at 48000, up to ${most} voices, peak ${Math.max(...q).toFixed(2)}, ${ok ? 'every sample a number' : 'NOT A NUMBER in it'}`)
    }
  } else if (verb === 'tune') {
    const ranges = [...fs.readFileSync('packages/audio/src/orchestra.slime', 'utf8').matchAll(/who == ([A-Z_]+) \{ return Range \{ low: (\d+), step: (\d+), many: (\d+)/g)]
    for (const [, who, low, step, many] of ranges) {
      const off = []
      for (let z = 0; z < many; z++) {
        const b = s.bake((PLAYERS[who] + z) * 8), f = 440 * 2 ** ((+low + z * step - 69) / 12), n = 32768, m = b.l.map((v, i) => v + b.r[i]), p = spectrum(m, Math.min(who === 'SHORT' ? 5000 : 40000, m.length >> 1), n)
        let sum = 0, all = 0
        for (let h = 1; h <= 8; h++) { let best = 0, at = 0; for (let k = Math.floor(f * h * .972 * n / 44100); k <= f * h * 1.029 * n / 44100; k++) if (p[k] > best) { best = p[k]; at = k }
          const [x, y, w] = [p[at - 1], p[at], p[at + 1]].map(v => Math.log(v + 1e-20)), k = at + (x - w) / (2 * (x - 2 * y + w)); if (at > 2) { sum += best * 1200 * Math.log2(k * 44100 / n / (f * h)); all += best } }
        off.push((sum / all).toFixed(0))
      }
      console.log(who.padEnd(10), off.map(o => o.padStart(4)).join(' '))
    }
  } else if (verb === 'bank') {
    let bytes = 0, took = 0, secs = 0, longest = 0; const bad = []
    for (const j of s.jobs) { const b = s.bake(j), m = measure(b.l, b.r, 44100); bytes += b.bytes; longest = Math.max(longest, b.bytes / 4); took += b.took; secs += m.seconds; const w = wrong(m, b); if (w.length) bad.push(`${j >> 3} ${label(j >> 3)} take ${j & 7}: ${w.join(', ')}`) }
    console.log(`${s.jobs.length} takes, ${secs.toFixed(0)} s of sound, made in ${(took / 1000).toFixed(1)} s, ${(bytes / 1048576).toFixed(1)} MB; memory ${(s.x.memory.buffer.byteLength / 1048576).toFixed(0)} MB`)
    const size = JSON.parse(execFileSync(process.env.SLIME ?? 'slime', ['inspect', 'layout', 'packages/speaker', '--type', 'Speaker', '--target', 'web', '--json'])).cpu_size_bytes
    for (const [what, has, uses] of [['bytes for the desk', s.needs[0], size], ['words for all sounds', s.needs[1], bytes / 4], ['words for the longest', s.needs[2], longest]]) { console.log(`${what}: ${uses} of ${has}`); if (uses > has) bad.push('needs() in packages/speaker says too little: ' + what) }
    console.log(bad.join('\n') || 'nothing looks wrong')
  } else if (verb === 'table') {
    for (const k of kinds(rest)) if (s.jobs.includes(k * 8)) { const b = s.bake(k * 8), m = measure(b.l, b.r, 44100); console.log(say(k, m, b), wrong(m, b).join(', ')) }
  } else if (verb === 'sheet') {
    const [file, ...what] = rest, list = kinds(what).filter(k => s.jobs.includes(k * 8)), across = Math.min(4, list.length), w = 300, h = 200
    const pic = new Picture(across * (w + 8) + 8, Math.ceil(list.length / across) * (h + 34) + 8)
    list.forEach((k, i) => { const b = s.bake(k * 8), m = measure(b.l, b.r, 44100), x = 8 + i % across * (w + 8), y = 8 + Math.floor(i / across) * (h + 34)
      pic.text(`${k} ${label(k)}  ${m.seconds.toFixed(2)}s`, x, y)
      pic.text(`${m.loud.toFixed(0)}LU ${m.bright.toFixed(0)}HZ LOW ${(m.low * 100).toFixed(0)}% A ${m.attack}MS W ${m.wide.toFixed(1)}`, x, y + 11, [150, 160, 180])
      paint(pic, x, y + 22, w, h, b.l, b.r, 44100)
      console.log(say(k, m, b), wrong(m, b).join(', ')) })
    pic.save(`shots/${file}.png`); console.log(`shots/${file}.png`)
  } else if (verb === 'wav') {
    for (const k of kinds(rest)) for (const j of s.jobs.filter(j => j >> 3 === k)) { const b = s.bake(j), f = `shots/${label(k).toLowerCase().replaceAll(' ', '-')}-${j & 7}.wav`; wav(f, b.l, b.r, 44100); console.log(f) }
  } else throw Error('What should I listen to? See the top of tools/listen.mjs')
}
