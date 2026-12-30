// Plays with the built game without a browser: presses keys and buttons and looks at the orders that come out. About two seconds.
//   tools/build.sh && node tools/hands.mjs
import fs from 'node:fs'
import path from 'node:path'
process.chdir(path.join(path.dirname(new URL(import.meta.url).pathname), '..'))
const {instance:{exports:x}} = await WebAssembly.instantiate(fs.readFileSync('build/play.wasm'))
const alloc = n => x.__slime_bump_alloc(n, 16)
const slice = (n, T) => { const at = alloc(n * 4); return {at, n, get data() { return new T(x.memory.buffer, at, n) }} }
const game = alloc(JSON.parse(fs.readFileSync('build/game.json', 'utf8')).cpu_size_bytes + (4 << 20))
const keys = slice(1024, Float32Array), kept = slice(16, Uint32Array), post = slice(16, Uint32Array)
x.boot(game, kept.at, 0, 7)
const [W, H] = [1280, 720]
let at = [640, 360], held = 0, failed = 0
function frame(events = [], dt = 1 / 60) {
  const k = keys.data
  k.set([dt, W, H, 1, at[0], at[1], held, 1, 1, 7, 0, 0, 0, 0, 0, events.length])
  events.forEach((e, i) => k.set([e[0], e[1], at[0], at[1]], 16 + i * 4))
  x.frame(game, keys.at, keys.n, post.at, 0)
}
const down = c => [1, typeof c === 'string' ? c.charCodeAt(0) : c], up = c => [2, typeof c === 'string' ? c.charCodeAt(0) : c]
const go = (px, py) => { at = [px, py]; frame(); frame() }
const press = b => { held |= [1, 4, 2][b]; frame([[3, b]]); held &= ~[1, 4, 2][b]; frame([[4, b]]) }
function orders() { const all = []; for (let i = 0; i < 48; i++) all.push([0, 1, 2, 3, 4].map(p => x.ordered(game, i, p))); return all.slice(0, x.ordered(game, -1, 0)) }
function expect(what, test) { const got = orders(); if (test(got)) return console.log('ok  ', what); failed++; console.log('FAIL', what, JSON.stringify(got)) }
const [MOVE, HIT, PROWL, STOP, CAST, RANK, BUY, SELL, USE, SIGIL, PING, HOME] = ['O_MOVE', 'O_HIT', 'O_PROWL', 'O_STOP', 'O_CAST', 'O_RANK', 'O_BUY', 'O_SELL', 'O_USE', 'O_SIGIL', 'O_PING', 'O_HOME']
  .map(n => +fs.readFileSync('packages/sim/src/types.slime', 'utf8').match(new RegExp(`pub const ${n}: i32 = (\\d+)`))[1])
const only = (kind, a) => o => o.length === 1 && o[0][0] === kind && (a === undefined || o[0][1] === a)
const moment = (mood, champ = 0) => { x.moment(game, 0, champ, mood); go(640, 200); frame([], 0.5); frame([], 0.5); orders() }

moment(0)
go(500, 480); press(2); expect('right button walks', only(MOVE))
go(946, 140); press(2); expect('right button on a foe attacks it', o => only(HIT)(o) && o[0][2] === 5)
go(500, 480)
frame([down('Q')]); expect('a held key only shows the reach', o => o.length === 0)
frame([up('Q')]); expect('letting go casts', only(CAST, 0))
frame([down('W')]); frame([up('W')]); expect('what still rests is not cast', o => o.length === 0)
frame([down('A')]); press(0); expect('A and a click walk and attack', only(PROWL))
frame([down('S')]); frame([up('S')]); expect('S stops', only(STOP))
frame([down('B')]); frame([up('B')]); expect('B goes home', only(HOME))
frame([down('E')]); press(2); frame([up('E')]); expect('the right button lets go of an aimed ability', only(MOVE))
frame([down('G')]); go(570, 480); frame([up('G')]); expect('G and a pull to the right: on my way', only(PING, 2))
frame([down(18)]); press(0); frame([up(18)]); expect('Alt and a click ping', only(PING, 0))
frame([down('6')]); frame([up('6')]); expect('6 uses the fifth relic', only(USE, 4))
go(1130, 640); press(2); expect('right button on the map walks there', o => only(MOVE)(o) && o[0][3] < 0 && o[0][4] > 0)
go(895, 632); press(0); expect('a click on the glass is no order to the world', o => o.length === 0)
const cell = slot => go(x.spot_at(game, 1000 + slot, 0), x.spot_at(game, 1000 + slot, 1))
cell(0); press(0); go(640, 200); expect('a click on an ability waits for a place', o => o.length === 0)
press(0); expect('and goes off where the next click is', only(CAST, 0))
cell(0); press(0); go(640, 200); press(2); orders(); press(0); expect('the right button lets go of it', o => o.length === 0)
frame([down('Q')]); frame([[7, 0]]); frame([up('Q')]); expect('a held key casts nothing when the window goes away', o => o.length === 0)
moment(4)
frame([down(16), down('E')]); frame([up('E'), up(16)]); expect('Shift and E raise its rank', only(RANK, 2))
go(566, 596); press(0); expect('the stone with the plus raises W', only(RANK, 1))
moment(3)
frame([], 0.5); frame([], 0.5); frame([], 0.5)
frame([down('9')]); frame([up('9')]); expect('9 takes the second sigil', only(SIGIL, 1))
go(460, 470); press(0); expect('a click takes the first sigil', only(SIGIL, 0))
moment(5)
frame([down('P')]); frame([up('P')]); frame([], 0.5)
go(424, 280); press(2); expect('right button buys a draught', only(BUY, 4))
frame([down(27)]); frame([up(27)])
if (x.page(game) !== 0) { failed++; console.log('FAIL Esc closes the shop') } else console.log('ok   Esc closes the shop')

// ---- the same over the shoulder of one's champion
/// The hand moves by this much while the pointer is caught, over `n` pictures.
const turn = (dx, dy, n = 1) => { for (let i = 0; i < n; i++) { keys.data.set([dx, dy, 1], 922); frame() } keys.data.set([0, 0, 1], 922) }
const tapped = k => { frame([down(k)]); frame([up(k)]) }
const me = p => x.probe(game, 0, p), way = o => [o[3] - me(0), o[4] - me(1)]
const heading = v => Math.atan2(v[0], v[1]), apart = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))
const walks = key => { frame([down(key)]); for (let i = 0; i < 6; i++) frame(); const o = orders().filter(o => o[0] === MOVE); frame([up(key)]); frame(); orders(); return o.length ? heading(way(o.at(-1))) : NaN }
const says = (what, good, more = '') => { if (!good) failed++; console.log(good ? 'ok  ' : 'FAIL', what, good ? '' : more) }
moment(0)
keys.data.set([0, 0, 1], 922); tapped('V'); for (let i = 0; i < 90; i++) frame(); orders()
const on = walks('W'), back = walks('S'), left = walks('A'), right = walks('D')
says('over the shoulder: W walks on, S back, A and D aside', apart(back, on + Math.PI) < .5 && apart(left, on + Math.PI / 2) < .5 && apart(right, on - Math.PI / 2) < .5, [on, back, left, right])
turn(120, 0, 8); for (let i = 0; i < 20; i++) frame()
const after = walks('W')
says('the hand to the right turns the view to the right, and W goes there', Math.sin(on - after) > .1, [on, after])
turn(-120, 0, 8); orders()
tapped('Q'); { const o = orders(); says('Q casts at the cross', o.length === 1 && o[0][0] === CAST && o[0][1] === 0 && apart(heading(way(o[0])), on) < .6, JSON.stringify(o)) }
moment(0); for (let i = 0; i < 60; i++) frame(); orders()          // a new match, but the view stays as it was
says('the view stays from one match to the next', !isNaN(walks('W')))
press(0); { const o = orders(); says('the left button never walks blindly: it attacks or does nothing', o.every(o => o[0] === HIT || o[0] === PROWL || o[0] === STOP), JSON.stringify(o)) }
tapped('V'); keys.data.set([0, 0, 0], 922); for (let i = 0; i < 90; i++) frame(); orders()
go(500, 480); press(2); expect('V again, and the right button walks as before', only(MOVE))

// how much the fullest picture takes, and whether pictures leave anything behind
moment(0)
x.uproar(game, 0); frame([down(9)]); frame([], 0.4); const board = x.leaves(game); frame([up(9)]); frame([down('P')]); frame([], 0.4)
console.log('leaves: scores', board, ' shop', x.leaves(game), ' room for 9000')
frame([up('P'), down('P')]); frame([up('P')])
const before = alloc(16), t = performance.now()
for (let i = 0; i < 2000; i++) frame()
console.log('ms a picture (world and glass, on the processor)', ((performance.now() - t) / 2000).toFixed(2), ' memory grew by', alloc(16) - before - 16, 'bytes in 2000 pictures')
process.exit(failed ? 1 : 0)
