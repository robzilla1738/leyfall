# Even champions

Thirteen champions, any five of them against the other five, and each should be a good answer. This page says what "even" means here, how to measure it, where it stands, and why the numbers are what they are.

## What it should be

- **Every champion wins 46 to 54 of 100** between equal bots, and its *worth* stays within about 4 points. Worth is what a champion adds to the chance of winning when everybody else is equal; it is fairer than the bare wins, because it knows who stood beside whom.
- **Dawn and Dusk each win 47 to 53.**
- **A round of everything takes 45 to 75% of a soft target at level 8**, so a fight has a second and a third exchange. At level 15 only the assassin and the pure mages go beyond 85%.
- **Those who protect are picked for what they do**: health given, blows taken, foes held, not harm.
- **Nobody is useless early or late.** Short and long matches should not belong to anybody.
- **A match ends by itself in 15 to 20 minutes**, and a lead at ten minutes is an advantage, not the end: the side ahead then wins less than 75 of 100.

## How to measure

```sh
$SLIME build packages/arena --target native --release --opt speed -o build/native
build/native/arena combos                                # what a round of everything takes, level 1 to 15; a second
build/native/arena grip                                  # what is miserable to face: how long one champion can hold, how little warning, how much health comes back
node tools/league.mjs 240 from=1 save=mine why=1         # the league: every draw twice with the sides swapped; about 20 min on two cores
node tools/league.mjs 240 from=1 save=next vs=mine why=1 # after a change, the same draws again
build/native/arena 3 1 40 5 3 0 6                        # one match, and all that seat 6 does and suffers
```

`why=1` says where a champion's harm comes from, how often each ability lands near a champion, how it dies (alone, at once, with R unused), how long it holds others, how it fares in short and long matches, and how often the side that leads early wins.

Rules for changing anything:

- **100 matches say ± 10, 400 say ± 5.** A difference inside that is chance. Change by 5 to 12%, at most two things about one champion, then measure.
- **Tune on seeds 1 to 999, judge on seeds from 5000.** Whoever tunes on the draws it is judged by finds only its own luck.
- First ask why it loses. Somebody who falls in the first second does not need more harm.
- Take away what is dull to face (harm that needs no aim, harm without warning, healing without end). Give to what is a pleasure to land.
- **Bots know what their side sees, and no more.** `urge` counts foes with `seen_near`, never `champs_near`; `arena trials 11` hides a foe and fails if a bot acts on it. Of a foe out of sight they know level and gold, and take him for 0.65 of his strength (`UNSEEN` in bots.slime), which is what he is worth on average. That number is part of the balance: with 1.0 every team thought itself weaker, fought less, and Mossgar and Tock won 57 of 100 while Oolo fell to 42, though nothing about the first two had changed.
- The bots are part of the measure: they use an ability as `urge` in the champion's own file tells them. A strong champion played badly looks weak. The league says how even the champions are *between these bots*, and people are not these bots.

## Where it stands

The Veilwood, all thirteen, 400 matches on seeds 1 to 200: `node tools/league.mjs 400 why=1`. These are the draws the three newcomers were tuned on.

```
champion    wins          worth   k / d / a          lv   dealt  taken healed   gold  surges   top mid low wild
Kessa       51% ±  5.6    -0.4   3.7  5.0  5.9   13.2   1083   1023    144    450   27.3    100  25  52  25
Mossgar     50% ±  5.5    -0.4   2.4  2.2  6.2   14.0    754   1421    151    409   15.0     53  50  50  47
Ysmere      54% ±  5.4    +4.1   3.2  4.3  6.9   14.0    976   1004     51    439   22.9     67  54  53  56
Veyra       52% ±  5.8    +2.1   6.7  2.6  4.1   14.1    822   1230    118    481   14.8     25  32  50  59
Kindle      44% ±  5.6    -5.0   3.1  2.1  2.5   14.4    822   1304    171    457   12.8     45   -   0  45
Thimble     50% ±  5.8    +0.6   1.9  3.3  8.3   13.1    676   1181   1025    409   16.4     25   -  52  28
Azhur       52% ±  5.4    +1.7   3.2  4.1  6.0   13.8   1135   1074     47    423   30.9     57  49  59  42
Tock        52% ±  5.7    +2.0   3.8  5.4  5.5   13.7   1175   1088     67    470   30.1     70  55  42  46
Halvard     48% ±  5.5    -1.4   3.3  2.6  2.5   14.4    750   1330    259    473    9.4     48   -  80  39
Oolo        48% ±  5.5    -2.3   2.3  2.3  5.3   13.8    590   1711    262    384   13.7     54  75  46  40
Solenne     46% ±  5.5    -3.6   4.2  4.6  4.5   13.3    919   1079    124    482   17.2     60  25  46  50
Vanda       52% ±  5.7    +2.8   4.4  3.4  4.6   14.0    586   1252    150    468   10.3     80  43  50  55
Murmur      49% ±  5.8    -0.2   1.8  2.9  8.2   13.1    537   1282    851    412   12.6     88  25  49  38
400 matches in 1965 s: Dawn wins 50% ± 4.9, 0 without an end, 19:09 on average (15 to 27 min)
```

### The two later lands

The same champions are not worth the same there; probably one road favours those who strike many at once, but that was not measured. `sim/src/footing.slime` evens that out: per land and champion, a share for the harm dealt and one for the harm taken, a few percent for most, ten at the most. The Veilwood has none. It is judged on seeds from 8000, which nobody tuned on.

The Cinder Crown: `node tools/league.mjs 300 from=8000 land=1 why=1`

```
champion    wins          worth   k / d / a          lv   dealt  taken healed   gold  surges   top mid low wild
Kessa       58% ±  6.3    +6.3   3.7  3.8  5.6   13.2   1135    960    148    449   27.6     50  70  57  64
Mossgar     51% ±  6.7    +0.8   1.6  2.5  5.0   12.3    670   1283    118    347   14.9     49  50  42  53
Ysmere      46% ±  6.3    -4.2   2.9  4.8  6.3   13.0    864    955     39    388   25.1     40  43  50  67
Veyra       43% ±  6.8    -7.2   5.7  2.9  4.1   12.9    729   1160     84    422   15.0     50  44  58  43
Kindle      46% ±  6.4    -3.1   3.9  2.3  2.4   13.9    921   1317    164    438   14.5     47   -  50  36
Thimble     41% ±  6.4    -6.8   1.6  2.9  6.8   12.7    694   1143   1025    387   17.6     75   -  43  58
Azhur       47% ±  6.6    -1.9   3.7  3.8  6.3   13.1   1139    998     44    403   31.5      0  46  41  75
Tock        57% ±  6.7    +4.6   3.5  5.2  5.8   12.8   1064   1024     50    419   31.3     42  62  33  67
Halvard     51% ±  6.7    +1.2   3.7  2.7  2.8   13.8    777   1350    220    435   11.4     51   -  50  55
Oolo        53% ±  6.4    +3.8   2.4  2.1  5.5   13.0    638   1587    249    358   15.2     60  83  50  41
Solenne     53% ±  6.5    +2.9   4.1  3.7  4.7   13.1    962   1043    119    461   19.3      -  50  52  75
Vanda       47% ±  6.4    -2.6   3.7  3.5  4.7   12.8    526   1135    115    407   11.0     25  47  17  52
Murmur      55% ±  6.8    +6.1   1.4  2.3  7.6   12.8    528   1229    874    397   13.2     33   -  34  38
300 matches in 1520 s: Dawn wins 51% ± 5.6, 0 without an end, 18:57 on average (14 to 28 min)
```

The Pale Reach: `node tools/league.mjs 300 from=8000 land=2 why=1`

```
champion    wins          worth   k / d / a          lv   dealt  taken healed   gold  surges   top mid low wild
Kessa       50% ±  6.5    +0.8   4.1  4.2  9.8   13.8   1620   1122    201    614   26.8     50  40  53  29
Mossgar     49% ±  6.8    -1.7   2.4  2.7 11.1   13.9   1079   1748    303    517   18.1     48  50  54  49
Ysmere      61% ±  6.0    +9.0   3.2  4.6 11.1   13.9   1314   1153    103    569   24.0     70  62  63  42
Veyra       49% ±  7.1    +0.7   6.6  2.9  7.1   13.8   1046   1384    130    589   15.3      0  44  33  51
Kindle      56% ±  6.4    +5.8   6.2  2.5  7.7   14.2   1331   1649    314    610   15.6     57   -  50  50
Thimble     50% ±  6.9    -1.1   1.8  3.7 12.1   13.6    962   1347   1433    530   20.7     38   -  71  25
Azhur       54% ±  6.5    +3.3   3.5  4.1 10.9   13.8   1650   1226    118    564   29.8     75  55  55  56
Tock        42% ±  6.4    -7.9   3.0  5.5  9.7   13.2   1362   1246     99    553   25.4     58  37  57  58
Halvard     44% ±  6.8    -5.6   4.8  3.0  7.9   13.9   1050   1607    273    576   11.8     42   -  25  53
Oolo        48% ±  6.2    +0.2   2.5  3.5  9.8   13.9    847   2224    400    494   12.5     48  50  42  52
Solenne     47% ±  6.8    -4.0   5.0  4.1  8.4   13.7   1315   1198    177    646   17.1      -  50  46  38
Vanda       51% ±  6.5    +1.1   4.1  3.6  7.9   13.8    733   1395    177    548   10.3     75  42  58  52
Murmur      50% ±  6.5    -0.6   1.2  3.9 12.5   13.5    678   1520   1286    535   13.8     50   -  44  44
300 matches in 883 s: Dawn wins 49% ± 5.6, 0 without an end, 13:53 on average (8 to 33 min)
```

- Six of these 26 numbers lie outside 44 to 56, and chance alone would put about two there. So a little is left: Ysmere in the Pale Reach first of all (62, and 61 after 4% was taken from her), then Thimble and Veyra in the Cinder Crown and Tock in the Pale Reach, who are low, and Kessa and Tock in the Cinder Crown, who are high. Measure again before touching them.
- **The Pale Reach is quicker and more decided**: the side ahead in gold at ten minutes wins 83 of 100, in the Cinder Crown 65. Its towers bear 0.80 of what they bear elsewhere; at 0.66 a match took 13:18.
- Before the footing, on seeds from 5000: Veyra 32 and Tock 62 in the Pale Reach, Oolo 41 and Ysmere 62 in the Cinder Crown.
- Up to then the towers a land does not have stood in its very middle, unseen and with health. Bots feared them and minions went back for them. A trial now looks for that.

Before all this (240 matches, seeds 1 to 120) the wins of the first ten were Tock 69, Thimble 65, Ysmere 64, Kessa 52, Mossgar 49, Oolo 45, Kindle 43, Halvard 43, Azhur 39, Veyra 32.

- **All thirteen are inside what 400 matches can tell from even**: 44 to 54. The one at 44, Kindle, stood at 53 and 48 in the two leagues before with the same numbers. The four judgings below were made with the first ten, before the last rules changed.
- It took four judgings, each on new draws, with small corrections in between: Azhur came out at 57 in the first, Tock at 43 and Ysmere at 56 in the second, Ysmere at 60 in the third. With ± 5 on each of ten numbers, chance alone puts about one outside the band, so the next league will show somebody at 45 or 55 too: look at two before changing anything.
- **Dawn and Dusk**: 47 to 53 here (± 4.6); 49 to 51 in the last of the four judgings, 43 ± 4.5, 50 and 52 in the three before, 48.4 ± 2.4 over all 1600.
- **Length**: 19:27 on average here, 16 to 27 minutes; in the four judgings 4 of 1600 under 15 minutes, none under 12, 5 over 28. It is the long end of what we want: three in ten last over 20.
- **Who leads**: the side that takes the first tower wins 60 of 100, the first Wyrm 55, the one with more gold at ten minutes 64, at fifteen 73. A lead matters and does not decide; nothing needed softening.
- **A round of everything** at level 8 takes 43% (Thimble) to 75% (Veyra); at 15 Azhur takes 96, Ysmere 80, Veyra 79, Tock 77, nobody else more than 61.
- **Early and late**: in the shortest and the longest third of matches everybody wins between 39 and 57 of 100 (± 9); it was 26 to 79. What is left, over all 1600: Kindle is better late (44, then 55), Azhur early (57, then 47).
- **Holds**: between bots the longest anybody is held in a match is about 1.4 s, and more than 2 s without a pause happens to a champion once in fifteen matches or less. A person who chains on purpose holds longer, and `arena grip` plays that person: Oolo 2.1 s with everything he has (it was 2.6, and 37% of half a minute; now 24%), Mossgar 2.1 and Ysmere 1.7 with R, Azhur 1.7, Thimble 1.3, Tock 1.0, Halvard 0.8, Kessa 0.2, Veyra and Kindle nothing.
- **Healing**: Thimble gives back 1030 a minute, not 1530, himself included; to others 480, not 750.

## The first ten: good at, bad at, what changed and why

Harm is written *first rank + each further rank*.

| | Good at / bad at | Why it was off | What changed |
| --- | --- | --- | --- |
| **Tock** | holding a place he has prepared / leaving it, being jumped | Won 69 with things that need no aim: sparks find their own way, and each one primed Storm, so many of his 28 Surges a match were nobody's doing | Spark 16 + 10 to 14 + 9, 18 to 13% of magic, every 1.2 s not 1.1; sparks prime for 2.4 s after a cast, not 3; Beam 68 + 40 to 64 + 37, 65 to 57% of magic; a sentry's beam 35 to 30%. Health 590 to 625 |
| **Thimble** | long exchanges, keeping four alive / being alone, a friend who falls in a second | Won 65: healed 1530 a minute *and* hit like a mage | Star 65 + 32 to 51 + 25, 50 to 42% of magic, heals 42% of that instead of 60, 7.5 to 8.3 s, 50 to 65 mana; Cloak 70 + 45 to 60 + 37, 60 to 55% of magic, 12 to 13.5 s; Lantern heals 48 + 28, not 55 + 32 |
| **Ysmere** | fights in a doorway / anybody who reaches her | Won 64 from a safe distance: what she holds and slows counts for more than her harm | Shatterstar 60 + 35 to 52 + 30, 55 to 50% of magic, 7.5 to 8.5 s; Moon 200 + 110 to 190 + 105, 90 to 72% of magic, 110 to 120 s; Starwell 14 to 15.4 s; Glacier Crest 60 + 35 to 54 + 31 |
| **Veyra** | the second kill, one who stands alone / five who stand together | Won 32: little harm, and Eclipse unspent in half her deaths (now 38 of 100) | A takedown readies Moult and Flit. Flit 12 to 10.5 s and gives back 85% of that, not 70; Blades 6.5 to 5.6 s, 34 to 42% of attack; Eclipse 95 to 85 s, 15 + 14 a cut, not 15 + 8. Moult's burst, which seldom met anybody, 40 + 22 to 32 + 18. Health 585 + 91 to 615 + 99, speed 4.05 to 4.15. Bots spend Eclipse sooner and come to help from further away. Eclipse begins after 0.25 s, not 0.12, and a dash or a blink between two cuts ends it: before, nothing a foe did after the click changed anything |
| **Azhur** | foes who must come through a gap / open ground | Won 39 and died most: he had to stand within 7 to do anything | Bolt reaches 7.8, not 7, 6.5 to 5.8 s, 65 + 35 to 66 + 36; Cloud and Eye 7.5 to 8.4 far; Cloud 13 to 11.5 s, Step 16 to 12.5 s, Eye 115 to 105 s; Charged Air 8 to 11%. Less at once: Step 50 + 30 to 40 + 24, Eye 190 + 100 to 180 + 95 and 70 to 58% of magic. Health 575 + 89 to 625 + 94, armour 21 to 26. Bots step away below 52% health, not 38 |
| **Kindle** | the middle of several foes, long matches / the first minutes, whoever keeps away from her | Won 43, alone at the top | Pounce 75 + 42 to 81 + 45, 7.5 to 6.8 s; Ring 7 to 6.4 s, 55 to 65% of attack, heals 38 + 20 to 46 + 24; the double 45 to 65% of attack. Health 625 + 95 to 660 + 101 |
| **Halvard** | duels / catching anybody | Won 43 | Reach 60 + 34 to 68 + 38, 70 to 75% of attack, 9 to 8.5 s; the third blow heals 23 + 5 a level, not 18 + 4; swords 14 to 16. Health 655 to 675 |
| **Oolo** | taking blows meant for others, pulling one out of a crowd / hurting anybody | Won 45: takes most blows of all and got little for it, and his lane fell first | Gloop 12 to 10.4 s, its hand flies 19, not 17; Swallow holds a foe 1.1 s, not 1.4, every 13.2 s, and hits for 100 + 55, not 85 + 45; whoever is spat out slips through his own hands for 1 s; Bounce 15 to 12.7 s; a droplet gives back 80% of the blow that tore it off, 3% of health at most, and a scratch sheds none; Jelly 250 + 200 to 290 + 220. Health 675 + 98 to 688 + 113, armour 34 to 37, attack 58 + 3.3 to 62 + 3.6 |
| **Mossgar** | starting a fight and holding it / being shot from afar | Even, then ahead once others came down | Rootwave 65 + 45 to 60 + 40, 8.5 to 9 s; Valley 150 + 90 to 135 + 80; Landslide 15 to 16 s; 105 to 100 health a level |
| **Kessa** | everything with somebody in front of her / everything without | Even from the start | Skyshot 55 + 35 to 52 + 33 |

### The three who came later

Their first league (400 matches) had Oolo at 39, Vanda at 41, Solenne at 42, Murmur at 44 and Tock at 61.

| | Good at / bad at | What changed |
| --- | --- | --- |
| **Solenne** | reaching far, her own hour / whoever gets close to her | attack 60 + 2.8 to 63 + 3.1, Q 42 + 21 to 45 + 23 |
| **Vanda** | one mistake of a foe / five who walk together | Q 22 + 11 to 27 + 13 and more of attack, health 605 + 97 to 622 + 99. She died with R unspent in 54 of 100 deaths, so bots now use it sooner, and at the latest when she is about to fall |
| **Murmur** | keeping others alive and unseen / being caught alone | health 600 + 90 to 620 + 93, Q 68 + 37 to 72 + 39 |

In the same leagues Oolo got 715 + 117 health and Q 82 + 48, and Tock lost a little: sparks 13 + 8.5, W 60 + 35, health 610 + 88.

Less harm makes matches longer, so spires bear 6% less (2500 to 2350, 2900 to 2700, the Heartwell 4200 to 3950), and after the Slimefall they lose 20 armour a minute instead of 16 and minions hurt them 40% more each minute instead of 18.

## What is still weak, and what to know before touching it

- **Kills are not worth much by themselves.** Veyra has by far the best takedowns to deaths and still wins least. She is near a champion of the others for 18% of her life, the rest for 23 to 31: bots send her to the wilds. Look at `in fights` before giving anybody more harm; in the hands of a person who goes where the fight is she may well be too strong.
- **Tock sets off as many Surges as before**, 29 a match, though his sparks prime for a shorter time. He is even because each of them hurts less. If he comes out ahead again, that is where.
- **Moult's burst meets a champion 24 times in 100, Azhur's Thunderstep 11**: bots use both to get away. Nobody has measured what they are worth to a person.
- **At level 15 Azhur's round takes 96%** of a soft target. It was 100, and he is a pure mage, but it is the highest there is.
- **Thimble's round takes 43%** at level 8, a little under the 45 we want of everybody. Hurting is not what he is for.
- Three units in the 1600 matches came to a stop beside where they were going (two champions, one minion, all near -47, 47). That is walking, not balance, and has not been looked into.
