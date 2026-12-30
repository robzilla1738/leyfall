// A stand-in for Clerk, for tests: a small server on this computer with a signing key of its own. It answers what the Worker asks (the public keys) and what a
// page asks (the two scripts, see `script`). Nothing of it is ever part of the game. Used by tools/halltest.mjs and tools/halltabs.mjs.
import http from 'node:http'
import crypto from 'node:crypto'

const b64 = v => Buffer.from(typeof v === 'string' ? v : JSON.stringify(v)).toString('base64url')
const pair = () => crypto.generateKeyPairSync('rsa', {modulusLength:2048})

export async function clerk() {
  const keys = new Map([['ins_one', pair()]]), stranger = pair()
  let asked = 0
  const server = http.createServer((q, a) => {
    a.setHeader('access-control-allow-origin', '*')
    const path = new URL(q.url, 'http://x').pathname
    if (path === '/.well-known/jwks.json') { asked++; a.setHeader('content-type', 'application/json'); return a.end(JSON.stringify({keys:[...keys].map(([kid, k]) => ({...k.publicKey.export({format:'jwk'}), kid, use:'sig', alg:'RS256'}))})) }
    if (path.endsWith('/ui.browser.js')) { a.setHeader('content-type', 'text/javascript'); return a.end('window.__internal_ClerkUICtor = class {}') }
    if (path.endsWith('/clerk.browser.js')) { a.setHeader('content-type', 'text/javascript'); return a.end(script) }
    // the page of the stand-in asks for a token here; the real one has a session for that
    if (path === '/token') { const who = new URL(q.url, 'http://x').searchParams.get('who'); return a.end(token({sub:'user_' + who, azp:q.headers.origin})) }
    a.statusCode = 404; a.end()
  })
  await new Promise(go => server.listen(0, '127.0.0.1', go))
  const port = server.address().port, host = `localhost:${port}`, issuer = `http://${host}`
  /// A token like Clerk's (version 2). `head` and `sign` are for the bad ones.
  function token({sub, azp, iss = issuer, now = Date.now() / 1000, life = 60, head = {}, kid = 'ins_one', sign, more = {}}) {
    const said = b64({alg:'RS256', cat:'cl_B7d4PD111AAA', kid, typ:'JWT', ...head}) + '.' + b64({azp, exp:Math.floor(now + life), fva:[0, -1], iat:Math.floor(now), iss, jti:crypto.randomBytes(8).toString('hex'), nbf:Math.floor(now - 10), sid:'sess_' + sub, sts:'active', sub, v:2, ...more})
    return said + '.' + (sign ? sign(said) : crypto.sign('RSA-SHA256', Buffer.from(said), (keys.get(kid) ?? stranger).privateKey).toString('base64url'))
  }
  return {
    issuer, host, token, stranger, key:'pk_test_' + Buffer.from(host + '$').toString('base64').replace(/=+$/, ''), asked:() => asked,
    turn(kid) { keys.clear(); keys.set(kid, pair()) }, publicPem:() => keys.values().next().value.publicKey.export({type:'spki', format:'pem'}),
    stop:() => new Promise(go => { server.closeAllConnections(); server.close(go) }),
  }
}

/// What the page finds in place of Clerk's script: the few calls that web/hall.mjs makes, and a window that signs in whoever it is told.
const script = `(() => {
  const at = new URL(document.currentScript.src).origin, hear = new Set(), keep = 'stand-in-clerk'
  let who = localStorage.getItem(keep), box = null
  const tell = () => hear.forEach(f => f({user:Clerk.user, session:Clerk.session}))
  const close = () => { box?.remove(); box = null }
  const open = (title, buttons) => { close(); box = document.createElement('div'); box.className = 'cl-modalBackdrop'
    box.style.cssText = 'position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;background:#0008'
    const card = box.appendChild(document.createElement('form')); card.className = 'cl-modalContent'; card.style.cssText = 'background:#1b1030;color:#f3e6c8;padding:30px;border-radius:18px;font:16px sans-serif'
    card.append(title); for (const [text, does] of buttons) { const b = card.appendChild(document.createElement('button')); b.type = 'button'; b.textContent = text; b.onclick = does; b.style.margin = '8px' }
    const i = card.appendChild(document.createElement('input')); i.placeholder = 'who'; i.id = 'stand-in-who'
    document.body.append(box) }
  window.Clerk = {
    loaded:false, get user() { return who ? {id:'user_' + who} : null },
    get session() { return who ? {getToken:async () => (await fetch(at + '/token?who=' + encodeURIComponent(who))).text()} : null },
    async load(o) { this.given = o; this.loaded = true; setTimeout(tell) },
    addListener(f) { hear.add(f); if (this.loaded) setTimeout(tell); return () => hear.delete(f) },
    openSignIn(o) { this.asked = o; open('Sign in (stand-in)', [['Go', () => { who = document.getElementById('stand-in-who').value || 'somebody'; localStorage.setItem(keep, who); close(); tell() }], ['Close', close]]) },
    openUserProfile() { open('Account (stand-in)', [['Close', close]]) }, closeSignIn:close, closeUserProfile:close,
    async signOut() { who = null; localStorage.removeItem(keep); tell() },
  }
})()`
