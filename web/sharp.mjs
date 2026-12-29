// Which beats of a phone's screen get a picture: about 60 a second, and half as many while it `rests`. Always every beat, every second, every
// third and so on, because an even pace looks calmer than a quicker one that stumbles. On a screen of 90 beats that would be 45, which one feels
// under the thumb. So where `more` is asked for, in a match, such a screen gets every beat (one of 144 every second) as long as the phone keeps
// up; when it stumbles it goes back to the calm pace and tries again later, each time after a longer while.
export function pulse() {
  let last = 0, drawn = -Infinity, five = [], fast = null, wait = 3000, patience = 20000, calm = 0
  /// 0: not this beat. Else a picture is due, and this is how long one is to stand: more than 16.7 ms where beats are left out, else 1.
  return (now, rests, more = false) => {
    const gap = now - last
    five.push(gap); last = now
    if (five.length > 24) five.shift()
    const beat = fast ? fast.beat : Math.max(1, [...five].sort((a, b) => a - b)[five.length >> 1])
    const each = ms => Math.max(1, Math.ceil(ms / beat - .25)), usual = each(16.7), most = each(10.6)
    if (!more || rests || gap > 500) { fast = null; calm = 0 }
    else if (!fast && most < usual && five.length > 20 && (calm += gap) > wait) { fast = {beat, n:0, late:0, held:0}; calm = 0 }
    const every = fast ? most : rests ? each(33.3) : usual
    if (now - drawn < (every - .5) * beat) return 0
    if (fast) {
      fast.held += now - drawn; fast.n++
      if (now - drawn > (every + .5) * beat) fast.late++
      if (fast.n >= 60) {
        if (fast.late > 6) { fast = null; five = []; wait = patience; patience = Math.min(320000, patience * 2) }
        else { fast.n = fast.late = 0; if (fast.held > 60000) patience = 20000 }
      }
    }
    drawn = now
    return every > 1 ? every * beat : 1
  }
}
// The watch over speed. From nothing but the times between pictures it says how sharp the next one is to be drawn, 1 is every pixel.
// It draws fewer pixels only where that brings pictures quicker. Where it does not, the screen or the processor sets the pace, and
// all pixels come back. `node tools/sharp.mjs` tries it on made-up machines.
const SIZES = [1, .86, .74, .64, .56, .5]        // each has three quarters of the pixels of the one before
const ENOUGH = 17.5                              // ms: nobody needs more than 60 pictures a second
const SAME = 1.08                                // times this close to each other are the same
export function sharpness() {
  let at = 0, act = 'rest', beat = Infinity, five = [], times = [], skip = 0
  let late = 0, patience = 15, wait = 0, borne = 0, good = 0, before = 0, seen = []
  const go = n => { at = n; skip = 3 }           // the first pictures of a new size say nothing: everything is made anew
  const tire = () => { wait = patience = Math.min(480, patience * 2) }
  function weigh(ms, least) {                    // `ms`: the mean of about a second
    const slow = ms > ENOUGH && ms > beat * 1.15, last = SIZES.findLastIndex(s => s >= least)
    at = Math.min(at, last)
    if (act === 'down') {
      seen[at] = ms
      if (slow && at < last) return go(at + 1)
      // the largest size that is as quick as the quickest
      const best = Math.min(...seen.filter(Boolean)) * SAME, pick = seen.findIndex(t => t <= best)
      borne = slow ? seen[pick] : 0
      good = late = 0; act = 'rest'
      tire()
      if (pick !== at) go(pick)
    } else if (act === 'up') {
      act = 'rest'; late = 0; wait = 5
      if (slow && ms > before * SAME) { tire(); go(at + 1) }
    } else {
      late = slow ? late + 1 : 0
      if (!slow && ++good > patience * 4) borne = 0
      // One bad second is a stutter; four in a row are a machine that cannot keep up, unless that is as quick as it gets.
      if (late >= 4 && at < last && ms > borne * 1.2) { act = 'down'; seen = []; seen[at] = ms; go(at + 1) }
      // Whatever made it slow may be over. Look now and then, and less often each time that it is not.
      else if (at > 0 && wait <= 0 && !(slow && !borne)) { act = 'up'; before = ms; go(at - 1) }
    }
  }
  /// `ms` since the last picture. `least` is the smallest size allowed. `idle`: this says how quick the screen is, but not the machine.
  return (ms, least, idle) => {
    five.push(ms)
    if (five.length > 5) five.shift()
    if (five.length === 5) beat = Math.min(beat, [...five].sort((a, b) => a - b)[2])
    if (idle) { times = []; return SIZES[at] }
    if (skip > 0) { skip--; return SIZES[at] }
    times.push(ms)
    // The longest does not count: a lone hitch, or the hours the page was out of sight.
    const span = times.reduce((a, b) => a + b, 0) - Math.max(...times)
    if (times.length < 4 || span < (act === 'rest' ? 1000 : 700)) return SIZES[at]
    const n = times.length - 1
    times = []
    wait -= span / 1000
    weigh(span / n, least)
    return SIZES[at]
  }
}
