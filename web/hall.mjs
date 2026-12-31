// The way to the Hall, where players meet, and to Clerk, where they sign in. What the messages mean is in packages/net/src/hall.slime and cloud/hall.mjs;
// here the line is kept alive, a token is fetched for it, and what the page keeps for the player follows the account. See docs/ACCOUNTS.md.
//
// A page that does not come from the game's own Worker has no Hall: then nothing here does anything, and the game shows nothing of it.
const HALL = {HELLO:64, LOOK:67, STOP:68, KEEP:81, ERASE:82}, SAYS = {HALL:96, NO:98, LOOK:102, FOUND:103, KEPT:107, ERASED:109, DOOR:120}
const DOOR = {NONE:0, CALLING:1, OPEN:2, SHUT:3}, SIGN = {OUT:0, BUSY:1, ASKING:2, IN:3, FAILED:4}
const FOLLOWS = [1, 3, 4, 5, 6]     // what follows an account, of the things in `store`: settings and last choices. The name is the Hall's

export function hall({deliver, room, store, touch = () => false, page = globalThis.location, boxes = globalThis, focus = () => {}, quiet = () => {}}) {
  const query = new URLSearchParams(page.search), bytes = t => new TextEncoder().encode(t)
  const inside = globalThis.top && globalThis.top !== globalThis.self
  let door = DOOR.NONE, sign = SIGN.OUT, key = null, ws = null, tries = 0, again = 0, missed = 0, looking = false, over = false
  let signed = false, pid = 0, gone = false, given = 0, wanted = null
  const keep = (name, value) => { try { const b = boxes.localStorage; if (value === undefined) return b?.getItem(name) ?? null; value === null ? b?.removeItem(name) : b?.setItem(name, value) } catch { return null } }
  const give = b => { const w = new Uint32Array((b.length + 3) >> 2); new Uint8Array(w.buffer).set(b); deliver(w) }
  const tell = (d = door, s = sign) => { if (d === door && s === sign && given++) return; door = d; sign = s; give([SAYS.DOOR, door, sign]) }

  // ---------------------------------------------------------------- the line
  async function begin() {
    if (inside || query.has('relay') || !/^https?:$/.test(page.protocol)) return
    try {
      const a = await fetch(page.origin + '/hall', {signal:AbortSignal.timeout?.(10000)})
      if (!a.ok || !/json/.test(a.headers.get('content-type') ?? '')) return
      const said = await a.json()
      if (typeof said?.key === 'string' && place(said.key)) key = said.key
    } catch { /* no net, or a server that is only a relay */ }
    if (!key || over) return
    call()
    // whoever was signed in last time is again; so is whoever comes back from Google or Discord
    if (keep('leyfall-signed') || /[?&]__clerk_/.test(page.search)) enter(false)
  }
  function call() {
    clearTimeout(again)
    if (!key || ws || over) return
    if (door !== DOOR.SHUT) tell(DOOR.CALLING)
    let mine
    try { mine = ws = new WebSocket(page.origin.replace(/^http/, 'ws') + '/hall') } catch { return broke() }
    mine.binaryType = 'arraybuffer'
    mine.onopen = async () => {
      const t = await token()
      if (ws !== mine) return
      tell(DOOR.OPEN)
      hello(t)
    }
    mine.onmessage = e => { if (ws === mine) { missed = 0; if (typeof e.data !== 'string') hear(new Uint8Array(e.data)) } }
    mine.onclose = () => { if (ws === mine) broke() }
    mine.onerror = () => {}
  }
  function hello(t) {
    const b = new DataView(new ArrayBuffer(14)), me = room.me()
    b.setUint8(0, HALL.HELLO); b.setUint8(1, 1)
    ;[room.mark(), me[0], me[1]].forEach((v, i) => b.setUint32(2 + i * 4, v, true))
    said = !!t
    ws?.send(Uint8Array.from([...new Uint8Array(b.buffer), ...bytes(t)]))
  }
  let said = false, retried = false
  /// It broke, or the Hall was started anew. Try again, at first soon and then with growing pauses, not all pages at once.
  function broke() {
    ws = null; looking = false; wish = null
    if (over) return
    tell(DOOR.SHUT)
    if (globalThis.document?.hidden && tries > 3) return      // the page comes back when it is seen again
    again = setTimeout(call, Math.min(60000, 1000 * 2 ** tries++) * (.7 + Math.random() * .6))
  }
  const beat = setInterval(() => {
    if (ws?.readyState !== 1) return
    if (missed > 2) { const old = ws; ws = null; old.onclose = null; try { old.close() } catch {} return broke() }
    if (++since < (looking ? 1 : 3)) return
    since = 0; missed++
    ws.send('?')
    // The heartbeat wakes nobody. Whoever looks for a match asks again: should the Hall have missed its hour, it looks at the queue now.
    if (looking && wish) ws.send(wish)
  }, 10000)
  let since = 0, wish = null
  const seen = () => { if (!globalThis.document?.hidden && key && !ws) { tries = 0; call() } }
  globalThis.document?.addEventListener?.('visibilitychange', seen)
  globalThis.addEventListener?.('online', seen)
  globalThis.addEventListener?.('pagehide', () => { if (ws) { const old = ws; ws = null; old.onclose = null; old.close() } })
  globalThis.addEventListener?.('pageshow', e => { if (e.persisted) seen() })

  function hear(b) {
    const v = new DataView(b.buffer, b.byteOffset)
    if (b[0] === SAYS.HALL && b.length > 6) {
      tries = 0; signed = b[1] === 1
      const who = v.getUint32(2, true)
      if (signed && who !== pid) settle(who)
      pid = signed ? who : 0
    }
    // the token was not good: once more with a new one, then as a guest
    if (b[0] === SAYS.NO && b[1] === HALL.HELLO && said && !retried) { retried = true; token(true).then(t => { if (ws?.readyState === 1 && t) hello(t) }) }
    if (b[0] === SAYS.LOOK && !(looking = b[1] === 1)) wish = null
    if (b[0] === SAYS.FOUND) { looking = false; wish = null; call_out('A match is found') }
    if (b[0] === SAYS.KEPT) return arrives(b, v)
    if (b[0] === SAYS.ERASED) { gone = true; keep('leyfall-signed', null); keep('leyfall-when', null); tell(door, SIGN.OUT) }
    give(b)
  }
  /// Says so in the name of the page, for whoever waits in another tab.
  function call_out(words) {
    const d = globalThis.document
    if (!d?.hidden) return
    const was = d.title; d.title = '● ' + words
    d.addEventListener('visibilitychange', () => { d.title = was }, {once:true})
  }

  // ---------------------------------------------------------------- what follows the account
  // For each thing the time it was changed last, in seconds, and whose it was. What was there before anybody counted is as old as can be.
  const times = () => { try { const t = JSON.parse(keep('leyfall-when')); return t && typeof t === 'object' ? t : {} } catch { return {} } }
  const waiting = new Map()
  let late = 0, came = new Set()
  function kept(what, words) {
    if (!FOLLOWS.includes(what) || !key) return
    const t = times(); t[what] = Math.floor(Date.now() / 1000); keep('leyfall-when', JSON.stringify(t))
    waiting.set(what, [t[what], ...words])
    // a slider that is being pulled says something new in every picture
    clearTimeout(late); late = setTimeout(bring, 2500)
  }
  function bring() {
    if (!signed || ws?.readyState !== 1) return
    for (const [what, [stamp, ...words]] of waiting) if (words.length <= 64) {
      const b = new DataView(new ArrayBuffer(7 + words.length * 4))
      b.setUint8(0, HALL.KEEP); b.setUint8(1, what); b.setUint32(2, stamp, true); b.setUint8(6, words.length)
      words.forEach((w, i) => b.setUint32(7 + i * 4, w, true))
      ws.send(new Uint8Array(b.buffer))
    }
    waiting.clear()
  }
  /// Somebody has just signed in: what the account keeps comes now by itself. After it, what this browser has and is newer goes there.
  function settle(who) {
    const t = times(), other = t.who && t.who !== who
    came = new Set()
    if (other) for (const what of FOLLOWS) if (t[what]) t[what] = 1      // the last one here was somebody else
    t.who = who; keep('leyfall-when', JSON.stringify(t))
    setTimeout(() => {
      if (!signed || pid !== who) return
      const words = store.read()
      for (let i = 0; i + 1 < words.length; i += 2 + words[i + 1]) if (FOLLOWS.includes(words[i]) && !came.has(words[i])) waiting.set(words[i], [times()[words[i]] ?? 1, ...words.slice(i + 2, i + 2 + words[i + 1])])
      bring()
    }, 1500)
  }
  function arrives(b, v) {
    if (b.length < 7 || b.length < 7 + b[6] * 4) return
    const what = b[1], stamp = v.getUint32(2, true), t = times()
    if (!FOLLOWS.includes(what) || (t[what] ?? 0) > stamp) return
    came.add(what)
    if (t[what] === stamp) return
    t[what] = stamp; keep('leyfall-when', JSON.stringify(t))
    store.write(what, Uint32Array.from({length:b[6]}, (_, i) => v.getUint32(7 + i * 4, true)))
    give(b)
  }

  // ---------------------------------------------------------------- Clerk
  /// Where Clerk answers for this key. Plain http is for a stand-in on this very computer and for nothing else.
  function place(k) {
    const m = /^pk_(?:test|live)_([A-Za-z0-9+/=]+)$/.exec(k)
    if (!m) return null
    let host
    try { host = atob(m[1]) } catch { return null }
    if (!host.endsWith('$')) return null
    host = host.slice(0, -1)
    if (/^(localhost|127\.0\.0\.1):\d+$/.test(host)) return /^(localhost|127\.0\.0\.1)$/.test(page.hostname) ? 'http://' + host : null
    return /^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/.test(host) ? 'https://' + host : null
  }
  const script = (src, more = {}) => new Promise((yes, no) => {
    const s = document.createElement('script'), late = setTimeout(() => { s.remove(); no(Error('late')) }, 20000)
    Object.assign(s, {src, async:true, crossOrigin:'anonymous', onload:() => { clearTimeout(late); yes() }, onerror:() => { clearTimeout(late); s.remove(); no(Error('gone')) }})
    for (const [k, v] of Object.entries(more)) s.setAttribute(k, v)
    document.head.append(s)
  })
  // Colours and corners of the game, for Clerk's own windows.
  const looks = {
    variables:{colorPrimary:'#e2b35c', colorPrimaryForeground:'#2a1424', colorBackground:'#1c1436', colorForeground:'#f3e9d6', colorMuted:'#261b46', colorMutedForeground:'#c9c0dc', colorInput:'#120c26', colorInputForeground:'#f3e9d6',
      colorBorder:'#c9a86a', colorRing:'#ffce7a', colorNeutral:'#e9e0f2', colorDanger:'#ff9a86', colorSuccess:'#9fe0b0', colorWarning:'#ffce7a', colorShadow:'#05030c', colorModalBackdrop:'rgba(9,5,22,.78)', borderRadius:'14px', fontFamily:'inherit', fontFamilyButtons:'inherit'},
    elements:{modalBackdrop:{backdropFilter:'blur(3px)'}, cardBox:{border:'1px solid rgba(201,168,106,.75)', boxShadow:'0 24px 80px rgba(5,3,12,.8), 0 0 60px rgba(168,144,255,.18)'}, headerTitle:{fontFamily:'Georgia, serif', color:'#ffdf9e', letterSpacing:'.02em'},
      formButtonPrimary:{color:'#2a1424', fontWeight:700, boxShadow:'none', background:'linear-gradient(#ffe2a0,#d79c44)'}},
  }
  let ready = null
  const fetched = () => ready ??= (async () => {
    const from = place(key)
    // the windows, then what is behind them
    await script(from + '/npm/@clerk/ui@1/dist/ui.browser.js')
    await script(from + '/npm/@clerk/clerk-js@6/dist/clerk.browser.js', {'data-clerk-publishable-key':key})
    const c = globalThis.Clerk
    if (!c) throw Error('empty')
    // The game is one page: Clerk may leave it for Google or Discord, but it must not open it anew to show another part of it.
    const stay = (to, o) => { try { if (new URL(to, page.href).origin === page.origin) return } catch { return } o?.windowNavigate ? o.windowNavigate(to) : page.assign(to) }
    await c.load({ui:{ClerkUI:globalThis.__internal_ClerkUICtor}, appearance:looks, telemetry:false, routerPush:stay, routerReplace:stay, localization:{signIn:{start:{title:'Sign in to Slimefall', subtitle:'Your name, your rank and your matches stay with you'}}, signUp:{start:{title:'Join Slimefall', subtitle:'Your name, your rank and your matches stay with you'}}}})
    c.addListener(changed)
    return c
  })().catch(e => { ready = null; throw e })
  let was = null
  /// Somebody signed in or out, here or in another tab.
  function changed({session, user}) {
    if (session === undefined) return
    const now = session && user ? user.id : null
    if (now === was) return
    was = now; retried = false
    if (now) { if (!gone) { keep('leyfall-signed', '1'); tell(door, SIGN.IN) } }
    else { keep('leyfall-signed', null); tell(door, SIGN.OUT) }
    if (now && globalThis.document?.querySelector('.cl-modalBackdrop')) try { globalThis.Clerk.closeSignIn() } catch {}
    // the line stays; only who is on it changes
    if (!gone) token().then(t => { if (ws?.readyState === 1 && (t || signed)) hello(t) })
  }
  /// A fresh token, or nothing. It lives for a minute, so it is asked for whenever one is needed and never kept.
  async function token(fresh = false) {
    const c = globalThis.Clerk
    if (gone || !was || !c?.session) return ''
    try { return await Promise.race([c.session.getToken(fresh ? {skipCache:true} : undefined), new Promise(go => setTimeout(go, 6000, ''))]) ?? '' } catch { return '' }
  }
  /// Fetches Clerk; `show` also opens its window for signing in.
  async function enter(show) {
    if (!key || sign === SIGN.BUSY || sign === SIGN.ASKING) return
    if (show) tell(door, SIGN.BUSY)
    try {
      const c = await fetched()
      if (show && c.session) { gone = false; was = null; changed({session:c.session, user:c.user}); return }
      if (show) {
        // Production OAuth can return to a clean URL. This hint only triggers a
        // session check. Clerk and the Hall still verify the actual sign-in.
        keep('leyfall-signed', 'pending')
        window_open(() => c.openSignIn({oauthFlow:touch() ? 'redirect' : 'popup', withSignUp:true, fallbackRedirectUrl:page.href, signUpFallbackRedirectUrl:page.href, appearance:looks}))
      }
      // after a round over Google the window may be open again by itself, with a question
      else if (/[?&]__clerk_modal_state=/.test(page.search)) window_open(() => {})
      else if (!c.session) { keep('leyfall-signed', null); tell(door, SIGN.OUT) }
    } catch (e) { console.warn('Clerk did not come:', e.message); if (show) tell(door, SIGN.FAILED) }
  }
  // While one of Clerk's windows is open, the game takes no keys: `open()` says so to web/host.mjs.
  let watch = 0
  const shown = () => !!globalThis.document?.querySelector('.cl-modalBackdrop, .cl-modalContent')
  function window_open(act) {
    clearInterval(watch)
    quiet()
    document.documentElement.classList.add('door')
    if (sign !== SIGN.IN) tell(door, SIGN.ASKING)
    wanted = true
    const from = performance.now()
    let up = false
    try { act() } catch (e) { console.warn('Clerk:', e.message) }
    watch = setInterval(() => {
      if (shown()) { up = true; return }
      if (!up && performance.now() - from < 6000) return
      clearInterval(watch); wanted = null
      document.documentElement.classList.remove('door')
      if (sign === SIGN.ASKING) tell(door, was && !gone ? SIGN.IN : SIGN.OUT)
      focus()
    }, 120)
  }
  async function account() { if (!key) return; try { const c = await fetched(); if (c.user) window_open(() => c.openUserProfile({appearance:looks})); else enter(true) } catch { tell(door, SIGN.FAILED) } }
  async function leave() { try { const c = await fetched(); await c.signOut({redirectUrl:page.href}) } catch {} was = null; keep('leyfall-signed', null); tell(door, SIGN.OUT); if (signed && ws?.readyState === 1) hello('') }
  async function erase() {
    const t = await token(true)
    if (ws?.readyState !== 1 || !t) return give([SAYS.NO, HALL.ERASE, 9])
    ws.send(Uint8Array.from([HALL.ERASE, ...bytes(t)]))
  }

  return {
    begin, kept, token,
    /// Is one of Clerk's windows open? Then keys and touches are not for the game.
    open:() => !!wanted,
    send(b) {
      if (b[0] === HALL.LOOK) wish = b.slice(); else if (b[0] === HALL.STOP) wish = null
      if (ws?.readyState === 1) ws.send(b)
    },
    ask(what) { if (what === 9) enter(true); else if (what === 10) account(); else if (what === 11) leave(); else if (what === 12) erase() },
    stop() { over = true; clearInterval(beat); clearTimeout(again); ws?.close() },
  }
}
