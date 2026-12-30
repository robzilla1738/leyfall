// Measures what a land is furnished with, straight from the forge, and writes the tables packages/land needs to know before anything is made:
// how far each prop reaches (EXTENT) and how many triangles its coarser levels save (SAVES).
//   node tools/wares.mjs [LAND...]            says what is out of date
//   node tools/wares.mjs [LAND...] write      puts it right; then build again
import fs from 'node:fs'
const write = process.argv.includes('write'), lands = process.argv.slice(2).filter(a => a !== 'write').map(Number)
const FILES = ['packages/land/src/yard.slime', 'packages/land/src/cinder.slime', 'packages/land/src/frozen.slime']
const {instance:{exports:x}} = await WebAssembly.instantiate(fs.readFileSync('build/forge.wasm'))
const slice = (n, T) => { const at = x.__slime_bump_alloc(n * 4, 16), ref = x.__slime_bump_alloc(8, 8); new Uint32Array(x.memory.buffer, ref, 2).set([at, n]); return {ref, get data() { return new T(x.memory.buffer, at, n) }} }
const corners = slice(8 * 130000, Uint32Array), indices = slice(800000, Uint32Array), told = slice(256, Int32Array)
for (const land of lands.length ? lands : [0, 1, 2]) {
  const extent = [], saves = [], lines = []
  let all = 0, slow = 0
  for (let k = 0; k < 60; k++) {
    const t = performance.now()
    x.model(10000 * land + (k < 40 ? 70 + k : 70 + k), corners.ref, indices.ref, told.ref)
    const ms = performance.now() - t, [n, m, big, whole, pieces] = told.data, cuts = [...told.data.slice(5, 6 + pieces)], size = i => cuts.length > 2 ? (cuts[i + 2] - cuts[i]) / 3 : whole / 3
    if (big || !n) console.log(`land ${land}, kind ${k}: ${big ? 'too big' : 'empty'}`)
    const f = new Float32Array(corners.data.buffer, corners.data.byteOffset, n * 8), ix = indices.data
    let wide = 0, high = 0
    for (let i = 0; i < whole; i++) { const c = ix[i] * 8; wide = Math.max(wide, Math.hypot(f[c], f[c + 2])); high = Math.max(high, f[c + 1]) }
    if (k < 40) extent.push([Math.ceil(wide * 100 + 1) / 100, Math.ceil(high * 100 + 1) / 100])
    saves.push([cuts.length > 4 ? size(0) - size(2) : 0, cuts.length > 6 ? size(2) - size(4) : 0].map(v => v < 20 ? 0 : v < 60 ? Math.round(v) : Math.round(v / 10) * 10))
    all += size(0); if (ms > slow) slow = ms
    lines.push(`${k}: ${size(0)} (${saves[k]}) ${extent[k] ?? ''} ${ms.toFixed(0)} ms`)
  }
  const list = (a, w) => a.map((p, i) => (i && i % 8 === 0 ? '\n    ' : i ? ' ' : '') + `vec2(${p.map(v => w ? v.toFixed(2) : v.toFixed(1)).join(', ')})`).join(',')
  let text = fs.readFileSync(FILES[land], 'utf8')
  const was = text
  text = text.replace(/EXTENT: \[vec2; 40\] = \[[^\]]*\]/, 'EXTENT: [vec2; 40] = [' + list(extent, 1) + ']').replace(/SAVES: \[vec2; 60\] = \[[^\]]*\]/, 'SAVES: [vec2; 60] = [' + list(saves, 0) + ']')
  console.log(`land ${land}: ${all} triangles in sixty models, the slowest took ${slow.toFixed(0)} ms. ${text === was ? 'All as written.' : write ? 'Written.' : 'Out of date.'}`)
  if (process.env.EACH) console.log(lines.join('\n'))
  if (write) fs.writeFileSync(FILES[land], text)
}
