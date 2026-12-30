// Sound. All of it is made by speaker.wasm, a Slime program of its own. Workers make every sound of the game once, the most
// wanted first, and send them straight to the audio thread, where the same program plays them. This file carries messages.
// `slim`, for phones: what holds every moment of the tape gets by with every second one, as deep sounds do anyway (see pack.slime). It saves
// a third of the memory, and only what lies above 11 kHz is lost, which the speaker of a phone hardly gives.
const maker = `function slim(words, told) {
  const [, many, sides, step, back] = told, n = many >> 1
  if (step !== 1 || many < 4000 || back >= 0 && (many | back) % 2) return words
  const from = new Int16Array(words.buffer), to = new Int16Array(((n + 4) * sides + 1 >> 1) * 2)
  const at = (i, s) => i < 0 ? 0 : i < many ? from[i * sides + s] : back < 0 ? 0 : from[(i - many + back) * sides + s]
  for (let i = 0; i < n + 4; i++) for (let s = 0; s < sides; s++) { const j = i * 2
    to[i * sides + s] = Math.max(-32768, Math.min(32767, (at(j, s) * 16 + (at(j - 1, s) + at(j + 1, s)) * 9 - at(j - 3, s) - at(j + 3, s)) / 32)) }
  told[0] = to.length / 2; told[1] = n; told[3] = 2; if (back > 0) told[4] = back / 2
  return new Int32Array(to.buffer)
}
onmessage = async ({data:{program, shelf, turn, crew, light}}) => {
  const {exports:x} = (await WebAssembly.instantiate(program)).instance
  const slice = (n, T) => { const at = x.__slime_bump_alloc(n * 4, 16), ref = x.__slime_bump_alloc(8, 8); new Uint32Array(x.memory.buffer, ref, 2).set([at, n]); return {ref, get data() { return new T(x.memory.buffer, at, n) }} }
  const needs = slice(3, Int32Array)
  x.needs(needs.ref)
  const jobs = slice(5120, Int32Array), told = slice(5, Int32Array), out = slice(needs.data[2], Int32Array), count = x.jobs(jobs.ref)
  for (let i = turn; i < count; i += crew) {
    const job = jobs.data[i]
    x.bake(job, out.ref, told.ref)
    const say = told.data.slice(), whole = out.data.slice(0, say[0]), words = light ? slim(whole, say) : whole
    shelf.postMessage({job, told:say, words}, [words.buffer])
  }
  close()
}`
const player = `registerProcessor('desk', class extends AudioWorkletProcessor {
  constructor({processorOptions:{program, seed, share}}) {
    super()
    const {exports:x} = new WebAssembly.Instance(new WebAssembly.Module(program)), alloc = n => x.__slime_bump_alloc(n, 16)
    const slice = n => { const at = alloc(n * 4), ref = alloc(8); new Uint32Array(x.memory.buffer, ref, 2).set([at, n]); return {at, ref, n} }
    const needs = slice(3), told = slice(5), eight = slice(8), left = slice(128), right = slice(128)
    x.needs(needs.ref)
    const [size, all] = new Int32Array(x.memory.buffer, needs.at, 3), room = Math.ceil(all * share), state = alloc(size), pcm = alloc(room * 4)
    x.open(state, sampleRate, seed)
    // Nothing is set aside from here on, so the memory stays where it is.
    const words = new Int32Array(x.memory.buffer, pcm, room), view = (s, T) => new T(x.memory.buffer, s.at, s.n), t = view(told, Int32Array), m = view(eight, Float32Array)
    const shelf = []
    let used = 0
    this.port.onmessage = ({data:d}) => {
      if (d.shelf) d.shelf.onmessage = e => shelf.push(e.data)
      else if (d.mood) { m.set(d.mood); x.mood(state, eight.at, 8) }
      else x.ask(state, ...d)
    }
    // A megabyte at a time goes on the shelf: no block may take long.
    this.fill = () => { for (let room = 1 << 18; room > 0 && shelf.length;) { const s = shelf.shift(); if (used + s.words.length > words.length) break; words.set(s.words, used); t.set(s.told); x.shelve(state, s.job, used, told.at, 5); used += s.words.length; room -= s.words.length } }
    this.out = [view(left, Float32Array), view(right, Float32Array)]
    this.render = () => x.render(state, pcm, room, left.ref, right.ref)
  }
  process(_, [[l, r]]) {
    this.fill()
    for (let i = 0; i < l.length; i += 128) { this.render(); l.set(this.out[0], i); r.set(this.out[1], i) }
    return true
  }
})`
export async function sound(bundle) {
  if (!bundle.speaker || bundle.harness) return null
  const program = bytes('speaker')
  // What the makers send waits in the channel until there is somebody to hear it.
  const url = URL.createObjectURL(new Blob([maker], {type:'text/javascript'})), crew = navigator.hardwareConcurrency > 6 && !bundle.light ? 2 : 1, shelves = []
  for (let turn = 0; turn < crew; turn++) {
    const {port1, port2} = new MessageChannel(), w = new Worker(url)
    w.onerror = e => console.warn('No sound was made:', e.message)
    w.postMessage({program, shelf:port1, turn, crew, light:bundle.light}, [port1])
    shelves.push(port2)
  }
  let box, gate, port, hidden = document.hidden, feeling = [], stale = false
  const levels = new Map()
  async function start() {
    box = new AudioContext({latencyHint:'interactive'})
    // A call, an alarm or the lock screen takes the sound away. What is given back does not always go on by itself.
    box.onstatechange = () => { if (!hidden && box.state !== 'running' && box.state !== 'closed') box.resume().catch(() => {}) }
    // Not a blob: a page opened from a folder may not load one here.
    await box.audioWorklet.addModule('data:text/javascript,' + encodeURIComponent(player))
    const desk = new AudioWorkletNode(box, 'desk', {numberOfInputs:0, outputChannelCount:[2], processorOptions:{program, seed:Math.random() * 2 ** 31 | 0, share:bundle.light ? .66 : 1}})
    desk.onprocessorerror = e => { console.warn('The sound stopped:', e.message ?? e); port = null }
    gate = new GainNode(box, {gain:hidden ? 0 : 1})
    desk.connect(gate).connect(box.destination)
    port = desk.port
    for (const shelf of shelves) port.postMessage({shelf}, [shelf])
    for (const l of levels.values()) port.postMessage(l)
    if (feeling.length) port.postMessage({mood:feeling})
  }
  return {
    // A browser lets a page be heard only after the player has touched it.
    wake() {
      if (!box) start().catch(e => console.warn('No sound:', e))
      else if (hidden) return
      else if (box.state !== 'running') box.resume().catch(() => {})
      // An iPhone may say that the sound runs after another app was in front, and yet play nothing until it is stopped and begun again.
      else if (stale) box.suspend().then(() => box.resume()).catch(() => {})
      stale = false
    },
    play(kind, gain, pan, pitch, extra) {
      const order = [kind, gain, pan, pitch, extra]
      if (kind < 6 || kind === 7) levels.set(kind, order)
      port?.postMessage(order)
    },
    mood(numbers) {
      if (numbers.length === feeling.length && numbers.every((v, i) => Math.abs(v - feeling[i]) < .004)) return
      feeling = numbers
      port?.postMessage({mood:numbers})
    },
    // Out of sight, out of hearing; and the audio thread rests too.
    hush(away) {
      hidden = away
      if (!gate) return
      if (!away) stale = true
      if (!away) box.resume().catch(() => {})
      gate.gain.setTargetAtTime(away ? 0 : 1, box.currentTime, .06)
      if (away) setTimeout(() => { if (hidden) box.suspend().catch(() => {}) }, 400)
    },
  }
}
