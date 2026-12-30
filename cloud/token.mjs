// Is somebody who they say they are? Clerk gives a page a short-lived token about its session, signed with a key whose public half anybody may fetch.
// There is no secret on our side: the publishable key names the place, and the place names the keys.
//
// A publishable key is `pk_test_` or `pk_live_` and the base64 of `HOST$`. For tests HOST may be this very computer; only then plain http is used.

const text = b => new TextDecoder('utf-8', {fatal:true}).decode(b)
function bytes(s) { if (!/^[A-Za-z0-9_-]+$/.test(s)) throw Error('letters'); return Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)) }

/// Where Clerk is for this key: `{host, issuer, here}`; null when it is none.
export function place(key) {
  const m = /^pk_(?:test|live)_([A-Za-z0-9+/_-]{4,400})={0,2}$/.exec(key ?? '')
  if (!m) return null
  let host
  try { host = text(bytes(m[1].replace(/\+/g, '-').replace(/\//g, '_'))) } catch { return null }
  if (!host.endsWith('$')) return null
  host = host.slice(0, -1).toLowerCase()
  const here = /^(?:localhost|127\.0\.0\.1)(?::\d{1,5})?$/.test(host)
  if (!here && !/^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(host)) return null
  return {host, issuer:(here ? 'http://' : 'https://') + host, here}
}

const GRACE = 5, FRESH = 6 * 3600e3, STALE = 48 * 3600e3, AGAIN = 30e3, LONGEST = 4096

/// Clerk's public keys, kept in memory and, because a sleeping Hall forgets, in `shelf` (`load()` gives and `save(rows)` takes `{kid, jwk, at}`).
export function ring(issuer, shelf) {
  const made = new Map()
  let rows = null, tried = 0, busy = null
  async function fetchThem() {
    tried = Date.now()
    const answer = await fetch(issuer + '/.well-known/jwks.json', {redirect:'manual', signal:AbortSignal.timeout(4000), headers:{accept:'application/json'}})
    // whoever sends us elsewhere is not Clerk: a redirect is no answer
    if (!answer.ok) throw Error('keys ' + answer.status)
    const t = await answer.text()
    if (t.length > 65536) throw Error('keys')
    const list = JSON.parse(t).keys
    if (!Array.isArray(list)) throw Error('keys')
    const at = Date.now()
    const next = list.slice(0, 8).filter(k => k && k.kty === 'RSA' && typeof k.kid === 'string' && k.kid.length <= 128 && (!k.use || k.use === 'sig') && (!k.alg || k.alg === 'RS256') && typeof k.n === 'string' && k.n.length >= 340 && k.n.length < 1400 && typeof k.e === 'string')
      .map(k => ({kid:k.kid, jwk:{kty:'RSA', n:k.n, e:k.e, alg:'RS256', ext:true}, at}))
    if (!next.length) throw Error('keys')
    rows = next; made.clear(); shelf.save(next)
  }
  return async kid => {
    rows ??= shelf.load()
    let row = rows.find(r => r.kid === kid)
    // an unknown key may be a new one: look once, but not for everybody who makes one up
    if (!row || Date.now() - row.at > FRESH) if (busy || Date.now() - tried > AGAIN && (row || !rows.length || Date.now() - rows[0].at > AGAIN)) {
      try { await (busy ??= fetchThem().finally(() => { busy = null })) } catch (e) { console.error('keys', e.message) /* the old ones must do for now */ }
      row = rows.find(r => r.kid === kid)
    }
    if (!row || Date.now() - row.at > STALE) return null
    if (!made.has(kid)) made.set(kid, await crypto.subtle.importKey('jwk', row.jwk, {name:'RSASSA-PKCS1-v1_5', hash:'SHA-256'}, false, ['verify']))
    return made.get(kid)
  }
}

/// Whom a token speaks of, or null. `origin` is the page's own address, `key` what `ring` gives.
export async function whose(token, {issuer, origin, key, now = Date.now() / 1000}) {
  try {
    if (typeof token !== 'string' || token.length > LONGEST) return null
    const parts = token.split('.')
    if (parts.length !== 3) return null
    const head = JSON.parse(text(bytes(parts[0])))
    // one way of signing and no other: a token does not choose how it is checked
    if (head?.alg !== 'RS256' || typeof head.kid !== 'string' || !head.kid || head.kid.length > 128 || head.crit) return null
    const said = JSON.parse(text(bytes(parts[1])))
    if (said?.iss !== issuer || said.azp !== origin) return null
    if (!(Number.isFinite(said.exp) && now < said.exp + GRACE) || !(Number.isFinite(said.nbf) && said.nbf <= now + GRACE)) return null
    if (typeof said.sub !== 'string' || !/^[\w-]{1,128}$/.test(said.sub) || said.sts === 'pending') return null
    const lock = await key(head.kid)
    if (!lock || !await crypto.subtle.verify('RSASSA-PKCS1-v1_5', lock, bytes(parts[2]), new TextEncoder().encode(parts[0] + '.' + parts[1]))) return null
    return said.sub
  } catch { return null }
}
