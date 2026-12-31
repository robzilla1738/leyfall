# Sculpting and moving a creature

Everything needed to make a creature for Slimefall: how to shape it, colour it, hang it on bones and make it move. The bench is `packages/sculpt`, the movement kit is `packages/cast/src/rig.slime`. Two finished champions show how it all fits together: `kessa.slime` (two legs, cloth of feathers, a bow in two hands) and `mossgar.slime` (four legs, stone, a garden, three birds). `runeling.slime` shows how far 1 800 triangles go.

## 1. The rules

| | triangles | bones |
|---|---|---|
| champion (mesh 0-9) | 14 000 | 40 |
| its extra shapes (10-29) | 2 500 | - |
| small minion (30-33) | 1 800 | 12 |
| big minion (34-37) | 3 200 | 20 |
| beast (38-43) | 9 000 | 40 |
| tower, well, ruin (46-51) | 7 000 | 40 |

- Each model is made in the browser in under 2 seconds. Aim for 1.
- Models face **+z**. **+x is the creature's own left.** Feet stand at y = 0. One unit is about a metre.
- One file per creature: `rig()`, `body(mut s)`, `other(k, mut s)` for its two extra shapes, `pose(c, mut p)`, `TALL`.
- The tests in `cast/src/lib.slime` check every mesh by itself. A new creature is covered the moment it is drawn.
- Everything is our own invention. No shape, name or pose from another game.

## 2. The recipe

Work in this order, and look at pictures after every step.

1. **One sentence.** What is it, what does it want, what is the one thing everyone will remember? Kessa: "a storm bird hunter whose cloak is her wings". Mossgar: "a hill that got up, with a garden on its back".
2. **The black shape.** Eight to fifteen big forms, no colour, no detail. Look at it at `cell=120`. If you cannot tell who it is and which way it faces, detail will not save it. Push it: bigger hands, smaller waist, a crest twice as long.
3. **Big, medium, small.** One huge mass, two or three middle ones, a few small ones, and *empty places* between them. Detail gathers at the face, the hands and the weapon.
4. **The rig.** Joints go where the clay bends. Make it run before you decorate it.
5. **Colour in blocks.** Three main colours and one accent (section 5).
6. **Wares.** Feathers, straps, teeth, leaves, plates: thin meshes added on top of the fired clay.
7. **Acts.** Attack and run first; they are on screen most.
8. **The match camera.** `game=1`. What cannot be read there is wasted.

## 3. Clay

Clay is a list of forms that melt into each other, then one `fire` turns it into a mesh.

```slime
let mut c = clay(0.03, THIGH)              // size of a cell, first bone that comes in pairs (-1 for none)
c.add(egg(vec3(0.0, 1.2, 0.0), vec3(0.4, 0.5, 0.3)).pinched(0.2), glaze(0x35506au32, M_FUR, CHEST))
c.twin = true                              // from here every form is also made on the other side
c.add(limb(vec3(0.3, 1.4, 0.0), vec3(0.6, 1.0, 0.1), 0.12, 0.08).melt(0.06), glaze(0x35506au32, M_FUR, ARM))
c.twin = false
c.fire(mut s, 5000)                        // at most this many triangles
```

**Cells.** A detail needs about three cells. 0.012-0.017 for something slender or small, 0.03 for something huge, 0.02 for the head of something huge. Half the cell costs about four times the time. A big creature should be two clays: a fine head and a coarser body, each with a `shadow` where the other one is, so the crease between them stays dark.

**Forms** (all return a `Form`)

| | |
|---|---|
| `orb(at, r)` | a ball |
| `egg(at, r3)` | a ball with three radii; most of any body |
| `limb(a, b, ra, rb)` | straight, round ends |
| `cone(a, b, ra, rb, edge)` | cone, drum or stump with flat ends |
| `disc(at, face, r, thick)` | a coin |
| `brick(at, half, edge)` | a box |
| `wedge(at, half, edge)` | a box that narrows to an edge at the top: axe heads, roofs, boots |
| `hoop(at, r, out, tall)` | a ring round y: belts, collars, crowns |
| `lathe(at, [(radius, height)...])` | turned on a wheel: helmets, pots, towers, robes, hat brims |
| `tube([(place, radius)...])` | bent, any thickness along it: necks, tails, thighs, horns, serpents. Up to 15 nodes |
| `coil(at, turns, r0, r1, rise, t0, t1)` | snail shell, ram's horn, curled tail |
| `plate(at, face, up, thick, outline)` | any outline cut from a sheet |
| `petal(at, up, face, long, wide, thick, curl)` | one leaf with thickness |
| `rock(at, r3, facets, edge, seed)` | a boulder; another for every seed |
| `crystal(a, b, r, sides, tip, seed)` | root to point |
| `half(at, up)` | everything below a plane, for `keep` and `carve` |

**What you can do to a form** (chain them)

| | |
|---|---|
| `.melt(k)` | flows into what is there over `k`; 0 is a hard crease |
| `.grip(k)` | how wide the bones share the joint (usual 1.5 x melt) |
| `.bleed(k)` | 0 a clean colour line, 1 colour runs all across the melt |
| `.fine(k)` | above 1 keeps more triangles here: faces, hands |
| `.turned(pitch, yaw, roll)` `.along(axis)` `.facing(face, up)` | turn it |
| `.pinched(k)` | egg: pear shaped, wide end up for positive |
| `.tapered(x, z)` | brick: size of its top |
| `.oval(wide, high, up)` | tube, limb, hoop: not round |
| `.fluted(n, deep, twist)` `.ringed(n, deep)` | tube: grooves along it, rings of horn around it |
| `.walled(t)` | only the skin, `t` thick: hollow armour, shells, lanterns. Never thinner than two cells |
| `.crisp()` `.soft_edge()` | lathe and egg keep hard corners; plate gets a smooth outline |
| `.bowed(x, y)` `.beveled(w)` | plate: bend it back, thin its rim |
| `.again()` | a copy, to use the form twice |

**Relief** (one per form): `.cracked(size, deep, wide, seed)` net of grooves · `.plated(size, deep, seed)` uneven plates · `.ribbed(size, deep)` · `.lumpy(size, deep, seed)` · `.chipped(size, deep, seed)` bites · `.pebbled(size, deep, seed)` scales, cobbles · `.hewn(size, deep, seed)` chisel marks · `.folded(size, deep, seed)` cloth, bark.

**What you can do with a form**

| | |
|---|---|
| `c.add(form, glaze)` | join it |
| `c.carve(form, glaze)` | cut it out; the cut has this look. Lit glaze gives glowing cracks and mouths |
| `c.cut(form)` | cut it out, look unchanged |
| `c.keep(form)` | throw away all that is outside it |
| `c.paint(form, glaze, amount)` | colour whatever surface lies inside the form, with a clean line |
| `c.wear(form, glaze, amount)` | press the form's relief into what is there; grooves take the glaze. Gold in cracks |
| `c.shadow(form)` | is not there, but darkens what is near. Put one where a cape or hat will hang |
| `c.open()` ... `c.close(melt)` | a piece of its own: cuts inside touch only this piece. With `twin` off; mirror with `flip_since(mark)` |
| `c.touch(p, way)` | walks to the surface: `{at, n, bones, shares, hit}`. To set rivets, moss, scales |

**Order matters.** `carve`, `cut`, `keep`, `paint` and `wear` act on what came *before* them.

## 4. Wares

Thin things straight into the shape. Cheap, sharp, and most of what makes a figure look rich.

| | triangles |
|---|---|
| `s.vane(kind, at, way, face, long, wide, curl, g, steps)` one feather, leaf, petal, scale, tongue (`V_*`) | 8 a step |
| `s.rod(nodes, g, sides, steps)` horn, tooth, wire, whisker, leg | about 2 x sides x steps |
| `s.sweep(nodes, up, outline, hard, twist, g, steps)` any outline carried along a line | the same |
| `s.blade(spine, side, thick, ground, g, edge, steps)` sword, sickle, axe; the edge has its own glaze | 16 a step |
| `s.sheet(nu, nv, fn(u, v), thick, g, back, cols)` cape, wing, sail, crescent | about 5 x nu x nv |
| `s.turned(at, axis, profile, around, g)` goblet, wheel, gem setting | 2 x around x points |
| `s.gem(a, b, r, sides, tip, g, seed)` | 4 x sides |
| `s.slab(at, face, up, outline, thick, bow, dome, edge, g, rim)` armour plate with its own rim | 4 x points |
| `s.stud(at, n, r, tall, g, sides)` rivet, wart, berry | 5 x sides |
| `s.chain(nodes, links, g)` | 64 a link |
| `s.sign(at, face, up, size, bold, strokes, g)` a rune | 4 a stroke |
| `ball(mut s, at, r3, g, round, rings)` eyes | 2 x round x (rings - 1) |

`let m = s.mark()` remembers a place. Then `s.mirror(m, pairs)` makes the other side, `s.place(m, at, turn, size)` moves what was built at the origin, `s.brush(m, |d| ...)` hands you every corner to repaint, and `s.hush(m, c)` darkens it where it lies close to the clay `c`.

A row of feathers is a loop, and it is the irregularity that makes it live: vary length, width, angle and tint a little with `hash1(i, seed)`.

## 5. Colour

`glaze(0xrrggbbu32, M_..., BONE)` and then: `.on(bone)` `.inked(ink)` `.of(material)` `.glossy(0..1)` `.lit(0..1)` `.sheer(0..1)` `.fade(ink2, from, to)` `.chained(n, step)` `.swaying(k)`.

- **Decide light and dark first.** One value for the body, one lighter for the face and the chest, one darker for legs and underside. Squint: three patches, not thirty.
- **`fade` on everything long.** Feathers, horns, limbs, blades: dark at the root, light and warmer at the tip. It is the cheapest beauty there is.
- **No pure grey, no pure black.** Stone has violet in it, steel has blue, black feathers have teal.
- **One accent**, used three times at most, and near the face or weapon.
- **Magic leaks out.** A lit core with separate pieces around it, light in the gaps: Mossgar is an orb of lava with boulders laid around it. Use `M_EMBER`, `M_FLAME`, `M_CRYSTAL`, `M_RUNE` with `.lit`.
- **Team colour** is worn, not painted all over: `M_CORE` (a light) and `M_TEAM` (cloth) take the team's colour by themselves. A few small places.
- Lights in the dark: eyes are separate `ball`s in a carved, dark socket.

Material classes are listed with what they do in `packages/wire/src/lib.slime` (`M_*`). A material brings its own fine grain; do not sculpt what it already does (barbs, fur, scratches, veins, bubbles).

## 6. The rig

```slime
pub fn rig() -> Rig { let mut r = rig_new()
    let root = r.joint(-1, 0.0, 0.0, 0.0)          // never moves by itself: hops and knock-ups go here
    let hips = r.joint(root, 0.0, 1.1, 0.0)
    let chest = r.joint(hips, 0.0, 1.4, 0.0)
    r.string(hips, [vec4(...), vec4(...), vec4(...)], 4)   // four joints along a curve: tails, crests, capes
    let thigh = r.pair(hips, 0.12, 1.05, 0.0)              // left joint and its mirror; returns the left, right is + 1
    let shin = r.pair(thigh, 0.14, 0.6, 0.08)
    r.pair(shin, 0.14, 0.08, 0.0)
    r }
```

- **Order: single joints first, then pairs, then held things.** From the first pair on, clay mirrors bones by swapping even and odd. A single joint after the pairs would be swapped with its neighbour; only things that are never mirrored may come after them.
- Name the numbers as constants (`HIPS`, `THIGH`...) and count carefully: a `string` of 4 takes 4 numbers, a `pair` 2, `strings` of 4 takes 8.
- Bend the knee and elbow a little at rest, in the direction they should bend.
- Clay or rod along the *same nodes* as a `string` with `.chained(n, 1)` hangs on it exactly. `strings` (both sides) needs `.chained(n, 2)`.
- Hold a weapon at rest exactly where the hand joint is, and make its joint a child of that hand.

Reading and setting a pose: `p.bend(j, pitch, yaw, roll)` (pitch nods down, yaw to its left, roll to its right), `p.tilt(j, vec3)`, `p.slide(j, d)`, `p.swell(j, s3)`, `p.squash(j, k)` (keeps the volume), `p.curl(first, n, step, pitch, yaw, roll)`; `r.stand(p, j)` where a joint is now, `r.carry(p, j, rest)` where a point it carries is now, `r.face(mut p, j, q)` turn it in the model, `r.put(mut p, j, goal)` place it in the model, `r.look(mut p, j, way, k, most)`, `r.reach(mut p, upper, lower, end, goal, out)` two bones to a goal, `r.tread_on(...)` a leg with a high ankle.

## 7. Movement

**A few numbers, blended; then joints, once.** Acts never touch joints. They fill a `Puppet` (two legs) or a `Beast` (four): hips, chest, head, where the feet stand, where the hands are, how the weapon is turned, how far the cape is `open`, and four free numbers `more`. One function `settle` turns that into joints with `reach`. So any two acts can be blended and the feet still stand and both hands still hold the weapon.

```slime
pub fn pose(c: Cue, mut p: Pose) { let r = rig()
    let base = stand(c)                                      // the idle stance, breathing
    let mut a = base
    match c.act {
        1 => { a = base.walk(c, TALL, STRIDE) }
        2 => { a = base.play(wound(base), struck(base), beats(c.t, HIT, 0.10)) }
        ...
        _ => {} }
    settle(r, c, a, mut p) }
```

- **Every act leaves from the idle stance and every attack and ability comes back to it.** Tested, within 0.05 units, for acts 2-10 at the start and 2-6 at the end. Build all poses as changes of `base`. Stun and death must ease in by `c.since` or `c.t`.
- **The strike falls at `c.t == HIT` (0.35).** Rules, effects and sounds may count on it. `beats(t, HIT, hold)` gives the weights for wind-up, strike and settle. The wind-up goes *against* the blow, is held, and the strike takes a tenth of a second. Exceptions: Kessa's R looses five arrows, each at about 0.63 of its fifth; Mossgar's W draws in and bursts at about 0.88.
- **Attacks alternate** with `c.n % 2`: left and right, high and low.
- **Feet follow `c.stride`, never time.** `phase = c.stride * TALL / gait.long`. `Gait` is: `long` ground covered in a full cycle, `stay` share of it a foot stands, `high` lift, `bob`, `crouch`, `lean`, `twist`, `swing`, `narrow` how far from the middle feet land, `under` how far ahead. Heavy: `stay` 0.55, big `bob`, no lean. Light: `stay` 0.32, much lean.
- **Weight:** what lands goes down first and fast, and comes up slowly. `jolt(t, HIT)` shakes after a blow.
- **Late things.** `r.trail(mut p, c, first, n, step, give)` lets capes, tails and crests hang behind movement and turning; `r.wave(mut p, c.time, first, n, step, side, lift, beats, long)` keeps them alive. Every loose thing gets both.
- **Life at rest:** `breath(c, 0.25)`, `glance(c, 4.0)` (looks at one thing, then darts to another), `sway(c, 9.0)` (weight from foot to foot), `blinking(c)`.
- **Limits.** No joint may jump more than 0.45 of the height in a 120th of an act. Tested.

Acts: 0 idle, 1 run, 2 attack, 3 Q, 4 W, 5 E, 6 R, 7 held (stunned), 8 death, 9 going home, 10 joy, 11 spawn, 12 blink. Death ends lying still and low, as the husk that stays. Home and joy loop on `c.time`.

## 8. Other ways of getting about

Each of these was sketched on the bench and looked at while running, except where it says otherwise. The numbers are good starting points, not finished figures.

**Hopping** (slime king, tiny wizard). `hop(phase, long, stay, high)` stands on the ground, flattens, gathers itself and springs. Hang a jelly body on three joints one above the other with `.chained(3, 1)` and let the upper ones answer late.

```slime
let h = hop(c.stride * TALL / 1.7, 1.7, 0.42, 0.55)
p.slide(BODY, vec3(0.0, h.up, h.ahead) * c.pace)
p.squash(BODY, h.squash * c.pace + (1.0 - c.pace) * 0.05 * sine(c.time * 2.6))
p.bend(BODY, h.nod * c.pace, 0.0, 0.0)
p.bend(MID, h.nod * c.pace * -0.5, 0.0, 0.06 * sine(c.time * 1.9))
```

A crown is its own joint and slides up a little when the body flattens.

**Floating** (ice oracle, moth, djinn). `hover(c, rise, tilt)` gives a drift and a lean into flight. The hem, legs or tail of smoke are strings with a `trail`, so they stream behind. Keep `give` near 0.7 for a tail that hangs down: at 1.4 it swings up behind the body and is gone from the front. Something that floats has no feet to show weight: show it by what lags.

```slime
let h = hover(c, 0.08, 0.35)
p.slide(BODY, h.at)
p.tilt(BODY, h.turn)
```

**Six legs** (clockwork beetle). Three pairs of hip, knee, foot; `r.scuttle(mut p, c, TALL, gait, [hip, knee, foot, hip, knee, foot, hip, knee, foot], vec3(0.7, 1.0, 0.0))` walks them in two threes. Knees above the back, feet far out. Wing cases are one half of a `walled` egg each, on a pair of joints at the front of the back, opened with `p.bend(SHELL, 0.5 * open, 0.45 * open, 0.7 * open)` and yaw and roll negated for the other.

```slime
w.add(egg(vec3(0.0, 0.70, -0.12), vec3(0.62, 0.52, 0.86)).walled(0.07).crisp(), shell)
w.keep(half(vec3(0.02, 0.0, 0.0), vec3(-1.0, 0.0, 0.0)))     // the left half
w.keep(half(vec3(0.0, 0.66, 0.0), vec3(0.0, -1.0, 0.0)))     // the upper part
```

**A long flying body** (the Wyrm). Sculpt it straight along z as one `tube` with `.chained(18, 1)` on a `string` of 18 through the same nodes, then lay it on any curve. Put the head on a joint of its own at `path(0)`.

```slime
let path = |u: f32| { let a = c.time * 0.35 - u * 5.6
    vec3(sine(a) * 2.1, 2.3 - 1.1 * u + 0.35 * sine(a * 2.0 + c.time), cosine(a) * 2.1) }
r.lay(mut p, SPINE, 18, 1, path, vec3(0.0, 1.0, 0.0))
r.put(mut p, HEAD, path(0.0))
r.face(mut p, HEAD, facing(path(0.0) - path(0.04), vec3(0.0, 1.0, 0.0)))
```

The curve should be about as long as the body. A mane is one `vane` per half joint on the back, each on the joint below it. Blend two curves (circling, striking, coiling) *inside* `path`; never blend the joints.

**Empty armour with a greatsword.** Breastplate: a `walled` egg inside `open`/`close`, the neck `cut` away, a rift `carve`d in front, a lit `orb` inside. Helmet: a `walled` lathe with slits and a lit ball in it. The sword's joint is a child of the right hand and the sword is sculpted straight ahead through it; the left hand then goes to wherever the grip is:

```slime
let right = r.carry(p, CHEST, a.hand_r)
r.reach(mut p, ARM + 1, FORE + 1, HAND + 1, right, a.elbow_r)
r.face(mut p, SWORD, euler(a.held.x, a.held.y, a.held.z))
let left = r.carry(p, SWORD, BEHIND)          // the place on the grip where the left hand belongs, at rest
r.reach(mut p, ARM, FORE, HAND, left, a.elbow_l)
```

Both goals must be within reach of both arms, or the left hand lets go: keep the grip in front of the belly, not out to the side.

**A cape** is a `sheet` on three strings of three joints side by side: `cloth.chained(3, 1)` and `cols` 3. Folds are a small sine across `u` that grows with `v`; tears are the hem pulled up.

**Moth or bat wings** are a `sheet` on one side with `.chained(3, 2)` on `strings` that run out along the wing, then `mirror`. Beat them with `p.curl(WING + side, 3, 2, 0.0, 0.3 * x * beat, 0.9 * x * beat)`, `x` being 1 for the left and -1 for the right. `brush` cannot paint finer than the corners of the sheet: washes and borders work, an eye spot on a 12 by 12 sheet turns into a blocky smear. Lay such marks on as thin wares of their own (a very flat `turned`, or petals).

**A huge hat** is a `lathe` for the brim and a `tube` with `.ringed(5.0, 0.12)` for the point, `.chained(3, 1)` on a string so that the tip nods. Put a `shadow` disc under the brim in the body's clay, and lit eyes in the dark below it. Check from the match camera that the brim does not hide them. A hat band must stand out by a full cell or its edge comes out ragged.

**Fire** (the fox): a tail of sixty `vane(V_TONGUE)` in `M_FLAME`, `.fade` to pale yellow, `.swaying(0.6)`, turned by 2.4 radians from one to the next along a `curve`, each on the joint below it. The body stays dark `M_EMBER`, or nothing glows. Set flames on the body with `touch`, and do it *before* the legs are added or throw away hits that are too low: the ray stops at the first thing it meets.

**A body of cloud** (the djinn): overlapping `orb`s in `M_CLOUD` with `melt(0.10)` and `.lumpy`, no legs but a tapering `tube` on a string. Arms and face are smooth and firm, so the eye has something to hold.

**Towers and wells** (not sketched; Mossgar's monolith is the nearest thing) need one joint for the base and a few for whatever floats or turns. Their silhouette must differ between the teams, not only the colour. Make them of `lathe`, `brick().hewn()` and `rock`, and give the floating parts empty air around them.

## 9. Looking at it

```
export SLIME=/path/to/slime
tools/build.sh fast                                     # a few seconds
node tools/atelier.mjs 3 turn cell=300                  # eight sides
node tools/atelier.mjs 3 attack cell=240 yaw=0.6        # twelve moments of one act
node tools/atelier.mjs 3 all cell=200                   # six moments of every act
node tools/atelier.mjs 3 run game=1                     # as in a match
node tools/atelier.mjs 3 act=0 away=2.5 high=1.7        # close to the face
$SLIME test packages/cast --backend jit --filter "champion 3"
```

The last picture line says how long the model took to make. The test prints triangles and bones and must pass; run all of `packages/cast` before a commit (about half a minute, more as creatures are finished). In the report `loose` and `lost` must be 0; `inward` and `thin` small.

Judge as an art director. *Silhouette:* would it read in black at 60 pixels? *Rhythm:* is there a big, a medium and a small, and a quiet place? *Colour:* do three patches remain when you squint? *Acts:* is every pose of the strike a clear shape from the side? Does it lean, does it wind up, does something come late? Then fix the worst thing and look again. Ten short rounds beat one long one.

## 10. Mistakes everyone makes

- **Too even.** Ten boulders the same size are gravel. Make one three times as big.
- **Too timid.** From the match camera everything shrinks. Exaggerate until it looks wrong close up, then take back a tenth.
- **Detail everywhere.** Leave the thighs and the back plain.
- **Melting too much.** Stone, armour and wood want `melt(0.0)` to `melt(0.02)`; flesh 0.05-0.1.
- **Teeth, claws and horns in clay.** Under three cells they come out as crumbs. Use `rod`.
- **`twin` forgotten.** A new `clay` starts with `twin = false`; half the legs vanish.
- **`twin` on a form in the middle.** Two copies in one place. Turn it off for anything at x = 0.
- **Petals that point outward.** They look like spikes. Lay them along the ball: `way` along the surface, `face` outward.
- **Paint as decoration.** `paint` with a plain egg makes a round stain; `paint(egg.lumpy(...))` makes moss.
- **`slab` outlines** run counterclockwise seen from the front, around a middle that sees every corner.
- **A blow without a wind-up**, or a weapon hand that moves while the hips stand still. Hips first, then chest, then hand.
- **Stretching a hand to a goal it cannot reach.** `reach` stops at arm's length; bring the chest along.
- **Over budget:** first fewer `steps` and `sides` on wares, then a lower `fire`. Mossgar's clay went from 8 600 to 6 340 triangles with no loss visible at match distance.
- **Coarser levels** are made by themselves (see Levels in [CONTRACTS.md](CONTRACTS.md)). What costs most there is paint that changes from corner to corner and the rims of thin leaves, because neither may move. Clear flat areas of colour come out cheapest.
- **Slow to make:** a larger cell for the body, a fine clay only for the head.

## 11. Slime, for sculptors

- Numbers: colours and seeds need `u32` (`0x35506au32`, `7u32`), floats need the point (`1.0`).
- `f(mut p, g(p))` is refused. Bind first: `let goal = r.carry(p, CHEST, a.hand_r)`.
- Builders take the form itself: use `.again()` to use one twice.
- Functions cannot return a list as `[vec4]`; write into the `Shape` or a `mut Vec` instead.
- Change one field with `let mut b = a` and `b.chest = ...`, or `let fast = Gait { lean: 0.3, ..STRIDE }`. The second form is not allowed in a `const`.
- Files next to each other import with `use crate.rig.*`; other siblings only by name: `use crate.runeling.{runeling_rig}`.
- `println("{x}")` fills in the value without any prefix.
- Tests run with `--backend jit`; the default is many times slower.
