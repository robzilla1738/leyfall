# How the pieces fit

Read [BIBLE.md](BIBLE.md) for what the game is. This says how it is built, where things go and what must not change without telling the others.

## Commands

```sh
export SLIME=/path/to/slime          # see "Which Slime"
tools/build.sh                       # everything into dist/index.html, about 5 s
tools/build.sh fast                  # only what changed
tools/shaders.sh                     # shaders alone, under a second; prints errors
$SLIME check packages/NAME           # types only, instant
$SLIME test packages/NAME --backend jit
$SLIME build packages/arena --target native --release --opt speed -o build/native
build/native/arena trials            # do the rules still hold? about 45 s
node tools/league.mjs 240 why=1      # how even are the champions? see BALANCE.md
node tools/shoot.mjs run:2 shot:name        # play without a screen, save shots/name.png
node tools/shoot.mjs 1600x900 right:900,300 run:3 key:Q shot:q stats
node tools/atelier.mjs 0 turn               # any model from eight sides
node tools/atelier.mjs 0 all                # six moments of every act
node tools/atelier.mjs 0 attack game=1      # as seen in a match
node tools/weigh.mjs title siege shots=NAME # triangles, draws and corners by kind of thing and by pass; the places are listed in the file
node tools/weigh.mjs vs NAME OTHER          # two of those side by side, and what differs in each picture
node tools/weigh.mjs page                   # seconds until the title, work of the forge, memory
node tools/sharp.mjs                        # how sharp made-up machines draw over a minute (web/sharp.mjs), under a second
```

Look at the pictures you make. Software rendering here is slow (about a second for a 1280x720 frame) and says nothing about a real graphics card, so judge cost by draws, triangles and overdraw, not by the clock.

### Which Slime

The finished game is built with Slime `6194d74f` of 30 December 2026, the newest state (branch `v0.1.0/integration`, which calls itself 0.0.10) that the game runs on. It plays the same match as a build with 0.0.9, bit for bit, in all three lands. It is a sixth larger and slower: after every sum and product of a program it makes sure that a number that is none looks the same everywhere, so a picture in play costs 2.4 ms of the processor here instead of 1.9 and a match without pictures runs at two thirds of the speed. `@fast_math` on a function takes that out; nothing needs it yet. While working, 0.0.9 is quicker: `check packages/play` takes it 3 seconds and the newest one 50. The code must please both. What the newest one asks for beyond 0.0.9: a `pub fn` that prints or reads the clock says so (`uses { Console }`), and nothing may keep a whole `World` in a `Vec` where it is built with `--target native`: a helper would take it by value and clang needs minutes. `packages/arena` does (see `place.slime`), so it is built with 0.0.9.

Shaders are the exception. Since 30 December 2026 (`6194d74f`) that branch makes the arithmetic of shaders exact to the last bit: every sum and product becomes a call of a function. The page grows from 13 to 25 MB and its own notes put sines at 2 to 60 times the cost, which no phone can pay. The way out, `@within(ulps)`, exists inside the compiler but cannot be written in a `.slime` file yet. Until it can, the shaders are made with the state before it, `cddde599`: `SLIME=…/newest SHADE=…/cddde599 tools/build.sh`. `tools/shaders.sh` stops when it finds exact arithmetic.

The state after it, `30925b19` ("V02: proved facts, boundary NaN deferral"), does not work yet. Two things: it writes `range(...)` on parameters, which needs clang 19 or newer (with 18 every package stops at "expected ')' at end of argument list"), and built with clang 20 the game stops with `unreachable` in the Pale Reach: `wyrm.aura` → `Fx.fling` → `height` → `noise2`, most likely in `trunc_i32` of a number that is none. `6194d74f` with the same clang 20 plays the same match to the last bit, so it is that change. It would make a picture in play about a tenth cheaper. Before going to a newer state: play all three lands in both builds and compare the hashes of the world.

## Packages

| Package | What it owns | May use |
| --- | --- | --- |
| `kit` | numbers, easing, noise, dice, quaternions | |
| `wire` | the tape, packed corners, mesh, texture and pipeline numbers | kit |
| `field` | where one can walk, lanes, towers, camps, reeds, height | kit |
| `sim` | the rules. `types.slime` is the whole state. No drawing, no sound, no text | kit field |
| `lore` | names, tooltips, all words about champions, relics, sigils; numbers come from `sim` | kit sim |
| `sculpt` | the potter's bench: shapes from numbers | kit wire |
| `cast` | skeleton, body, movement of every creature: one file each | kit wire sculpt |
| `land` | scenery: ground, water, stones, plants | kit wire field sculpt |
| `forge` | wasm: runs `cast` and `land` once in browser workers | |
| `view` | camera, light, passes, effects (`fx`), sound orders (`ear`) | all above |
| `pane` | interface kit: shapes, letters, signs | kit wire |
| `hud` | what is on the glass: bars, hand, map, shop, menus | pane view sim lore |
| `front` | the pages around a match: title, choosing, rooms, results, how to play, chat | pane hud view sim lore net |
| `audio` | how every sound and the music are made, sound numbers | kit |
| `speaker` | wasm: runs `audio` in the browser's audio thread | audio |
| `net` | lockstep and the words sent between players | kit sim |
| `play` | wasm: `boot` and `frame`, ties all together | all |
| `arena` | native, not part of the game: whole matches between bots, trials of the rules, see `src/main.slime` | kit field sim |

`shaders/common` is shared by the other shader packages. A shader package is built alone: entry points must be in its `lib.slime`, and functions that take textures must be private and in the same package.

`web/` holds a host that knows nothing about the game. If you want to change `web/device.mjs`, you probably want a new tape order instead; say so in your report.

## Rules that keep the game honest

- `sim` is deterministic: same `Setup` and same orders, same match, on every machine. No clocks, no randomness but `w.dice`, no reading from `view`. Use `kit.sine`, not `sin`. Iterate in index order. Floats are fine; WebAssembly is exact.
- State lives in the structs reachable from `play.Game`, in fixed arrays. It starts as zeros. `Vec` is fine inside a function as scratch, never in state.
- Drawing between ticks: `old + (pos - old) * k`.
- Everything drawn or heard follows from `World` and its `events`. The rules never wait for a picture.

## Slime, what bites

- **Never build or return a big array by value** (`Fx { spark: [0.0; 65536] }`): the C compiler eats all memory. Take `mut x: Thing` and set fields in place. A few hundred elements are fine.
- **No `[u8; N]` in state.** The compiler gives each cell four bytes, `slime inspect layout` counts one, so the page allocates too little for `Game` and other buffers overlap it. Use `[i32; N]`: it costs the same.
- `use pkg.*` brings names in flat; there is no `pkg.name(...)` for another package. Clashing names are an error: `use cast.{pose as move_body}`. Inside a package `module.name(...)` works.
- Array indices are `usize`: `a[i.to_usize()]`, `for i in 0usize..10usize`. Shifts take `u32`. No `as`; use `.to_i32() .to_u32() .to_f32() .trunc_i32() .to_bits()`. Whole-number overflow stops the program: use `wrapping_add`, `wrapping_mul`.
- `mut` parameters are written `f(mut x)` when called. A `mut` parameter changes the caller's value; a plain one is read only. Fields can be passed: `f(mut s.fx)`.
- `if` and `match` are values. `match` arms sit on their own lines or end in commas, and must cover everything (`_`).
- `&&` binds tighter than `||`. A line that ends in a binary operator goes on.
- No unary minus trouble: `0.0 - x` where `-x` is refused.
- Structs with `Vec` cannot be in exported signatures. `[f32]` arguments arrive as pointer and count; `mut [f32]` as one pointer to both.
- Text: `"..."`, with `{x}` inside for values.
- `$SLIME explain E0308` explains any error. `$SLIME guide` is the language on one page. Real programs to learn from: `/home/user/age-of-slime`, `/home/user/robzilla1738/slimeworld` (read only).
- In shaders: no `mat4(...)` from rows and no matrix times number; `unit()` from `common` instead of `normalize`; `depth.compare(tap, uv, z)`; `t.load(vec2i, 0)`; `t.sample_level(s, uv, 0.0)`. One sampler per texture in an entry point.

## Formats

**Corner** (32 bytes, `sculpt.Shape.corner`): place, normal with `bend`, painted colour with crease shade, surface (gloss, glow, thinness, material class `M_*`), four bones and shares. Triangles wind counterclockwise from outside. Models face `+z`, `+x` is their own left, feet at `y = 0`. A champion is about 1.6 to 2.4 tall, a minion 0.8, a tower 6.

**Figure instance** (four vec4): place and size; sine and cosine of the heading, bone row (-1 none), phase; tint and how much of it; white flash, dissolve, extra glow, opacity.

**Budgets**, on screen at once at 60 frames on a laptop: 400 000 triangles, 250 draws. A model at its finest: a champion up to 14 000 triangles and 40 bones, what belongs to one 2 500, a small minion 1 800 and 12 bones, a large one 3 200 and 20, a beast 9 000, a tower 7 000, a Heartwell 9 000, a ruin 3 000 (`budget` in `cast` holds everybody to it). Each model within 2 s in the forge.

What pictures of 1280x720 ask for now (`tools/weigh.mjs`), triangles and draws: title 136 to 356k and 80 to 153 (388k and 153 in the heaviest picture of its glides); choosing 187k and 90; results 221k and 91; a lane 141 to 207k and 75 to 98; the wilds 108 to 262k and 69 to 104; a siege 257k and 115; the twelve fights of `tools/clarity.json` 205 to 375k and 99 to 150. Keep a match below 380 000, so that a new effect still finds room.

**Levels.** Sculpt a model once, at its finest. The forge makes the rest of it (`packages/forge/src/levels.slime`) with `sculpt.coarser`, which pulls corners together where shape, paint, light and bones change least; all levels share one list of corners. A mesh word names the model and which pieces of it to draw: `level_whole(mesh, MIDDLE)`, `level_solid`, `level_clear`, `level_shape`, `level_caster` in `wire`; a plain mesh number is the whole model at its finest.

- In a match everything keeps one level, however the lens moves, so nothing pops: creatures their middle one, props their finest.
- Where nobody plays, distance decides (`CLOSE`, `OFF`, `FAR_OFF` in `view`), measured from `Stage.post`. Whoever moves the lens there sets `post = lens.post(words)` once for the whole glide, from where it ends. Props and plants then keep their level until `post` is set anew, and so does each kind of creature from when it is first seen. `words` is how much of the left side stands in dusk behind writing: things there count as farther.
- A level costs a draw. `land.gather` joins levels that would save little with the next finer one; it knows from `SAVES` what each saves, and a test in `forge` says when a changed prop or plant no longer fits its line.
- Champions are drawn at their finest in the choosing screen and in portraits.
- A pass gets only what it needs: shadows `level_caster`, the opaque pass `level_solid`, the see-through passes `level_clear`. A new material one can see through must be in `sheer` (`packages/sculpt/src/coarse.slime`) as well as in `clear_part` (`shaders/figure`).
- Things outside the picture are not in the lists of `land.gather` and `Troupe`: `lit` ones are those whose shadow still falls into it.

**Shader bindings**: 0 `Frame`, 1 `Knobs`; textures 2 bloom field, 3 bones, 4 shadow, 5 and 6 pass inputs, 7 pigment, 8 ground map, 9 letters, 10 signs, 11 sprites, 12 depth of the scene; samplers 13 smooth, 14 comparing. `d.tap(slot, texture)` puts a texture there until changed.

**Blending**: colours leave shaders multiplied by alpha. Colour with alpha 0 is pure light. One batch can hold both.

## Between packages

- `sim`: `open_match(mut w, setup)`, `step(mut w, orders)`; then read `w.events[0..event_n]`.
- `view`: `notice` after every step, `draw` once a picture, `portrait` for the choosing screen.
- `cast`: `skeleton(mesh)`, `model(mesh, mut shape)`, `pose(mesh, cue, mut pose)`, `tall(mesh)`. Feet follow `cue.stride` (distance walked), never time. Loose parts bend by `cue.drift` and `cue.whirl`, which arrive already lagged by springs.
- `hud` returns orders; it never writes the world.
- **The view over the shoulder** is a lens and another pair of hands, never another rule. `desk.eye` (hud) says whether it is on and where one looks; `hud/gaze.slime` turns it, `hud/shoulder.slime` is `control` for mouse and keys, `hud/touch.slime` serves both views; what goes out are the same orders. `view/camera.slime` puts the lens behind the champion: only the land blocks it, whatever else stands between fades (`in_way` in `view/bodies.slime`). What is only right from above must ask `air.w` or `Troupe.low`. `tools/hands.mjs` walks, turns, casts and strikes in it.
- Pictures from down there: `g.key('v')` in `tools/harness.mjs`; whatever hangs over the ground is found by `tools/feet.mjs`, whoever does not touch it by the test "whoever has feet stands on them" in `cast`.

## House style

Short plain names, a comment where the reason is not obvious, no commented-out code, no version suffixes. Slime lays out blocks as the existing files do. Words players see are short and say what happens. Nothing half made is left behind: if something is not finished, say so in your report.

Commit in small steps with a plain message that says what changed, ending with:

```
Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01CzvG3Pwdu9mn9ZZSDdTcQA
```
