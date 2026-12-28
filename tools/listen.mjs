// Nobody can hear in a terminal, so this measures and draws sound. Build first (tools/build.sh), then:
//   node tools/listen.mjs bank                    makes every sound, prints how long, how big and what looks wrong
//   node tools/listen.mjs table 64..95            numbers for some of them
//   node tools/listen.mjs sheet NAME what...      shots/NAME.png with a spectrogram and the waveform of each
//   node tools/listen.mjs wav what...             shots/WHAT.wav (and what the desk makes of it with `desk`)
// `what` is a number, a range 64..69, a name from packages/audio/src/names.slime without N_, or champ:3
import fs from 'node:fs'
import {wav, measure, paint, Picture} from './ears.mjs'

const source = fs.readFileSync('packages/audio/src/names.slime', 'utf8'), number = {}, name = {}
for (const [, k, v] of source.matchAll(/pub const N_([A-Z_0-9]+): i32 = (\d+)/g)) { number[k] = +v; if (+v >= 16) name[v] = k }
const champs = ['KESSA', 'MOSSGAR', 'YSMERE', 'VEYRA', 'KINDLE', 'THIMBLE', 'AZHUR', 'TOCK', 'HALVARD', 'OOLO'], acts = 'SWING STRIKE CAST-Q CAST-W CAST-E CAST-R LAND-Q LAND-W LAND-E LAND-R MORE-0 MORE-1 MORE-2 MORE-3 CALL FALL'.split(' ')
const beasts = ['GRUMBLE', 'EMBERBACK', 'WISP', 'REEDSTALKER', 'WYRM', 'HOLLOWHORN'], deeds = ['STRIKE', 'POWER', 'DIES', 'WAKES'], magics = ['EMBER', 'FROST', 'STORM', 'WILD', 'ASTRAL', 'SHADE']
const PLAYERS = {}; for (const [, k, v] of fs.readFileSync('packages/audio/src/orchestra.slime', 'utf8').matchAll(/pub const ([A-Z_]+): i32 = (4\d\d)/g)) PLAYERS[k] = +v
export function label(k) {
  if (k >= number.CHAMPIONS && k < number.CHAMPIONS + 160) return champs[k - 200 >> 4] + ' ' + acts[(k - 200) % 16]
  if (k >= number.BEASTS && k < number.BEASTS + 24) return beasts[k - 112 >> 2] + ' ' + deeds[(k - 112) % 4]
  for (const [base, words] of [[number.HIT_OF, magics], [number.PRIME, magics], [number.SURGE, magics]]) if (k >= base && k < base + 6) return name[base] + ' ' + words[k - base]
  for (const [w, base] of Object.entries(PLAYERS).reverse()) if (k >= base) return w + (k > base || k < 488 ? ' ' + (k - base) : '')
  let b = k; while (b > 0 && !name[b]) b--
  return name[b] + (b < k ? '+' + (k - b) : '')
}
export function kinds(words) {
  return words.flatMap(w => { let m
    if (m = w.match(/^champ:(\d)$/)) return Array.from({length:16}, (_, i) => 200 + m[1] * 16 + i)
    if (m = w.match(/^(\d+)\.\.(\d+)$/)) return Array.from({length:m[2] - m[1] + 1}, (_, i) => +m[1] + i)
    if (/^\d+$/.test(w)) return [+w]
    if (number[w.toUpperCase()] === undefined) throw Error('No sound called ' + w)
    return [number[w.toUpperCase()]] })
}
export async function speaker() {
  const {instance:{exports:x}} = await WebAssembly.instantiate(fs.readFileSync('build/speaker.wasm'))
  const slice = (count, Type) => { const at = x.__slime_bump_alloc(count * Type.BYTES_PER_ELEMENT, 16), ref = x.__slime_bump_alloc(8, 8); new Uint32Array(x.memory.buffer, ref, 2).set([at, count]); return {at, ref, count, get data() { return new Type(x.memory.buffer, at, count) }} }
  const list = slice(4096, Int32Array), out = slice(44100 * 12, Uint32Array), told = slice(8, Int32Array)
  const jobs = [...list.data.slice(0, x.jobs(list.ref))]
  return {x, slice, jobs,
    /// Makes one sound and unpacks it to 44100 a second, two sides.
    bake(job) {
      const began = performance.now(); x.bake(job, out.ref, told.ref)
      const took = performance.now() - began, [words, n, sides, step, back] = told.data, pcm = new Int16Array(x.memory.buffer, out.at, words * 2), l = new Float32Array(n * step), r = new Float32Array(n * step)
      for (let i = 0; i < n * step; i++) { const u = i / step, k = Math.floor(u), t = u - k, j = k + 1 < n ? k + 1 : back < 0 ? k : back; l[i] = (pcm[k * sides] * (1 - t) + pcm[j * sides] * t) / 32700; r[i] = (pcm[k * sides + sides - 1] * (1 - t) + pcm[j * sides + sides - 1] * t) / 32700 }
      return {l, r, sides, step, back:back * step, bytes:words * 4, took}
    }}
}
const say = (k, m, s) => `${String(k).padStart(3)} ${label(k).padEnd(20)} ${m.loud.toFixed(1).padStart(6)} LU ${m.peak.toFixed(1).padStart(6)} dB  laptop ${m.small.toFixed(0).padStart(3)}  crest ${m.crest.toFixed(0).padStart(2)}  attack ${String(m.attack).padStart(4)} ms  ${m.sounding.toFixed(2)}/${m.seconds.toFixed(2)} s  ${m.bright.toFixed(0).padStart(5)} Hz  low ${(m.low * 100).toFixed(0).padStart(3)}%  high ${(m.high * 100).toFixed(0).padStart(3)}%  wide ${m.wide.toFixed(2)}  ${s.sides === 2 ? 'st' : 'mo'}/${s.step} ${(s.bytes / 1024).toFixed(0).padStart(4)}k ${s.took.toFixed(0)} ms`
/// A held sound has to go on where it ends as if nothing had happened.
function seam(b) {
  if (b.back < 0) return 0
  let typical = 0; const n = b.l.length; for (let i = b.back + 1; i < n; i++) typical = Math.max(typical, Math.abs(b.l[i] - b.l[i - 1]))
  return Math.abs(b.l[b.back] - b.l[n - 1]) / typical
}
function wrong(m, b) {
  if (b.back >= 0) return seam(b) > 1.2 ? ['the seam clicks'] : []
  const w = []
  if (m.start > .004) w.push('clicks at the start'); if (m.end > .004) w.push('is cut off'); if (m.dc > .002) w.push('dc'); if (m.peak > -.05) w.push('clips')
  if (!Number.isFinite(m.loud) || m.loud < -60) w.push('silent'); if (m.seconds - m.sounding > .8) w.push('long quiet end'); if (m.small < -9) w.push('gone on a laptop')
  return w
}
if (process.argv[1]?.endsWith('listen.mjs')) {
  const [verb, ...rest] = process.argv.slice(2), s = await speaker()
  if (verb === 'bank') {
    let bytes = 0, took = 0, secs = 0; const bad = []
    for (const j of s.jobs) { const b = s.bake(j), m = measure(b.l, b.r, 44100); bytes += b.bytes; took += b.took; secs += m.seconds; const w = wrong(m, b); if (w.length) bad.push(`${j >> 3} ${label(j >> 3)} take ${j & 7}: ${w.join(', ')}`) }
    console.log(`${s.jobs.length} takes, ${secs.toFixed(0)} s of sound, made in ${(took / 1000).toFixed(1)} s, ${(bytes / 1048576).toFixed(1)} MB; memory ${(s.x.memory.buffer.byteLength / 1048576).toFixed(0)} MB`)
    console.log(bad.join('\n') || 'nothing looks wrong')
  } else if (verb === 'table') {
    for (const k of kinds(rest)) if (s.jobs.includes(k * 8)) { const b = s.bake(k * 8), m = measure(b.l, b.r, 44100); console.log(say(k, m, b), wrong(m, b).join(', ')) }
  } else if (verb === 'sheet') {
    const [file, ...what] = rest, list = kinds(what).filter(k => s.jobs.includes(k * 8)), across = Math.min(4, list.length), w = 300, h = 200
    const pic = new Picture(across * (w + 8) + 8, Math.ceil(list.length / across) * (h + 34) + 8)
    list.forEach((k, i) => { const b = s.bake(k * 8), m = measure(b.l, b.r, 44100), x = 8 + i % across * (w + 8), y = 8 + Math.floor(i / across) * (h + 34)
      pic.text(`${k} ${label(k)}  ${m.seconds.toFixed(2)}s`, x, y)
      pic.text(`${m.loud.toFixed(0)}LU ${m.bright.toFixed(0)}HZ LOW ${(m.low * 100).toFixed(0)}% A ${m.attack}MS W ${m.wide.toFixed(1)}`, x, y + 11, [150, 160, 180])
      paint(pic, x, y + 22, w, h, b.l, b.r, 44100)
      console.log(say(k, m, b), wrong(m, b).join(', ')) })
    pic.save(`shots/${file}.png`); console.log(`shots/${file}.png`)
  } else if (verb === 'wav') {
    for (const k of kinds(rest)) for (const j of s.jobs.filter(j => j >> 3 === k)) { const b = s.bake(j), f = `shots/${label(k).toLowerCase().replaceAll(' ', '-')}-${j & 7}.wav`; wav(f, b.l, b.r, 44100); console.log(f) }
  } else throw Error('What should I listen to? See the top of tools/listen.mjs')
}
