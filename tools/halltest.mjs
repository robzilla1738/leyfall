// Tries the Hall: accounts, names, who is online, friends, finding a match, results, ratings, and people who mean no good. The Worker runs in
// Cloudflare's own runtime on this computer (tools/dev.mjs), and a stand-in for Clerk signs the tokens (tools/clerkstand.mjs).
//
//   tools/build.sh && tools/live.sh && WRANGLER=path/to/wrangler node tools/halltest.mjs            about four minutes
//   ... node tools/halltest.mjs match friends                                                       only some parts
//
// Time runs thirty times faster than life for the rooms and the Hall, so that four minutes of a match take eight seconds. Those who play here are no
// pages: they speak the messages by hand. Real pages are in tools/halltabs.mjs.
import crypto from 'node:crypto'
import path from 'node:path'
import {clerk} from './clerkstand.mjs'
import {worker} from './dev.mjs'
import {allowed, change, deal, fold, split, tidy} from '../cloud/rules.mjs'
import {place, ring, whose} from '../cloud/token.mjs'

process.chdir(path.join(import.meta.dirname, '..'))
const PACE = 30, only = process.argv.slice(2), wait = ms => new Promise(go => setTimeout(go, ms))
let good = 0, bad = 0
const is = (ok, what, got) => { if (ok) good++; else { bad++; console.error(`  WRONG: ${what}${got === undefined ? '' : '   ' + JSON.stringify(got)}`) } }
const T = {HELLO:64, GUEST:65, DOING:66, LOOK:67, STOP:68, BOTS:69, LIST:70, BEST:71, ME:72, NAME:73, STAR:74, HUSH:75, INVITE:76, ANSWER:77, PART:78, WATCH:79, ALONE:80, KEEP:81, ERASE:82, PARTY:83}
const F = {HALL:96, COUNT:97, NO:98, LIST:99, BEST:100, ME:101, LOOK:102, FOUND:103, PARTY:104, ASKED:105, RATED:106, KEPT:107, GO:108, ERASED:109, ANSWERED:110}
const u32 = v => [v & 255, v >>> 8 & 255, v >>> 16 & 255, v >>> 24], u16 = v => [v & 255, v >> 8]
const num = v => { const b = []; while (v > 127) { b.push(v % 128 | 128); v = Math.floor(v / 128) } return [...b, v] }
const name = t => [t.length, ...[...t].flatMap(c => num(c.codePointAt(0)))]
function read(b) {
  let at = 1
  const f = {u8:() => b[at++], u16:() => f.u8() | f.u8() << 8, u32:() => (f.u16() | f.u16() << 16) >>> 0, num:() => { let v = 0, i = 0, x; do { x = f.u8(); v += (x & 127) * 128 ** i++ } while (x > 127); return v }, name:() => String.fromCodePoint(...Array.from({length:f.u8()}, f.num)), many:(n, one) => Array.from({length:n}, one)}
  const sum = () => ({n:f.num(), won:f.num(), kills:f.num(), falls:f.num(), helps:f.num(), secs:f.num()})
  switch (b[0]) {
    case F.HALL: return {signed:f.u8(), pid:f.u32(), name:f.name(), rating:f.u16(), rated:f.u16(), bits:f.u8()}
    case F.COUNT: return {online:f.u16(), looking:f.u16()}
    case F.NO: return {what:f.u8(), why:f.u8()}
    case F.LIST: return {total:f.u16(), from:f.u16(), rows:f.many(f.u8(), () => ({pid:f.u32(), bits:f.u8(), name:f.name(), rating:f.u16(), doing:f.u8(), minutes:f.u16()}))}
    case F.BEST: return {place:f.u16(), rows:f.many(f.u8(), () => ({pid:f.u32(), name:f.name(), rating:f.u16(), n:f.u16(), won:f.u16()}))}
    case F.ME: { const r = {days:f.u16()}; for (const how of ['people', 'bots']) r[how] = {...sum(), best:{champ:f.u8(), kills:f.num(), falls:f.num(), helps:f.num()}, champs:f.many(f.u8(), () => ({champ:f.u8(), ...sum()}))}
      r.last = f.many(f.u8(), () => ({ago:f.num(), champ:f.u8(), land:f.u8(), secs:f.u16(), bits:f.u8(), by:f.u16() - 1000, kills:f.num(), falls:f.num(), helps:f.num()})); return r }
    case F.LOOK: return {on:f.u8(), looking:f.u16(), alone:f.u8(), land:f.u8(), waited:f.u16()}
    case F.FOUND: return {code:f.u32(), land:f.u8(), running:f.u8(), seats:f.many(10, () => { const kind = f.u8(); return kind ? {kind, name:f.name(), rating:f.u16()} : null })}
    case F.PARTY: return {id:f.u32(), all:f.many(f.u8(), () => ({pid:f.u32(), name:f.name(), lead:f.u8(), rating:f.u16()}))}
    case F.ASKED: return {id:f.u32(), kind:f.u8(), pid:f.u32(), name:f.name(), code:f.u32()}
    case F.RATED: return {how:f.u8(), was:f.u16(), is:f.u16(), rated:f.u16(), code:f.u32()}
    case F.KEPT: return {key:f.u8(), stamp:f.u32(), words:f.many(f.u8(), f.u32)}
    case F.GO: return {code:f.u32(), why:f.u8()}
    case F.ANSWERED: return {name:f.name(), yes:f.u8()}
    default: return {}
  }
}
const SIGNS = 'BCDFGHJKLMNPQRSTVWXZ', letters = code => { let v = code - 1, t = ''; for (let i = 0; i < 5; i++) { t = SIGNS[v % 20] + t; v = Math.floor(v / 20) } return t }

let c, w
const open = new Set()
/// Somebody with the game open: a line to the Hall, and maybe one to a room.
class Person {
  constructor(who = '', build = 7) { this.who = who; this.build = build; this.from = `10.${[...crypto.randomBytes(3)].join('.')}`; this.key = [...crypto.getRandomValues(new Uint32Array(2))]; this.heard = []; this.waits = []; this.room = null }
  token(more = {}) { return c.token({sub:'user_' + this.who, azp:w.url, ...more}) }
  async come({token = this.who ? this.token() : '', origin = w.url, quiet = false} = {}) {
    this.ws = new WebSocket(w.url.replace('http', 'ws') + '/hall', {headers:{origin, 'cf-connecting-ip':this.from}})
    this.ws.binaryType = 'arraybuffer'; open.add(this.ws)
    this.closed = new Promise(go => { this.ws.onclose = e => go(e.code) })
    this.ws.onmessage = e => { if (typeof e.data === 'string') return; const b = new Uint8Array(e.data), m = {msg:b[0], ...read(b)}; this.heard.push(m); for (const x of [...this.waits]) if (x.fits(m)) { this.waits.splice(this.waits.indexOf(x), 1); x.go(m) } }
    await new Promise((go, no) => { this.ws.onopen = go; this.ws.onerror = () => no(Error('refused')) })
    if (quiet) return this
    this.hello(token)
    this.hall = await this.next(F.HALL)
    return this
  }
  hello(token) { this.say(T.HELLO, 1, ...u32(this.build), ...u32(this.key[0]), ...u32(this.key[1]), ...new TextEncoder().encode(token)) }
  say(...b) { this.ws.send(new Uint8Array(b)) }
  /// The next message of a kind that is still to come; null when none comes.
  next(kind, fits = () => true, ms = 4000) { return new Promise(go => { const x = {fits:m => m.msg === kind && fits(m), go}; this.waits.push(x); setTimeout(() => { const i = this.waits.indexOf(x); if (i >= 0) { this.waits.splice(i, 1); go(null) } }, ms) }) }
  async ask(kind, answer, ...b) { const n = this.next(answer); this.say(kind, ...b); return n }
  last(kind) { return this.heard.filter(m => m.msg === kind).at(-1) }
  async list() { return this.ask(T.LIST, F.LIST, 0, 0) }
  async me() { return this.ask(T.ME, F.ME) }
  /// Goes into the room and follows the match as a page would, without playing it.
  async enter(code, token = '') {
    const r = this.room = {ws:new WebSocket(w.url.replace('http', 'ws') + '/ws?room=' + letters(code), {headers:{'cf-connecting-ip':this.from}}), seen:null, tick:0, off:0, live:true}
    r.ws.binaryType = 'arraybuffer'; open.add(r.ws)
    r.ws.onclose = () => { r.live = false }
    await new Promise((go, no) => { r.ws.onopen = go; r.ws.onerror = () => no(Error('no room')) })
    let told = null
    const ack = () => { if (r.ws.readyState === 1) r.ws.send(new Uint8Array([12, ...u32(r.tick), ...u32(r.off)])) }
    r.ws.onmessage = e => { const b = new Uint8Array(e.data), v = new DataView(e.data)
      if (b[0] === 5) r.refused = b[1]
      if (b[0] === 1) { r.seen = lobby(b); if (r.seen.phase === 1 && told !== r.seen.match) { told = r.seen.match; r.tick = r.off = 0; r.ws.send(new Uint8Array([13, ...u32(told), ...u32(0), ...u32(0)])) } }
      if (b[0] === 2) { r.tick = v.getUint32(1, true) + v.getUint16(9, true); r.off = v.getUint32(5, true) + b.length - 11; ack() } }
    const m = [2, 0]
    r.ws.send(new Uint8Array([1, 2, ...u32(this.build), ...u32(this.key[0]), ...u32(this.key[1]), ...u32(0), ...u32(0), ...u32(code), ...new TextEncoder().encode(token)]))
    for (let i = 0; i < 100 && !r.seen && !r.refused; i++) await wait(20)
    r.beat = setInterval(() => { if (r.ws.readyState === 1) r.ws.send(new Uint8Array([16, 0, 0, ...u32(1)])) }, 1000)
    return r
  }
  ready() { this.room.ws.send(new Uint8Array([6, 1])) }
  leave() { this.room.ws.send(new Uint8Array([10])) }
  /// Tells how the match ended.
  over(winner, kills = 3) {
    const seats = Array.from({length:10}, (_, i) => [kills + i, 2, 5, 12, 9000, 30000].flatMap(num))
    this.room.ws.send(new Uint8Array([19, winner + 1, ...seats.flat()])); this.room.ws.send(new Uint8Array([14, winner]))
  }
  drop() { clearInterval(this.room?.beat); this.room?.ws.close() }
  close() { this.drop(); this.ws.close() }
}
function lobby(b) {
  const v = new DataView(b.buffer), l = {code:v.getUint32(1, true), phase:b[5], me:b[6], host:b[7] - 1, made:b[8] >= 8, land:b[9] & 15, played:b[9] >> 4, count:v.getUint16(10, true), winner:b[12] - 1, match:v.getUint32(13, true), chairs:[], members:[]}
  let at = 21
  for (let i = 0; i < 10; i++, at += 5) l.chairs.push({champ:b[at] % 32, owner:b[at + 2] - 1, wish:b[at + 3] - 1, bot:b[at + 4] >> 3 & 7, held:b[at + 4] >= 128})
  for (let i = 0; i < 16; i++) { const here = b[at++]; if (!here) { l.members.push(null); continue } const seat = b[at++] - 1; at += 2; let n = b[at++], t = ''; while (n--) { let c = 0, k = 0, x; do { x = b[at++]; c += (x & 127) * 128 ** k++ } while (x > 127); t += String.fromCodePoint(c) } l.members.push({here, seat, name:t}) }
  return {...l, seat:l.members[l.me].seat}
}
const until = async (fits, ms = 6000) => { for (let i = 0; i < ms / 20; i++) { if (fits()) return true; await wait(20) } return false }
const people = (...who) => Promise.all(who.map(n => new Person(n).come()))
/// These people look for a match and all go into the room they are given.
async function together(all, land = 3) {
  const found = Promise.all(all.map(p => p.next(F.FOUND)))
  for (const p of all) p.say(T.LOOK, land)
  const f = await found
  if (f.some(m => !m)) return null
  await Promise.all(all.map((p, i) => p.enter(f[i].code)))
  return f
}
async function play(all, winner, secs, kills = 3) {
  for (const p of all) p.ready()
  is(await until(() => all.every(p => p.room.seen.phase === 1)), 'the match begins')
  await until(() => all[0].room.tick >= secs * 30, secs * 1000 / PACE + 4000)
  const told = Promise.all(all.map(p => p.next(F.RATED, () => true, 9000)))
  for (const p of all) p.over(typeof winner === 'function' ? winner(p) : winner, typeof kills === 'function' ? kills(p) : kills)
  return told
}

const parts = {
  async rules() {
    // names
    is(tidy('  Wren \u2003 of\u00a0dawn ') === 'Wren of dawn' && tidy('a') === null && tidy('Seventeen letters') === null && tidy('Bird\u202eevil') === null && tidy('..') === null && tidy('Éowyn') === 'Éowyn', 'names are tidied')
    is(fold('W R e n') === fold('wren') && fold('Wrеn') === fold('Wren') && fold('Ｗren') === fold('Wren') && fold('Wrén') === fold('wren') && fold('Wren') !== fold('Rowan'), 'names that look alike are the same')
    is(!allowed('Admin') && !allowed('L e y f a l l') && !allowed('Sy5tem') && !allowed('Wayfarer 1234') && allowed('Wren') && allowed('Dusk Rider') && allowed('Grapes'), 'some names are not for having')
    // ratings
    is(change([[1000], [1000]], 0, 0, 0) === 16 && change([[1000], [1000]], 1, 0, 0) === -16 && change([[1000], [1000]], 0, 0, 20) === 10, 'even sides: sixteen up or down, ten later on')
    const a = change([[1400], [1000]], 0, 0, 30), b = change([[1400], [1000]], 1, 1, 30)
    is(a > 0 && a < b && a + change([[1400], [1000]], 1, 0, 30) === 0, 'whoever is stronger wins less, and nothing comes from nowhere', [a, b])
    is(change([[1000, 1000, 1000, 1000, 1000], [1000]], 0, 0, 0) === 16, 'bots count as the average')
    // dealing
    const g = (at, ...who) => ({who, land:3, build:1, at})
    is(deal([g(0, 1000)], 1e6) === null && deal([g(0, 1000), g(100, 1000)], 19000) === null, 'nobody is dealt in too soon')
    is(deal([g(0, 1000), g(100, 1000)], 20000).side.join() === '0,1', 'two after twenty seconds')
    is(deal(Array.from({length:10}, (_, i) => g(i, 900 + i * 20)), 20)?.take.length === 10, 'ten at once')
    is(deal([{...g(0, 1000), build:2}, g(0, 1000)], 1e6) === null, 'different versions never meet')
    const lands = deal([{...g(0, 1000), land:1}, {...g(1, 1000), land:2}, g(2, 1000)], 30000)
    is(lands.land === 1 && lands.take.join() === '0,2', 'nobody is sent to a land they did not want', lands)
    is(deal([{...g(0, 1000), land:1}, {...g(1, 1000), land:2}], 1e6) === null, 'two wishes that do not fit')
    const p = deal([g(0, 1200, 1200, 1200), g(1, 1000), g(2, 1000), g(3, 1000), g(4, 1500)], 30000)
    is(p && p.take.length === 5 && p.side.filter((s, i) => p.take[i] !== 0 && s === p.side[p.take.indexOf(0)]).length <= 1, 'friends stay together', p)
    is(split([[1, 1, 1], [1, 1, 1], [1, 1, 1]]) === null && split([[1, 1, 1, 1, 1], [1, 1, 1, 1, 1]]).join() === '0,1', 'five to a side at most')
    for (let i = 0; i < 300; i++) { const some = Array.from({length:2 + Math.floor(Math.random() * 14)}, (_, k) => ({...g(k, ...Array.from({length:1 + Math.floor(Math.random() ** 3 * 5)}, () => 600 + Math.random() * 900)), land:Math.floor(Math.random() * 4)})), d = deal(some, 1e5); if (!d) continue
      const n = [0, 0]; d.take.forEach((t, k) => { n[d.side[k]] += some[t].who.length }); if (!(n[0] >= 1 && n[1] >= 1 && n[0] <= 5 && n[1] <= 5 && new Set(d.take).size === d.take.length && d.take.every(t => some[t].land === 3 || some[t].land === d.land))) { is(false, 'any crowd is dealt well', d); break } }
    // places
    is(place('pk_test_' + btoa('evil.example$')).issuer === 'https://evil.example' && place('pk_test_' + btoa('localhost.evil.example$')).issuer.startsWith('https:') && place('pk_test_' + btoa('10.0.0.1:80$')) === null && place('pk_test_' + btoa('a.b/c$')) === null && place('sk_test_abcdefgh') === null && place('') === null, 'plain http is for this computer alone')
  },

  async tokens() {
    const issuer = c.issuer, origin = 'http://page', shelf = [], key = ring(issuer, {load:() => shelf, save:() => {}})
    const who = (more, o = {}) => whose(typeof more === 'string' ? more : c.token({sub:'user_1', azp:origin, ...more}), {issuer, origin, key, ...o})
    is(await who({}) === 'user_1', 'a good token')
    is(await who({now:Date.now() / 1000 - 63}) === 'user_1' && await who({now:Date.now() / 1000 - 70}) === null, 'a few seconds of grace, and no more')
    is(await who({now:Date.now() / 1000 + 60}) === null, 'a token from the future')
    is(await who({iss:'https://other.clerk.accounts.dev'}) === null, 'another issuer')
    is(await who({azp:'https://evil.example'}) === null && await who({azp:undefined}) === null, 'another page')
    is(await who({more:{sts:'pending'}}) === null && await who({sub:'a b'}) === null, 'a session that is not finished')
    const pem = c.publicPem()
    is(await who({head:{alg:'none'}, sign:() => ''}) === null && await who({head:{alg:'none'}}) === null, 'no signature')
    is(await who({head:{alg:'HS256'}, sign:s => crypto.createHmac('sha256', pem).update(s).digest('base64url')}) === null, 'signed with the public key as a password')
    is(await who({head:{alg:'RS512'}}) === null, 'another way of signing')
    is(await who({head:{kid:''}}) === null && await who({head:{kid:undefined}}) === null, 'no key named')
    const t = c.token({sub:'user_1', azp:origin}).split('.'), other = JSON.parse(Buffer.from(t[1], 'base64url'))
    is(await who([t[0], Buffer.from(JSON.stringify({...other, sub:'user_2'})).toString('base64url'), t[2]].join('.')) === null, 'somebody else\'s name in a good token')
    is(await who('') === null && await who('a.b') === null && await who('....') === null && await who('x'.repeat(9000)) === null && await who(t.slice(0, 2).join('.') + '.') === null, 'nonsense')
    const before = c.asked()
    for (let i = 0; i < 20; i++) await who({kid:'made_up_' + i})
    is(c.asked() - before <= 1, 'made-up keys do not make us ask again and again', c.asked() - before)
    // over the wire
    const p = await new Person('tok').come()
    is(p.hall.signed === 1 && p.hall.rating === 1000 && p.hall.bits === 3 && /^Wayfarer \d{4}$/.test(p.hall.name), 'a first sign-in makes an account', p.hall)
    for (const [what, token] of Object.entries({expired:p.token({now:Date.now() / 1000 - 100}), issuer:p.token({iss:'https://x.y'}), page:p.token({azp:'https://evil.example'}), none:p.token({head:{alg:'none'}, sign:() => ''}), key:p.token({kid:'unknown'})})) {
      const q = new Person('tok'); await q.come({token}); is(q.hall.signed === 0 && q.last(F.NO)?.why === 9, 'over the wire: ' + what, q.hall); q.close() }
    let refused = false; try { await new Person('tok').come({origin:'https://evil.example'}) } catch { refused = true }
    is(refused, 'a page from elsewhere cannot call')
    const again = await new Person('tok').come()
    is(again.hall.pid === p.hall.pid && again.hall.name === p.hall.name && !(again.hall.bits & 1), 'the same account on another device')
    p.close(); again.close()
  },

  async names() {
    const [a, b] = await people('ann', 'bob'), g = await new Person().come()
    g.say(T.GUEST, ...name('Misty'))
    is((await g.ask(T.NAME, F.NO, ...name('Misty'))).why === 6, 'a guest has no name to keep')
    let m = await a.ask(T.NAME, F.HALL, ...name('Willow'))
    is(m?.name === 'Willow' && !(m.bits & 2), 'a name of one\'s own', m)
    is((await a.ask(T.NAME, F.NO, ...name('Rowan')))?.why === 5, 'once an hour')
    for (const [n, why] of [['willow', 2], ['W i l l o w', 2], ['Wіllow', 2], ['WILLOW', 2], ['x', 4], ['Admin', 3], ['Slimefall', 3], ['Leyfall', 3], ['   ', 4]]) { await wait(400); is((await b.ask(T.NAME, F.NO, ...name(n)))?.why === why, 'refused: ' + n) }
    await wait(1000)
    is((await b.ask(T.NAME, F.HALL, ...name('Rob\'); DROP')))?.name === 'Rob\'); DROP', 'a name is only a name')
    is((await b.list())?.rows.some(r => r.name === 'Willow'), 'the tables still stand')
    // a guest who signs in keeps the name they had, when it is free
    const h = await new Person().come(); h.say(T.GUEST, ...name('Hazel')); h.who = 'haz'; const n = h.next(F.HALL); h.hello(h.token()); m = await n
    is(m.signed === 1 && m.name === 'Hazel' && m.bits === 3, 'a first sign-in takes over the name of the browser', m)
    for (const p of [a, b, g, h]) p.close()
  },

  async online() {
    const [a, b] = await people('ida', 'jon'), g = await new Person().come()
    g.say(T.GUEST, ...name('Fern'))
    is(await until(() => a.last(F.COUNT)?.online === 3), 'the number of people here', a.last(F.COUNT))
    const beat = new Promise(go => { a.ws.addEventListener('message', e => { if (e.data === '!') go(true) }) }); a.ws.send('?')
    is(await Promise.race([beat, wait(1000)]), 'a heartbeat is answered without waking the Hall')
    b.say(T.DOING, 5, ...u32(0))
    let l = await a.list()
    is(l.total === 2 && l.rows[0].pid === b.hall.pid && l.rows[0].doing === 5 && l.rows[1].bits === 4 && l.rows[1].name === 'Fern', 'who they are and what they do', l)
    // stars
    a.say(T.STAR, ...u32(b.hall.pid), 1); await wait(50)
    is((await a.list()).rows[0].bits === 1 && (await b.list()).rows.find(r => r.pid === a.hall.pid).bits === 2, 'a star')
    b.say(T.STAR, ...u32(a.hall.pid), 1); await wait(50)
    is((await a.list()).rows[0].bits === 3, 'both')
    is((await g.ask(T.STAR, F.NO, ...u32(a.hall.pid), 1))?.why === 6, 'a guest keeps no friends')
    b.close(); await wait(100)
    l = await a.list()
    is(l.rows.at(-1).pid === b.hall.pid && l.rows.at(-1).bits === (1 | 2 | 16), 'a friend who is not here', l)
    is(await until(() => a.last(F.COUNT)?.online === 2), 'the number goes down again')
    for (const p of [a, g]) p.close()
  },

  async lists() {
    const all = []
    for (let i = 0; i < 28; i++) all.push(await new Person().come())
    const l = await all[0].list()
    is(l.total === 27 && l.rows.length === 27, 'many guests', l.total)
    for (let i = 28; i < 56; i++) all.push(await new Person().come())
    const m = await all[1].list(), r = await all[1].ask(T.LIST, F.LIST, 50, 0)
    is(m.total === 55 && m.rows.length === 50 && r.rows.length === 5 && !r.rows.some(x => m.rows.some(y => y.pid === x.pid)), 'fifty names at a time', [m.rows.length, r.rows.length])
    let full = 0; for (let i = 0; i < 46; i++) { const p = new Person(); p.from = '10.9.9.9'; await p.come().then(() => all.push(p), () => full++) }
    is(full >= 4 && full < 12, 'an address may call only so often', full)
    for (const p of all) p.close()
  },

  async friends() {
    const [a, b, d] = await people('kim', 'lee', 'max'), g = await new Person().come()
    // into a party
    let q = b.next(F.ASKED); a.say(T.INVITE, ...u32(b.hall.pid), 1); q = await q
    is(q?.kind === 1 && q.pid === a.hall.pid && q.name === a.hall.name, 'an invitation', q)
    let pa = a.next(F.PARTY, m => m.all.length === 2), an = a.next(F.ANSWERED); b.say(T.ANSWER, ...u32(q.id), 1)
    is((await an)?.yes === 1 && (await pa)?.all.find(m => m.pid === a.hall.pid).lead === 1, 'a party of two')
    q = g.next(F.ASKED); b.say(T.INVITE, ...u32(g.hall.pid), 1); q = await q; g.say(T.ANSWER, ...u32(q.id), 1)
    is(await until(() => a.last(F.PARTY)?.all.length === 3), 'and a guest')
    // no
    q = d.next(F.ASKED); a.say(T.INVITE, ...u32(d.hall.pid), 1); q = await q; an = a.next(F.ANSWERED); d.say(T.ANSWER, ...u32(q.id), 0)
    is((await an)?.yes === 0 && a.last(F.PARTY).all.length === 3, 'not now')
    // never again
    await wait(700)
    q = d.next(F.ASKED); a.say(T.INVITE, ...u32(d.hall.pid), 1); q = await q; d.say(T.ANSWER, ...u32(q.id), 2); await wait(700)
    q = d.next(F.ASKED, () => true, 600); a.say(T.INVITE, ...u32(d.hall.pid), 1)
    is(await q === null, 'no more from them')
    is((await d.list()).rows.find(r => r.pid === a.hall.pid).bits & 8, 'and the list says so')
    d.say(T.HUSH, ...u32(a.hall.pid), 0); q = d.next(F.ASKED); a.say(T.INVITE, ...u32(d.hall.pid), 1); is(await q, 'until one wants to hear again')
    // the party looks as one, and stays together
    const e = await new Person('ned').come(), found = Promise.all([a, b, g, e].map(p => p.next(F.FOUND)))
    is((await b.ask(T.LOOK, F.NO, 3))?.why === 8, 'one of them leads')
    a.say(T.LOOK, 1); e.say(T.LOOK, 3)
    is(await until(() => g.last(F.LOOK)?.on === 1), 'all of them look')
    const f = await found, seat = n => f[0]?.seats.findIndex(s => s?.name === n)
    is(f.every(Boolean) && f[0].land === 1 && new Set([a, b].map(p => seat(p.hall.name) < 5)).size === 1 && (seat(e.hall.name) < 5) !== (seat(a.hall.name) < 5), 'friends on one side, the other one across', f[0])
    // who closes the page is out
    b.close(); is(await until(() => a.last(F.PARTY)?.all.length === 2), 'whoever closes the page is out of the party')
    a.close(); is(await until(() => g.last(F.PARTY)?.all.length === 1 && g.last(F.PARTY).all[0].lead === 1), 'somebody always leads')
    for (const p of [d, g, e]) p.close()
  },

  async rooms() {
    // a room of friends, with one signed in
    const [a, b] = await people('ola', 'pia')
    const ws = new WebSocket(w.url.replace('http', 'ws') + '/ws?room=new'); ws.binaryType = 'arraybuffer'
    const code = await new Promise(go => { ws.onopen = () => ws.send(new Uint8Array([1, 2, ...u32(7), ...u32(1), ...u32(2), ...u32(0), ...u32(0), ...u32(0)])); ws.onmessage = e => { const x = new Uint8Array(e.data); if (x[0] === 1) go(new DataView(e.data).getUint32(1, true)) } })
    await a.enter(code, a.token())
    is(await until(() => a.room.seen.members[1]?.name === a.hall.name), 'whoever is signed in has their own name in a room', a.room.seen.members[1])
    a.room.ws.send(new Uint8Array([2, ...name('Liar')])); await wait(200)
    is(a.room.seen.members[1]?.name === a.hall.name, 'and no other')
    is(!a.room.seen.made && a.room.seen.host === 0, 'a room of friends has a host')
    a.say(T.DOING, 2, ...u32(code)); b.say(T.STAR, ...u32(a.hall.pid), 1); await wait(50)
    is((await b.ask(T.WATCH, F.NO, ...u32(a.hall.pid)))?.why === 8, 'a room of friends is not for everybody')
    a.say(T.STAR, ...u32(b.hall.pid), 1); await wait(50)
    is((await b.list()).rows[0].bits & 64 && (await b.ask(T.WATCH, F.GO, ...u32(a.hall.pid)))?.code === code, 'friends find each other')
    let q = b.next(F.ASKED); a.say(T.INVITE, ...u32(b.hall.pid), 0); q = await q
    is(q?.kind === 0 && q.code === code && (await b.ask(T.ANSWER, F.GO, ...u32(q.id), 1))?.code === code, 'an invitation into a room')
    ws.close(); a.close(); b.close()
  },

  async match() {
    const [a, b] = await people('quin', 'ravi')
    const from = Date.now(), f = await together([a, b], 2)
    is(f && f[0].code === f[1].code && f[0].land === 2 && !f[0].running, 'two find each other', f)
    is(await until(() => a.room.seen?.land === 2), 'and the room is in the land that was found', a.room.seen?.land)
    is(Date.now() - from > 20000 / PACE - 100 && Date.now() - from < 20000 / PACE + 1500, 'after twenty seconds', Date.now() - from)
    is(a.room.seen.made && a.room.seen.host === -1 && (a.room.seen.seat < 5) !== (b.room.seen.seat < 5) && a.room.seen.count > 0, 'one on each side, and nobody hosts')
    is(a.room.seen.members[b.room.seen.me].name === b.hall.name, 'both see who the other is')
    is((await a.list()).rows[0].doing === 2, 'the list knows')
    const o = await new Person().come()
    is((await o.list()).rows.every(r => r.bits & 32) && (await o.ask(T.WATCH, F.GO, ...u32(a.hall.pid)))?.code === f[0].code, 'anybody may watch')
    await o.enter(f[0].code); is(o.room.seen.seat === -1, 'and only watch'); o.close()
    const side = a.room.seen.seat < 5 ? 0 : 1, told = await play([a, b], side, 250)
    is(told[0]?.how === 0 && told[0].was === 1000 && told[0].is === 1016 && told[0].rated === 1 && told[1]?.is === 984, 'the winner goes up, the other down', told)
    const me = await a.me(), other = await b.me()
    is(me.people.n === 1 && me.people.won === 1 && me.people.kills === 3 + a.room.seen.seat && me.people.helps === 5 && me.people.secs >= 250 && me.bots.n === 0, 'the book of the winner', me.people)
    is(me.people.champs.length === 1 && me.people.champs[0].n === 1 && me.last[0].by === 16 && me.last[0].bits === 5 && me.last[0].land === 2 && other.last[0].by === -16 && other.last[0].bits === 4 && other.people.won === 0, 'champions and the last matches', me.last)
    // too short
    a.drop(); b.drop(); for (const p of [a, b]) p.say(T.DOING, 0, ...u32(0))
    await together([a, b]); const short = await play([a, b], 0, 20)
    is(short.every(t => t?.how === 1) && (await a.me()).people.n === 1, 'a match of less than four minutes does not count', short)
    a.close(); b.close()
  },

  async quarrel() {
    const [a, b] = await people('sue', 'tom')
    await together([a, b]); const told = await play([a, b], p => p === a ? 0 : 1, 245)
    is(told.every(t => t?.how === 3) && (await a.me()).people.n === 0 && (await b.me()).people.n === 0, 'two who do not agree: nothing is written', told)
    a.drop(); b.drop(); for (const p of [a, b]) p.say(T.DOING, 0, ...u32(0))
    await together([a, b]); const kills = await play([a, b], 0, 245, p => p === a ? 3 : 90)
    is(kills.every(t => t?.how === 3), 'nor when only a number is different', kills)
    // three against one are believed
    const [x, y] = await people('uma', 'vic')
    a.drop(); b.drop(); for (const p of [a, b]) p.say(T.DOING, 0, ...u32(0))
    await together([a, b, x, y]); const most = await play([a, b, x, y], 0, 245, p => p === y ? 200 : 3)
    is(most.every(t => t?.how === 0) && most.filter(t => t.is > t.was).length === 2, 'three against one are believed', most)
    for (const p of [a, b, x, y]) p.close()
  },

  async ten() {
    const all = await people(...Array.from({length:7}, (_, i) => 'ten' + i)), guests = await Promise.all([1, 2, 3].map(() => new Person().come())), from = Date.now()
    const f = await together([...all, ...guests], 0)
    is(f && Date.now() - from < 600 && new Set(f.map(m => m.code)).size === 1 && f[0].seats.every(Boolean), 'ten begin at once', Date.now() - from)
    const seats = [...all, ...guests].map(p => p.room.seen.seat)
    is(new Set(seats).size === 10 && !seats.includes(-1), 'everyone has a seat of their own', seats)
    const told = await play([...all, ...guests], 1, 250)
    is(told.slice(0, 7).every(t => t?.how === 0) && told.slice(7).every(t => t?.how === 5), 'ratings for accounts alone', told)
    is(told.slice(0, 7).every((t, i) => t.is - t.was === (seats[i] >= 5 ? 16 : -16)), 'half up, half down')
    for (const p of [...all, ...guests]) p.close()
  },

  async alone() {
    const [a, b] = await people('wes', 'xia')
    a.say(T.LOOK, 3)
    const offer = await a.next(F.LOOK, m => m.alone === 1, 3000)
    is(offer?.looking === 1 && offer.waited >= 29 && offer.waited < 40, 'alone after thirty seconds', offer)
    a.say(T.LOOK, 3); const again = await a.next(F.LOOK, () => true, 400)
    is(!again || again.on === 1 && again.waited >= 29, 'asking again does not begin anew', again)
    const f = await a.ask(T.BOTS, F.FOUND)
    is(f && f.seats.filter(Boolean).length === 1, 'one with nine bots', f)
    await a.enter(f.code); a.ready()
    is(await until(() => a.room.seen.phase === 1), 'it begins at once when one is ready')
    await until(() => a.room.tick > 600)
    const late = await b.ask(T.LOOK, F.FOUND, 3)
    is(late?.code === f.code && late.running === 1 && late.seats.filter(Boolean).length === 2, 'whoever comes joins', late)
    await b.enter(late.code)
    is(await until(() => b.room.seen.seat >= 0 && !b.room.seen.chairs[b.room.seen.seat].held) && (b.room.seen.seat < 5) !== (a.room.seen.seat < 5), 'on the other side, in place of a bot', b.room.seen.seat)
    await until(() => a.room.tick > 250 * 30, 12000)
    const told = Promise.all([a, b].map(p => p.next(F.RATED, () => true, 9000))); a.over(a.room.seen.seat < 5 ? 0 : 1); b.over(a.room.seen.seat < 5 ? 0 : 1)
    const r = await told
    is(r[0]?.how === 0 && r[0].is === 1016 && r[1]?.is === 984, 'and it is a match like any other', r)
    // after five minutes nobody is sent there
    for (const p of [a, b]) { p.drop(); p.say(T.DOING, 0, ...u32(0)) }
    a.say(T.LOOK, 0); await wait(100); const g = await a.ask(T.BOTS, F.FOUND); await a.enter(g.code); a.ready(); await until(() => a.room.seen.phase === 1)
    await wait((348 + 10) * 1000 / PACE); const none = b.next(F.FOUND, () => true, 900); b.say(T.LOOK, 0)
    is(await none === null, 'not after the first minutes'); b.say(T.STOP)
    // alone to the end: kept apart
    const told2 = a.next(F.RATED, () => true, 9000); a.over(a.room.seen.seat < 5 ? 0 : 1)
    is((await told2)?.how === 2, 'nobody on the other side: no rating')
    const me = await a.me(); is(me.people.n === 1 && me.bots.n === 1 && me.bots.won === 1, 'bots stand apart', [me.people, me.bots])
    a.close(); b.close()
  },

  async leaving() {
    const [a, b, d, e] = await people('yan', 'zoe', 'abe', 'bea')
    // cancel, and closing the page
    a.say(T.LOOK, 3); await a.next(F.LOOK); a.say(T.STOP); is((await a.next(F.LOOK))?.on === 0, 'cancel')
    d.say(T.LOOK, 3); await d.next(F.LOOK); const n = b.next(F.FOUND, () => true, 1100); b.say(T.LOOK, 3); await wait(50); d.close()
    is(await n === null, 'nobody is matched with a page that is closed'); b.say(T.STOP)
    // nobody holds it up: only one is ready, and it begins
    await together([a, b]); a.ready()
    is(await until(() => a.room.seen.phase === 1, 47000 / PACE + 1500), 'it begins after 45 seconds whatever the other does')
    is(a.room.seen.chairs.every(x => x.wish >= 0), 'whoever did not choose gets a champion')
    // one leaves for good, the other plays on and tells how it ended
    await until(() => a.room.tick > 1500); b.leave(); b.say(T.DOING, 0, ...u32(0)); await until(() => a.room.tick > 245 * 30, 12000)
    const t = Promise.all([a, b].map(p => p.next(F.RATED, () => true, 9000))); a.over(a.room.seen.seat < 5 ? 0 : 1); const r = await t
    is(r[0]?.how === 0 && r[0].is > 1000 && r[1]?.how === 6 && r[1].is < 1000, 'leaving a match is losing it', r)
    const me = await b.me(); is(me.last[0].bits === (4 | 8) && me.people.won === 0 && me.people.n === 1, 'and the book says so', me.last)
    // even when one's side wins without them
    a.drop(); a.say(T.DOING, 0, ...u32(0)); const f = await together([a, b, e]); const sideOf = p => p.room.seen.seat < 5 ? 0 : 1, pal = [a, b, e].find(p => [a, b, e].some(q => q !== p && sideOf(q) === sideOf(p))), rest = [a, b, e].filter(p => p !== pal)
    for (const p of [a, b, e]) p.ready(); await until(() => a.room.seen.phase === 1); await until(() => a.room.tick > 900); const side = sideOf(pal); pal.leave(); await until(() => rest[0].room.tick > 245 * 30, 12000)
    const t2 = pal.next(F.RATED, () => true, 9000); for (const p of rest) p.over(side); const r2 = await t2
    is(r2?.how === 6 && r2.is < r2.was, 'also when the others win it', r2)
    for (const p of [a, b, e]) { p.drop(); p.say(T.DOING, 0, ...u32(0)) }
    // a broken line is not leaving: the seat is there again
    await together([a, b]); for (const p of [a, b]) p.ready(); await until(() => a.room.seen.phase === 1); await until(() => a.room.tick > 600)
    const code = b.room.seen.code, seat = b.room.seen.seat; b.drop(); await wait(300); await b.enter(code)
    is(b.room.seen.seat === seat, 'after a broken line the same seat', [seat, b.room.seen.seat])
    await until(() => a.room.tick > 245 * 30, 12000); const t3 = Promise.all([a, b].map(p => p.next(F.RATED, () => true, 9000))); a.over(0); b.over(0); is((await t3).every(x => x?.how === 0), 'and it counts like any other')
    for (const p of [a, b, e]) p.close()
  },

  async deserted() {
    const [a, b] = await people('cid', 'dot')
    await together([a, b]); for (const p of [a, b]) p.ready(); await until(() => a.room.seen.phase === 1); await until(() => a.room.tick > 245 * 30, 12000)
    // both go. A room without anybody waits for a while, then it closes and tells
    const t = Promise.all([a, b].map(p => p.next(F.RATED, () => true, 9000))); b.leave(); await wait(200); a.leave()
    const last = b.next(F.RATED, () => true, 9000), r = await Promise.race([last, wait(9000)])
    is(r?.how === 6 && r.is < 1000 && (await a.me()).people.n === 0, 'an empty match: whoever went first has lost it, whoever went last has not', r)
    void t; a.close(); b.close()
  },

  async keeping() {
    const a = await new Person('eli').come(), stamp = Math.floor(Date.now() / 1000)
    a.say(T.KEEP, 1, ...u32(stamp), 3, ...u32(5), ...u32(6), ...u32(0xffffffff)); a.say(T.KEEP, 1, ...u32(stamp - 10), 1, ...u32(9)); a.say(T.KEEP, 99, ...u32(stamp), 1, ...u32(9)); a.say(T.KEEP, 3, ...u32(stamp + 9999), 1, ...u32(9)); await wait(100)
    const b = new Person('eli'), k = b.next(F.KEPT), more = b.next(F.KEPT, m => m.key !== 1, 500); await b.come().catch(() => {})
    is(JSON.stringify((await k)?.words) === '[5,6,4294967295]' && (await more) === null, 'settings follow the account, the newer stay')
    // matches against bots, told by the page
    const alone = secs => a.say(T.ALONE, 4, 1, 1, ...u16(secs), ...num(9), ...num(1), ...num(3))
    alone(100); alone(600); alone(600); await wait(100); let me = await a.me()
    is(me.bots.n === 1 && me.bots.won === 1 && me.bots.best.champ === 4 && me.bots.champs[0].kills === 9 && me.people.n === 0 && me.last[0].bits === 3 && me.last[0].land === 1 && a.hall.rating === 1000, 'a match against bots, once', me)
    // deleting
    await wait(8000)     // a line may ask only so much
    const f = await new Person('fay').come(); f.say(T.STAR, ...u32(a.hall.pid), 1); a.say(T.STAR, ...u32(f.hall.pid), 1); await wait(50)
    is((await a.ask(T.ERASE, F.NO))?.why === 9 && (await a.ask(T.ERASE, F.NO, ...new TextEncoder().encode(f.token())))?.why === 9, 'nobody is deleted without a fresh token of their own')
    const gone = b.next(F.ERASED), s = a.next(F.HALL); a.say(T.ERASE, ...new TextEncoder().encode(a.token())); is((await s)?.signed === 0 && await gone, 'gone, on every page')
    is(!(await f.list()).rows.some(r => r.pid === a.hall.pid), 'also from the lists of friends')
    const n = await new Person('eli').come(); me = await n.me(); is(n.hall.bits & 1 && n.hall.pid !== a.hall.pid && me.bots.n === 0 && !n.last(F.KEPT), 'whoever comes back begins anew')
    for (const p of [a, b, f, n]) p.close()
  },

  async restart() {
    const [a, b] = await people('gus', 'hal')
    await a.ask(T.NAME, F.HALL, ...name('Gustav'))
    await together([a, b]); await play([a, b], 0, 245); a.drop(); b.drop()
    a.say(T.LOOK, 3)
    const shut = a.closed; await w.again(); is(await Promise.race([shut, wait(5000)]), 'the lines break')
    const [a2, b2] = await people('gus', 'hal')
    is(a2.hall.name === 'Gustav' && a2.hall.rated === 1 && Math.abs(a2.hall.rating - 1000) === 16 && (await a2.me()).people.n === 1, 'everything is still there', a2.hall)
    const id = 12345; a2.say(T.PARTY, ...u32(id), 1); b2.say(T.PARTY, ...u32(id), 0)
    is(await until(() => b2.last(F.PARTY)?.all.length === 2 && b2.last(F.PARTY).all.find(m => m.lead).pid === a2.hall.pid), 'a party finds itself again')
    a2.say(T.PART); b2.say(T.PART); await wait(50)
    is(await together([a2, b2]), 'and matches are made again')
    // in the middle of a match: rooms and Hall are both gone, the pages are told
    a2.close(); b2.close()
  },

  async floods() {
    const a = await new Person('ivy').come(), b = await new Person('jay').come()
    for (let i = 0; i < 60; i++) a.say(T.INVITE, ...u32(b.hall.pid), i % 2)
    await wait(300)
    is(b.heard.filter(m => m.msg === F.ASKED).length <= 2 && a.heard.some(m => m.msg === F.NO && m.why === 1), 'nobody is flooded with invitations', b.heard.filter(m => m.msg === F.ASKED).length)
    is(await Promise.race([a.closed, wait(1000)]) === 1008, 'whoever goes on is shown the door')
    // any bytes at all
    let shut = 0
    for (let i = 0; i < 24; i++) { const g = await new Person().come({quiet:i % 3 === 0}); for (let k = 0; k < 12; k++) g.say(64 + Math.floor(Math.random() * 22), ...crypto.randomBytes(Math.floor(Math.random() ** 2 * 60))); if (await Promise.race([g.closed, wait(120)])) shut++; else g.close() }
    is(shut > 0, 'nonsense ends the line')
    const g = await new Person().come(); g.ws.send('hello'); is(await Promise.race([g.closed, wait(1000)]) === 1008, 'words are not spoken here')
    const h = await new Person().come(); h.say(...new Uint8Array(6000).fill(65)); is(await Promise.race([h.closed, wait(1000)]) === 1008, 'nor long speeches')
    is((await b.list())?.total >= 0 && (await b.me())?.people.n === 0, 'and the Hall is well')
    // tokens: many tries, few questions to Clerk
    const before = c.asked(), t = await new Person().come(); for (let i = 0; i < 5; i++) t.hello(b.token({kid:'k' + i})); await wait(300)
    is(c.asked() - before <= 1, 'made-up keys are not looked up each time', c.asked() - before)
    b.close(); t.close()
    // and nothing secret is in what the Worker says about itself
    is(!/eyJ|user_|sess_/.test(w.said()), 'no token and no number of Clerk in the log')
  },
}

c = await clerk()
const names = Object.keys(parts).filter(n => !only.length || only.includes(n))
if (names.some(n => n !== 'rules')) w = await worker({key:c.key, pace:PACE, loud:process.env.LOUD === '1'})
for (const n of names) { const was = bad, from = Date.now(); try { await parts[n]() } catch (e) { bad++; console.error('  WRONG: ' + n + ' stopped: ' + e.stack) }
  for (const ws of open) try { ws.close() } catch {}
  open.clear(); await wait(150); console.log(`${bad === was ? 'ok   ' : 'WRONG'} ${n} (${((Date.now() - from) / 1000).toFixed(1)} s)`) }
await w?.stop(); await c.stop()
console.log(`${good} right, ${bad} wrong`)
process.exit(bad ? 1 : 0)
