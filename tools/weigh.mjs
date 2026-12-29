// What does a picture cost? No graphics card is at hand to ask, so this counts what is sent to one: triangles, draws, layers of the
// whole picture, by kind of thing and by pass, and the bytes that go to and from memory for whole pictures. A phone draws in tiles: what a pass
// begins with is fetched and what it leaves is written out, unless the page says that nobody needs it. What models read from paint is not counted.
//   node tools/weigh.mjs [PLACE ...] [file=dist/index.html] [size=1280x720] [shots=NAME] [each=1] [save=NAME]
//     title:0-4     the five places behind the title         choose:0-9    a champion to be chosen
//     faces         both sides face to face                  results       after the match
//     lane:0-2      the first waves meet, seen from 34       wilds:0-13    a camp from 34, from as far as one can look with ,far
//     siege         seven champions round a Spire            fight:0-11    the moments of tools/clarity.json
//     ten           ten champions in one picture
//     sweep         the whole land from both distances: only the heaviest places are told
//     glide         behind the title, every second of the way: the heaviest picture of each of the five places
//     war:0-11      the heaviest picture between 6 s before one of those moments and 4 s after it; warfar the same with the lens farthest out
//     page          seconds until the title, seconds of work in the forge, and memory
//   phone=1 as a phone draws it: 844x390 points, or the size given in pixels at `dpr` to a point; light=0 with the picture of the desktop
//   file=   another build to weigh      shots=NAME saves shots/weigh/NAME/PLACE.png        each=1 lists the models that cost most
//   node tools/weigh.mjs vs A B       two measurements side by side (shots/weigh/A.json), and for each place the two pictures and what differs, eight times as strong
import fs from 'node:fs'
import path from 'node:path'
import {open} from './harness.mjs'
process.chdir(path.join(import.meta.dirname, '..'))
const o = {file: 'dist/index.html', size: '1280x720'}, words = []
for (const a of process.argv.slice(2)) { const [k, v] = a.split('='); if (v === undefined) words.push(a); else o[k] = v }
const held = o.phone && {touch: 1, light: o.light ?? 1}, dpr = +(o.dpr ?? (held ? 3 : 1))
if (held && !process.argv.some(a => a.startsWith('size='))) o.size = `${844 * dpr}x${390 * dpr}`
const [W, H] = o.size.split('x').map(Number), DIR = 'shots/weigh'
const list = s => String(s).split(',').flatMap(p => { const [a, b] = p.split('-').map(Number); return b === undefined ? [a] : Array.from({length: b - a + 1}, (_, i) => a + i) })
const wire = fs.readFileSync('packages/wire/src/lib.slime', 'utf8'), consts = p => Object.fromEntries([...wire.matchAll(new RegExp(`pub const (${p}\\w+): i32 = (\\d+)`, 'g'))].map(m => [+m[2], m[1].slice(p.length).toLowerCase()]))
const PIPE = consts('P_')
const KINDS = [[0, 9, 'champions'], [10, 29, 'their things'], [30, 37, 'minions'], [38, 43, 'beasts'], [46, 51, 'Spires'], [52, 52, 'their things'], [53, 63, 'effects'], [64, 64, 'ground'], [65, 65, 'water'], [66, 69, 'effects'], [70, 109, 'stones and trunks'], [110, 149, 'plants']]
const kind = (pipe, mesh) => mesh < 0 ? (['pane'].includes(PIPE[pipe]) ? 'glass' : ['mark', 'spark', 'strip', 'fxmesh'].includes(PIPE[pipe]) ? 'effects' : 'whole picture') : PIPE[pipe] === 'foot' || PIPE[pipe] === 'mark' ? 'marks and rings' : KINDS.find(([a, b]) => mesh >= a && mesh <= b)?.[2] ?? '?'
const part = pipe => ({figure_shade: 'shadow', flora_shade: 'shadow', prop_shade: 'shadow', ghost: 'clear', hollow: 'clear', behind: 'behind', edge: 'edge', who: 'mask'})[PIPE[pipe]] ?? 'scene'

/// Put into the page before the game: remembers how large each model is and what the last picture asked for.
const listen = () => { let api
  Object.defineProperty(globalThis, 'leyfall', {get: () => api, set(v) { api = v; let gpu
    Object.defineProperty(v, 'gpu', {get: () => gpu, set(g) { gpu = g; g.size = {}; g.asked = []
      const {mesh, play} = g
      g.mesh = (id, c, i, cuts = [i.length]) => { g.size[id] = {cuts, corners: c.length / 8, all: i.length / 3, index: i, seen: {}}; mesh(id, c, i, cuts) }
      // triangles and corners of a model, or of the pieces of it a draw names
      const of = word => { const s = g.size[word & 255], piece = word >> 8 & 255; if (!s) return
        return s.seen[word] ??= (([from, to]) => [(to - from) / 3, new Set(s.index.subarray(from, to)).size])(piece ? [s.cuts[piece], s.cuts[piece + (word >> 16) + 1]] : [0, s.cuts[0]]) }
      // How much memory a picture moves, see above. `held`: textures and targets as the tape made them.
      const BYTES = [4, 8, 4, 4, 16, 1, 4, 4, 4], pics = {}, stands = {}, slots = {}, FULL = globalThis.FULL
      g.flow = {}
      const count_flow = t => { const f = g.flow = {passes: 0, wrote: 0, read: 0, samples: 0}, of = id => pics[id]?.bytes ?? 0; let now
        const end = () => { if (!now || now.done) return; now.done = true; const s = now.s; if (!s) { f.wrote += now.canvas; return }
          for (const c of s.colors) f.wrote += of(c) * (s.samples > 1 ? s.samples : 1); if (s.depth >= 0 && !now.spent) f.wrote += of(s.depth) * (s.samples > 1 ? s.samples : 1); if (s.samples > 1) f.samples += (s.colors.reduce((n, c) => n + of(c), 0) + of(s.depth)) * s.samples }
        for (let i = 0; i < t.length;) { const op = t[i++], n = k => t[i + k] | 0
          if (op === 2) pics[n(0)] = {bytes: BYTES[n(1)] * n(2) * n(3)}
          if (op === 5) stands[n(0)] = {colors: [n(3), n(4)].filter(c => c >= 0), depth: n(5), samples: n(6)}
          if (op === 15) stands[n(0)] = {...stands[n(1)], colors: [n(2)], second: true}
          if (op === 14) f.canvas = globalThis.canvasBytes = n(0) * n(1) * 4
          if (op === 9) slots[n(0)] = n(1)
          if (op === 6) { end(); f.passes++; const s = stands[n(0)], many = s?.samples > 1 ? s.samples : 1; now = {s, canvas: globalThis.canvasBytes}
            if (s && !(n(1) & 5)) for (const c of s.colors) f.read += of(c) * many
            if (s && s.depth >= 0 && !(n(1) & 2)) f.read += of(s.depth) * many }
          if (op === 16 && now) now.spent = true
          if (op === 7) { const s = stands[n(0)]; if (s?.samples > 1) { const all = (n(1) & 1 ? s.colors.reduce((m, c) => m + of(c), 0) : 0) + (n(1) & 2 ? of(s.depth) : 0); f.wrote += all
              if (globalThis.SPARES) { now.done = true; if (stands[12]?.second && n(0) === 2) { f.wrote += of(s.depth) * s.samples; f.samples += of(s.depth) * s.samples } } else { end(); f.read += all * s.samples } } }
          if (op === 4) { f.wrote += of(n(0)) / 3; f.read += of(n(0)) * 4 / 3 }
          if (op === 11 && FULL[n(0)]) for (const [slot, id] of Object.entries(FULL[n(0)])) f.read += of(id < 0 ? slots[slot] : id)
          i += {1:3, 2:6, 3:6, 4:1, 5:7, 6:6, 7:2, 8:3, 9:2, 10:5, 11:5, 12:4, 13:4, 14:2, 15:3, 16:1, 20:5, 21:8, 22:2, 23:1, 24:3, 25:2, 26:5}[op] }
        end(); if (pics[20]) f.read += pics[20].bytes }
      g.play = (pool, tape, count, other, dry) => { count_flow(tape.slice(0, count)); const t = tape.slice(0, count), long = {1:3, 2:6, 3:6, 4:1, 5:7, 6:6, 7:2, 8:3, 9:2, 10:5, 11:5, 12:4, 13:4, 14:2, 15:3, 16:1, 20:5, 21:8, 22:2, 23:1, 24:3, 25:2, 26:5}; let pass = 0; g.asked = []
        for (let i = 0; i < count;) { const op = t[i++], n = k => t[i + k] | 0
          if (op === 6) pass = n(0)
          if (op === 10) { const s = of(n(1)); if (s?.[0]) g.asked.push([n(0), n(1) & 255, n(4), s[0] * n(4), s[1] * n(4), pass, n(1) >> 8]) }
          if (op === 11) g.asked.push([n(0), -1, n(4), n(1) / 3 * n(4), n(1) * n(4), pass])
          if (op === 12) g.asked.push([n(0), -1, 1, n(3) / 3, n(3), pass])
          i += long[op] }
        play(pool, tape, count, other, dry) } }}) }})
  // everything the graphics card has to hold
  const held = globalThis.held = {textures: 0, buffers: 0, targets: 0}, P = WebGL2RenderingContext.prototype, size = {}
  const wrap = (name, f) => { const old = P[name]; P[name] = function(...a) { f(this, ...a); return old.apply(this, a) } }
  const bytes = {[0x8058]: 4, [0x881A]: 8, [0x8C3A]: 4, [0x81A6]: 4, [0x8814]: 16, [0x8229]: 1, [0x8C43]: 4, [0x822E]: 4, [0x822F]: 4}
  wrap('texStorage2D', (gl, t, n, f, w, h) => { for (let i = 0; i < n; i++) held.textures += bytes[f] * Math.max(1, w >> i) * Math.max(1, h >> i) })
  wrap('renderbufferStorageMultisample', (gl, t, n, f, w, h) => { held.targets += n * w * h * bytes[f] })
  const sizes = new WeakMap()
  wrap('bufferData', (gl, t, d) => { const b = gl.getParameter(t === 34963 ? gl.ELEMENT_ARRAY_BUFFER_BINDING : t === 35345 ? gl.UNIFORM_BUFFER_BINDING : gl.ARRAY_BUFFER_BINDING), n = typeof d === 'number' ? d : d.byteLength; held.buffers += n - (sizes.get(b) ?? 0); sizes.set(b, n) })
}
// What the draws over a whole picture read: binding and texture, -1 for whichever is tapped there.
const pipes = JSON.parse(fs.readFileSync('shaders/pipes.json')).pipes, reads = {meet: [5, 6], finish: [5, 6, 7], glow_down: [5], glow_up: [5], sift: [5], skim: [5, 7], join: [5, 6, 7, 8]}
const FULL = Object.fromEntries(pipes.map((p, i) => [i, reads[p.name] && Object.fromEntries(reads[p.name].map(s => [s, p.taps?.[s] ?? -1]))]).filter(e => e[1]))
const before = `globalThis.FULL = ${JSON.stringify(FULL)}; globalThis.SPARES = ${fs.readFileSync(o.file, 'utf8').includes('gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER')}; (${listen})()`
async function start() { const g = await open({width: W, height: H, scale: dpr, file: o.file, before, query: held ? `touch=1&light=${held.light}` : ''})
  if (held) await g.page.evaluate(([w, h]) => { leyfall.hold.look = () => {}; Object.assign(leyfall.hold, {w, h, lies: false}) }, [W / dpr, H / dpr])
  return g }
const asked = g => g.page.evaluate(() => leyfall.gpu.asked)
const flow = async (g, w) => { const f = await g.page.evaluate(() => leyfall.gpu.flow); return {...w, flow: f} }
const sum = (a, f) => a.reduce((n, x) => n + f(x), 0), k = n => (n / 1000).toFixed(n < 9950 ? 1 : 0)
function weight(rows) { const by = {}
  for (const [pipe, mesh, times, tri, corners, pass] of rows) { const n = kind(pipe, mesh), p = pass === 12 || pass === 14 ? 'effects' : part(pipe); (by[n] ??= {})[p] = (by[n][p] ?? 0) + tri }
  return {triangles: sum(rows, r => r[3]), corners: sum(rows, r => r[4]), draws: rows.length, full: rows.filter(r => r[1] < 0 && ['sky', 'finish', 'smooth', 'meet'].includes(PIPE[r[0]])).length, by} }
const mega = n => (n / 1e6).toFixed(1)
const PARTS = ['shadow', 'scene', 'behind', 'clear', 'mask', 'edge', 'effects']
function tell(name, w) { console.log(`${name}: ${k(w.triangles)}k triangles, ${w.draws} draws, ${k(w.corners)}k corners` + (w.flow ? `, ${w.flow.passes} passes, ${mega(w.flow.wrote)} MB written (${mega(w.flow.samples)} of them samples), ${mega(w.flow.read)} MB read` : ''))
  for (const [n, p] of Object.entries(w.by).map(([n, p]) => [n, p, sum(Object.values(p), x => x)]).sort((a, b) => b[2] - a[2])) { const all = sum(Object.values(p), x => x); if (all >= 500) console.log(`   ${n.padEnd(18)}${k(all).padStart(6)}k   ` + PARTS.filter(q => p[q]).map(q => `${q} ${k(p[q])}`).join(', ')) } }

const CAMPS = [[-33, 8], [-31.5, -10.5], [-19.5, 1], [-8, 33], [10.5, 31.5], [-1, 19.5], [33, -8], [31.5, 10.5], [19.5, -1], [8, -33], [-10.5, -31.5], [1, -19.5], [25.5, 19.5], [-25.5, -19.5]]
const NEAR = [34, 0.93], FAR = [44, 0.95]
const gaze = (g, x, z, [away, pitch]) => g.call('gaze', x, 0, z + away * 0.03, 0, pitch, away, 0.44)
const BOOK = JSON.parse(fs.readFileSync('tools/clarity.json'))
async function rush(g, m) { await g.call('begin', m.champ, 4, m.seed); await g.run(0.2)
  const now = () => g.call('told', 5)
  while (await now() < m.tick - 380) await g.call('rush', 5)
  for (let n; (n = m.tick - await now()) > 0;) await g.frames(n, 1 / 30, true) }
/// Every place: how to get there from a page just opened, and what to look at one after another.
async function visit(g, word, see) { const [where, rest] = word.split(':')
  if (where === 'title') { const want = list(rest ?? '0-4'); await g.run(3)
    for (let i = 0; i <= Math.max(...want); i++) { await g.run(i ? 17.05 : 8); if (want.includes(i)) await see(`title${i}`) } }
  else if (where === 'glide') { const most = []; await g.run(3.5)
    for (let t = 3.5; t < 86; t++) { await g.frames(1, 0, true); const w = weight(await asked(g)), i = Math.floor((t - 1) / 17.05); if (!(most[i]?.[0].triangles > w.triangles)) most[i] = [w, t]; await g.run(1) }
    most.forEach(([w, t], i) => console.log(`title${i}: ${k(w.triangles)}k triangles and ${w.draws} draws in the heaviest picture, ${t} s after the start`)) }
  else if (where === 'choose') { await g.run(3); await spot(g, 5001); await g.run(0.6)
    for (const c of list(rest ?? '0,4,9')) { await spot(g, 5200 + c); await g.run(1.5); await see(`choose${c}`) } }
  else if (where === 'faces') { await g.run(3); await spot(g, 5001); await g.run(1); await g.key('enter'); await g.run(1.2); await see('faces') }
  else if (where === 'results') { await g.run(3); await spot(g, 5001); await g.run(1); await g.key('enter'); await g.run(6); await g.call('give', 12, 1, -1, 0, 0); await g.run(9); await see('results') }
  else if (where === 'fight') for (const i of list(rest ?? '0-11')) { await rush(g, BOOK[i]); await g.shot(); await see(`fight${i}`) }
  else if (where === 'war' || where === 'warfar') for (const i of list(rest ?? '0-11')) { await rush(g, {...BOOK[i], tick: BOOK[i].tick - 180}); let top
    if (where === 'warfar') for (let n = 0; n < 4; n++) { await g.page.evaluate(() => leyfall.hand.put(5, 1)); await g.frames(1, 0.001, true) }
    for (let t = -6; t <= 4; t += 0.5) { await g.frames(15, 1 / 30, true); const w = weight(await asked(g)); if (!(top?.triangles > w.triangles)) top = {...w, t} }
    console.log(`${where}${i}: ${k(top.triangles)}k triangles and ${top.draws} draws in the heaviest picture, ${top.t} s from the moment`) }
  else if (where === 'siege') { await rush(g, {champ: 4, seed: 7, tick: 15311}); await gaze(g, 12, 43, NEAR); await g.run(0.4); await see('siege') }
  else if (where === 'ten') { await g.run(0.2); await g.call('moment', 0, 4, 0); await g.call('gaze', 0, 0, 1, 0, 0.93, 38, 0.44); await g.run(0.6); await see('ten') }
  else { await rush(g, {champ: 4, seed: 7, tick: 4100})
    if (where === 'lane') for (const i of list(rest ?? '0-2')) { const at = [[-45, -20], [0, 0], [20, 45]][i]; await gaze(g, ...at, NEAR); await g.run(0.4); await see(`lane${i}`) }
    else if (where === 'wilds') for (const i of list(rest ?? '0-13')) { await gaze(g, ...CAMPS[i], NEAR); await g.run(0.2); await see(`wilds${i}`); await gaze(g, ...CAMPS[i], FAR); await g.run(0.2); await see(`wilds${i}far`) }
    else if (where === 'sweep') { const all = []
      for (const far of [NEAR, FAR]) for (let z = -50; z <= 52; z += 6) for (let x = -52; x <= 52; x += 8) { await gaze(g, x, z, far); await g.frames(1, 0.001, true); const w = weight(await asked(g)); all.push([w.triangles, w.draws, x, z, far[0], w]) }
      all.sort((a, b) => b[0] - a[0]); console.log(`${all.length} views, middle one ${k(all[all.length >> 1][0])}k`); for (const [n, d, x, z, away] of all.slice(0, 8)) console.log(`   ${k(n)}k triangles, ${d} draws, from ${away} at ${x}, ${z}`)
      tell('the heaviest', all[0][5]) }
    else throw Error('No place called ' + where) } }
async function spot(g, id) { const x = await g.call('spot_at', id, 0), y = await g.call('spot_at', id, 1); if (x < 0) throw Error('There is nothing under ' + id); await g.click(x, y, 0) }

async function weigh() { const all = {}, name = o.shots ?? o.save
  for (const word of words) { const g = await start()
    try { await visit(g, word, async place => {
      if (o.shots) { await g.shot(`${DIR}/${o.shots}/${place}`) } else await g.frames(1, 0, true)
      const rows = await asked(g), w = all[place] = await flow(g, weight(rows)); tell(place, w)
      if (o.each) for (const [pipe, mesh, n, tri, , , piece] of rows.slice().sort((a, b) => b[3] - a[3]).slice(0, +o.each > 1 ? +o.each : 24)) console.log(`      ${PIPE[pipe]} ${mesh}${piece ? ' piece ' + ((piece & 255) - 1) : ''}: ${n} x ${Math.round(tri / n)} = ${k(tri)}k`) }) }
    finally { await g.close() } }
  if (name) { fs.mkdirSync(DIR, {recursive: true}); const f = `${DIR}/${name}.json`, old = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f)) : {}; fs.writeFileSync(f, JSON.stringify({...old, ...all}, null, 1)) } }

async function versus(a, b) { const A = JSON.parse(fs.readFileSync(`${DIR}/${a}.json`)), B = JSON.parse(fs.readFileSync(`${DIR}/${b}.json`))
  console.log('place'.padEnd(12) + `triangles ${a}`.padStart(18) + b.padStart(9) + `draws ${a}`.padStart(16) + b.padStart(9) + 'differs'.padStart(10))
  const {chromium} = (await import('node:module')).createRequire(import.meta.url)('playwright'), br = await chromium.launch(), p = await br.newPage()
  fs.mkdirSync(`${DIR}/vs`, {recursive: true})
  for (const place of Object.keys(B).filter(x => A[x])) { let far = ''
    const file = n => `${DIR}/${n}/${place}.png`
    if (fs.existsSync(file(a)) && fs.existsSync(file(b))) { const [url, much] = await p.evaluate(async two => { const [x, y] = await Promise.all(two.map(async s => { const i = new Image(); i.src = 'data:image/png;base64,' + s; await i.decode(); return i }))
        const w = x.width, h = x.height, c = document.createElement('canvas'), pen = c.getContext('2d'); c.width = w * 2 + 8; c.height = h * 2 + 8
        const take = i => { pen.drawImage(i, 0, 0); return pen.getImageData(0, 0, w, h) }, p = take(x), q = take(y); let much = 0
        for (let i = 0; i < p.data.length; i += 4) { let m = 0; for (let e = 0; e < 3; e++) { const d = Math.abs(p.data[i + e] - q.data[i + e]); m = Math.max(m, d); p.data[i + e] = d * 8 } if (m > 24) much++ }
        pen.putImageData(p, 0, h + 8); pen.drawImage(x, 0, 0); pen.drawImage(y, w + 8, 0); return [c.toDataURL('image/jpeg', 0.92), much / w / h] }, [file(a), file(b)].map(f => fs.readFileSync(f, 'base64')))
      fs.writeFileSync(`${DIR}/vs/${place}.jpg`, Buffer.from(url.slice(23), 'base64')); far = (much * 100).toFixed(2) + '%' }
    console.log(place.padEnd(12) + (k(A[place].triangles) + 'k').padStart(18) + (k(B[place].triangles) + 'k').padStart(9) + String(A[place].draws).padStart(16) + String(B[place].draws).padStart(9) + far.padStart(10)) }
  await br.close(); console.log(`${DIR}/vs/*.jpg: above left ${a}, above right ${b}, below what differs, eight times as strong; "differs" is the share of points that moved by more than a tenth`) }

/// As a player opens it, without the tools' brake on time: until the title, the work of the forge, what is held.
async function page() { const {chromium} = (await import('node:module')).createRequire(import.meta.url)('playwright')
  const g = await start()
  await g.run(3); await g.shot()
  const r = await g.page.evaluate(() => ({times: leyfall.times, sizes: Object.values(leyfall.gpu.size).map(s => [s.cuts[0] / 3, s.all, s.corners]), held, play: leyfall.x.memory.buffer.byteLength}))
  await g.close()
  const mb = n => (n / 1048576).toFixed(1), models = Object.entries(r.times).filter(([id]) => +id < 1000), work = Object.values(r.times).reduce((a, b) => a + b, 0)
  console.log(`forge: ${(work / 1000).toFixed(1)} s of work, ${(models.reduce((a, [, t]) => a + t, 0) / 1000).toFixed(1)} s of it models; longest ` + Object.entries(r.times).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([id, t]) => `${id}: ${(t / 1000).toFixed(1)}`).join(', '))
  console.log(`models: ${k(sum(r.sizes, s => s[0]))}k triangles, ${k(sum(r.sizes, s => s[1]))}k with all their levels, ${k(sum(r.sizes, s => s[2]))}k corners`)
  console.log(`memory: game ${mb(r.play)} MB; on the graphics card ${mb(r.held.textures)} MB pictures, ${mb(r.held.targets)} MB samples, ${mb(r.held.buffers)} MB models and lists`)
  const br = await chromium.launch({args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']}), p = await (await br.newContext({viewport: {width: 640, height: 360}})).newPage(), began = Date.now()
  await p.goto('file://' + path.resolve(o.file)); await p.waitForFunction(() => leyfall.x && leyfall.x.at_page(leyfall.state) !== 0, null, {timeout: 100000, polling: 50})
  console.log(`title after ${((Date.now() - began) / 1000).toFixed(1)} s with ${await p.evaluate(() => navigator.hardwareConcurrency)} cores shared with whatever else runs here`)
  await br.close() }

if (words[0] === 'vs') await versus(words[1], words[2]); else if (words[0] === 'page') await page(); else await weigh()
