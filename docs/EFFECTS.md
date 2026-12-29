# Effects

Spells are the loudest thing in the picture. They are painted, not blurred: brush strokes, facets, tongues of flame, thorns, stars. This is how they are made.

- `packages/view/src/fx.slime` decides who is asked when: `feel` once a tick (events), `drift` once a picture (units, bolts, places, the land), `show_aim` for the pointer.
- `fx/engine` holds the pools and draws them. `fx/verbs` is the vocabulary. **Write effects with verbs**; go down to `Speck`, `Print`, `Form`, `Zap` only for what no verb says.
- `fx/surges`, `fx/common`, `fx/world` are what every match is full of, `fx/beasts` is the small camps and the two large minions. Each champion has a file.
- `shaders/fx` draws all of it. The 64 shapes are painted by `packages/forge/src/sprites.slime`, the meshes by `packages/forge/src/shapes.slime`.
- `fx/stage` makes up units, events, bolts and zones, and `tools/fxsheet.mjs` takes contact sheets of them.

## Look at it

    export SLIME=/path/to/slime; tools/build.sh fast
    node tools/fxsheet.mjs cast:0,0-3 at=0.05,0.2,0.4,0.8,1.5 cell=260      # Kessa's four abilities, time to the right
    node tools/fxsheet.mjs surge:0-5,2 common:0-9 out=many load=1           # load=1 prints what it cost
    node tools/fxsheet.mjs wyrm:0-5,0 at=2.2 away=23                       # the Wyrm in six magics; ,1 attack ,2 breath ,3 dive ,4 wakes ,5 dies
    node tools/fxsheet.mjs cast:7,3 foe=1 file=old.html                     # foe=1 through the eyes of the one it is done to; file= from another build
    node tools/fxsheet.mjs verb:3,0-5                                       # one verb in six magics
    node tools/fxsheet.mjs sprites                                          # every shape

The first lines of the tool list everything it knows. `common:30` is ten champions throwing everything at once: look at it after every change, for both beauty and load. `common:31` to `common:36` are Hollowhorn with two champions: its claw, the sweep, the candles, the ground, waking and dying.

## Time

An effect is a sentence with three words.

| | seconds | what it does |
|---|---|---|
| anticipation | 0.1 – 0.5 | things are drawn in: `gather`, a warning that fills, a circle being written |
| strike | 0.05 – 0.2 | one bright frame (`flash`), one hard edge that travels (`shock`, `slash`, `crown`), pieces thrown (`burst`) |
| linger | 0.4 – 2 | what is left: `stain`, `crack`, `smoke`, leaves that settle. It is dark or thin, and it wears away in pieces, never by fading to grey |

Start sharp: the first picture must already show the shape. Two things at the same moment are one thing; set `x.wait` (seconds) to put 0.03 – 0.1 between them. One effect has one hero (the spikes, the wave, the eye) and everything else is smaller or later.

`x.wait` delays, and `x.on = i` ties to unit `i`, everything added after it. Both are cleared after every hook, so an effect never has to tidy up behind itself.

## Colour

`magic` is 0 – 5 (EMBER, FROST, STORM, WILD_MAGIC, ASTRAL, SHADE) or one of PLAIN 6, EARTH 7, GOLD 8, LIFE 9, DAWN_SIDE 10, DUSK_SIDE 11, DANGER 12, SLIME 13. `hue(magic)` gives `ink` (main), `two` (second), `core` (brightest) and `deep` (shadow). Each magic also throws its own things in its own way:

| magic | throws | moves |
|---|---|---|
| Ember | tongues, sparks, coals, ash, dark curls of smoke | licks upward, bursts |
| Frost | splinters, snow, plates | flies straight, bounces, hangs; grows in facets and shatters |
| Storm | thin sparks, jags | snaps out, stops at once, forks |
| Wild | leaves, thorns, tendrils, soil | whirls and settles; roots coil |
| Astral | stars, glints, a third of them gold | circles, folds inward, falls |
| Shade | hooked wisps with a lit rim, cuts | creeps, slices, is gone |

- `cover` 0 is pure light, 1 is paint. Paint is drawn first and hides what is behind it. Give an effect both: light alone turns into fog over bright ground, paint alone looks dead.
- Ink up to 2, core up to 3. Above about 0.8 light bends toward its own hue and gains little more (see "In a crowd"). White belongs to the first tenth of a second.
- Red with a filling edge (DANGER) is only for what will hurt the one who looks. Never use it for beauty.
- A lasting place is bright while it opens and then steps back (`lasting` does this).

## Warnings

A friend's mark is thin and quiet in the colour of the side; an enemy's is red, strong, and **fills until it touches the border at the moment it lands**. The outer edge of the line is the edge of the blow. A live `Zone` with `fuse` > 0.1 is warned of by itself: a lane when `reach` > 0 (`radius` is half its width), else a disc. For anything else call `warn_disc`, `warn_lane` or `warn_fan` every picture with `grow` 0..1.

## In a crowd

When ten fight, a player has half a second to see who is where, on whose side, and what is about to hurt him. Three things see to that by themselves. An effect only has to
leave them room.

**Who comes first.** Whatever is thrown is worth as much to the player as who throws it at whom. `fx.slime` calls `x.speaks(rank)` before every hook:

| rank | what | voice when the picture is full |
|---|---|---|
| `TO_ME` | what a foe does to the player, his bolts on their way to the player, his places near the player, everything he announces | 1.00 |
| `BY_ME` | what the player does | 0.85 |
| `BY_FOES` | what foes do to others | 0.70 |
| `BY_FRIENDS` | what friends do | 0.42 |
| `BY_SMALL` | minions, beasts, Spires | 0.30 |
| `FOR_SHOW` | the land | 0.25 |

`x.full` says how full the picture is: 0 in a quiet lane, 1 when everybody fights at once. It is measured from champions near the middle and from what effects ask for, rises within a
fifth of a second and falls within one. `x.voice` runs from 1 (nobody else is there) to the number in the table, and `fling`, `lay`, `conjure`, `draw_zap`, `light` and `wake` turn it into
less light, smaller and fewer pieces and shorter lives. In a duel everything is as rich as you paint it. So paint for the duel, and never dim an effect because fights are crowded.

**Where they meet.** Effects are drawn into a picture of their own (`X_MAGIC`) and laid over the scene in one place, `meet` in `shaders/post`. There

- light that piles up bends toward its own colour and stops at a ceiling (`HOT`, `CEILING`). Fire on fire stays orange. In a calm picture this is lenient and a spark still burns white; the fuller it gets the stricter;
- strong light hides a little of what is under it, as paint does, instead of bleaching it;
- on a champion an effect is only a thin veil (`VEIL`), thicker toward the outline: magic lights him from behind. Around him it is a little darker;
- a line in the colour of the side runs along his outline (coral for the Dawn, blue for the Dusk, cream for oneself), like a painter's rim light. It is quiet when he stands alone and speaks up
  when others stand close or light lies on him; foes are sharper than friends. `Thing.who` in `bodies.slime` holds how loud.

So an effect cannot cover a champion, and need not try to avoid it. What it can still do is make a mess around him.

**Rings.** The rings under champions lie over all that lies on the ground. A friend's is one line, a foe's is heavy with four teeth, one's own is double.

**What to keep to**

- One hero, and the middle stays open. A shell is a rim and a few plates near its edge, a storm or a thicket is a ring round a free middle.
- What grows around somebody stands `clear_of(unit)` away from its middle, or a large body swallows it, and stays low on the side toward the eye: multiply its height by
  `clear_view(x, d)`, `d` the direction from the middle.
- A `flash` lasts a tenth of a second and belongs to a blow. Nothing that lasts begins with one.
- A state is one small clear sign, at the feet or over the head, never on the chest.
- Circles speak a language. **Red, filling, hard outer line**: it will hurt you. **Its own colour with a hard red line**: a foe owns it. **Thin and broken, hardly any fill**: a friend's.
  Decoration comes last, under everything, and wears away fast. Look at every effect from both sides (`foe=1`): they are two pictures. The number `much` of a warning or a `D_BORDER` decides: from 0.6 up the shader draws the foe's line, below it the friend's.

- The danger is red, the magic keeps its own colour: Tock's clock is brass in a red circle, with a red stone for every hour that has passed.
- What strikes many at once shows itself in full on champions; on a minion two sparks are enough (`kind != K_CHAMP`).
- A ring that runs out is a `D_BORDER` whose `radius` grows, laid every picture and fading by `wear`. A `D_DISC` or a flat speck fills the ground or sinks into it.

`node tools/clarity.mjs NAME` measures all this in twelve crowded moments of real matches, `node tools/clarity.mjs vs OLD NEW` puts the pictures side by side. Look at the pictures first.

## Verbs

All take `mut x: Fx` first. Places are `vec3`: `over(p, up)` is `up` above the ground at `p`, `part(x, w, i, share)` is a place on unit `i` (0 its feet, 0.5 its middle, 1 its head), `flat(v)` is back to the field. Radii and heights are in units, times in seconds.

**Thrown** – `burst(at, magic, n, speed, size)` all round · `spray(at, dir, magic, n, speed, size, spread)` along `dir`, `spread` 0..1 · `dust(at, n, speed, size)` · `smoke(at, magic, n, speed, size)`. `n` counts handfuls; each is two to four particles.

**Drawn in, rising** – `gather(at, radius, magic, n, secs)` · `climb(at, radius, magic, n, high, secs)` · `stream(from, to, i, magic, n, secs)` flies to unit `i` wherever it goes · `runes(at, magic, radius, n, high, secs)` · `haunt(at, radius, magic, rate)` small life in a place, every picture, `rate` a second.

**Light** – `flash(at, magic, size)` · `glow(at, magic, reach, secs)` a lamp on the ground and on figures · `shake(at, much)` 0.1 a heavy blow, 0.25 an ultimate, 0.5 the end of the match.

**On the ground** – `shock(at, magic, radius, secs)` a round stroke running out · `circle` a magic circle with the figure of its magic and turning runes · `crack` · `stain` scorch, frost, soot · `gust` · `sheen` (all: `at, magic, radius, secs`) · `fissure(at, dir, magic, long, wide, secs)`.

**Lasting, every picture** – `lasting(drawing, number, at, magic, radius, age, life)` with D_POOL (`number` 0 lava, 1 ice, 2 storm, 3 moss, 4 night sky, 5 ink, 6 slime, a thin skin with a thick wet lip), D_BRIAR, D_CIRCLE, D_CHART or D_RIME · `border(at, radius, team)` · `shell(at, magic, radius, high, pattern, much)` · `show(at, shape, size, angle, ink, core, cover)` one sprite.

**Shapes in the air** – `slash(at, dir, magic, size, tilt, secs)` · `dome(at, magic, radius, secs)` · `pillar(at, magic, radius, high, secs)` · `crown(at, magic, radius, high, secs)` a wall thrown outward · `whirl(at, magic, radius, high, secs)` · `spike(at, lean, magic, high, secs)` ice, root, stone or claw · `spikes(at, magic, radius, n, high, secs)` · `surf(at, dir, magic, wide, high, speed, secs)` a curling wave.

**Strokes** – `zigzag(a, b, magic, wide, limbs, secs)` lightning, redrawn every other picture · `strike(at, magic, high, wide, secs)` from the sky · `streak(a, b, bow, magic, wide, secs)` one stroke bent by `bow` · `trail(key, at, magic, wide, secs)` behind something that moves, every picture; keys from `bolt_key(i, k)` and `unit_key(i, k)`, `k` 0 – 3.

**Whole sentences** – `impact(at, dir, magic, size)` a bolt that arrives · `slam(at, magic, radius)` something that comes down · `sign(at, shape, magic, size, secs)`.

`x.many(rate)` says how many to add in this picture for `rate` a second; `x.any_way()` is a direction; `x.somewhere(p, r)` a place in a disc; `x.dice.span(a, b)`, `x.dice.luck(p)`, `x.pick()`. Use only these for chance, so every run is the same.

A borrow to know: inside `burst(mut x, ...)` no argument may read `x`. Take `x.dice.span(..)`, `x.time` or `part(x, ..)` into a `let` first.

## Shapes

`SPR_` MOTE SPARK FLAME FLAMES EMBER SMOKE PUFF ASH · SNOW PLATE SHARD CHUNK DROP FORK FORKS LEAF · FROND PETAL THORN DUST ROCK STAR GLINT COMET · RUNE + 0..7 · WISP EYE SLASH DAB STROKE BUBBLE FEATHER RING · HALO, SIGN + magic (46 is Shade's), SWIRL · CRACK SPLAT COIN BLOSSOM ROOT MOTH, two cells of noise · GEAR CLOUD BURST BLADE CLAW ARROW. Red in the sheet is cover, green the bright part, blue shading, alpha the order in which it wears away.

Traits to add up: FLAT lies on the ground, LICKS sways like fire, DIAL wears like a clock, THIN, AFLOAT does not fade at the ground, LATE dark but over the lights.
Meshes: MESH_BALL RING CONE SHARD CRESCENT DISC LANE PETAL HELIX FANG SURF TUBE. Patterns: G_VEIL ICE FIRE STONE SHADOW BARK BLADE COLUMN STORM STARS PLATES WIND. Ribbons: R_BRUSH BOLT FIRE SHADOW STARS VINE ICE WIND.

## A champion's file

Look numbers are `champion * 10 + n` for bolts and zones, 100 and up belong to everyone. `fx.slime` calls these, and each may do nothing:

    pub fn cast(mut x: Fx, w: World, e: Event)                              // E_CAST, slot e.a 0..3
    pub fn hit(mut x: Fx, w: World, e: Event)                               // E_HIT of an ability, slot e.a
    pub fn fire(mut x: Fx, w: World, e: Event, z: Zone)                     // E_FIRE: look e.a at e.at, radius e.amount; z is its zone (slot -1 if there is none)
    pub fn bolt(mut x: Fx, w: World, b: Bolt, i: i32, at: vec3, go: vec3)   // every picture; go is the way it flies
    pub fn lost(mut x: Fx, w: World, b: Bolt, at: vec3, go: vec3)           // it ended here
    pub fn zone(mut x: Fx, w: World, z: Zone, at: vec3, age: f32)           // every picture, also while the fuse burns (age < z.fuse)
    pub fn body(mut x: Fx, w: World, i: i32, at: vec3)                      // every picture while visible
    pub fn kit(mut x: Fx, w: World, e: Event)                               // E_KIT; Kessa and Mossgar have it

Kessa and Mossgar choose by look: 0 arrow, 1 charged arrow, 2 Skyshot, 3 Thornfall in flight, 4 brambles, 5 Downdraft, 6 arrow of the Volley, 7 its last burst; 10 Rootwave (a lane zone), 11 the eruption at its end, 12 Magma Shell, 13 its ring of lava, 14 the rolling of Landslide, 15 Wake the Valley, 16 a monolith. The others choose by `slot`, so any number of their ten will do as long as the bolt or zone carries its slot.

What the pictures expect of the rules beyond events:
- Kessa `own[0]` is her Static, 0..1. During the Volley `own[2]` > 0, `own[7]` is the time to its next wave and `own[8]`, `own[9]` its direction. E_KIT 0: the string is full; 1: a wave is loosed. Mossgar E_KIT 0: his tree blossoms; 1: Landslide met a champion; 2: it drove him into a wall.
- The place of Magma Shell (12) has radius 1.4, but it bursts with 3.2: `mossgar.LAVA`, which the warning uses.
- A zone that opens without an E_FIRE still gets its opening blow; one that sends E_FIRE at the same place gets it once.
- A hit with bit 16 in `b` shows nothing, because the Surge does; with bit 8 it is a burn's tick.
- Dashes are seen by `dash_t` > 0, leaps by `lift`, stances by `act` (Halvard's A_W, Kessa's A_R).
- Ability hits without a file of their own fall to `struck`, `school_cast`, `school_bolt`, `school_fire`, `school_zone` in `fx/common`, which draw something good for any magic.

## An example

A star falls, freezes the ground, and leaves ice standing.

    pub fn fire(mut x: Fx, w: World, e: Event, z: Zone) {
        let at = over(e.at, 0.0)
        let r = e.amount
        gather(mut x, at + UP, r, FROST, 10, 0.12)          // a breath before
        x.wait = 0.10
        strike(mut x, at, ASTRAL, 9.0, 0.3, 0.3)            // the hero comes down
        flash(mut x, at + UP * 0.6, FROST, 1.6)
        shock(mut x, at, FROST, r * 1.1, 0.3)               // the edge of the blow, exact
        spikes(mut x, at, FROST, r * 0.8, 9, 2.0, 1.2)
        burst(mut x, at + UP * 0.5, FROST, 12, 8.0, 0.5)
        x.wait = 0.16
        stain(mut x, at, FROST, r, 2.4)                     // what is left
    }

## Budgets

Room for 4000 particles, 256 marks, 256 shapes (40 of one mesh, light and paint apart), 96 strokes, 80 trails, 48 lamps. When a pool is full the oldest goes. In one picture an ability should stay under 150 particles, 6 marks and 25 shapes, a Surge under the same; `common:30` peaks at about 900 particles, 41 marks and 74 shapes.

What costs is area, not number: every layer of a big mark is paid for each pixel. So: one large circle, not three. Short lives. No quad larger than a champion that lives longer than half a second, unless it is the place itself. Lamps with `reach` above 10 only for ultimates.

`x.shake` moves the camera by itself and dies away within a third of a second. `x.freeze` is only a wish, in seconds: whoever keeps time may run slower while it is above 0.
