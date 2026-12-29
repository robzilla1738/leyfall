// Plays the built game with fingers, without a browser, and says what came of it: walks by the stick along rock and down a lane, fells runelings
// with the attack button, casts every ability of all ten by a tap and by drawing, presses the rest, and loses fingers in every way there is. About a minute.
//   tools/build.sh && node tools/fingers.mjs [walk|lane|kite|cast|touch|lost]
import fs from 'node:fs'
import path from 'node:path'
process.chdir(path.join(import.meta.dirname, '..'))
const {instance:{exports:x}} = await WebAssembly.instantiate(fs.readFileSync('build/play.wasm'))
const alloc = n => x.__slime_bump_alloc(n, 16)
const slice = (n, T) => { const at = alloc(n * 4); return {at, n, get data() { return new T(x.memory.buffer, at, n) }} }
const game = alloc(JSON.parse(fs.readFileSync('build/game.json', 'utf8')).cpu_size_bytes + (4 << 20))
const keys = slice(1024, Float32Array), kept = slice(16, Uint32Array), post = slice(16, Uint32Array)
x.boot(game, kept.at, 0, 7)
const consts = file => Object.fromEntries([...fs.readFileSync(file, 'utf8').matchAll(/pub const (\w+): i32 = (-?\d+)/g)].map(m => [m[1], +m[2]]))
const ID = {...consts('packages/hud/src/desk.slime'), ...consts('packages/hud/src/plan.slime')}, O = consts('packages/sim/src/types.slime')
const NAMES = ['Kessa', 'Mossgar', 'Ysmere', 'Veyra', 'Kindle', 'Thimble', 'Azhur', 'Tock', 'Halvard', 'Oolo']

// ---------------------------------------------------------------- the phone: 844 by 390 points, held so that a notch lies at the left
const [W, H, S, EDGES] = [844, 390, 2, [47, 0, 47, 21]]
const fingers = Array.from({length:5}, () => ({on:false, x:0, y:0}))
let events = [], failed = 0
function frame(dt = 1 / 60) {
  const k = keys.data, lead = fingers.findIndex(f => f.on), l = fingers[Math.max(lead, 0)]
  k.set([dt, W * S, H * S, S, l.x * S, l.y * S, lead < 0 ? 0 : 1, lead < 0 ? 0 : 1, 1, 7, 0, 0, 1, 0, 0, events.length])
  events.forEach((e, i) => k.set([e[0], e[1], e[2] * S, e[3] * S], 16 + i * 4))
  EDGES.forEach((v, i) => { k[900 + i] = v * S })
  fingers.forEach((f, i) => k.set([f.on ? 1 : 0, f.x * S, f.y * S], 904 + i * 3))
  events = []
  x.frame(game, keys.at, keys.n, post.at, 0)
}
const run = (s, f) => { for (let i = 0; i < Math.round(s * 60); i++) { f?.(i / 60); frame() } }
const down = (n, px, py) => { Object.assign(fingers[n], {on:true, x:px, y:py}); events.push([8, n, px, py]) }
const move = (n, px, py) => Object.assign(fingers[n], {x:px, y:py})
const up = n => { const f = fingers[n]; f.on = false; events.push([9, n, f.x, f.y]) }
const spot = id => [x.spot_at(game, id, 0) / S, x.spot_at(game, id, 1) / S]
const SLOT = k => spot(ID.ID_SLOT + k), HIT = () => spot(ID.ID_THUMB + ID.B_HIT), LAST = () => spot(ID.ID_THUMB + ID.B_LAST)
const REST = [47 + 104, 390 - 21 - 84]
const me = part => x.probe(game, 0, part), unit = (i, part) => x.probe(game, i, part)
const at = i => [x.probe(game, i, 0), x.probe(game, i, 1)]
const put = (i, px, py) => x.arrange(game, 0, i, px, py)
const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
const expect = (ok, what) => { if (!ok) failed++; console.log((ok ? '  ok    ' : '  WRONG ') + what); return ok }
const lift = () => { fingers.forEach((f, i) => { if (f.on) up(i) }); run(.05) }
/// A match alone as `champ`, some seconds in, with nobody near who could interfere.
function begin(champ, seed = 5) { x.begin(game, champ, 0, seed); for (let i = 0; i < 5; i++) frame(); x.arrange(game, 2, 0, 3, 0); run(.2) }
function away(but = []) { for (let i = 1; i < 10; i++) if (!but.includes(i)) put(i, i < 5 ? -55 + i : 55 - i, i < 5 ? 55 : -55) }
/// The stick held along an angle as it is seen: 0 to the right, a quarter down.
function stick(a, far = 45) { move(0, REST[0] + Math.cos(a) * far, REST[1] + Math.sin(a) * far) }
/// Which way on the ground that is.
const ground = a => { const v = [Math.cos(a), Math.sin(a) / Math.sin(.9)], l = Math.hypot(...v); return [v[0] / l, v[1] / l] }

const parts = {
  // ---------------------------------------------------------------- along rock, in many places and ways
  walk() {
    console.log('The stick')
    begin(0)
    // the same picture
    put(0, 0, 0); away(); run(.1)
    down(0, ...REST); frame(); stick(0); const p0 = at(0); let n = 0; while (at(0)[0] - p0[0] < .02 && n < 60) { frame(); n++ }
    expect(n <= 4, `walks ${n} pictures of a sixtieth after the thumb is drawn`)
    run(.4); stick(Math.PI); const p1 = at(0); n = 0; let far = p1[0]; while (at(0)[0] >= far - .02 && n < 60) { far = Math.max(far, at(0)[0]); frame(); n++ }
    expect(n <= 5, `turns round ${n} pictures after the thumb`)
    run(.3); up(0); frame(); frame(); frame(); const p2 = at(0); run(.5); expect(apart(p2, at(0)) < .02, `stands when the thumb is lifted (went on by ${apart(p2, at(0)).toFixed(2)})`)
    // places at the foot of rocks all over the land, eight ways in each
    let seed = 1; const dice = () => (seed = seed * 48271 % 2147483647) / 2147483647
    let tried = 0, stuck = [], back = [], slow = 0, asked = 0, sum = 0
    while (tried < 300) {
      const p = [dice() * 108 - 54, dice() * 108 - 54]
      put(0, ...p); x.arrange(game, 1, 0, 1, 0)
      const room = me(9); if (room < .5 || room > 1.6) continue
      if (tried % 8 === 0) { begin(0); away(); put(0, ...p) }     // before anybody else is on the way
      const a = dice() * Math.PI * 2, w = ground(a), from = at(0)
      tried++
      down(0, ...REST); frame(); stick(a); frame()
      x.ordered(game, -1, 0)
      let best = 0, worst = 0, last = 0, still = 0, longest = 0
      for (let i = 0; i < 45; i++) { x.arrange(game, 1, 0, 1, 0); frame(1 / 30); const q = at(0), on = (q[0] - from[0]) * w[0] + (q[1] - from[1]) * w[1]
        best = Math.max(best, on); worst = Math.max(worst, best - on)
        if (on - last < .008) still++; else still = 0
        longest = Math.max(longest, still); last = on }
      up(0); frame(); frame()
      sum += best
      if (worst > .5) back.push([...from.map(v => +v.toFixed(1)), +(a * 57.3).toFixed(), +worst.toFixed(2)])
      if (best < .5) { stuck.push([...from.map(v => +v.toFixed(1)), +(a * 57.3).toFixed(), +room.toFixed(2)]) }
    }
    console.log(`  ${tried} places at the foot of rock, a way each, 1.5 s: on average ${(sum / tried).toFixed(2)} units further (free ground ${(1.5 * 3.9).toFixed(1)}); ran back in ${back.length}, went nowhere in ${stuck.length}`)
    if (back.length) console.log('  back', JSON.stringify(back.slice(0, 8)))
    if (stuck.length) console.log('  nowhere', JSON.stringify(stuck.slice(0, 12)))
    expect(back.length === 0, 'never runs back'); expect(stuck.length < tried * .12, 'is held up only where rock stands square in the way')
  },
  // ---------------------------------------------------------------- from the spring down the middle to the runelings, and strike them
  lane() {
    console.log('A lane by the stick, runelings by the attack button')
    begin(0)
    x.rush(game, 25); run(.2)
    down(0, ...REST); frame(); stick(-Math.PI / 4 + .12)
    const from = at(0); let t = 0
    // led as a player leads: by eye toward the middle of the land
    while (t < 40 && Math.hypot(...at(0)) > 9) { const p = at(0); stick(Math.atan2(-p[1] * Math.sin(.9), -p[0])); run(.1); t += .1 }
    expect(Math.hypot(...at(0)) <= 9.2, `from ${from.map(v => v.toFixed())} to ${at(0).map(v => v.toFixed())} by the stick alone in ${t.toFixed(1)} s`)
    up(0); run(.1)
    const had = me(12), n0 = me(6); let held = 0
    down(1, ...LAST())
    // keeps behind the front with the stick while the small button is held
    for (t = 0; t < 45; t += .1) { x.arrange(game, 1, 0, 1, 0); run(.1); held += .1 }
    up(1); run(.1)
    expect(me(12) - had >= 5, `felled ${me(12) - had} runelings with ${me(6) - n0} blows in ${held.toFixed()} s, holding one button`)
  },
  // ---------------------------------------------------------------- moving and striking in turn
  kite() {
    console.log('Stick and attack together')
    for (const champ of [0, 3]) {
      begin(champ); away([5]); put(0, 0, 0); put(5, 4, 0); run(.1)
      down(0, ...REST); frame(); stick(Math.PI); down(1, ...HIT()); const n0 = me(6), h0 = unit(5, 2); let walked = 0, last = at(0), t = 0
      const period = []; let n = n0, tn = 0
      for (; t < 5; t += 1 / 60) { put(5, at(0)[0] + (champ === 0 ? 4 : 1.2), at(0)[1]); x.arrange(game, 1, 5, 1, 0); if (at(0)[0] < -30) put(0, 0, 0), last = at(0); frame(); walked += apart(last, at(0)); last = at(0); if (me(6) !== n) { period.push(t - tn); tn = t; n = me(6) } }
      up(0); up(1); run(.1)
      const mid = period.slice(1), every = mid.reduce((a, b) => a + b, 0) / Math.max(mid.length, 1)
      expect(me(6) - n0 >= 3 && walked > 8, `${NAMES[champ]}: ${me(6) - n0} blows, one every ${every.toFixed(2)} s, and ${walked.toFixed(1)} units walked in 5 s`)
    }
  },
  // ---------------------------------------------------------------- all forty, by a tap and drawn
  cast() {
    console.log('Every ability, by a tap and drawn. The foe is held still for these; -N is what the ability took from it (plain attacks do nothing here)')
    const REACH = {Kessa:[9, 7.5, 3.2, 9], Mossgar:[8, 3, 6.5, 5.5], Ysmere:[9.2, 7.5, 6.5, 9], Veyra:[4.6, 2, 4.5, 4.2], Kindle:[4.5, 2, 2, 2], Thimble:[7, 6.5, 5.5, 7], Azhur:[9, 7, 4.5, 9], Tock:[5, 8, 6, 6.5], Halvard:[2.6, 2, 4.6, 6], Oolo:[8, 1.9, 7, 3]}
    const FAR = [[6, 5, 1.8, 4], [5, 2, 3, 4], [6, 5, 4, 6], [3, 1.6, 3, 3], [3, 1.8, 1.5, 2], [5, 5, 4, 5], [6, 5, 4, 6], [4.5, 5, 4, 4], [2.4, 1.6, 3.5, 5], [6, 1.7, 5, 2.5]]
    // nobody is hurt by these: a parry, a cloak, a shield for a friend, a fall that only heals or turns blows
    const mild = {Mossgar:[1], Veyra:[1], Thimble:[1], Halvard:[1], Oolo:[3]}
    for (let c = 0; c < 10; c++) {
      const line = [], name = NAMES[c]
      for (let slot = 0; slot < 4; slot++) for (const way of ['tap', 'drawn']) {
        begin(c); away([1, 5]); put(0, 0, 2); put(1, -2.5, 3.5)
        x.arrange(game, 1, 1, c === 5 || c === 9 && slot === 3 ? .4 : 1, 0); x.arrange(game, 1, 5, 1, 0)
        const reach = FAR[c][slot], a = -.6
        put(5, Math.cos(a) * reach, 2 + Math.sin(a) * reach); x.arrange(game, 3, 5, 9, 0); x.arrange(game, 3, 1, 9, 0); run(.5)     // a side sees what is new to it only after a moment
        x.arrange(game, 2, 0, 3, 1)
        const h0 = unit(5, 2), pal = unit(1, 2), p0 = at(0), f0 = at(5), s = SLOT(slot), m0 = me(14)
        down(1, ...s); frame()
        if (way === 'drawn') { // Kessa's leap strikes where she stood: away from the foe
          const b = c === 0 && slot === 2 ? a + Math.PI : a, v = [Math.cos(b), Math.sin(b) * Math.sin(.9)], l = Math.hypot(...v), far = 8 + 52 * Math.min(reach / REACH[name][slot], 1)
          for (let i = 1; i <= 10; i++) { move(1, s[0] + v[0] / l * far * i / 10, s[1] + v[1] / l * far * i / 10); frame() }
          run(.15) }
        up(1); let m = m0; run(2.4, () => { m = Math.min(m, me(14)) })
        const did = [], hurt = Math.round(h0 - unit(5, 2)), more = Math.round(unit(1, 2) - pal), went = apart(p0, at(0)), flung = apart(f0, at(5))
        if (hurt > 3) did.push(`-${hurt}`)
        if (more > 24) did.push(`friend +${more}`)
        if (went > .5) did.push(`went ${went.toFixed(1)}`)
        if (flung > .5) did.push(`threw ${flung.toFixed(1)}`)
        const ok = m0 - m > 10 && (hurt > 3 || (mild[name] ?? []).includes(slot) || c === 5 && more > 24)
        if (!ok) failed++
        line.push(`${'QWER'[slot]} ${way} ${m0 - m > 10 ? did.join(' ') || 'cast' : 'NOT CAST'}${ok ? '' : ' <- WRONG'}`)
        lift()
      }
      console.log('  ' + name.padEnd(8) + line.join(' | '))
    }
    // a foe who walks past: a tap leads them
    const hits = []
    for (const [c, slot, far] of [[0, 0, 7], [2, 0, 7], [2, 1, 5.5], [2, 2, 5], [9, 0, 6], [6, 1, 5], [3, 0, 3.5], [1, 0, 6], [6, 3, 5]]) { let n = 0
      for (let i = 0; i < 6; i++) { begin(c, 11 + i); away([5]); put(0, 0, 0); const a = i * 1.05
        put(5, Math.cos(a) * far + Math.sin(a) * 3, Math.sin(a) * far - Math.cos(a) * 3); x.arrange(game, 1, 5, 1, 0); x.arrange(game, 2, 0, 3, 1)
        x.arrange(game, 4, 5, Math.cos(a) * far - Math.sin(a) * 9, Math.sin(a) * far + Math.cos(a) * 9); run(.5)
        const h = unit(5, 2), s = SLOT(slot); down(1, ...s); frame(); frame(); up(1); run(2.2); if (h - unit(5, 2) > 3) n++ }
      hits.push(`${NAMES[c]} ${'QWER'[slot]} ${n} of 6`) }
    console.log('  taps at a foe who walks across: ' + hits.join(', '))
  },
  // ---------------------------------------------------------------- the small buttons, the world and the map
  touch() {
    console.log('Small buttons, the world, the map')
    const tap = (n, p) => { down(n, ...p); frame(); frame(); up(n); frame(); frame() }
    const feet = i => [x.spy(game, i, 4) / S, x.spy(game, i, 5) / S]
    x.begin(game, 0, 0, 5); for (let i = 0; i < 30; i++) frame()
    const plus = [0, 1, 2, 3].map(k => spot(ID.ID_PLUS + k))
    expect(plus.slice(0, 3).every(p => p[0] > 0) && plus[3][0] < 0, 'at the start the first three abilities offer a rank, the fourth does not')
    tap(1, plus[1]); run(.3); expect(me(31) > 0 && [0, 1, 2, 3].every(k => spot(ID.ID_PLUS + k)[0] < 0), 'a tap on a plus learns the ability and the pluses go')
    const g0 = me(13), buy = spot(ID.ID_THUMB + ID.B_BUY); expect(buy[0] > 0, 'at the spring one button buys what is advised'); tap(1, buy); run(.3); expect(me(13) < g0 - 100, `it costs ${(g0 - me(13)).toFixed()} gold and one tap`)
    begin(0); away([5]); put(0, 0, 0); put(5, 4.5, -1); x.arrange(game, 3, 5, 9, 0); run(.6)
    let h = unit(5, 2); down(1, ...feet(5)); frame(); frame(); up(1); run(1.6); expect(unit(5, 2) < h, `a tap on a foe strikes it (-${(h - unit(5, 2)).toFixed()})`)
    put(5, 50, -50); run(.6); let p = at(0); const q = feet(0); tap(1, [q[0] + 110, q[1] - 60]); run(1.5); expect(apart(p, at(0)) > 2 && at(0)[0] > p[0], `a tap on the ground walks there (${apart(p, at(0)).toFixed(1)} units)`)
    run(1); p = at(0); const c = feet(0); down(1, 560, 120); frame(); for (let i = 1; i <= 12; i++) { move(1, 560 - i * 8, 120 + i * 4); frame() } run(.3); const seen = feet(0)
    up(1); run(1); expect(apart(c, seen) > 60 && apart(p, at(0)) < .1, `drawing the world looks about (the champion shifts by ${apart(c, seen).toFixed()} points) and gives no order`); expect(apart(c, feet(0)) < 12, 'lifted, one sees the champion again')
    const tall = () => x.spy(game, 0, 5) - x.spy(game, 0, 7), t0 = tall()
    down(1, 430, 110); down(2, 480, 110); frame(); for (let i = 1; i <= 20; i++) { move(1, 430 - i * 3, 110); move(2, 480 + i * 3, 110); frame() } up(1); up(2); run(.8); const t1 = tall()
    down(1, 370, 110); down(2, 540, 110); frame(); for (let i = 1; i <= 30; i++) { move(1, 370 + i * 2.5, 110); move(2, 540 - i * 2.5, 110); frame() } up(1); up(2); run(.8); const t2 = tall()
    expect(t1 > t0 * 1.1 && t2 < t1 * .85, `two fingers apart come nearer, together go further: ${t0.toFixed()}, ${t1.toFixed()}, ${t2.toFixed()} pixels tall`)
    const m = spot(ID.ID_MAP), f0 = feet(0); p = at(0); down(1, m[0] + 40, m[1] - 40); run(.4); const s2 = feet(0); up(1); run(.8); expect(m[0] > 0 && apart(p, at(0)) < .1 && !(apart(f0, s2) < 100) && apart(f0, feet(0)) < 12, 'a finger on the map looks there, lifted one is back, and nobody walks')
    put(0, -20, 22); run(.5); tap(1, spot(ID.ID_THUMB + ID.B_HOME)); run(1); p = at(0); down(0, ...REST); frame(); stick(0); run(.3); up(0); run(.2); expect(apart(p, at(0)) > .5, 'the way home is called off by the stick')
    tap(1, spot(ID.ID_THUMB + ID.B_HOME)); run(9.5); expect(Math.hypot(at(0)[0] + 53, at(0)[1] - 53) < 9, `home at the spring after one tap (${at(0).map(v => v.toFixed())})`)
    begin(0); away(); put(0, 0, 0); run(.3); x.moment(game, 0, 0, 0); for (let i = 0; i < 20; i++) frame()
    const o = () => { const n = x.ordered(game, -1, 0); return n }
    const last = () => { let a = []; for (let i = 0; i < 8; i++) a.push([x.ordered(game, i, 0), x.ordered(game, i, 1)]); return a }
    o(); const pg = spot(ID.ID_THUMB + ID.B_PING); down(1, ...pg); run(.3); move(1, pg[0] + 40, pg[1]); run(.2); up(1); frame(); frame(); const w = last(); expect(w.some(a => a[0] === O.O_PING && a[1] === 2), 'drawn to the right the ping says "on my way"')
    o(); tap(1, pg); down(1, 480, 90); frame(); up(1); frame(); frame(); const v = last(); expect(v.some(a => a[0] === O.O_PING) && !v.some(a => a[0] === O.O_MOVE || a[0] === O.O_HIT), 'tapped, the next touch of the world is a ping and no walk'); o()
  },
  // ---------------------------------------------------------------- fingers that get lost
  lost() {
    console.log('Fingers that get lost')
    begin(0); away([5]); put(0, 0, 0); put(5, 5, 0); run(.1)
    const cast = () => me(20) > 0, again = () => { x.arrange(game, 2, 0, 3, 0); put(0, 0, 0); put(5, 5, 0); lift(); run(.1) }
    let s = SLOT(0)
    down(1, ...s); frame(); for (let i = 0; i < 8; i++) { move(1, s[0] - i * 7, s[1] - i * 4); frame() }
    events.push([7, 0, 0, 0]); fingers[1].on = false; run(.4); expect(!cast(), 'the page goes away while one aims: nothing is cast')
    again(); s = SLOT(0); down(1, ...s); frame(); for (let i = 0; i < 8; i++) { move(1, s[0] - i * 7, s[1] - i * 4); frame() }
    const cross = [844 - 47 - 252, 390 - 21 - 226]; move(1, ...cross); run(.1); up(1); run(.4); expect(!cast(), 'lifted on the cross: nothing is cast')
    again(); s = SLOT(0); down(1, ...s); frame(); for (let i = 0; i < 8; i++) { move(1, s[0] - i * 7, s[1] - i * 4); frame() }
    move(1, ...s); run(.2); up(1); run(.4); expect(!cast(), 'drawn and back into the middle: nothing is cast')
    again(); s = SLOT(0); down(1, ...s); run(2); up(1); run(.4); expect(!cast(), 'held for its words alone: nothing is cast')
    again(); s = SLOT(0); down(1, ...s); frame(); move(1, s[0] - 40, s[1]); up(1); run(.4); expect(cast(), 'a flick of two pictures is an aim')
    again(); s = SLOT(0); down(1, ...s); up(1); run(.4); expect(cast(), 'down and up in one picture is a tap')
    again(); down(0, ...REST); frame(); stick(0); run(.2); s = SLOT(0); down(1, ...s); down(2, 420, 200); frame(); move(1, s[0] - 40, s[1] - 10); move(2, 400, 190); run(.2); up(2); run(.1); up(1); const p = at(0); run(.4)
    expect(cast() && at(0)[0] > p[0] + .4, 'a third finger disturbs neither the walk nor the aim')
    stick(0); fingers[0].on = false; events.push([7, 0, 0, 0]); run(.1); const q = at(0); run(.5); expect(apart(q, at(0)) < .05, 'the page goes away while one walks: one stands')
    // struck down by a Spire while both thumbs are at work
    again(); let spire = 10; while (!(unit(spire, 3) === 4 && unit(spire, 4) === 1 && unit(spire, 2) > 0)) spire++
    const z = at(spire); put(0, z[0] - 3.5, z[1] + 3.5); run(.3); x.arrange(game, 1, 0, .01, 0)
    s = SLOT(0); down(0, ...REST); down(1, ...s); frame(); stick(0, 12); move(1, s[0] - 40, s[1]); let long = 0; while (me(2) > 0 && long < 10) { run(.1); long += .1 }
    expect(me(2) <= 0, `falls after ${long.toFixed(1)} s with a thumb on the stick and one on an aim`); const w0 = me(14); up(1); run(.3); expect(!cast() && me(14) === w0, 'the aim comes to nothing')
    up(0); run(.2); x.rush(game, 40); run(.5); const r = at(0); down(0, ...REST); frame(); stick(0); run(.6); up(0); run(.1); expect(me(2) > 0 && apart(r, at(0)) > 1, 'back again, the stick walks as before')
    again(); down(0, ...REST); frame(); stick(Math.PI); run(.3); s = spot(ID.ID_GEAR); down(1, ...s); frame(); frame(); up(1); run(.3); const u0 = at(0); run(.5); expect(apart(u0, at(0)) < .05, 'the menu opens while one walks: one stands')
    up(0); run(.2); events.push([1, 27, 0, 0]); frame(); events.push([2, 27, 0, 0]); run(.3)
    again(); down(0, ...REST); frame(); stick(0); run(.3); s = spot(ID.ID_GOLD); down(1, ...s); frame(); up(1); run(.2); expect(x.page(game) === 1, 'the gold opens the shop')
    const v0 = at(0); run(.4); expect(apart(v0, at(0)) > .8, 'and a thumb that was walking walks on'); up(0); run(.1); const v1 = at(0); run(.3); expect(apart(v1, at(0)) < .05, 'until it is lifted')
  },
}
const want = process.argv.slice(2).filter(a => parts[a])
for (const p of want.length ? want : Object.keys(parts)) parts[p]()
console.log(failed ? `${failed} WRONG` : 'all as meant')
process.exit(failed ? 1 : 0)
