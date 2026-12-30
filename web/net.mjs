// The wire between players: it connects, keeps the connection alive and brings it back. What the words mean is in packages/net;
// here only the first message, the heartbeat and the few answers that end a connection are looked into.
//
//   page served by the relay, or ?relay=wss://...   a WebSocket to the relay
//   page opened as a file or inside another page, or ?relay=tabs   other tabs of this browser; the page that opens the room keeps it, in a worker
//   ?room=BCDFG                                     joins at once; ?room=new opens a room at once
const PROTOCOL = 2
const TO = {HELLO:1, BEAT:16, TOKEN:18}, FROM = {ROOM:1, NO:5, BEAT:6, WIRE:8}
const WIRE = {ALONE:0, CALLING:1, ROOM:2, LOST:3}
const NO = {ROOM:1, READY:7, CLOSED:8, RELAY:9, LINE:10}
const SIGNS = 'BCDFGHJKLMNPQRSTVWXZ'
export const roomText = code => { let v = code - 1, t = ''; for (let i = 0; i < 5; i++) { t = SIGNS[v % 20] + t; v = Math.floor(v / 20) } return t }
export const roomNumber = text => /^[bcdfghjklmnpqrstvwxz]{5}$/i.test(text) ? [...text.toUpperCase()].reduce((v, c) => v * 20 + SIGNS.indexOf(c), 0) + 1 : 0

export function room({deliver, page = globalThis.location, program = id => bytes(id), boxes = globalThis, token = null}) {
  const query = new URLSearchParams(page.search)
  let state = WIRE.ALONE, want = null, line = null, tries = 0, since = 0, again = 0, quiet = 0, words = 0, rtt = 0, build = 0

  // ---------------------------------------------------------------- who I am: a secret made up here, the same after a reload, so the relay gives the same seat back
  const keep = (box, name, value) => { try { const b = boxes[box]; if (value === undefined) return b?.getItem(name); value === null ? b?.removeItem(name) : b?.setItem(name, value) } catch {} }
  const secret = () => [...crypto.getRandomValues(new Uint32Array(2))].map(v => (v || 1) >>> 0)
  let me = keep('sessionStorage', 'leyfall-me')?.split(',').map(Number)
  if (me?.length !== 2) { me = secret(); keep('sessionStorage', 'leyfall-me', me.join()) }
  // The seats that pages of this browser have or had, one line for each page: room, secret, when it was last noted, 1 when the page was closed.
  const seats = () => (keep('localStorage', 'leyfall-seats') ?? '').split(';').map(t => t.split(',').map(Number)).filter(s => s.length === 5 && Date.now() - s[3] < 3 * 3600e3)
  const note = (code, closed = 0) => keep('localStorage', 'leyfall-seats', [...seats().filter(s => s[1] !== me[0] || s[2] !== me[1]), ...code ? [[code, ...me, Date.now(), closed]] : []].slice(-16).join(';'))
  // The one a new page may take over: the page closed last, or else the one not heard of for longest. The relay refuses it while that page is still there.
  const before = code => { const s = seats().filter(s => s[0] === code && (s[1] !== me[0] || s[2] !== me[1])).sort((a, b) => b[4] - a[4] || (a[4] ? b[3] - a[3] : a[3] - b[3]))[0]; return s ? [s[1], s[2]] : [0, 0] }

  const give = b => { const w = new Uint32Array((b.length + 3) >> 2); new Uint8Array(w.buffer).set(b); deliver(w) }
  const say = (how, why = 0) => { state = how; give([FROM.WIRE, how, why, rtt & 255, rtt >> 8]) }

  // ---------------------------------------------------------------- calling
  function call() {
    clearTimeout(again)
    say(WIRE.CALLING)
    told = quiet = 0
    const mine = line = (relay() ? socket : tabs)({
      open() {
        if (line !== mine) return
        const b = new DataView(new ArrayBuffer(26)), old = before(want.code)
        b.setUint8(0, TO.HELLO); b.setUint8(1, PROTOCOL)
        ;[mark(), me[0], me[1], old[0], old[1], want.code].forEach((v, i) => b.setUint32(2 + i * 4, v, true))
        mine.send(new Uint8Array(b.buffer))
        // whoever is signed in shows it to a room of the game's own Worker and to no other
        if (token && relay() === page.origin.replace(/^http/, 'ws') + '/ws') token().then(t => { if (t && line === mine) mine.send(Uint8Array.from([TO.TOKEN, ...new TextEncoder().encode(t)])) })
      },
      hear(b) { if (line === mine) hear(b) },
      closed(why) { if (line === mine) broke(why) },
    })
  }
  function hear(b) {
    quiet = 0; words++
    if (b[0] === FROM.BEAT) { const v = new DataView(b.buffer, b.byteOffset); rtt = Math.min(9999, Math.round(performance.now() - v.getUint32(1, true) + .5)); say(state); return }
    if (b[0] === FROM.NO && b[1] !== NO.READY) return end(WIRE.ALONE, b[1])
    if (b[0] === FROM.ROOM) {
      const code = new DataView(b.buffer, b.byteOffset).getUint32(1, true)
      if (state !== WIRE.ROOM) { tries = 0; since = 0; say(WIRE.ROOM); show(code) }
      if (want) want.code = code
      if (!told || want?.shown !== code) { told = Date.now(); want.shown = code; note(code) }
    }
    give(b)
  }
  let told = 0
  /// The connection broke: try again, at first soon and then less often.
  function broke(why = 0) {
    line = null
    if (!want) return
    if (why) return end(WIRE.ALONE, why)
    // a page out of sight gives up nothing: it may be in a pocket without any net, and the match waits for it
    if (away()) since = 0; else since ||= performance.now()
    const joined = want.shown, passed = since && performance.now() - since
    if (joined ? passed > 180000 : tries >= 3) return end(WIRE.LOST, joined ? NO.LINE : NO.RELAY)
    if (state !== WIRE.CALLING) say(WIRE.CALLING)
    again = setTimeout(call, Math.min(4000, 250 * 2 ** tries++) * (.75 + Math.random() * .5))
  }
  function end(how, why) { if (why === NO.ROOM && want?.shown) why = NO.CLOSED       // it was there a moment ago
    clearTimeout(again); const old = line; line = want = null; old?.close(); say(how, why); show(0) }
  /// Puts the room into the address, so that a reload comes back to it.
  function show(code) {
    if (!page.href || !globalThis.history?.replaceState) return
    try { const u = new URL(page.href); code ? u.searchParams.set('room', roomText(code)) : u.searchParams.delete('room'); history.replaceState(null, '', u) } catch {}
  }
  function relay() {
    const given = query.get('relay')
    if (given === 'tabs') return null
    if (given) return given.replace(/^http/, 'ws').replace(/\/+$/, '') + (/\/ws$/.test(given) ? '' : '/ws')
    // a page shown inside another one comes from a place that keeps pages, not from a relay
    if (globalThis.top && globalThis.top !== globalThis.self) return null
    return /^https?:$/.test(page.protocol) ? page.origin.replace(/^http/, 'ws') + '/ws' : null
  }
  /// A page without an origin of its own shares nothing with other tabs. A file has none either, but files find each other.
  const sealed = () => globalThis.origin === 'null' && page.protocol !== 'file:'
  /// Which game this is: people with different builds would soon see different matches.
  function mark() { if (!build) { build = 2166136261; for (const v of program('play')) build = Math.imul(build ^ v, 16777619); build >>>= 0 } return build }

  const away = () => globalThis.document?.hidden === true
  const drop = () => { line.close(); broke() }
  function beat() {
    const b = new DataView(new ArrayBuffer(7))
    b.setUint8(0, TO.BEAT); b.setUint16(1, rtt, true); b.setUint32(3, performance.now() >>> 0, true)
    line.send(new Uint8Array(b.buffer))
  }
  // Every beat is answered, so silence means that the way is gone: a phone that goes from the house to the street is told nothing of it. Beats
  // are counted, not seconds: while a page is busy or asleep neither counts, and what has come in is heard before the next one.
  const pulse = setInterval(() => {
    if (!line) return
    if (++quiet > (line.own ? 30 : state === WIRE.ROOM ? 4 : 10)) return drop()
    if (state !== WIRE.ROOM) return
    if (Date.now() - told > 5000) { told = Date.now(); note(want.shown) }
    beat()
  }, 1000)
  // Back in sight, or on another net: is the line still there? Whoever waits for the next try waits no longer.
  function knock() {
    if (!want || away()) return
    if (!line) { tries = 0; return call() }
    if (state !== WIRE.ROOM || line.own) return
    const mine = line, was = words
    beat()
    setTimeout(() => { if (line === mine && words === was) drop() }, 1500)
  }
  globalThis.addEventListener?.('online', knock)
  globalThis.document?.addEventListener?.('visibilitychange', knock)
  globalThis.navigator?.connection?.addEventListener?.('change', knock)
  globalThis.addEventListener?.('pagehide', () => { if (want?.shown) note(want.shown, 1); line?.close(true) })
  globalThis.addEventListener?.('pageshow', e => { if (e.persisted && want) { line = null; call() } })

  // ---------------------------------------------------------------- a relay over a WebSocket. Its address names the room: on Cloudflare every room has a home of its own (cloud/worker.mjs).
  function socket({open, hear, closed}) {
    let ws
    try { ws = new WebSocket(relay() + '?room=' + (want.code ? roomText(want.code) : 'new')) } catch { setTimeout(closed, 0, NO.RELAY); return {send() {}, close() {}} }
    ws.binaryType = 'arraybuffer'
    ws.onopen = open
    ws.onmessage = e => { if (typeof e.data !== 'string' && e.data.byteLength) hear(new Uint8Array(e.data)) }
    const shut = () => { ws.onclose = ws.onerror = null; closed() }
    ws.onclose = shut
    // a call that the page is not allowed to make ends with an error alone
    ws.onerror = () => { if (ws.readyState === 3) shut() }
    return {send(b) { if (ws.readyState === 1 && ws.bufferedAmount < 1e6) ws.send(b) }, close() { ws.onclose = ws.onerror = ws.onmessage = null; ws.close() }}
  }

  // ---------------------------------------------------------------- other tabs
  function tabs({open, hear, closed}) {
    const id = crypto.getRandomValues(new Uint32Array(1))[0], air = new BroadcastChannel('leyfall')
    let kept = null, found = false, code = want.code, over = false
    const shut = why => { if (over) return; over = true; if (kept) { air.postMessage({code, gone:true}); kept.terminate() } air.close(); closed(why) }
    if (!code) {
      code = 1 + crypto.getRandomValues(new Uint32Array(1))[0] % 3200000
      kept = new Worker(URL.createObjectURL(new Blob([keeper], {type:'text/javascript'})))
      kept.onerror = () => shut(NO.CLOSED)
      kept.onmessage = ({data:{to, b}}) => { if (to === id) b ? hear(b) : shut(NO.CLOSED); else air.postMessage({to, b, code}) }
      kept.postMessage({program:program('net'), code, seed:crypto.getRandomValues(new Uint32Array(1))[0]})
      setTimeout(open, 0)
    } else {
      air.postMessage({code, from:id, knock:true})
      setTimeout(() => { if (!found) shut(tries < 2 ? 0 : NO.ROOM) }, 1500)
    }
    air.onmessage = ({data:d}) => {
      if (d.code !== code) return
      if (kept) { if (d.knock) air.postMessage({code, to:d.from, here:true}); else if (d.from) kept.postMessage(d) }
      else if (d.gone) shut(NO.CLOSED)
      else if (d.to === id) { if (d.here) { found = true; open() } else d.b ? hear(d.b) : shut(NO.CLOSED) }
    }
    return {
      own:!!kept,       // the room lies in this very page and goes with it
      send(b) { const d = {code, from:id, b:b.slice()}; kept ? kept.postMessage(d) : air.postMessage(d) },
      close() { if (over) return; over = true; if (kept) { air.postMessage({code, gone:true}); kept.terminate() } else air.postMessage({code, from:id, left:true}); air.close() },
    }
  }

  const start = query.get('room')
  if (start) setTimeout(() => start === 'new' ? api.join(0, true) : api.join(roomNumber(start)))
  const api = {
    state:() => state,
    /// For web/hall.mjs: the secret of this page, and which game this is.
    me:() => me, mark,
    /// Who can meet here: 0 everyone over a relay, 1 only tabs of this browser, 2 nobody.
    lonely:() => relay() ? 0 : sealed() ? 2 : 1,
    send(b) { if (state === WIRE.ROOM) line?.send(b) },
    join(code, host = false) {
      const old = line
      line = null
      old?.close()
      if (!host && !code) return end(WIRE.ALONE, NO.ROOM)
      want = {code:host ? 0 : code}
      tries = since = 0
      call()
    },
    /// The goodbye itself is said by the game; give it a moment to get out.
    leave() { const old = line; line = want = null; clearTimeout(again); setTimeout(() => old?.close(), 60); say(WIRE.ALONE); show(0); note(0) },
    link(code) { const u = new URL(page.href); u.search = ''; u.hash = ''; if (query.get('relay')) u.searchParams.set('relay', query.get('relay')); u.searchParams.set('room', roomText(code)); return u.href },
    /// Goes without a word, as a closed page does. For tools/nettest.mjs.
    quit() { const old = line; line = want = null; clearTimeout(again); clearInterval(pulse); old?.close() },
  }
  return api
}

// The worker that keeps a room for the other tabs. Its clock runs on when the page is out of sight.
const keeper = `let first = true
onmessage = async ({data:{program, code, seed}}) => {
  if (!first) return
  first = false
  const waiting = []
  onmessage = ({data}) => waiting.push(data)
  const {instance:{exports:x}} = await WebAssembly.instantiate(program)
  const room = x.__slime_bump_alloc(1114112, 16), space = 65536
  const words = (n, ref = x.__slime_bump_alloc(8, 8), at = x.__slime_bump_alloc(n * 4, 16)) => { new Uint32Array(x.memory.buffer, ref, 2).set([at, n]); return {at, ref} }
  const inn = words(2048), out = words(space), now = () => performance.now()
  const people = new Map(), names = []
  x.tab_open(room, code, seed, 1, now())
  const mail = n => {
    const p = new Uint32Array(x.memory.buffer, out.at, n).slice()
    for (let i = 0; i < n;) { const [who, size] = p.subarray(i, i + 2), to = names[who]; i += 2
      if (to !== undefined) { postMessage({to, b:size ? new Uint8Array(p.buffer, i * 4, size).slice() : null}); if (!size) { people.delete(to); names[who] = undefined } }
      i += (size + 3) >> 2 }
  }
  const take = ({from, b, left}) => {
    const who = people.get(from)
    if (left) { if (who !== undefined) { x.tab_cut(room, who, now()); people.delete(from); names[who] = undefined } return }
    if (!b || b.length > 8000) return
    if (who === undefined) {
      if (b[0] !== 1 || b.length < 26) return
      const v = new DataView(b.buffer, b.byteOffset), n = x.tab_enter(room, ...[6, 10, 14, 18].map(i => v.getUint32(i, true)), now())
      if (n < 0) return postMessage({to:from, b:new Uint8Array([5, -n])})
      if (names[n] !== undefined) { postMessage({to:names[n], b:new Uint8Array([5, 6])}); people.delete(names[n]) }
      people.set(from, n); names[n] = from
      return
    }
    const n = (b.length + 3) >> 2, w = new Uint8Array(n * 4)
    w.set(b)
    new Uint8Array(x.memory.buffer, inn.at, n * 4).set(w)
    mail(x.tab_hear(room, who, inn.at, n, now(), out.ref))
  }
  waiting.forEach(take)
  onmessage = ({data}) => take(data)
  setInterval(() => mail(x.tab_turn(room, now(), out.ref)), 8)
}`
