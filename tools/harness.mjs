// Opens the built game in a headless browser that only moves when told to, and takes pictures of it.
// Software rendering is slow here (a 1280x720 frame takes about a second); that says nothing about a real graphics card.
import {createRequire} from 'node:module'
import fs from 'node:fs'
import path from 'node:path'
const {chromium} = createRequire(import.meta.url)('playwright')
const KEYS = {enter:13, esc:27, tab:9, space:32, shift:16, alt:18, ctrl:17, back:8, left:37, up:38, right:39, down:40}
export const keyCode = k => KEYS[k.toLowerCase()] ?? k.toUpperCase().charCodeAt(0)

// How phones and tablets hold the page, lying: points, pixels to a point, and what a notch or a bar takes at the left, top, right and bottom.
export const HELD = {phone:[844, 390, 2, [47, 0, 47, 21]], small:[667, 331, 2, [0, 0, 0, 0]], tall:[640, 360, 2, [0, 0, 0, 0]], tablet:[1024, 768, 1.5, [0, 0, 0, 20]],
  // what is left of a phone inside another page, or under the bars of its browser
  low:[750, 250, 2, [0, 0, 0, 0]], bars:[734, 300, 2, [47, 0, 47, 21]]}

/// `held`, a name from HELD, opens it as that phone does, played with fingers.
export async function open({file = 'dist/index.html', width = 1280, height = 720, scale = 1, query = '', quiet = false, held, before} = {}) {
  const edges = held && HELD[held][3]
  if (held) { const [w, h, s] = HELD[held]; width = w * s; height = h * s; scale = s; query = 'touch=1' + (query && '&' + query) }
  const browser = await chromium.launch({args:['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']})
  const page = await (await browser.newContext({viewport:{width, height}})).newPage()
  if (before) await page.addInitScript(before)       // runs in the page ahead of the game
  const errors = []
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning' && !/GPU stall|swiftshader|fallback/i.test(m.text())) { errors.push(m.text()); if (!quiet) console.error('page:', m.text()) } })
  page.on('pageerror', e => { errors.push(String(e)); if (!quiet) console.error('page:', e) })
  await page.goto('file://' + path.resolve(file) + '?harness=1' + (query ? '&' + query : ''))
  await page.waitForFunction(() => leyfall.ready || leyfall.error, null, {timeout:240000, polling:100})
  const check = async () => { const e = await page.evaluate(() => leyfall.error); if (e) throw Error(e) }
  await check()
  if (held) await page.evaluate(([e, s, w, h]) => { leyfall.hold.look = () => {}; Object.assign(leyfall.hold, {edges:e, w, h, lies:false}) }, [edges, scale, width / scale, height / scale])
  const g = {
    /// Finger `n` (0 to 4) comes down, moves or is lifted. In points of the page, as in web/host.mjs. Draw or run on afterwards, or nobody hears of it.
    finger(n, x, y, what = 'move') { return page.evaluate(([n, x, y, s, what]) => {
      const {hand} = leyfall, f = hand.fingers[n]
      if (what !== 'up') { f.x = x * s; f.y = y * s }
      if (what === 'down') { f.id = n; hand.lead ??= n; hand.put(8, n, f.x, f.y) }
      if (what === 'up') { f.id = -1; hand.put(9, n, f.x, f.y) }
      if (hand.lead === n) { Object.assign(hand.at, {x:f.x, y:f.y, buttons:what === 'up' ? 0 : 1, inside:what === 'up' ? 0 : 1}); if (what === 'up') hand.lead = undefined }
    }, [n, x, y, scale, what]) },
    async tap(x, y) { await g.finger(4, x, y, 'down'); await g.frames(2, 1 / 30, true); await g.finger(4, x, y, 'up'); await g.frames(1, 1 / 30, true) },
    browser, page, errors, width, height, scale,
    /// Moves on by `n` frames of `dt` seconds. Only the last is drawn, unless `dry` is true: then none is.
    async frames(n = 1, dt = 1 / 30, dry = false) {
      // in slices, so the page stays answerable
      while (n > 0) {
        const m = Math.min(n, 300)
        await page.evaluate(([m, dt, w, h, s, skipLast]) => { for (let i = 0; i < m; i++) leyfall.frame(dt, w, h, s, i < m - 1 || skipLast) }, [m, dt, width, height, scale, dry || n > m])
        n -= m
      }
      await check()
    },
    /// Moves on by some seconds without drawing.
    run(seconds) { return g.frames(Math.round(seconds * 30), 1 / 30, true) },
    at(x, y) { return page.evaluate(([x, y]) => { leyfall.hand.at.x = x; leyfall.hand.at.y = y; leyfall.hand.at.inside = 1 }, [x, y]) },
    /// button: 0 left, 1 middle, 2 right
    async click(x, y, button = 0) { await g.at(x, y); await page.evaluate(b => leyfall.hand.put(3, b), button); await g.frames(1, 1 / 30, true); await page.evaluate(b => leyfall.hand.put(4, b), button); await g.frames(1, 1 / 30, true) },
    async key(k) { const c = keyCode(k); await page.evaluate(c => leyfall.hand.put(1, c), c); await g.frames(1, 1 / 30, true); await page.evaluate(c => leyfall.hand.put(2, c), c); await g.frames(1, 1 / 30, true) },
    async hold(k, down = true) { await page.evaluate(([c, d]) => leyfall.hand.put(d ? 1 : 2, c), [keyCode(k), down]) },
    /// Calls an export of play.wasm with the game state first. Returns its number.
    call(name, ...args) { return page.evaluate(([n, a]) => { const f = leyfall.x[n]; if (!f) throw Error('play has no export ' + n); return f(leyfall.state, ...a) }, [name, args]) },
    /// Draws one more frame that takes no time and saves it. Returns the pixels as a PNG buffer.
    async shot(name) {
      const url = await page.evaluate(([w, h, s]) => { leyfall.frame(0, w, h, s); return document.getElementById('view').toDataURL('image/png') }, [width, height, scale])
      await check()
      const png = Buffer.from(url.slice(22), 'base64')
      if (name) { const f = name.includes('/') ? name : 'shots/' + name; fs.mkdirSync(path.dirname(f), {recursive:true}); fs.writeFileSync(f.endsWith('.png') ? f : f + '.png', png) }
      return png
    },
    stats() { return page.evaluate(() => ({...leyfall.gpu.stats, times:leyfall.times})) },
    close() { return browser.close() },
  }
  return g
}
