# Light and paint

How the picture of Slimefall is lit and painted, what each material does with the numbers a sculptor gives it, and how to add one.
The code: `shaders/common` (light everybody shares), `shaders/figure` (materials and all that stands), `shaders/post` (sky, glow, tone),
`packages/view` (what is drawn, when, from where), `packages/forge/src/pigment.slime` (the strokes), `packages/forge/src/swatch.slime` (the test wall).

## The idea

Gouache, not plastic. Light is laid down in three broad groups, **shade, half tone and light**, and the borders between them are torn
along brush strokes. Everything else follows from that:

- Shade is never grey. It takes its colour from the land it stands on: violet on untouched land, wine red on Dawn's, deep blue on Dusk's.
- Folds close into colour as well (`crease`), never into black.
- Every edge can catch one of the two suns that stand at the ends of the world: a warm line on the side of the Dawn, a cool one on the side of the Dusk.
- The ground shines up. Where the Bloom holds the land, feet and bellies take its light (`ley`).
- What glows does so in its own colour. White is kept for the hottest core, a hit and a cut in the ice.

## The light model

All in `shaders/common`, in linear light. `f` is the `Frame` every pipeline is bound to.

| function | what it gives |
|---|---|
| `groups(k, lit, brush, edge, soft)` | x half tone, y full light, z nearness to the border of the shade. `k` = n·key, `lit` from `sunlit`, `brush` a stroke pattern 0..1, `edge` how far strokes push the borders (0.34 usual), `soft` how wide the borders are (0.05 hard matter, 0.3 fluff) |
| `keyed(f, g)` | the key light for those groups, with a thin warm line where shade begins |
| `sunlit(f, p, shade_map, tap)` | 1 in the open, 0 in a cast shadow: five soft compares, stable while the camera moves |
| `ambient(f, n, dawn, dusk)` | light from all around: the colour of shade for that land |
| `crease(open, dawn, dusk)` | what folds do to it; `open` is the crease shade baked into a corner |
| `suns(f, n, wrap)` | the two far suns |
| `ley(f, n, high, dawn, dusk)` | light from the ground, gone at about a unit and a half |
| `lamps(f, p, n)` | up to 24 lamps, set with `air.lamp(at, reach, ink)` before the picture is sent; effects use it. However many shine on a place, their sum has a ceiling |
| `gouache(f, ink, n, lit, open, dawn, dusk, brush)` | all of the above in one call, for matter without a shine: ground, plants, walls |
| `around(f, r, dawn, dusk)` | what polished things show: a painter's sky, a dark far edge, the glow of the land |
| `mist(f, c, p)` | the air in front of it. Always last |

`dawn` and `dusk` (0..1) are read from the bloom field at the place itself, so a figure that walks across a border changes its light on the way.

The key comes from behind left, `(-0.60, 0.74, -0.34)`: shadows fall toward the viewer and to the right, tops are bright, faces lie in half tone.
It is `air.daylight(leyfall, crackle)` in `packages/view/src/frame.slime`. The stage has its own three lights: `air.studio(land)`.

**Slimefall** (from 14:00): within eleven seconds the key turns from gold to violet, the ambient sinks by a fifth, the ground shines up stronger, and
every few seconds the sky strikes, two short flares that raise the key.

## The strokes

`X_PIGMENT`, 512x512, tiles, mip-mapped. Four patterns, all with an even spread over 0..1:

- **r** wash: broad soft pools. Shifts a colour between cool and warm.
- **g** grit: fine grain and dabs.
- **b** strokes along u. Tears the borders of the light; grain of wood, barbs, brushed metal.
- **a** cells: 0 on the crack between two cells, 1 in the middle of one.

A figure reads it three times per pixel: from the two sides that face the surface most (`lay`, no seams) and once more where the material wants it. For rough
materials that third read looks a step toward the light: where the skin falls away it is lit, which gives real relief without a normal map.
Together with one read of the bloom field and five of the shadow map that is nine reads per pixel.

Patterns live in the **model at rest** (`rest`), so paint sticks to a limb. A pattern repeats about every 1.6 units (`scale_of` says how much for each class).

## What a sculptor gives

Each corner has an ink, crease shade (1 open, 0 closed) and `gloss`, `glow`, `thin`, 0..1 each. What they do depends on the material.
Leave them at the usual `gloss 0.3, glow 0, thin 0` when in doubt; materials with a dash ignore that number.

| material | use it for | gloss | glow | thin |
|---|---|---|---|---|
| `M_PLAIN` | skin, clay, horn, mushroom | 0.2 dull .. 0.7 wet | lights up in its own ink | light through ears, fins |
| `M_BONE` | bone, antler, teeth, claws | - | lights up | a little warmth from behind |
| `M_STONE` | rock, plates of rock, ruins | - | lights up | - |
| `M_MOSS` | moss, turf on a back, soft leaves | - | lights up | light through tufts |
| `M_ICE` | ice, frost armour | - | 0.2 deep blue light .. 1 fractures blaze | above 0.6 it is clear: one sees through |
| `M_JELLY` | clear flesh, domes, sails of skin | - | 0.3 lit rim .. 1 a heart far inside | above 0.6 it is clear |
| `M_VELVET` | moths, night flowers, soft masks | - | dust and nap light up | wings: light through |
| `M_EMBER` | charcoal, cooling lava | - | 0.2 a few veins .. 1 cracked open | - |
| `M_FLAME` | hair of fire, torches, tails | 0.6 cooler and darker | 1 hotter, whiter | - |
| `M_CLOUD` | storm, manes of cloud, steam | - | 0.3 far flicker .. 1 lightning inside | - |
| `M_BRONZE` | old fittings, rivets, hinges | - | lights up | - |
| `M_BRASS` | gears, lamps, buckles | - | lights up | - |
| `M_GLASS` | lenses, lanterns, stained panes | - | light behind the glass | above 0.6 it is clear |
| `M_SHADOW` | bodies of smoke, hollows, hoods | - | violet or red light far inside | - |
| `M_PORCELAIN` | masks, dolls, tiles | - | lights up | - |
| `M_PETAL` | petals, leaves, wings of insects | 0.1 dry .. 0.6 waxy | lights up | 0.5 usual: how much sun comes through |
| `M_STEEL` | blades, plate, chain | - | lights up | - |
| `M_SLIME` | slime. Always clear | - | lights up from inside | - |
| `M_WOOD` | bark, staffs, bows. Grain runs along y | - | lights up | - |
| `M_CORE` | the one light that says whose side it is on: eyes, gems, runes of a champion. Takes the team colour | - | 0.4 calm .. 1 bright | - |
| `M_TEAM` | cloth that takes the team colour. Its ink only says how dark | 0.2 | lights up | banners: light through |
| `M_FEATHER` | feathers. Barbs run along y | sheen, 0.2 .. 0.8 | lights up | 0.4 for wings |
| `M_CRYSTAL` | raw magic, focus stones | - | 0.2 a glimmer .. 1 a lamp | - |
| `M_FUR` | fur, manes. Locks run along y | 0.2 | lights up | light through |
| `M_CLOTH` | robes, wrappings, sails | 0.2 | lights up | 0.3 thin robes |
| `M_GOLD` | old gold, crowns, trim | - | lights up | - |
| `M_RUNE` | carved signs. Keeps the painted ink | - | 0.1 asleep .. 1 awake; light runs along it | - |

What helps every one of them:

- **Inks** are painted colours, 0xrrggbb. Keep the value between 0x30 and 0xe0; the light does the rest. Two inks of different value beat two of different hue.
- **Hard things want hard edges.** Ice, crystal, stone, glass and steel work out their true facets; give them flat faces, not rounded ones.
- **Metals live from bends.** Wear shows where a surface turns outward sharply: model a bevel, it paints itself.
- **Crease shade is drawing.** It says where bronze goes green, porcelain blue, gold red, feathers dark. Put it in, even where no light would explain it.
- **M_CORE is loud.** One or two per creature, small. It is how a player tells friend from foe.

### Clear parts

Ice, jelly and glass with `thin` above 0.6, and all slime, are left out of the solid picture and drawn afterwards: first their depth alone (`P_HOLLOW`), then
themselves (`P_GHOST`), so one sees the world through them but not their own back. They throw full shadows and do not stand in their own.
Minions (meshes 30 to 37) are never searched for clear parts; do not give them any.

## An instance

Sixteen numbers, layout `figure`, buffer `B_FIGURES`:

| | x | y | z | w |
|---|---|---|---|---|
| `a` | place | | | size |
| `b` | sine of the heading | cosine | row of its bones in `X_BONES`, -1 for none | a free phase |
| `tint` | colour of its team or magic | | | magic on it, see below |
| `fx` | hit flash 0..1 | dissolved 0..1 | power gathering, about -0.3..1.4 | opacity 0..1 |

`tint.w` carries two things. Its **fraction** is how much `M_CORE` and `M_TEAM` take the tint: 0.99 for all of it. Its **whole part** is a magic lying on
the figure, `10 * magic + thickness`: magic 1 Ember, 2 Frost, 3 Storm, 4 Wild, 5 Astral, 6 Shade; thickness 0..9. A primed creature wears a thin film (about 3), a Surge
covers it (9). So `59.99` is a full cover of Astral on a creature of a team.

Under the feet lies one more instance (`P_FOOT`): a soft contact shade and, for champions, the ring. `a` place and radius of the shade, `b` slope of the ground, radius of the ring, turn.
`tint.w` is the strength of the ring, plus 2 for a foe's (heavy, four teeth) or 4 for one's own (double).

Champions have a third one (`P_WHO`): their shape alone, `tint` side, one's own, how loud the line around them is. It says where in the picture a champion is to be seen.

## The order of a picture

1. **Shadow map** 2048x2048: figures, ghosts, stones and trunks, big plants. The ground does not cast. What fades or dissolves loses its shadow in a scatter of holes.
2. **Scene**, HDR, four samples: towers, beasts and wells, stones, ground; champions hidden behind any of these as slanted strokes (`P_BEHIND`); all other figures; the outline
   of what the pointer is on; plants; sky; water; clear parts and ghosts.
3. **Effects**, a second picture on the same four samples and the same depth (`X_MAGIC`): marks, rings under feet, everything in the air. Then the shapes of the champions
   (`X_WHO`), and `meet` lays effects over the scene: a ceiling for light, champions come through, a line that says whose they are, and the land steps back (`world.w`). See EFFECTS.md, "In a crowd".
4. **Glow**: six halvings with a soft threshold, added up again from the smallest. It spreads far and stays faint; it must never lift the dark.
5. **Finish**: slight blur at the far top and near bottom, glow, exposure, a tone curve that keeps hue in the lights, saturation, a red frame when hurt, grey while dead, white flash,
   vignette, dither.

### The light picture of a phone

`stage.light`, which the page decides (`keys[13]`; `?light=0` and `?light=1` by hand). A phone draws in small tiles inside its own chip, and what costs time, heat and battery is
carrying whole pictures to memory and back. So the light picture is the same land with fewer such trips (`light_easel`, `light_magic`, `light_finish` in `packages/view`):

1. **Shadow map** 1024x1024.
2. **Scene** in the format with eleven bits, four samples, with the rings under feet. The samples are dropped as soon as they have been put together and never reach memory.
3. **Effects** with a quarter of the pixels and four samples, and the **shapes of the champions** the same way. `sift` gives each the depth of the scene to begin with, the farthest
   of four, so nothing eats into an effect, and nobody has to store it.
   Where effects cover a ring it is drawn on them once more (`P_OVER`): whose feet these are must be seen in any crowd.
4. **Glow** begins at a quarter of the size at once (`skim`), four steps instead of six.
5. `join` does what `meet` and `finish` do, in one pass and straight onto the screen. That pass has all pixels of the screen; the world before it has fewer (`keys[14]`, at most 1.75
   to a point of the page), the glass after it is as crisp as letters need.

Stones and trunks are never drawn finer than their middle level, and far ones coarser. Champions, runelings and beasts stay as they are.
`node tools/weigh.mjs fight:0-11 phone=1 save=NAME` counts passes and bytes, `light=0` the full picture on the same phone.

What to hold to in either picture: a pass begins with `wipe` 1, 2 or 4 unless it needs what is there; a target whose samples have been resolved is empty.

## Figures in motion

`packages/view/src/bodies.slime`. Fixed arrays, nothing is allocated while playing. For each unit: place and heading between the last two ticks; stride from the distance really walked;
three trailing springs for `cue.drift` and `cue.whirl` (stiff cloth, hair, long tails); one act melts into the next within 0.12 s; after death the pose holds, then the body comes
apart from the feet up in flakes of its own magic; bones are written only for what the camera sees.

`cast.tall(mesh)` decides three things: the length of a stride, when a figure is out of sight, and how high its bar hangs. Keep it honest.

## Pictures of heads

`portrait` paints one creature on a round of ground. `faces` paints all ten heads into `X_FACES` once at the start, 256x256 each, four to a row, champion `i` in column `i % 4`, row `i / 4`.
Where each head is and how close to go stands in `FACE_AT` in the champion's file in `packages/cast`: how high the middle of the face is and half the height of the
picture, both as shares of `tall`, and how far it turns away. Look at the result with `node tools/atelier.mjs faces`.

## A new material

1. Add `M_NAME` at the end of the list in `packages/wire/src/lib.slime`, with one line on what it looks like.
2. In `shaders/figure/src/lib.slime`, add a branch to `coat`. Fill what differs from the defaults of `Coat`. Think in this order: **ink** (two values and what decides between them: a pattern,
   the crease shade, the facing), **soft** and **edge** (hard matter or fluff), **shine** and **tight**, **glow**. Take patterns from `a` (the two sides) and `b` (the free read).
3. If its skin is rough, add it to `rough` and say in `high` how high the skin stands. If its strokes should run upright, add it to `strokes_stand`. Give it a size in `scale_of`.
4. If one can see through it, set `cover` and add it to `clear_part`, to `sheer` in `packages/sculpt/src/coarse.slime`, and to the line in `painted` that keeps it out of its own shadow.
5. Add a ball and a shape for it to `packages/forge/src/swatch.slime` and look at it from near and at match distance, on all three lands:

```
tools/build.sh fast
node tools/atelier.mjs paint near mats=27      close up
node tools/atelier.mjs paint wall              all of them, as small as in a match
node tools/atelier.mjs 0 fates                 flash, power, unseen, dissolving, and every magic lying on a creature
node tools/atelier.mjs 0 lands game=1          the match camera
```

It is done when someone who has never seen it says what it is at match distance, on Dawn's land and on Dusk's.

## What must not happen

- **Grey shade.** If it looks grey, the ink is too weak or the crease too flat. Do not add black.
- **Noise.** At match distance a champion is about 130 pixels high on a full HD screen, a minion 60. A pattern finer than a finger turns into glitter; mip-maps take it out, do not fight them.
- **Everything glowing.** `glow` 1 is for ultimates and cores. A body that glows all over has no form.
- **Testing `x >= 1.0` in a fragment shader** on a number that came from a corner: it arrives as 0.9999999. Use `> 0.998`.
- **Reading a texture with `sample` inside a branch.** Work out the steps first and use `sample_grad`, or `sample_level`.
