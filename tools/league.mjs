// How even are the champions? Plays many matches between bots, every draw twice with the sides swapped, and says how sure the answer is.
// Build first:  $SLIME build packages/arena --target native --release --opt speed -o build/native
//   node tools/league.mjs [matches=96] [from=1] [jobs=3] [skill=3] [save=NAME] [vs=NAME] [arena=PATH]
// save=NAME keeps the matches in build/league/NAME.jsonl as they end, so a run that is cut off still counts; running it again goes on where it stopped.
// vs=NAME compares with the same draws of an earlier run: that needs far fewer matches than two tables side by side.
import {spawn} from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
process.chdir(path.join(import.meta.dirname, '..'))
const NAMES = ['Kessa', 'Mossgar', 'Ysmere', 'Veyra', 'Kindle', 'Thimble', 'Azhur', 'Tock', 'Halvard', 'Oolo']
const o = {matches: 96, from: 1, jobs: 3, skill: 3, arena: 'build/native/arena'}
for (const a of process.argv.slice(2)) { const [k, v] = a.split('='); if (v === undefined) o.matches = +k; else o[k] = isNaN(v) ? v : +v }
const file = n => `build/league/${n}.jsonl`
const read = n => fs.existsSync(file(n)) ? fs.readFileSync(file(n), 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l)) : []
const got = new Map((o.save ? read(o.save) : []).map(m => [m.seed + '/' + m.swapped, m]))
fs.mkdirSync('build/league', {recursive: true})
const faults = []
function take(line) {
  if (/something is wrong|stuck|jumped/.test(line)) faults.push(line.trim())
  if (!line.startsWith('row ')) return
  const [, seed, swapped, secs, winner, ...ten] = line.split(' ')
  const m = {seed: +seed, swapped: +swapped, secs: +secs, winner: +winner, ten: ten.map(t => t.split(':').map(Number))}
  if (got.has(m.seed + '/' + m.swapped)) return
  got.set(m.seed + '/' + m.swapped, m)
  if (o.save) fs.appendFileSync(file(o.save), JSON.stringify(m) + '\n')
}
const draws = []; for (let s = o.from; s < o.from + Math.ceil(o.matches / 2); s++) if (!got.has(s + '/0') || !got.has(s + '/1')) draws.push(s)
const t0 = Date.now()
await Promise.all(Array.from({length: o.jobs}, async () => { while (draws.length) { const s = draws.shift()
  await new Promise((done, fail) => { const p = spawn('nice', ['-n', '5', o.arena, 'league', s, 1, o.skill]); let rest = ''
    p.stdout.on('data', d => { const l = (rest + d).split('\n'); rest = l.pop(); l.forEach(take) }); p.stderr.on('data', d => process.stderr.write(d))
    p.on('error', fail); p.on('close', c => { if (c) faults.push(`draw ${s} ended with ${c}`); done() }) }) } }))
const all = [...got.values()].filter(m => m.seed >= o.from && m.seed < o.from + Math.ceil(o.matches / 2))

const mean = a => a.reduce((x, y) => x + y, 0) / Math.max(a.length, 1)
// The two matches of a draw are not independent, so the error is taken over draws.
function spread(list) { const by = new Map(); for (const [seed, v] of list) by.set(seed, [...(by.get(seed) ?? []), v])
  const d = [...by.values()].map(mean), m = mean(d); return [m, 1.96 * Math.sqrt(d.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(d.length - 1, 1) / Math.max(d.length, 1))] }
/// What a champion is worth when everybody else is equal: a logistic fit over who stood on which side. In points of winning chance.
function worth(ms) { const b = Array(11).fill(0)
  for (let n = 0; n < 60; n++) { const g = Array(11).fill(0), H = Array.from({length: 11}, () => Array(11).fill(0))
    for (const m of ms) { if (m.winner < 0) continue
      const x = Array(11).fill(0); m.ten.forEach((t, i) => x[t[0]] += i < 5 ? 1 : -1); x[10] = 1
      const p = 1 / (1 + Math.exp(-x.reduce((s, v, i) => s + v * b[i], 0))), y = m.winner === 0 ? 1 : 0
      for (let i = 0; i < 11; i++) { g[i] += (y - p) * x[i]; for (let j = 0; j < 11; j++) H[i][j] += p * (1 - p) * x[i] * x[j] } }
    for (let i = 0; i < 11; i++) { g[i] -= 0.5 * b[i]; H[i][i] += 0.5 }
    const step = solve(H, g); step.forEach((v, i) => b[i] += v); if (Math.max(...step.map(Math.abs)) < 1e-6) break }
  return b.map(v => (1 / (1 + Math.exp(-v)) - 0.5) * 100) }
function solve(A, y) { const n = y.length, M = A.map((r, i) => [...r, y[i]])
  for (let i = 0; i < n; i++) { let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(M[r][i]) > Math.abs(M[p][i])) p = r; [M[i], M[p]] = [M[p], M[i]]
    for (let r = 0; r < n; r++) if (r !== i) { const f = M[r][i] / M[i][i]; for (let c = i; c <= n; c++) M[r][c] -= f * M[i][c] } }
  return M.map((r, i) => r[n] / r[i]) }
const of = (ms, c, f) => ms.flatMap(m => m.ten.map((t, i) => [t, i]).filter(([t]) => t[0] === c).map(([t, i]) => [m.seed, f(t, m, i)]))
const won = (t, m, i) => m.winner === (i < 5 ? 0 : 1) ? 100 : 0
const pad = (s, n) => String(s).padStart(n), one = x => x.toFixed(1)
const w = worth(all), before = o.vs ? new Map(read(o.vs).map(m => [m.seed + '/' + m.swapped, m])) : null
const pairs = before ? all.filter(m => before.has(m.seed + '/' + m.swapped)) : []
console.log(`champion    wins          worth   k / d / a          lv   dealt  taken healed   gold  surges   top mid low wild${before ? `   against ${o.vs} (${pairs.length} matches)` : ''}`)
for (let c = 0; c < 10; c++) { const [m, e] = spread(of(all, c, won)), a = f => mean(of(all, c, f).map(x => x[1])), min = k => a((t, m) => t[k] / m.secs * 60)
  const at = p => { const l = of(all.filter(m => m.ten.some(t => t[0] === c && t[1] === p)), c, won); return l.length ? pad(Math.round(mean(l.map(x => x[1]))), 4) : '   -' }
  let more = ''
  if (before) { const [d, de] = spread(pairs.flatMap(m => { const b = before.get(m.seed + '/' + m.swapped); return of([m], c, won).map(([s, v]) => [s, v - of([b], c, won)[0][1]]) })); more = `   ${d >= 0 ? '+' : ''}${one(d)} ± ${one(de)}` }
  console.log(`${NAMES[c].padEnd(9)} ${pad(Math.round(m), 4)}% ± ${pad(one(e), 4)}  ${pad((w[c] >= 0 ? '+' : '') + one(w[c]), 6)}  ${pad(one(a(t => t[3])), 4)} ${pad(one(a(t => t[4])), 4)} ${pad(one(a(t => t[5])), 4)}   ${pad(one(a(t => t[2])), 4)}  ${pad(Math.round(min(7)), 5)}  ${pad(Math.round(min(8)), 5)}  ${pad(Math.round(min(9)), 5)}  ${pad(Math.round(min(10)), 5)}  ${pad(one(a(t => t[11])), 5)}   ${[0, 1, 2, 3].map(at).join('')}${more}`) }
const ended = all.filter(m => m.winner >= 0), [dawn, de] = spread(ended.map(m => [m.seed, m.winner === 0 ? 100 : 0]))
console.log(`\n${all.length} matches in ${((Date.now() - t0) / 1000).toFixed(0)} s: Dawn wins ${Math.round(dawn)}% ± ${one(de)}, ${all.length - ended.length} without an end, ${Math.floor(mean(all.map(m => m.secs)) / 60)}:${pad(Math.round(mean(all.map(m => m.secs)) % 60), 2).replace(' ', '0')} on average (${Math.round(Math.min(...all.map(m => m.secs)) / 60)} to ${Math.round(Math.max(...all.map(m => m.secs)) / 60)} min)`)
if (faults.length) console.log(`${faults.length} faults:\n  ` + faults.slice(0, 12).join('\n  '))
