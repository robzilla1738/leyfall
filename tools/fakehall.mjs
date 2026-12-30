// Says to a page what the Hall would, with made-up people, so that its pages can be looked at and clicked through without a server.
//   const h = await fake(page); await h.come({signed:true}); await h.people(); h.said() lists what the page wanted to tell the Hall
// The messages are those of cloud/hall.mjs; packages/net/src/hall.slime reads them.
class Pen {
  constructor(kind) { this.b = [kind] }
  u8(v) { this.b.push(v & 255); return this }
  u16(v) { this.b.push(v & 255, v >> 8 & 255); return this }
  u32(v) { this.b.push(v & 255, v >>> 8 & 255, v >>> 16 & 255, v >>> 24); return this }
  num(v) { while (v > 127) { this.b.push(v % 128 | 128); v = Math.floor(v / 128) } this.b.push(v); return this }
  name(t) { const l = [...t]; this.u8(l.length); for (const c of l) this.num(c.codePointAt(0)); return this }
  sum(v) { for (const n of v) this.num(n); return this }
}
const NAMES = ['Fern', 'Rowan Ash', 'Old Bramble', 'Moss', 'Ilse of the Fen', 'Thistledown', 'Juniper', 'Kestrel 7', 'Ødegård', 'Little Owl', 'Marrow', 'Sorrel', 'Lantern Jo', 'Wick', 'Hazel', 'Pim', 'Yarrow', 'Quill', 'Brook', 'Tamsin']
export const T = {GUEST:65, DOING:66, LOOK:67, STOP:68, BOTS:69, LIST:70, BEST:71, ME:72, NAME:73, STAR:74, HUSH:75, INVITE:76, ANSWER:77, PART:78, WATCH:79, ALONE:80}

export async function fake(page) {
  await page.evaluate(() => { const h = leyfall.hall; h.told = []; h.asked = []; h.send = b => h.told.push([...b]); h.ask = w => h.asked.push(w) })
  const say = p => page.evaluate(b => { const w = new Uint32Array(b.length + 3 >> 2); new Uint8Array(w.buffer).set(b); leyfall.post(w) }, p.b ?? p)
  const h = {
    say,
    door:(door, sign = 0) => say([120, door, sign]),
    card:({signed = true, pid = 77, name = 'Wren Hollow', rating = 1248, rated = 23, fresh = false, unnamed = false} = {}) => say(new Pen(96).u8(signed ? 1 : 0).u32(pid).name(signed ? name : '').u16(rating).u16(rated).u8((fresh ? 1 : 0) | (unnamed ? 2 : 0))),
    count:(online = 12, looking = 3) => say(new Pen(97).u16(online).u16(looking)),
    async come(who = {}) { await h.door(2, who.signed === false ? 0 : 3); await h.card(who); await h.count(who.online, who.looking) },
    no:(what, why) => say([98, what, why]),
    /// Twenty people, or `n`: friends first, one hushed, one away.
    list(n = 20, from = 0) { const p = new Pen(99).u16(n).u16(from).u8(Math.min(50, n - from))
      for (let i = from; i < Math.min(n, from + 50); i++) { const guest = i > 5 && i % 4 === 0
        p.u32(100 + i).u8((i < 3 ? 3 : i === 3 ? 1 : i === 4 ? 2 : 0) | (guest ? 4 : 0) | (i === 7 ? 8 : 0) | (i === 2 ? 16 : 0) | ([1, 9].includes(i) ? 32 : 0) | (i === 3 ? 64 : 0))
        p.name(guest && i % 8 === 0 ? '' : (i < 20 ? NAMES[i] : NAMES[i % 20].slice(0, 12).trim() + ' ' + i)).u16(guest ? 1000 : 820 + (i * 137) % 980).u8([0, 3, 0, 2, 1, 5, 0, 0, 4, 3][i % 10]).u16([4, 12, 0, 1, 2, 7][i % 6]) }
      return say(p) },
    best(n = 37, place = 12) { const p = new Pen(100).u16(place).u8(n); for (let i = 0; i < n; i++) { const m = 20 + (i * 53) % 190; p.u32(i === place - 1 ? 77 : 200 + i).name(i === place - 1 ? 'Wren Hollow' : NAMES[(i * 7) % 20]).u16(Math.round(1910 - i * 21 - (i % 3) * 4)).u16(m).u16(Math.round(m * (.71 - i * .006))) } return say(p) },
    me(full = true) { const p = new Pen(101).u16(41)
      if (!full) return say(p.sum([0, 0, 0, 0, 0, 0]).u8(255).sum([0, 0, 0]).u8(0).sum([0, 0, 0, 0, 0, 0]).u8(255).sum([0, 0, 0]).u8(0).u8(0))
      p.sum([31, 18, 214, 121, 268, 37440]).u8(4).sum([17, 2, 9]).u8(8); for (const [c, n, w] of [[4, 11, 8], [0, 7, 4], [11, 5, 2], [2, 3, 2], [7, 2, 1], [9, 1, 0], [12, 1, 1], [5, 1, 0]]) p.u8(c).sum([n, w, n * 7, n * 4, n * 9, n * 1200])
      p.sum([12, 10, 130, 22, 71, 11000]).u8(6).sum([24, 1, 6]).u8(3); for (const [c, n, w] of [[6, 7, 6], [1, 3, 3], [3, 2, 1]]) p.u8(c).sum([n, w, n * 11, n * 2, n * 6, n * 900])
      p.u8(20); for (let i = 0; i < 20; i++) { const won = i % 3 !== 1, bots = i % 5 === 3, rated = !bots && i % 7 !== 5; p.num([12, 48, 190, 1500, 1600, 3100, 4600][i] ?? i * 1440).u8((i * 5 + 4) % 13).u8(i % 3).u16(1100 + i * 37).u8((won ? 1 : 0) | (bots ? 2 : 0) | (rated ? 4 : 0) | (i === 10 ? 8 : 0)).u16(1000 + (rated ? won ? 16 - i % 4 : -14 + i % 3 : 0)).sum([(i * 3) % 14 + 1, i % 9, (i * 5) % 17]) }
      return say(p) },
    look:(on, {many = 3, alone = false, land = 3, waited = 0} = {}) => say(new Pen(102).u8(on ? 1 : 0).u16(many).u8(alone ? 1 : 0).u8(land).u16(waited)),
    found(code, {land = 0, running = false, people = [2, 1, 2, 0, 0, 2, 2, 1, 0, 0]} = {}) { const p = new Pen(103).u32(code).u8(land).u8(running ? 1 : 0); people.forEach((k, i) => { p.u8(k); if (k) p.name(NAMES[(i * 3) % 20]).u16(900 + i * 110) }); return say(p) },
    party(n = 3, lead = 0) { const p = new Pen(104).u32(5).u8(n); for (let i = 0; i < n; i++) p.u32(i ? 100 + i : 77).name(i ? NAMES[i] : 'Wren Hollow').u8(i === lead ? 1 : 0).u16(1248 - i * 140); return say(p) },
    asks:(kind = 0, who = 1, room = 4321) => say(new Pen(105).u32(900 + who + kind * 50).u8(kind).u32(100 + who).name(NAMES[who]).u32(room)),
    rated:(how, was, is, room) => say(new Pen(106).u8(how).u16(was).u16(is).u16(24).u32(room)),
    kept(key, words) { const p = new Pen(107).u8(key).u32(9).u8(words.length); for (const w of words) p.u32(w); return say(p) },
    go:(room, why = 1) => say(new Pen(108).u32(room).u8(why)),
    erased:() => say([109]),
    answered:(yes, who = 1) => say(new Pen(110).name(NAMES[who]).u8(yes ? 1 : 0)),
    said:() => page.evaluate(() => leyfall.hall.told.splice(0)),
    asked:() => page.evaluate(() => leyfall.hall.asked.splice(0)),
  }
  return h
}
