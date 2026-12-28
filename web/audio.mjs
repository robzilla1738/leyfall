// Sound. All of it is made by speaker.wasm, a Slime program of its own. Workers make every sound of the game once, the most
// wanted first, and send them straight to the audio thread, where the same program plays them. This file carries messages.
const maker = `onmessage = async ({data:{program, shelf, turn, crew}}) => {
  const {exports:x} = (await WebAssembly.instantiate(program)).instance
  const slice = (n, T) => { const at = x.__slime_bump_alloc(n * 4, 16), ref = x.__slime_bump_alloc(8, 8); new Uint32Array(x.memory.buffer, ref, 2).set([at, n]); return {ref, get data() { return new T(x.memory.buffer, at, n) }} }
  const needs = slice(3, Int32Array)
  x.needs(needs.ref)
  const jobs = slice(5120, Int32Array), told = slice(5, Int32Array), out = slice(needs.data[2], Int32Array), count = x.jobs(jobs.ref)
  for (let i = turn; i < count; i += crew) {
    const job = jobs.data[i]
    x.bake(job, out.ref, told.ref)
    const words = out.data.slice(0, told.data[0])
    shelf.postMessage({job, told:told.data.slice(), words}, [words.buffer])
  }
  close()
}`
const player = `registerProcessor('desk', class extends AudioWorkletProcessor {
  constructor({processorOptions:{program, seed}}) {
    super()
    const {exports:x} = new WebAssembly.Instance(new WebAssembly.Module(program)), alloc = n => x.__slime_bump_alloc(n, 16)
    const slice = n => { const at = alloc(n * 4), ref = alloc(8); new Uint32Array(x.memory.buffer, ref, 2).set([at, n]); return {at, ref, n} }
    const needs = slice(3), told = slice(5), eight = slice(8), left = slice(128), right = slice(128)
    x.needs(needs.ref)
    const [size, room] = new Int32Array(x.memory.buffer, needs.at, 3), state = alloc(size), pcm = alloc(room * 4)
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
    this.fill = () => { for (let room = 1 << 18; room > 0 && shelf.length;) { const s = shelf.shift(); words.set(s.words, used); t.set(s.told); x.shelve(state, s.job, used, told.at, 5); used += s.words.length; room -= s.words.length } }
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
  const program = bytes('speaker'), page = code => URL.createObjectURL(new Blob([code], {type:'text/javascript'}))
  // What the makers send waits in the channel until there is somebody to hear it.
  const url = page(maker), crew = navigator.hardwareConcurrency > 6 ? 2 : 1, shelves = []
  for (let turn = 0; turn < crew; turn++) {
    const {port1, port2} = new MessageChannel(), w = new Worker(url)
    w.onerror = e => console.warn('No sound was made:', e.message)
    w.postMessage({program, shelf:port1, turn, crew}, [port1])
    shelves.push(port2)
  }
  let box, gate, port, hidden = document.hidden, feeling = []
  const levels = new Map()
  async function start() {
    box = new AudioContext({latencyHint:'interactive'})
    await box.audioWorklet.addModule(page(player))
    const desk = new AudioWorkletNode(box, 'desk', {numberOfInputs:0, outputChannelCount:[2], processorOptions:{program, seed:Math.random() * 2 ** 31 | 0}})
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
      else if (box.state !== 'running' && !hidden) box.resume().catch(() => {})
    },
    play(kind, gain, pan, pitch, extra) {
      const order = [kind, gain, pan, pitch, extra]
      if (kind < 6) levels.set(kind, order)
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
      if (!away) box.resume().catch(() => {})
      gate.gain.setTargetAtTime(away ? 0 : 1, box.currentTime, .06)
      if (away) setTimeout(() => { if (hidden) box.suspend().catch(() => {}) }, 400)
    },
    /// For checks: the context and what is going into it.
    get inside() { return {box, gate} },
  }
}
