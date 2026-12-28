// Contact sheets of any model, for judging sculpture and movement.
//   node tools/atelier.mjs MESH [turn|acts|run|attack|q|w|e|r|death|act=N|all] [key=value ...]
//     turn    eight views around (default)      acts   one picture of every act
//     run, attack, q, w, e, r, death...         twelve moments of that act
//   keys: out=NAME  yaw=0.6  pitch=0.35  away=9  high=0.9  team=0|1  land=-1..1  cell=360  n=0  charge=0:1,1:0.5  cols=4  game=1 (the match camera)
// Mesh numbers: see packages/wire (0-9 champions, 10-29 their extras, 30-37 minions, 38-43 beasts, 46-49 towers and wells).
import {open} from './harness.mjs'
const [mesh = '0', ...rest] = process.argv.slice(2)
const o = {yaw:.6, pitch:.3, away:9, high:.9, team:0, land:.0, cell:360, n:0, cols:4}
let what = 'turn'
for (const a of rest) { const [k, v] = a.split('='); if (v === undefined) what = k; else if (k === 'act') what = +v; else o[k] = isNaN(v) ? v : +v }
if (o.game) Object.assign(o, {pitch:.96, away:14})
const ACTS = {idle:0, run:1, attack:2, q:3, w:4, e:5, r:6, held:7, death:8, home:9, joy:10, spawn:11, blink:12}
const LENGTH = {run:1.2, attack:.8, q:.6, w:.6, e:.6, r:1, death:1.6, idle:3}
const cells = []
const cell = (act, t, extra = {}) => cells.push({act, t, time:3 + t * (LENGTH[Object.keys(ACTS)[act]] ?? 1), yaw:o.yaw, pace:act === 1 ? 1 : 0, whirl:0, ...extra})
if (what === 'turn') for (let i = 0; i < 8; i++) cell(0, 0, {yaw:i * Math.PI / 4, time:3})
else if (what === 'acts') for (const a of Object.values(ACTS)) cell(a, .45)
else if (what === 'all') { for (const a of [1, 2, 3, 4, 5, 6, 8]) for (let i = 0; i < 6; i++) cell(a, i / 5); o.cols = 6 }
else { const a = typeof what === 'number' ? what : ACTS[what]; for (let i = 0; i < 12; i++) cell(a, i / 11) }
const g = await open({width:o.cell, height:o.cell, query:'only=' + mesh + ',61,64'})
await g.page.evaluate(([w, h]) => { const c = globalThis.sheet = document.createElement('canvas'); c.width = w; c.height = h; globalThis.pen = c.getContext('2d') }, [o.cell * o.cols, o.cell * Math.ceil(cells.length / o.cols)])
for (const [i, c] of cells.entries()) {
  await g.call('sit', +mesh, c.act, c.t, o.n, c.time, c.yaw, o.pitch, o.away, o.high, o.team, o.land, c.pace, c.whirl)
  if (o.charge) for (const p of String(o.charge).split(',')) await g.call('charge', ...p.split(':').map(Number))
  await g.page.evaluate(([s, x, y]) => { leyfall.frame(0, s, s, 1); if (leyfall.error) throw Error(leyfall.error); pen.drawImage(document.getElementById('view'), x, y) }, [o.cell, i % o.cols * o.cell, Math.floor(i / o.cols) * o.cell])
}
const name = o.out ?? `model${mesh}-${what}`
const fs = await import('node:fs')
fs.mkdirSync('shots', {recursive:true})
fs.writeFileSync(`shots/${name}.png`, Buffer.from((await g.page.evaluate(() => sheet.toDataURL('image/png'))).slice(22), 'base64'))
const s = await g.stats()
console.log(`shots/${name}.png  made in ${s.times[mesh]} ms`)
await g.close()
if (g.errors.length) process.exitCode = 1
