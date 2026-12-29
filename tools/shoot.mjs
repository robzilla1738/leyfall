// Takes pictures of the game from the command line. Steps are carried out in order:
//   node tools/shoot.mjs [WIDTHxHEIGHT | phone | small | tall | tablet | low | bars] [only=0,3,70] [query=a=b] STEP...
//   phone 844x390 with a notch, small 667x331, tall 640x360, tablet 1024x768, low 750x250, bars 734x300 with a notch: played with fingers, places are in points
//     run:SECONDS          moves on without drawing
//     shot:NAME            saves shots/NAME.png
//     key:Q  hold:tab  free:tab   presses, holds down, lets go
//     click:X,Y  right:X,Y  at:X,Y    pointer, in pixels
//     down:N,X,Y  move:N,X,Y  up:N   finger N (0 to 3) in points; `run` or `shot` must follow before anybody hears of it
//     tap:X,Y              a short tap in points
//     spot:ID              clicks what the glass shows under a number (ID_* of pane, hud and front), wherever it lies
//     call:NAME,1,2        calls an export of play.wasm (the game state is passed first) and prints the answer
//     stats                prints what the last frame drew and how long each model took to make
import {open, HELD} from './harness.mjs'
const args = process.argv.slice(2)
let width = 1280, height = 720, query = [], held
while (args[0] && (/^\d+x\d+$/.test(args[0]) || HELD[args[0]] || /^(only|query)=/.test(args[0]))) {
  const a = args.shift()
  if (HELD[a]) { held = a; continue }
  if (a.startsWith('only=')) query.push(a)
  else if (a.startsWith('query=')) query.push(a.slice(6))
  else [width, height] = a.split('x').map(Number)
}
const g = await open({width, height, held, query:query.join('&')})
try {
  for (const step of args) {
    const [verb, rest = ''] = step.split(/:(.*)/s), n = rest.split(',')
    if (verb === 'run') await g.run(+rest)
    else if (verb === 'shot') { await g.shot(rest); console.log('shots/' + rest + '.png') }
    else if (verb === 'key') await g.key(rest)
    else if (verb === 'hold') await g.hold(rest)
    else if (verb === 'free') await g.hold(rest, false)
    else if (verb === 'click') await g.click(+n[0], +n[1], 0)
    else if (verb === 'spot') { const [x, y] = [await g.call('spot_at', +n[0], 0), await g.call('spot_at', +n[0], 1)]
      if (x < 0) throw Error('There is nothing under ' + n[0]); held ? await g.tap(x / g.scale, y / g.scale) : await g.click(x, y, 0) }
    else if (verb === 'down' || verb === 'move') await g.finger(+n[0], +n[1], +n[2], verb)
    else if (verb === 'up') await g.finger(+n[0], 0, 0, 'up')
    else if (verb === 'tap') await g.tap(+n[0], +n[1])
    else if (verb === 'right') await g.click(+n[0], +n[1], 2)
    else if (verb === 'at') await g.at(+n[0], +n[1])
    else if (verb === 'call') console.log(n[0], await g.call(n[0], ...n.slice(1).map(Number)))
    else if (verb === 'stats') console.log(JSON.stringify(await g.stats()))
    else throw Error('Unknown step ' + step)
  }
} finally { await g.close() }
if (g.errors.length) process.exitCode = 1
