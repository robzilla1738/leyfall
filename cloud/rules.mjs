// What the Hall decides, without any wire or storage: whose names are allowed, who plays with whom, and what a match does to a rating.
// tools/halltest.mjs tries these directly.

// ---------------------------------------------------------------- names
export const LETTERS = 16
/// The same letters as `drawable` in packages/net/src/lobby.slime: nothing that breaks a line, cannot be seen or turns the direction of writing.
const drawable = c => !(c < 32 || c >= 127 && c < 160 || c === 173 || c >= 8203 && c < 8208 || c >= 8232 && c < 8239 || c >= 8288 && c < 8304 || c >= 55296 && c < 63744 || c === 65279 || c > 65532)
/// A name as it is shown: one ordinary space where any were, none at the ends. Null when it cannot be one.
export function tidy(name) {
  const t = String(name).normalize('NFC').replace(/[\s\u00a0\u1680\u180e\u2000-\u200b\u202f\u205f\u2800\u3000\u3164\uffa0]+/gu, ' ').trim()
  const n = [...t].length
  return n >= 2 && n <= LETTERS && t.length === n && [...t].every(c => drawable(c.codePointAt(0))) && /[\p{L}\p{N}].*[\p{L}\p{N}]/u.test(t) && !/\p{M}{3}/u.test(t) ? t : null
}
/// What two names must not have in common: large and small, wide and narrow letters, spaces, dots and marks make no difference.
// letters of other alphabets that look like Latin ones, for whoever wants to pass for somebody else
const TWINS = {а:'a', в:'b', с:'c', ԁ:'d', е:'e', һ:'h', і:'i', ї:'i', ј:'j', к:'k', ӏ:'l', м:'m', н:'h', о:'o', р:'p', ѕ:'s', т:'t', у:'y', х:'x', α:'a', β:'b', ε:'e', η:'n', ι:'i', κ:'k', ν:'v', ο:'o', ρ:'p', τ:'t', υ:'u', χ:'x', ı:'i', ł:'l', ø:'o'}
export const fold = name => [...String(name).normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')].map(c => TWINS[c] ?? c).join('')
// names that would pass for the game or for nobody, and a few words nobody should have to read (turned by thirteen letters, so that neither do you)
const WHOLE = new Set('admin administrator moderator mod owner system server support staff official slimefall slimefallteam leyfall leyfallteam thehall hall relay player guest bot nobody anonymous everyone you me null undefined'.split(' '))
const NEVER = 'avttre avttn snttbg shpx phag encvfg ihyin avttnf jrgonpx xvxr fgenffre uvgyre uvggyre fvrturvy ergneq puvax fcvp genaal ovgpu juber fyhg cbea crqb'.split(' ')
  .map(w => w.replace(/[a-z]/g, c => String.fromCharCode((c.charCodeAt(0) - 84) % 26 + 97)))
const DIGITS = {0:'o', 1:'i', 3:'e', 4:'a', 5:'s', 7:'t'}
export function allowed(name) { const f = fold(name), read = f.replace(/[013457]/g, d => DIGITS[d]); return f.length >= 2 && !WHOLE.has(f) && !WHOLE.has(read) && !NEVER.some(w => (w.length > 4 ? f.includes(w) || read.includes(w) : f === w || read === w)) && !/^wayfarer\d+$/.test(f) }
/// A name for whoever has none yet.
export const given = () => 'Wayfarer ' + (1000 + crypto.getRandomValues(new Uint32Array(1))[0] % 9000)

// ---------------------------------------------------------------- ratings
export const START = 1000, SETTLED = 20, LISTED = 10
/// What a match does to the ratings of those who played it. `sides` are two lists of ratings of people; bots count as the average of all people.
/// `won` is 0 or 1. Returns for a person of `side` with `rating` and so many rated matches the change.
export function change(sides, side, won, rated) {
  const all = [...sides[0], ...sides[1]], mean = all.reduce((a, b) => a + b, 0) / all.length
  const mid = s => (s.reduce((a, b) => a + b, 0) + mean * Math.max(0, 5 - s.length)) / Math.max(5, s.length)
  const hope = 1 / (1 + 10 ** ((mid(sides[1 - side]) - mid(sides[side])) / 400))
  return Math.round((rated < SETTLED ? 32 : 20) * ((won === side ? 1 : 0) - hope))
}
/// How strong bots should be among people of this rating.
export const strength = mean => mean < 900 ? 1 : mean < 1100 ? 2 : mean < 1300 ? 3 : 4

// ---------------------------------------------------------------- who plays with whom
export const WAIT = 20e3, ALONE = 30e3, FULL = 10, PARTY = 5
/// Groups of friends (`{who:[ratings], land, build, at}`) in any order; land 0 to 2, or 3 for any. Returns null while it is better to wait, or
/// `{take:[which groups], side:[0 or 1 for each of them], land}`.
export function deal(groups, now, wait = WAIT) {
  const first = groups.map((g, i) => i).sort((a, b) => groups[a].at - groups[b].at)
  for (const lead of first) {
    const g = groups[lead], fits = i => i !== lead && groups[i].build === g.build
    // on which land: the one the longest waiting wants, or for whoever takes any the one that finds the most
    const lands = g.land < 3 ? [g.land] : [0, 1, 2]
    let best = null
    for (const land of lands) {
      const near = first.filter(i => fits(i) && (groups[i].land === land || groups[i].land === 3))
      // whoever is close in strength first, and more so whoever waits long
      const far = i => Math.abs(mean(groups[i].who) - mean(g.who)) - (now - groups[i].at) / 1000 * 8
      near.sort((a, b) => far(a) - far(b))
      const take = [lead]
      let n = g.who.length
      for (const i of near) if (n + groups[i].who.length <= FULL && split(take.concat(i).map(k => groups[k].who))) { take.push(i); n += groups[i].who.length }
      const wished = take.filter(i => groups[i].land === land).length
      if (!best || n > best.n || n === best.n && wished > best.wished) best = {take, n, land, wished}
    }
    // any land, and nobody has a wish: let chance choose
    if (g.land === 3 && !best.wished) best.land = Math.floor(Math.random() * 3)
    if (best.take.length > 1 && (best.n === FULL || now - g.at >= wait)) return {take:best.take, side:split(best.take.map(i => groups[i].who)), land:best.land}
  }
  return null
}
const mean = list => list.reduce((a, b) => a + b, 0) / list.length
/// Two sides out of whole groups: first as even in number as can be, then as even in strength. Null when some side would have more than five.
export function split(groups) {
  let best = null
  const all = groups.flat(), mid = mean(all)
  for (let bits = 0; bits < 1 << (groups.length - 1); bits++) {
    const n = [0, 0], sum = [0, 0], side = groups.map((g, i) => i ? bits >> (i - 1) & 1 : 0)
    groups.forEach((g, i) => { n[side[i]] += g.length; for (const r of g) sum[side[i]] += r - mid })
    if (n[0] > 5 || n[1] > 5 || groups.length > 1 && (!n[0] || !n[1])) continue
    const cost = Math.abs(n[0] - n[1]) * 1e6 + Math.abs(sum[0] - sum[1])
    if (!best || cost < best.cost) best = {cost, side}
  }
  return best?.side ?? null
}
