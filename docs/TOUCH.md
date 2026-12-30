# Played with fingers

Slimefall on a phone or a tablet is the same game with the same rules, against and beside people with a mouse. It is not the desktop glass made smaller: two thumbs hold the phone, they cover what they press, and there is no pointer that rests anywhere. Whoever has played an arena game on a phone should be at home at once, and whoever has not should understand it by pressing.

## How the page is held (`web/host.mjs`)

- `hold.touch`: the last hand on the game was a finger (at the start: the device has a coarse pointer). A mouse takes over the moment it moves, and back. Everything asks `pen.touch`; nothing is decided once and for all.
- `hold.lies`: held upright, the picture lies on its side and its top is at the right edge, so turning the phone is all it takes, also when the phone is not allowed to turn its pages or the app around the page does not turn. Nothing in Slime knows of it: sizes, places and edges arrive as if the page were lying.
- `hold.edges`: what a notch or a bar takes. In units: `pen.edge` (x left, y top, z right, w bottom). Nothing one must read or press lies inside; pictures and grounds run on to the rim.
- A sound, a full screen or a keyboard may begin only while a finger is being lifted.

## Fingers (`packages/pane/src/hand.slime`)

`pen.hand.fingers[0..5]`: `down`, `fresh` (came down in this picture), `gone` (lifted in this picture, `x` `y` still say where; a quick tap is both), `x y` now, `x0 y0` where it came down, all in pixels, `t` seconds since then, and `on`, the place on the glass it came down on (0 is the world).

A finger is also a `DEED_PRESS` of the left button with `finger` set, and the first one is the pointer. So everything a mouse can press in a menu works with a tap, sliders too, and nothing has to be written twice. What cannot work is resting: `pen.hot` is only true while the finger is down, and there is no right button.

A finger that just misses a place gets the nearest within 9 points. Between and beside the buttons of the right thumb it is 22 (14 for what one does not want to lose by a slip), and no touch there is ever a walk: `beside` in `touch.slime`.

## Sizes

`pen.thumb` is units to a point of the page. A point is about the same length on every phone, so what a finger presses is sized in points and what an eye reads in units.

| | points |
|---|---|
| anything one taps | at least 40 by 40, with 6 between two of them |
| an ability in a fight | 50, the great one 56 |
| the attack | 72 |
| letters | never under 11 points high (`11.0 * pen.thumb`), 13 for what one reads in sentences |

`pen.phone` is true on a screen that fits a hand (its short side under 540 points). The glass is then about **1000 to 1300 units wide and 470 to 600 high**, and each page has a layout of its own for it: fewer things, larger, in two columns rather than one long one, nothing cut off at 1000 by 470. A tablet is `pen.touch` without `pen.phone`: it gets the thumbs in a match and the shop and the settings for fingers, both as a panel in the middle; every other page is the desktop's.

## In a match

```
 map          score and land            kills  scores  gear
 gold home ping buy
                                       relic  relic    R
                                        +   eye     E
                                      +  spell   W      small
   (stick)          own bars         +  blink   Q     ATTACK
```

Left thumb walks, right thumb fights. The middle of the picture stays free.

**The stick** stands wherever the left thumb comes down in the left two fifths of the screen, below the map; at rest a faint ring shows where to begin. Its direction is the direction on the screen. Walking begins past 8 points; past 54, the rim of the ring, its middle comes along, so that turning round is never further than that. The champion slides along rock instead of running into it (`stride.slime`), turns without delay, and stands still when the thumb is lifted. A tap there walks nowhere.

**The attack**: a tap attacks, holding keeps attacking. It takes whoever the player most likely means: a champion in reach first (whoever can be felled, the one already being hit, then the weaker unless the other is much nearer), then beasts and runelings, then a Spire. Nobody in reach: it goes for the nearest foe who can be seen close by, but never into the reach of a Spire that has no runelings to strike: there only the stick leads, or a tap on the foe himself. The small one beside it is for runelings and Spires and prefers whoever falls to this blow. Walking with the left thumb always wins over chasing: moving and hitting in turn has to feel right.

**An ability**: a tap casts it at whoever it would hit best (in reach: a champion before anybody else, led if they walk; helpful ones the friend who needs it, or oneself; a leap goes the way of the stick, and where that ends at a rock along the rock; nobody in reach: toward a champion who is not much too far, else the way one looks; Blink without the stick away from the foe if one is badly hurt): `guess.slime`, one answer for each shape of aim. What takes hold of the first it meets, Oolo's arm, goes past runelings where it can. Holding and drawing aims: the finger's way from where it came down is the way and, for a place, how far, all of the reach within 60 points; the marks lie on the ground and the picture leans that way; lifting casts. A cross appears far from the thumb while one aims, and going there, or back into the middle after having aimed, lets it go. Whatever cannot be used says why, as on the desktop. While held for a moment without drawing, its words stand in the middle at the top; who has read for more than a second and lifts without having drawn casts nothing. Relics that can be used lie further up and are used the same way.

**A new rank**: round stones in an outer arc, each with the picture of its ability and a plus, as large as a finger. They are gone while one aims.

**The map** is at the top left. A finger on it looks there as long as it stays. **The world**: a tap on a foe attacks it, a tap on the ground walks there, a finger that draws moves the look, two that spread change the distance. The lens stands nearer than on the desktop, because the picture is small.

**Pings**: a button by the map; hold it and draw toward one of four, or tap it and then tap the map or the world.

**Home** is a button by the map; a second tap or the stick calls it off.

**Shop**: the gold is the button. At the spring the part that is advised can be bought with one tap beside it.

It has no second button and no double tap: tapping a relic shows it at the right, with one button there that buys it, and tapping one of one's own turns that button into the one that sells it and says for how much. The one that is advised stands first, with a button of its own. Away from the spring that one says "Go home" as soon as there is gold enough for it. Nothing scrolls.

**Scores**: a tap opens them, another one anywhere closes them. A phone shows one side in each half and a champion in two lines.

**A slip of words** (`tips.slime`) comes once a finger has rested 0.35 seconds on a thing without moving, above the hand or beside it, and goes when it is lifted. Never for what a thumb holds in a fight: those words are `words` in `thumbs.slime`.

**Words**: whatever names a key on the desktop names what to touch here ("Tap the gold"), never a key. Ask `pen.touch`. Hints for fingers are texts of their own (`hint_touch` in `packages/lore/src/voice.slime`), short enough for two lines on the smallest phone.

## Over the world

All places are functions at the head of `packages/hud/src/room.slime`: `score_at`, `row_at`, `friend_at`, `news_at`, `told_y`, `plight_y`, `stone_at`. Bars, numbers and words keep clear of them and of what the thumbs cover.

- **The score** is slim on a phone: takedowns, clock, land. The Wyrm's gifts hang beside it, the Spires are only on the map. Right of it one's own count, the button of the scores (`ID_TALLY`, tap again to close) and the gear.
- **Friends** are four heads beside the map with a ring of health, a light for an R that is ready, and the wait of whoever has fallen. On a phone they are only to be read, on a tablet a tap looks there.
- **The map** of a phone leaves out small camps and the line of one's own walk; heads and signs on it are half as large again.
- **Bars over heads** are three quarters of their size on a phone, with one state beside the head and no name of a champion. The name of a person one plays with stays.
- **Under the score** is the one place for what is told in passing: a hint or the announcer, never both, never while three cards are open. A hint for fingers has no title on a phone, goes as soon as one does what it says, and the thing it speaks of lights up; a pale thumb shows walking and aiming. What the player finds out alone is never told (`learned` in `packages/hud/src/hints.slime`), one hint that waits does not hold up the others, and one that a fight cuts short is quiet for ten seconds.
- **News** are two lines at the right, above the thumb.
- **What one is under** is a row of signs over the own bars (`plight` in `feed.slime`), and what one just did stands above it.
- **Three sigils** open by themselves only at one's own spring while one stands still. Anywhere else a stone waits between the thumbs. Open, they have the whole picture; "Later" or a tap beside them puts them away.
- **Who was tapped** has no card: the bar over the head says enough.

## The machine

- The page chooses the light picture (`keys[13]`, see LIGHT.md) where the pointer is coarse. The world is drawn with at most 1.75 pixels to a point, the glass with up to 3.
  `web/sharp.mjs` takes pixels from the world first; the glass falls to 2 only when that has not been enough.
- A match shows 60 pictures a second on a screen of 60 or 120 Hz, 90 on one of 90 for as long as the phone keeps up, else an even 45 (`pulse` in `web/sharp.mjs`); 30 in the menus once nobody has touched them for 2.5 seconds.
- What the forge made stays on the phone (IndexedDB) until there is another forge, each result from the moment it is done. Where that is not allowed everything is made anew.
- A page that comes back into sight, or onto another network, asks the relay at once whether the line still lives, and calls again if no word comes within 1.5 seconds. Messages without an answer are counted, not timed: a page that slept has not lost its line.
- Phones take the graphics card away from pages out of sight. Then everything is made again and the match goes on; if the card does not come back, one tap opens the page again.
- The sound starts with the first finger lifted, rests while the page is hidden, and is begun again after a call. Long sounds keep half their moments.

## The pages around a match (`packages/front/src/phone/`)

On a phone each page has a layout of its own, in points (`slate.point(pen)`, a little less than `pen.thumb` where a phone is too small) inside `slate.safe(pen)`, what notch and bars leave free. A tablet keeps the pages of the desktop, with other words.

- **What a mouse learns by resting, a finger learns by tapping**: `f.read` is the place whose words stand open. Tapping it again or anywhere else puts them away. The words never cover the face of the figure or what was tapped.
- **One thing at a time**: who else plays (both sides, seats, bots) is a sheet over the choice, opened by the ten small heads. How to play is a book of seven leaves; a finger that draws turns them. After a match four tabs hold what the desktop shows in one table.
- **The one thing to do next is large, at the bottom right**, under the thumb that is free. The way back is at the top left.

## Writing (tape order 26)

A phone shows its keyboard only for a real field that gets the focus while a finger is being lifted. So wherever the glass draws a line one writes in, it tells the page where: `paper(mut f, pen, r, on)` in `bits.slime` notes it, `deck.field(on, x, y, w, h)` sends it once the page is drawn (`on` 2 has the caret, 1 waits for a tap, places in pixels). `writer` in `web/host.mjs` lays an invisible `<input>` exactly there, also when the picture lies on its side; what is typed, corrected or deleted in it arrives in the game as the same events as from keys (6 a letter, 1 a key). A field that is no longer told takes the keyboard with it.

The keyboard covers the lower half of a phone held sideways, and the right end of the picture when it is held upright. So one writes at the **top left**: `slate.name_slate`, `code_slate` and the line of the talk stand in the left 60 of 100 and the upper 45 of 100, wherever the field was that was tapped. While the keyboard is up the page keeps its size, so nothing jumps.

**The talk over a match** is a small stone in the row under the map (`B_TALK`). Tapped, it becomes a line at the top; the thumbs stay free, and a tap beside it puts it away.

## Pages for fingers

They are laid out in points, not in units, so that every phone gets the same page with more or less air in it. `let t = pen.dot()` is units to a point; on a tablet a little more, as it lies further from the eye.

```
pen.dot() -> f32                          units to a point of a page
pen.leaf(ink) -> Rect                     its ground: all of a phone's screen, a panel on a tablet; gives the place clear of notches,
                                          552 by 304 points on the smallest phone, 740 by 374 on a tablet
pen.way_out(id, r) -> bool                the cross that closes it, 44 by 42 points at the right end of the head
pen.lifted(id) -> bool                    a finger that came down there was lifted just now: only then may a browser fill the screen
hud.settings(mut desk, mut pen, mut deck, r)     on touch in two columns without tabs, 500 by 210 points or more
```

Sliders and switches answer 40 points high for a finger, however small they are drawn. The settings leave out what needs a keyboard or a pointer (ways of casting, edges, the pointer) and have the size of the buttons instead (`wish.size`). They offer the full screen only where the browser has one: `k[919]` of the page, `desk.can_fill`.

## Who owns what

| file | |
|---|---|
| `packages/hud/src/touch.slime` | what the fingers mean in a match: orders, aim, camera |
| `packages/hud/src/stride.slime` `guess.slime` | where the stick leads along rock; what a tap on an ability means and how a drawn aim lies |
| `packages/hud/src/pick.slime` | whom a place on the glass means and why something cannot be cast, for both ways of playing |
| `packages/hud/src/thumbs.slime` | the stick, the attack, the abilities, small buttons, own bars |
| `packages/hud/src/plan.slime` | `plan(pen)` gives the places for both ways of playing |
| `packages/hud/src/room.slime` | the places of everything over the world, and who steps aside for whom |
| `packages/hud/src/stall.slime` | the shop for fingers |
| `packages/hud/src/{menu,scores,tips}.slime` | the other pages in a match, for both ways of playing |
| `packages/front/src/phone/`, `slate.slime` | the pages before and after a match on a phone, and where one writes |
| `web/device.mjs`, `web/sharp.mjs`, `web/audio.mjs`, the rest of `web/host.mjs` | the picture, its size and pace, the sound, loading |
| `web/host.mjs` `hold`, `input`, `writer` | the page, fingers, edges, the field for a phone's keyboard |

## Trying it

`node tools/shoot.mjs phone call:moment,0,4,0 run:0.4 shot:name` draws what a phone shows (`phone` 844x390 with a notch, `small` 667x331, `tall` 640x360, `tablet` 1024x768), and `down:0,120,280 move:0,170,280 run:0.5 shot:walk up:0 run:0.1` plays with fingers. Places are points. `call:open_page,N` opens a page without the button for it: 1 the shop, 2 the settings, 3 the scores.

`node tools/fingers.mjs` plays with fingers without a browser and says what came of it: along rock in 300 places, down a lane, all forty abilities by a tap and drawn, whom a button means in a crowd, every button, and fingers that get lost. Run it after touching anything above. `node tools/fingers.mjs match champs=0,3 draws=1,2 bots=1` lets somebody with human limits play whole matches with two thumbs, and the bot of the same strength in the same place to compare.
