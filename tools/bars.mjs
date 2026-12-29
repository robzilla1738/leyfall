// Does anything one reads ever lie on something else one reads, and how calmly do the bars of champions step aside? Plays whole matches between bots
// without drawing, 30 pictures a second. A bar counts with all that belongs to it: face, level, signs. About a minute a match.
//   tools/build.sh && node tools/bars.mjs [seeds=3,12,20] [until=900] [size=1280x720]
import fs from 'node:fs'
import path from 'node:path'
process.chdir(path.join(import.meta.dirname, '..'))
const o = {seeds: '3,12,20', until: 900, size: '1280x720'}
for (const a of process.argv.slice(2)) { const [k, v] = a.split('='); o[k] = v }
const [W, H] = o.size.split('x').map(Number), pct = (n, of) => (n / Math.max(of, 1) * 100).toFixed(2) + '%'
const SAID = ['', 'word', 'banner', 'hint', 'card'], AIR = 5.5     // six pixels less what rounding takes
const {instance: {exports: x}} = await WebAssembly.instantiate(fs.readFileSync('build/play.wasm'))
const alloc = n => x.__slime_bump_alloc(n, 16)
const game = alloc(JSON.parse(fs.readFileSync('build/game.json', 'utf8')).cpu_size_bytes + (4 << 20)), keys = alloc(4096), kept = alloc(64), post = alloc(64)
x.boot(game, kept, 0, 7)
const frame = dt => { new Float32Array(x.memory.buffer, keys, 16).set([dt, W, H, 1, W / 2, H * 0.46, 0, 1, 1, 7, 0, 0, 0, 0, 0, 0]); x.frame(game, keys, 1024, post, 0) }
const meet = (a, b, air = 0) => a.x < b.x + b.w + air && b.x < a.x + a.w + air && a.y < b.y + b.h + air && b.y < a.y + a.h + air
const share = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)) / (a.w * a.h)
// the part of the picture in which one fights
const middle = {x: W * 0.25, y: H * 0.20, w: W * 0.5, h: H * 0.48}
for (const seed of o.seeds.split(',').map(Number)) {
  x.begin(game, seed % 10, 4, seed)
  let pictures = 0, crowded = 0, knots = 0, bars = 0, near = 0, touching = 0, lying = 0, away = 0, late = 0, back = 0, fastest = 0, last = [], took = 0
  let fights = 0, sums = 0, onBar = 0, onSum = 0, words = 0, wordOnBar = 0, wordOnWord = 0
  const across = {}, inMiddle = {}, onKind = {}
  const list = (n, part) => Array.from({length: n}, (_, i) => ({i, kind: x.spy(game, i, part), x: x.spy(game, i, part + 1), y: x.spy(game, i, part + 2), w: x.spy(game, i, part + 3), h: x.spy(game, i, part + 4)})).filter(q => q.kind > 0)
  for (let t = 0; t < +o.until; t += 1 / 30) {
    const began = performance.now(); frame(1 / 30); took += performance.now() - began; pictures++
    const b = Array.from({length: 10}, (_, i) => { const p = k => x.spy(game, i, k); return p(14) > 0 ? {i, x: p(12), y: p(13), w: p(14), h: p(15), dx: p(16), dy: p(17), late: Math.hypot(p(16) - p(18), p(17) - p(19))} : null })
    const on = b.filter(Boolean), sum = list(32, 20), said = list(12, 30), fight = x.spy(game, 0, 40) >= 1 && x.spy(game, 0, 3) > 0
    fights += fight; knots += x.spy(game, 0, 41) > 0.5
    for (const n of sum) { sums++; onBar += on.some(p => meet(n, p)); onSum += sum.some(m => m.i > n.i && meet(n, m)) }
    for (const s of said) { words++; if (on.some(p => meet(s, p))) { wordOnBar++; onKind[SAID[s.kind]] = (onKind[SAID[s.kind]] ?? 0) + 1 } wordOnWord += said.some(m => m.i > s.i && m.kind !== s.kind && meet(s, m)) || s.kind === 1 && said.some(m => m.i > s.i && m.kind === 1 && meet(s, m))
      if (fight && s.kind > 1) across[SAID[s.kind]] = (across[SAID[s.kind]] ?? 0) + 1
      if (fight && meet(s, middle)) inMiddle[SAID[s.kind]] = (inMiddle[SAID[s.kind]] ?? 0) + 1 }
    if (on.length > 1) { crowded++
      for (const p of on) { bars++
        away += Math.hypot(p.dx, p.dy)
        if (p.late > 40) late++
        const others = on.filter(q => q.i !== p.i), over = Math.max(0, ...others.map(q => share(p, q)))
        if (others.some(q => meet(p, q, AIR))) near++
        if (over > 0) touching++
        if (over > 0.20) lying++
        // to and fro: within 0.4 s it goes one way and the other, over its champion and in the picture. One that only rests against another does not.
        const was = last[p.i]; p.turn = [0, 0, 0, 0, 9]
        if (was?.turn) { const v = [p.dx - was.dx, p.dy - was.dy, p.x - was.x, p.y - was.y].map(q => q * 30), n = Math.hypot(v[0], v[1]), old = was.turn; fastest = Math.max(fastest, n)
          p.turn = [...old.slice(0, 4), old[4] + 1 / 30]
          if (n > 60) { if (p.turn[4] < 0.4 && v[0] * old[0] + v[1] * old[1] < 0 && v[2] * old[2] + v[3] * old[3] < 0) back++; p.turn = [...v, 0] } } } }
    last = b }
  const tell = q => Object.entries(q).map(([k, n]) => `${k} ${(n / 30).toFixed(1)} s`).join(', ') || 'nothing'
  console.log(`match ${seed} to ${Math.floor(o.until / 60)}:${String(Math.floor(o.until % 60)).padStart(2, '0')}: ${crowded} pictures with two champions or more, ${(bars / Math.max(crowded, 1)).toFixed(1)} bars in each; ${(fights / 30).toFixed(0)} s of fights, ${(knots / 30).toFixed(0)} s with small bars`)
  console.log(`   bars: ${pct(near, bars)} nearer than six pixels to another, ${pct(touching, bars)} touch it, ${pct(lying, bars)} lie on it with more than a fifth`)
  console.log(`   ${(away / Math.max(bars, 1)).toFixed(0)} px from its own place on average, ${pct(late, bars)} still on the way to where they want to be; one goes to and fro in ${(bars / 30 / Math.max(back, 1)).toFixed(0)} s, never faster than ${fastest.toFixed(0)} px a second`)
  console.log(`   numbers: ${pct(onBar, sums)} of ${sums} on a bar, ${pct(onSum, sums)} on each other. words and cards: ${pct(wordOnBar, words)} of ${words} on a bar (${tell(onKind)}), ${wordOnWord} on each other`)
  console.log(`   while champions fight and the player stands: across it ${tell(across)}; in the middle of the picture ${tell(inMiddle)}`)
  console.log(`   ${(took / pictures).toFixed(2)} ms a picture for rules, world and glass`)
}
