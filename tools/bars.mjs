// Do the bars of champions ever lie on each other, and how calmly do they step aside? Plays whole matches between bots without drawing, 30 pictures
// a second, and looks at every picture with two champions or more in it. About a minute a match.
//   tools/build.sh && node tools/bars.mjs [seeds=3,12,20] [until=900]
import fs from 'node:fs'
import path from 'node:path'
process.chdir(path.join(import.meta.dirname, '..'))
const o = {seeds: '3,12,20', until: 900}
for (const a of process.argv.slice(2)) { const [k, v] = a.split('='); o[k] = v }
const [W, H] = [1280, 720], pct = x => (x * 100).toFixed(2) + '%'
const {instance: {exports: x}} = await WebAssembly.instantiate(fs.readFileSync('build/play.wasm'))
const alloc = n => x.__slime_bump_alloc(n, 16)
const game = alloc(JSON.parse(fs.readFileSync('build/game.json', 'utf8')).cpu_size_bytes + (4 << 20)), keys = alloc(4096), kept = alloc(64), post = alloc(64)
x.boot(game, kept, 0, 7)
const frame = dt => { new Float32Array(x.memory.buffer, keys, 16).set([dt, W, H, 1, 640, 330, 0, 1, 1, 7, 0, 0, 0, 0, 0, 0]); x.frame(game, keys, 1024, post, 0) }
for (const seed of o.seeds.split(',').map(Number)) {
  x.begin(game, seed % 10, 4, seed)
  let pictures = 0, crowded = 0, bars = 0, touching = 0, lying = 0, away = 0, back = 0, fastest = 0, last = [], took = 0
  for (let t = 0; t < +o.until; t += 1 / 30) {
    const began = performance.now(); frame(1 / 30); took += performance.now() - began; pictures++
    const b = Array.from({length: 10}, (_, i) => { const p = k => x.spy(game, i, k); return p(14) > 0 ? {i, x: p(12), y: p(13), w: p(14), h: p(15), dx: p(16), dy: p(17)} : null })
    const on = b.filter(Boolean)
    if (on.length > 1) { crowded++
      for (const p of on) { bars++
        away += Math.hypot(p.dx, p.dy)
        const over = Math.max(0, ...on.filter(q => q.i !== p.i).map(q => Math.max(0, Math.min(p.x + p.w, q.x + q.w) - Math.max(p.x, q.x)) * Math.max(0, Math.min(p.y + p.h, q.y + q.h) - Math.max(p.y, q.y)) / (p.w * p.h)))
        if (over > 0.02) touching++
        if (over > 0.20) lying++
        // to and fro: within 0.4 s it goes one way and the other, over its champion and in the picture. One that only rests against another does not.
        const was = last[p.i]; p.turn = [0, 0, 0, 0, 9]
        if (was?.turn) { const v = [p.dx - was.dx, p.dy - was.dy, p.x - was.x, p.y - was.y].map(q => q * 30), n = Math.hypot(v[0], v[1]), old = was.turn; fastest = Math.max(fastest, n)
          p.turn = [...old.slice(0, 4), old[4] + 1 / 30]
          if (n > 60) { if (p.turn[4] < 0.4 && v[0] * old[0] + v[1] * old[1] < 0 && v[2] * old[2] + v[3] * old[3] < 0) back++; p.turn = [...v, 0] } } } }
    last = b }
  console.log(`match ${seed} to ${Math.floor(o.until / 60)}:${String(Math.floor(o.until % 60)).padStart(2, '0')}: ${crowded} pictures with two champions or more, ${(bars / Math.max(crowded, 1)).toFixed(1)} bars in each`)
  console.log(`   ${pct(touching / Math.max(bars, 1))} of them touch another in passing, ${pct(lying / Math.max(bars, 1))} lie on one with more than a fifth. ${(away / Math.max(bars, 1)).toFixed(0)} px from its own place on average`)
  console.log(`   one goes to and fro in ${(bars / 30 / Math.max(back, 1)).toFixed(0)} s, never faster than ${fastest.toFixed(0)} px a second. ${(took / pictures).toFixed(2)} ms a picture for rules, world and glass`)
}
