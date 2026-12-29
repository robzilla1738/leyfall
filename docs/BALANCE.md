# Even champions

Ten champions, any five of them against the other five, and each should be a good answer. This page says what "even" means here, how to measure it, where it stands, and why the numbers are what they are.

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
- The bots are part of the measure: they use an ability as `urge` in the champion's own file tells them. A strong champion played badly looks weak. The league says how even the champions are *between these bots*, and people are not these bots.
