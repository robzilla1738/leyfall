// Does everything stand on the ground? Puts every model where it stands in each land, on the very ground that is drawn, and looks for rims
// that hang in the air: seen from high above nobody notices, over a champion's shoulder everybody does.
//   node tools/feet.mjs [LAND...]       a list of the worst; fails when a gap is wider than GAP
import fs from 'node:fs'
const GAP = .02, HIGH = .33, SLIT = .12, lands = process.argv.slice(2).map(Number)
const {instance:{exports:x}} = await WebAssembly.instantiate(fs.readFileSync(process.env.FORGE ?? 'build/forge.wasm'))
const slice = (n, T) => { const at = x.__slime_bump_alloc(n * 4, 16), ref = x.__slime_bump_alloc(8, 8); new Uint32Array(x.memory.buffer, ref, 2).set([at, n]); return {ref, get data() { return new T(x.memory.buffer, at, n) }} }
const corners = slice(8 * 130000, Uint32Array), indices = slice(800000, Uint32Array), told = slice(256, Int32Array), list = slice(6 * 26000, Float32Array)
const make = job => { x.model(job, corners.ref, indices.ref, told.ref); const [n, m, , whole, pieces] = told.data
  return {f:new Float32Array(corners.data.buffer, corners.data.byteOffset, n * 8).slice(), ix:indices.data.slice(0, m), whole, cuts:[...told.data.slice(5, 6 + pieces)]} }
// the drawn ground as a function: triangles in squares of one unit
function floor(land) { const {f, ix, whole} = make(10000 * land + 64), N = 200, box = Array.from({length:N * N}, () => [])
  for (let t = 0; t < whole; t += 3) { const p = [0, 1, 2].map(j => { const c = ix[t + j] * 8; return [f[c], f[c + 1], f[c + 2]] }), lo = k => Math.floor(Math.min(...p.map(q => q[k]))) + N / 2, hi = k => Math.ceil(Math.max(...p.map(q => q[k]))) + N / 2
    for (let j = lo(2); j < hi(2); j++) for (let i = lo(0); i < hi(0); i++) if (box[j * N + i]) box[j * N + i].push(p) }
  return (px, pz) => { let best = NaN
    for (const [a, b, c] of box[(Math.floor(pz) + N / 2) * N + Math.floor(px) + N / 2] ?? []) { const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]); if (Math.abs(d) < 1e-9) continue
      const u = ((b[2] - c[2]) * (px - c[0]) + (c[0] - b[0]) * (pz - c[2])) / d, v = ((c[2] - a[2]) * (px - c[0]) + (a[0] - c[0]) * (pz - c[2])) / d, w = 1 - u - v
      if (u > -1e-4 && v > -1e-4 && w > -1e-4) { const y = u * a[1] + v * b[1] + w * c[1]; if (!(best >= y)) best = y } }
    return best } }
// the open rim of a model near the ground, or for what is closed below, its lowest points
function rim({f, ix}, from, to) { const id = new Map(), at = [], sides = new Map()
  const spot = i => { const k = [0, 1, 2].map(j => Math.round(f[i * 8 + j] * 800)).join(); let v = id.get(k); if (v === undefined) { id.set(k, v = at.length); at.push([f[i * 8], f[i * 8 + 1], f[i * 8 + 2]]) } return v }
  for (let t = from; t < to; t += 3) { const v = [0, 1, 2].map(j => spot(ix[t + j])); for (let j = 0; j < 3; j++) { const [p, q] = [v[j], v[(j + 1) % 3]]; if (p !== q) { const k = p < q ? p * 1e6 + q : q * 1e6 + p; sides.set(k, (sides.get(k) ?? 0) + 1) } } }
  const open = new Set(); for (const [k, n] of sides) if (n === 1) { const p = Math.floor(k / 1e6), q = k % 1e6
    // a slit narrower than a hand is not seen
    if (Math.hypot(at[p][0] - at[q][0], at[p][2] - at[q][2]) > SLIT) { open.add(p); open.add(q) } }
  return [...open].map(v => at[v]).filter(p => p[1] < HIGH) }
let bad = 0
for (const land of lands.length ? lands : [0, 1, 2]) { const ground = floor(land)
  const n = x.standing(land, 0, list.ref), all = list.data.slice(0, n * 6), of = new Map(), worst = new Map()
  for (let i = 0; i < n; i++) { const [kind, px, py, pz, yaw, size] = all.slice(i * 6, i * 6 + 6), s = Math.sin(yaw), c = Math.cos(yaw)
    if (!of.has(kind)) { const m = make(10000 * land + 70 + kind), k = m.cuts; of.set(kind, k.length > 6 ? [[k[0], k[2]], [k[2], k[4]], [k[4], k[6]]].map(([a, b]) => rim(m, a, b)) : [rim(m, 0, m.whole)]) }
    of.get(kind).forEach((points, level) => { let gap = 0
      for (const [a, b, d] of points) { const qx = px + (a * c + d * s) * size, qz = pz + (d * c - a * s) * size, y = ground(qx, qz); gap = Math.max(gap, py + b * size - y) }
      const k = kind + (level ? '/' + level : ''), w = worst.get(k) ?? {n:0, all:0, gap:0}; w.all++; if (gap > GAP) w.n++; if (gap > w.gap) Object.assign(w, {gap, at:[px, pz].map(v => v.toFixed(1)).join(' ')}); worst.set(k, w) }) }
  const hang = [...worst].filter(([, w]) => w.gap > GAP).sort((a, b) => b[1].gap - a[1].gap)
  console.log(`land ${land}: ${n} things stand; of ${hang.length} kinds some hang in the air${hang.map(([k, w]) => `\n  ${k}: ${w.n} of ${w.all}, up to ${w.gap.toFixed(2)} at ${w.at}`).join('')}`)
  bad += hang.length
  // plants: how far their foot is above the ground, and how far it falls away under the round they cover
  const m = x.standing(land, 1, list.ref), small = list.data.slice(0, m * 6), high = new Map()
  for (let i = 0; i < m; i++) { const [kind, px, py, pz, , size] = small.slice(i * 6, i * 6 + 6), y = ground(px, pz), h = high.get(kind) ?? {all:0, n:0, gap:-9, sum:0, side:0}, r = .3 * size
    const low = Math.min(...[[r, 0], [-r, 0], [0, r], [0, -r]].map(([a, b]) => ground(px + a, pz + b)).filter(v => !isNaN(v)))
    h.all++; h.sum += py - y; if (py - low > GAP) h.n++; if (py - y > h.gap) Object.assign(h, {gap:py - y, at:[px, pz].map(v => v.toFixed(1)).join(' ')}); h.side = Math.max(h.side, py - low); high.set(kind, h) }
  console.log([...high].sort((a, b) => a[0] - b[0]).map(([k, h]) => `  plant ${k}: ${h.all}, foot at ${(h.sum / h.all).toFixed(3)} on average, ${h.gap.toFixed(2)} at most (${h.at}); a side hangs at ${h.n}, up to ${h.side.toFixed(2)}`).join('\n'))
}
process.exitCode = bad ? 1 : 0
