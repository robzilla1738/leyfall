# Slimefall: the bible

> Where three ley lines meet, magic runs wild. Six schools of magic have come to take it. Champions from every one of them fight on both sides, and the side that breaks the other's Heartwell keeps it all.

A 5v5 arena game of the League of Legends kind: three lanes, a jungle between them, towers, minions, monsters, levels, gold, relics, and an enemy base to break. Champions of very different types, each with their own magic. Played alone with bots, or with friends.

What makes it its own game:

1. **Six magics that react.** Every champion wields two of six magics. The first magic to hit a foe *primes* it. A different magic sets off a **Surge**, and the magic that finishes decides what the Surge does: fire detonates, frost freezes, storm arcs, wild heals, astral refunds, shade hexes. One champion can do it with a good combo. Two do it faster.
2. **The land takes sides.** Where a team fights, its magic seeps into the ground and the land changes: golden and blossoming for Dawn, moonlit and crystalline for Dusk. You are faster on your own ground, and you can read the match from it.
3. **It looks like nothing else.** Painted, luminous, strange. Champions are archers with bird skulls, walking hills, empty suits of armour, foxes with tails of fire, djinns of thundercloud. Never ordinary people.

No musical theme anywhere: not in names, abilities, shapes or story.

---

## 1. Look

**In one line: painted wild magic. Bold sculpted shapes, gouache light, and magic that glows through everything.**

Stylised, never realistic. No ordinary human faces: heroes on two legs wear masks, skulls, hoods and helms, or have something better than a face. If a screenshot could be from another game, it is wrong.

### Principles

- **Heroic silhouettes.** One huge readable idea per champion (the bow taller than the archer, the hat bigger than the wizard, the cape of an empty king). Big calm masses, then a few sharp accents: horns, blades, crests, claws. Each must be known from a 60-pixel black cut-out.
- **Exaggerate.** Big hands, big weapons, big shoulders or none at all, tiny waists, long necks. Push proportions until they are fun.
- **Lit by magic.** Every living thing has a *core* of magic: light inside that leaks through cracks, eyes, runes and thin places, brightens when it casts and dims when it is hurt.
- **Shadows have colour.** Never grey or black. Shadows fall to plum, deep teal or indigo; lights rise to apricot, cream or pale aqua. Hue moves as value moves.
- **Painted, not plastic.** Broad value groups with soft, slightly broken edges, as if laid with a wide brush. Light pigment grain in the mid-tones. No photo textures, no uniform speckle.
- **Quiet ground, loud actors.** The ground sits in the middle of the value range with low contrast. Champions carry the darkest darks, the lightest lights and the most saturated colour. Spells are brighter than everything, and brief.
- **Depth through air.** Thin luminous mist in low places, drifting motes and leaves, soft falloff at the far edge.

### Palette (sRGB)

| Use | Colours |
| --- | --- |
| Untouched land | moss `#5b6b58`, stone `#868c8f`, pale lichen `#a9b39a`, path `#a59a80`, shade `#2c3344`, mist `#a9b8c9` |
| **Dawn** (team 0, south-west) | gold `#ffc14d`, coral `#ff7a5c`, apricot `#ffb26b`, rose `#f2688b`, leaf `#8fae3e`, shade `#6b2f4a`, light `#ffe9c9` |
| **Dusk** (team 1, north-east) | cyan `#4fe0e6`, ultramarine `#3f63e8`, violet `#8f6bff`, orchid `#c77bff`, leaf `#1f7f86`, shade `#1b2250`, light `#cfeaff` |
| Neutral monsters | jade `#6fd6a0`, bone `#e9e2cf`, amber `#e0a24a` |
| Gold / reward | `#ffd98a` on `#5a3b1e` |
| Danger (enemy telegraphs) | `#ff3d5e` with a white-hot edge |

Team colour is always readable from three things at once: health bar, ground ring, and the tint of small core and cloth parts. A champion keeps its own colours on either team.

### Light

Two lights that never move: a low **dawn** from the south-west, warm, and a cool **moon** from the north-east. The key light and its shadow come from the north-west, high, neutral-warm, so shadows fall down-right on screen. The magic in the ground decides which bounce light a thing receives: apricot on Dawn ground, teal-violet on Dusk ground, soft green-grey on untouched land.

### Motion

- Nothing alive is ever still: breath, sway, blink, drift.
- Every action has **anticipation, strike, settle**. The strike is fast (2 to 4 frames), the settle long.
- Loose parts (tails, capes, feathers, flames, ears) follow late. Springs, not keyframes.
- Weight reads through timing: Mossgar lands every step, Veyra never quite touches the ground.
- Impact: flash, brief freeze, squash, particles thrown along the hit direction, then quiet.

---

## 2. The six magics

| Id | Magic | Colour | Sign | Comes from | Looks and moves like | When it finishes a Surge |
| --- | --- | --- | --- | --- | --- | --- |
| 0 | **Ember** | `#ff5a24` with `#ffd166` cores | flame | the Cinderlands, forges on a burning mountain | fire, lava, sparks, ash; licks upward, bursts | **Detonate**: 60 + 15 a level around the target, radius 2.4 |
| 1 | **Frost** | `#9fe8ff` with white cores | snow crystal | the Pale Reach, a sea frozen mid-wave | ice, snow, cold water; grows in facets, shatters | **Freeze**: holds the target 0.8 s |
| 2 | **Storm** | `#ffe14a` and `#7fb2ff` | lightning bolt | the High Crags, islands adrift above the clouds | lightning, wind, cloud; snaps, forks, whirls | **Arc**: jumps to three more foes within 5 for 40 + 10 a level |
| 3 | **Wild** | `#6fdc4a` with `#d8ff9a` cores | leaf | the Old Grove, a forest older than names | roots, leaves, stone, beasts; grows, coils, erupts | **Overgrow**: heals the finisher and the nearest friend 40 + 10 a level |
| 4 | **Astral** | `#a77bff` with `#ffe9b0` stars | four-pointed star | the Orrery, a tower that maps the sky | stars, runes, gravity, bent space; orbits, folds, falls | **Realign**: the finisher's Q, W and E return 25% sooner |
| 5 | **Shade** | `#e23b7a` on near-black `#1a0f24` | crescent eye | the Hollow, the city under the city | shadow, spirits, smoke, eyes; creeps, slices, vanishes | **Hex**: silenced 0.6 s and takes 10% more for 3 s |

- An ability that strikes an enemy champion or an epic monster **primes** it with that ability's magic for 4 seconds. The sign floats over its head.
- A *different* magic on a primed target, from anyone on your side, sets off a **Surge**: 40 + 10 a level magic damage plus the effect above. Then that target cannot surge again for 5 seconds.
- An ultimate (R) surges with any prime, even its own magic.
- Plain attacks never prime, unless a champion's text says so.
- Each champion has a main magic (Q, E, R) and a second one (marked below), so a clean combo can surge alone.

---

## 3. The place

**The Leylands**: a round basin 120 units across, once the seat of wizard-kings, long since taken back by the forest. Under the three lanes run the ley lines: where the old paving is broken, light shows through the cracks in slow pulses.

Between the paths stand ancient trees with trunks like towers and arching roots, rune-carved standing stones, outcrops of raw crystal, ruined arches, fallen colossal statues half swallowed by moss, giant mushrooms, floating shards of broken masonry. Everything big, sculpted, simple in shape.

Coordinates: `x` east, `z` south (down the screen), `y` up. The rules use `vec2(x, z)`. The field is `-60..60` on both axes and the same after a half turn, `(x, z) -> (-x, -z)`. `packages/field` is the one place that defines lanes, towers, camps, tall grass and where one can walk.

| Place | Where (Dawn's side; Dusk's is the half turn) |
| --- | --- |
| Dawn's **Heartwell** | `(-46, 46)` |
| Dawn's spring (start, shop) | `(-54, 54)` |
| Top, mid, bottom lane | along `x = -45.5` then `z = -45.5`; the diagonal; along `z = 45.5` then `x = 45.5` |
| **The Veilwater** (river) | from `(-42, -42)` to `(42, 42)`, ankle deep, crossing mid at the origin |
| The Wyrm's pool | `(25.5, 19.5)`, beside the river, bottom half |
| Hollowhorn's hollow | `(-25.5, -19.5)`, beside the river, top half |

Dawn's land when it blossoms: golden grass, coral and rose flowers, amber crystals, sunlit moss, warm light in the cracks. Dusk's: blue-violet grass, glowing mushrooms, crystal blooms, star moss, cold light in the cracks. Dawn's base is sunlit stone and gold leaf; Dusk's is moonlit slate and crystal.

---

## 4. Rules of play

30 ticks a second. One unit is about a metre. A champion walks about 3.9 units a second, melee reach is about 1.7, ranged reach about 5.5 to 6.

### A match

- About 15 to 20 minutes. Minion waves from 0:20, every 25 seconds, three lanes.
- Break the enemy Heartwell to win. A lane's inner tower must fall before the well towers can be hurt; both well towers before the Heartwell.
- At 14:00 comes the **Slimefall**: the ley lines overload. Magic spreads over the land twice as fast, towers lose armour every minute, respawns lengthen. No match goes forever.

### The land

A grid of 96 x 96 cells holding a value from -1 (Dusk) to +1 (Dawn). In the code and in tooltips it is called **Bloom**.

- Champions, minions, towers and the wells radiate their side's magic. Abilities, last hits and takedowns *burst* it. It creeps outward from strong growth and slowly fades where nobody fights, except round standing towers.
- **On your own Bloom:** +8% move speed, faster health and mana return out of combat, and your team sees that ground.
- **On theirs:** no return out of combat, and they see you unless you stand in tall grass.
- The share of land each side holds shows in a bar at the top of the screen.

### Growth

- Level 1 to 15 by experience shared nearby. Q, W, E have 4 ranks, R has 3 (levels 5, 9, 13).
- Gold from last hits, takedowns, assists, towers, monsters and a slow trickle.
- **Relics**: six places. Parts (300 to 500 gold) build into finished relics (2200 to 3200). Bought at the spring. What was bought during the present stay there and not used yet is given back for all that was paid, anything older for 70%.
- **Sigils**: at levels 3, 7 and 11 the match offers three; pick one. Each changes a rule for you.
- **Spells**: everyone has *Blink* on D (a short jump through space, 180 s) and picks one for F: *Mend* (heals you and the most hurt friend near), *Rush* (speed), *Barrier* (brief shield), *Snare* (slows and shows one foe).
- **Watcher** on 4: a small stone eye, planted in the ground, that sees around it for 90 s. Two at a time.

### Types of champion

*Tank* (starts fights, soaks), *Fighter* (stays in, brawls), *Assassin* (picks one off), *Mage* (big spells from afar), *Marksman* (steady damage from afar), *Support* (keeps friends alive). Bots and the choosing screen know the type; a good team has several.

### Numbers

Attack, Magic, Armor, Ward (armour against magic), Haste (shorter waits), Attack speed, Crit, Move speed, Life steal, Pierce. Damage after armour is `100 / (100 + armour)`.

A level 1 champion has about 600 health and 60 attack. Trades should take two or three exchanges to become lethal; a full combo from an equal opponent takes about 60% of a soft target's health, never 100% before level 9.

---

## 5. The champions

Id, name, title, type, magics (main / second). *Look* is the brief for the sculptor, *Moves* for the animator, *Kit* for the rules. Q, E, R use the main magic unless marked. Numbers may be tuned.

### 0 · Kessa, the Stormstring · Marksman · Storm / Wild
**Look.** A tall, lean hawk-folk archer. A carved bird-skull mask with a long hooked beak and a crest of feathers swept back like a pennant, two bright eyes deep in the sockets. A mantle of layered slate and teal feathers that opens like wings. Thin raptor legs with gold-banded talons. A bow of living antler, taller than she is, whose string is a crackling arc of lightning. Gold thread, one crimson sash.
**Moves.** Precise and light, stands on one leg to aim, long springing strides with the mantle half open. The bowstring crackles brighter with charge.
**Kit.**
- *Static (passive)*: attacks and ability hits build charge, up to 5. At 5 the next attack leaps on to two more foes.
- *Q Skyshot*: a piercing bolt in a line, range 9.
- *W Thornfall* (Wild): an arrow that grows into brambles of radius 2.6 for 5 s, showing and slowing foes; Kessa has +1.2 range against anyone inside.
- *E Downdraft*: hops 3.2 on a gust that shoves foes next to her; her next attack is empowered.
- *R Tempest Volley*: stands and looses five waves of lightning arrows over 2.5 s in a long cone; the last wave bursts.

### 1 · Mossgar, the Walking Hill · Tank · Wild / Ember
**Look.** A colossal tortoise-bear of boulders with a small forest on its back: moss, ferns, a crooked blossoming tree, one toppled rune-stone. Deep-set molten eyes in a cave of a face, lava light in the cracks between the stones, root-bound joints, huge forepaws. Small birds sit on it and scatter when it attacks.
**Moves.** Every footfall lands. The shell sways, the tree lags behind the body.
**Kit.**
- *Perennial (passive)*: under 35% health the tree blooms and he heals 18% over 5 s (60 s).
- *Q Rootwave*: slams; roots erupt along a line of 8, harming and slowing, rooting for 0.8 s at the far end.
- *W Magma Shell* (Ember): draws in for 1.8 s, taking 45% less, then lets out what it stored as a ring of lava.
- *E Landslide*: rolls like a boulder 6.5 units, carrying the first champion hit; into a wall it stuns 1.2 s.
- *R Wake the Valley*: monoliths rise in a ring of radius 5 for 4 s; enemies inside are tossed up and cannot walk out.

### 2 · Ysmere, the Winter Oracle · Mage · Frost / Astral
**Look.** She floats: a tall gown of overlapping ice petals like an upturned frozen lily, hollow, lit blue from within. A smooth white mask without a mouth, one golden tear, three closed eyelids. A crown of long icicles standing in a halo. No arms: four large hands of clear ice drift around her and do the work. A veil of falling snow.
**Moves.** Glides and tilts, gown petals open and fold like breathing. The hands gesture in pairs, slowly, then very fast.
**Kit.**
- *Frostwake (passive)*: each cast leaves a sheet of ice for 4 s; Ysmere recovers mana on it, enemies are slowed 15%.
- *Q Shatterstar*: a star of ice skips three times along a line, each burst wider and stronger.
- *W Starwell* (Astral): after 0.6 s a place pulls enemies to its centre.
- *E Glacier Crest*: a crescent wave of ice pushes enemies back and carries friends faster.
- *R Falling Moon*: a frozen moon hangs over a place for 1.2 s, then falls: huge damage, tosses up, leaves a field of ice for 5 s.

### 3 · Veyra, the Night Moth · Assassin · Shade / Astral
**Look.** A slender figure wrapped in moth wings worn as a cloak: plum velvet with two luminous eyespots, a thick cream ruff, feathered antennae rising from a dark hood with two narrow lit eyes and nothing else. Long black gloves, twin crescent blades. Tattered hindwing tails trail behind. Powder falls from the wings and glows.
**Moves.** Barely touches the ground. Quick darts, sudden stops. Wings shut into a cloak when idle, burst open to strike.
**Kit.**
- *Eyespot (passive)*: hits from behind the target deal 25% more; the eyespots flare when she is behind.
- *Q Duskblades*: a fan of three crescent blades, range 4.5, marking what they hit for 4 s.
- *W Moult* (Astral): leaves a still husk and is unseen for 1.3 s with haste; the husk bursts into stardust when struck or after 2 s.
- *E Flit*: dashes 4.5 through enemies; hitting a marked one returns 85% of the wait. A takedown readies Moult and Flit at once.
- *R Eclipse*: vanishes round one champion, striking five times from five sides, more to the wounded. A dash or a blink shakes her off.

### 4 · Kindle, the Ember Fox · Fighter · Ember / Shade
**Look.** A lean, wolf-sized fox of cracked charcoal with ember light in the cracks, white-ash muzzle and socks, coal-bright eyes, tall ears with burning tips, and **three huge tails of living flame**. A broken iron collar with a trailing chain. Ash drifts off the back.
**Moves.** Low, quick, playful. Gallops. Tails stream and lick. Pounces.
**Kit.**
- *Three Tails (passive)*: abilities spend a tail; tails return every 4 s, faster when attacking. Each tail held gives 5% attack speed and 2% move speed. Tails visibly go and come.
- *Q Pounce*: leaps up to 4.5 and bites the first enemy near the landing, burning over 3 s.
- *W Cinder Ring*: whirls the tails for damage around; heals for each champion hit.
- *E Foxfire* (Shade): leaves a double of violet flame; press again within 4 s to swap places, and it explodes where she was.
- *R Ninefold*: nine tails for 8 s: abilities cost none, burning footprints, takedowns make it longer.

### 5 · Thimble, the Lantern Keeper · Support · Astral / Wild
**Look.** A knee-high wizard who is mostly hat: an enormous crooked mushroom-cap hat, midnight violet with gold-leaf stars and pale gills underneath, folding over at the tip. Under the brim, darkness and two round bright eyes. A mossy little cloak, oversized boots, big mittens, and a crooked staff twice his height with a glass lantern that holds a captive star. Fireflies follow him.
**Moves.** Bustles. The hat has a life of its own and lags behind every move. The lantern swings.
**Kit.**
- *Starkeeper (passive)*: every 8 s the next attack sets a small star free: it heals the most hurt friend nearby.
- *Q Skipping Star*: a star hops between up to four targets, hurting foes and healing friends.
- *W Moss Cloak* (Wild): wraps a friend or himself in a shield of moss for 3 s; what is left at the end heals.
- *E Hat Trick*: dives into his own hat and pops out up to 5.5 away, knocking foes aside; friends he passes run faster.
- *R Open the Lantern*: lets the star out over a place: stuns 1.25 s in radius 3.6, then shines three times, healing friends inside.

### 6 · Azhur, the Thunder Djinn · Mage · Storm / Frost
**Look.** A djinn: a mighty torso of dark thundercloud over a tapering whirlwind instead of legs. A cracked golden mask with lightning behind it, a beard and topknot of living lightning. Broad golden collar and bracers set with blue stones; huge hands that float free of the wrists. The cloud flashes from inside.
**Moves.** Looms, folds his arms, laughs. Leans into flight, the whirlwind bending behind him. Casts with whole-body throws.
**Kit.**
- *Charged Air (passive)*: his path stays charged for 3 s; foes who touch it take 11% more from him for 3 s.
- *Q Forked Bolt*: lightning 7.8 long strikes a line after 0.3 s; where it crosses a hailcloud, the cloud bursts.
- *W Hailcloud* (Frost): throws a cloud that hangs 4 s, silencing for 0.8 s when it lands, then slowing.
- *E Thunderstep*: becomes lightning and strikes down 4.5 away, or at any hailcloud of his within 9.
- *R Eye of the Storm*: a wall of storm of radius 4.2 closes after 1.4 s for heavy damage; crossing it stuns 0.9 s.

### 7 · Tock, the Brass Scarab · Specialist (Mage) · Ember / Storm
**Look.** A clockwork stag beetle of polished brass and black iron, the size of a cart. Wing cases of stained glass (teal, ruby, amber, lit by the furnace inside), a round dial in the thorax, six jointed legs, two big curved mandibles, a chimney that puffs, a winding key turning on its back.
**Moves.** Precise mechanical gait in tripod steps, moves in ticks. Wing cases open to cast, showing gears and fire.
**Kit.**
- *Overwind (passive)*: near his sentries he has +15 haste; they fire faster after he casts.
- *Q Spark Sentry* (Storm): plants a coil turret (up to 3, 30 s).
- *W Furnace Beam*: Tock and all sentries fire a beam at one point.
- *E Spring Trap*: a coil that tosses the first foe up; friends who step on it bounce over walls.
- *R Grand Mechanism*: a field of turning gears of radius 5.5 for 4 s: foes inside are slowed 35%, sentries double speed; when the hand comes round, those inside are stunned 1 s.

### 8 · Halvard, the Empty King · Fighter · Frost / Shade
**Look.** An enormous suit of ancient armour with no one inside: dark steel and tarnished gold, a crowned helm full of cold blue fire that streams out of the visor and joints. Vast shoulders, narrow waist, gauntlets that float a little apart from the arms. A long torn cape that becomes smoke. A broken greatsword as tall as he is, its missing half made of blue light.
**Moves.** Absolute stillness, then crushing motion. Drags the sword, its tip scratching sparks. The cape boils.
**Kit.**
- *Oathbound (passive)*: every third attack cleaves twice and heals.
- *Q Grave Step*: a short surge of 2.6 that slashes; two charges.
- *W Kingsguard* (Shade): stands 0.75 s behind his blade and catches attacks and one ability; if anything was caught, answers with a stunning blow.
- *E Winter's Reach*: a thrust of 4.5; the last third cuts deepest and slows.
- *R Last Crown*: leaps and crashes down in radius 2.8; for 6 s ghostly swords circle him, cutting everyone within 2.6, and he heals from it.

### 9 · Oolo, the Slime King · Tank · Wild / Astral
**Look.** A big wobbling dome of translucent jade slime under a small crooked golden crown, with things swallowed long ago drifting inside: a little glowing moon, a fish skeleton, a silver key, a sword. Two dark bead eyes, a wide soft mouth. Everything refracts.
**Moves.** Squash and stretch, every hop. Ripples when struck. The crown is always late.
**Kit.**
- *Soft Body (passive)*: when struck he sheds droplets; gathering them heals 80% of the blow, up to 3% of his health. Once every 180 s, instead of dying he melts into a puddle with 25% health; if it lasts 3.5 s he rises again with 30%.
- *Q Gloop*: stretches an arm of slime 6.5 and drags the first foe to him.
- *W Swallow* (Astral): engulfs a foe for 1.1 s (harmed, held) or a friend (safe), then spits them toward the pointer. For 1 s after, a foe is too slippery for his own arm and landing; his friends may hold it.
- *E Big Bounce*: slings himself up to 7 and tosses those he lands on.
- *R Royal Jelly*: grows huge for 8 s: more health, attacks splash, the ground turns to his Bloom.

### 10 · Solenne, the Caged Star · Marksman · Astral / Ember
**Look.** A small burning star held in three golden rings, one inside the other, like the instrument astronomers kept on their towers; engraved, a little tarnished, each turning about its own axis and never at rest. Before the star hangs a half mask of white porcelain with closed eyes and one gold tear track, crowned with a fan of long thin rays. Below, where a gown would be, a long tapering pendulum of dark blue glass with a needle of gold at its tip, wrapped in ribbons of night cloth that carry real stars. Two curved golden blades float beside her like the hands of a sundial. No arms, no legs, no body: a lady made of an instrument and light.
**Moves.** Serene and exact. The pendulum swings, everything else follows its beat. The faster she shoots, the faster the rings spin, until they are a cage of light. She tips forward to fly and trails her ribbons.
**Kit.** Orbits, weight, and timing.
- *Perihelion (passive)*: each attack in a row turns the rings faster, up to 6 turns (attack speed). At full turn her attacks burn. On her own Bloom the rings do not slow down.
- *Q Comet*: a comet leaves her, swings round the chosen place on a long curve and comes home on the other side: an ellipse up to 8.5 long. It strikes on the way out and again on the way back; whoever stands at the far end, where it turns, is hit hardest and slowed. The middle of the curve is safe.
- *W Solar Wind* (Ember): a fan of fire that pushes back all before her, burns, and sows her Bloom over the ground it crosses.
- *E Slingshot*: falls 3.8 through the air. Passing close to any body, friend, foe, creature or tower, she is swung round its weight and flies 2.8 further, with two turns of the rings.
- *R Open the Cage*: for 6 s the rings fly open and the star comes out: longer reach, and every attack is a beam through all in its way. The star swells with each hit; when the cage closes it flares by as much as it swelled.

### 11 · Vanda, the Orchid Blade · Assassin · Shade / Wild
**Look.** A mantis that is an orchid. Tall and narrow, standing on four thin stalk legs in a skirt of great petals: cream at the root, rose, then almost black violet at the edge, veined and a little translucent. The upper body rises straight from it, the arms folded away: two enormous scythes, dark as plum glass with an edge that glows, which look like closed petals until they open. A small three-cornered head with two huge moonstone eyes, feathered feelers, and the lip of the orchid as a collar with a drop of nectar that shines. A long thread of roots trails behind.
**Moves.** Sways as if there were wind. Then she is somewhere else. Between two strikes she is perfectly still, head tilted. Cleans a blade with her mouth when she wins.
**Kit.** Patience: she plants herself, and the garden does the hunting.
- *Still Life (passive)*: standing still for 2 s out of a fight (1 s on her own Bloom) she folds into a flower that cannot be seen from more than 3.5 away. Whoever she strikes first from there is cut deeper, and she leaves it running.
- *Q Twin Scythes*: two sweeping cuts, one after the other, that she can walk through; whoever both blades meet bleeds.
- *W Lure* (Wild): throws a seed up to 6.5 away that opens at once into a sweet blossom for 2.5 s. Runelings of the other side leave their road to it, champions close by lean towards it and walk away from it slowly; when it shuts, it holds whoever is in its middle.
- *E Spring*: leaps up to 5.2, over walls. Coming down on her own Bloom or beside her blossom gives back half of the wait.
- *R Carry Off*: seizes one champion within 2.6, springs with it up to 6 away in the direction shown, walls or not, and shuts both scythes: the more it has lost, the deeper. It heals her.

### 12 · Murmur, the Sky Whale · Support · Frost / Wild
**Look.** A young whale that swims through the air, long as a cart, its belly pale and pleated and lit softly from inside, its back a deep sea blue with constellations of light spots. On the back grows a garden: moss, small wind-bent pines, a few glowing anemones and barnacles of ice, and a tiny lantern somebody left there. Broad side fins like wings, a great fluke, small wise eyes with gold lids. A cloud of glowing krill travels around it.
**Moves.** Slow, weightless, tender. Fins stroke the air, the tail rolls, it never stands quite still. It sings: rings of light leave it. Dives into the ground as if the land were water, and the land ripples.
**Kit.** Water for friends, water against foes.
- *Krill (passive)*: up to 8 krill gather, one every 3 s, twice as fast on its own Bloom. When a friend near is hurt, one swims over and takes part of the blow as a shield.
- *Q Spout*: after 0.6 s a jet of icy water bursts from the ground up to 7.5 away: harms and slows, and tosses those in the middle.
- *W Green Rain* (Wild): a small cloud follows a friend for 4 s; its rain heals friends under it, slows foes, and makes the land blossom.
- *E Breach*: dives and comes up again as far as 6.5 away, throwing foes aside; friends around it get a shield.
- *R Mother of Mist*: its mother comes. A whale as large as a hall, all mist and starlight, passes slowly along a lane 16 long: she carries foes with her and mends every friend she passes over.

---

## 6. Others on the field

**Minions** are *runelings*: little golems woken from old paving, each with one glowing rune for a face. Dawn's are sandstone and gold leaf with a sun rune, Dusk's are slate and crystal with a moon rune.
- *Scrapper* (melee): squat, big fists, a paving slab for a shield.
- *Sparker* (ranged): a floating hood of stone with a wand of light.
- *Lobber* (siege, every third wave): a stone snail with a mortar for a shell, slow, long reach against towers.
- *Brute* (from a lane whose inner tower fell): a big one, all shoulders.

**Towers** are *Spires*: tall claws of carved stone that hold a floating crystal. Runes light up the stem before it fires. When one falls, the crystal cracks and drops and the claws crumble.

**The Heartwell**: a great crystal turning slowly over a well of light, inside broken rings of carved stone that orbit it.

**Monsters** (each gives gold, experience and sometimes a rune):
- *Grumblestone*: a toad of river stone, big mouth, moss. **Rune of Stone**: a shield whenever out of combat, 90 s.
- *Emberback*: a boar with a hide of cooling lava and glowing coals down its spine. **Rune of Ember**: attacks burn and slow, 90 s.
- *Wisps*: three will-o'-the-wisps, jellyfish of light with trailing threads.
- *Reedstalkers*: a pair of thin wading birds made of reeds and bone.
- **The Wyrm** (from 4:00, returns after 4:00): a long dragon of moonlit scale and mist, antlered, with ribbon whiskers, that swims through the air over its pool. Each time it rises it carries one of the six magics, seen in its colour, and gives the whole team that magic's gift for the rest of the match, stacking: Ember +5% attack and magic, Frost attacks slow 6%, Storm +4% move speed, Wild returns 1% health every 5 s, Astral +8 haste, Shade 4% of damage comes back as health.
- **Hollowhorn** (from 9:00, returns after 5:00): a towering stag-skull spirit cloaked in dead leaves, with a crown of floating candles between its antlers and long clawed arms. Whole team: **Hollow Crown** for 120 s: nearby minions are empowered, Bloom spreads twice as wide, faster return home.

---

## 7. Sound

Cinematic fantasy. Deep drums, low strings, horns far away, breathy winds, shimmering magic. Calm and mysterious while the land is quiet, driving when champions clash, vast during the Slimefall. Every magic has a sound of its own: fire roars and spits, frost cracks and rings, storm snaps and rolls, wild creaks and rustles, astral hums and folds, shade whispers and slices. Hits have weight. Music supports the fight and never explains it.

## 8. Words in the game

Plain and short. Say what a thing does: "Slows 25% for 2 s." No lore in tooltips beyond one line. Never show an internal name.
