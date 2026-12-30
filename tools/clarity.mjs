// Can one still see who is who when everybody fights? Plays real matches between bots, stops at their most crowded moments, and draws each
// one whole, without effects, and without champions. From the three it reads how much of every champion the effects leave to be seen.
//   node tools/clarity.mjs find [seeds=3,12,20,34,47,58] [until=900] [each=2]    looks for crowded moments and writes them to tools/clarity.json (minutes)
//   node tools/clarity.mjs [NAME] [moments=0-11] [jobs=2] [size=1280x720] [quick=1]  measures them: shots/clarity/NAME/*.png, NAME.json and a table
//                                                                          quick lets only the rules run until 12 s before each moment, and stops at its `tick`
//   node tools/clarity.mjs vs NAME OTHER                                   two measurements side by side, and pictures side by side
//   node tools/clarity.mjs quiz NAME                                       numbered pictures to show to somebody who has not seen the answers
//   node tools/clarity.mjs mark NAME ANSWERS.json                          how much of it they saw (see `mark` below for the form)
// The moments belong to one state of the rules: after a change in packages/sim they are other moments, and `find` must run again.
import fs from 'node:fs'
import path from 'node:path'
import {open} from './harness.mjs'
process.chdir(path.join(import.meta.dirname, '..'))
const NAMES = ['Kessa', 'Mossgar', 'Ysmere', 'Veyra', 'Kindle', 'Thimble', 'Azhur', 'Tock', 'Halvard', 'Oolo', 'Solenne', 'Vanda', 'Murmur']
const o = {jobs: 2, size: '1280x720', seeds: '3,12,20,34,47,58', until: 900, each: 2, file: 'dist/index.html'}, words = []
for (const a of process.argv.slice(2)) { const [k, v] = a.split('='); if (v === undefined) words.push(a); else o[k] = isNaN(v) ? v : +v }
const [W, H] = o.size.split('x').map(Number)
const BOOK = 'tools/clarity.json', list = s => String(s).split(',').flatMap(p => { const [a, b] = p.split('-').map(Number); return b === undefined ? [a] : Array.from({length: b - a + 1}, (_, i) => a + i) })
const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0

/// The ten as the rules know them, in pixels of the picture.
const truth = g => g.page.evaluate(() => Array.from({length: 10}, (_, i) => { const p = k => leyfall.x.spy(leyfall.state, i, k)
  return {i, who: p(0), side: p(1), hp: p(2), seen: p(3) > 0, foot: [p(4), p(5)], head: [p(6), p(7)], shield: p(8), away: p(9), primed: p(10), free: p(11) > 0} }))
const near = (t, w, h) => t.filter(u => u.seen && u.head[0] > w * 0.06 && u.head[0] < w * 0.94 && u.head[1] > h * 0.06 && u.foot[1] < h * 0.80)

async function find() {
  const out = [], seeds = list(o.seeds)
  await Promise.all(Array.from({length: o.jobs}, async () => { while (seeds.length) {
    const seed = seeds.shift(), champ = seed % 10, g = await open({width: 320, height: 180, file: o.file, quiet: true})
    await g.call('begin', champ, 4, seed)
    await g.run(60)
    await g.shot()                                     // the lens knows its place only after a picture
    const seen = []
    for (let t = 60; t < o.until; t += 0.5) {
      await g.frames(15, 1 / 30, true)
      const u = near(await truth(g), 320, 180), load = await g.page.evaluate(() => [0, 1, 2].map(k => leyfall.x.fx_load(leyfall.state, k)))
      if (await g.call('told', 13) !== 1) break
      if (u.some(x => x.i === 0)) seen.push({t: t + 0.5, tick: await g.call('told', 5), n: u.length, sides: new Set(u.map(x => x.side)).size, load: load[0] + load[1] * 12 + load[2] * 10})
    }
    // both sides present, the most champions first, then the most effects; at least 20 s between two moments
    seen.sort((a, b) => (b.sides - a.sides) || (Math.min(b.n, 6) - Math.min(a.n, 6)) || b.load - a.load)
    const took = []
    for (const s of seen) if (took.length < o.each && took.every(x => Math.abs(x.t - s.t) > 20)) took.push(s)
    for (const s of took.sort((a, b) => a.t - b.t)) out.push({seed, champ, at: s.t, tick: s.tick, champions: s.n, load: s.load})
    console.log(`seed ${seed} as ${NAMES[champ]}: ` + took.map(s => `${s.t} s with ${s.n} champions, load ${s.load}`).join(', '))
    await g.close()
  } }))
  out.sort((a, b) => a.seed - b.seed || a.at - b.at)
  fs.writeFileSync(BOOK, '[\n' + out.map(m => '  ' + JSON.stringify(m)).join(',\n') + '\n]\n')
}

/// Runs in the page: draws the moment three times and compares. Everything is measured in what the eye gets, so in the finished picture.
/// kept     how well light and dark inside a champion still follow its own shape and paint, patch by patch; 1 as if no effect were there
/// edge     how strongly it still stands out along its outline, as a share of what it does without effects
/// burnt    how much of it is white or nearly white that was not before
const look = ([w, h, ten]) => {
  const x = leyfall.x, s = leyfall.state, view = document.getElementById('view'), c = document.createElement('canvas'); c.width = w; c.height = h
  const pen = c.getContext('2d', {willReadFrequently: true})
  const take = n => { x.bare(s, n); leyfall.frame(0, w, h, 1); if (leyfall.error) throw Error(leyfall.error); pen.drawImage(view, 0, 0); return pen.getImageData(0, 0, w, h).data }
  const whole = take(0), url = view.toDataURL('image/png'), full = take(4), body = view.toDataURL('image/png'), bare = take(5), empty = take(7); x.bare(s, 0)
  const lum = d => { const l = new Float32Array(w * h); for (let i = 0, k = 0; i < l.length; i++, k += 4) l[i] = (0.2126 * d[k] + 0.7152 * d[k + 1] + 0.0722 * d[k + 2]) / 255; return l }
  const F = lum(full), B = lum(bare), own = new Int8Array(w * h).fill(-1)
  const far = (a, b, k) => Math.abs(a[k] - b[k]) + Math.abs(a[k + 1] - b[k + 1]) + Math.abs(a[k + 2] - b[k + 2])
  // who owns a pixel: it changes when the champions go, and it lies nearest to that one's middle line
  for (let y = 0; y < h; y++) for (let q = 0; q < w; q++) { const k = (y * w + q) * 4; if (far(bare, empty, k) < 36) continue
    let best = 1.25, who = -1
    for (const u of ten) { const tall = Math.max(u.foot[1] - u.head[1], 12), cx = (u.foot[0] + u.head[0]) / 2, cy = (u.foot[1] + u.head[1]) / 2, d = Math.hypot((q - cx) / (tall * 0.75), (y - cy) / (tall * 0.72)); if (d < best) { best = d; who = u.i } }
    own[y * w + q] = who }
  const out = []
  for (const u of ten) { const at = []; for (let i = 0; i < own.length; i++) if (own[i] === u.i) at.push(i)
    if (at.length < 60) continue
    // in patches of 6 by 6: do light and dark go together there, and is there as much of it as before
    const patch = new Map(); let burnt = 0
    for (const i of at) { const key = Math.floor(i / w / 6) * 4096 + Math.floor(i % w / 6); if (!patch.has(key)) patch.set(key, []); patch.get(key).push(i)
      const k = i * 4, low = Math.min(full[k], full[k + 1], full[k + 2]); if (low > 205 && Math.min(bare[k], bare[k + 1], bare[k + 2]) <= 205) burnt++ }
    let kept = 0, weight = 0
    for (const l of patch.values()) { if (l.length < 12) continue
      let mf = 0, mb = 0, fb = 0, ff = 0, bb = 0; for (const i of l) { mf += F[i]; mb += B[i] } mf /= l.length; mb /= l.length
      for (const i of l) { const p = F[i] - mf, q = B[i] - mb; fb += p * q; ff += p * p; bb += q * q }
      const c = 0.0006 * l.length, same = (2 * mf * mb + 0.01) / (mf * mf + mb * mb + 0.01)
      kept += Math.max(0, (2 * fb + c) / (ff + bb + c)) * same * l.length; weight += l.length }
    kept /= Math.max(weight, 1)
    let ef = 0, eb = 0, n = 0
    for (const i of at) for (const j of [i - 2, i + 2, i - 2 * w, i + 2 * w]) if (j >= 0 && j < own.length && own[j] !== u.i) { const a = i * 4, b = j * 4
      const step = d => Math.hypot(d[a] - d[b], d[a + 1] - d[b + 1], d[a + 2] - d[b + 2]); ef += Math.min(step(full), 140); eb += Math.min(step(bare), 140); n++ }
    out.push({i: u.i, pixels: at.length, kept, edge: n ? Math.min(ef / Math.max(eb, 1), 1.5) : 1, burnt: burnt / at.length}) }
  let cover = 0, white = 0, n = 0
  for (let y = Math.floor(h * 0.08); y < h * 0.8; y++) for (let q = 0; q < w; q++) { const k = (y * w + q) * 4; n++; if (far(full, bare, k) > 90) cover++; if (Math.min(full[k], full[k + 1], full[k + 2]) > 215) white++ }
  return {url, body, out, cover: cover / n, white: white / n}
}
async function measure(name) {
  const book = JSON.parse(fs.readFileSync(BOOK)), want = o.moments === undefined ? book.map((_, i) => i) : list(o.moments), dir = `shots/clarity/${name}`
  fs.mkdirSync(dir, {recursive: true})
  // one page for each match, its moments in order
  const runs = [...new Set(want.map(i => book[i].seed))].map(seed => want.filter(i => book[i].seed === seed).sort((a, b) => book[a].at - book[b].at)), done = []
  await Promise.all(Array.from({length: o.jobs}, async () => { while (runs.length) { const run = runs.shift(), g = await open({width: W, height: H, file: o.file, quiet: true})
    await g.call('begin', book[run[0]].champ, 4, book[run[0]].seed)
    let at = 0
    for (const i of run) { const m = book[i]
      if (o.quick) { const now = () => g.call('told', 5)
        await g.run(0.2); while (await now() < m.tick - 380) await g.call('rush', 5)
        for (let n; (n = m.tick - await now()) > 0;) await g.frames(n, 1 / 30, true)
      } else await g.run(m.at - at)
      at = m.at
      await g.shot()                                   // the lens moves only while pictures are drawn
      const ten = near(await truth(g), W, H), r = await g.page.evaluate(look, [W, H, ten])
      fs.writeFileSync(`${dir}/${String(i).padStart(2, '0')}.png`, Buffer.from(r.url.slice(22), 'base64'))
      fs.writeFileSync(`${dir}/${String(i).padStart(2, '0')}-body.png`, Buffer.from(r.body.slice(22), 'base64'))
      done.push({moment: i, ...m, tick: await g.call('told', 5), load: await g.page.evaluate(() => [0, 1, 2, 3, 4].map(k => leyfall.x.fx_load(leyfall.state, k))), cover: r.cover, white: r.white, ten: ten.map(u => ({...u, ...(r.out.find(x => x.i === u.i) ?? {pixels: 0})}))}) }
    await g.close() } }))
  done.sort((a, b) => a.moment - b.moment)
  fs.writeFileSync(`${dir}/${name}.json`, JSON.stringify(done, null, 1))
  table(name, done)
}
const pct = x => String(Math.round(x * 100)).padStart(4) + '%'
function sums(done) { const all = done.flatMap(m => m.ten.filter(u => u.pixels)), low = all.map(u => u.kept).sort((a, b) => a - b)
  return {kept: mean(low), worst: mean(low.slice(0, Math.ceil(low.length / 4))), edge: mean(all.map(u => u.edge)), burnt: mean(all.map(u => u.burnt)), lost: all.filter(u => u.kept < 0.4).length / Math.max(all.length, 1), cover: mean(done.map(m => m.cover)), white: mean(done.map(m => m.white)), n: all.length} }
function table(name, done) {
  console.log(`${name}: moment  match  time   seen   kept  worst   edge  burnt  | covered  white`)
  for (const m of done) { const s = sums([m]); console.log(`  ${String(m.moment).padStart(6)}  ${String(m.seed).padStart(5)}  ${Math.floor(m.at / 60)}:${String(Math.floor(m.at % 60)).padStart(2, '0')}  ${String(s.n).padStart(4)}   ${pct(s.kept)}  ${pct(s.worst)}  ${pct(s.edge)}  ${pct(s.burnt)}  |  ${pct(s.cover)}  ${pct(s.white)}`) }
  const s = sums(done); console.log(`     all ${done.length} moments, ${s.n} champions: kept ${pct(s.kept)}, the worst quarter ${pct(s.worst)}, lost from sight ${pct(s.lost)}, edge ${pct(s.edge)}, burnt ${pct(s.burnt)}, picture covered ${pct(s.cover)}, white ${pct(s.white)}`)
  const by = NAMES.map((n, c) => [n, mean(done.flatMap(m => m.ten.filter(u => u.pixels && u.who === c).map(u => u.kept)))]).sort((a, b) => a[1] - b[1]); console.log('     kept by champion: ' + by.map(([n, k]) => `${n}${pct(k)}`).join(', '))
}
const load = n => JSON.parse(fs.readFileSync(`shots/clarity/${n}/${n}.json`))
async function versus(a, b) { table(a, load(a)); table(b, load(b))
  const {chromium} = (await import('node:module')).createRequire(import.meta.url)('playwright'), br = await chromium.launch(), p = await br.newPage()
  fs.mkdirSync('shots/clarity/vs', {recursive: true})
  for (const m of load(b)) { const f = n => 'data:image/png;base64,' + fs.readFileSync(`shots/clarity/${n}/${String(m.moment).padStart(2, '0')}.png`, 'base64')
    const url = await p.evaluate(async ([a, b]) => { const c = document.createElement('canvas'), x = c.getContext('2d'), im = await Promise.all([a, b].map(async s => { const i = new Image(); i.src = s; await i.decode(); return i }))
      c.width = im[0].width * 2 + 8; c.height = im[0].height; x.drawImage(im[0], 0, 0); x.drawImage(im[1], im[0].width + 8, 0); return c.toDataURL('image/jpeg', 0.9) }, [f(a), f(b)])
    fs.writeFileSync(`shots/clarity/vs/${String(m.moment).padStart(2, '0')}.jpg`, Buffer.from(url.slice(23), 'base64')) }
  await br.close(); console.log('shots/clarity/vs/*.jpg: left ' + a + ', right ' + b) }
/// Two tests for people who do not know the fights. With all the time in the world everybody reads the names on the bars, so neither shows them:
/// bodies   nothing of the interface      glance   everything, as blurred as what one catches beside the point one looks at
async function quiz(name) { const dir = `shots/clarity/${name}/quiz`, two = n => String(n).padStart(2, '0')
  const {chromium} = (await import('node:module')).createRequire(import.meta.url)('playwright'), br = await chromium.launch(), p = await br.newPage()
  for (const k of ['bodies', 'glance']) fs.mkdirSync(`${dir}/${k}`, {recursive: true})
  for (const m of load(name)) { const n = two(m.moment); fs.copyFileSync(`shots/clarity/${name}/${n}-body.png`, `${dir}/bodies/${n}.png`)
    const url = await p.evaluate(async s => { const i = new Image(); i.src = s; await i.decode(); const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = i.width; c.height = i.height
      x.filter = `blur(${i.width / 480}px)`; x.drawImage(i, 0, 0); return c.toDataURL('image/png') }, 'data:image/png;base64,' + fs.readFileSync(`shots/clarity/${name}/${n}.png`, 'base64'))
    fs.writeFileSync(`${dir}/glance/${n}.png`, Buffer.from(url.slice(22), 'base64')) }
  await br.close()
  console.log(`${dir}/{bodies,glance}/*.png. Answer as {"00": [{"who": "Kessa", "side": "friend", "foe" or "unknown", "x": 640, "y": 300, "hp": 0.6}, ...], ...} with the middle of each body in pixels of a ${W}x${H} picture and health from 0 to 1.`) }
/// ANSWERS.json as `quiz` prints it. A champion counts as found when an answer lies within half its height and a bit.
function mark(name, file) { const said = JSON.parse(fs.readFileSync(file)); let n = 0, found = 0, who = 0, side = 0, hp = [], extra = 0
  for (const m of load(name)) { const a = (said[String(m.moment).padStart(2, '0')] ?? []).map(x => ({...x}))
    for (const u of m.ten.filter(u => u.i < 10)) { n++
      const cx = (u.foot[0] + u.head[0]) / 2, cy = (u.foot[1] + u.head[1]) / 2, reach = Math.max(u.foot[1] - u.head[1], 40) * 0.5 + 24
      const hits = a.filter(x => !x.used && Math.hypot(x.x - cx, x.y - cy) < reach).sort((p, q) => (q.who === NAMES[u.who]) - (p.who === NAMES[u.who]) || Math.hypot(p.x - cx, p.y - cy) - Math.hypot(q.x - cx, q.y - cy))
      if (!hits.length) continue
      const x = hits[0]; x.used = true; found++; if (x.who === NAMES[u.who]) who++; if (x.side === (u.side === 0 ? 'friend' : 'foe')) side++; if (x.hp >= 0) hp.push(Math.abs(x.hp - u.hp)) }
    extra += a.filter(x => !x.used).length }
  console.log(`${name}: ${n} champions. found ${pct(found / n)}, named rightly ${pct(who / n)}, side right ${pct(side / n)}, health off by ${pct(mean(hp))} on average, ${extra} seen that were not there`) }

if (words[0] === 'find') await find()
else if (words[0] === 'vs') await versus(words[1], words[2])
else if (words[0] === 'quiz') await quiz(words[1])
else if (words[0] === 'mark') mark(words[1], words[2])
else await measure(words[0] ?? 'now')
