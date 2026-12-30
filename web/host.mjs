// The browser side of Slimefall. It starts the forge workers, passes input to Slime, and carries out the tape.
// All rules, pictures, words and sounds are made in Slime.
const view = document.getElementById('view'), word = document.getElementById('word'), edge = document.getElementById('edge')
const query = new URLSearchParams(location.search)
const harness = bundle.harness = query.has('harness')
// The name stands there from the first line of the page on, because the rest of it may take a phone a while to fetch.
let soon = document.getElementById('soon')
const begun = () => { soon?.remove(); soon = null }
function fail(error) { begun(); console.error(error); word.textContent = String(error?.message ?? error); word.hidden = false; api.error = String(error?.stack ?? error) }
const api = globalThis.leyfall = {ready:false, error:null}
// A phone or a tablet gets the light picture: `light` in packages/view, see docs/LIGHT.md. ?light=0 and ?light=1 decide it by hand.
const light = bundle.light = query.has('light') ? query.get('light') !== '0' : harness ? query.has('touch') : matchMedia('(pointer:coarse)').matches
function bytes(id) {
  const text = document.getElementById(id).textContent
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(text)
  const s = atob(text), out = new Uint8Array(s.length)
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i)
  return out
}

function memory(x) {
  const alloc = n => x.__slime_bump_alloc(n, 16)
  return {
    alloc,
    // A slice Slime can write to: 8 bytes that hold its address and length.
    slice(count, Type = Float32Array) {
      const at = alloc(count * 4), ref = alloc(8)
      new Uint32Array(x.memory.buffer, ref, 2).set([at, count])
      return {at, ref, count, get data() { return new Type(x.memory.buffer, at, count) }}
    },
  }
}

// ------------------------------------------------------------------ the forge: models and pictures, made in workers
const smith = `onmessage = async ({data:{module, jobs}}) => {
  const {exports:x} = await WebAssembly.instantiate(module)
  const slice = (n, T) => { const at = x.__slime_bump_alloc(n * 4, 16), ref = x.__slime_bump_alloc(8, 8); new Uint32Array(x.memory.buffer, ref, 2).set([at, n]); return {at, ref, n, get data() { return new T(x.memory.buffer, at, n) }} }
  // room for the largest model; whoever paints also gets room for the largest picture: the signs, 2048 by 1792
  const corners = slice(8 * 130000, Uint32Array), indices = slice(800000, Uint32Array), told = slice(256, Int32Array)
  let sheet
  const next = () => postMessage({next:true})
  onmessage = ({data:id}) => {
    try {
      // what belongs to one land has 10000 times its number added
      const began = performance.now(), k = id % 10000
      if (k < 1000) {
        x.model(id, corners.ref, indices.ref, told.ref)
        const [n, m, big, whole, pieces] = told.data
        if (big) throw Error('Model ' + id + ' is too big')
        // a champion may do without its extra shapes (10 to 29, and those behind 160)
        if (!n && (k < 10 || k >= 30 && k < 160 || k >= 178)) throw Error('Model ' + id + ' came out empty')
        const c = corners.data.slice(0, n * 8), i = indices.data.slice(0, m)
        postMessage({id, corners:c, indices:i, cuts:[whole, ...told.data.slice(5, 6 + pieces)], took:performance.now() - began}, [c.buffer, i.buffer])
      } else {
        sheet ??= slice(2048 * 1792, Uint32Array)
        x.picture(id - 1000, sheet.ref, told.ref)
        const t = told.data.slice(0, 5), p = sheet.data.slice(0, t[1] * t[2] * [1, 2, 1, 1, 4, .25, 1, 1, 1][t[0]])
        postMessage({id, told:t, pixels:p, took:performance.now() - began}, [p.buffer])
      }
    } catch (e) { postMessage({id, error:String(e?.message ?? e)}) }
    next()
  }
  next()
}`
// What the forge has made stays with a phone until the next visit, because making it takes a phone long. It belongs to one build of the forge.
// A page may have no such place, or one that never answers: then everything is made anew, as if it were the first visit.
async function past() {
  if (!light || harness && !query.has('keep')) return null
  // Waits so many quarters of a second. They are counted one by one, because a phone that is busy with something else for a while is not late.
  const soon = (r, most = 12) => new Promise((yes, no) => { const late = setInterval(() => { if (--most < 0) end(no, 'late') }, 250), end = (f, v) => { clearInterval(late); f(v) }
    r.onsuccess = () => end(yes, r.result); r.onerror = r.onblocked = () => end(no, r.error) })
  try {
    const open = indexedDB.open('leyfall', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('made')
    const db = await soon(open), box = () => db.transaction('made').objectStore('made')
    // Each result by itself, and done with at once: what waits for this page to have time again is lost when the page is closed or opened anew.
    // The browser may stop it at the very end too, when the phone is full; then there is no use in trying the rest.
    const write = act => { const t = db.transaction('made', 'readwrite', {durability:'relaxed'}); t.onerror = e => e.preventDefault(); t.onabort = () => { full = true }; act(t.objectStore('made')); t.commit?.() }
    db.onversionchange = () => db.close()
    const there = new Set(await soon(box().getAllKeys())), name = id => bundle.forge + '/' + id
    let full = false
    const old = [...there].filter(k => !String(k).startsWith(bundle.forge))
    if (old.length) write(s => old.forEach(k => s.delete(k)))
    return {
      has:id => there.has(name(id)),
      get:id => soon(box().get(name(id)), 80).catch(() => null),
      put(id, made) { if (full) return; try { write(s => s.put(made, name(id))) } catch { full = true } },
    }
  } catch { return null }
}
let forged
// Makes everything there is for land `map`, or without `all` only what differs from land to land. That is held back until the last of it is there,
// so that nobody sees half of one land in the other.
async function forge(gpu, share, map, all) {
  const module = forged ??= await WebAssembly.compile(bytes('forge'))
  const {exports:x} = await WebAssembly.instantiate(module)
  const list = memory(x).slice(512, Int32Array), count = x.jobs(map, all ? 1 : 0, list.ref)
  const only = query.get('only')?.split(',').map(Number)
  const jobs = [...list.data.slice(0, count)].filter(j => !only || j % 10000 >= 1000 || only.includes(j % 10000)), back = all ? null : []
  // letters and signs before anything else, so that there is something to read while the rest is made
  if (all) for (const j of [1006, 1005]) jobs.push(...jobs.splice(jobs.indexOf(j), 1))
  const total = jobs.length, times = api.times = {}
  const url = URL.createObjectURL(new Blob([smith], {type:'text/javascript'}))
  let done = 0
  const kept = await past()
  function take(d) { if (back) back.push(d); else hand(d); share(++done / total) }
  function hand(d) {
    const k = d.id % 10000
    if (d.corners) gpu.mesh(k, d.corners, d.indices, d.cuts)
    else {
      const [format, w, h, levels, traits] = d.told, id = k - 1000
      gpu.texture(id, format, w, h, levels, traits)
      gpu.pixels(id, 0, 0, w, h, new Uint8Array(d.pixels.buffer))
      if (levels !== 1) gpu.mips(id)
    }
  }
  // Several are asked for at once: between two pictures a busy phone hears of all that have come.
  if (kept) for (const list = [...jobs].reverse().filter(kept.has), ahead = []; list.length || ahead.length;) {
    while (list.length && ahead.length < 6) { const j = list.shift(); ahead.push(kept.get(j).then(d => [j, d])) }
    const [j, d] = await ahead.shift()
    if (d === null) break        // no answer: there will be none for the others either
    if (d?.id === j) { take(d); jobs.splice(jobs.indexOf(j), 1) }
  }
  if (jobs.length) await new Promise((resolve, reject) => {
    // Each of the crew holds up to 60 MB, and a phone closes pages that grow too large.
    const cores = (navigator.hardwareConcurrency || 4) - 1, most = light ? (navigator.deviceMemory ?? 3) < 3 ? 2 : (navigator.deviceMemory ?? 3) < 6 ? 3 : 4 : 8
    const crew = Math.max(1, Math.min(total, harness ? +(query.get('crew') ?? 2) : Math.min(most, cores)))
    for (let i = 0; i < crew; i++) {
      const w = new Worker(url)
      w.onerror = e => reject(Error(e.message))
      w.onmessage = ({data:d}) => {
        if (d.next) { const j = jobs.pop(); if (j === undefined) w.terminate(); else w.postMessage(j); return }
        if (d.error) return reject(Error(d.error))
        times[d.id] = Math.round(d.took)
        take(d)
        kept?.put(d.id, d)
        if (done === total) resolve()
      }
      w.postMessage({module, jobs:0})
    }
  })
  URL.revokeObjectURL(url)
  back?.forEach(hand)
}

// ------------------------------------------------------------------ how the page is held
// `touch` is true as long as the last hand on the game was a finger. `lies`: a phone that is held upright gets the picture lying on its
// side, so that turning the phone is all it takes, whether or not it is allowed to turn its pages. Its top is then at the right edge.
// A computer with a screen one can touch cannot be turned, however narrow its window is.
const inHand = query.has('touch') || !query.has('harness') && matchMedia('(pointer:coarse)').matches
const hold = {
  touch:inHand, lies:false, w:0, h:0, edges:[0, 0, 0, 0],
  // Until then a page that got lower did so for a keyboard, and the picture stays as it is behind it.
  still:0, wide:0,
  /// Looks at the page anew: how large the picture is in points, and how much of each side (left, top, right, bottom) a notch or a bar takes.
  look() {
    const r = edge.getBoundingClientRect(), c = getComputedStyle(edge), [l, t, right, b] = ['Left', 'Top', 'Right', 'Bottom'].map(s => parseFloat(c['padding' + s]) || 0)
    if ((performance.now() < hold.still || api.hall?.open()) && r.width === hold.wide) return
    hold.wide = r.width
    hold.lies = inHand && hold.touch && r.height > r.width
    // what the page itself writes lies the same way
    document.documentElement.classList.toggle('lies', hold.lies)
    hold.w = hold.lies ? r.height : r.width; hold.h = hold.lies ? r.width : r.height
    hold.edges = hold.lies ? [t, right, b, l] : [l, t, right, b]
    const s = view.style, w = hold.w + 'px', h = hold.h + 'px', turn = hold.lies ? `translateX(${r.width}px) rotate(90deg)` : ''
    // a browser writes these down in its own way, so they are compared with what was asked for
    if (hold.said !== w + h + turn) { hold.said = w + h + turn; Object.assign(s, {width:w, height:h, transform:turn}) }
  },
  /// Where on the picture an event lies, in points.
  spot(e) { return hold.lies ? [e.clientY, hold.h - e.clientX] : [e.clientX, e.clientY] },
}
hold.look()

// ------------------------------------------------------------------ input
const FINGERS = 5
function input() {
  const events = [], at = {x:0, y:0, buttons:0, inside:0}
  // Each finger keeps its number while it is down. The first one is also the pointer, so whatever a mouse can press a finger can.
  const fingers = Array.from({length:FINGERS}, () => ({id:-1, key:0, x:0, y:0}))
  let lead = -1
  // On a Mac, Control and a click is the right button, and stays it until it is let go.
  const mac = /Mac/.test(navigator.platform)
  let turned = false
  const button = e => turned && e.button === 0 ? 2 : e.button
  const held = e => turned && e.buttons & 1 ? e.buttons ^ 1 | 2 : e.buttons
  const put = (kind, code, x = at.x, y = at.y) => { if (events.length < 250) events.push([kind, code, x, y]) }
  const pixels = e => { const k = view.width / hold.w; return hold.spot(e).map(v => v * k) }
  // While the game has caught the pointer (the view over the shoulder), it rests on the cross, and only how far the hand moves counts.
  const grab = {want:false, x:0, y:0, on:() => document.pointerLockElement === view}
  const caught = () => { at.x = view.width * .5; at.y = view.height * .44; at.inside = 1; hold.touch = false }
  const place = e => { if (grab.on()) { caught(); return } [at.x, at.y] = pixels(e); at.inside = 1; hold.touch = false }
  // Browsers catch it only after a click or a key, and not at once after Escape: so it is asked for again whenever one comes.
  const seize = () => { if (grab.want && !grab.on() && !hold.touch) try { view.requestPointerLock?.()?.catch?.(() => {}) } catch {} }
  grab.set = on => { grab.want = on; if (on) seize(); else if (grab.on()) document.exitPointerLock?.() }
  // Escape lets it go without the page hearing of the key. The game takes it as that key: it shows its menu.
  document.addEventListener('pointerlockchange', () => { if (grab.on()) caught(); else if (grab.want && document.hasFocus()) { put(1, 27); put(2, 27) } })
  // A pen on a phone is a finger too.
  const byFinger = e => e.pointerType !== 'mouse'
  // Phones tell of fingers by touch events, and each of those names every finger there is. So whatever happens between two of them (the page around
  // this one takes the focus, an event is lost), the next one puts it right. Where there are none, as with a pen on a desk, pointer events do it.
  const touchy = 'ontouchstart' in globalThis
  const busy = () => fingers.some(f => f.id >= 0)
  function finger(key, e, down) {
    hold.touch = true
    let n = fingers.findIndex(f => f.id >= 0 && f.key === key)
    const fresh = n < 0 && down
    if (fresh) { n = fingers.findIndex(f => f.id < 0); if (n < 0) return; fingers[n].id = n; fingers[n].key = key; if (lead < 0) lead = n }
    if (n < 0) return
    const f = fingers[n]
    ;[f.x, f.y] = pixels(e)
    if (n === lead) { at.x = f.x; at.y = f.y; at.inside = at.buttons = 1 }
    if (fresh) put(8, n, f.x, f.y)
  }
  // `lost`: the phone took it away for a swipe or a call of its own. Nothing was meant by that.
  function lift(n, lost) {
    if (fingers[n].id < 0) return
    put(lost ? 10 : 9, n, fingers[n].x, fingers[n].y)
    fingers[n].id = -1
    if (n === lead) { lead = -1; at.buttons = at.inside = 0 }
  }
  const drop = () => { lead = -1; at.inside = at.buttons = 0; for (const f of fingers) f.id = -1 }
  const touches = e => {
    if (e.cancelable) e.preventDefault()
    const all = [...e.touches].filter(t => t.target === view || t.target.className === 'line'), last = [...e.changedTouches]
    for (const [n, f] of fingers.entries()) if (f.id >= 0 && !all.some(t => t.identifier === f.key)) {
      const t = last.find(t => t.identifier === f.key)
      if (t) finger(f.key, t)
      lift(n, e.type === 'touchcancel') }
    for (const t of all) finger(t.identifier, t, true)
  }
  const pointers = (e, down) => { if (!touchy) { if (down) try { view.setPointerCapture(e.pointerId) } catch {} finger(e.pointerId, e, down) } }
  const gone = (e, lost) => { if (!touchy) { const n = fingers.findIndex(f => f.id >= 0 && f.key === e.pointerId); if (n >= 0) { finger(e.pointerId, e); lift(n, lost) } } }
  // Fingers on something that lies on the picture are fingers on the picture.
  const share = e => {
    for (const kind of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) e.addEventListener(kind, touches, {passive:false})
    for (const [kind, act] of [['pointerdown', v => pointers(v, true)], ['pointermove', v => pointers(v)], ['pointerup', v => gone(v)], ['pointercancel', v => gone(v, true)]]) e.addEventListener(kind, v => byFinger(v) ? act(v) : place(v))
  }
  view.addEventListener('contextmenu', e => e.preventDefault())
  // Safari on a phone enlarges the page with two fingers, whatever the page asks for.
  for (const kind of ['gesturestart', 'gesturechange']) view.addEventListener(kind, e => { if (e.cancelable) e.preventDefault() }, {passive:false})
  for (const kind of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) view.addEventListener(kind, touches, {passive:false})
  view.addEventListener('pointercancel', e => { if (byFinger(e)) gone(e, true) })
  // A browser lets a page make sounds, or fill the screen, only after a finger was lifted.
  view.addEventListener('touchend', () => { const e = document.activeElement; if (e !== view && e?.className !== 'line') view.focus({preventScroll:true}); api.touched?.() })
  view.addEventListener('pointermove', e => {
    if (byFinger(e)) { pointers(e); return }
    grab.x += e.movementX || 0; grab.y += e.movementY || 0
    place(e)
    // While one button is down, the browser tells of the others only here.
    const was = at.buttons, b = button(e), bit = [1, 4, 2][b]
    at.buttons = held(e)
    if ((was ^ at.buttons) & bit) put(at.buttons & bit ? 3 : 4, b)
  })
  view.addEventListener('pointerdown', e => { if (byFinger(e)) { pointers(e, true); e.preventDefault(); return }
    view.focus(); seize(); try { view.setPointerCapture(e.pointerId) } catch {} turned = mac && e.ctrlKey && e.button === 0; place(e); at.buttons = held(e); put(3, button(e)); e.preventDefault(); api.touched?.() })
  view.addEventListener('pointerup', e => { if (byFinger(e)) { gone(e); api.touched?.(); return }
    place(e); at.buttons = held(e); put(4, button(e)); turned = false })
  view.addEventListener('pointerleave', e => { if (!byFinger(e)) at.inside = 0 })
  // A mouse sends one event a notch, a trackpad a stream of small ones: those add up, a hundred pixels to a notch, ten when two fingers spread.
  // A notch is whole lines, or 120 in the older number, or on a Mac a multiple of that odd step. Firefox speaks of lines only if asked first.
  let rolled = 0
  view.addEventListener('wheel', e => {
    const lines = e.deltaMode !== 0, d = e.deltaY, far = Math.abs(d)
    e.preventDefault()
    if (!d) return
    if (lines ? far >= 1 : far >= 10 && e.wheelDeltaY && e.wheelDeltaY % 120 === 0 || d % 4.000244140625 === 0) rolled = Math.sign(d)
    else rolled = (rolled * d < 0 ? 0 : rolled) + d / (lines ? 3 : e.ctrlKey ? 10 : 100)
    const n = Math.trunc(rolled)
    if (n) put(5, n)
    rolled -= n
  }, {passive:false})
  addEventListener('keydown', e => {
    if (api.hall?.open()) return      // Clerk's window has the keys
    if ((e.ctrlKey || e.metaKey) && e.keyCode !== 17) {
      // Ctrl with Q W E R raises an ability (browsers keep Ctrl+W for themselves; Shift does the same). The rest is the browser's.
      if (e.ctrlKey && [81, 87, 69, 82].includes(e.keyCode)) { if (!e.repeat) put(1, e.keyCode); e.preventDefault() }
      return
    }
    if (!e.repeat || e.keyCode === 8) put(1, e.keyCode)
    if (e.key.length === 1) put(6, e.key.codePointAt(0))
    if ([8, 9, 18, 32, 37, 38, 39, 40, 112, 114, 191].includes(e.keyCode)) e.preventDefault()
    api.touched?.()
  })
  addEventListener('paste', e => { if (!api.hall?.open()) for (const c of (e.clipboardData?.getData('text') ?? '').slice(0, 120)) put(6, c.codePointAt(0)) })
  addEventListener('keyup', e => { if (!api.hall?.open()) put(2, e.keyCode) })
  // A page around this one may take the focus while a thumb walks: that thumb is still there.
  addEventListener('blur', () => { if (busy() && !document.hidden) return; put(7, 0); drop() })
  // The picture now has `k` pixels where it had one: what lies in pixels moves along.
  const fit = k => { at.x *= k; at.y *= k; for (const e of events) { e[2] *= k; e[3] *= k } for (const f of fingers) { f.x *= k; f.y *= k } }
  return {events, at, put, fit, fingers, share, grab}
}

// ------------------------------------------------------------------ the field for a phone's keyboard
// A phone shows its keyboard only for a real field, and only when that is chosen while a finger is being lifted. So on every field of the glass
// lies one that nobody sees. It keeps no words: what changes in it goes to the game as letters and deletions, as if they came from a keyboard.
const PAD = '. '.repeat(12)      // there must be something to delete, or nobody hears of the key that does
function writer(hand) {
  const lines = []
  let heard = false, since = 0, drawn = 0    // does the game know that a line is chosen, when it was, and how many pictures ago
  let held = null    // the line a finger is on: the game may answer before it is lifted
  const now = () => performance.now()
  function line() {
    const e = document.createElement('input')
    Object.assign(e, {type:'text', className:'line', autocomplete:'off', spellcheck:false, tabIndex:-1, hidden:true})
    for (const [k, v] of Object.entries({autocorrect:'off', autocapitalize:'off', enterkeyhint:'done', 'aria-label':'Write here'})) e.setAttribute(k, v)
    let was = PAD
    const fill = () => { e.value = was = PAD; try { e.setSelectionRange(PAD.length, PAD.length) } catch {} }
    hand.share(e)
    e.addEventListener('touchstart', () => { held = e })
    e.addEventListener('touchcancel', () => { held = null })
    e.addEventListener('touchend', () => {
      held = null
      // A keyboard that was sent away comes back only for a new choice. It must find the field high up, or the browser pushes the page about.
      if (document.activeElement === e) e.blur()
      Object.assign(e.style, {left:0, top:0}); heard = false; since = now(); drawn = 0
      fill(); e.focus({preventScroll:true}); fill()
      api.touched?.()
    })
    e.addEventListener('focus', () => { hold.still = Infinity })
    e.addEventListener('blur', () => { hold.still = now() + 700 })
    e.addEventListener('input', v => {
      const a = [...was], b = [...e.value]
      let k = 0
      while (k < a.length && a[k] === b[k]) k++
      for (let i = k; i < a.length; i++) hand.put(1, 8)
      for (const c of b.slice(k)) hand.put(6, c.codePointAt(0))
      was = e.value
      if (!v.isComposing && b.length < 8) fill()
    })
    // Letters come from the line above alone; of the keys only those that end it or go on count.
    e.addEventListener('keydown', v => { v.stopPropagation(); if ([9, 13, 27].includes(v.keyCode) && !v.isComposing) { v.preventDefault(); hand.put(1, v.keyCode); hand.put(2, v.keyCode) } })
    for (const kind of ['keyup', 'paste']) e.addEventListener(kind, v => v.stopPropagation())
    document.body.append(e)
    return e
  }
  // Safari moves the page to show the field; there is nothing to move, it is in sight.
  visualViewport?.addEventListener('scroll', () => { if (now() < hold.still) scrollTo(0, 0) })
  let told = []
  return {
    /// A field of the glass, in pixels. `on`: 1 it lies there, 2 letters go into it now.
    tell(...field) { told.push(field) },
    /// After every picture. What was not told of is gone, and the keyboard with it.
    done() {
      const chosen = lines.indexOf(held ?? document.activeElement), open = told.findIndex(f => f[0] === 2), rest = [...told], places = []
      // The glass may show the field elsewhere once letters go into it: it is still the one that was chosen.
      if (chosen >= 0 && open >= 0) places[chosen] = rest.splice(open, 1)[0]
      for (let i = 0; rest.length; i++) places[i] ??= rest.shift()
      told = []
      const young = now() - since < 600 || ++drawn < 5    // a slow phone needs longer to hear of it
      for (let i = 0; i < Math.max(lines.length, places.length); i++) {
        const e = lines[i] ??= line()
        if (!places[i]) { if (!e.hidden) { e.blur(); e.hidden = true } continue }
        const [on, x, y, w, h] = places[i], k = hold.w / view.width
        e.hidden = false
        if (i === chosen) { if (on === 2) heard = true; else if (heard || !young) e.blur(); if (young) continue }
        const [l, t, wide, high] = hold.lies ? [hold.h - (y + h) * k, x * k, h * k, w * k] : [x * k, y * k, w * k, h * k]
        Object.assign(e.style, {left:l + 'px', top:t + 'px', width:wide + 'px', height:high + 'px'})
      }
    },
  }
}

// ------------------------------------------------------------------ small things the page keeps for the game
const store = {
  read() { const words = []; try { for (const k of Object.keys(localStorage).filter(k => k.startsWith('leyfall.'))) { const v = JSON.parse(localStorage[k]); words.push(+k.slice(8), v.length, ...v) } } catch {} return Uint32Array.from(words) },
  write(key, words) { try { localStorage['leyfall.' + key] = JSON.stringify([...words]) } catch {} },
}

// Pages opened as a file have no clipboard of their own; the old way still works there.
function copy(text) {
  const old = () => { const t = document.createElement('textarea'); t.value = text; t.style.cssText = 'position:fixed;opacity:0'; document.body.append(t); t.select(); try { document.execCommand('copy') } catch {} t.remove(); view.focus() }
  navigator.clipboard?.writeText ? navigator.clipboard.writeText(text).catch(old) : old()
  api.copied = text
}

// How fast the pictures come. What draws them is named too, because a browser that draws without the graphics card is the usual reason for a slow game.
const card = gl => { try { const e = gl.getExtension('WEBGL_debug_renderer_info'); return String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) } catch { return '' } }
const byHand = name => /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name)
const plainName = name => { const n = name.replace(/\((?:R|TM|C)\)/gi, ''); return (n.match(/^ANGLE \([^,]*, (?:ANGLE Metal Renderer: |Vulkan [\d.]+ \()?([^,(]+)/)?.[1] ?? n).replace(/ Direct3D.*| OpenGL.*/, '').trim().slice(0, 48) }
function pacer(name) {
  const line = document.getElementById('pace')
  let on = false, times = [], since = 0
  return {
    show(v) { on = v; line.hidden = !v; times = [] },
    beat(ms, now, share) {
      if (!on) return
      times.push(ms)
      if (now - since < 500 || times.length < 5) return
      const mean = times.reduce((a, b) => a + b, 0) / times.length, worst = Math.max(...times)
      line.textContent = `${Math.round(1000 / mean)} pictures a second, the slowest took ${Math.round(worst)} ms\n${view.width} × ${view.height}${share < .995 ? `, ${Math.round(share * 100)}% of full sharpness` : ''}\n${name}`
      since = now; times = []
    },
  }
}
let pace

// The light picture draws the world with fewer points than the screen has and the glass with all of them. A phone has about three to a point of
// the page, and nobody sees that many in grass; letters need them. This says how many the world gets, for a point of the page, at full sharpness.
const grains = () => Math.min(1.75, Math.sqrt(2e6 / (hold.w * hold.h)))
let quality = 1

let stopped = false
async function launch() {
  // While nothing is drawn yet, the times between pictures show how quick the screen is.
  const sharp = sharpness()
  const due = light ? pulse() : () => 1
  let last = 0, opening = !harness
  function idle(now) { if (!opening) return; if (due(now, false)) { if (last) sharp(now - last, 1, true); last = now } requestAnimationFrame(idle) }
  idle(0)
  let gpu = device(view, bundle)
  const name = card(gpu.gl)
  pace = pacer(plainName(name))
  if (byHand(name) && !harness) {
    word.textContent = 'This browser draws without your graphics card, so Slimefall will be very slow.\nTurn on hardware acceleration in its settings and open the page again.\n\n' + (hold.touch ? 'Tap' : 'Click') + ' to go on all the same.'
    word.hidden = false; word.className = 'over'
    word.addEventListener('pointerdown', () => { word.hidden = true; word.className = ''; view.focus() }, {once:true})
  }
  const {instance:{exports:x}} = await WebAssembly.instantiate(bytes('play'))
  const {slice, alloc} = memory(x)
  const state = alloc(bundle.gameBytes), keys = slice(1024), kept = slice(4096, Uint32Array), post = slice(65536, Uint32Array)
  const pool = () => new Uint32Array(x.memory.buffer, state, bundle.pool)
  const tape = () => new Uint32Array(x.memory.buffer, state + bundle.pool * 4, bundle.tape)
  const tapeEnd = () => new Int32Array(x.memory.buffer, state + (bundle.pool + bundle.tape) * 4, 3)
  const hand = input(), write = writer(hand)
  let ready = 0, inbox = []
  const past = store.read().subarray(0, kept.count)
  kept.data.set(past)
  const seed = harness ? +(query.get('seed') ?? 7) : crypto.getRandomValues(new Uint32Array(1))[0]
  x.boot(state, kept.at, past.length, seed)
  const audio = await sound(bundle).catch(e => { console.warn('No sound:', e); return null })
  api.touched = () => audio?.wake()
  const net = room({deliver:words => inbox.push(words), token:() => door.token()})
  const door = api.hall = hall({deliver:words => inbox.push(words), room:net, store, touch:() => hold.touch, focus:() => view.focus({preventScroll:true}), quiet:() => dispatchEvent(new Event('blur'))})
  door.begin()
  function other(op, i, tape, f, slab) {
    switch (op) {
      case 20: audio?.play(tape[i], f[i + 1], f[i + 2], f[i + 3], f[i + 4]); return i + 5
      case 21: audio?.mood(f.slice(i, i + 8)); return i + 8
      case 22: { const b = slab(tape[i], tape[i + 1]); (b[0] < 64 ? net : door).send(b); return i + 2 }
      case 23: { const c = ['default', 'pointer', 'none'][tape[i]] ?? 'default'; if (view.style.cursor !== c) view.style.cursor = c; return i + 1 }
      case 24: { const b = slab(tape[i + 1], tape[i + 2]).slice(); const w = new Uint32Array(b.buffer); store.write(tape[i], w); door.kept(tape[i], w); return i + 3 }
      case 25: ask(tape[i], tape[i + 1] | 0); return i + 2
      case 26: write.tell(tape[i], ...f.slice(i + 1, i + 5)); return i + 5
    }
    return -1
  }
  function ask(what, a) {
    if (what === 1) try { (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())?.then(() => hold.touch && screen.orientation?.lock?.('landscape')).catch(() => {}) } catch {}
    else if (what === 2 || what === 3) net.join(a, what === 3)
    else if (what === 4) net.leave()
    else if (what === 5) copy(net.link(a))
    else if (what === 6 || what === 7) hand.grab.set(what === 6)
    else if (what === 8) pace.show(a === 1)
    else if (what >= 9 && what <= 12) door.ask(what)
  }
  // One frame. `size` is the picture in pixels, `scale` how large the interface should be.
  function frame(dt, w, h, scale, dry) {
    const k = keys.data
    k.fill(0, 0, 16)
    k[0] = dt; k[1] = w; k[2] = h; k[3] = scale; k[4] = hand.at.x; k[5] = hand.at.y; k[6] = hand.at.buttons; k[7] = hand.at.inside
    k[919] = document.fullscreenEnabled ? 1 : 0
    k[922] = hand.grab.x; k[923] = hand.grab.y; k[924] = hand.grab.on() ? 1 : 0; hand.grab.x = hand.grab.y = 0
    k[920] = drawn; k[921] = on_way < 0 ? 0 : way
    k[12] = hold.touch ? 1 : 0; k[13] = light ? 1 : 0; k[14] = light ? Math.min(1, grains() * quality / scale) : 0
    // from 900 on: the edges a notch or a bar takes, in pixels, and five fingers: down, x, y
    hold.edges.forEach((v, i) => { k[900 + i] = v * scale })
    hand.fingers.forEach((f, i) => k.set([f.id < 0 ? 0 : 1, f.x, f.y], 904 + i * 3))
    k[8] = ready; k[9] = seed & 0xffff; k[10] = net.state(); k[11] = net.lonely()
    // what does not fit waits for the next picture: the hand in Slime holds 64
    const now = hand.events.splice(0, 60)
    k[15] = now.length
    now.forEach((e, i) => k.set(e, 16 + i * 4))
    let n = 0
    const p = post.data
    while (inbox.length && n + inbox[0].length + 1 <= p.length) { const m = inbox.shift(); p[n] = m.length; p.set(m, n + 1); n += m.length + 1 }
    x.frame(state, keys.at, k.length, post.at, n)
    const [, tn, lost] = tapeEnd()
    if (lost) console.warn('The deck was too small for ' + lost + ' orders')
    gpu.play(pool(), tape(), tn, other, dry)
    write.done()
  }
  // Which land is drawn. When the game asks for another one it is made while the old one is still to be seen, and takes its place at once.
  let drawn = query.has('land') ? +query.get('land') : x.wants_land(state), on_way = -1, way = 0
  if (query.has('land')) x.settle_on(state, drawn)
  async function travel(map) {
    if (on_way >= 0 || map === drawn) return
    on_way = map; way = 0
    try { await forge(gpu, v => { way = v }, map, false); if (!gpu.lost()) drawn = map } finally { on_way = -1 }
  }
  Object.assign(api, {x, state, slice, gpu, hand, hold, frame, net, audio, post:words => inbox.push(words)})
  if (harness) { // `only=none` makes nothing at all, for tools that never look at a picture
    if (query.get('only') === 'none') gpu.early = true; else await forge(gpu, v => { ready = v }, drawn, true)
    api.travel = async map => { if (query.get('only') === 'none') drawn = map; else await travel(map) }
    begun(); ready = 1; api.ready = true; return
  }
  gpu.early = true
  // the title waits until every program is compiled: asked for sooner, it would stand still for as long as the driver needs for the rest
  forge(gpu, v => { ready = Math.min(v, .99) }, drawn, true).then(async () => {
    while (!gpu.lost() && !gpu.warm(true)) await new Promise(r => setTimeout(r, 8))
    if (!gpu.lost()) { gpu.early = false; ready = 1 }
  }).catch(e => { if (!gpu.lost()) fail(e) })
  let grain = 0, touched = 0
  opening = false; last = performance.now()
  function loop(now) {
    if (stopped) return
    // In the menus a phone draws half as often once nobody has touched it for a while: that keeps it cool.
    if (hand.events.length || hand.fingers.some(f => f.id >= 0)) touched = now
    const fights = light && x.at_page(state) === MATCH, rests = light && now - touched > 2500 && !fights, stands = due(now, rests, fights)
    if (!stands) { requestAnimationFrame(loop); return }
    const gone = now - last, dt = Math.min(.1, Math.max(0, gone / 1000))
    last = now
    try {
      const real = devicePixelRatio || 1, most = Math.min(real, light ? 3 : 2)
      // Beats that are left out on purpose are no slowness.
      quality = sharp(gone * Math.min(1, 16.7 / stands), light ? .56 : most < 2 ? .64 : .5, ready < 1 || rests || document.hidden)
      hold.look()
      // In the light picture only the world loses points; where even that is not enough the glass gets two to a point of the page.
      const dpr = light ? quality < .7 ? Math.min(most, 2) : most : most * quality, was = grain
      // A pointer that rests stays where it is on the screen, however many pixels of the picture lie on one of the screen.
      grain = dpr / real
      if (was && grain !== was) hand.fit(grain / was)
      frame(dt, Math.max(2, Math.round(hold.w * dpr)), Math.max(2, Math.round(hold.h * dpr)), dpr)
      begun()
      if (ready === 1 && on_way < 0 && x.wants_land(state) !== drawn) travel(x.wants_land(state)).catch(e => { if (!gpu.lost()) fail(e) })
      pace.beat(gone, now, quality)
      requestAnimationFrame(loop)
    } catch (e) { fail(e) }
  }
  requestAnimationFrame(loop)
  // Fingers that were down when the page went away are never lifted.
  const seen = () => { if (document.hidden) dispatchEvent(new Event('blur')); audio?.hush(document.hidden || stopped); if (lost) mourn() }
  document.addEventListener('visibilitychange', seen)
  addEventListener('pageshow', seen)
  // Phones take the graphics card away from pages out of sight. The match is not in there, so everything drawn is made again and it goes on.
  // Where the card is not given back, only a reload helps, and the page says so.
  let wait, lost = false
  function mourn() {
    clearTimeout(wait)
    if (!document.hidden) wait = setTimeout(() => offer('The graphics card stopped and did not come back.\n\n' + (hold.touch ? 'Tap' : 'Click') + ' to open the page again.', () => location.reload()), 5000)
  }
  view.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = stopped = true; audio?.hush(true); say('The graphics card stopped for a moment.'); mourn() })
  view.addEventListener('webglcontextrestored', async () => {
    clearTimeout(wait); lost = false
    if (ready < 1) return location.reload()
    try {
      say('Drawing everything again.')
      gpu = api.gpu = device(view, bundle)
      await forge(gpu, v => say(`Drawing everything again: ${Math.round(v * 100)}%`), drawn, true)
      if (gpu.lost()) return
      x.renew(state)
      word.hidden = true; ready = 1
      stopped = false; audio?.hush(document.hidden)
      last = performance.now(); requestAnimationFrame(loop)
    } catch (e) { if (!gpu.lost()) fail(e) }
  })
}
const MATCH = 5            // front.AT_MATCH
const say = text => { word.textContent = text; word.hidden = false; word.className = 'over' }
function offer(text, then) { say(text); word.addEventListener('pointerup', then, {once:true}) }
launch().catch(fail)
