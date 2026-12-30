# The lands

A match is played in one of three lands. The rules of fighting, the champions, relics and the two homes are the same in all of them; roads, camps, scenery, light and what is alive differ. `field.VALE`, `CROWN` and `PALE` name them, and every question to `field` takes the land first.

| | The Veilwood | The Cinder Crown | The Pale Reach |
|---|---|---|---|
| Roads | three, and a river across | two half circles round a lake of fire | one, over a sea that froze mid-wave |
| Beasts | both great ones | both great ones | both great ones, sooner |
| The match | the longest | in between | short: everybody starts with levels and gold |
| Alive in it | the ley | the ley, the lake | the ley, the northern lights |

## What is alive (`sim/src/tides.slime`)

- **Riding the ley, everywhere.** Whoever has neither struck nor been struck for 3 seconds and runs along a road on ground of the own side gets faster, up to 42 % in 2.2 seconds. A blow ends it at once.
- **The lake of the Cinder Crown.** From 1:45 on, every two minutes, it grows a skin and carries whoever walks on it for 40 seconds. In the last 6 it cracks. Whoever is still out there when it breaks burns and is thrown ashore.
- **The lights of the Pale Reach.** From 1:05 on, every 42 seconds, they come down in two places, one the half turn of the other (the first time in the middle, for both). Four seconds before, a thread and a ring say where. Whoever stands in them for the 13 seconds they last is healed, gets mana and rests abilities faster; the land there turns to the side that has them for itself.

`lake` and `lights` follow from the clock alone. The picture, the map, the sounds and the bots all ask them, so none can be wrong about it.

## Where a land is written down

| What | Where |
|---|---|
| Where one can walk, roads, camps, reeds, height | `field/src/{vale,crown,pale}.slime` |
| What lives in it | `sim/src/tides.slime` |
| Models of stones, trees, ruins | `land/src/{rocks,woods,ruins}` · `{basalt,ashen}` · `{frost,hoar}.slime` |
| Where they stand and what grows | `land/src/{plot,meadow}` · `cinder` · `frozen.slime` |
| Ground, water, lava, sea | `forge/src/{ground,ashes,snows}.slime`, `shaders/{ground,crown,pale}` |
| The sky | `heaven` in `shaders/post` |
| Light and mist | `daylight` in `view/src/frame.slime` |
| Ash, snow, the lake breaking, the lights | `view/src/fx/lands.slime` |
| Name and words | `lore/src/lands.slime`, `voice.slime` |

## Standing on the ground

Seen from high above nobody notices a stone that hangs a hand's breadth over a slope. Over a champion's shoulder everybody does. So:

- Models of scenery are open below and end at height 0. `land/src/roots.slime` draws every rim near the ground on downward, deep enough for any slope. Nothing has to be done for a new model.
- Small plants are placed at the lowest point of the round they cover.
- Champions, runelings, beasts and Spires stand upright, but each part of them is as much higher or lower as the ground under it (`lean_of` in `view/src/bodies.slime`, `standing` in `shaders/figure`). Their feet follow the ground covered, never the clock.
- `node tools/feet.mjs` puts every model in its place on the very ground that is drawn and fails when a rim hangs in the air. Run it after touching a model, a list of places or the ground.
- `node tools/wares.mjs write` measures all scenery anew (how far it reaches, what its coarser levels save). Run it after touching a model, then build again.

## A new land

1. A file in `field/src` beside the others, and a line in every function of `field/src/lib.slime`. Only Dawn's half is written down.
2. What is alive in it: `sim/src/tides.slime`, and bots that know of it (`sim/src/bots.slime`).
3. Models and places in `land/src`, the ground's pictures in `forge/src`, its shader in `shaders/`.
4. Light, sky, particles, words, as in the table above.
5. `arena trials 16` plays whole matches in every land; `arena league SEED DRAWS SKILL LAND` weighs the champions there.

At last the league: `node tools/league.mjs 300 from=5000 land=N why=1`. Who stands far off is evened out in `sim/src/footing.slime`, not in the champion's own file, which counts in every land. See BALANCE.md.
