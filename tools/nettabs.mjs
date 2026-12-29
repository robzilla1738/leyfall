// Two real pages of the built game find each other and play: first two tabs of a page opened as a file, with no server at all, then a
// page that the relay serves. Needs Playwright, as tools/harness.mjs does.     node tools/nettabs.mjs [http://localhost:8787/ or the live address]
import {createRequire} from 'node:module'
import {spawn} from 'node:child_process'
import path from 'node:path'
const {chromium} = createRequire(import.meta.url)('playwright')
process.chdir(path.join(import.meta.dirname, '..'))
const browser = await chromium.launch({args:['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']})
const M = {host:1, join:2, leave:3, ready:6, start:8}, wait = ms => new Promise(r => setTimeout(r, ms))
let bad = 0
const expect = (ok, what) => { console.log((ok ? '  ok     ' : '  WRONG  ') + what); if (!ok) bad++ }

/// The harness stands still by itself: run frames without drawing, and note what the world adds up to.
async function wind(page) {
  await page.waitForFunction(() => leyfall.ready || leyfall.error, null, {timeout:60000, polling:100})
  await page.evaluate(() => { globalThis.sums = {}; let last = performance.now(), tick = 0
    const x = leyfall.x, s = leyfall.state
    setInterval(() => { const now = performance.now(); leyfall.frame(Math.min(.1, (now - last) / 1000), 320, 200, 1, true); last = now
      const t = x.told(s, 5); if (t < tick) sums = {}; tick = t; if (x.told(s, 13)) sums[t] = x.hash_now(s) >>> 0 }, 16) })
}
async function open(context, address, query) {
  const page = await context.newPage()
  page.on('pageerror', e => { console.error('page:', e); bad++ })
  await page.goto(address + '?harness=1&only=none' + query)
  await wind(page)
  return {page, told:what => page.evaluate(w => leyfall.x.told(leyfall.state, w), what), press:(what, a = 0, b = 0) => page.evaluate(v => leyfall.x.press(leyfall.state, ...v), [what, a, b]),
    until:async (what, f) => { for (let i = 0; i < 400; i++) { if (await page.evaluate(f)) return true; await wait(25) } expect(false, what); return false }}
}
async function evening(name, address, query) {
  console.log(name)
  const context = await browser.newContext({viewport:{width:320, height:200}})
  const one = await open(context, address, query + '&room=new')
  await one.until('the first page opens a room', () => leyfall.x.told(leyfall.state, 0) === 2 && leyfall.x.told(leyfall.state, 2) > 0)
  const code = await one.told(2), text = await one.page.evaluate(c => new URL(leyfall.net.link(c)).searchParams.get('room'), code)
  expect(/^[B-DF-HJ-NP-TV-XZ]{5}$/.test(text) && (await one.page.url()).includes('room=' + text), 'the address names the room, ' + text)
  const two = await open(context, address, query + '&room=' + text.toLowerCase())
  expect(await two.until('the second page comes in', () => leyfall.x.told(leyfall.state, 0) === 2 && leyfall.x.told(leyfall.state, 3) >= 0) && await two.told(2) === code, 'the second page is in it, on seat ' + await two.told(3))
  await two.press(M.ready, 1)
  await wait(200)
  await one.press(M.start)
  for (const p of [one, two]) await p.until('the match runs', () => leyfall.x.told(leyfall.state, 5) > 60)
  await one.page.evaluate(() => leyfall.x.give(leyfall.state, 1, 0, -1, 40, 50))
  await two.page.evaluate(() => leyfall.x.give(leyfall.state, 1, 0, -1, 60, 30))
  await wait(1500)
  const same = async () => { const [a, b] = await Promise.all([one, two].map(p => p.page.evaluate(() => sums))); const both = Object.keys(a).filter(t => t in b); return [both.length, both.filter(t => a[t] !== b[t]).length, new Set(both.map(t => a[t])).size] }
  let [n, wrong, kinds] = await same()
  expect(n > 60 && !wrong && kinds > 10, `both see the same world: ${n} ticks compared, ${wrong} differ; orders are carried out after ${await one.told(12)} and ${await two.told(12)} ms`)
  await two.page.reload()
  await wind(two.page)
  await two.until('a reloaded page is back in the match', () => leyfall.x.told(leyfall.state, 13) === 1 && leyfall.x.told(leyfall.state, 5) > 100 && leyfall.x.told(leyfall.state, 6) - leyfall.x.told(leyfall.state, 5) < 12)
  await wait(700)
  ;[n, wrong] = await same()
  expect(n > 10 && !wrong && await two.told(3) >= 0, `a reloaded page has its seat and the same world: ${n} ticks compared, ${wrong} differ`)
  await two.press(M.leave)
  await wait(300)
  expect(await two.told(0) === 0 && await one.told(0) === 2, 'one leaves, the other stays')
  await context.close()
}
try {
  if (process.argv[2]) await evening('Two pages of ' + process.argv[2], process.argv[2], '')
  else {
  await evening('Two tabs of a file, no server', 'file://' + path.resolve('dist/index.html'), '')
  const port = 20000 + process.pid % 20000
  const relay = spawn('build/relay/relay', ['--host', '127.0.0.1', '--port', String(port)], {env:{SLIME_GRANT_NET:`127.0.0.1:${port}`, SLIME_GRANT_FS_ROOT:'dist', SLIME_GRANT_FS_RO:'1'}, stdio:['ignore', 'pipe', 'inherit']})
  await new Promise(r => relay.stdout.once('data', r))
  try { await evening('Two pages served by the relay', `http://127.0.0.1:${port}/`, '') } finally { relay.kill('SIGTERM') } }
} finally { await browser.close() }
process.exit(bad ? 1 : 0)
