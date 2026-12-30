// Contact sheets of spell effects over time, on a small stage of made-up events (packages/view/src/fx/stage.slime).
//   node tools/fxsheet.mjs WHAT... [key=value ...]        one row for each WHAT, time runs to the right
//   node tools/fxsheet.mjs sprites                        every particle shape, straight from the forge
// WHAT: cast:CHAMP,SLOT (slot -1 attacks)   common:N   surge:FINISH,PRIME   state:S   bolt:LOOK   zone:LOOK[,1 for a lane]
//       verb:N,MAGIC   land:SIDE[,1 for the Slimefall]     wyrm:MAGIC,ACT (0 idle, 1 attack, 2 breath, 3 dive, 4 wakes, 5 dies)
//       common:13,1 and common:14,1 show Dawn's Spire and Heartwell in place of Dusk's     N may be a range, as in verb:0-5,2 or verb:0,0-5
// keys: out=NAME  from=0  to=1.2 (seconds after the start)  cols=8  cell=280  away=14 (36 is the match camera; 14 in a cell of 300 has its scale)
//       pitch=0.96  x=0 z=0 (what is looked at, beside the stage)  at=0.1,0.3 (exact times instead)  load=1 (prints what it cost)
//       foe=1 (seen by the one it is done to)  file=old.html (another build, to compare)
import fs from 'node:fs'
import zlib from 'node:zlib'
const KINDS = {cast:0, common:1, surge:2, state:3, bolt:4, zone:5, verb:6, land:7, wyrm:8}
const args = process.argv.slice(2), o = {from:0, to:1.2, cols:8, cell:280, away:14, pitch:.96, x:0, z:0}, rows = []
const spread = s => { const m = String(s).match(/^(-?\d+)-(\d+)$/); return m ? Array.from({length:m[2] - m[1] + 1}, (_, i) => +m[1] + i) : [+s] }
for (const a of args) {
  const [k, v] = a.split('='), [kind, rest = '0'] = a.split(':')
  if (v !== undefined) o[k] = ['at', 'out', 'file'].includes(k) ? v : +v
  else if (kind in KINDS) { const [p, q = '0'] = rest.split(','); for (const i of spread(p)) for (const j of spread(q)) rows.push([KINDS[kind], i, j]) }
}
if (args[0] === 'sprites') await sprites()
else await sheet()

async function sheet() {
  const {open} = await import('./harness.mjs')
  const times = o.at ? o.at.split(',').map(Number) : Array.from({length:o.cols}, (_, i) => o.from + (o.to - o.from) * (i + 1) / o.cols)
  // the Wyrm stays over its pool, far from the stage
  if (rows.some(r => r[0] === KINDS.wyrm)) Object.assign(o, {x:o.x + 45.5, z:o.z - .5})
  // the stage starts its effect in the fourth tick
  const start = 0.1
  const g = await open({width:o.cell, height:o.cell, file:o.file ?? 'dist/index.html', query:o.full ? '' : 'only=0,1,2,3,4,5,6,7,8,9,20,21,30,31,32,33,34,35,36,37,38,39,40,41,42,43,46,47,48,49,50,51,56,57,58,59,60,61,62,63,64,65,66,67,68,69,160,161,162,163,164,165,166,167,168'})
  await g.page.evaluate(([w, h]) => { const c = globalThis.sheet = document.createElement('canvas'); c.width = w; c.height = h; globalThis.pen = c.getContext('2d') }, [o.cell * times.length, o.cell * rows.length])
  const most = [0, 0, 0, 0]
  for (const [j, [what, a, b]] of rows.entries()) {
    await g.call('fx_try', what + (o.foe ? 100 : 0), a, b, o.away, o.pitch, o.x, o.z)
    let now = 0
    for (const [i, t] of times.entries()) {
      // sixty pictures a second, as in play; only the wanted one is drawn
      const n = Math.max(1, Math.round((t + start - now) * 60)); now += n / 60
      await g.page.evaluate(([n, s, x, y]) => { for (let k = 0; k < n; k++) leyfall.frame(1 / 60, s, s, 1, k < n - 1); if (leyfall.error) throw Error(leyfall.error); pen.drawImage(document.getElementById('view'), x, y) }, [n, o.cell, i * o.cell, j * o.cell])
      if (o.load) for (let k = 0; k < 4; k++) most[k] = Math.max(most[k], await g.call('fx_load', k))
    }
  }
  fs.mkdirSync('shots', {recursive:true})
  const name = `shots/${o.out ?? 'fx'}.png`
  fs.writeFileSync(name, Buffer.from((await g.page.evaluate(() => sheet.toDataURL('image/png'))).slice(22), 'base64'))
  console.log(name + '  at ' + times.map(t => t.toFixed(2)).join(' ') + (o.load ? `\nmost at once: ${most[0]} particles, ${most[1]} marks, ${most[2]} shapes, ${most[3]} ribbon corners` : ''))
  await g.close()
  if (g.errors.length) process.exitCode = 1
}

// Paint on a dark board, each row in one colour, bright parts showing their inner colour.
async function sprites() {
  const {instance:{exports:x}} = await WebAssembly.instantiate(fs.readFileSync('build/forge.wasm'))
  const slice = n => { const at = x.__slime_bump_alloc(n * 4, 16), ref = x.__slime_bump_alloc(8, 8); new Uint32Array(x.memory.buffer, ref, 2).set([at, n]); return {at, ref} }
  const words = slice(1024 * 1024), told = slice(16), began = performance.now()
  x.picture(7, words.ref, told.ref)
  const took = performance.now() - began
  const src = new Uint8Array(x.memory.buffer, words.at, 1024 * 1024 * 4), out = new Uint8Array(src.length)
  const inks = [[1, .35, .08], [.45, .8, 1], [1, .85, .3], [.35, .8, .25], [.6, .42, 1], [.85, .2, .45], [.8, .76, .66], [.5, .5, .55]]
  for (let i = 0; i < src.length; i += 4) {
    const px = i / 4 % 1024, py = Math.floor(i / 4 / 1024), ink = inks[py >> 7], board = (px >> 7) + (py >> 7) & 1 ? 46 : 34
    const m = src[i] / 255, core = src[i + 1] / 255, tone = src[i + 2] / 255
    for (let k = 0; k < 3; k++) { let c = ink[k] * (.35 + 1.1 * tone); c += (1 - c) * core * .85; out[i + k] = Math.min(255, 255 * c * m + board * (1 - m)) }
    out[i + 3] = 255
  }
  fs.mkdirSync('shots', {recursive:true})
  fs.writeFileSync('shots/sprites.png', png(1024, 1024, out))
  console.log('shots/sprites.png  painted in ' + Math.round(took) + ' ms')
}
function png(w, h, rgba) {
  const table = Array.from({length:256}, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ n >>> 1 : n >>> 1; return n >>> 0 })
  const crc = b => { let c = ~0; for (const x of b) c = table[(c ^ x) & 255] ^ c >>> 8; return ~c >>> 0 }
  const part = (name, data) => { const b = Buffer.concat([Buffer.from(name), data]), p = Buffer.alloc(b.length + 8); p.writeUInt32BE(data.length, 0); b.copy(p, 4); p.writeUInt32BE(crc(b), b.length + 4); return p }
  const lines = Buffer.alloc(h * (w * 4 + 1)), head = Buffer.alloc(13)
  for (let y = 0; y < h; y++) Buffer.from(rgba.buffer, rgba.byteOffset + y * w * 4, w * 4).copy(lines, y * (w * 4 + 1) + 1)
  head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head.set([8, 6, 0, 0, 0], 8)
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', head), part('IDAT', zlib.deflateSync(lines)), part('IEND', Buffer.alloc(0))])
}
