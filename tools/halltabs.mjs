// Real pages of the built game meet in the Hall: they sign in, get a name, find each other through the queue, choose, play, see how it counted, look again,
// come back after a reload, invite a third, and one deletes everything. The Worker runs in Cloudflare's own runtime on this computer (tools/dev.mjs),
// a stand-in takes Clerk's place (tools/clerkstand.mjs). Every click goes where the page shows what is clicked. Needs Playwright. About four minutes.
//   tools/build.sh && tools/live.sh && WRANGLER=path/to/wrangler node tools/halltabs.mjs [shots]
// REAL=pk_test_... signs in at the real Clerk of that key instead, as ada+clerk_test@example.com and bo+clerk_test@example.com, which must exist there (code
// 424242, no letter is sent). They are made beforehand, because Clerk lets no program sign itself up. Behind a proxy: NODE_USE_ENV_PROXY=1.
// With `shots` the first page is a desktop of 1600 by 900 and the second a phone, and both save pictures as shots/hall-*.png. LOUD=1 shows every message.
import {createRequire} from 'node:module'
import fs from 'node:fs'
import path from 'node:path'
import {clerk} from './clerkstand.mjs'
import {worker} from './dev.mjs'
import {place} from '../cloud/token.mjs'
import {HELD} from './harness.mjs'
const {chromium} = createRequire(import.meta.url)('playwright')
process.chdir(path.join(import.meta.dirname, '..'))
const consts = file => Object.fromEntries([...fs.readFileSync(file, 'utf8').matchAll(/pub const (\w+): i32 = (-?\d+)/g)].map(m => [m[1], +m[2]]))
const ID = {...consts('packages/hud/src/desk.slime'), ...consts('packages/front/src/bits.slime'), ...consts('packages/front/src/badge.slime')}, AT = consts('packages/front/src/state.slime'), O = consts('packages/sim/src/types.slime')
const HALL = consts('packages/net/src/hall.slime')
const [ENTER, ESC] = [13, 27], shots = process.argv.includes('shots'), wait = ms => new Promise(go => setTimeout(go, ms)), began = Date.now()
let bad = 0
const expect = (ok, what, got) => { console.log((ok ? '  ok     ' : '  WRONG  ') + what + (ok || got === undefined ? '' : '   ' + JSON.stringify(got))); if (!ok) bad++; return ok }
const T = {door:0, key:1, signed:2, rating:3, rated:4, online:5, looking:6, seeks:7, souls:8, how:9, was:10, is:11, last:12, asked:13, party:14, best:15, alone:16}

// Three times as fast as life, matches too: more than that and a computer that has other things to do falls behind. The four minutes from which on a match
// counts take eighty seconds.
const PACE = shots ? 1.5 : 3, c = process.env.REAL ? {key:process.env.REAL, stop() {}} : await clerk(), 
  w = await worker({key:c.key, pace:PACE, loud:!!process.env.LOUD, keys:process.env.REAL ? await (await fetch(place(c.key).issuer + '/.well-known/jwks.json')).json() : null})
const browser = await chromium.launch({args:['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  proxy:process.env.REAL && process.env.HTTPS_PROXY ? {server:process.env.HTTPS_PROXY, bypass:'127.0.0.1,localhost'} : undefined})
async function open(name, held) {
  const [w0, h0, S, edges] = held ? HELD[held] : shots ? [1600, 900, 1] : [1280, 720, 1], W = w0 * S, H = h0 * S
  const page = await (await browser.newContext({viewport:{width:W, height:H}})).newPage()
  page.on('pageerror', e => { console.error('page:', e); bad++ })
  // while the Worker is started anew, nobody answers for a moment
  page.on('console', m => { if (m.type() === 'error' && !(process.env.REAL ? /ERR_CONNECTION_REFUSED|ERR_TUNNEL/ : /ERR_CONNECTION_REFUSED/).test(m.text())) { console.error('page:', m.text()); bad++ } })
  if (process.env.LOUD) page.on('websocket', s => { if (/hall$/.test(s.url())) for (const [e, way] of [['framereceived', '<'], ['framesent', '>']]) s.on(e, f => typeof f.payload !== 'string' && console.log('  ' + ((Date.now() - began) / 1000).toFixed(1), way, [...f.payload].slice(0, 14).join(' '))) })
  const load = async () => {
    await page.goto(w.url + '/?harness=1' + (shots ? '' : '&only=none') + (held ? '&touch=1' : ''))
    await page.waitForFunction(() => leyfall.ready || leyfall.error, null, {timeout:240000, polling:100})
    if (held) await page.evaluate(([e, s, w, h]) => { leyfall.hold.look = () => {}; Object.assign(leyfall.hold, {edges:e, w, h, lies:false}) }, [edges, S, w0, h0])
    // the harness stands still by itself: run it without drawing, as fast as the clock, and note what the world adds up to
    await page.evaluate(([w, h, s1]) => { globalThis.sums = {}; let last = performance.now(), tick = 0; const x = leyfall.x, s = leyfall.state
      setInterval(() => { const now = performance.now(); leyfall.travel(x.wants_land(s)); leyfall.frame(Math.min(.1, (now - last) / 1000), w, h, s1, true); last = now
        const t = x.told(s, 5); if (t < tick) sums = {}; tick = t; if (x.told(s, 13)) sums[t] = x.hash_now(s) >>> 0 }, 16) }, [W, H, S])
  }
  await load()
  const p = {
    page, load, held,
    at:() => page.evaluate(() => leyfall.x.at_page(leyfall.state)),
    told:n => page.evaluate(n => leyfall.x.told(leyfall.state, n), n),
    hall:n => page.evaluate(n => leyfall.x.hall_told(leyfall.state, n), n),
    name:() => page.evaluate(() => Array.from({length:16}, (_, i) => leyfall.x.hall_told(leyfall.state, 100 + i)).filter(Boolean).map(c => String.fromCodePoint(c)).join('')),
    give:(...a) => page.evaluate(a => leyfall.x.give(leyfall.state, ...a), a),
    async until(f, what, s = 25) { const end = Date.now() + s * 1000; while (Date.now() < end) { if (await f()) return true; await wait(50) } return expect(false, what, await page.evaluate(() => Array.from({length:19}, (_, i) => leyfall.x.hall_told(leyfall.state, i)))) },
    async click(id, what) {
      let x = -1, y = -1
      for (let i = 0; i < 60 && x < 0; i++) { [x, y] = await page.evaluate(id => [0, 1].map(a => leyfall.x.spot_at(leyfall.state, id, a)), id); if (x < 0) await wait(50) }
      if (x < 0) return expect(false, 'there is something to click: ' + what)
      if (held) for (const down of [true, false]) {
        await page.evaluate(([x, y, down]) => { const {hand} = leyfall, f = hand.fingers[4]; f.x = x; f.y = y; f.id = down ? 4 : -1; if (down) hand.lead ??= 4; hand.put(down ? 8 : 9, 4, x, y)
          if (hand.lead === 4) { Object.assign(hand.at, {x, y, buttons:down ? 1 : 0, inside:down ? 1 : 0}); if (!down) hand.lead = undefined } }, [x, y, down])
        await wait(120) } else {
        await page.evaluate(([x, y]) => { Object.assign(leyfall.hand.at, {x, y, inside:1}) }, [x, y])
        await wait(60)
        for (const kind of [3, 4]) { await page.evaluate(k => leyfall.hand.put(k, 0), kind); await wait(60) } }
      await wait(120)
    },
    async type(text) { await page.evaluate(t => { for (const c of t) leyfall.hand.put(6, c.codePointAt(0)) }, text); await wait(80) },
    async shot(what) { if (!shots) return
      const url = await page.evaluate(([w, h, s]) => { leyfall.frame(0, w, h, s); return document.getElementById('view').toDataURL('image/png') }, [W, H, S])
      fs.mkdirSync('shots', {recursive:true}); fs.writeFileSync(`shots/hall-${what}-${name}.png`, Buffer.from(url.slice(22), 'base64')) },
    async key(k) { await page.evaluate(k => { leyfall.hand.put(1, k); leyfall.hand.put(2, k) }, k); await wait(80) },
  }
  return p
}
const enter = async (p, who, name) => {
  await p.click(ID.ID_HALL + 11, 'Sign in')
  await p.page.waitForSelector(process.env.REAL ? '.cl-modalContent input[name=identifier]' : '#stand-in-who', {timeout:40000})
  expect(await p.page.evaluate(() => leyfall.hall.open()), 'while the window is open the game takes no keys')
  if (process.env.REAL) { await wait(1200); await p.page.screenshot({path:`shots/clerk-1-${who}.png`})
    await p.page.fill('.cl-modalContent input[name=identifier]', `${who}+clerk_test@example.com`)
    await p.page.click('.cl-formButtonPrimary')
    await p.page.waitForSelector('.cl-otpCodeFieldInput, .cl-otpCodeFieldInputs, input[autocomplete="one-time-code"]', {timeout:20000}); await wait(1200)
    await p.page.screenshot({path:`shots/clerk-2-${who}.png`})
    await p.page.keyboard.type('424242', {delay:90}) }
  else { await p.page.fill('#stand-in-who', who); await p.page.getByText('Go').click() }
  await p.until(async () => await p.hall(T.signed) === 1, `${who} is signed in`)
  // a new account asks what the others should call it
  await p.until(async () => await p.page.evaluate(id => leyfall.x.spot_at(leyfall.state, id, 0), ID.ID_HALL + 41) > 0, 'a new account asks for a name')
  // on a phone the keyboard comes only when one touches the line
  if (p.held) await p.click(ID.ID_HALL + 40, 'the line for the name')
  for (let i = 0; i < 16; i++) await p.key(8)
  await p.type(name)
  if (p.held) await p.click(ID.ID_HALL + 41, 'That is me'); else await p.key(ENTER)
  await p.until(async () => await p.name() === name, `${who} is called ${name}`)
}
try {
  console.log('Signing in')
  const one = await open('one'), two = await open('two', shots && 'phone')
  for (const p of [one, two]) await p.until(async () => await p.hall(T.door) === HALL.DOOR_OPEN && await p.at() === AT.AT_TITLE, 'the hall is open')
  expect(await one.hall(T.signed) === 0 && await one.page.evaluate(() => !globalThis.Clerk), 'nobody is signed in, and nothing of Clerk was loaded')
  for (const p of [one, two]) await p.shot('title-guest')
  await enter(one, 'ada', 'Ada Lark')
  await enter(two, 'bo', 'Bo Fern')
  await one.until(async () => await one.hall(T.online) === 2, 'both are counted')
  expect(await one.at() === AT.AT_TITLE && await one.hall(T.rating) === 1000, 'and back at the title, with a rating of 1000')

  console.log('Finding each other')
  await one.click(ID.ID_TITLE + 5, 'Find a match')
  expect(await one.at() === AT.AT_SEEK, 'the page for finding a match')
  await one.click(ID.ID_SEEK + 1, 'the Cinder Crown')
  await one.click(ID.ID_SEEK + 5, 'the large button')
  await one.until(async () => await one.hall(T.seeks) === 1, 'the first one looks')
  await one.until(async () => await one.hall(T.alone) === 1, 'after thirty seconds alone the page says so', process.env.REAL ? 45 : 20)      // with a real Clerk the Hall keeps to real time
  await two.click(ID.ID_TITLE + 5, 'Find a match')
  await two.click(ID.ID_SEEK + 5, 'the large button')
  for (const p of [one, two]) await p.until(async () => await p.at() === AT.AT_FOUND, 'the faces of both sides')
  for (const p of [one, two]) await p.shot('found')
  for (const p of [one, two]) await p.until(async () => await p.at() === AT.AT_CHOOSE, 'then one chooses')
  const seats = [await one.told(3), await two.told(3)]
  expect(await one.told(2) === await two.told(2) && seats[0] >= 0 && seats[1] >= 0 && seats[0] / 5 >> 0 !== seats[1] / 5 >> 0, 'in one room, on two sides', seats)
  await one.click(ID.ID_CHOOSE + 3, 'a champion'); await two.click(ID.ID_CHOOSE + 11, 'another')
  for (const p of [one, two]) await p.shot('choose')
  await one.click(ID.ID_CARD + 11, 'Ready'); await two.click(ID.ID_CARD + 11, 'Ready')
  for (const p of [one, two]) await p.until(async () => await p.told(5) > 60, 'the match runs', 20)
  const land = p => p.page.evaluate(() => leyfall.x.wants_land(leyfall.state))
  expect(await land(one) === 1 && await land(two) === 1, 'in the land that the first one wished for')
  await one.give(O.O_MOVE, 0, -1, 40, 50); await two.give(O.O_MOVE, 0, -1, 60, 30)
  // a slow computer does not draw every tick: wait until both have looked at the same hundred
  let a = {}, b = {}, both = []
  for (let i = 0; i < 60 && both.length < 100; i++) { await wait(1000); [a, b] = await Promise.all([one, two].map(p => p.page.evaluate(() => sums))); both = Object.keys(a).filter(t => t in b) }
  expect(both.length >= 100 && both.every(t => a[t] === b[t]), `both see the same world: ${both.length} ticks compared, ${both.filter(t => a[t] !== b[t]).length} differ`)

  console.log('How it counted')
  await one.until(async () => await one.told(5) > 4.1 * 60 * 30, 'four minutes of a match', 400)
  console.log('         ticks ' + await one.told(5) + ' and ' + await two.told(5) + ', a match of ' + PACE + ' times the speed')
  await one.give(O.O_GIVE_UP, 1, -1, 0, 0)
  for (const p of [one, two]) await p.until(async () => await p.at() === AT.AT_RESULT, 'the results', 20)
  for (const p of [one, two]) await p.until(async () => await p.hall(T.how) >= 0, 'the hall has added it up')
  if (shots) await wait(2500)
  for (const p of [one, two]) await p.shot('results')
  const down = [await one.hall(T.was), await one.hall(T.is), await one.hall(T.how)], up = [await two.hall(T.was), await two.hall(T.is), await two.hall(T.how)]
  expect(down[2] === 0 && up[2] === 0 && down[1] === 984 && up[1] === 1016, `one side goes from ${down[0]} to ${down[1]}, the other from ${up[0]} to ${up[1]}`, [down, up])
  await one.click(ID.ID_RESULT + 1, 'Find another')
  await one.until(async () => await one.at() === AT.AT_SEEK && await one.hall(T.seeks) === 1, 'Find another looks at once')
  await one.click(ID.ID_SEEK + 6, 'Cancel')
  await one.until(async () => await one.hall(T.seeks) === 0, 'Cancel ends it')
  await two.click(ID.ID_RESULT + 2, 'Back to the title')
  await two.until(async () => await two.at() === AT.AT_TITLE, 'the other goes back to the title')
  await one.click(ID.ID_HALL + 3, 'You')
  await one.until(async () => await one.hall(T.last) === 1, 'the match is in the book')

  console.log('Coming back')
  await one.load()
  await one.until(async () => await one.hall(T.signed) === 1 && await one.name() === 'Ada Lark' && await one.hall(T.rating) === 984 && await one.hall(T.rated) === 1, 'after a reload one is still signed in, with name and rating', 40)
  await w.again()
  await one.until(async () => await one.hall(T.door) === HALL.DOOR_SHUT, 'the hall is closed for a moment', 20)
  await one.until(async () => await one.hall(T.door) === HALL.DOOR_OPEN && await one.hall(T.rating) === 984, 'and open again by itself, with everything it knew', 40)
  await two.until(async () => await two.hall(T.door) === HALL.DOOR_OPEN && await two.hall(T.signed) === 1, 'for the other too', 40)

  console.log('Friends')
  await two.click(ID.ID_HALL + 12, 'how many are online')
  await two.until(async () => await two.at() === AT.AT_PLAYERS && await two.hall(T.souls) === 1, 'the other is in the list')
  await two.click(ID.ID_SOUL + 1, 'Invite')
  await one.until(async () => await one.hall(T.asked) === 1, 'an invitation comes')
  await one.shot('asked')
  await one.click(ID.ID_HALL + 30, 'Accept')
  for (const p of [one, two]) await p.until(async () => await p.hall(T.party) === 2, 'a party of two')
  // a guest comes in by the same door and plays against them
  const three = await open('three')
  await three.until(async () => await three.hall(T.door) === HALL.DOOR_OPEN, 'a guest')
  await three.click(ID.ID_TITLE + 5, 'Find a match')
  await three.click(ID.ID_SEEK + 5, 'the large button')
  await three.type('Cy')
  await three.click(ID.ID_HALL + 41, 'That is me')
  await three.until(async () => await three.hall(T.seeks) === 1, 'a guest says a name and looks')
  await two.click(ID.ID_HALL + 1, 'Find a match')
  await two.click(ID.ID_SEEK + 5, 'the large button')
  for (const p of [one, two, three]) await p.until(async () => await p.at() === AT.AT_CHOOSE, 'all three choose')
  const three_seats = []; for (const p of [one, two, three]) three_seats.push(await p.told(3) / 5 >> 0)
  expect(three_seats[0] === three_seats[1] && three_seats[2] !== three_seats[0], 'friends stay on one side', three_seats)
  await three.page.close()

  console.log('Deleting everything')
  for (const p of [one]) { await p.key(ESC); await p.key(ESC) }
  await one.until(async () => { if (await one.at() !== AT.AT_TITLE) await one.key(ESC); return await one.at() === AT.AT_TITLE }, 'out of the room')
  await one.click(ID.ID_HALL + 10, 'one\'s own corner')
  await one.click(ID.ID_YOU + 6, 'Delete everything')
  await one.click(ID.ID_YOU + 9, 'Yes, delete it all')
  await one.until(async () => await one.hall(T.signed) === 0, 'the account is gone')
  await one.page.reload()
  await one.load()
  await one.until(async () => await one.hall(T.door) === HALL.DOOR_OPEN, 'the hall is open')
  await wait(1500)
  expect(await one.hall(T.signed) === 0, 'and after a reload one is a guest')
} catch (e) { console.error(e); bad++ } finally { await browser.close(); if (bad) console.log(w.said().slice(-1500)); await w.stop(); await c.stop() }
console.log(`${bad ? bad + ' wrong' : 'All well'}, ${((Date.now() - began) / 1000).toFixed(0)} s`)
process.exit(bad ? 1 : 0)
