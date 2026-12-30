# Sound

Every sound is made by Slime from nothing: no recordings, no samples from elsewhere.
Spells sound like fire, ice, lightning, roots, stars and shadow. Only the soundtrack is music.

## How it runs

| where | what |
| --- | --- |
| `packages/audio` | how every sound is made, the desk that plays them, the soundtrack |
| `packages/speaker` | the same as a small WebAssembly program |
| `web/audio.mjs` | starts it: workers *make* the sounds, the audio thread *plays* them |
| `packages/view/src/ear.slime` | what is heard when, from the events of the rules; what the soundtrack should know |

1. As soon as the page opens, one worker (two on machines with more than six cores) runs `bake` for every sound, most wanted
   first (`jobs` in `packages/speaker`): interface, the instruments that begin the music, the match. All of it
   is about twenty seconds of work for one core and 139 MB of memory, 86 on phones. A sound that is not ready yet is silent.
2. The first key or click opens the audio device (`wake`). Browsers allow nothing sooner. What was made so far is waiting.
3. The game orders sounds with `Deck.sound` and tells how things stand with `Deck.mood`. The desk (`desk.slime`) mixes up to
   112 voices, 128 samples at a time, with two rooms and a limiter that sees peaks coming.
4. A hidden page fades out and the audio thread rests.

With `?harness` in the address there is no sound at all.

## Orders

`Deck.sound(kind, gain, pan, pitch, extra)`: gain 1 and pitch 1 are as designed, pan -1 is left, `extra` 0..1 is how far away it
is: duller, and more of the place around it. The numbers are in `packages/audio/src/names.slime`, by what they are:

| numbers | names | |
| --- | --- | --- |
| 1-7 | `N_MUSIC_LEVEL` `N_EFFECTS_LEVEL` `N_ALL_LEVEL` `N_PLACE` `N_WEATHER` `N_HUSH` `N_COUNTRY` | orders to the desk, no sounds; the last says which land it is |
| 688-695 | `N_LANDS` + 4 for each later land | what stands there in for the river and the leaves, and the strays of both (`afar.slime`). A new sound beyond the last needs a larger `SHELF` in `desk.slime` and `KINDS` in `view/src/ear.slime`; a test and `listen.mjs bank` say so |
| 16-34 | `N_HOVER` `N_CLICK` `N_REFUSE` `N_BUY` ... | the interface |
| 40-57 | `N_GOLD` `N_LEVEL_UP` `N_BLINK` `N_HOME` ... | a champion's life |
| 64-93 | `N_HIT_BODY` `N_CRIT`, `N_HIT_OF` `N_PRIME` `N_SURGE` + magic | blows and magic |
| 96-135 | `N_SCRAPPER` `N_SPIRE_FIRE` ..., `n_beast(beast, BEAST_*)` | runelings, Spires, monsters |
| 140-159 | `N_FIRST` `N_YOU_FELL` `N_LEYFALL` `N_WON` ... | great moments |
| 168-176 | `N_STEP_*` | feet |
| 180-197 | `N_AIR` `N_STRAY` + `AIR_*`, `N_HEART` | the land: the desk plays these itself |
| 200-359 | `n_champ(champ, V_*)` | sixteen for each champion |
| 400- | `orchestra.slime` | what the soundtrack plays on |

From Slime use the helpers in `packages/view/src/ear.slime`:

- `sound_tap(deck, N_REFUSE)`: a sound of the interface.
- `glass_heard(ear, hot, clicked, deck)`: once a picture, hovering and clicking for everything the pen draws.
- `sound_levels(ear, all, music, effects, deck)`: the settings, 0..1 each. Only changes are sent.
- `score_menu(ear, scene, dt, deck)`: once a picture outside a match; 0 the menu, 1 choosing or loading.
- `sound_hush(deck)`: when a match is left.
- `hear` and `score` are called by `notice` and `draw`.

## Adding or tuning a sound

Each file makes a family: `glass`, `battle`, `others`, `moments`, `feet`, `places`, and one file per champion. Each has

- `about(kind) -> Card`: seconds of tape, how many takes, finished loudness, how far it carries, how hard it clings to its place
  when too much sounds at once.
- `make(kind, take, tape)`: what happens on the tape.

A sound is painted on a `Tape` from materials, which are layers with a time and a gain:

- `matter.slime`: `thump` `whoosh` `quake` `rubble` `flesh` `blade` `stone` `splash` ...
- one file per magic: `ember` `frost` `storm` `wild` `astral` `shade`
- below them `tape.slime`: `air` (shaped noise), `boom` (falling deep tone), `strike` (struck matter, from tables of what bone,
  slab, hull or ice do), `crumble` and `dust` (many small grains), `creak`, `bubble`, `throat`, `whisper`, `warp`, `walls` (a
  small room), `drive` (distortion), `pass` (flying by)

`brush(pan, wide)` sets where the next layers sit. When it is done the tape is trimmed, freed of clicks and DC, and brought to
the loudness its card asks for, so gains inside `make` only matter to each other. To add a sound: a number in `names.slime`, a
line in `about`, a branch in `make`, and the place in `ear.slime` that asks for it.

Loudness, in LU: hover -38, steps -25 to -38, runelings -30, attacks -28 to -25, abilities -21 to -17, great abilities -14,
surges -12, a Spire's shot -18, moments -21 to -10.

## Listening without ears

`node tools/listen.mjs` works on `build/speaker.wasm`:

```
bank                    makes everything: time, memory, and whatever looks wrong (clicks, DC, clipping, cut off, gone on a laptop)
table champ:0 64..69     one line each: loudness, attack, length, brightness, share of low end, width
sheet NAME champ:3      a picture of spectrograms, shots/NAME.png
wav N_LEYFALL           files to play
music all 60            the soundtrack in every mood
match 4 300 60          what champion 4 hears from minute 5 on, in a match of bots: which sounds how often, and the mix
story                   music and effects apart and together
speed                   how much of a processor core it takes
tune                    is the orchestra in tune
page                    opens the finished page in a browser and measures what comes out
```

## The soundtrack

It writes itself while it plays, from material that was composed:

- `sheet.slime`: eighteen progressions of eight chords, twelve melodies of eight bars, the patterns of drums, bitten and plucked
  strings. All of it is in D minor and its neighbours, so scenes can follow each other in any order. Tests hold every melody to
  eight bars and every long note to the chord under it. `lay` spreads a chord over four voices so that all of them together move
  as little as they can; what stays in the chord is held on.
- `score.slime`: scenes. Each phrase of eight bars picks its chords, melody and who takes part. Quiet scenes rest for four to
  ten bars between phrases; most of a calm match is wind and river.
- `orchestra.slime`: the players, one recording every four to six half tones: long and bitten strings, horns, low brass, a pipe
  of breath, plucked strings, a shimmer, and drums of skin, wood and iron.

| scene | when | |
| --- | --- | --- |
| menu | no match | the whole story in four phrases: the pipe, the horns, high strings, everyone |
| choosing | champion select, loading | a pulse and a chord that will not settle |
| calm, stirring, war | by danger | from almost nothing to drums and brass |
| Wyrm, Hollowhorn | close to one that is fighting | low brass and iron; a horn in a hollow place |
| Slimefall, Slimefall war | from minute 14 | wide major chords over the deep, then all of it |
| dead | while waiting | open fifths behind a closed door |
| won, lost | after the match | once, then it lets go |

Scenes change on a bar line: at once when things get worse, at the end of half a phrase when they calm down. A blow above
-16 LU pushes the orchestra down for a moment.

The eight numbers of `Deck.mood`:

| | | |
| --- | --- | --- |
| 0 | scene | 0 menu, 1 choosing or loading, 2 the match, 3 after it |
| 1 | land | the listener's share against the other's, -1..1 |
| 2 | danger | 0..1: blows given and taken by the listener count most, foes close by a little |
| 3 | Slimefall | 0 or 1 |
| 4 | life | 0..1; under 0.3 the heart is heard |
| 5 | dead | 0 or 1: the music goes behind a door |
| 6 | outcome | 1 won, -1 lost |
| 7 | great beast | 1 the Wyrm, 2 Hollowhorn, close and awake |
