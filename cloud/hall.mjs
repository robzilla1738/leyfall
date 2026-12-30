// The Hall: who plays Slimefall, what they have done, who is here now, and who looks for a match. One Durable Object for everybody, with its own SQLite.
// It sleeps whenever nobody says anything: the lines stay open without it, what it must remember of each lies in the line's own attachment, and the
// rest in the tables. Nothing here is lost when it is put out of memory or a new version arrives, except the queue, which the pages ask for again.
// The messages are written down in docs/ACCOUNTS.md; packages/net/src/hall.slime is the other end.
import {DurableObject} from 'cloudflare:workers'
import {place, ring, whose} from './token.mjs'
import {ALONE, FULL, LETTERS, LISTED, PARTY, START, WAIT, allowed, change, deal, fold, given, strength, tidy} from './rules.mjs'

export const T = {HELLO:64, GUEST:65, DOING:66, LOOK:67, STOP:68, BOTS:69, LIST:70, BEST:71, ME:72, NAME:73, STAR:74, HUSH:75, INVITE:76, ANSWER:77, PART:78, WATCH:79, ALONE:80, KEEP:81, ERASE:82, PARTY:83}
export const F = {HALL:96, COUNT:97, NO:98, LIST:99, BEST:100, ME:101, LOOK:102, FOUND:103, PARTY:104, ASKED:105, RATED:106, KEPT:107, GO:108, ERASED:109, ANSWERED:110}
const WHY = {FAST:1, TAKEN:2, FORBIDDEN:3, LETTERS:4, WAIT:5, ACCOUNT:6, AWAY:7, NOT_NOW:8, TOKEN:9, FULL:10, VERSION:11}
const DO = {MENU:0, LOOKING:1, CHOOSING:2, PLAYING:3, WATCHING:4, ALONE:5}
export const RATED = {YES:0, SHORT:1, ONE_SIDE:2, QUARREL:3, FRIENDS:4, GUEST:5, LEFT:6}
/// How many tokens each message takes from its line; thirty at most, three more every second.
const COST = {[T.HELLO]:6, [T.GUEST]:2, [T.DOING]:1, [T.LOOK]:3, [T.STOP]:1, [T.BOTS]:4, [T.LIST]:2, [T.BEST]:3, [T.ME]:2, [T.NAME]:3, [T.STAR]:1, [T.HUSH]:1, [T.INVITE]:5, [T.ANSWER]:1, [T.PART]:1, [T.WATCH]:3, [T.ALONE]:5, [T.KEEP]:2, [T.ERASE]:6, [T.PARTY]:2}
const WORD_MOST = 5000, LINES_MOST = 20000, HOUSE_MOST = 60, OPEN = 5 * 60e3, CHOOSE = 48e3, SILENT = 150e3, STILL = 75e3, COUNTED = 10e3, HOUR = 3600e3, DAY = 24 * HOUR
const PIECE = 50, STARS = 100, ASKED = 4, LAST = 20, COUNTS = 240, PLAYED_LONG = 180
const KEPT_KEYS = new Set([1, 3, 4, 5, 6]), KEPT_WORDS = 64

// ---------------------------------------------------------------- numbers to bytes and back, as in packages/net/src/bytes.slime
class Pen {
  constructor(kind) { this.b = [kind] }
  u8(v) { this.b.push(v & 255); return this }
  u16(v) { v = Math.max(0, Math.min(65535, Math.round(v))); this.b.push(v & 255, v >> 8); return this }
  u32(v) { this.b.push(v & 255, v >>> 8 & 255, v >>> 16 & 255, v >>> 24); return this }
  num(v) { v = Math.max(0, Math.min(0xffffffff, Math.round(v))); while (v > 127) { this.b.push(v % 128 | 128); v = Math.floor(v / 128) } this.b.push(v); return this }
  name(t) { const l = [...t].slice(0, LETTERS); this.u8(l.length); for (const c of l) this.num(c.codePointAt(0)); return this }
}
class Finger {
  constructor(b, at = 1) { this.b = b; this.at = at }
  u8() { if (this.at >= this.b.length) throw Error('short'); return this.b[this.at++] }
  u16() { return this.u8() | this.u8() << 8 }
  u32() { return (this.u16() | this.u16() << 16) >>> 0 }
  num() { let v = 0; for (let i = 0; i < 5; i++) { const x = this.u8(); v += (x & 127) * 128 ** i; if (x < 128) return v } throw Error('long') }
  name() { const n = this.u8(); if (n > LETTERS) throw Error('name'); let t = ''; for (let i = 0; i < n; i++) { const c = this.num(); if (c > 65535) throw Error('name'); t += String.fromCharCode(c) } return t }
  rest() { return this.b.subarray(this.at) }
}
const some = () => crypto.getRandomValues(new Uint32Array(1))[0] || 1
const hex = async t => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map(b => b.toString(16).padStart(2, '0')).join('')
const SIGNS = 'BCDFGHJKLMNPQRSTVWXZ', CODES = 20 ** 5
const letters = code => { let v = code - 1, t = ''; for (let i = 0; i < 5; i++) { t = SIGNS[v % 20] + t; v = Math.floor(v / 20) } return t }
const mean = list => list.reduce((a, b) => a + b, 0) / list.length
/// What is written about somebody: with people, against bots; for each matches, wins, takedowns, falls, assists, seconds, the best match and the same
/// for every champion. Then the last matches.
const blank = () => ({m:[0, 0, 0, 0, 0, 0], b:[0, 0, 0, 0, 0, 0], mc:{}, bc:{}, mb:null, bb:null, l:[], t:0})
const add = (sum, won, n, secs) => [1, won ? 1 : 0, n[0], n[1], n[2], secs].map((v, i) => v + (sum?.[i] ?? 0))
function note(book, how, champ, won, n, secs) {
  book[how] = add(book[how], won, n, secs)
  book[how + 'c'][champ] = add(book[how + 'c'][champ], won, n, secs)
  const good = v => v[1] * 2 + v[3] - v[2], best = [champ, n[0], n[1], n[2]]
  if (!book[how + 'b'] || good(best) > good(book[how + 'b'])) book[how + 'b'] = best
}

export class Hall extends DurableObject {
  constructor(state, env) {
    super(state, env)
    this.sql = state.storage.sql
    this.clerk = place(env.CLERK_KEY)
    // only tests on this very computer may let time run faster
    this.pace = this.clerk?.here && +env.PACE > 0 ? +env.PACE : 1
    this.lines = new Map()       // socket -> what is known of it, see `greet`
    this.houses = new Map()      // address -> how much it may still say
    this.rooms = new Map()       // matches the Hall made, by number
    this.told = 0; this.stirred = false; this.swept = 0; this.rang = 0; this.dealing = false
    this.ctx.blockConcurrencyWhile(async () => {
      this.sql.exec(`CREATE TABLE IF NOT EXISTS players(uid INTEGER PRIMARY KEY, sub TEXT UNIQUE NOT NULL, pid INTEGER UNIQUE NOT NULL, name TEXT NOT NULL, fold TEXT UNIQUE NOT NULL,
          named INTEGER NOT NULL, born INTEGER NOT NULL, seen INTEGER NOT NULL, rating INTEGER NOT NULL, rated INTEGER NOT NULL, book TEXT NOT NULL, kept TEXT NOT NULL);
        CREATE INDEX IF NOT EXISTS best ON players(rating DESC) WHERE rated >= ${LISTED};
        CREATE TABLE IF NOT EXISTS stars(a INTEGER NOT NULL, b INTEGER NOT NULL, PRIMARY KEY(a, b)) WITHOUT ROWID;
        CREATE INDEX IF NOT EXISTS starred ON stars(b);
        CREATE TABLE IF NOT EXISTS hushed(a INTEGER NOT NULL, b INTEGER NOT NULL, PRIMARY KEY(a, b)) WITHOUT ROWID;
        CREATE TABLE IF NOT EXISTS matches(id TEXT PRIMARY KEY, at INTEGER NOT NULL) WITHOUT ROWID;
        CREATE TABLE IF NOT EXISTS rooms(code INTEGER PRIMARY KEY, at INTEGER NOT NULL, room TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS keys(kid TEXT PRIMARY KEY, jwk TEXT NOT NULL, at INTEGER NOT NULL) WITHOUT ROWID;`)
      this.due = await state.storage.getAlarm() ?? 0
      for (const r of this.sql.exec('SELECT code, at, room FROM rooms')) this.rooms.set(r.code, {...JSON.parse(r.room), at:r.at})
      for (const ws of state.getWebSockets()) { const a = ws.deserializeAttachment(); if (a) this.lines.set(ws, a) }
    })
    // the heartbeat of the pages is answered without waking anybody
    state.setWebSocketAutoResponse(new WebSocketRequestResponsePair('?', '!'))
    this.key = this.clerk && ring(this.clerk.issuer, {
      load:() => this.sql.exec('SELECT kid, jwk, at FROM keys').toArray().map(k => ({...k, jwk:JSON.parse(k.jwk)})),
      save:rows => this.ctx.storage.transactionSync(() => { this.sql.exec('DELETE FROM keys'); for (const k of rows) this.sql.exec('INSERT OR REPLACE INTO keys VALUES(?, ?, ?)', k.kid, JSON.stringify(k.jwk), k.at) }),
    })
  }

  // ---------------------------------------------------------------- lines
  async fetch(ask) {
    const from = new URL(ask.url).searchParams, house = (await hex('house ' + from.get('from'))).slice(0, 16)
    let near = 0
    for (const a of this.lines.values()) if (a.house === house) near++
    if (near >= HOUSE_MOST || this.lines.size >= LINES_MOST) return new Response('Too many lines.\n', {status:429})
    const [theirs, mine] = Object.values(new WebSocketPair())
    this.ctx.acceptWebSocket(mine)
    // uid 0 is a guest. look: {land, at}. asked: invitations that wait for an answer. left: tokens and when they were counted
    this.keep(mine, {uid:0, pid:0, name:'', rating:START, rated:0, key:'', build:0, house, origin:from.get('origin'), doing:DO.MENU, room:0, since:Date.now(), heard:Date.now(), look:null, party:0, lead:false, asked:[], hushed:[], left:[30, Date.now()]})
    return new Response(null, {status:101, webSocket:theirs})
  }
  keep(ws, a) { this.lines.set(ws, a); try { ws.serializeAttachment(a) } catch {} }
  say(ws, pen) { try { ws.send(new Uint8Array(pen.b)) } catch {} }
  no(ws, what, why) { this.say(ws, new Pen(F.NO).u8(what).u8(why)) }
  /// The page of a person that spoke last.
  at(pid) { let best = null; for (const [ws, a] of this.lines) if (a.pid === pid && pid && (!best || a.heard > this.lines.get(best).heard)) best = ws; return best }
  seen(ws, a) { return Math.max(a.heard, this.ctx.getWebSocketAutoResponseTimestamp(ws)?.getTime() ?? 0) }

  /// A line may say thirty things at once and three a second, an address ten times as much. False when it is too much.
  may(a, cost) {
    const now = Date.now(), more = (left, most, by) => { left[0] = Math.min(most, left[0] + (now - left[1]) / 1000 * by); left[1] = now; return left }
    if (this.houses.size > 5000) this.houses.clear()
    const house = more(this.houses.get(a.house) ?? this.houses.set(a.house, [300, now]).get(a.house), 300, 30), own = more(a.left, 30, 3)
    own[0] -= cost; house[0] -= cost
    return own[0] >= 0 && house[0] >= 0
  }
  async webSocketMessage(ws, data) {
    const a = this.lines.get(ws)
    if (!a) return ws.close(1008)
    if (typeof data === 'string' || !data.byteLength || data.byteLength > WORD_MOST) return this.gone(ws, 1008)
    const b = new Uint8Array(data), kind = b[0], f = new Finger(b)
    a.heard = Date.now()
    if (!COST[kind]) return this.gone(ws, 1008)
    if (!this.may(a, COST[kind])) {
      // whoever goes on all the same is shown the door
      if (a.left[0] < -60) return this.gone(ws, 1008)
      this.keep(ws, a)
      return this.no(ws, kind, WHY.FAST)
    }
    if (kind !== T.HELLO && !a.pid) return this.gone(ws, 1008)
    try { await this[HEAR[kind]](ws, a, f) } catch (e) { if (/^(short|long|name)$/.test(e.message)) return this.gone(ws, 1008); console.error('hall', kind, e.message); this.no(ws, kind, WHY.NOT_NOW) }
    if (this.lines.has(ws)) this.keep(ws, a)
    this.tend()
  }
  webSocketClose(ws) { this.gone(ws); this.tend() }
  webSocketError(ws) { this.gone(ws); this.tend() }
  /// Somebody's page is closed: out of the queue and the party at once.
  gone(ws, why = 1000) {
    const a = this.lines.get(ws)
    this.lines.delete(ws)
    try { ws.close(why) } catch {}
    if (!a) return
    if (a.party) this.part(ws, a)
    if (a.pid) this.stirred = true
  }

  // ---------------------------------------------------------------- who is it?
  /// version, build, two halves of the secret the page also shows to rooms, and a token or nothing.
  async greet(ws, a, f) {
    const version = f.u8(), build = f.u32(), key = f.u32() + ',' + f.u32(), token = f.rest()
    if (version !== 1) return this.no(ws, T.HELLO, WHY.VERSION)
    const guest = parseInt((await hex('guest ' + key)).slice(0, 8), 16) || 1
    let who = null
    if (token.length) { who = await this.known(new TextDecoder().decode(token), a.origin, a.name); if (!who) this.no(ws, T.HELLO, WHY.TOKEN) }
    if (!this.lines.has(ws)) return
    a.key = key; a.build = build
    if (who) Object.assign(a, {uid:who.uid, pid:who.pid, name:who.name, rating:who.rating, rated:who.rated})
    else Object.assign(a, {uid:0, pid:guest, name:a.uid ? '' : a.name, rating:START, rated:0})
    this.stirred = true
    this.say(ws, this.card(a, who))
    this.say(ws, this.counts())
    if (who) for (const [k, [stamp, ...words]] of Object.entries(JSON.parse(who.kept))) { const p = new Pen(F.KEPT).u8(+k).u32(stamp).u8(words.length); for (const w of words) p.u32(w); this.say(ws, p) }
    if (a.party) this.gather(a.party)
  }
  card(a, who) { return new Pen(F.HALL).u8(a.uid ? 1 : 0).u32(a.pid).name(a.name).u16(a.rating).u16(a.rated).u8((who?.fresh ? 1 : 0) | (who && !who.named ? 2 : 0)) }
  /// The account that a token speaks of; it is made the first time. `wish` is what the browser called itself.
  async known(token, origin, wish = '') {
    if (!this.clerk) return null
    const sub = await whose(token, {issuer:this.clerk.issuer, origin, key:this.key})
    if (!sub) return null
    // what is kept is not Clerk's number but a sum of it: it finds the account again and says nothing to anybody else
    const mark = await hex(this.clerk.issuer + '|' + sub), now = Date.now()
    const old = this.sql.exec('SELECT * FROM players WHERE sub = ?', mark).toArray()[0]
    if (old) { if (now - old.seen > 6 * HOUR) this.sql.exec('UPDATE players SET seen = ? WHERE uid = ?', now, old.uid); return old }
    let name = tidy(wish)
    if (!name || !allowed(name) || fold(name) === 'player' || this.sql.exec('SELECT 1 FROM players WHERE fold = ?', fold(name)).toArray().length) name = null
    for (let i = 0; i < 20; i++) { const n = name ?? given()
      try { this.sql.exec('INSERT INTO players(sub, pid, name, fold, named, born, seen, rating, rated, book, kept) VALUES(?, ?, ?, ?, 0, ?, ?, ?, 0, ?, ?)', mark, some(), n, fold(n), now, now, START, JSON.stringify(blank()), '{}'); break } catch { name = null } }
    const made = this.sql.exec('SELECT * FROM players WHERE sub = ?', mark).toArray()[0]
    return made && {...made, fresh:true}
  }
  player(uid) { return this.sql.exec('SELECT * FROM players WHERE uid = ?', uid).toArray()[0] }
  /// Called by a room: whom does this token speak of?
  async know(token, origin) { const p = typeof token === 'string' ? await this.known(token, origin) : null; return p ? {pid:p.pid, name:p.name} : null }

  guest(ws, a, f) { const n = tidy(f.name()); if (a.uid) return; a.name = n && allowed(n) ? n : ''; if (a.party) this.gather(a.party) }
  name(ws, a, f) {
    const wish = f.name(), p = a.uid && this.player(a.uid)
    if (!p) return this.no(ws, T.NAME, WHY.ACCOUNT)
    const n = tidy(wish)
    if (!n) return this.no(ws, T.NAME, WHY.LETTERS)
    if (!allowed(n)) return this.no(ws, T.NAME, WHY.FORBIDDEN)
    if (n === p.name && p.named) return this.say(ws, this.card(a, p))
    if (Date.now() - p.named < HOUR / this.pace) return this.no(ws, T.NAME, WHY.WAIT)
    if (this.sql.exec('SELECT 1 FROM players WHERE fold = ? AND uid <> ?', fold(n), a.uid).toArray().length) return this.no(ws, T.NAME, WHY.TAKEN)
    this.sql.exec('UPDATE players SET name = ?, fold = ?, named = ? WHERE uid = ?', n, fold(n), Date.now(), a.uid)
    for (const [o, c] of this.lines) if (c.uid === a.uid) { c.name = n; this.keep(o, c); this.say(o, this.card(c, {named:1})); if (c.party) this.gather(c.party) }
  }
  doing(ws, a, f) {
    const what = f.u8(), room = f.u32()
    if (what > 5 || room > CODES) return
    if (a.doing !== what || a.room !== room) { a.since = Date.now(); a.doing = what; a.room = room }
    // whoever is in a match does not look for one
    if (what > 1 && a.look) this.stop(ws, a)
  }

  // ---------------------------------------------------------------- what is kept
  me(ws, a) {
    const p = a.uid && this.player(a.uid)
    if (!p) return this.no(ws, T.ME, WHY.ACCOUNT)
    const book = JSON.parse(p.book), pen = new Pen(F.ME).u16((Date.now() - p.born) / DAY), now = Date.now()
    const sum = s => { pen.num(s[0]).num(s[1]).num(s[2]).num(s[3]).num(s[4]).num(s[5]) }
    for (const how of ['m', 'b']) {
      sum(book[how])
      const best = book[how + 'b'], champs = Object.entries(book[how + 'c']).sort((x, y) => y[1][0] - x[1][0]).slice(0, 32)
      if (best) pen.u8(best[0]).num(best[1]).num(best[2]).num(best[3]); else pen.u8(255).num(0).num(0).num(0)
      pen.u8(champs.length)
      for (const [c, s] of champs) { pen.u8(+c); sum(s) }
    }
    pen.u8(book.l.length)
    for (const [at, champ, land, secs, bits, by, k, d, s] of book.l) pen.num((now - at) / 60e3).u8(champ).u8(land).u16(secs).u8(bits).u16(1000 + by).num(k).num(d).num(s)
    this.say(ws, pen)
  }
  /// The first hundred, and my own place among all who have played enough.
  best(ws, a) {
    const rows = this.sql.exec(`SELECT pid, name, rating, rated, book FROM players WHERE rated >= ${LISTED} ORDER BY rating DESC LIMIT 100`).toArray()
    const mine = a.uid && this.player(a.uid), place = mine && mine.rated >= LISTED ? this.sql.exec(`SELECT COUNT(*) AS n FROM players WHERE rated >= ${LISTED} AND rating > ?`, mine.rating).one().n + 1 : 0
    const pen = new Pen(F.BEST).u16(place).u8(rows.length)
    for (const r of rows) { const b = JSON.parse(r.book); pen.u32(r.pid).name(r.name).u16(r.rating).u16(b.m[0]).u16(b.m[1]) }
    this.say(ws, pen)
  }
  /// Settings and last choices of a page: the newer ones stay.
  save(ws, a, f) {
    const key = f.u8(), stamp = f.u32(), n = f.u8(), p = a.uid && this.player(a.uid)
    if (!p || !KEPT_KEYS.has(key) || n > KEPT_WORDS || stamp > Date.now() / 1000 + 300) return
    const words = Array.from({length:n}, () => f.u32()), kept = JSON.parse(p.kept)
    if (kept[key]?.[0] >= stamp) return
    kept[key] = [stamp, ...words]
    this.sql.exec('UPDATE players SET kept = ? WHERE uid = ?', JSON.stringify(kept), a.uid)
  }
  /// A match alone against bots, told by the page itself. It is believed as far as time allows, and stands apart from everything else.
  alone(ws, a, f) {
    const champ = f.u8(), land = f.u8(), won = f.u8(), secs = f.u16(), n = [f.num(), f.num(), f.num()], p = a.uid && this.player(a.uid), now = Date.now()
    if (!p || champ > 63 || land > 2 || secs < COUNTS || secs > 3 * 3600 || n.some(v => v > 999)) return
    const book = JSON.parse(p.book)
    if ((now - book.t) * this.pace < secs * 900) return
    book.t = now
    note(book, 'b', champ, won === 1, n, secs)
    book.l = [[now, champ, land, secs, (won === 1 ? 1 : 0) | 2, 0, ...n], ...book.l].slice(0, LAST)
    this.sql.exec('UPDATE players SET book = ?, seen = ? WHERE uid = ?', JSON.stringify(book), now, a.uid)
  }
  /// Everything that is known about somebody, gone. It asks for a fresh token: an open page alone is not enough.
  async erase(ws, a, f) {
    const p = await this.known(new TextDecoder().decode(f.rest()), a.origin)
    if (!p || p.uid !== a.uid) return this.no(ws, T.ERASE, WHY.TOKEN)
    this.ctx.storage.transactionSync(() => {
      this.sql.exec('DELETE FROM players WHERE uid = ?', p.uid)
      for (const t of ['stars', 'hushed']) this.sql.exec(`DELETE FROM ${t} WHERE a = ? OR b = ?`, p.uid, p.uid)
    })
    for (const [o, c] of [...this.lines]) if (c.uid === p.uid) {
      if (c.look) this.stop(o, c)
      if (c.party) this.part(o, c)
      Object.assign(c, {uid:0, name:'', rating:START, rated:0, pid:parseInt((await hex('guest ' + c.key)).slice(0, 8), 16) || 1})
      this.keep(o, c); this.say(o, new Pen(F.ERASED)); this.say(o, this.card(c))
    }
    for (const [o, c] of this.lines) if (c.asked.some(q => q.pid === p.pid)) { c.asked = c.asked.filter(q => q.pid !== p.pid); this.keep(o, c) }
  }

  // ---------------------------------------------------------------- who is here
  counts() { const all = new Set(); let looking = 0; for (const a of this.lines.values()) if (a.pid) { all.add(a.pid); if (a.look) looking++ } return new Pen(F.COUNT).u16(all.size).u16(looking) }
  list(ws, a, f) {
    const from = f.u16(), mine = new Set(), theirs = new Set(), hushed = new Set(a.hushed)
    if (a.uid) {
      for (const r of this.sql.exec('SELECT p.pid FROM stars s JOIN players p ON p.uid = s.b WHERE s.a = ?', a.uid)) mine.add(r.pid)
      for (const r of this.sql.exec('SELECT p.pid FROM stars s JOIN players p ON p.uid = s.a WHERE s.b = ? LIMIT 500', a.uid)) theirs.add(r.pid)
      for (const r of this.sql.exec('SELECT p.pid FROM hushed s JOIN players p ON p.uid = s.b WHERE s.a = ?', a.uid)) hushed.add(r.pid)
    }
    const here = new Map()
    for (const c of this.lines.values()) if (c.pid && c.pid !== a.pid && !(here.get(c.pid)?.heard > c.heard)) here.set(c.pid, c)
    const rank = c => (mine.has(c.pid) ? 0 : c.uid ? 1 : c.name ? 2 : 3)
    const all = [...here.values()].sort((x, y) => rank(x) - rank(y) || y.rating - x.rating || x.pid - y.pid)
    // friends who are not here stand at the end
    const away = [...mine].filter(pid => !here.has(pid)).slice(0, STARS)
    const total = all.length + away.length, pen = new Pen(F.LIST).u16(total).u16(from), rows = []
    for (const c of all.slice(from, from + PIECE)) rows.push([c.pid, (c.uid ? 0 : 4) | this.gate(a, c, mine, theirs), c.name, c.rating, c.look ? DO.LOOKING : c.doing, (Date.now() - (c.look?.at ?? c.since)) / 60e3])
    for (const pid of away.slice(Math.max(0, from - all.length), Math.max(0, from + PIECE - all.length))) { const p = this.sql.exec('SELECT name, rating, seen FROM players WHERE pid = ?', pid).toArray()[0]; if (p) rows.push([pid, 16, p.name, p.rating, 0, (Date.now() - p.seen) / 60e3]) }
    pen.u8(rows.length)
    for (const [pid, bits, name, rating, doing, minutes] of rows) pen.u32(pid).u8(bits | (mine.has(pid) ? 1 : 0) | (theirs.has(pid) ? 2 : 0) | (hushed.has(pid) ? 8 : 0)).name(name).u16(rating).u8(doing).u16(minutes)
    this.say(ws, pen)
  }
  /// May one go and see them? Everybody may watch a match the Hall made. A room of friends is open to those who have marked each other.
  gate(a, c, mine, theirs) {
    if (!c.room || c.doing < DO.CHOOSING || c.doing > DO.WATCHING || c.build !== a.build) return 0
    if (this.rooms.has(c.room)) return 32
    return mine.has(c.pid) && theirs.has(c.pid) ? 64 : 0
  }
  friends(a, c) { return !!(a.uid && c.uid) && this.sql.exec('SELECT COUNT(*) AS n FROM stars WHERE a = ? AND b = ? OR a = ? AND b = ?', a.uid, c.uid, c.uid, a.uid).one().n === 2 }
  watch(ws, a, f) {
    const o = this.at(f.u32()), c = o && this.lines.get(o)
    if (!c || !c.room) return this.no(ws, T.WATCH, WHY.AWAY)
    const all = this.friends(a, c) ? new Set([c.pid]) : new Set()
    if (!this.gate(a, c, all, all)) return this.no(ws, T.WATCH, c.build !== a.build ? WHY.VERSION : WHY.NOT_NOW)
    this.say(ws, new Pen(F.GO).u32(c.room).u8(0))
  }
  other(pid) { return this.sql.exec('SELECT uid FROM players WHERE pid = ?', pid).toArray()[0]?.uid ?? 0 }
  star(ws, a, f) {
    const uid = this.other(f.u32()), on = f.u8() === 1
    if (!a.uid || !uid || uid === a.uid) return this.no(ws, T.STAR, WHY.ACCOUNT)
    if (!on) return void this.sql.exec('DELETE FROM stars WHERE a = ? AND b = ?', a.uid, uid)
    if (this.sql.exec('SELECT COUNT(*) AS n FROM stars WHERE a = ?', a.uid).one().n >= STARS) return this.no(ws, T.STAR, WHY.FULL)
    this.sql.exec('INSERT OR IGNORE INTO stars VALUES(?, ?)', a.uid, uid)
  }
  hush(ws, a, f) { const pid = f.u32(), on = f.u8() === 1; this.quiet(a, pid, on) }
  /// To hear no more from somebody. An account remembers it for good, a guest as long as the page is open.
  quiet(a, pid, on) {
    const uid = a.uid && this.other(pid)
    a.asked = a.asked.filter(q => !on || q.pid !== pid)
    if (!uid) { a.hushed = [...a.hushed.filter(p => p !== pid), ...on ? [pid] : []].slice(-20); return }
    if (!on) this.sql.exec('DELETE FROM hushed WHERE a = ? AND b = ?', a.uid, uid)
    else if (this.sql.exec('SELECT COUNT(*) AS n FROM hushed WHERE a = ?', a.uid).one().n < 200) this.sql.exec('INSERT OR IGNORE INTO hushed VALUES(?, ?)', a.uid, uid)
  }
  deaf(c, a) { return c.hushed.includes(a.pid) || !!(c.uid && a.uid) && this.sql.exec('SELECT 1 FROM hushed WHERE a = ? AND b = ?', c.uid, a.uid).toArray().length > 0 }

  // ---------------------------------------------------------------- friends: invitations and parties
  /// kind 0: into the room I am in; 1: into my party.
  invite(ws, a, f) {
    const pid = f.u32(), kind = f.u8(), o = this.at(pid), c = o && this.lines.get(o)
    if (!c || pid === a.pid) return this.no(ws, T.INVITE, WHY.AWAY)
    if (c.build !== a.build) return this.no(ws, T.INVITE, WHY.VERSION)
    if (kind === 0 && (!a.room || this.rooms.has(a.room) || a.doing > DO.WATCHING)) return this.no(ws, T.INVITE, WHY.NOT_NOW)
    if (kind === 1 && this.party(a.party).length >= PARTY) return this.no(ws, T.INVITE, WHY.FULL)
    // whoever does not want to hear is not betrayed: the one who asks is told nothing
    if (this.deaf(c, a)) return
    if (c.asked.some(q => q.pid === a.pid && q.kind === kind && Date.now() - q.at < 20e3 / this.pace)) return
    if (kind === 1 && !a.party) { a.party = some(); a.lead = true; this.keep(ws, a); this.gather(a.party) }
    const q = {id:some(), pid:a.pid, kind, room:kind ? 0 : a.room, party:kind ? a.party : 0, at:Date.now()}
    c.asked = [...c.asked.filter(x => x.pid !== a.pid || x.kind !== kind), q].slice(-ASKED)
    this.keep(o, c)
    this.say(o, new Pen(F.ASKED).u32(q.id).u8(kind).u32(a.pid).name(a.name).u32(q.room))
  }
  answer(ws, a, f) {
    const id = f.u32(), how = f.u8(), q = a.asked.find(q => q.id === id)
    a.asked = a.asked.filter(q => q.id !== id)
    if (!q) return how === 1 ? this.no(ws, T.ANSWER, WHY.AWAY) : undefined
    if (how === 2) this.quiet(a, q.pid, true)
    const o = this.at(q.pid), c = o && this.lines.get(o)
    if (c && how !== 2) this.say(o, new Pen(F.ANSWERED).name(a.name).u8(how === 1 ? 1 : 0))
    if (how !== 1) return
    if (!q.kind) return q.room ? this.say(ws, new Pen(F.GO).u32(q.room).u8(1)) : undefined
    const all = this.party(q.party)
    if (!all.length) return this.no(ws, T.ANSWER, WHY.AWAY)
    if (all.length >= PARTY) return this.no(ws, T.ANSWER, WHY.FULL)
    if (a.party === q.party) return
    if (a.look) this.stop(ws, a)
    if (a.party) this.part(ws, a)
    a.party = q.party; a.lead = false
    this.keep(ws, a)
    // a party that already looks goes on looking, now with one more
    const head = all.find(([, c]) => c.lead)
    if (head?.[1].look) { a.look = {...head[1].look}; this.keep(ws, a); this.looks(ws, a) }
    this.gather(a.party)
  }
  /// After the Hall was away: the page says which party it was in.
  rejoin(ws, a, f) { const id = f.u32(), lead = f.u8() === 1, all = this.party(id); if (!id || a.party || all.length >= PARTY || all.some(([, c]) => c.build !== a.build)) return; a.party = id; a.lead = lead && !all.some(([, c]) => c.lead); this.keep(ws, a); this.gather(id) }
  party(id) { return id ? [...this.lines].filter(([, c]) => c.party === id) : [] }
  /// Everyone in a party is told who is in it. One alone is none; and somebody always leads.
  gather(id) {
    const all = this.party(id)
    if (!all.length) return
    if (!all.some(([, c]) => c.lead)) { all[0][1].lead = true; this.keep(...all[0]) }
    const pen = new Pen(F.PARTY).u32(id).u8(all.length)
    for (const [, c] of all) pen.u32(c.pid).name(c.name).u8(c.lead ? 1 : 0).u16(c.rating)
    for (const [ws] of all) this.say(ws, pen)
  }
  leave(ws, a) { if (!a.party) return; if (a.look) this.stop(ws, a); this.part(ws, a); this.say(ws, new Pen(F.PARTY).u32(0).u8(0)) }
  part(ws, a) { const id = a.party; a.party = 0; a.lead = false; if (this.lines.has(ws)) this.keep(ws, a); this.gather(id) }

  // ---------------------------------------------------------------- finding a match
  look(ws, a, f) {
    const land = f.u8()
    if (land > 3) return
    const all = a.party ? this.party(a.party) : [[ws, a]]
    if (a.party && !a.lead) return this.no(ws, T.LOOK, WHY.NOT_NOW)
    if (all.some(([, c]) => c.doing === DO.CHOOSING || c.doing === DO.PLAYING)) return this.no(ws, T.LOOK, WHY.NOT_NOW)
    // a page asks again every ten seconds; `tend` looks at the queue after every message
    if (all.every(([, c]) => c.look?.land === land)) return
    const at = a.look?.at ?? Date.now()
    for (const [o, c] of all) { c.look = {land, at}; this.keep(o, c); this.looks(o, c) }
    this.stirred = true
  }
  /// A party looks and stops together.
  stop(ws, a) { const all = a.party ? this.party(a.party) : [[ws, a]]; for (const [o, c] of all) if (c.look) { c.look = null; this.keep(o, c); this.looks(o, c) } this.stirred = true }
  looks(ws, a, alone = false) { let n = 0; for (const c of this.lines.values()) if (c.look) n++; this.say(ws, new Pen(F.LOOK).u8(a.look ? 1 : 0).u16(n).u8(alone ? 1 : 0).u8(a.look?.land ?? 3).u16(a.look ? (Date.now() - a.look.at) / 1000 * this.pace : 0)) }
  /// Nobody else is here: begin with bots, and whoever comes joins.
  async bots(ws, a) { if (!a.look || a.party && !a.lead) return; const g = this.groups().find(g => g.lines.some(([o]) => o === ws)); if (g) await this.make([g], [0], g.land < 3 ? g.land : some() % 3) }
  /// Everybody who looks, friends as one.
  groups() {
    const all = new Map()
    for (const [ws, a] of this.lines) { if (!a.look || a.dealt) continue
      const id = a.party ? 'p' + a.party : 's' + a.pid + ',' + a.key
      const g = all.get(id) ?? all.set(id, {lines:[], who:[], land:a.look.land, build:a.build, at:a.look.at}).get(id)
      g.lines.push([ws, a]); g.who.push(a.rating) }
    return [...all.values()]
  }
  /// What there is to do now, and when to look again. Called after everything that happens; the alarm calls it when nothing does.
  tend() { this.ctx.waitUntil(this.work().catch(e => console.error('hall', e.message))) }
  async work() {
    const now = Date.now()
    if (this.stirred && now - this.told >= COUNTED / this.pace) { this.told = now; this.stirred = false; const c = this.counts(); for (const [ws, a] of this.lines) if (a.pid) { this.say(ws, c); if (a.look) this.looks(ws, a, now - a.look.at >= ALONE / this.pace && this.groups().length === 1) } }
    if (now - this.swept > 60e3) { this.swept = now
      for (const [ws, a] of [...this.lines]) if (now - this.seen(ws, a) > SILENT) this.gone(ws)
      for (const [code, r] of this.rooms) if (now - r.at > 4 * HOUR) this.shut(code)
      this.sql.exec('DELETE FROM matches WHERE at < ?', now - 7 * DAY) }
    if (!this.dealing) { this.dealing = true; try { await this.pair() } finally { this.dealing = false } }
    // when is there something to do again?
    let next = this.stirred ? this.told + COUNTED / this.pace : Infinity
    for (const g of this.groups()) for (const t of [WAIT, ALONE]) if (g.at + t / this.pace > Date.now()) next = Math.min(next, g.at + t / this.pace)
    // An alarm may ring a moment early, and one that is set for the very millisecond that rings now is never heard of again: always a little later.
    next = Math.max(Math.ceil(next), this.rang + 1, Date.now() + 5)
    if (next < Infinity && (!this.due || next < this.due - 50 || this.due < Date.now() - 1000)) { this.due = next; await this.ctx.storage.setAlarm(next) }
  }
  async alarm() { this.rang = Math.ceil(this.due); this.due = 0; await this.work() }
  async pair() {
    for (let i = 0; i < 50; i++) {
      const now = Date.now()
      // whoever has gone silent would leave an empty seat
      for (const [ws, a] of this.lines) if (a.look && now - this.seen(ws, a) > STILL) this.stop(ws, a)
      const groups = this.groups()
      if (!groups.length) return
      const plan = deal(groups, now, WAIT / this.pace - 20)
      if (plan) { if (!await this.make(plan.take.map(i => groups[i]), plan.side, plan.land)) return; continue }
      // nobody to play with yet: a match that has just begun with bots may have room
      let sent = false
      for (const g of groups) if (groups.filter(o => o.build === g.build).length === 1 && await this.slip(g)) { sent = true; break }
      if (sent) continue
      for (const g of groups) if (groups.length === 1 && now - g.at >= ALONE / this.pace - 20) for (const [ws, a] of g.lines) if (!a.look.told) { a.look.told = 1; this.keep(ws, a); this.looks(ws, a, true) }
      return
    }
  }
  /// Opens a room for these people and sends them there.
  async make(groups, side, land) {
    const seats = Array(10).fill(null), free = [[0, 1, 2, 3, 4], [5, 6, 7, 8, 9]]
    for (const s of free) for (let i = 4; i > 0; i--) { const j = some() % (i + 1); [s[i], s[j]] = [s[j], s[i]] }
    groups.forEach((g, i) => { for (const [ws, a] of g.lines) seats[free[side[i]].pop()] = {ws, a} })
    const all = seats.filter(Boolean), fill = strength(mean(all.map(p => p.a.rating)))
    for (const p of all) p.a.dealt = true
    const people = seats.flatMap((p, seat) => p ? [this.ticket(p.a, seat)] : [])
    let code = 0
    try {
      for (let i = 0; i < 6 && !code; i++) { const c = 1 + some() % CODES; if (await this.env.ROOMS.get(this.env.ROOMS.idFromName(letters(c))).make({code:c, land, fill, people})) code = c }
    } catch (e) { console.error('room', e.message) }
    for (const p of all) delete p.a.dealt
    if (!code) return false
    const now = Date.now(), room = {land, build:all[0].a.build, until:now + (CHOOSE + OPEN) / this.pace, at:now}
    this.rooms.set(code, room)
    this.sql.exec('INSERT OR REPLACE INTO rooms VALUES(?, ?, ?)', code, now, JSON.stringify({land:room.land, build:room.build, until:room.until}))
    this.send(all, code, land, false, seats.map(p => p && this.face(p.a)))
    return true
  }
  ticket(a, seat) { return {seat, key:a.key.split(',').map(Number), name:[...a.name || 'Guest'].map(c => c.codePointAt(0)), named:true, pid:a.uid ? a.pid : 0, face:this.face(a)} }
  face(a) { return {kind:a.uid ? 2 : 1, name:a.name, rating:a.rating} }
  send(all, code, land, running, faces) {
    // whoever pressed cancel in the last moment is not dragged along: the room gives their seat to a bot
    for (const {ws, a} of all) if (this.lines.has(ws) && a.look) {
      a.look = null; a.doing = DO.CHOOSING; a.room = code; a.since = Date.now()
      this.keep(ws, a)
      const pen = new Pen(F.FOUND).u32(code).u8(land).u8(running ? 1 : 0)
      for (const p of faces) if (p) pen.u8(p.kind).name(p.name).u16(p.rating); else pen.u8(0)
      this.say(ws, pen)
    }
    this.stirred = true
  }
  /// Into a match that has just begun, in place of bots.
  async slip(g) {
    const now = Date.now()
    for (const [code, r] of [...this.rooms].sort((x, y) => y[1].at - x[1].at)) {
      if (now > r.until || r.build !== g.build || g.land < 3 && g.land !== r.land) continue
      for (const [, a] of g.lines) a.dealt = true
      let got = null
      try { got = await this.env.ROOMS.get(this.env.ROOMS.idFromName(letters(code))).admit(g.lines.map(([, a]) => this.ticket(a, -1))) } catch (e) { console.error('room', e.message) }
      for (const [, a] of g.lines) delete a.dealt
      if (!got) { if (got === null) this.shut(code); continue }
      this.send(g.lines.map(([ws, a]) => ({ws, a})), code, r.land, got.running, got.faces)
      return true
    }
    return false
  }
  shut(code) { if (this.rooms.delete(code)) this.sql.exec('DELETE FROM rooms WHERE code = ?', code) }

  // ---------------------------------------------------------------- the book
  /// Called by a room when a match is over, or when nobody came back to it. `crew` are the people who played: `{key, pid, seat, came, away, last, gone}` with
  /// ticks, `away` -1 for whoever was there at the end. `winner` is -1 when most did not say the same.
  book(r) {
    this.shut(r.code)
    const secs = Math.round(r.ticks / 30), now = Date.now(), side = c => c.seat < 5 ? 0 : 1
    const tell = (c, how, was = 0, is = 0, rated = 0) => { for (const [ws, a] of this.lines) if (a.key === c.key.join()) this.say(ws, new Pen(F.RATED).u8(how).u16(was).u16(is).u16(rated).u32(r.code)) }
    if (secs < COUNTS) { for (const c of r.crew) tell(c, RATED.SHORT); return 'short' }
    // every match is written down once, however often the room tells of it
    if (!this.sql.exec('INSERT OR IGNORE INTO matches VALUES(?, ?)', r.id, now).rowsWritten) return 'known'
    // whoever went and was not back for the last three minutes, or went for good, has left
    const left = c => c.away >= 0 && (c.gone || r.deserted || r.ticks - c.away > PLAYED_LONG * 30)
    if (r.winner < 0 && !r.deserted) { for (const c of r.crew) tell(c, RATED.QUARREL); return 'quarrel' }
    // one person for each seat: who was there at the end, or else who left it
    const seats = Array(10).fill(null)
    for (const c of r.crew) if (!seats[c.seat] || left(seats[c.seat])) seats[c.seat] = c
    const players = new Map(r.crew.filter(c => c.pid).map(c => [c, this.sql.exec('SELECT * FROM players WHERE pid = ?', c.pid).toArray()[0]]).filter(([, p]) => p))
    const sides = [0, 1].map(s => seats.filter((c, i) => c && (i < 5 ? 0 : 1) === s).map(c => players.get(c)?.rating ?? START))
    const both = sides[0].length > 0 && sides[1].length > 0
    // one account on two seats would play against itself
    const twice = new Set([...players.values()].map(p => p.uid)).size < players.size
    for (const c of r.crew) {
      const p = players.get(c), went = left(c), s = side(c), n = went ? [0, 0, 0] : r.seats[c.seat]
      // an empty match: whoever went last left nobody alone, and nothing is written about them
      if (r.deserted && (!went || c.last)) continue
      if (!p) { tell(c, RATED.GUEST); continue }
      const how = !r.made ? RATED.FRIENDS : !both || twice ? RATED.ONE_SIDE : went ? RATED.LEFT : RATED.YES, rates = how === RATED.YES || how === RATED.LEFT
      const won = !went && r.winner === s, by = rates ? change(sides, s, won ? s : 1 - s, p.rated) : 0
      const is = Math.max(0, Math.min(9999, p.rating + by)), rated = p.rated + (rates ? 1 : 0)
      const book = JSON.parse(p.book), time = Math.max(0, Math.round(((went ? c.away : r.ticks) - c.came) / 30))
      note(book, both ? 'm' : 'b', r.champs[c.seat], won, n, time)
      book.l = [[now, r.champs[c.seat], r.land, secs, (won ? 1 : 0) | (both ? 0 : 2) | (rates ? 4 : 0) | (went ? 8 : 0), is - p.rating, ...n.slice(0, 3)], ...book.l].slice(0, LAST)
      this.sql.exec('UPDATE players SET rating = ?, rated = ?, book = ?, seen = ? WHERE uid = ?', is, rated, JSON.stringify(book), now, p.uid)
      tell(c, how, p.rating, is, rated)
      for (const [ws, a] of this.lines) if (a.uid === p.uid) { a.rating = is; a.rated = rated; this.keep(ws, a); this.say(ws, this.card(a, p)) }
    }
    this.tend()
    return 'written'
  }
  /// Called by a room that closed with nothing to tell.
  over(code) { this.shut(code) }
}
const HEAR = {[T.HELLO]:'greet', [T.GUEST]:'guest', [T.DOING]:'doing', [T.LOOK]:'look', [T.STOP]:'stop', [T.BOTS]:'bots', [T.LIST]:'list', [T.BEST]:'best', [T.ME]:'me', [T.NAME]:'name', [T.STAR]:'star', [T.HUSH]:'hush', [T.INVITE]:'invite', [T.ANSWER]:'answer', [T.PART]:'leave', [T.WATCH]:'watch', [T.ALONE]:'alone', [T.KEEP]:'save', [T.ERASE]:'erase', [T.PARTY]:'rejoin'}
