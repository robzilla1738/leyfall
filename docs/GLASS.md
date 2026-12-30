# The glass

Everything between the player and the world: letters, signs, panels, and what a match shows on top of the picture. Dusk-coloured enamel, old gold wire, crystal with light in it. Quiet at rest, precise, never a row of equal boxes.

| where | what |
|---|---|
| `packages/pane` | pieces: shapes, letters, signs, buttons, the pointer and the keys (`Pen`, `Hand`) |
| `packages/hud` | a match: bars, hand, top, map, news, whoever was clicked, shop, scores, sigils, settings, hints, tooltips (`Desk`) |
| `packages/lore/src/voice.slime` | words that only the glass says |
| `packages/forge/src/letters.slime`, `signs.slime`, `signs/` | paint the two sheets: X_LETTERS and X_SIGNS |
| `packages/view/src/faces.slime` | renders the ten portraits into X_FACES once |
| `shaders/pane` | one shader for all of it |

## One picture

`packages/play/src/lib.slime` does this, in this order:

```
g.pen.hand.read(x, y, buttons, inside, events, count)     // what the page heard, see hand.slime in pane
g.pen.begin(w, h, scale, g.desk.wish.size, dt)            // from here `hot` and `clicked` are true
control(mut desk, world, mut stage, mut pen, seat, k, alone)   // keys and clicks to orders, and the camera
each step: let orders = orders_of(mut desk, seat)  ->  step(mut world, orders)  ->  hear_of(mut desk, world, seat)
draw(...)                                                 // the world
faces(mut deck, stage.air)                                // once, when the models are ready
glass(mut desk, world, stage, mut pen, mut deck, seat, k, alone)
g.pen.send(mut deck, g.faced)
```

At the start: `open_desk(mut desk)`, then `recall_wishes(mut desk, kept)`. For a new match `clear_desk(mut desk)`; wishes and hints already given stay. `desk.paused` stops the rules (only alone), `desk.leaving` says the player gave up. `desk.wish.loud`, `under`, `effects` (0 to 1) are for the sound. `covered(desk)` tells whether a page lies over the world. `aiming(desk, world, stage, pen, seat)` is what to draw on the ground while an ability is held, or while the pointer rests on its cell: shape, reach, place, target, ready or not.

Orders wait in the desk until a step takes them, however many pictures lie between two steps. The hud never writes the world.

**When the rules change**, change `packages/hud/src/facts.slime` and nothing else: how a slot is aimed, what it costs, ranks by level, experience, prices, what a champion should buy. It guesses all that from `docs/BIBLE.md`; wherever the rules have a function of their own, call that one. Ability words come from `lore.ability_text`, and from `ability_line` while that is empty.

## Over a fight

In half a second one has to see: where am I, who is with me and who against me, which champion is which, who is about to fall. Everything over the world serves that, and what does not steps back.

**When it steps back.** `desk.fighting()` is true while champions within 15 of the player have hurt each other in the last 2.5 seconds; `desk.clash` follows it softly from 0 to 1, and `desk.fought[seat]` is how long ago that champion last dealt or took a blow. Both come out of the events (`notice.slime`), nobody has to report anything. Whatever new thing comes over the world asks `clash` first.

**Whose is it.** Whatever says of a champion that it is a foe is one crimson, `FOE`, whichever side the player is on: bar, frame, head, the line to its body, the map, the news. Friends have the colour of their side, `friend_ink`: a yellow gold or a sky blue, both far from the crimson and from the turquoise of the land. `champ_ink(team, mine)` and `champ_deep` choose. Shape says it a second time, for whoever does not see red and green apart: friends are round, foes are cut. The player's own is white and green. Bodies, minions, Spires and land keep `side_ink`; only the threads over foes' minions are the same crimson, a little darker. **Red never says how somebody is**, only that something is hostile.

**The bars of champions** (`heads.slime`). A plate is head, health, mana, level and signs: 178 by 53 with all of that, the player's own 218 by 61 (`PLATE`, `OWN_PLATE`).

| | the player | a friend | a foe |
|---|---|---|---|
| head | round, white rim | round, in the colour of the side | cut, crimson |
| health | green, ends in a point, a white point below | colour of the side, ends in a point | crimson, square, in a crimson case |
| under a quarter (`LOW`) | beats white, with the bar in the hand and the rim of the picture | beats toward white | beats toward white |
| one blow of mine is enough | | | `prize`: a rim of solid gold light, rays and a ring that spreads behind the plate, a skull |

- **Life that runs out beats like a heart** (`heart(time)`, two quick beats and a rest). It is the same beat in the bar over the player's head, in the hand and in the rim (`feed.edge`), so that nobody has to ask who is dying. The rim is dark wine and narrow; it brightens with the beat and never reaches a champion.
- **Never on each other** (`room.slime`). Every picture the glass clears a `Room` and takes the places that are fixed: panels, bars of great beasts, and `desk.said`, the words and cards of the picture before. Then plates look for theirs in this order: the player, who never moves aside, foes, friends. `room.aside(r, was, held, lean)` gives the nearest free place with six pixels of air on any screen (`room.gap`); it changes to another one only for a clear gain (`stay`).
- **Nor on the way there.** A `Crowd` holds the plates where they are in this picture. `crowd.walk(slide, home, goal, dt)` takes the next one from where it is to where it wants to be round the corners of the others, and out of their way when they push. So whoever comes earlier in the order is never disturbed by whoever comes later.
- **In a knot**, when four stand close together, plates shrink to three quarters (`SNUG`, the player's own a little less), carry one sign instead of three and no level. `desk.knot` goes there softly and stays 1.5 s after the last crowded picture.
- **A line** joins a plate more than about 30 away to the head it belongs to.
- **Above the bar** at most three signs, the gravest first and larger (`state_at` for the order, `matters` for which): what holds or guards somebody, never mere profit. Everything else is under the pointer. At the right end the magic it carries, glowing if the player has a different one ready.
- **The name** only when it is quiet (4 s without a blow) or under the pointer. The head says it faster.
- **Small bars**: threads. None at full health, none for one's own minions during a fight, none under or over a plate; golden ones, where one blow is enough, go below the plate instead.
- **At the edge of the picture**, a champion who fights just outside of it: head, health, a point the way it is (`outside`).

**Numbers** (`numbers.slime`): `count(mut desk, NUM_..., sort, target, at, amount)`. Only what the player does and suffers. What falls on one victim in quick order (0.95 s) is one number that grows. A crit or a blow of 13% of all health stands apart, larger. Mine to the right of the victim, what I suffer red to my left, and through the same `Room`: a number that has no free place is not drawn, so nothing is ever written across a bar. Minions: one small faint number for everything a cast does to all of them (`NUM_FAINT`), none during a fight.

**Words**: `desk.word(WORD_SURGE, magic, mine)`. For the one who set a Surge off (`surge_name`, in its colour) and the one it hit (`surge_felt`, crimson). Above the hand and above the row of what one is under, whose height `states_row` in `plan.slime` gives, and above any card that stands there. A second word pushes the first up at once and shortens it. Everybody else sees the sign burst at the bar of whoever it hit. A takedown is `WORD_FALL` while a foe is still near.

**Whatever stands across the picture tells so** with `desk.says(SAID_..., rect)`: words, banners, hints, cards. Plates and numbers keep off it, words stand above it, and `tools/bars.mjs` counts where it was.

**The announcer** waits until a fight is over. What is about people is dropped after 7 seconds, because the news has it, the rest after 25, and a line that names a time as soon as it is five seconds too late. **Hints** do not begin in a fight; one that a fight cuts short in its first five seconds comes again later, and while the shop, the scores or the menu are open none begins and the time of the one that is there stands still. **The choice of a sigil** folds into its stone when a fight breaks out and opens again afterwards, unless the player opens it himself. The card of a fall stands above it; on a glass too low for both (`cramped`) the choice stays folded until the player is back.

## Drawing with `Pen`

Units: the screen is about 1000 high, at least 1240 wide and at least 710 high, whatever its size (`pen.w`, `pen.h`). `pen.px` is one pixel. Nothing is kept: draw everything every picture, back to front. `pen.fade` makes all that follows fainter; put it back to 1.

- **Sheets**: `plate(r, enamel())` with the fields of `Enamel` changed at will: corners, two colours, the gold line, how that line fades (`FADE_*`), a second line, light from within. `pit()` is a hollow. `fill`, `frame`, `shadow` below, `shine` around, `glow` a pool of light, `gloom` a pool of dusk (put it behind words that stand on the world).
- **Corners**: `corners(a, b, c, d)` of `C_SHARP C_ROUND C_CUT C_SCOOP C_STEP C_SOFT C_NICK C_SLIDE`. `magic_corners(m)` is how each magic frames its own.
- **Light and gold**: `vessel` a crystal that fills (health, mana, any bar), `hoop` part of a ring, `sweep` a wait, `gem`, `wire` a tapering curve, `rule` a straight line, `contest` the land bar, `chart` the map, `verge` the edge of the screen.
- **Pictures**: `sign(r, SG_..., ink)` free, `sign_in` cut to a shape, `token` whichever of the two the sign needs, `head(r, champion, ...)` the painted head for everything below about 60 pixels, `face(r, champion, ...)` the rendered portrait for what is larger.
- **Colours** are in `tones.slime`: `GOLD GOLD_LIGHT GOLD_DEEP CREAM QUIET FAINT COIN GOOD BAD`, `side_ink(team)` for what belongs to a side, `champ_ink(team, mine)` for a champion, `FOE`, `magic_ink(m)`, `magic_light`, `magic_deep`; `thin`, `deepen`, `mingle`, `tint(0xrrggbb, a)`.

**Words.** Three hands, all drawn here: `carved` and `gilded` for titles, `plain` to read, `strong` for names and numbers. `.middle() .right() .edged() .lit(colour)`. `text(x, base, look, s)`, `text_in(rect, look, s)`, `fit` makes a look small enough, `prose(x, top, width, look, s)` breaks lines (each in the middle with a `.middle()` look) and returns the height; numbers and words such as *Surge*, *Bloom* or *heal* take their colour by themselves (`learn` in `draw.slime`). Put names of things through `text`, not `prose`, or "The Long Dusk" turns blue.

**Pieces** for menus (`parts.slime`, all to be seen on sheet 8):

```
pen.panel(r, stone)                       the large sheet with a stone at its head
pen.crest(x, y, reach, stone)             that stone and its wires alone
pen.divide(x, y, w)
pen.button(id, r, label, B_MAIN | B_QUIET | B_GRAVE, ready) -> bool     pressed just now
pen.tab(id, r, label, on) -> bool
pen.slider(id, r, value) -> f32           what it should be now
pen.toggle(id, r, on) -> bool             how it should stand now (not: whether it was pressed)
pen.card(id, r, on, ink) -> f32           ground of a card, gives its warmth; ask pen.clicked == id
pen.note(r, ink)                          ground of a tooltip
pen.key_cap(x, y, size, "Q")
hud.settings(mut desk, mut pen, mut deck, r)     the whole page of settings, 560 by 420 or more
```

What only pages for fingers use (`dot`, `leaf`, `way_out`, `lifted`) is in [TOUCH.md](TOUCH.md).

**Pointing.** `pen.spot(id, r)` (or `round_spot`) makes a place answer; later ones lie on top, `ID_BLOCK` (-1) only stops clicks. Then `pen.hot`, `pen.clicked`, `pen.right_clicked`, `pen.grip` (still held) name it, `in_x in_y` say where in it. They speak of the places of the picture before, so ask anywhere. Numbers of the match are in `desk.slime` (1000 to 4999): menus should take theirs from 5000 on. `warm(id, on, rate)`, `heat(id, also)` and `toward(id, goal, rate)` move softly without a field of their own.

**Keys.** `pen.hand.holds(KY_TAB)`, `pen.hand.takes(81)`: the first to ask gets a key, nobody after. Letters typed into a field arrive as `DEED_LETTER`.

## Painting a sign

Numbers are in `packages/pane/src/signs.slime` (sixteen across, thirteen down, 128 pixels; 204 to 207 are free, more need another row: `SIGN_ROWS`, and room for it in the workers, `corners` in `web/host.mjs`). The arm that paints it is in `packages/forge/src/signs/`: `marks` (magics, surges, types, spells, stats, pings, states), `heads`, `relics`, `sigils`, `kessa`, `mossgar`, `others`. The sheet of paper is 100 by 100, y upward.

```
3 => { ground_of(mut e, 3, 50.0, 50.0)                 // a painted ground; leave it out for a sign that stands alone
    leaf(mut e.q, 50.0, 48.0, 70.0, 20.0)              // a shape from motifs.slime, or your own:
    e.pen(6.0)                                         //   e.pen(width), e.q.go / to / bend / arc, e.q.done(ROUND, POINT)
    e.q.go(20.0, 20.0, 1.0)                            //   or e.q.patch([x, y, ...]) for a filled outline
    e.q.bend(30.0, 60.0, 60.0, 70.0, 80.0, 50.0, 0.4)
    e.q.done(ROUND, POINT)
    e.stand(paint(0xffffffu32, 0xaef07au32, 0x3a9a58u32))       // lays what was drawn, with its shadow: light, body, shade
    e.glint(72.0, 74.0, 15.0, 0xffffffu32, 12.0)
    e.close_in(0.5) }                                  // darkens the edge
```

`lay` paints without a shadow, `stand_lit` with light behind, `glow_on` only light, `cut` takes away, `hold` and `free` keep paint inside a shape. One idea to a sign, large, with light from the top left; it must still read at 30 pixels. New signs with a full ground belong into `has_ground`.

Letters: `carved_face.slime` and `plain_face.slime` in pane, one arm for each character, measured and painted from the same strokes. A Latin letter with a mark on it is drawn as the plain one (`plain_of`), and a field takes no letter that cannot be drawn (`drawn`). `$SLIME test packages/pane --backend jit` says whether the sheet still holds them all.

## Portraits

`view.faces` renders each champion's own model. `framing(v)` holds for every one: height of the middle of the picture and half its height as shares of the model's height, turn, tilt. **It was set for stand-in models: look at sheet 9 once the real ones are there, and change that table.**

**Heads** (`SG_HEAD + champion`, `packages/forge/src/signs/heads.slime`) are painted, not rendered: at 24 pixels the rendered ones could not be told apart. One feature fills the picture (beak, tusks, sun, two lights in the dark, fox, hat, horned mask, dial, antlers, eyes), inside a dark outline, on a ground no other champion has: teal, grass, deep blue, magenta, orange, lilac, violet, rust, frost, jade. Most frames are round, so nothing that matters goes into the corners. Sheet 9 shows them down to the size of a coin; look at them blurred.

## The pages around a match

`packages/front`: `state` says which page is open (`AT_*`) and how one gets to another, `lib` decides from `net.Link` where one belongs, `scene` prepares the land behind the page, and every page has a file. `words` holds all they say, with the name of the game (`GAME`; the tab takes its own from `web/page.html`).

- The land is always the real one. Behind the title bots play a match of their own in `Front.land`, seen from the places in `station`; for the one who is being chosen the match's own world is emptied and he stands at the `CLEARING`. `Stage.nobody` turns off what belongs to a player: rings, pain, sound of the fight.
- A page draws and answers in one call. Give each thing that can be clicked a number from `bits.slime`; `node tools/shoot.mjs ... spot:NUMBER` and `menutest` click it by that number.
- Text goes into a `pane.Entry` through `Hand.type_into`, and `Hand.hush` keeps those keys from everything else. `Pen.field` draws it. `Front.field` says where letters go.
- On a phone (`pen.phone`) the title, the friends, the choice, the results and how to play have layouts of their own in `phone/`; they share the parts and the numbers with those of the desktop, and `slate` with each other. How they think is in TOUCH.md.
- The page keeps the name and the last choice (`KEPT_*`).
- `begin`, `moment`, `sit` and `fx_try` lead straight into a match, whatever page is open.

## Looking at it

`packages/play/src/trial.slime` makes up moments of a match, standing still. `gallery.slime` has the sheets.

```
node tools/shoot.mjs 1280x720 run:0.4 call:moment,SEAT,CHAMPION,MOOD run:0.6 shot:a
   mood   0 a fight  1 nearly dead  2 fallen  3 sigils to choose  4 points to spend  5 at the spring  6 going home  7 E armed  8 stunned  9 a foe who falls to the next blow
          20+n   n champions on one spot, with every sort of state on them (22, 24, 26, 30)
call:uproar,N   0 blows and a Surge  1 a takedown  2 three at once  3 a tower  4 the Wyrm  5 the Slimefall  6 a level  7 pings  8 news  9 what killed me  10 victory  11 defeat  12 a siege  13 a Spire falls  14 the Heartwell breaks  15 two who fight just outside the picture  100+n a line of the announcer
call:hint,N     one of the hints          call:thaw   lets time run on          call:open_page,N   1 shop  2 settings  3 scores
call:gallery,N  0 letters  1 small print  2 shapes  3 large letters  4-7 signs  8 pieces  9 portraits and heads
key:p hold:tab key:esc hold:g at:510,642
node tools/bars.mjs seeds=3 until=300 size=1280x720
                                          plays matches without drawing and tells whether bars, numbers, words and cards ever touched, whether
                                          anything stood across a fight, and how calmly bars moved
spot:5001       clicks what has that number, here Play on the title (front/bits.slime, hud/desk.slime)
call:gaze,X,Y,Z,YAW,PITCH,AWAY,FOV        holds the lens of whatever land is shown; AWAY 0 lets go
node tools/hands.mjs                      presses keys and buttons without a browser and checks the orders, two seconds
```

`run` draws nothing, so what is painted only once (the portraits) is painted again before every picture: that is what the export `fresh` is for.

Costs: 700 to 1100 leaves a picture (room for 9000) in one draw, and no memory left behind.

## Things to know

- **Ctrl+W closes the tab** in every browser and no page can stop it, so Shift with Q W E R raises an ability too, and that is what the hints say.
- `Game` is larger in memory than `slime inspect layout` says (a byte in an array takes four on the web). `tools/bundle.mjs` leaves 4 MB to spare; without them the page's own buffers lay on the end of `Game` and letters went missing.
- What a `mut` method is given may not be read from its own receiver: `let n = d.ground` first, then `d.order_at(..., n)`.
