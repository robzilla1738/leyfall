# Slimefall

**[Play Slimefall](https://slimefall.slimelang.org/)** · [Multiplayer](docs/MULTIPLAYER.md) · [Accounts](docs/ACCOUNTS.md) · [Deployment](docs/DEPLOY.md)

Five against five, for a land that is alive. Two sides wake the ley under the ground: wherever they fight, the earth takes their colour, carries them and works for them, and whoever breaks the other side's Heartwell wins. Thirteen champions, none of them human, fight with six magics that react with each other, in three lands that each play by a rule of their own.

Play it from above, or press `V` and go down there: over the shoulder of your champion, aiming with a cross. The rules are the same, so both kinds of players meet in one match.

[Slime](https://github.com/robzilla1738/slime) powers the game rules, bots, models, animation, shaders, sound and room logic. The browser client fits in one HTML file. A Cloudflare Worker runs online rooms and matchmaking.

## Play

[Open the game](https://slimefall.slimelang.org/) on a computer, tablet or phone with WebGL 2. Choose **Play** for a solo game with bots, **Find a match** to join the queue or **Play with friends** to share a room. Guests can play all three ways.

Sign in with Google, Discord or an email code at [slimefall.slimelang.org](https://slimefall.slimelang.org/) to keep your name, rank, match history, friends and settings. See [accounts](docs/ACCOUNTS.md) and the [privacy policy](https://slimefall.slimelang.org/privacy) for details.

For offline play, open `live/page/index.html` directly in a browser. Local files support solo play and rooms between tabs in the same browser.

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

[Create a room](https://slimefall.slimelang.org/?room=new) and share its link or five-letter code. Up to ten people can play and six can watch. Bots take the open seats. If you disconnect, reopen the room link in the same browser to rejoin.

### Host a LAN game

To run a standalone relay on your network, use the following commands.

```sh
export SLIME=/path/to/slime          # see "Build and change"
tools/build.sh                       # makes dist/index.html, if you do not have it
$SLIME run packages/relay --backend native --grant-net 'listen:0.0.0.0:7777' --grant-fs ./dist --grant-fs-ro
```

Players on the same network open `http://YOUR-ADDRESS:7777/`. The [standalone relay](docs/MULTIPLAYER.md) supports private rooms. Accounts and public matchmaking run on the live Worker.

## Deploy

Cloudflare deploys every push to `main` from the files checked into this repository. See the [deployment guide](docs/DEPLOY.md) for release checks and recovery. When you change the game client or room logic, follow the build instructions below and run `tools/live.sh` to update both files in `live/` before committing.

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
