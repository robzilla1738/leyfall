// Plays the built game with fingers, without a browser, and says what came of it: walks by the stick along rock and down a lane, fells runelings
// with the attack button, casts every ability of all ten by a tap and by drawing, presses the rest, and loses fingers in every way there is. About a minute.
//   tools/build.sh && node tools/fingers.mjs [walk|lane|kite|cast|crowd|touch|lost]
//   node tools/fingers.mjs match [champs=0,3] [draws=1,2] [skill=2] [bots=1]     whole matches, half a minute each; bots=1 lets the bot in one's place play them too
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
const NAMES = ['Kessa', 'Mossgar', 'Ysmere', 'Veyra', 'Kindle', 'Thimble', 'Azhur', 'Tock', 'Halvard', 'Oolo', 'Solenne', 'Vanda', 'Murmur']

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

// ---------------------------------------------------------------- a person who plays whole matches with two thumbs
// Sees what stood there 0.3 seconds ago, presses some points beside the middle of a button, points the stick some degrees off, and knows only the stick, the attack and taps
// on abilities (one in four is drawn). The bot of the same strength plays the same draws in the same place, so the two can be held against each other.
const gauss = dice => Math.sqrt(-2 * Math.log(dice() + 1e-9)) * Math.cos(Math.PI * 2 * dice())
const lcg = seed => () => (seed = seed * 48271 % 2147483647) / 2147483647
const [CHAMP, MINION, BEAST, TOWER, WELL] = [1, 2, 3, 4, 5]
const SPRING = [-54, 54], ROADS = [[[-45.5, 38], [-45.5, 0], [-45.5, -36], [-36, -45.5], [38, -45.5], [46, -46]], [[-38, 38], [-20, 20], [0, 0], [20, -20], [38, -38], [46, -46]], [[-38, 45.5], [0, 45.5], [36, 45.5], [45.5, 36], [45.5, -38], [46, -46]]]
const LANE_OF = [2, 0, 1, 1, 0, 2, 1, 0, 0, 2]       // Kessa low, Mossgar top, ...
let grid = null
const STONES = [[-43, -12], [-13.5, 10.5], [12, 43], [-43, 17], [-28, 25.5], [-17, 43], [-44, 38.5], [-38.5, 44]].flatMap(p => [p, [-p[0], -p[1]]])
/// Where one can stand, read out of the rules' own memory: 240 by 240 cells of half a unit, the only long run of zeros and ones.
function land() { const from = 16262156 >> 2, all = new Int32Array(x.memory.buffer, game + (from << 2), 500000)
  for (let i = 0, n = 0; i < all.length; i++) { if (all[i] === 0 || all[i] === 1) n++; else n = 0
    if (n >= 57600 && all[i + 1] !== 0 && all[i + 1] !== 1) { const g = all.slice(i - 57599, i + 1), out = new Uint8Array(57600)
      for (let y = 1; y < 239; y++) for (let q = 1; q < 239; q++) { let ok = STONES.every(p => Math.hypot(q / 2 - 59.75 - p[0], y / 2 - 59.75 - p[1]) > 1.7) ? 1 : 0; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) ok &= g[(y + b) * 240 + q + a]; out[y * 240 + q] = ok }
      return out } } }
const cell = p => Math.max(0, Math.min(239, Math.floor((p[1] + 60) * 2))) * 240 + Math.max(0, Math.min(239, Math.floor((p[0] + 60) * 2)))
const flows = new Map()
/// How far every cell is from `to` on foot.
function flow(to) { const key = Math.round(to[0]) + '/' + Math.round(to[1]); if (flows.has(key)) return flows.get(key)
  const far = new Uint16Array(57600).fill(65535), q = new Int32Array(57600); let a = 0, b = 0, c = cell(to)
  if (!grid[c]) { let low = 1e9, best = c; for (let i = 0; i < 57600; i++) if (grid[i]) { const d = (i % 240 - c % 240) ** 2 + (Math.floor(i / 240) - Math.floor(c / 240)) ** 2; if (d < low) low = d, best = i } c = best }
  far[c] = 0; q[b++] = c
  while (a < b) { const i = q[a++]; for (const d of [1, -1, 240, -240]) { const j = i + d; if (j >= 0 && j < 57600 && grid[j] && far[j] === 65535) { far[j] = far[i] + 1; q[b++] = j } } }
  if (flows.size > 400) flows.clear(); flows.set(key, far); return far }
const open = (a, b) => { const d = apart(a, b), n = Math.ceil(d / .4); for (let i = 1; i <= n; i++) if (!grid[cell([a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n])]) return false; return true }
/// Which way to walk from `p` to come to `to`: straight, or toward the furthest place on the way that can be seen.
function toward(p, to) { if (open(p, to)) return [to[0] - p[0], to[1] - p[1]]
  const far = flow(to); let c = cell(p), best = null
  if (far[c] === 65535) { let low = 65535, at = c; for (let b = -4; b <= 4; b++) for (let a = -4; a <= 4; a++) { const j = c + b * 240 + a; if (far[j] < low) low = far[j], at = j } if (low === 65535) return [to[0] - p[0], to[1] - p[1]]; c = at; best = [(c % 240 + .5) / 2 - 60, (Math.floor(c / 240) + .5) / 2 - 60] }
  for (let n = 0; n < 24; n++) { let low = far[c], next = c; for (const d of [1, -1, 240, -240, 241, -241, 239, -239]) if (far[c + d] < low) low = far[c + d], next = c + d
    if (next === c) break; c = next; const q = [(c % 240 + .5) / 2 - 60, (Math.floor(c / 240) + .5) / 2 - 60]; if (best === null || open(p, q)) best = q }
  return best ? [best[0] - p[0], best[1] - p[1]] : [to[0] - p[0], to[1] - p[1]] }

function match(champ, seed, skill, thumbs, log) {
  x.bare(game, 15); x.begin(game, champ, thumbs ? 0 : skill, seed); for (let i = 0; i < 3; i++) frame()
  for (let i = 1; i < 10; i++) x.arrange(game, 5, i, skill, i % 4)
  if (!thumbs) x.arrange(game, 5, 0, skill, 0)
  grid ??= land()
  const w = p => x.probe(game, 0, p), u = (i, p) => x.probe(game, i, p)
  if (!thumbs) { for (let t = 0; t < 2400 && w(61) < 0; t += 5) x.rush(game, 5); return {win:w(61) === 0, secs:w(60), k:w(41), d:w(42), a:w(43), dealt:w(44), taken:w(45), healed:w(46), hits:w(12), gold:w(57), lv:w(40)} }
  const dice = lcg(seed * 977 + champ + 1), look = [], did = {casts:[0, 0, 0, 0], met:[0, 0, 0, 0], odd:[]}, open_casts = []
  let t = 0, stickOn = false, way = null, off = 0, hold = 0, next = 0, tick = -1, rest = 0, busy = [0, 0, 0, 0, 0], want = null, mode = 'walk', press = null, calm = 0, dire = 0, modes = {}, stuckAt = 0
  const lane = ROADS[LANE_OF[champ]]
  const aims = [0, 1, 2, 3].map(k => ({shape:u(k, 80), range:u(k, 81), width:u(k, 82), flags:u(k, 83)}))
  const near = (p, s) => [p[0] + gauss(dice) * s, p[1] + gauss(dice) * s]
  const tapped = (n, p, secs = .09, then) => { if (fingers[n].on || p[0] < 0) return false; down(n, ...near(p, 3.5)); busy[n] = t + secs; if (then) press = {n, then, t0:t}; return true }
  const hands = {0:0}, learnt = new Set()
  const steer = v => { if (!v || Math.hypot(...v) < .15) { if (stickOn) up(0); stickOn = false; way = null; return }
    if (!stickOn) { down(0, ...near(REST, 9)); hands[0] = [fingers[0].x, fingers[0].y]; stickOn = true }
    way = v }
  const strike = b => { if (hold === b) return; if (hold) { up(2); hold = 0; return } if (b) { down(2, ...near(b === 1 ? HIT() : LAST(), 4)); hold = b } }
  while (t < 2400 && w(61) < 0) {
    // ---- what is seen, some time ago
    if (t >= next) { next = t + .12
      const s = {t, me:at(0), hp:u(0, 2) / Math.max(u(0, 48), 1), mana:u(0, 14) / Math.max(u(0, 54), 1), all:[]}
      for (let i = 1; i < 300; i++) { const k = u(i, 3); if (!k || k > 5 || !u(i, 49) && k < 4) continue; const h = u(i, 2); if (h <= 0) continue
        const p = at(i); if (k !== CHAMP && k < TOWER && apart(p, s.me) > 16) { if (k !== MINION || u(i, 4) !== 0) continue }
        s.all.push({i, k, team:u(i, 4), p, hp:h, share:h / Math.max(u(i, 48), 1), form:u(i, 59), reach:u(i, 51), after:u(i, 11), lv:i < 10 ? u(i, 40) : 1}) }
      look.push(s); if (look.length > 6) look.shift()
      const old = look.find(l => l.t >= t - .32) ?? look[0]
      think(old, s) }
    // ---- the hands
    if (stickOn && way) { off += (gauss(dice) * .16 - off) * .08; const a = Math.atan2(way[1] * Math.sin(.9), way[0]) + off, r = 40, q = hands[0]
      const tx = q[0] + Math.cos(a) * r, ty = q[1] + Math.sin(a) * r, f = fingers[0], k = .4; move(0, f.x + (tx - f.x) * k, f.y + (ty - f.y) * k) }
    for (let n = 1; n < 5; n++) if (fingers[n].on && n !== 2 && t >= busy[n]) up(n)
    if (press?.drawn) { const g = press, k = Math.min((t - g.t0) / .16, 1); if (fingers[g.n].on) move(g.n, g.from[0] + g.to[0] * k, g.from[1] + g.to[1] * k) }
    frame(1 / 30); t += 1 / 30
    // ---- what came of it
    if (w(66) !== tick) { tick = w(66); const n = w(67); for (let e = 0; e < n; e++) { const kind = u(e, 70); if (kind === 4 && u(e, 71) === 0) { const s = u(e, 73); if (s >= 0 && s < 4) { did.casts[s]++; open_casts.push({slot:s, t, met:false, foes:foes_now().filter(f => f.d <= aims[s].range + 1.4).length}) } }
        if (kind === 2 && u(e, 71) === 0 && u(e, 72) < 10 && u(e, 72) >= 5) { const s = u(e, 73); for (const c of open_casts) if (c.slot === s && !c.met) { c.met = true; did.met[s]++ } } } 
      while (open_casts.length && t - open_casts[0].t > 3.5) { const c = open_casts.shift(); if (!c.met && c.foes) did.odd.push(`${'QWER'[c.slot]}@${c.t.toFixed()}`) } }
    log?.(t, mode, u, w)
    if (u(0, 47) <= 0) { modes[mode] = (modes[mode] ?? 0) + 1 / 30 }
  }
  fingers.forEach((f, i) => { if (f.on) up(i) }); frame()
  function foes_now() { const m = at(0), o = []; for (let i = 5; i < 10; i++) if (u(i, 49)) o.push({i, d:apart(at(i), m)}); return o }
  function think(s, now) {
    const me = now.me, foes = s.all.filter(v => v.k === CHAMP && v.team === 1), pals = s.all.filter(v => v.k === CHAMP && v.team === 0)
    const waves = s.all.filter(v => v.k === MINION && v.team === 1), ours = s.all.filter(v => v.k === MINION && v.team === 0), stones = s.all.filter(v => (v.k === TOWER || v.k === WELL) && v.team === 1)
    const reach = u(0, 51), far = reach > 3
    if (u(0, 47) > 0) { mode = 'dead'; steer(null); strike(0); ranks(); return }
    ranks()
    const dSpring = apart(me, SPRING), D = v => apart(v.p, me), close = Math.min(99, ...foes.map(D)), nearFoes = foes.filter(v => D(v) < 11), nearPals = pals.filter(v => D(v) < 11)
    const might = v => (.2 + .8 * v.share) * (1 + .12 * v.lv), mine = (.2 + .8 * now.hp) * (1 + .12 * w(40))
    const under = p => stones.find(v => apart(v.p, p) < 8.4), cover = v => ours.filter(m => apart(m.p, v.p) < 7.6).length, over = under(me)
    const bite = .1 / (1 + t / 400)
    let odds = (mine + nearPals.reduce((a, v) => a + might(v), 0) + bite * ours.filter(v => D(v) < 7).length) / (nearFoes.reduce((a, v) => a + might(v), 0) + bite * waves.filter(v => D(v) < 7).length + (over && cover(over) < 2 ? 1.4 : 0) + .05)
    // ---- at the spring
    if (dSpring < 9 && (now.hp < .93 || now.mana < .8 && u(0, 54) > 0 || spot(ID.ID_THUMB + ID.B_BUY)[0] > 0 || spot(ID.ID_OFFER)[0] > 0)) { mode = 'spring'; steer(null); strike(0)
      if (spot(ID.ID_OFFER)[0] > 0 && t > calm) { tapped(1, spot(ID.ID_OFFER + Math.floor(dice() * 3))); calm = t + 1 } else if (spot(ID.ID_THUMB + ID.B_BUY)[0] > 0 && t > calm) { tapped(1, spot(ID.ID_THUMB + ID.B_BUY)); calm = t + .45 }
      if (now.hp > .93 && now.mana > .8 && t - stuckAt > 12) { stuckAt = t } else return }
    const shot = stones.find(v => v.after === 0 && D(v) < 9.7)
    const weak = foes.filter(v => v.share < .3 && D(v) < reach + 3)
    if (now.hp < .28 || odds < .66 && close < 9 || shot && cover(shot) < 2 || odds < .9 && now.hp < .4 && close < 9) dire = t + 1.4
    const stand = foes.length && close < 6 ? foes.reduce((a, b) => D(a) < D(b) ? a : b) : null
    // ---- home
    if (w(55) > 0) { mode = 'home'; if (close > 9) { steer(null); strike(0); return } }
    if ((now.hp < .33 || w(13) > 1500 + t * .6 && now.hp < .75 || w(13) > 2600) && close > 12 && dSpring > 12) { strike(0); mode = 'home'
      if (u(0, 56) > 2.5 && !stones.some(v => D(v) < 10)) { steer(null); if (t > calm) { tapped(1, spot(ID.ID_THUMB + ID.B_HOME)); calm = t + 1.5 } } else steer(toward(me, SPRING))
      return }
    // ---- away
    if (t < dire) { mode = 'away'; strike(0); steer(toward(me, SPRING))
      if (stand && u(0, 56) < 1.5 && t > rest) { const dash = [0, 1, 2].find(k => ready(k) && aims[k].flags & 8)
        if (dash !== undefined && stickOn) { cast(dash); return }
        const stop = [0, 1, 2].find(k => ready(k) && aims[k].flags & 4 && !(aims[k].flags & 8) && D(stand) < Math.max(aims[k].range, aims[k].width) + .3); if (stop !== undefined) { cast(stop); return }
        if (now.hp < .35 && u(0, 25) <= 0 && tapped(3, SLOT(5))) { rest = t + .5; return }
        if (now.hp < .2 && u(0, 24) <= 0 && tapped(3, SLOT(4))) { rest = t + .5; return } }
      return }
    // ---- a friend in need, for those who mend
    if (t > rest && now.mana > .25) for (let k = 0; k < 4; k++) if (ready(k) && aims[k].flags & 2 && pals.some(v => v.share < .55 && D(v) < Math.max(aims[k].range, aims[k].width))) { cast(k); break }
    // ---- fight
    const prey = nearFoes.filter(v => { const st = under(v.p); return !st || cover(st) > 2 || v.share < .18 && now.hp > .5 }).sort((a, b) => a.share * a.hp - b.share * b.hp + (D(a) - D(b)) * 60)[0]
    if (prey && now.hp > .3 && (odds > 1 || prey.share < .3 && odds > .75) && !(t < 100 && w(40) < 2)) { mode = 'fight'; strike(1)
      const d = D(prey), arm = reach + .9
      if (t > rest) for (const k of [3, 0, 1, 2]) if (ready(k) && (aims[k].flags & 1 || aims[k].shape === 0) && d < (aims[k].shape === 0 ? aims[k].width + .3 : aims[k].range + aims[k].width * .5) && (k < 3 || nearFoes.length > 1 || prey.share < .7) && (!(aims[k].flags & 8) || !far || now.hp > .6)) { cast(k, prey); break }
      if (far && close < reach - 1.4 && u(0, 7) > .2) steer(stand && [me[0] - stand.p[0], me[1] - stand.p[1]]); else if (d > arm) steer(toward(me, prey.p)); else if (!far && d > 1.6) steer([prey.p[0] - me[0], prey.p[1] - me[1]]); else steer(null)
      return }
    if (nearFoes.length && now.mana > .45 && now.hp > .35 && t > 45 && t > rest) { const v = nearFoes.sort((a, b) => D(a) - D(b))[0]; for (const k of [0, 1, 2]) if (ready(k) && aims[k].flags & 1 && !(aims[k].flags & 8) && D(v) < (aims[k].shape === 0 ? aims[k].width : aims[k].range) && !under(v.p)) { cast(k, v); break } }
    // ---- the lane, and later together
    const crowd = t > 570 ? pals.filter(v => apart(v.p, SPRING) > 14) : [], mid = crowd.length ? crowd.reduce((a, b) => crowd.filter(v => apart(v.p, a.p) < 12).length >= crowd.filter(v => apart(v.p, b.p) < 12).length ? a : b) : null
    const wave = waves.filter(v => D(v) < 11).sort((a, b) => D(a) - D(b)), stone = stones.filter(v => D(v) < 12 && cover(v) >= 2).sort((a, b) => D(a) - D(b))[0]
    if (wave.length && !(mid && apart(mid.p, me) > 14)) { mode = 'wave'; const v = wave.sort((a, b) => D(a) + a.share * 3 - D(b) - b.share * 3)[0], st = under(v.p)
      strike(D(v) < reach + 1.2 ? 2 : 0)
      if (t > rest && now.mana > .7 && wave.length > 3) for (const k of [1, 0, 2]) if (ready(k) && aims[k].flags & 1 && !(aims[k].flags & 8) && D(v) < Math.max(aims[k].range, aims[k].width)) { cast(k); break }
      if (st && cover(st) < 2) { steer(apart(me, st.p) < 9.5 ? [me[0] - st.p[0], me[1] - st.p[1]] : null); return }
      if (D(v) > reach + .6) steer(toward(me, v.p)); else if (stand && far && close < 5) steer([me[0] - stand.p[0], me[1] - stand.p[1]]); else steer(null)
      return }
    if (stone) { mode = 'stone'; strike(D(stone) < reach + 2.5 ? 2 : 0); steer(D(stone) > reach + 1.4 ? toward(me, stone.p) : null); return }
    strike(0); mode = 'walk'
    // where the lane is fought over: with the foremost of one's own runelings
    let goal
    if (mid) goal = apart(mid.p, me) > 4 ? mid.p : null; else { const own = ours.filter(m => on_lane(m.p)); const v = own.sort((a, b) => along(b.p) - along(a.p))[0]; goal = v ? (() => { const s = along(v.p) - 2.5; return spot_on(Math.max(s, 20)) })() : spot_on(36) }
    if (goal && stones.some(v => apart(v.p, goal) < 9.5 && cover(v) < 2)) { const v = stones.find(v => apart(v.p, goal) < 9.5), d = apart(me, v.p); goal = d < 10.5 ? null : goal; if (d < 10) { steer([me[0] - v.p[0], me[1] - v.p[1]]); return } }
    steer(goal && apart(goal, me) > 1.5 ? toward(me, goal) : null)
  }
  function on_lane(p) { let low = 99; for (let i = 0; i + 1 < lane.length; i++) low = Math.min(low, seg(p, lane[i], lane[i + 1])[0]); return low < 6 }
  function seg(p, a, b) { const l = apart(a, b), k = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / l / l)); return [apart(p, [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]), k * l] }
  function along(p) { let low = 99, s = 0, best = 0; for (let i = 0; i + 1 < lane.length; i++) { const [d, k] = seg(p, lane[i], lane[i + 1]); if (d < low) low = d, best = s + k; s += apart(lane[i], lane[i + 1]) } return best }
  function spot_on(s) { for (let i = 0; i + 1 < lane.length; i++) { const l = apart(lane[i], lane[i + 1]); if (s <= l) return [lane[i][0] + (lane[i + 1][0] - lane[i][0]) * s / l, lane[i][1] + (lane[i + 1][1] - lane[i][1]) * s / l]; s -= l } return lane.at(-1) }
  function ready(k) { return u(0, 20 + k) <= 0 && u(0, 30 + k) > 0 && spot(ID.ID_SLOT + k)[0] > 0 && rank(k) }
  function rank(k) { return u(0, 30 + k) > 0 }
  function ranks() { if (fingers[1].on || t < calm) return; for (const k of w(40) < 4 ? [0, 2, 1] : [3, 0, 2, 1]) { const p = spot(ID.ID_PLUS + k); if (p[0] > 0 && !(w(40) < 4 && learnt.has(k))) { tapped(1, p); learnt.add(k); calm = t + .5; return } } }
  /// A tap, or one in four times a finger drawn toward `v`.
  function cast(k, v) { const p = SLOT(k); if (fingers[3].on) return
    const m0 = at(0); rest = t + .4
    if (v && dice() < .25 && aims[k].shape !== 0) { if (!tapped(3, p, .30)) return; const d = [v.p[0] - m0[0], (v.p[1] - m0[1]) * Math.sin(.9)], l = Math.max(Math.hypot(...d), .1), a = Math.atan2(d[1], d[0]) + gauss(dice) * .07, r = 10 + 50 * Math.min(1, Math.hypot(v.p[0] - m0[0], v.p[1] - m0[1]) / aims[k].range)
      press = {n:3, drawn:true, t0:t, from:[fingers[3].x, fingers[3].y], to:[Math.cos(a) * r, Math.sin(a) * r]} } else if (tapped(3, p)) press = null }
  return {win:w(61) === 0, secs:w(60), k:w(41), d:w(42), a:w(43), dealt:w(44), taken:w(45), healed:w(46), hits:w(12), gold:w(57), lv:w(40), did, modes}
}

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
      const many = me(6) - n0; { put(0, 0, 0); put(5, champ === 0 ? 4 : 1.2, 0); down(0, ...REST); frame(); stick(Math.PI); const n1 = me(6), s = HIT(); let on = false; for (let i = 0; i < 300; i++) { put(5, at(0)[0] + (champ === 0 ? 4 : 1.2), at(0)[1]); x.arrange(game, 1, 5, 1, 0); if (at(0)[0] < -30) put(0, 0, 0); if (i % 14 === 0) down(1, ...s), on = true; if (i % 14 === 6 && on) up(1), on = false; frame() } if (on) up(1); up(0); run(.1); expect(me(6) - n1 >= many - 1, `${NAMES[champ]}: four taps a second strike as often as holding does (${me(6) - n1} and ${many})`) }
      expect(many >= 3 && walked > 8, `${NAMES[champ]}: ${many} blows, one every ${every.toFixed(2)} s, and ${walked.toFixed(1)} units walked in 5 s`)
    }
  },
  // ---------------------------------------------------------------- all forty, by a tap and drawn
  cast() {
    console.log('Every ability, by a tap and drawn. The foe is held still for these; -N is what the ability took from it (plain attacks do nothing here)')
    const REACH = {Kessa:[9, 7.5, 3.2, 9], Mossgar:[8, 3, 6.5, 5.5], Ysmere:[9.2, 7.5, 6.5, 9], Veyra:[4.6, 2, 4.5, 4.2], Kindle:[4.5, 2, 2, 2], Thimble:[7, 6.5, 5.5, 7], Azhur:[9, 7, 4.5, 9], Tock:[5, 8, 6, 6.5], Halvard:[2.6, 2, 4.6, 6], Oolo:[8, 1.9, 7, 3], Solenne:[8.5, 6, 3.8, 7], Vanda:[2.9, 6.5, 5.2, 6], Murmur:[7.5, 7, 6.5, 16]}
    const FAR = [[6, 5, 1.8, 4], [5, 2, 3, 4], [6, 5, 4, 6], [3, 1.6, 3, 3], [3, 1.8, 1.5, 2], [5, 5, 4, 5], [6, 5, 4, 6], [4.5, 5, 4, 4], [2.4, 1.6, 3.5, 5], [6, 1.7, 5, 2.5], [6, 4, 1.8, 5], [2, 4.5, 4, 2], [5, 2, 4.5, 6]]
    // nobody is hurt by these: a parry, a cloak, a shield for a friend, a fall that only heals or turns blows
    const mild = {Mossgar:[1], Veyra:[1], Thimble:[1], Halvard:[1], Oolo:[3], Solenne:[2], Vanda:[1, 2], Murmur:[1]}
    for (let c = 0; c < NAMES.length; c++) {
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
  // ---------------------------------------------------------------- whom a button means when many are about
  crowd() {
    console.log('Whom a button means in a crowd')
    let small = []
    /// `champ` at the middle of the land, the others far away, eight runelings of the other side to be put somewhere.
    const scene = (champ, foes, mine = 0) => { begin(champ); x.rush(game, 40); run(.1); away(); small = []; let theirs = []
      for (let i = 10; i < 300; i++) if (unit(i, 3) === 2) { if (unit(i, 4) === 1 && small.length < 6) small.push(i); else if (unit(i, 4) === 0 && theirs.length < 3) theirs.push(i); else put(i, -58, -58) }
      put(0, 0, 0); small.forEach((i, k) => put(i, 57 - k, 50)); theirs.forEach((i, k) => put(i, -57 + k, -50)); x.arrange(game, 2, 0, 3, 0)
      foes.forEach(([i, px, py, hp = 1]) => { put(i, px, py); x.arrange(game, 1, i, hp, 0); x.arrange(game, 3, i, 9, 0) }); run(.45); foes.forEach(([i, px, py]) => put(i, px, py)); put(0, 0, 0); frame(); return theirs }
    const line = (...at) => at.forEach((p, k) => { put(small[k], ...p); x.arrange(game, 3, small[k], 9, 0) })
    /// Holds an ability for a moment: whom it is meant for, and how many degrees it goes past `p`.
    const means = (slot, p) => { const s = SLOT(slot); down(1, ...s); run(.12); const to = unit(0, 63), g = [unit(0, 64) - at(0)[0], unit(0, 65) - at(0)[1]], l = Math.hypot(...g); events.push([7, 0, 0, 0]); fingers[1].on = false; frame()
      const off = p ? Math.abs(Math.atan2(g[0] * p[1] - g[1] * p[0], g[0] * p[0] + g[1] * p[1])) * 57.3 : 0; return {to, off, far:l, at:g} }
    const hits = (secs = .5) => { down(1, ...HIT()); run(.09); up(1); let who = -1; run(secs, () => { if (who < 0 && unit(0, 5) === 2) who = unit(0, 11) }); return who }
    scene(0, [[5, 8, 0]]); line([3, .4], [4, -.3], [5, .2]); run(.05); let m = means(0, [8, 0]); expect(m.off < 6, `a champion behind three runelings: Kessa's Q goes at the champion (${m.off.toFixed()} degrees past)`)
    scene(9, [[5, 5.6, 0]]); line([3, .6]); run(.05); down(1, ...SLOT(0)); frame(); frame(); up(1); let h = unit(5, 2); run(2); expect(unit(5, 2) < h, "Oolo's arm goes past a runeling who stands half in the way of a champion")
    scene(9, [[5, 5.6, 0], [6, 0, 5.6]]); line([3, .5], [3, -.5], [3.4, 0]); run(.05); m = means(0, [0, 1]); expect(m.off < 12, `and takes the champion who stands free when the other is behind three (${m.off.toFixed()} degrees)`)
    scene(0, [[5, 3, 0], [6, 0, -4.6, .25]]); m = hits(); expect(m === 6, `two champions in reach, the further one badly hurt: struck is ${m === 6 ? 'that one' : 'the near one'}`)
    scene(0, [[5, 6.4, 0]]); line([3, .5], [2.5, -1]); run(.05); m = hits(); expect(m === 5 || small.includes(m), `a champion one step too far and runelings in reach: struck is ${m === 5 ? 'the champion' : 'a runeling'}`)
    scene(0, [[5, 9.8, 0]]); m = means(0, [1, 0]); expect(m.off < 10, `nobody in reach, a champion not far beyond: the shot goes that way (${m.off.toFixed()} degrees past)`)
    scene(8, [[5, 9.8, 0]]); line([0, 5], [.5, 5], [-.5, 5], [0, 4.6]); run(.05); m = means(3, [1, 0]); expect(m.off < 25, `Halvard's R with four runelings in reach and a champion a step too far: toward the champion (${m.off.toFixed()} degrees past)`)
    scene(5, [[5, 5, 0]]); put(1, -4, 2); x.arrange(game, 1, 1, .3, 0); run(.05); m = means(0); expect(m.to === 1, 'Thimble: a friend nearly gone before a sound foe'); x.arrange(game, 1, 1, .9, 0); run(.05); m = means(0); expect(m.to === 5, 'and the foe while the friend is well')
    scene(5, [[5, 5, 0]]); put(1, -4, 2); put(2, 3, 2); x.arrange(game, 1, 1, .35, 0); x.arrange(game, 1, 2, .35, 0); run(.05); m = means(1); expect(m.to === 2, 'of two friends in need the shield goes to the one a foe stands by')
    // Spires: the attack leads nobody under one
    const spire = [13.5, -10.5]
    const near = (foe) => { const list = foe ? [[5, 13.5, -9]] : []; scene(0, list); put(0, 8.6, -2.6); if (foe) put(5, 11.5, -8.5); run(.1); const p = at(0); down(1, ...HIT()); run(1.6); up(1); run(.2); const d = apart(at(0), spire), was = apart(p, spire); return [was, d] }
    let [a, b] = near(false); expect(b > 8.2, `a Spire near, no runelings by it: the attack held, one stays out of its reach (${a.toFixed(1)} before, ${b.toFixed(1)} after)`)
    ;[a, b] = near(true); expect(b > 8.2, `a champion under it: the same (${a.toFixed(1)} before, ${b.toFixed(1)} after)`)
    // leaps
    const leap = (champ, slot, from, way, hp = 1, foe = null) => { scene(champ, foe ? [[5, ...foe]] : []); put(0, ...from); x.arrange(game, 1, 0, hp, 0); frame(); if (way !== null) { down(0, ...REST); frame(); stick(way); frame(); frame() } const p = at(0); down(1, ...SLOT(slot)); frame(); frame(); up(1); run(.6); if (way !== null) up(0); const q = at(0); run(.1); return [apart(p, q), [q[0] - p[0], q[1] - p[1]]] }
    for (const [c, slot, name] of [[0, 2, 'Kessa E'], [1, 2, 'Mossgar E'], [8, 0, 'Halvard Q'], [3, 2, 'Veyra E'], [0, 4, 'Blink']]) { const got = []
      for (const [from, way] of [[[-25, 32], 1.65], [[19, 19], 2.5], [[30, 24], -.4]]) got.push(leap(c, slot, from, way)[0])
      expect(Math.min(...got) > 1.4, `${name} with the stick held into a rock gets away along it: ${got.map(v => v.toFixed(1)).join(', ')} units`) }
    let v = leap(0, 4, [0, 0], null, .2, [2.5, 0])[1]; expect(v[0] < -2, `Blink without the stick, badly hurt, a foe at the throat: away from there (${v.map(q => q.toFixed(1))})`)
    // the place a line is cast at is that of whom it meets: Tock's sentries fire there
    scene(7, [[5, 5, 0]]); x.moment(game, 0, 7, 0); for (let i = 0; i < 9; i++) frame(); for (let i = 1; i < 10; i++) put(i, i < 5 ? -55 + i : 55 - i, i < 5 ? 55 : -55); put(0, 0, 0); put(5, 5, 0); x.arrange(game, 2, 0, 3, 0); frame(); x.ordered(game, -1, 0)
    down(1, ...SLOT(1)); frame(); frame(); up(1); frame(); m = [x.ordered(game, 0, 0), x.ordered(game, 0, 3)]; expect(m[0] === O.O_CAST && Math.abs(m[1] - 5) < .8, `Tock's shot is cast at the champion, not at the end of its reach (${m[1].toFixed(1)} of 5)`); x.thaw(game)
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
    { put(0, 0, 0); x.arrange(game, 2, 0, 0, 0); run(.3); const p = at(0), gaps = [[90, 78], [84, 118], [150, 112], [104, 190], [4, 4], [150, 60]].map(([a, b]) => [844 - 47 - a, 390 - 21 - b]); for (const g of gaps) { tap(1, g); run(.4) } run(.6); expect(apart(p, at(0)) < .1 && me(24) <= 0, 'taps between the buttons of the right thumb walk nowhere and spend no Blink') }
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
// whole matches take minutes: `match champs=0,3 draws=1,2 skill=2`
if (process.argv[2] === 'match') { const o = Object.fromEntries(process.argv.slice(3).map(a => a.split('='))), list = (v, d) => v ? v.split(',').map(Number) : d
  for (const c of list(o.champs, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9])) for (const seed of list(o.draws, [1, 2])) for (const thumbs of o.bots ? [false, true] : [true]) { const r = match(c, seed, +(o.skill ?? 2), thumbs), n = v => Math.round(v)
    console.log(`${NAMES[c].padEnd(8)} ${seed} ${thumbs ? 'thumbs' : 'bot   '} ${r.win ? 'won ' : 'lost'} ${n(r.secs)} s  ${r.k}/${r.d}/${r.a}  dealt ${n(r.dealt)} taken ${n(r.taken)} healed ${n(r.healed)} hits ${r.hits} gold ${n(r.gold)} level ${r.lv}` + (thumbs ? `  casts ${r.did.casts.map((v, k) => 'QWER'[k] + r.did.met[k] + '/' + v).join(' ')}  ${Object.entries(r.modes).map(([k, v]) => k + ' ' + n(v)).join(' ')}` : '')) }
  process.exit(0) }
for (const p of want.length ? want : Object.keys(parts)) parts[p]()
console.log(failed ? `${failed} WRONG` : 'all as meant')
process.exit(failed ? 1 : 0)
