# Slimefall

Five against five, for a land that is alive. Two sides wake the ley under the ground: wherever they fight, the earth takes their colour, carries them and works for them, and whoever breaks the other side's Heartwell wins. Thirteen champions, none of them human, fight with six magics that react with each other, in three lands that each play by a rule of their own.

Play it from above, or press `V` and go down there: over the shoulder of your champion, aiming with a cross. The rules are the same, so both kinds of players meet in one match.

Everything is written in [Slime](https://github.com/robzilla1738/slime): rules, bots, models, animation, shaders, pictures, sound and the server. There are no asset files. The whole game is one HTML page of about 13 MB, for computers, tablets and phones.

## Play

Open `live/page/index.html` in a browser; it is the finished game, all of it. (`tools/build.sh` makes the same page as `dist/index.html`.) It needs WebGL 2 and a graphics card; Chrome, Edge, Firefox and Safari have it. Alone, bots take the other nine places.

### With a mouse

| | |
| --- | --- |
| Right button | walk there; on a foe: attack |
| `Q` `W` `E` `R` | your four abilities, toward the pointer |
| `Shift` + `Q` `W` `E` `R` | raise an ability after a new level (Ctrl does it too, but browsers close the page on Ctrl+W) |
| `D` `F` | blink away, and your extra spell |
| `B` | go home to the spring: heal and buy |
| `P` | the shop, open anywhere, sells at the spring |
| `Tab` | how everyone does |
| `4` | plant a Watcher, an eye in the ground |
| hold `G` | point something out to your side |
| `A`, then click | walk there and attack whatever comes |
| `V` | the other view: over your champion's shoulder, and back |
| `Y`, `Space` | camera follows you or not; look back at yourself |
| `Esc` | pause, settings, leave |

#### Over the shoulder

| | |
| --- | --- |
| the mouse | look about; what is under the cross is what you mean |
| `W` `A` `S` `D` | walk |
| left button | attack what is under the cross, or whoever is nearest to it |
| `Q`, right button or `C`, `E`, `R` | the four abilities, toward the cross; with `Shift` raise one after a new level |
| `Space`, `F`, `4` | blink, your extra spell, plant a Watcher |
| `V` | back to the view from above |

### With two thumbs

The game sees by itself that it is played with fingers. Turn the phone; the picture lies on its side already, also when the phone keeps its pages upright.

| | |
| --- | --- |
| left thumb, anywhere at the lower left | a stick: draw, and that way you walk |
| the large sword | attack whoever is near; hold to go on. The small one beside it is for runelings and Spires |
| tap an ability | cast it at whoever it is meant for |
| hold it and draw | aim it yourself: lift to cast, go to the cross to let it go |
| hold it still | read what it does |
| the stone with a plus | raise an ability after a new level |
| tap the gold | the shop; at the spring the advised relic is one tap beside it |
| the eye at the top | the other view; there a finger on the right half turns your head |
| the house, the pin | go home; point something out to your side |
| finger on the map | look there |
| tap a foe, tap the ground | attack it, walk there; draw to look about, two fingers for the distance |

Settings has the size of the buttons.

### To know

**The one thing to know:** an ability leaves its magic on a foe for four seconds. A *different* magic on top, yours or a friend's, sets off a **Surge**, and the second magic decides which: fire detonates, frost freezes, storm leaps, wild heals, astral readies you sooner, shade silences. The land and everything else is under "How to play" on the first page.

**Is it slow?** Settings, Screen, Speed (on a phone: Settings, Pictures a second) shows how many pictures a second you get, and what draws them. The game lowers its own sharpness on slow computers, where that makes it faster. If it says that the browser draws without the graphics card, turn on hardware acceleration in the browser's settings.

## Play with friends

One small program serves the page and passes orders between the players; nothing else is needed.

```sh
export SLIME=/path/to/slime          # see "Build and change"
tools/build.sh                       # makes dist/index.html, if you do not have it
$SLIME run packages/relay --backend native --grant-net 'listen:0.0.0.0:7777' --grant-fs ./dist --grant-fs-ro
```

Everybody on the same network opens `http://YOUR-ADDRESS:7777/`, one of them chooses "Play with friends" and makes a room, and the others type its five letters or open its link. Up to ten play and six watch; bots fill the open places, whoever loses the line comes back into the running match. For the internet, put the program on a server behind something that speaks TLS (the few lines for that are in [docs/MULTIPLAYER.md](docs/MULTIPLAYER.md)), or let Cloudflare do it: see below.

To try it without any of this, open `dist/index.html` in two tabs of one browser: they find each other by the five letters.

## Put it on the internet

**[docs/DEPLOY.md](docs/DEPLOY.md) is the whole of it, step by step.** In short: `live/` and `wrangler.jsonc` are ready for Cloudflare: the page as a file, and a room for each group of friends (`cloud/worker.mjs`). Once, in the Cloudflare dashboard: Workers & Pages, Create application, import this repository, name it `leyfall`, leave the build command empty and the deploy command as it is (`npx wrangler deploy`). From then on every push to `main` goes live. After a change to the game:

```sh
tools/build.sh && tools/live.sh      # puts the new build into live/, then commit and push
```

[docs/MULTIPLAYER.md](docs/MULTIPLAYER.md) has the details, and how to host it on a server of your own.

There, and only there, people can also sign in (a code by e-mail, Google or Discord), keep a name, a rank and a record, see who is online, mark friends and find a match with strangers. Nothing has to be set up for that; what it can do for now, what a real opening needs (a domain and one line in `wrangler.jsonc`), what is kept about people and what it costs is in [docs/ACCOUNTS.md](docs/ACCOUNTS.md).

## Build and change

```sh
export SLIME=/path/to/slime          # the branch v0.1.0/integration (it says 0.0.10), or 0.0.9
tools/build.sh                       # everything into dist/index.html
tools/build.sh fast                  # only what changed
```

Pictures and browser tests need Node and Playwright; the game does not.

| Read | About |
| --- | --- |
| [docs/BIBLE.md](docs/BIBLE.md) | what the game is: look, land, champions, rules |
| [docs/LANDS.md](docs/LANDS.md) | the three lands, what is different in each, how everything stands on its ground |
| [docs/KITS.md](docs/KITS.md) | how a champion's abilities are written |
| [docs/BALANCE.md](docs/BALANCE.md) | how even the champions are, how that is measured, what is still weak |
| [docs/CONTRACTS.md](docs/CONTRACTS.md) | how the pieces fit, every command and tool |
| [docs/TOUCH.md](docs/TOUCH.md) | how it is played with fingers, and what a phone gets instead |
| [docs/EFFECTS.md](docs/EFFECTS.md), [LIGHT](docs/LIGHT.md), [SCULPTING](docs/SCULPTING.md), [GLASS](docs/GLASS.md), [SOUND](docs/SOUND.md) | magic, light, models, interface, sound |
| [docs/MULTIPLAYER.md](docs/MULTIPLAYER.md) | hosting, and how all see the same world |
| [docs/ACCOUNTS.md](docs/ACCOUNTS.md) | signing in, who is online, finding a match, ranks; what the owner does |

## What is not known yet

The game was made on a machine without a graphics card, without loudspeakers and without a phone. Pictures, rules, menus, fingers (made-up ones) and the line between players are tested; how fast it runs on real graphics cards and real phones, how warm they get, and how it sounds to a human ear is not.
