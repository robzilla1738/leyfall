// Leyfall on Cloudflare: the page is a file next to this program, and every room of friends is a Durable Object. The rules of a room are the ones
// of the relay (packages/net, written in Slime): here they run as WebAssembly, and this file is only the sockets around them.
//   tools/build.sh && tools/live.sh && npx wrangler deploy
import {DurableObject} from 'cloudflare:workers'
import program from '../live/net.wasm'

const SIGNS = 'BCDFGHJKLMNPQRSTVWXZ', CODES = 20 ** 5
const text = code => { let v = code - 1, t = ''; for (let i = 0; i < 5; i++) { t = SIGNS[v % 20] + t; v = Math.floor(v / 20) } return t }
const number = t => /^[B-DF-HJ-NP-TV-XZ]{5}$/.test(t) ? [...t].reduce((v, c) => v * 20 + SIGNS.indexOf(c), 0) + 1 : 0
const plain = (words, status) => new Response(words + '\n', {status, headers:{'content-type':'text/plain; charset=utf-8', 'cache-control':'no-store'}})

export default {
  async fetch(ask, env) {
    const url = new URL(ask.url)
    if (url.pathname !== '/ws') return plain('There is nothing here.', 404)
    if (ask.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return plain('This address is for the game.', 400)
    const who = ask.headers.get('CF-Connecting-IP') ?? 'somebody', want = (url.searchParams.get('room') ?? 'new').toUpperCase()
    if (!(await env.KNOCKS.limit({key:who})).success) return plain('Too many calls from here. Wait a minute.', 429)
    const go = (code, open) => env.ROOMS.get(env.ROOMS.idFromName(text(code))).fetch(new Request(`https://room/?code=${code}&open=${open}`, ask))
    if (want !== 'NEW') { const code = number(want); return code ? go(code, 0) : plain('That is not a room.', 400) }
    for (let i = 0; i < 5; i++) { const answer = await go(1 + crypto.getRandomValues(new Uint32Array(1))[0] % CODES, 1); if (answer.status !== 409) return answer }
    return plain('Every room is taken.', 503)
  },
}

const HELLO = 1, BEAT = 16, ACK = 12, REFUSED = 5
const NO = {ROOM:1, BUILD:3, ELSEWHERE:6, CLOSED:8}
// how long nobody may be connected: when all have left on purpose, while a match runs, and when people are only away, because their phones show
// something else (whoever sends the five letters to a friend leaves the page for it). As in packages/relay.
const EMPTY = [60e3, 300e3, 600e3], BEATS = 30e3, DULL = 2 * 3600e3, SILENT = 15e3, WORD_MOST = 4096, LINES_MOST = 40

/// One room. It lives as long as somebody is connected and some minutes longer, and is kept nowhere: closing it ends the match.
export class Room extends DurableObject {
  constructor(state, env) { super(state, env); this.born = Date.now(); this.lines = new Map(); this.seats = []; this.x = null }
  now() { return Date.now() - this.born }

  fetch(ask) {
    const url = new URL(ask.url), code = +url.searchParams.get('code')
    if (url.searchParams.get('open') === '1') { if (this.x) return plain('Taken.', 409); this.open(code) }
    if (this.lines.size >= LINES_MOST) return plain('This room is full.', 429)
    const [theirs, mine] = Object.values(new WebSocketPair())
    mine.accept()
    mine.binaryType = 'arraybuffer'
    const line = {who:-1, heard:this.now()}
    this.lines.set(mine, line)
    mine.addEventListener('message', e => { try { this.hear(mine, line, e.data) } catch (err) { console.error(err); this.drop(mine) } })
    for (const kind of ['close', 'error']) mine.addEventListener(kind, () => this.drop(mine))
    this.wake()
    return new Response(null, {status:101, webSocket:theirs})
  }

  // ---------------------------------------------------------------- the room itself, in Slime
  open(code) {
    const x = this.x = new WebAssembly.Instance(program).exports
    this.room = x.__slime_bump_alloc(1114112, 16)
    this.inn = x.__slime_bump_alloc(8192, 16)
    const space = 65536, at = x.__slime_bump_alloc(space * 4, 16), ref = x.__slime_bump_alloc(8, 8)
    new Uint32Array(x.memory.buffer, ref, 2).set([at, space])
    this.out = {at, ref}
    this.build = 0; this.stirred = this.now(); this.alone = this.now()
    this.ctx.waitUntil(this.ctx.storage.setAlarm(Date.now() + BEATS))
    x.tab_open(this.room, code, crypto.getRandomValues(new Uint32Array(1))[0], 1, this.now())
  }
  /// Its clock. It runs only while the room is open or somebody is on the line, so that an empty one costs nothing.
  wake() { this.clock ??= setInterval(() => this.turn(), 8) }
  turn() {
    const now = this.now()
    for (const [ws, line] of this.lines) if (now - line.heard > SILENT) this.drop(ws)
    if (this.x) {
      this.mail(this.x.tab_turn(this.room, now, this.out.ref))
      if (this.seats.some(Boolean)) this.alone = now
      if (now - this.alone > EMPTY[this.x.tab_waits(this.room)] || now - this.stirred > DULL) this.close()
    }
    if (!this.x && !this.lines.size) { clearInterval(this.clock); this.clock = undefined }
  }
  /// Cloudflare puts a room nobody calls out of its memory after a minute or two, clock or no clock. Its own alarm counts as a call.
  async alarm() { if (this.x) await this.ctx.storage.setAlarm(Date.now() + BEATS) }
  close() { for (const ws of [...this.lines.keys()]) this.refuse(ws, NO.CLOSED); this.x = null; this.seats = [] }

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
      line.who = n; this.seats[n] = ws; this.stirred = now
      return
    }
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
