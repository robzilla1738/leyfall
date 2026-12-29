# How a champion is written

A champion's rules live in one file, `packages/sim/src/kits/NAME.slime`. You can finish a champion without opening any other file of `sim`: numbers at the top, a few functions the rules call at the right moment, and verbs from `verbs.slime` to say what happens. What the champion should do is in [BIBLE.md](BIBLE.md), section 3.

Kessa and Mossgar are finished and good to copy from. The other eight have the right numbers and simple shapes.

```sh
export SLIME=/path/to/slime
$SLIME check packages/arena                 # types, instant
$SLIME build packages/arena --target native --release --opt speed -o build/native
build/native/arena combos                   # share of a soft target everything takes, by level
build/native/arena trials                   # does everything still hold? about 45 s
build/native/arena 1 14                     # 14 matches between bots, and how each champion does
```

## The file

1. **First lines**: name, type, magics. Then the *looks*: numbers for bolts and zones, `champion * 10 + n`, so Kessa has 0-9 and Oolo 90-99. Then what `own` 0-3 mean, and the numbers you `tell`. Whoever draws and sounds the champion works from these lines alone.
2. **Constants** that set the feel.
3. **The seventeen functions** below. All must be there; an empty body is fine.

`me` is always the champion's unit and its seat (0-9). `foe` is any unit.

### Numbers

| Function | When | What to do |
| --- | --- | --- |
| `base() -> Base` | | Numbers at level 1, and `_up` what each level adds. `reach` up to 3 strikes by hand, beyond that attacks fly |
| `ability(slot, rank) -> Ability` | | One rank of Q W E R (0-3). See below |
| `able(w, me, slot, mut a)` | whenever an ability is asked for | Change it for the moment: longer while charged, cheaper on Bloom |
| `tally(w, me, mut n: Numbers)` | every tick, after relics and states | Change the champion's own numbers: `n.haste += 15.0` |
| `stretch(w, me, foe) -> f32` | every attack | More attack range against this one foe |

### Moments

| Function | When |
| --- | --- |
| `cast(mut w, me, c: Cast)` | An ability goes off, after its wind-up. Mana is paid and the wait has begun |
| `again(mut w, me, c: Cast)` | The slot is pressed while armed (`arm`). Nothing is paid |
| `tick(mut w, me)` | Every tick while alive, thirty a second. Timers go here |
| `swing(mut w, me, foe, mut b: Blow)` | An attack is let go. Raise `b.harm`, add magic harm with `b.more`, change `b.look`, leave a `b.mark` |
| `landed(mut w, me, foe, b: Blow)` | That attack arrived |
| `bolt(mut w, me, k, foe)` | Bolt `k` met `foe` (its harm is done already), or ended its flight: `foe` is -1 |
| `zone(mut w, me, k, n)` | Zone `k` went off (`n` 0, its harm is done already), beats (1, 2, ...), or is over (-1) |
| `hit(mut w, me, foe, amount, slot)` | I hurt somebody. `slot` 0-3, -1 an attack, `ASIDE` anything else |
| `hurt(mut w, me, by, amount, slot)` | Somebody hurt me. `by` can be -1 |
| `takedown(mut w, me, foe)` | I took a champion down, or helped |
| `fall(mut w, me) -> bool` | I am about to die. Give yourself health and return `true` to live on |

### Advice to bots

`urge(w, me, slot, foe) -> Urge` is asked for every ability that is ready or armed; `foe` is the champion the bot fights, or -1. `as_usual()` leaves it to the common sense of `bots.slime` (cast at the foe when it is within reach), `not_now()` holds it back, `now_at(place, unit)` uses it at once. Combinations, second presses, helping friends and what one does without a foe belong here.

`Cast` holds `slot`, `rank`, `at` (the place, already within range), `dir` (length 1), `to` (the chosen unit or -1), `a` (the ability as it is right now) and `harm` (`a.base` with the caster's shares added). Use `c.harm` and `c.a`, not `ability()`, so relics and sigils count.

`hit` and `hurt` come at the end of the tick, once for each blow. Harm you do inside them is heard in the next tick, so nothing can loop.

### An ability

Start from `ability_new(aim(shape, range, width), mana, rest, wind)` and set what differs:

| Shape | `range` | `width` |
| --- | --- | --- |
| `AIM_SELF` | 0 | radius around the caster |
| `AIM_LINE` | length | half width |
| `AIM_SPOT` | how far away it can be set | radius |
| `AIM_FAN` | length | half the angle in radians |
| `AIM_FOE` `AIM_FRIEND` `AIM_ANY` | how far away the unit can be | |
| `AIM_DASH` | how far one goes | half width of the way, or the radius of its strike: see `blow` |

- `a.base`, `a.by_attack`, `a.by_magic`: harm or healing. `per(rank, first, up)` grows with the rank.
- `a.wind`: seconds from the press until it goes off. `a.walk = true` casts without stopping.
- `a.charges`: how many uses it holds, 1 for most.
- `a.a` to `a.d`: further numbers with a comment each. Tooltips read them, so put slows and seconds here and not in `cast`.
- `a.aim.speed` and `a.aim.delay`: bolt speed, and seconds until a place is struck.
- `a.aim.heal`, `holds`, `moves`: tell a bot what it is good for. `moves` also forbids it while rooted. An `AIM_ANY` can be aimed at oneself only if it `heal`s. `a.aim.harm = false` for an ability that hurts nobody.
- `a.aim.whole` and `a.aim.blow`, for the marks of a dash: `whole` when it always goes all of `range` (`dash`) and does not stop at the pointer (`dash_to`); `blow` says where it strikes: `BLOW_WAY` along the way, `BLOW_END` where it comes down, `BLOW_FOOT` where it sets off.

The magic follows from `magic.slime`; you never set it. Harm with the slot of an ability primes and sets off Surges by itself.

### Memory

`w.units[me].own[0..12]` (numbers) and `w.units[me].tag[0..6]` (whole numbers) are yours. `own` 0-3 are what the animation sees: keep them between 0 and 1. All are 0 at the start of a match. After a death timers stay as they were, so let `tick` count them down to 0 and never wait for an exact value. Everything about a champion must live there, in its bolts and in its zones: there are no other variables, or two machines would play different matches.

## The verbs

**Finding.** All return `Found { n, id }`; loop with `for i in 0..f.n { let j = f.id[i] ... }`.

| | |
| --- | --- |
| `in_ring(w, me, at, r)` | foes in a circle |
| `in_line(w, me, from, dir, len, half)` | foes along a line |
| `in_fan(w, me, from, dir, len, half)` | foes in front |
| `foes_in(w, k)` `pals_in(w, k)` | foes or friendly champions in zone `k` |
| `pals(w, me, at, r)` | friendly champions in a circle, `me` among them |
| `champs_of(w, f)` | only the champions of `f` |
| `nobody()` `add(mut f, i)` | build one yourself |
| `inside(w, k, i)` `zone_at(w, me, look, p)` | is `i` in zone `k`; my zone with this look at `p`, or -1 |
| `behind(w, me, foe)` | am I behind its back |
| `is_champ` `live` `has(w, i, S_..)` `much(w, i, S_..)` `held` | small questions; `much` is how strong a state is |

**Hurting and helping.**

| | |
| --- | --- |
| `strike(mut w, me, f, x, kind, slot)` | hurts all of `f`; returns how many champions it met |
| `harm(mut w, me, foe, x, kind, slot, 0)` | hurts one; returns what it cost |
| `mend(mut w, me, x, to)` | heals |
| `shield(mut w, me, to, x, secs)` | |
| `give(mut w, i, S_.., secs, amount, me)` `give_all(mut w, me, f, S_.., secs, amount)` | a state; the list with what `amount` means is in `types.slime` |
| `lose(mut w, i, S_..)` `free(mut w, i)` | takes one state away; everything bad |

`kind` is `H_BODY` (armour), `H_MAGIC` (ward) or `H_TRUE`. `slot` is the ability's own (`Q W E R`), or `ASIDE` for passives and echoes that must not prime.

**Bolts.** `shoot(mut w, me, slot, look, dir, speed, range, radius, x) -> k` flies straight and stops at the first foe. `shoot_at(mut w, me, slot, look, foe, speed, x) -> k` follows. `lob(mut w, me, slot, look, at, secs) -> k` flies high, meets nobody and calls `bolt` with -1 where it lands. Afterwards set what you need on `w.bolts[k]`: `pierce` (how many more it passes), `a`, `b` (yours), `friends` (also meets friends, `bolt` decides), `calm` (does not prime), `pos` (to start elsewhere). `share_hit(mut w, k, foe)` lets bolts loosed together, with the same `b`, strike each foe only once.

**Zones.** `lay(mut w, me, slot, look, at, radius, fuse, life, x) -> k` goes off after `fuse` seconds, hurts everyone inside for `x` once, and is gone at `life`. `lay_lane(mut w, me, slot, look, at, dir, len, half, fuse, life, x) -> k` is the same along a line. On `w.zones[k]`: `beat` (calls `zone` again and again), `follow = me`, `a`, `b`, `calm`. A zone waiting for its fuse is the warning players see, so give every slow and heavy blow one.

Bolts and zones made by one of your children call no function of the kit. Set `owner = me` on them if you need that.

**Moving others.** `push(mut w, foe, dir, far)`, `pull(mut w, foe, to, short)`, `toss(mut w, me, foe, secs, height)`, `carry(mut w, foe, v, secs)` (takes it along with your dash), `keep_at(mut w, foe, at)` (every tick: swallowed). Stone, great beasts and whoever stands firm are left alone; ask with `movable(w, i)`.

**Moving oneself.** `dash(mut w, me, dir, far, speed, how) -> secs` and `dash_to(mut w, me, at, far, speed, how) -> secs`; `how` is 0, `D_OVER` (crosses thin walls), `D_LEAP` (rises and falls) or both added. It always ends on open ground. While it lasts `w.units[me].dash_t > 0.0`; `landed_now(w, me)` is true in the one tick after it, `hit_wall(w, me)` when a wall stopped it. `blink(mut w, me, at, far)`. `wall_between(w, a, b)`. `stand(mut w, me, secs)`, `face(mut w, me, dir)`.

**Waiting and second presses.** `arm(mut w, me, slot, secs)` sends the next press to `again`; `disarm`. `hasten(mut w, me, slot, share)` takes a share of the wait off. `fresh_attack(mut w, me)`.

**Children.** `child(mut w, me, CHILD_.., at, hp, life) -> i` (-1 when the field is full), `children(w, me, CHILD_..) -> Found`, oldest first, `dismiss(mut w, i)`.

**For eyes and ears.** Casts, hits, heals, states, dashes and zones going off are told already. `show(mut w, me, A_.., secs)` plays an act for so long. `tell(mut w, me, n, at, dir)` sends `E_KIT` with your number `n` for a moment only you know about. `burst(mut w, me, at, radius, amount)` paints Bloom; every cast does a little of it by itself.

## What to keep in mind

- **A full combo takes about 60% of a soft target of the same level**, and never all of it before level 9. `arena combos` measures it.
- Anything that holds a foe for a second or more needs a warning: a wind-up, a fuse, or a bolt one can sidestep.
- Slots of `own` are cheap, comments are cheaper: say at the top what each one is.
- Chance only through `w.dice`. No clock but `w.clock`. `sine` and `cosine`, not `sin` and `cos`.
- Read what a call needs into a `let` first: `let p = w.units[me].pos` and then `burst(mut w, me, p, 2.0, 0.3)`. The compiler refuses to read `w` while lending it out.
- A verb that returns something may stand alone on its line, but not as the last thing in a block: there write `let _ = shoot(...)`.
- `let z = w.zones[k]` is a copy. Write to `w.zones[k]`.

## An example from end to end

A made-up champion with something of everything: a passive with stacks, a line, a spot with a fuse, a dash with a second press, a zone that follows and beats.

```slime
//! Example, the Ash Fox. Fighter.
//! Looks: 20 attack, 21 the thrown brand, 22 the pit (zone), 23 the ring of fire (follows her).
//! own 0-3: embers 0..1; 1 while she may leap back; ring 1..0; none. Told (E_KIT): 0 the embers are full.
use kit.*
use crate.types.*
use crate.magic.*
use crate.body.*
use crate.state.*
use crate.fight.*
use crate.bloom.*
use crate.verbs.*

const FULL: f32 = 4.0          // hits until the embers are full
const BACK_T: f32 = 3.0        // seconds in which she may leap back
const RING_T: f32 = 5.0
// the rest of `own`: 4 embers, 5 and 6 where she leapt from
pub fn base() -> Base { Base { hp: 610.0, hp_up: 95.0, mana: 300.0, mana_up: 35.0, attack: 61.0, attack_up: 3.4, armor: 30.0, armor_up: 4.0, ward: 28.0, ward_up: 1.4, rate: 0.67, rate_up: 0.024,
    regen: 1.3, regen_up: 0.13, mana_regen: 1.7, mana_regen_up: 0.12, reach: 1.8, speed: 3.95, radius: 0.55 } }
pub fn ability(slot: i32, rank: i32) -> Ability {
    match slot {
        // a brand that stops at the first foe
        0 => { let mut a = ability_new(aim(AIM_LINE, 7.5, 0.4), 40.0, per(rank, 7.0, -0.5), 0.18)
            a.aim.speed = 20.0
            a.base = per(rank, 60.0, 35.0)
            a.by_attack = 0.60
            a }
        // a pit that opens after a moment
        1 => { let mut a = ability_new(aim(AIM_SPOT, 6.0, 2.0), 55.0, per(rank, 13.0, -1.0), 0.20)
            a.aim.delay = 0.6
            a.aim.holds = true
            a.base = per(rank, 50.0, 30.0)
            a.by_magic = 0.50
            a.a = 0.8                   // seconds of root
            a }
        // over the wall, and back
        2 => { let mut a = ability_new(aim(AIM_DASH, 4.5, 0.8), 45.0, per(rank, 14.0, -1.2), 0.0)
            a.aim.moves = true
            a.aim.harm = false
            a }
        // each beat of the ring
        _ => { let mut a = ability_new(aim(AIM_SELF, 0.0, 3.0), 100.0, per(rank, 100.0, -15.0), 0.25)
            a.base = per(rank, 24.0, 14.0)
            a.by_attack = 0.14
            a }
    }
}
pub fn able(w: World, me: i32, slot: i32, mut a: Ability) {}
/// Faster on her feet while the ring burns.
pub fn tally(w: World, me: i32, mut n: Numbers) { if w.units[me].own[2] > 0.0 { n.speed *= 1.15 } }
pub fn stretch(w: World, me: i32, foe: i32) -> f32 { 0.0 }

pub fn cast(mut w: World, me: i32, c: Cast) {
    let p = w.units[me].pos
    match c.slot {
        0 => { let _ = shoot(mut w, me, Q, 21, c.dir, c.a.aim.speed, c.a.aim.range, c.a.aim.width, c.harm) }
        1 => { let k = lay(mut w, me, W, 22, c.at, c.a.aim.width, c.a.aim.delay, 1.4, c.harm)
            w.zones[k].a = c.a.a }
        2 => { w.units[me].own[5] = p.x
            w.units[me].own[6] = p.y
            dash(mut w, me, c.dir, c.a.aim.range, 15.0, D_OVER + D_LEAP)
            arm(mut w, me, E, BACK_T) }
        _ => { w.units[me].own[2] = 1.0
            let k = lay(mut w, me, R, 23, p, c.a.aim.width, 0.0, RING_T, c.harm)
            w.zones[k].follow = me
            w.zones[k].beat = 0.5
            w.zones[k].b = c.harm }
    }
}
/// The second press of the leap takes her back.
pub fn again(mut w: World, me: i32, c: Cast) {
    if c.slot != E { return }
    let from = vec2(w.units[me].own[5], w.units[me].own[6])
    dash_to(mut w, me, from, 12.0, 22.0, D_OVER)
    disarm(mut w, me, E)
}
pub fn tick(mut w: World, me: i32) {
    w.units[me].own[0] = w.units[me].own[4] / FULL
    w.units[me].own[1] = if w.seats[me].armed[E] > 0.0 { 1.0 } else { 0.0 }
    w.units[me].own[2] = max(w.units[me].own[2] - DT / RING_T, 0.0)
}
/// With all embers lit the next attack burns.
pub fn swing(mut w: World, me: i32, foe: i32, mut b: Blow) {
    if w.units[me].own[4] < FULL { return }
    w.units[me].own[4] = 0.0
    b.more += 20.0 + 6.0 * w.seats[me].level.to_f32()
}
pub fn landed(mut w: World, me: i32, foe: i32, b: Blow) {}
pub fn bolt(mut w: World, me: i32, k: i32, foe: i32) { if foe >= 0 { give(mut w, foe, S_SLOW, 1.2, 0.3, me) } }
pub fn zone(mut w: World, me: i32, k: i32, n: i32) {
    let z = w.zones[k]
    let f = foes_in(w, k)
    if z.look == 22 && n == 0 { give_all(mut w, me, f, S_ROOT, z.a, 1.0) }
    if z.look == 23 && n > 0 { strike(mut w, me, f, z.b, H_MAGIC, R) }
}
pub fn hit(mut w: World, me: i32, foe: i32, amount: f32, slot: i32) {
    if slot == ASIDE || w.units[me].own[4] >= FULL { return }
    w.units[me].own[4] += 1.0
    if w.units[me].own[4] >= FULL { let p = w.units[me].pos
        tell(mut w, me, 0, p, vec2(0.0, 0.0)) }
}
pub fn hurt(mut w: World, me: i32, by: i32, amount: f32, slot: i32) {}
/// A takedown gives her the leap again.
pub fn takedown(mut w: World, me: i32, foe: i32) { hasten(mut w, me, E, 1.0) }
pub fn fall(mut w: World, me: i32) -> bool { false }
```

## The rest of a champion

Everything else about a champion has a file of its own too, so nobody has to touch what others share:

| File | What is in it |
| --- | --- |
| `packages/cast/src/NAME.slime` | body, two extra shapes, movement, `TALL`, `FACE_AT` for the portrait. See [SCULPTING.md](SCULPTING.md) |
| `packages/view/src/fx/NAME.slime` | effects. See [EFFECTS.md](EFFECTS.md) |
| `packages/audio/src/NAME.slime` | sounds; `zone_voice` and `told_voice` say which one a zone's look and an E_KIT number make. See [SOUND.md](SOUND.md) |
| `packages/lore/src/kits/NAME.slime` | `line` (choosing screen) and `text` (tooltips, with numbers read from the ability) |
