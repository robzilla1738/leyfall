// Clicks its way through the pages of the built game as a player would: alone from the title into a match, out of it, into another, to its
// end and again; then two tabs find each other by the five letters, talk, get ready and play, until the one that keeps the room leaves; then the pages of
// the Hall, with a made-up Hall behind them (tools/fakehall.mjs). About two minutes. Needs Playwright.
//   tools/build.sh && node tools/menutest.mjs [shots] [alone] [together] [hall]        only some parts; with `shots` it also saves a picture of every page as shots/menu-*.png
import {createRequire} from 'node:module'
import fs from 'node:fs'
import path from 'node:path'
import {fake, T} from './fakehall.mjs'
const {chromium} = createRequire(import.meta.url)('playwright')
process.chdir(path.join(import.meta.dirname, '..'))
const consts = file => Object.fromEntries([...fs.readFileSync(file, 'utf8').matchAll(/pub const (\w+): i32 = (-?\d+)/g)].map(m => [m[1], +m[2]]))
const ID = {...consts('packages/hud/src/desk.slime'), ...consts('packages/front/src/bits.slime'), ...consts('packages/front/src/badge.slime')}, AT = consts('packages/front/src/state.slime')
const SAY = consts('packages/net/src/link.slime'), NO = consts('packages/net/src/room.slime'), O = consts('packages/sim/src/types.slime')
const [W, H] = [1280, 720], shots = process.argv.includes('shots')
const browser = await chromium.launch({args:['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']})
const began = Date.now(), wait = ms => new Promise(r => setTimeout(r, ms))
let bad = 0
const expect = (ok, what) => { console.log((ok ? '  ok     ' : '  WRONG  ') + what); if (!ok) bad++; return ok }

async function open(context, query = '') {
  const page = await context.newPage()
  page.on('pageerror', e => { console.error('page:', e); bad++ })
  page.on('console', m => { if (m.type() === 'error') { console.error('page:', m.text()); bad++ } })
  await page.goto('file://' + path.resolve('dist/index.html') + '?harness=1&crew=2' + (shots ? '' : '&only=none') + query)
  await page.waitForFunction(() => leyfall.ready || leyfall.error, null, {timeout:60000, polling:100})
  const p = {
    page,
    /// Moves on by some seconds, drawing nothing.
    run:(s, dt = 1 / 30) => page.evaluate(([n, dt, w, h]) => { for (let i = 0; i < n; i++) leyfall.frame(dt, w, h, 1, true) }, [Math.max(1, Math.round(s / dt)), dt, W, H]),
    at:() => page.evaluate(() => leyfall.x.at_page(leyfall.state)),
    told:n => page.evaluate(n => leyfall.x.told(leyfall.state, n), n),
    call:(name, ...a) => page.evaluate(([n, a]) => leyfall.x[n](leyfall.state, ...a), [name, a]),
    /// Clicks what the page shows under a number, exactly where it is to be seen.
    async click(id, what) {
      const [x, y] = await page.evaluate(id => [0, 1].map(a => leyfall.x.spot_at(leyfall.state, id, a)), id)
      if (x < 0) { expect(false, 'there is something to click: ' + what); return }
      await page.evaluate(([x, y]) => { Object.assign(leyfall.hand.at, {x, y, inside:1}) }, [x, y])
      await p.run(.03)
      for (const kind of [3, 4]) { await page.evaluate(k => leyfall.hand.put(k, 0), kind); await p.run(.03) }
      await p.run(.3)
    },
    async type(text) { await page.evaluate(t => { for (const c of t) { leyfall.hand.put(1, c.toUpperCase().charCodeAt(0)); leyfall.hand.put(6, c.codePointAt(0)); leyfall.hand.put(2, c.toUpperCase().charCodeAt(0)) } }, text); await p.run(.2) },
    async key(code) { await page.evaluate(c => { leyfall.hand.put(1, c); leyfall.hand.put(2, c) }, code); await p.run(.2) },
    async until(f, what, s = 12) { for (let i = 0; i < s * 20; i++) { if (await f()) return true; await p.run(.05); await wait(20) } expect(false, what); return false },
    async shot(name) { if (!shots) return
      const url = await page.evaluate(([w, h]) => { leyfall.frame(0, w, h, 1); return document.getElementById('view').toDataURL('image/png') }, [W, H])
      fs.mkdirSync('shots', {recursive:true}); fs.writeFileSync(`shots/menu-${name}.png`, Buffer.from(url.slice(22), 'base64')) },
  }
  return p
}
const [ENTER, ESC] = [13, 27]
const PLAY = ID.ID_TITLE + 1, FRIENDS = ID.ID_TITLE + 2, HOW = ID.ID_TITLE + 3, WISHES = ID.ID_TITLE + 4
const START = ID.ID_CARD + 10, READY = ID.ID_CARD + 11, LEAVE = ID.ID_MENU + 1

async function alone() {
  console.log('Alone')
  const context = await browser.newContext({viewport:{width:W, height:H}}), p = await open(context)
  await p.run(3)
  expect(await p.at() === AT.AT_TITLE, 'the page opens on the title')
  await p.shot('title')
  await p.click(HOW, 'How to play')
  await p.shot('how')
  await p.key(ESC)
  await p.click(WISHES, 'Settings')
  expect(await p.at() === AT.AT_TITLE && await p.call('spot_at', ID.ID_WISHES + 1, 0) > 0, 'the settings lie over the title')
  await p.key(ESC)
  await p.click(PLAY, 'Play')
  expect(await p.at() === AT.AT_CHOOSE, 'one click leads to the champions')
  await p.click(ID.ID_CHOOSE + 1, 'the second portrait')
  await p.click(ID.ID_SPELL + 2, 'the third spell')
  await p.shot('choose')
  await p.click(START, 'Into the match')
  expect(await p.at() === AT.AT_FACES, 'the second click leads to both sides face to face')
  await p.shot('faces')
  await p.run(4)
  expect(await p.at() === AT.AT_MATCH && await p.told(13) === 1 && await p.told(5) > 10, 'and the match runs, ' + await p.told(5) + ' ticks')
  await p.key(ESC)
  const still = await p.told(5)
  await p.run(1)
  expect(await p.told(5) === still, 'alone, the match stands still while the menu is open')
  await p.click(LEAVE, 'Leave the match')
  expect(await p.at() === AT.AT_MATCH, 'one click on Leave only asks')
  await p.click(LEAVE, 'Really leave?')
  expect(await p.at() === AT.AT_TITLE && await p.told(13) === 0, 'leaving leads back to the title')
  await p.click(PLAY, 'Play')
  await p.key(ENTER)
  await p.run(5)
  expect(await p.at() === AT.AT_MATCH, 'Enter starts the next match')
  await p.call('give', O.O_GIVE_UP, 1, -1, 0, 0)
  await p.run(3)
  await p.shot('end')
  await p.run(5)
  expect(await p.at() === AT.AT_RESULT, 'when it is over the results come by themselves')
  await p.shot('results')
  await p.click(ID.ID_RESULT + 1, 'Play again')
  expect(await p.at() === AT.AT_CHOOSE, 'again leads to the champions')
  await p.key(ESC)
  expect(await p.at() === AT.AT_TITLE, 'Escape leads to the title')
  await context.close()
}
async function together() {
  console.log('Two tabs')
  const context = await browser.newContext({viewport:{width:W, height:H}})
  const one = await open(context), two = await open(context), both = [one, two]
  const letters = code => one.page.evaluate(c => new URL(leyfall.net.link(c)).searchParams.get('room'), code)
  await one.run(1); await two.run(1)
  await one.click(FRIENDS, 'Play with friends')
  await one.type('Mirabel the Wide')
  await one.shot('friends')
  await one.click(ID.ID_FRIENDS + 2, 'Open a room')
  await one.until(async () => await one.at() === AT.AT_CHOOSE, 'a room opens')
  const code = await one.told(2), text = await letters(code)
  expect(code > 0, 'a room is open: ' + text)
  await one.click(ID.ID_CHOOSE + 41, 'Copy the link')
  expect((await one.page.evaluate(() => leyfall.copied ?? '')).endsWith('room=' + text), 'the button copies the link')
  await two.click(FRIENDS, 'Play with friends')
  await two.type('Tam')
  await two.key(ENTER)
  await two.click(ID.ID_FRIENDS + 3, 'the five stones')
  await two.type(text.toLowerCase())
  await two.until(async () => await two.at() === AT.AT_CHOOSE, 'the five letters lead into the room')
  expect(await two.told(2) === code && await two.told(3) >= 0, 'the second page sits on seat ' + await two.told(3))
  await one.run(.3)
  // Kessa is taken by the host; the second page takes Mossgar
  await two.click(ID.ID_CHOOSE, 'a portrait that is taken')
  await two.click(ID.ID_CHOOSE + 1, 'a free portrait')
  await two.key(ENTER)
  await two.type('hello q w e')
  await two.key(ENTER)
  const heard = await one.until(async () => { await one.run(.05); return await one.call('last_said', 0) === SAY.SAY_ALL && await one.call('last_said', 1) === 11 }, 'what the second says arrives')
  if (heard) expect(true, 'what the second says arrives at the first')
  await two.key(ESC)
  await two.key(ESC)
  expect(await two.at() === AT.AT_CHOOSE, 'Escape in a room with friends only asks')
  await one.shot('room')
  await two.click(READY, 'Ready')
  await one.until(async () => { for (const p of both) await p.run(.05); return await one.call('can_start') === 1 }, 'the host sees that everyone is ready')
  await one.click(START, 'Into the match')
  await one.until(async () => { for (const p of both) await p.run(.1); return await one.told(5) > 10 && await two.told(5) > 10 }, 'the match runs on both pages')
  expect(await one.at() === AT.AT_MATCH && await two.at() === AT.AT_MATCH, 'both are in the match')
  // while one writes, the keys do nothing else
  await one.key(ENTER)
  await one.type('p')
  expect(await one.call('page') === 0, 'P while writing does not open the shop')
  await one.shot('chat')
  await one.key(ESC)
  await one.type('p')
  expect(await one.call('page') === 1, 'and does once Escape has closed the line')
  await one.key(ESC)
  await two.key(ESC)
  const then = await two.told(5)
  await two.until(async () => { for (const p of both) await p.run(.1); return await two.told(5) > then + 10 }, 'with others the menu stops nothing')
  await two.click(LEAVE, 'Leave the match')
  await two.click(LEAVE, 'Really leave?')
  await two.until(async () => await two.at() === AT.AT_TITLE, 'the one who leaves is back at the title')
  await one.until(async () => { await one.run(.1); return [SAY.SAY_BOT, SAY.SAY_LEFT].includes(await one.call('last_said', 0)) }, 'the other hears of it')
  expect(await one.told(13) === 1, 'and plays on')
  await two.click(FRIENDS, 'Play with friends')
  await two.click(ID.ID_FRIENDS + 3, 'the five stones')
  await two.type(text)
  await two.until(async () => { await one.run(.05); return await two.at() === AT.AT_MATCH && await two.told(5) > then }, 'the five letters lead back into the running match')
  await one.key(ESC)
  await one.click(LEAVE, 'Leave the match')
  await one.click(LEAVE, 'Really leave?')
  if (await two.until(async () => await two.at() === AT.AT_FRIENDS, 'when the page that keeps the room leaves, the other hears of it', 3)) expect(await two.told(1) === NO.NO_CLOSED, 'and why: the room was closed')
  await context.close()
}
/// Accounts, players and finding a match, as far as a page goes: what is shown, and what a click says to the Hall.
async function people() {
  console.log('The Hall')
  const context = await browser.newContext({viewport:{width:W, height:H}}), p = await open(context), {ID_HALL, ID_SEEK, ID_YOU, ID_SOUL, ID_TITLE} = ID
  const spot = id => p.call('spot_at', id, 0), hall = n => p.call('hall_told', n), u32 = v => [v & 255, v >>> 8 & 255, v >>> 16 & 255, v >>> 24]
  await p.run(3)
  expect(await spot(ID_TITLE + 5) < 0 && await spot(ID_HALL + 11) < 0 && await spot(PLAY) > 0, 'opened as a file there is no Hall, and nothing of it on the title')
  const h = await fake(p.page)
  /// Did a click say this? Whatever else was said in the meantime does not matter.
  const said = async (what, ...b) => { await p.run(.1); const all = await h.said(), ok = all.some(m => b.every((v, i) => m[i] === v)); expect(ok, what); if (!ok) console.log('         said: ' + all.map(m => m.slice(0, 8).join(' ')).join(' | ')) }
  await h.come({signed:false, pid:5}); await p.run(.5)
  expect(await spot(ID_HALL + 11) > 0 && await spot(ID_TITLE + 5) > 0, 'with one, the title offers signing in and finding a match')
  await p.shot('hall-title')
  await p.click(ID_HALL + 11, 'Sign in')
  expect((await h.asked()).includes(9), 'Sign in asks for the window')
  await h.door(2, 0)

  await p.click(ID_TITLE + 5, 'Find a match')
  expect(await p.at() === AT.AT_SEEK, 'the page for finding a match')
  await p.click(ID_SEEK + 1, 'the second land')
  await p.click(ID_SEEK + 5, 'the large button')
  await p.type('Cy')
  await h.said()
  await p.click(ID_HALL + 41, 'That is me')
  await p.run(.1); const first = await h.said()
  expect(first.some(m => m[0] === T.GUEST && m[1] === 2) && first.some(m => m[0] === T.LOOK && m[1] === 1), 'a guest is asked for a name once, then looks on that land')
  await h.look(1, {land:1, many:1}); await p.run(.5)
  expect(await hall(7) === 1, 'one looks')
  await p.shot('hall-looking')
  await h.look(1, {land:1, many:1, alone:true, waited:31}); await p.run(.5)
  await p.click(ID_SEEK + 7, 'Start with bots')
  await said('alone after thirty seconds: bots', T.BOTS)
  await p.click(ID_SEEK + 6, 'Cancel')
  await said('Cancel says so', T.STOP)
  await h.look(0); await p.key(ESC)
  expect(await p.at() === AT.AT_TITLE, 'Escape leads back')

  await h.come(); await p.run(.5); await h.said()
  await p.click(ID_HALL + 10, 'the own corner')
  expect(await p.at() === AT.AT_YOU, 'the page about oneself')
  await said('it asks for the record', T.ME)
  await h.me(); await p.run(.5)
  await p.shot('hall-you')
  expect(await hall(12) === 20, 'the record is read')
  await p.click(ID_YOU + 21, 'Against bots')
  await p.click(ID_YOU + 3, 'Change the name')
  for (let i = 0; i < 16; i++) await p.key(8)
  await p.type('Robin')
  await p.key(ENTER)
  await said('a new name', T.NAME, 5)
  await h.card({name:'Robin'}); await p.run(.5)
  await p.click(ID_YOU + 6, 'Delete everything'); await h.asked()
  expect(await spot(ID_YOU + 9) > 0 && await spot(ID_YOU + 8) > 0, 'deleting asks once more')
  await p.click(ID_YOU + 8, 'Keep it')
  expect(!(await h.asked()).includes(12) && await spot(ID_YOU + 9) < 0, 'and nothing happens when one keeps it')

  await p.click(ID_HALL + 2, 'Players')
  await said('the list is asked for', T.LIST)
  await h.list(63); await p.run(.5)
  await p.shot('hall-players')
  expect(await hall(8) === 50, 'at most fifty at once')
  await p.click(ID_SOUL, 'a star'); await said('taking a star away', T.STAR, ...u32(100), 0)
  await p.click(ID_SOUL + 1, 'Invite'); await said('an invitation into the party', T.INVITE, ...u32(100), 1)
  await p.click(ID_SOUL + 8 + 2, 'Watch'); await said('watching', T.WATCH, ...u32(101))
  await p.click(ID_HALL + 4, 'The best')
  await said('the best are asked for', T.BEST)
  await h.best(); await p.run(.5)
  expect(await hall(15) === 37 && await p.at() === AT.AT_BEST, 'and read')
  await p.shot('hall-best')

  await h.asks(1, 1); await p.run(1); await h.said()
  await p.shot('hall-asked')
  await p.click(ID_HALL + 31, 'Not now'); await said('Not now', T.ANSWER, ...u32(951), 0)
  await h.asks(1, 2); await p.run(1)
  await p.click(ID_HALL + 32, 'Hear no more'); await said('Hear no more from them', T.ANSWER, ...u32(952), 2)
  await h.asks(1, 3); await p.run(1)
  await p.click(ID_HALL + 30, 'Accept'); await said('Accept', T.ANSWER, ...u32(953), 1)

  // somebody asks while one plays: the match goes on, and so do the keys
  for (let i = 0; i < 3 && await p.at() !== AT.AT_TITLE; i++) await p.key(ESC)
  await p.click(PLAY, 'Play'); await p.click(START, 'Into the match'); await p.run(4)
  await h.said(); await h.asks(1, 4); await p.run(1)
  expect(await p.at() === AT.AT_MATCH && await spot(ID_HALL + 30) > 0, 'an invitation is shown in a match')
  await p.shot('hall-asked-match')
  await p.click(ID_HALL + 31, 'Not now'); await said('and can be put off there', T.ANSWER, ...u32(954), 0)
  expect(await p.at() === AT.AT_MATCH && await p.told(13) === 1, 'the match runs on')
  await p.key(ESC); await p.click(LEAVE, 'Leave the match'); await p.click(LEAVE, 'Really leave?'); await p.run(.5)
  for (let i = 0; i < 3 && await p.at() !== AT.AT_TITLE; i++) await p.key(ESC)

  await h.door(3); await p.run(.5)
  await p.click(ID_TITLE + 5, 'Find a match')
  expect(await spot(ID_SEEK + 5) < 0, 'while the hall is closed nobody can look')
  await p.shot('hall-shut')
  await p.key(ESC)
  expect(await p.at() === AT.AT_TITLE && await spot(PLAY) > 0, 'and everything else goes on')
  await h.come(); await p.run(.3)

  // whatever comes in, the page stands: messages cut short, too long, and made of nothing but chance
  let seed = 7; const luck = n => (seed = Math.imul(seed, 1103515245) + 12345 >>> 0, (seed >>> 8) % n)
  for (let i = 0; i < 1500; i++) { const b = Array.from({length:1 + luck(i % 9 ? 60 : 900)}, () => luck(256)); b[0] = 96 + luck(15); if (b[0] !== 103 && b[0] !== 108) await h.say(b); if (i % 25 === 0) await p.run(.1) }
  await p.run(1)
  expect(bad === 0 || await p.at() >= 0, 'a thousand and a half senseless messages do no harm')
  await h.come(); await p.run(.5)
  for (let i = 0; i < 6 && await p.at() !== AT.AT_TITLE; i++) await p.key(ESC)
  await h.found(4321, {}); await p.run(.5)
  expect(await p.at() === AT.AT_FOUND, 'a match is found: both sides are shown')
  await p.shot('hall-found')
  await context.close()
}
const only = process.argv.slice(2).filter(a => a !== 'shots')
try { if (!only.length || only.includes('alone')) await alone(); if (!only.length || only.includes('together')) await together(); if (!only.length || only.includes('hall')) await people() } finally { await browser.close() }
console.log(`${bad ? bad + ' wrong' : 'All well'}, ${((Date.now() - began) / 1000).toFixed(0)} s`)
process.exit(bad ? 1 : 0)
