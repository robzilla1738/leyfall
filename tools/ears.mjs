// What tools/listen.mjs measures with: loudness, spectra, pictures of sound and WAV files. No packages needed.
import zlib from 'node:zlib'
import fs from 'node:fs'
import path from 'node:path'

export function wav(file, l, r, rate) {
  const n = l.length, b = Buffer.alloc(44 + n * 4)
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22)
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 4, 40)
  const s = x => Math.round(Math.max(-1, Math.min(1, x)) * 32767)
  for (let i = 0; i < n; i++) { b.writeInt16LE(s(l[i]), 44 + i * 4); b.writeInt16LE(s(r[i]), 46 + i * 4) }
  fs.mkdirSync(path.dirname(file), {recursive:true}); fs.writeFileSync(file, b)
}

// ------------------------------------------------------------------ measuring
/// The broadcasters' ear: a shelf for the highs, less of the lows (ITU-R BS.1770).
function weigh(x, rate) {
  const K = Math.tan(Math.PI * 1681.974450955533 / rate), Q = .7071752369554196, Vh = 10 ** (3.999843853973347 / 20), Vb = Vh ** .4996667741545416, a0 = 1 + K / Q + K * K
  const b0 = (Vh + Vb * K / Q + K * K) / a0, b1 = 2 * (K * K - Vh) / a0, b2 = (Vh - Vb * K / Q + K * K) / a0, a1 = 2 * (K * K - 1) / a0, a2 = (1 - K / Q + K * K) / a0
  const J = Math.tan(Math.PI * 38.13547087602444 / rate), P = .5003270373238773, y0 = 1 + J / P + J * J, c1 = 2 * (J * J - 1) / y0, c2 = (1 - J / P + J * J) / y0
  const out = new Float32Array(x.length); let u1 = 0, u2 = 0, v1 = 0, v2 = 0
  for (let i = 0; i < x.length; i++) {
    const u = x[i] - a1 * u1 - a2 * u2, y = b0 * u + b1 * u1 + b2 * u2; u2 = u1; u1 = u
    const v = y - c1 * v1 - c2 * v2; out[i] = v - 2 * v1 + v2; v2 = v1; v1 = v
  }
  return out
}
export function loudness(l, r, rate, span = .2) {
  const a = weigh(l, rate), b = weigh(r, rate), hop = Math.round(rate / 100), heat = []
  for (let i = 0; i < l.length; i += hop) { let s = 0; for (let j = i; j < Math.min(i + hop, l.length); j++) s += a[j] * a[j] + b[j] * b[j]; heat.push(s) }
  const many = Math.max(1, Math.round(span * 100)); let most = 0
  for (let i = 0; i < heat.length; i++) { let s = 0; for (let j = i; j < Math.min(i + many, heat.length); j++) s += heat[j]; most = Math.max(most, s) }
  const whole = heat.reduce((a, b) => a + b, 0) / l.length
  return {most:-.691 + 10 * Math.log10(most / (many * hop) + 1e-12), whole:-.691 + 10 * Math.log10(whole + 1e-12)}
}
export function fft(re, im) {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]] } }
  for (let len = 2; len <= n; len <<= 1) {
    const a = -2 * Math.PI / len, wr = Math.cos(a), wi = Math.sin(a), h = len >> 1
    for (let i = 0; i < n; i += len) { let cr = 1, ci = 0
      for (let k = i; k < i + h; k++) { const xr = re[k + h] * cr - im[k + h] * ci, xi = re[k + h] * ci + im[k + h] * cr
        re[k + h] = re[k] - xr; im[k + h] = im[k] - xi; re[k] += xr; im[k] += xi
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t } }
  }
}
/// What is left of it on a laptop: nothing below 180 Hz.
function thin(x, rate) {
  const out = Float32Array.from(x), g = Math.tan(Math.PI * 180 / rate), k = 1.414, a = 1 / (1 + g * (g + k))
  for (let pass = 0; pass < 2; pass++) { let s1 = 0, s2 = 0; for (let i = 0; i < out.length; i++) { const v3 = out[i] - s2, v1 = a * s1 + g * a * v3, v2 = s2 + g * v1; s1 = 2 * v1 - s1; s2 = 2 * v2 - s2; out[i] = out[i] - k * v1 - v2 } }
  return out
}
const windows = {}
const hann = n => windows[n] ??= Float32Array.from({length:n}, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / n))
/// Power by frequency around sample `at`.
export function spectrum(x, at, n) {
  const re = new Float32Array(n), im = new Float32Array(n), w = hann(n)
  for (let i = 0; i < n; i++) { const j = at - (n >> 1) + i; re[i] = j >= 0 && j < x.length ? x[j] * w[i] : 0 }
  fft(re, im)
  const p = new Float32Array(n >> 1); for (let i = 0; i < p.length; i++) p[i] = (re[i] * re[i] + im[i] * im[i]) * 16 / (n * n) / 1.5
  return p
}
const dB = x => 20 * Math.log10(Math.max(x, 1e-9))
export function measure(l, r, rate) {
  const n = l.length, m = new Float32Array(n)
  let peak = 0, dc = 0, mid = 0, side = 0
  for (let i = 0; i < n; i++) { m[i] = (l[i] + r[i]) / 2; const s = (l[i] - r[i]) / 2; peak = Math.max(peak, Math.abs(l[i]), Math.abs(r[i])); dc += m[i]; mid += m[i] * m[i]; side += s * s }
  // envelope over 2 ms
  const hop = Math.round(rate * .002), env = []
  for (let i = 0; i < n; i += hop) { let s = 0; for (let j = i; j < Math.min(n, i + hop); j++) s += l[j] * l[j] + r[j] * r[j]; env.push(Math.sqrt(s / hop / 2)) }
  const top = env.reduce((a, b) => Math.max(a, b), 0), t10 = env.findIndex(e => e > top * .1), t90 = env.findIndex(e => e > top * .9)
  let last = env.length - 1; while (last > 0 && env[last] < top * .01) last--
  // where its power is
  const size = 4096, bins = new Float64Array(size / 2)
  for (let i = 0; i < n + size / 2; i += size / 2) { const p = spectrum(m, i, size); for (let k = 0; k < bins.length; k++) bins[k] += p[k] }
  let all = 1e-20, low = 0, high = 0, mean = 0
  for (let k = 1; k < bins.length; k++) { const f = k * rate / size; all += bins[k]; if (f < 120) low += bins[k]; if (f > 4000) high += bins[k]; mean += bins[k] * Math.log2(f) }
  const loud = loudness(l, r, rate), small = loudness(thin(l, rate), thin(r, rate), rate)
  let rms = Math.sqrt((mid + side) / n)
  return {peak:dB(peak), loud:loud.most, whole:loud.whole, small:small.most - loud.most, crest:dB(peak) - dB(rms), dc:Math.abs(dc / n), attack:(t90 - t10) * 2, first:t10 * 2, seconds:n / rate, sounding:(last + 1) * .002,
    bright:2 ** (mean / all), low:low / all, high:high / all, wide:Math.sqrt(side / (mid + 1e-20)), start:Math.max(Math.abs(l[0]), Math.abs(r[0])), end:Math.max(Math.abs(l[n - 1]), Math.abs(r[n - 1]))}
}

// ------------------------------------------------------------------ pictures
const FONT = '0000000000|00005F0000|0007000700|147F147F14|242A7F2A12|2313086462|3649562050|0008070300|001C224100|0041221C00|2A1C7F1C2A|08083E0808|0080703000|0808080808|0000606000|2010080402|3E5149453E|00427F4000|7249494946|2141494D33|1814127F10|2745454539|3C4A494931|4121110907|3649494936|464949291E|0000140000|0040340000|0008142241|1414141414|0041221408|0201590906|3E415D594E|7C1211127C|7F49494936|3E41414122|7F4141413E|7F49494941|7F09090901|3E41415173|7F0808087F|00417F4100|2040413F01|7F08142241|7F40404040|7F021C027F|7F0408107F|3E4141413E|7F09090906|3E4151215E|7F09192946|2649494932|03017F0103|3F4040403F|1F2040201F|3F4038403F|6314081463|0304780403|6159494D43'.split('|')
export class Picture {
  constructor(w, h) { this.w = w; this.h = h; this.px = Buffer.alloc(w * h * 3, 14) }
  dot(x, y, r, g, b) { if (x >= 0 && y >= 0 && x < this.w && y < this.h) { const i = (y * this.w + x) * 3; this.px[i] = r; this.px[i + 1] = g; this.px[i + 2] = b } }
  text(s, x, y, c = [235, 225, 205]) { for (const ch of String(s).toUpperCase()) { const g = FONT[ch === '_' ? -1 : ch.charCodeAt(0) - 32]; if (g) for (let i = 0; i < 5; i++) { const col = parseInt(g.slice(i * 2, i * 2 + 2), 16); for (let j = 0; j < 8; j++) if (col >> j & 1) this.dot(x + i, y + j, ...c) } x += 6 } }
  save(file) {
    const crc = b => { let c = ~0; for (const v of b) { c ^= v; for (let k = 0; k < 8; k++) c = c >>> 1 ^ (c & 1 ? 0xedb88320 : 0) } return ~c >>> 0 }
    const part = (type, data) => { const t = Buffer.concat([Buffer.from(type), data]), out = Buffer.alloc(t.length + 8); out.writeUInt32BE(data.length); t.copy(out, 4); out.writeUInt32BE(crc(t), t.length + 4); return out }
    const head = Buffer.alloc(13); head.writeUInt32BE(this.w); head.writeUInt32BE(this.h, 4); head[8] = 8; head[9] = 2
    const rows = Buffer.alloc((this.w * 3 + 1) * this.h); for (let y = 0; y < this.h; y++) this.px.copy(rows, y * (this.w * 3 + 1) + 1, y * this.w * 3, (y + 1) * this.w * 3)
    fs.mkdirSync(path.dirname(file), {recursive:true})
    fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', head), part('IDAT', zlib.deflateSync(rows)), part('IEND', Buffer.alloc(0))]))
  }
}
const heatmap = [[0, [6, 6, 18]], [.25, [52, 18, 92]], [.5, [170, 44, 96]], [.72, [246, 128, 44]], [.9, [255, 222, 110]], [1, [255, 255, 240]]]
function heat(v) { v = Math.max(0, Math.min(1, v)); for (let i = 1; i < heatmap.length; i++) if (v <= heatmap[i][0]) { const [a, c] = heatmap[i - 1], [b, d] = heatmap[i], t = (v - a) / (b - a); return c.map((x, k) => x + (d[k] - x) * t | 0) } return heatmap.at(-1)[1] }
/// A spectrogram (30 Hz to 18 kHz, equal room for every octave, over `floor` dB) with the waveform under it.
export function paint(pic, x0, y0, w, h, l, r, rate, {seconds = l.length / rate, floor = 84, top = -14} = {}) {
  const strip = Math.min(34, h >> 2), hs = h - strip - 2, m = Float32Array.from(l, (v, i) => (v + r[i]) / 2)
  const lo = Math.log2(30), hi = Math.log2(18000)
  let most = 1e-6; for (let i = 0; i < l.length; i++) most = Math.max(most, Math.abs(l[i]), Math.abs(r[i]))
  for (let x = 0; x < w; x++) {
    const at = Math.round((x + .5) / w * seconds * rate)
    if (at > l.length + 600) continue
    // long windows for the lows, short ones for the highs
    const deep = seconds < .7 ? 2048 : 4096, a = spectrum(m, at, deep), b = spectrum(m, at, 1024), c = spectrum(m, at, 512)
    for (let y = 0; y < hs; y++) {
      const f0 = 2 ** (hi - (y + 1) / hs * (hi - lo)), f1 = 2 ** (hi - y / hs * (hi - lo)), [p, n] = f0 > 1600 ? [c, 512] : f0 > 260 ? [b, 1024] : [a, deep]
      let s = 0, k0 = f0 * n / rate, k1 = f1 * n / rate
      if (k1 - k0 < 1) { const k = (k0 + k1) / 2, i = Math.floor(k); s = (p[i] ?? 0) * (1 - k + i) + (p[i + 1] ?? 0) * (k - i) } else for (let k = Math.floor(k0); k < k1; k++) s = Math.max(s, p[k] ?? 0)
      // equal power per octave looks level
      const v = 10 * Math.log10(s * (f0 / 200) * (n / 4096) + 1e-12)
      pic.dot(x0 + x, y0 + y, ...heat((v - top + floor) / floor))
    }
    let i0 = Math.floor(x / w * seconds * rate), i1 = Math.floor((x + 1) / w * seconds * rate), lt = 0, rt = 0
    for (let i = i0; i < Math.min(i1, l.length); i++) { lt = Math.max(lt, Math.abs(l[i])); rt = Math.max(rt, Math.abs(r[i])) }
    const line = y0 + hs + 2 + (strip >> 1)
    for (let k = 0; k <= lt / most * (strip >> 1); k++) pic.dot(x0 + x, line - k, 255, 190, 110)
    for (let k = 0; k <= rt / most * (strip >> 1); k++) pic.dot(x0 + x, line + k, 110, 210, 230)
  }
  for (const f of [100, 1000, 10000]) { const y = Math.round((hi - Math.log2(f)) / (hi - lo) * hs); for (let x = 0; x < w; x += 6) pic.dot(x0 + x, y0 + y, 90, 90, 110) }
}
