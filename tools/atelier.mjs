// Contact sheets of any model, for judging sculpture and movement.
//   node tools/atelier.mjs MESH [turn|acts|run|attack|q|w|e|r|death|act=N|all|lands] [key=value ...]
//     turn    eight views around (default)      acts   one picture of every act
//     run, attack, q, w, e, r, death...         twelve moments of that act
//     lands   one view on untouched land, on Dawn's and on Dusk's
//     fates   hurt, gathering power, unseen, dissolving, and each of the six magics lying on it, thin and thick
//   keys: out=NAME  yaw=0.6  pitch=0.35  away=9  high=0.9  team=0|1  land=-1..1  cell=360  n=0  charge=0:1,1:0.5  cols=4  game=1 (the match camera)
// Mesh numbers: see packages/wire (0-9 champions, 10-29 their extras, 30-37 minions, 38-43 beasts, 46-49 towers and wells).
//   node tools/atelier.mjs faces     the heads the interface shows, as the game paints them (X_FACES)
//   node tools/atelier.mjs paint [near|wall] [key=value ...]
//     near    every material close up, in the order of wire.M_* (mats=1,2,7 picks some)     wall   all of them, on the three kinds of land
import {open} from './harness.mjs'
const args = process.argv.slice(2), paint = args[0] === 'paint'
const heads = args[0] === 'faces', mesh = paint ? 55 : heads ? -1 : +(args[0] ?? 0), rest = args.slice(1)
const o = {yaw:.6, pitch:.3, away:9, high:.9, team:0, land:0, cell:360, n:0, cols:4}
let what = paint ? 'near' : 'turn'
if (heads) { what = 'sheet'; o.cell = 1024 }
if (paint) Object.assign(o, {away:4.6, high:.52, pitch:.5, yaw:.15, cell:240, cols:7})
const given = Object.fromEntries(rest.map(a => { const [k, v] = a.split('='); if (v === undefined) what = k; return [k, isNaN(v) ? v : +v] }).filter(([, v]) => v !== undefined))
if (given.act !== undefined) what = given.act
if (paint && what === 'wall') Object.assign(o, {away:20, pitch:.96, yaw:0, high:0, cell:560, cols:1})
if (given.game) Object.assign(o, {pitch:.96, away:14})
Object.assign(o, given)
const ACTS = {idle:0, run:1, attack:2, q:3, w:4, e:5, r:6, held:7, death:8, home:9, joy:10, spawn:11, blink:12}
const LENGTH = {run:1.2, attack:.8, q:.6, w:.6, e:.6, r:1, death:1.6, idle:3}
const cells = []
const cell = (act, t, extra = {}) => cells.push({act, t, time:3 + t * (LENGTH[Object.keys(ACTS)[act]] ?? 1), yaw:o.yaw, pace:act === 1 ? 1 : 0, whirl:0, n:o.n, land:o.land, team:o.team, ...extra})
const lands = extra => { for (const [land, team] of [[0, 0], [1, 0], [-1, 1]]) cell(0, 0, {land, team, ...extra}) }
if (paint && what === 'near') for (const m of o.mats === undefined ? Array(27).keys() : String(o.mats).split(',')) cell(0, 0, {n:+m + 1})
else if (what === 'wall' || what === 'lands') { lands(); if (what === 'lands') o.cols = 3 }
else if (heads) cell(0, 0)
else if (what === 'turn') for (let i = 0; i < 8; i++) cell(0, 0, {yaw:i * Math.PI / 4, time:3})
else if (what === 'fates') { for (const f of [[4, .5], [6, 1], [7, .42], [5, .2], [5, .5], [5, .75], ...[1, 2, 3, 4, 5, 6].map(m => [8, m * 10 + 3]), ...[1, 2, 3, 4, 5, 6].map(m => [8, m * 10 + 9])]) cell(0, 0, {fate:f}); o.cols = 6 }
else if (what === 'acts') for (const a of Object.values(ACTS)) cell(a, .45)
else if (what === 'all') { for (const a of [1, 2, 3, 4, 5, 6, 8]) for (let i = 0; i < 6; i++) cell(a, i / 5); o.cols = 6 }
else { const a = typeof what === 'number' ? what : ACTS[what]; if (a === undefined) throw Error('Unknown sheet ' + what); for (let i = 0; i < 12; i++) cell(a, i / 11) }
const wide = o.wide ?? (what === 'wall' ? 1.9 : 1), W = Math.round(o.cell * wide), H = o.cell
const cols = Math.min(o.cols, cells.length)
const g = await open({width:W, height:H, query:'only=' + (heads ? '0,1,2,3,4,5,6,7,8,9,160,163,166' : mesh) + ',61,64'})
await g.page.evaluate(([w, h]) => { const c = globalThis.sheet = document.createElement('canvas'); c.width = w; c.height = h; globalThis.pen = c.getContext('2d') }, [W * cols, H * Math.ceil(cells.length / cols)])
for (const [i, c] of cells.entries()) {
  await g.call('sit', mesh, c.act, c.t, c.n, c.time, c.yaw, o.pitch, o.away, o.high, c.team, c.land, c.pace, c.whirl)
  if (o.charge) for (const p of String(o.charge).split(',')) await g.call('charge', ...p.split(':').map(Number))
  if (c.fate) await g.call('charge', ...c.fate)
  await g.page.evaluate(([w, h, x, y, turned]) => { leyfall.frame(0, w, h, 1); if (leyfall.error) throw Error(leyfall.error); pen.setTransform(1, 0, 0, turned ? -1 : 1, x, turned ? y + h : y); pen.drawImage(document.getElementById('view'), 0, 0) }, [W, H, i % cols * W, Math.floor(i / cols) * H, heads])
}
const name = o.out ?? `${paint ? 'paint' : heads ? 'faces' : 'model' + mesh}-${what}`
const fs = await import('node:fs')
fs.mkdirSync('shots', {recursive:true})
fs.writeFileSync(`shots/${name}.png`, Buffer.from((await g.page.evaluate(() => sheet.toDataURL('image/png'))).slice(22), 'base64'))
const s = await g.stats()
console.log(`shots/${name}.png  made in ${s.times[mesh]} ms, ${Math.round(s.triangles / 1000)}k triangles in all passes`)
await g.close()
if (g.errors.length) process.exitCode = 1
