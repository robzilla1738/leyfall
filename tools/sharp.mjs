// Tries the watch over speed (web/sharp.mjs) on made-up machines and shows how sharp each draws over a minute. Under a second.
//   node tools/sharp.mjs
import {sharpness, pulse} from '../web/sharp.mjs'
const dice = (s => () => (s = Math.imul(s ^ s >>> 15, 2246822519) + 0x9e3779b9 | 0, (s >>> 0) / 2 ** 32))(5)
// A screen of `hz` and a card that needs `cost(q)` ms for a picture of sharpness q. A picture waits for the next beat of the screen:
// `strict` for its own (two buffers), otherwise only the queue does (three), so that 20 ms at 60 Hz come out as 17, 17, 17, 33.
function play({hz, cost, strict, least = .64, opening = hz, bad = () => 0, seconds = 60}) {
  const beat = 1000 / hz, look = sharpness(), log = [[0, 1]]
  let t = 0, owed = 0, q = 1, sum = 0, slow = 0, n = 0
  for (let i = 0; i < 30; i++) look(1000 / opening, least, true)
  while (t < seconds * 1000) {
    const need = Math.max(cost(q, t / 1000), bad(t / 1000)) * (1 + (dice() - .5) * .06)
    let ms
    if (strict) ms = Math.max(1, Math.ceil(need / beat - .02)) * beat
    else { owed += need; const beats = Math.max(1, Math.ceil(owed / beat - 1)); ms = beats * beat; owed = Math.max(0, owed - ms) }
    t += ms; n++; sum += q * ms
    const next = look(ms, least, false)
    if (next !== q) log.push([t / 1000, q = next])
  }
  return {log, end:q, mean:sum / t, pace:n / t * 1000}
}
let failed = 0
function show(name, machine, want) {
  const r = play(machine), ok = want(r)
  if (!ok) failed++
  console.log(ok ? 'ok  ' : 'FAIL', name.padEnd(58), `${Math.round(r.pace)} a second`.padEnd(14), r.log.map(([t, q]) => `${t.toFixed(0)}s:${Math.round(q * 100)}`).join(' '))
}
const always = r => r.log.length === 1, full = most => r => r.end === 1 && r.log.length <= most
const at = (q, most) => r => r.log.length <= most && [q].flat().includes(r.end)
for (const hz of [24, 30, 48, 50, 60, 75, 120, 144]) show(`a quick machine, a screen of ${hz} Hz`, {hz, cost:() => 4}, always)
show('60 Hz, but the browser saves energy and gives only 30', {hz:30, opening:60, cost:() => 4}, full(5))
for (const strict of [false, true]) { const how = strict ? ' (strict)' : ''
  show('60 Hz, 20 ms at full size and 12 at 0.8' + how, {hz:60, strict, cost:q => q > .81 ? 20 : 12}, at([.86, .74], 5))
  show('60 Hz, 3 + 22 ms by the share of pixels' + how, {hz:60, strict, cost:q => 3 + 22 * q * q}, at([.86, .74], 6))
  show('60 Hz, 3 + 26 ms' + how, {hz:60, strict, cost:q => 3 + 26 * q * q}, at([.74, .64], 6))
  show('60 Hz, 3 + 60 ms, never quick enough' + how, {hz:60, strict, cost:q => 3 + 60 * q * q}, at(.64, 7))
  show('144 Hz, 3 + 22 ms' + how, {hz:144, strict, cost:q => 3 + 22 * q * q}, at([.86, .74, .64], 6))
  show('60 Hz, 40 ms at any size' + how, {hz:60, strict, cost:() => 40}, full(5))
  show('60 Hz, 25 ms at any size' + how, {hz:60, strict, cost:() => 25}, full(5))
}
show('60 steady, 2 s of 60 ms pictures once', {hz:60, cost:() => 8, bad:t => t > 20 && t < 22 ? 60 : 0}, always)
show('60 steady, one picture of 2 s', {hz:60, cost:() => 8, bad:t => t > 20 && t < 20.05 ? 2000 : 0}, always)
show('60 steady, a hitch of 80 ms every second', {hz:60, cost:() => 8, bad:t => t % 1 < .01 ? 80 : 0}, always)
show('60 steady, 12 s of 60 ms pictures', {hz:60, cost:() => 8, bad:t => t > 5 && t < 17 ? 60 : 0}, full(6))
show('60 steady, 7 s in which fewer pixels help, two minutes', {hz:60, seconds:120, cost:(q, t) => t > 5 && t < 12 ? 40 * q * q : 8}, full(8))
show('drawn without a card: 400 ms by the share of pixels', {hz:60, cost:q => 20 + 380 * q * q}, at(.64, 6))
show('30 minutes at 3 + 22 ms', {hz:60, seconds:1800, cost:q => 3 + 22 * q * q}, at([.86, .74], 16))
// The pace of a phone: beats that come `shake` ms early or late, ten seconds, once with a hitch in the middle.
for (const [hz, rests, want, shake = .6] of [[60, false, 60], [60, false, 60, 3], [90, false, 45], [120, false, 60], [120, false, 60, 1.5], [144, false, 48], [165, false, 55], [30, false, 30], [48, false, 48], [60, true, 30], [90, true, 30], [120, true, 30]]) {
  const due = pulse(), gaps = []
  let was
  for (let i = 0; i < hz * 10; i++) { const now = i * 1000 / hz + (dice() - .5) * shake + (i > hz * 5 ? 180 : 0)
    if (due(now, rests)) { if (was !== undefined && i > 20) gaps.push(now - was); was = now } }
  const uneven = gaps.filter(g => Math.abs(g - 1000 / want) > 2 * shake).length, ok = uneven <= 2
  if (!ok) failed++
  console.log(ok ? 'ok  ' : 'FAIL', `a phone of ${hz} Hz${rests ? ' at rest in a menu' : ''} gets ${want} a second, evenly`.padEnd(58), `${uneven} uneven`)
}
// In a match, on a phone that needs `cost` ms for a picture; it hears of a beat only when it is done with that. How many pictures a second, and how many stand longer or shorter than the one before?
for (const [hz, cost, want, most, what] of [[60, 9, 60, 2, 'keeps up'], [90, 7, 90, 2, 'keeps up'], [90, 14, 45, 40, 'is too slow for all'], [90, t => t < 60 ? 8 : 14, 45, 40, 'grows hot after a minute'],
  [90, t => t < 10 || t > 40 ? 8 : 14, 90, 60, 'is busy for half a minute'], [120, 5, 60, 2, 'keeps up'], [144, 6, 72, 2, 'keeps up'], [90, () => 7 + (dice() < .03 ? 12 : 0), 90, 1e9, 'stutters now and then']]) {
  const due = pulse(), beat = 1000 / hz, times = []
  let uneven = 0, was, gap = 0
  for (let n = 0; n * beat < 180000;) { const now = n * beat, stands = due(now, false, true)
    if (stands) { if (now > 5000 && Math.abs(now - was - gap) > beat / 2) uneven++; gap = now - was; was = now; times.push(now) }
    n += Math.max(1, Math.ceil(stands ? (cost.call ? cost(now / 1000) : cost) / beat - .02 : 1)) }
  const pace = times.filter(t => t > 150000).length / 30, ok = Math.abs(pace - want) < want * .04 && uneven <= most
  if (!ok) failed++
  console.log(ok ? 'ok  ' : 'FAIL', `a phone of ${hz} Hz in a match that ${what}`.padEnd(58), `${Math.round(pace)} a second at the end, ${uneven} uneven in three minutes`)
}
process.exit(failed ? 1 : 0)
