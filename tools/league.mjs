// How even are the champions? Plays many matches between bots, every draw twice with the sides swapped, and says how sure the answer is.
// Build first:  $SLIME build packages/arena --target native --release --opt speed -o build/native
//   node tools/league.mjs [matches=96] [from=1] [jobs=3] [skill=3] [land=0] [save=NAME] [vs=NAME] [arena=PATH]
// save=NAME keeps the matches in build/league/NAME.jsonl as they end, so a run that is cut off still counts; running it again goes on where it stopped.
// vs=NAME compares with the same draws of an earlier run: that needs far fewer matches than two tables side by side.
// why=1 adds where harm comes from, what hits, how people fall, short and long matches, and how often the side that leads early wins (packages/arena/src/why.slime).
import {spawn} from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
process.chdir(path.join(import.meta.dirname, '..'))
const NAMES = ['Kessa', 'Mossgar', 'Ysmere', 'Veyra', 'Kindle', 'Thimble', 'Azhur', 'Tock', 'Halvard', 'Oolo', 'Solenne', 'Vanda', 'Murmur'], N = NAMES.length
const o = {matches: 96, from: 1, jobs: 3, skill: 3, land: 0, arena: 'build/native/arena'}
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
  const m = {seed: +seed, swapped: +swapped, secs: +secs, winner: +winner, ten: ten.slice(0, 10).map(t => t.split(':').map(Number)), all: (ten[10] ?? '').split(':').map(Number)}
  if (got.has(m.seed + '/' + m.swapped)) return
  got.set(m.seed + '/' + m.swapped, m)
  if (o.save) fs.appendFileSync(file(o.save), JSON.stringify(m) + '\n')
}
const draws = []; for (let s = o.from; s < o.from + Math.ceil(o.matches / 2); s++) if (!got.has(s + '/0') || !got.has(s + '/1')) draws.push(s)
const t0 = Date.now()
await Promise.all(Array.from({length: o.jobs}, async () => { while (draws.length) { const s = draws.shift()
  await new Promise((done, fail) => { const p = spawn('nice', ['-n', '5', o.arena, 'league', s, 1, o.skill, o.land]); let rest = ''
    p.stdout.on('data', d => { const l = (rest + d).split('\n'); rest = l.pop(); l.forEach(take) }); p.stderr.on('data', d => process.stderr.write(d))
    p.on('error', fail); p.on('close', c => { if (c) faults.push(`draw ${s} ended with ${c}`); done() }) }) } }))
const all = [...got.values()].filter(m => m.seed >= o.from && m.seed < o.from + Math.ceil(o.matches / 2))

const mean = a => a.reduce((x, y) => x + y, 0) / Math.max(a.length, 1)
// The two matches of a draw are not independent, so the error is taken over draws.
function spread(list) { const by = new Map(); for (const [seed, v] of list) by.set(seed, [...(by.get(seed) ?? []), v])
  const d = [...by.values()].map(mean), m = mean(d); return [m, 1.96 * Math.sqrt(d.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(d.length - 1, 1) / Math.max(d.length, 1))] }
/// What a champion is worth when everybody else is equal: a logistic fit over who stood on which side. In points of winning chance.
function worth(ms) { const b = Array(N + 1).fill(0)
  for (let n = 0; n < 60; n++) { const g = Array(N + 1).fill(0), H = Array.from({length: N + 1}, () => Array(N + 1).fill(0))
    for (const m of ms) { if (m.winner < 0) continue
      const x = Array(N + 1).fill(0); m.ten.forEach((t, i) => x[t[0]] += i < 5 ? 1 : -1); x[N] = 1
      const p = 1 / (1 + Math.exp(-x.reduce((s, v, i) => s + v * b[i], 0))), y = m.winner === 0 ? 1 : 0
      for (let i = 0; i < N + 1; i++) { g[i] += (y - p) * x[i]; for (let j = 0; j < N + 1; j++) H[i][j] += p * (1 - p) * x[i] * x[j] } }
    for (let i = 0; i < N + 1; i++) { g[i] -= 0.5 * b[i]; H[i][i] += 0.5 }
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
for (let c = 0; c < N; c++) { const [m, e] = spread(of(all, c, won)), a = f => mean(of(all, c, f).map(x => x[1])), min = k => a((t, m) => t[k] / m.secs * 60)
  const at = p => { const l = of(all.filter(m => m.ten.some(t => t[0] === c && t[1] === p)), c, won); return l.length ? pad(Math.round(mean(l.map(x => x[1]))), 4) : '   -' }
  let more = ''
  if (before) { const [d, de] = spread(pairs.flatMap(m => { const b = before.get(m.seed + '/' + m.swapped); return of([m], c, won).map(([s, v]) => [s, v - of([b], c, won)[0][1]]) })); more = `   ${d >= 0 ? '+' : ''}${one(d)} ± ${one(de)}` }
  console.log(`${NAMES[c].padEnd(9)} ${pad(Math.round(m), 4)}% ± ${pad(one(e), 4)}  ${pad((w[c] >= 0 ? '+' : '') + one(w[c]), 6)}  ${pad(one(a(t => t[3])), 4)} ${pad(one(a(t => t[4])), 4)} ${pad(one(a(t => t[5])), 4)}   ${pad(one(a(t => t[2])), 4)}  ${pad(Math.round(min(7)), 5)}  ${pad(Math.round(min(8)), 5)}  ${pad(Math.round(min(9)), 5)}  ${pad(Math.round(min(10)), 5)}  ${pad(one(a(t => t[11])), 5)}   ${[0, 1, 2, 3].map(at).join('')}${more}`) }
const ended = all.filter(m => m.winner >= 0), [dawn, de] = spread(ended.map(m => [m.seed, m.winner === 0 ? 100 : 0]))
console.log(`\n${all.length} matches in ${((Date.now() - t0) / 1000).toFixed(0)} s: Dawn wins ${Math.round(dawn)}% ± ${one(de)}, ${all.length - ended.length} without an end, ${Math.floor(mean(all.map(m => m.secs)) / 60)}:${pad(Math.round(mean(all.map(m => m.secs)) % 60), 2).replace(' ', '0')} on average (${Math.round(Math.min(...all.map(m => m.secs)) / 60)} to ${Math.round(Math.max(...all.map(m => m.secs)) / 60)} min)`)
if (o.why) why(all.filter(m => m.ten[0].length > 12))
/// What each champion does with its match. The places in a row are those of `row` in packages/arena/src/main.slime and `words` in why.slime.
function why(ms) { const table = (head, line) => { console.log('\n' + head); for (let c = 0; c < N; c++) console.log(NAMES[c].padEnd(9) + line(c)) }
  const a = (c, f, l = ms) => mean(of(l, c, f).map(x => x[1])), r = (x, n, d = 0) => pad(isFinite(x) ? x.toFixed(d) : '-', n), sum = (c, k) => a(c, t => t[k])
  const secs = ms.map(m => m.secs).sort((x, y) => x - y), third = q => secs[Math.floor(secs.length * q)] ?? 0
  const short = ms.filter(m => m.secs < third(1 / 3)), long = ms.filter(m => m.secs >= third(2 / 3)), win = (c, l) => { const [m, e] = spread(of(l, c, won)); return `${r(m, 4)}% ±${r(e, 3)}` }
  table(`share of its harm to champions from                      hits of its casts near a champion`, c => { const by = [...Array(6).keys()].map(q => sum(c, 24 + q)), n = by.reduce((x, y) => x + y, 0)
    return ['Q', 'W', 'E', 'R', 'attack', 'other'].map((q, i) => ` ${q}${r(by[i] / n * 100, 4)}%`).join('') + '     ' + ['Q', 'W', 'E', 'R'].map((q, i) => ` ${q}${r(sum(c, 17 + 2 * i) / sum(c, 16 + 2 * i) * 100, 4)}% of${r(sum(c, 16 + 2 * i), 4)}`).join('') })
  table(`deaths alone / at once / with R ready    held    longest  chains   given   in fights  spires   gold 10:00  level 6:00  to 8:00 won lost   wins short   and long matches (under ${(third(1 / 3) / 60).toFixed(1)}, over ${(third(2 / 3) / 60).toFixed(1)} min)`, c => { const d = a(c, t => t[4]), min = k => a(c, (t, m) => t[k] / m.secs * 60)
    return `${r(sum(c, 30) / d * 100, 9)}% ${r(sum(c, 31) / d * 100, 6)}% ${r(sum(c, 32) / d * 100, 8)}% ${r(min(33), 12, 2)} s/m ${r(sum(c, 34), 5, 2)} s ${r(sum(c, 35), 6, 2)} ${r(min(36), 7)}/m ${r(sum(c, 38) / sum(c, 37) * 100, 9)}% ${r(sum(c, 39), 8)} ${r(sum(c, 12), 11)} ${r(sum(c, 13), 11, 2)} ${r(sum(c, 14), 9, 2)} ${r(sum(c, 15), 5, 2)}   ${win(c, short)}   ${win(c, long)}` })
  const led = (l, f) => { const g = l.filter(m => m.winner >= 0 && f(m) !== null), [m, e] = spread(g.map(m => [m.seed, f(m) === m.winner ? 100 : 0])); return `${r(m, 3)}% ±${r(e, 3)} of ${g.length}` }
  const gold = k => m => m.all[k] > 0 && m.all[k] !== m.all[k + 1] ? (m.all[k] > m.all[k + 1] ? 0 : 1) : null
  console.log(`\nwins the match: who takes the first tower ${led(ms, m => m.all[0] < 0 ? null : m.all[0])}, the first Wyrm ${led(ms, m => m.all[2] < 0 ? null : m.all[2])}, who leads in gold at 5:00 ${led(ms, gold(3))}, at 10:00 ${led(ms, gold(5))}, at 15:00 ${led(ms, gold(7))}`)
  const lead = ms.filter(m => m.all[5] > 0 && m.winner >= 0).map(m => { const g = m.all[5] - m.all[6]; return [Math.abs(g), (g > 0 ? 0 : 1) === m.winner ? 1 : 0] }).sort((x, y) => x[0] - y[0])
  console.log('lead at 10:00 and wins of the leader: ' + [0, 1, 2, 3].map(k => lead.slice(Math.floor(lead.length * k / 4), Math.floor(lead.length * (k + 1) / 4))).map(l => `${r(l[0]?.[0] ?? 0, 0)}-${r(l.at(-1)?.[0] ?? 0, 0)} gold ${r(mean(l.map(x => x[1])) * 100, 0)}%`).join(', '))
  console.log(`first tower at ${(mean(ms.filter(m => m.all[0] >= 0).map(m => m.all[1])) / 60).toFixed(1)} min; ${ms.filter(m => m.secs < 720).length} matches under 12 min, ${ms.filter(m => m.secs > 1680).length} over 28`) }
if (faults.length) console.log(`${faults.length} faults:\n  ` + faults.slice(0, 12).join('\n  '))
