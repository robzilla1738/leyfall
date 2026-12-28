# Evensong: the bible

> Twilight has gone silent. Two choirs sing the land back to life, each in its own colours, and only one song can finish the evening.

A 5v5 arena game: three lanes, a wild garden between them, towers, minions, levels, items and one great bell to break at the far end. Played alone with bots, or with friends in lockstep.

Three things make it its own game and not a copy of another one.

1. **The land is the scoreboard.** The world begins silent and colourless: the *Hush*. Where a team fights, its *Bloom* grows. Flowers push out of the ground, moss changes colour, the light itself turns. You can read the whole match from the ground.
2. **Abilities are notes.** Each one that hits a foe leaves a Root, a Third or a Fifth on them. Three different notes make a **Chord**, which bursts. One player can play a chord with a perfect combo. Two players do it faster.
3. **Nobody is a person.** The fighters are *Voices*: living things made of paper, ink, ember, brass, pearl, cloud, moss and slime.

---

## 1. Look

**In one line: a lantern-lit diorama of living materials, painted in gouache.**

Not realistic, not cel-shaded, not chunky-fantasy. No human figures, no faces with noses and lips, no armour, no swords, no medieval houses. If a screenshot could be from another game, it is wrong.

### Principles

- **Big calm shape, one sharp accent.** Every form is a large smooth volume (egg, shell, seed pod, river stone) with one calligraphic accent (a crest, a hook, a frond, a horn). Silhouette first: each Voice must be known from a 60-pixel black cut-out.
- **Lit from inside.** Every living thing has a *song-core*: a warm or cool light inside its body that leaks through thin places, brightens when it casts and dims when it is hurt.
- **Shadows have colour.** Never grey or black. Shadows fall to plum, deep teal or indigo; lights rise to apricot, cream or pale aqua. The hue moves as the value moves.
- **Painted, not plastic.** Broad value groups with soft, slightly broken edges, as if laid with a wide brush. Light fine-grain pigment in the mid-tones. No noisy photo textures, no uniform speckle.
- **Quiet ground, loud actors.** The ground sits in the middle of the value range with low contrast. Voices carry the darkest darks, the lightest lights and the most saturated colour. Effects are brighter than everything, and brief.
- **Depth through air.** Thin luminous mist in low places, drifting motes and petals, a soft falloff at the far edge of the view.

### Palette (sRGB)

| Use | Colours |
| --- | --- |
| Hush (unclaimed) | moss `#5b6b68`, stone `#8a8f93`, pale lichen `#a9b3a6`, shade `#2f3447`, mist `#b9c3d1` |
| **Aubade** (dawn, team 0) | coral `#ff7a5c`, apricot `#ffb26b`, saffron `#ffd166`, rose `#f2688b`, leaf `#8fae4e`, shade `#6b2f4a`, light `#ffe9c9` |
| **Nocturne** (night, team 1) | cyan `#4fe0e6`, ultramarine `#3f63e8`, violet `#9a6bff`, orchid `#d77bff`, leaf `#1f7f86`, shade `#1b2250`, light `#cfeaff` |
| Wild (neutral) | jade `#6fd6a0`, bone `#e9e2cf`, amber `#e0a24a` |
| Gold / reward | `#ffd98a` on `#5a3b1e` |
| Danger (enemy telegraphs) | `#ff4d6d` with a white-hot edge |

Team colour is always readable from three things at once: health bar, ground ring, and the tint of the song-core. A Voice keeps its own material colours on either team.

### Light

Two suns that never move: a low **dawn** light from the Aubade corner (south-west), warm, and a cool **moon** from the Nocturne corner (north-east). The key light and its shadow come from the north-west, high, neutral-warm, so shadows fall down-right on screen. The Bloom under a surface decides which ambient it receives: apricot bounce on Aubade ground, teal-violet bounce on Nocturne ground, silver-grey in the Hush.

### Motion

- Nothing alive is ever still: breath, sway, blink, drift.
- Every action has **anticipation, strike, settle**. The strike is fast (2 to 4 frames), the settle long.
- Loose parts (tails, ribbons, ears, bells, leaves) follow late. Springs, not keyframes.
- Weight reads through timing: Tumulus lands every step, Vesper never quite touches the ground.
- Impact: flash, brief freeze, squash, particles thrown along the hit direction, then quiet.

---

## 2. The place

The **Hushlands**: a round basin 120 units across, an ancient garden asleep under dusk. Smooth river-stones the size of houses, giant half-buried seashells, seed pods, arching roots, standing chimes, still mirror-water. Walls between paths are made of these, never of masonry bricks or fantasy ruins.

Coordinates: `x` east, `z` south (down the screen), `y` up. The sim uses `vec2(x, z)`. Playable field is `-60..60` on both axes. The map is symmetric under a half turn, `(x, z) -> (-x, -z)`.

| Place | Where (Aubade side, the other is the half-turn) |
| --- | --- |
| Aubade heart (the **Heartbell**) | `(-46, 46)` |
| Aubade fountain | `(-54, 54)` |
| Top lane | from the heart north along `x = -45`, rounding the corner near `(-42, -42)`, then east along `z = -45` |
| Mid lane | straight from `(-46, 46)` to `(46, -46)` |
| Bottom lane | from the heart east along `z = 45`, rounding near `(42, 42)`, then north along `x = 45` |
| Towers, camps, reeds, roads | see `packages/field`, the one place that defines them |
| **The Still** (river) | from `(-42, -42)` to `(42, 42)`, about 9 wide, ankle deep, crossing mid at the origin |
| Moon Koi pool | `(25.5, 19.5)`, beside the river, bottom half |
| Choirmaster's stage | `(-25.5, -19.5)`, beside the river, top half |

The land between lanes is the **Wild**: winding paths between stones and roots, tall reeds that hide whoever stands in them, and camps.

---

## 3. Rules of play

Tick rate 30 per second. One unit is about a metre. A Voice walks about 3.9 units a second, melee reach is about 1.7, ranged reach about 5.5 to 6.

### A match

- About 15 minutes. Minion waves from 0:20, every 25 seconds, three lanes.
- Break the enemy Heartbell to win. A lane's inner tower must fall before the heart towers can be hurt; both heart towers before the bell.
- At 14:00 **Evensong** begins: Bloom spreads twice as fast, towers lose armour every minute, respawns lengthen. No match goes forever.

### Bloom

A grid of 96 x 96 cells holding a value from -1 (Nocturne) to +1 (Aubade).

- Champions, minions, towers and the bell radiate their colour. Abilities, last hits and takedowns *burst* it. It creeps outward from strong growth and slowly fades where nobody sings, except round standing towers.
- **On your own Bloom:** +8% move speed, faster health and mana regeneration out of combat, and your team sees that ground.
- **On theirs:** no regeneration out of combat, and they see you unless you stand in reeds.
- The share of land each side holds is shown in the duet bar at the top of the screen and drives the music.

### Notes and chords

- Q is a **Root** (circle, `#ffb26b`), W a **Third** (triangle, `#4fe0e6`), E a **Fifth** (diamond, `#d77bff`). R fills whichever is missing.
- An ability that strikes an enemy Voice or an epic beast leaves its note for 4 seconds.
- Three different notes: **Chord**. It deals `50 + 14 x level` plus 5% of max health as spirit damage, and everyone who gave a note gets 1.5 s of +25% speed and 12% of max mana. The same target cannot be chorded again for 6 seconds.

### Growth

- Level 1 to 15 by experience shared nearby. Q, W, E have 4 ranks, R has 3 (levels 5, 9, 13).
- Gold from last hits (a chime in key), takedowns, assists, towers, beasts and a slow trickle.
- **Relics**: six slots. Components (300 to 500 gold) build into finished relics (2200 to 3200). Bought at the fountain.
- **Verses**: at levels 3, 7 and 11 the match offers three small rule changes; pick one. (*Every third cast costs nothing. Your Bloom slows enemies. Takedowns reset your Leap.*)
- Everyone has **Leap** on D (short blink, 180 s) and one chosen **Grace** on F: *Mend* (heal self and nearest ally), *Hurry* (haste), *Hollow* (brief shield), *Snare* (slow and reveal a target).

### Numbers

Attack, Spirit, Armor, Veil (spirit armour), Haste (ability cooldown), Attack speed, Crit, Move speed, Life steal, Penetration. Damage after armour is `100 / (100 + armour)`.

A level 1 Voice has about 600 health and 60 attack. Trades should take two or three exchanges to become lethal; a full combo from an equal opponent takes about 60% of a soft target's health, never 100% before level 9.

---

## 4. The Voices

Id, name, title, role. *Look* is the brief for the sculptor. *Kit* is the brief for the rules. Keep both; numbers may be tuned.

### 0 · Oru, the Lantern Heron · marksman
**Look.** A tall heron built like a paper lantern: ribs of dark bamboo, body of cream washi paper that glows from the flame inside its chest, folded-paper wings, black stilt legs, a long S neck, a crest of three curling paper ribbons, brass beak tip. Light flickers through the paper with each breath; feathers are pleated fans.
**Moves.** Slow, precise, one-legged idle. Runs with long bouncing strides, wings half open. Attacks by snapping the neck forward, flinging a burning quill.
**Kit.**
- *Wick (passive)*: attacks and ability hits feed the flame, up to 5. At 5 the next attack throws three quills.
- *Q Quillfall*: a piercing line of burning quills, range 9.
- *W Paper Moon*: floats a lantern to a spot; it lights a 2.6 radius for 5 s, revealing and slowing; Oru has +1.2 range against enemies inside.
- *E Updraft*: a short wing-hop; gust shoves adjacent foes, next attack is empowered.
- *R Thousand Lanterns*: channels 2.5 s while drifting slowly, releasing five waves of lanterns in a long cone; the last wave bursts.

### 1 · Tumulus, the Walking Hill · tank
**Look.** A tortoise-bear made of boulders, the size of a shed, with a small garden on its back: moss, ferns, a crooked blossoming bonsai, a tiny stone lantern that is lit. Deep-set amber eyes in a cave of a face. Root-bound joints. Tiny birds sit on it and scatter when it attacks.
**Moves.** Every footfall lands. Shell sways. The tree lags behind the body.
**Kit.**
- *Perennial (passive)*: under 35% health the tree blooms and he regenerates 18% over 5 s (60 s).
- *Q Rootwave*: slam; roots erupt in a line of 8, damaging and slowing, rooting for 0.8 s at the far end.
- *W Bastion*: draws into the shell for 1.8 s: 45% less damage, then releases what was stored as a shockwave.
- *E Landslide*: rolls like a boulder 6.5 units, carrying the first Voice hit; into a wall it stuns 1.2 s.
- *R Wake the Valley*: monoliths rise in a ring of radius 5 for 4 s, enemies inside are tossed up and cannot walk out.

### 2 · Nacre, the Tide Oracle · mage
**Look.** A floating nautilus: spiral shell of mother-of-pearl that shifts pink to green to gold, ribbon tentacles of clear glassy jelly with lit edges, one calm oval eye, three pearls of water in orbit. No legs.
**Moves.** Bobs, trails, turns shell-first. Casting makes the ribbons fan like a flower.
**Kit.**
- *Undertow (passive)*: each cast leaves a tidepool for 4 s; Nacre recovers mana in it, enemies are slowed 15%.
- *Q Pearlshot*: a pearl skips three times along a line, each splash wider and stronger.
- *W Moonpull*: after 0.6 s an area drags enemies to its centre.
- *E Glasswave*: a crescent wave pushes enemies back and carries allies faster.
- *R Drowned Moon*: a sphere of water hangs over a place 1.2 s, then falls: huge damage, toss-up, leaves a lake for 5 s.

### 3 · Vesper, the Dusk Moth · assassin
**Look.** A velvet moth: plush plum body with a cream ruff, broad wings with luminous eyespots, feathered antennae, four thin dark limbs, trailing hindwing tails. Powder falls from the wings and glows.
**Moves.** Never touches the ground. Quick darting stops. Wings snap shut into a cloak when idle, burst open to strike.
**Kit.**
- *Eyespot (passive)*: hits from behind the target deal 25% more; the eyespots flare when she is behind.
- *Q Scaledust*: a fan of three dust blades, range 4.5, marking what they hit for 4 s.
- *W Moult*: leaves a still husk and is unseen for 1.3 s with haste; the husk bursts when struck or after 2 s.
- *E Flit*: dashes 4.5 through enemies; hitting a marked one refunds 70% of the cooldown.
- *R Eclipse Waltz*: vanishes round one Voice, striking five times from five sides, more to the wounded.

### 4 · Kindle, the Ember Fox · skirmisher
**Look.** A lean fox of cracked charcoal with ember light in the cracks, white-ash muzzle and socks, bright coal eyes, and **three tails of living flame**. Ash drifts off the back.
**Moves.** Low, quick, playful. Gallops. Tails stream and lick. Pounces.
**Kit.**
- *Three Tails (passive)*: abilities spend a tail; tails return every 4 s, faster when attacking. Each tail held gives 5% attack speed and 2% move speed. Tails visibly go and come.
- *Q Pounce*: leaps up to 4.5 and bites the first enemy near the landing, burning over 3 s.
- *W Cinder Ring*: whirls tails for damage around; heals for each Voice hit.
- *E Afterimage*: leaves a fire double; press again within 4 s to swap places, exploding where she was.
- *R Wildfire Nine*: nine tails for 8 s: no tail cost, burning footprints, takedowns extend it.

### 5 · Bellwether, the Cloud Ram · support
**Look.** A stocky ram whose fleece is a real cloud (lit from inside, softly billowing), slate legs and face, enormous double-curled horns of dark bronze hung with bells of different sizes. Small lightning inside the cloud when casting.
**Moves.** Trots with a bob; bells swing late. Stamps before a charge.
**Kit.**
- *Toll (passive)*: every 8 s the next attack rings: heals the most hurt ally nearby.
- *Q Chime*: a ring of sound that hops between up to four targets, hurting foes and healing friends.
- *W Fleece*: wraps an ally or self in cloud, a shield for 3 s; what is left at the end heals.
- *E Headlong*: charges 5.5, knocking foes aside; friends touched get haste.
- *R Great Bell*: a colossal bell drops: stuns 1.25 s in radius 3.6, then tolls three times, healing friends inside.

### 6 · Sumi, the Living Ink · mage, trickster
**Look.** A serpent of wet black ink that moves like one brushstroke, thick to thin, edges feathering into spatter; a smooth white porcelain mask with one red seal mark and two narrow slits; brush-tip tail. Inside the ink, faint gold flecks.
**Moves.** Flows. The body rewrites itself in S curves. Idles by drawing circles in the air.
**Kit.**
- *Wet Ink (passive)*: her path stays wet for 3 s; enemies touching ink take 8% more from her for 3 s.
- *Q Brushstroke*: a stroke of ink 7 long appears and cuts after 0.3 s; crossing a Blot sets it off.
- *W Blot*: throws a pool, silencing 0.8 s, staying 4 s.
- *E Dive*: sinks and rises 4.5 away, or at any own Blot within 9.
- *R Masterpiece*: paints a great circle of radius 4.2; after 1.4 s it closes, for heavy damage; crossing its line stuns 0.9 s.

### 7 · Tock, the Brass Scarab · zone control
**Look.** A stag beetle of polished brass with wing cases of stained glass (teal, ruby, amber panes, lit from behind), a clock face in the thorax, six jointed legs, two big curved mandibles with filigree. Ticks.
**Moves.** Precise mechanical gait in tripod steps, moves in ticks. Wing cases open to cast, showing gears.
**Kit.**
- *Overwind (passive)*: near his sentries he has +15 haste; they fire faster after he casts.
- *Q Chime Sentry*: plants a little music-box turret (up to 3, 30 s).
- *W Resonant Beam*: Tock and all sentries fire a beam at one point.
- *E Spring Trap*: a coil that tosses the first foe up; friends who step on it bounce over walls.
- *R Grand Movement*: a clock field of radius 5.5 for 4 s: foes inside are slowed 35%, sentries double speed; at twelve, those inside are stunned 1 s.

### 8 · Sael, the Orchid Mantis · duellist
**Look.** An orchid mantis: ivory to deep pink petal plates, long black-lacquer scythe forelegs with a red edge, slender raised thorax, petal skirts that open and close, large teal compound eyes.
**Moves.** Absolute stillness, then instant motion. Sways like a flower when idle. Sidesteps when running.
**Kit.**
- *Bloom and Blade (passive)*: every third attack cuts twice and heals.
- *Q Petal Step*: a dash of 2.6 that slices; two charges.
- *W Stillness*: 0.75 s parry of attacks and one ability; if something was caught, a stunning counter-cut.
- *E Scythe Line*: a thrust of 4.5; the last third cuts deepest and slows.
- *R Falling Orchid*: leaps up and crashes down in radius 2.8; for 6 s petals orbit her, cutting everyone within 2.6, and she heals from it.

### 9 · Oolo, the Slime King · tank, playmaker
**Look.** A big wobbling dome of translucent jade slime with a crown of floating droplets, and things swallowed long ago drifting inside: a little moon, a fish skeleton, a silver key, a seashell. Two dark bead eyes, a wide soft mouth. Everything refracts.
**Moves.** Squash and stretch, every hop. Ripples when struck.
**Kit.**
- *Soft Body (passive)*: when struck he sheds droplets; collecting them heals. Once every 180 s death splits him into three slimelings; if one lives 4 s he re-forms with 30% health.
- *Q Gloop*: stretches a pseudopod 6.5 and drags the first foe to him.
- *W Swallow*: engulfs a foe for 1.4 s (damage, held) or a friend (safe), then spits them toward the pointer.
- *E Big Bounce*: slings himself up to 7 and tosses those he lands on.
- *R Royal Jelly*: grows huge for 8 s: more health, attacks splash, the ground turns to his Bloom.

---

## 5. Others on the field

**Minions** are seedlings the choirs grow. Same shapes, different flower: Aubade's wear sun petals, Nocturne's wear moonbell caps.
- *Bud* (melee): a round seed with stubby legs, hits by head-butting.
- *Puff* (ranged): a slim stalk with a puffball head, spits a spark.
- *Bulb* (siege, every third wave): a snail-like bulb with an organ-pipe shell, slow, long reach against towers.
- *Elder* (from a broken lane): a big walking flower.

**Towers** are *Bellspires*: tall slender shell-and-stone stems that hold a singing glass bell in curled fronds. They charge visibly before firing. When they fall they wilt, crack and shatter.

**Heartbell**: an enormous bell-flower rooted in a stone basin, petals moving slowly, light rising from it.

**Beasts of the Wild** (each gives gold, experience and sometimes a *Refrain*):
- *Grumblestone*: a toad of river stone, big mouth, moss. Refrain of Stone: shield when out of combat, 90 s.
- *Emberback*: a boar-shaped seed pod with a row of glowing coals. Refrain of Ember: attacks burn and slow, 90 s.
- *Glimmerjacks*: three jellyfish-lantern bugs.
- *Reedstalkers*: a pair of thin wading birds made of reeds.
- **The Moon Koi** (from 4:00, returns after 4:00): a huge ribbon-finned carp of moonlight that swims through the air over its pool. Whole team: *Reflection*, +6% attack and spirit, stacking.
- **The Choirmaster** (from 9:00, returns after 5:00): a towering hooded owl-stag with a crown of candles that conducts with long fronds. Whole team: *Crescendo* for 120 s: nearby minions are empowered, Bloom radius doubled, faster return.

---

## 6. Sound

Everything is in **D dorian**, 88 beats a minute. Last hits, note hits and chords are pitched from the current harmony, so a good fight is literally in tune. The music is a duet: Aubade is plucked strings, wooden flute, small bells; Nocturne is glass, low choir, bowed metal. Land share balances the two; danger brings the drums.

## 7. Words in the game

Plain and short. Say what a thing does: "Slows 25% for 2 s." No lore in tooltips beyond one line. Never show an internal name.
