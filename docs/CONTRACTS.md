# How the pieces fit

Read [BIBLE.md](BIBLE.md) for what the game is. This says how it is built, where things go and what must not change without telling the others.

## Commands

```sh
export SLIME=/path/to/slime          # Slime 0.0.9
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
```

Look at the pictures you make. Software rendering here is slow (about a second for a 1280x720 frame) and says nothing about a real graphics card, so judge cost by draws, triangles and overdraw, not by the clock.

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

## Slime 0.0.9, what bites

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

**Budgets**, on screen at once at 60 frames on a laptop: 400 000 triangles, 250 draws. A champion up to 14 000 triangles and 40 bones, a minion up to 1 800 and 12 bones, a beast up to 9 000, a tower up to 7 000. Each model within 2 s in the forge.

**Shader bindings**: 0 `Frame`, 1 `Knobs`; textures 2 bloom field, 3 bones, 4 shadow, 5 and 6 pass inputs, 7 pigment, 8 ground map, 9 letters, 10 signs, 11 sprites, 12 depth of the scene; samplers 13 smooth, 14 comparing. `d.tap(slot, texture)` puts a texture there until changed.

**Blending**: colours leave shaders multiplied by alpha. Colour with alpha 0 is pure light. One batch can hold both.

## Between packages

- `sim`: `open_match(mut w, setup)`, `step(mut w, orders)`; then read `w.events[0..event_n]`.
- `view`: `notice` after every step, `draw` once a picture, `portrait` for the choosing screen.
- `cast`: `skeleton(mesh)`, `model(mesh, mut shape)`, `pose(mesh, cue, mut pose)`, `tall(mesh)`. Feet follow `cue.stride` (distance walked), never time. Loose parts bend by `cue.drift` and `cue.whirl`, which arrive already lagged by springs.
- `hud` returns orders; it never writes the world.

## House style

Short plain names, a comment where the reason is not obvious, no commented-out code, no version suffixes. Slime lays out blocks as the existing files do. Words players see are short and say what happens. Nothing half made is left behind: if something is not finished, say so in your report.

Commit in small steps with a plain message that says what changed, ending with:

```
Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01CzvG3Pwdu9mn9ZZSDdTcQA
```
