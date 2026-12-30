// Slimefall on Cloudflare: the page is a file next to this program, and every room is a Durable Object. The rules of a room are the ones
// of the relay (packages/net, written in Slime): here they run as WebAssembly, and this file is only the sockets around them.
// Beside the rooms stands one Hall (hall.mjs): accounts, who is online, and matches for whoever has nobody to play with.
//   tools/build.sh && tools/live.sh && npx wrangler deploy
import {DurableObject} from 'cloudflare:workers'
import program from '../live/net.wasm'
import {place} from './token.mjs'
export {Hall} from './hall.mjs'

const SIGNS = 'BCDFGHJKLMNPQRSTVWXZ', CODES = 20 ** 5
const text = code => { let v = code - 1, t = ''; for (let i = 0; i < 5; i++) { t = SIGNS[v % 20] + t; v = Math.floor(v / 20) } return t }
const number = t => /^[B-DF-HJ-NP-TV-XZ]{5}$/.test(t) ? [...t].reduce((v, c) => v * 20 + SIGNS.indexOf(c), 0) + 1 : 0
const hall = env => env.HALL.get(env.HALL.idFromName('hall'))
const plain = (words, status) => new Response(words + '\n', {status, headers:{'content-type':'text/plain; charset=utf-8', 'cache-control':'no-store'}})

export default {
  async fetch(ask, env) {
    const url = new URL(ask.url), clerk = place(env.CLERK_KEY)
    if (url.pathname !== '/ws' && !(url.pathname === '/hall' && clerk)) return plain('There is nothing here.', 404)
    const calls = ask.headers.get('Upgrade')?.toLowerCase() === 'websocket', who = ask.headers.get('CF-Connecting-IP') ?? 'somebody'
    if (url.pathname === '/hall') {
      // what a page must know before it calls: that there is a Hall, and where people sign in. The key is public, see docs/ACCOUNTS.md
      if (!calls) return Response.json({key:env.CLERK_KEY}, {headers:{'cache-control':'public, max-age=300', 'x-content-type-options':'nosniff'}})
      if (ask.headers.get('Origin') !== url.origin) return plain('This address is for the game.', 403)
      // a household with the newer kind of address has a whole street of them
      const from = who.includes(':') ? who.split(':').slice(0, 4).join(':') : who
      if (!(await env.DOORS.limit({key:from})).success) return plain('Too many calls from here. Wait a minute.', 429)
      return hall(env).fetch(new Request('https://hall/?' + new URLSearchParams({from, origin:url.origin}), ask))
    }
    if (!calls) return plain('This address is for the game.', 400)
    const want = (url.searchParams.get('room') ?? 'new').toUpperCase()
    if (!(await env.KNOCKS.limit({key:who})).success) return plain('Too many calls from here. Wait a minute.', 429)
    const go = (code, open) => env.ROOMS.get(env.ROOMS.idFromName(text(code))).fetch(new Request(`https://room/?code=${code}&open=${open}&origin=${encodeURIComponent(url.origin)}`, ask))
    if (want !== 'NEW') { const code = number(want); return code ? go(code, 0) : plain('That is not a room.', 400) }
    for (let i = 0; i < 5; i++) { const answer = await go(1 + crypto.getRandomValues(new Uint32Array(1))[0] % CODES, 1); if (answer.status !== 409) return answer }
    return plain('Every room is taken.', 503)
  },
}

const HELLO = 1, BEAT = 16, ACK = 12, TOKEN = 18, REFUSED = 5
const NO = {ROOM:1, BUILD:3, ELSEWHERE:6, CLOSED:8}
// how long nobody may be connected: when all have left on purpose, while a match runs, and when people are only away, because their phones show
// something else (whoever sends the five letters to a friend leaves the page for it). As in packages/relay.
const EMPTY = [60e3, 300e3, 600e3], BEATS = 30e3, DULL = 2 * 3600e3, SILENT = 15e3, WORD_MOST = 4096, LINES_MOST = 40
const LOOKS = 250, TRIES = 6

/// One room. It lives as long as somebody is connected and some minutes longer, and is kept nowhere: closing it ends the match.
export class Room extends DurableObject {
  constructor(state, env) { super(state, env); this.born = Date.now(); this.lines = new Map(); this.seats = []; this.x = null; this.people = new Map(); this.booked = 0; this.looked = 0
    // only tests on this very computer may let time run faster
    this.pace = place(env.CLERK_KEY)?.here && +env.PACE > 0 ? +env.PACE : 1 }
  now() { return Date.now() - this.born }

  fetch(ask) {
    const url = new URL(ask.url), code = +url.searchParams.get('code')
    if (url.searchParams.get('open') === '1') { if (this.x) return plain('Taken.', 409); this.open(code) }
    if (this.lines.size >= LINES_MOST) return plain('This room is full.', 429)
    const [theirs, mine] = Object.values(new WebSocketPair())
    mine.accept()
    mine.binaryType = 'arraybuffer'
    const line = {who:-1, heard:this.now(), origin:url.searchParams.get('origin'), key:'', asked:0}
    this.lines.set(mine, line)
    mine.addEventListener('message', e => { try { this.hear(mine, line, e.data) } catch (err) { console.error(err); this.drop(mine) } })
    for (const kind of ['close', 'error']) mine.addEventListener(kind, () => this.drop(mine))
    this.wake()
    return new Response(null, {status:101, webSocket:theirs})
  }

  // ---------------------------------------------------------------- the room itself, in Slime
  open(code) {
    this.code = code; this.made = false; this.land = 0; this.people.clear(); this.booked = 0
    const x = this.x = new WebAssembly.Instance(program).exports
    this.room = x.__slime_bump_alloc(1114112, 16)
    this.inn = x.__slime_bump_alloc(8192, 16)
    const space = 65536, at = x.__slime_bump_alloc(space * 4, 16), ref = x.__slime_bump_alloc(8, 8)
    new Uint32Array(x.memory.buffer, ref, 2).set([at, space])
    this.out = {at, ref}
    this.build = 0; this.stirred = this.now(); this.alone = this.now()
    this.ctx.waitUntil(this.ctx.storage.setAlarm(Date.now() + BEATS))
    x.tab_open(this.room, code, crypto.getRandomValues(new Uint32Array(1))[0], this.pace, this.now())
  }
  words(list) { const n = list.length, at = this.inn; new Uint32Array(this.x.memory.buffer, at, n).set(list); return [at, n] }

  // ---------------------------------------------------------------- what the Hall asks of a room, and what it is told
  /// A match for these people: `{seat, key, name, named, pid, face}`. Null when this room is taken.
  make({code, land, fill, people}) {
    if (this.x) return null
    this.open(code)
    this.made = true; this.land = land; this.faces = Array(10).fill(null)
    this.x.tab_make(this.room, land, fill, this.now())
    for (const p of people) this.let(p, p.seat)
    this.wake()
    return true
  }
  let(p, seat) {
    const at = this.x.tab_admit(this.room, seat, ...p.key, p.named ? 1 : 0, ...this.words(p.name.slice(0, 16)), this.now())
    if (at >= 0) { this.faces[at] = p.face; if (p.pid) this.people.set(p.key.join(), p.pid) }
    return at
  }
  /// More people, in the place of bots: all on one side or none. Null when this match is no more, false when it has no room for them.
  admit(people) {
    if (!this.x || !this.made) return null
    const now = this.x.tab_phase(this.room), phase = now & 3, bots = [now >> 2 & 7, now >> 5 & 7]
    if (phase > 1) return null
    const side = bots[0] > bots[1] || bots[0] === bots[1] && Math.random() < .5 ? 0 : 1
    if (bots[side] < people.length) return false
    for (const p of people) this.let(p, -2 - side)
    return {running:phase === 1, faces:this.faces}
  }
  /// Somebody in here is signed in: the Hall says who, and everyone sees the name that is theirs.
  async introduce(ws, line, token) {
    if (!this.env.HALL || line.asked++ > 5) return
    const p = this.people.has(line.key) ? null : await hall(this.env).know(token, line.origin)
    if (!p || !this.x || line.who < 0 || this.seats[line.who] !== ws) return
    this.people.set(line.key, p.pid)
    this.x.tab_name(this.room, line.who, ...this.words([...p.name].map(c => c.codePointAt(0))))
  }
  /// Writes into the book of the Hall how a match ended, or that all have left it.
  write(early) {
    const n = this.x.tab_book(this.room, early ? -1 : this.now(), this.out.ref)
    if (!n) return false
    const p = [...new Uint32Array(this.x.memory.buffer, this.out.at, n)], id = p[3]
    if (this.booked === id) return true
    this.booked = id
    const crew = Array.from({length:p[85]}, (_, i) => { const [a, b, seat, came, away, bits] = p.slice(86 + i * 6, 92 + i * 6); return {key:[a, b], pid:this.people.get(a + ',' + b) ?? 0, seat, came, away:away - 1, last:!!(bits & 1), gone:!!(bits & 2)} })
    // a room of friends without anybody signed in is nobody's business
    if (this.env.HALL && (this.made || crew.some(c => c.pid))) this.ctx.waitUntil(this.tell({id:`${this.code}-${id}-${this.born}`, code:this.code, made:this.made, land:this.land, deserted:early, winner:p[0] - 1, votes:p[1], ticks:p[2],
      champs:p.slice(5, 15), seats:Array.from({length:10}, (_, i) => p.slice(25 + i * 6, 31 + i * 6)), crew}))
    return true
  }
  async tell(book) { for (let i = 0; i < TRIES; i++) try { return await hall(this.env).book(book) } catch (e) { console.error('book', e.message); await new Promise(go => setTimeout(go, 1000 * 2 ** i)) } }
  /// Its clock. It runs only while the room is open or somebody is on the line, so that an empty one costs nothing.
  wake() { this.clock ??= setInterval(() => this.turn(), 8) }
  turn() {
    const now = this.now()
    for (const [ws, line] of this.lines) if (now - line.heard > SILENT) this.drop(ws)
    if (this.x) {
      this.mail(this.x.tab_turn(this.room, now, this.out.ref))
      if (this.seats.some(Boolean)) this.alone = now
      if (now - this.looked > LOOKS) { this.looked = now; this.write(false) }
      if (now - this.alone > EMPTY[this.x.tab_waits(this.room)] / this.pace || now - this.stirred > DULL) this.close()
    }
    if (!this.x && !this.lines.size) { clearInterval(this.clock); this.clock = undefined }
  }
  /// Cloudflare puts a room nobody calls out of its memory after a minute or two, clock or no clock. Its own alarm counts as a call.
  async alarm() { if (this.x) await this.ctx.storage.setAlarm(Date.now() + BEATS) }
  close() {
    if (!this.write(true) && this.made && !this.booked) this.ctx.waitUntil(hall(this.env).over(this.code).catch(() => {}))
    for (const ws of [...this.lines.keys()]) this.refuse(ws, NO.CLOSED)
    this.x = null; this.seats = []
  }

  // ---------------------------------------------------------------- those in it
  hear(ws, line, data) {
    if (typeof data === 'string' || !data.byteLength || data.byteLength > WORD_MOST) return this.drop(ws)
    const b = new Uint8Array(data), {x, room} = this, now = this.now()
    line.heard = now
    if (line.who < 0) {
      if (b[0] !== HELLO || b.length < 26) return this.drop(ws)
      if (!x) return this.refuse(ws, NO.ROOM)
      const v = new DataView(data), build = v.getUint32(2, true)
      // people with different builds of the game would soon see different matches
      this.build ||= build
      if (this.build !== build) return this.refuse(ws, NO.BUILD)
      const n = x.tab_enter(room, ...[6, 10, 14, 18].map(i => v.getUint32(i, true)), now)
      if (n < 0) return this.refuse(ws, -n)
      const old = this.seats[n]
      if (old) { this.lines.get(old).who = -1; this.refuse(old, NO.ELSEWHERE) }
      line.who = n; this.seats[n] = ws; this.stirred = now; line.key = v.getUint32(6, true) + ',' + v.getUint32(10, true)
      if (b.length > 26) this.ctx.waitUntil(this.introduce(ws, line, new TextDecoder().decode(b.subarray(26))))
      return
    }
    if (b[0] === TOKEN) return this.ctx.waitUntil(this.introduce(ws, line, new TextDecoder().decode(b.subarray(1))))
    if (b[0] !== BEAT && b[0] !== ACK) this.stirred = now
    const n = (b.length + 3) >> 2, memory = new Uint8Array(x.memory.buffer, this.inn, n * 4)
    memory.fill(0); memory.set(b)
    this.mail(x.tab_hear(room, line.who, this.inn, n, now, this.out.ref))
  }
  /// For whom, how many bytes, the bytes. None is a goodbye.
  mail(n) {
    if (!n) return
    const p = new Uint32Array(this.x.memory.buffer, this.out.at, n).slice()
    for (let i = 0; i < n;) { const who = p[i], size = p[i + 1], ws = this.seats[who]; i += 2
      if (ws) { if (size) this.send(ws, new Uint8Array(p.buffer, i * 4, size)); else { this.lines.get(ws).who = -1; this.seats[who] = undefined; this.drop(ws) } }
      i += (size + 3) >> 2 }
  }
  send(ws, b) { try { ws.send(b) } catch { this.drop(ws) } }
  refuse(ws, why) { this.send(ws, new Uint8Array([REFUSED, why])); this.drop(ws) }
  drop(ws) {
    const line = this.lines.get(ws)
    if (!line) return
    this.lines.delete(ws)
    if (line.who >= 0 && this.seats[line.who] === ws) { this.seats[line.who] = undefined; this.x?.tab_cut(this.room, line.who, this.now()) }
    try { ws.close(1000) } catch {}
  }
}
