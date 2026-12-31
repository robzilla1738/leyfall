# Playing together

Up to ten players and six watchers share a room, named by five letters such as `KFKQB`. Open places are taken by bots. Playing alone goes through the same code without a wire.

## Play online

[Start a room](https://leyfall.terminalmail.workers.dev/?room=new) and share the link or code. For public matchmaking, open [Slimefall](https://leyfall.terminalmail.workers.dev/) and choose **Find a match**. Two or more players can start after about 20 seconds. A solo player gets the option to play with bots after 30 seconds. See [matchmaking rules](ACCOUNTS.md#finding-a-match).

## Hosting

One program, the relay, serves the game's page and passes orders between the players. It is written in Slime (`packages/relay`).

```sh
export SLIME=/path/to/slime                                  # see README
tools/build.sh                                               # makes dist/index.html
$SLIME run packages/relay --backend native --grant-net 'listen:0.0.0.0:7777' --grant-fs ./dist --grant-fs-ro
```

It may listen on that one port and read that one folder, nothing else. Others open `http://ADDRESS:7777/`, make a room, and send its link around; `?room=KFKQB` joins at once and `?room=new` opens a room at once.

**For friends on the same network** that is all. The address is the host's own on the network (`ip addr` or `ipconfig`); the firewall must let the port in. Browsers count such a page as not secure, which costs only the button that copies the link; the address bar has it too.

**On a server** build it once and run the program itself, on the loopback address, with something in front that speaks TLS:

```sh
$SLIME build packages/relay --backend native --release -o build/relay       # about 10 s, makes build/relay/relay
SLIME_GRANT_NET=127.0.0.1:7777 SLIME_GRANT_FS_ROOT=dist SLIME_GRANT_FS_RO=1 build/relay/relay --host 127.0.0.1
```

Caddy, which fetches a certificate by itself, needs four lines:

```
play.example.org {
    encode
    reverse_proxy 127.0.0.1:7777
}
```

nginx needs to be told about WebSockets:

```
location / {
    proxy_pass http://127.0.0.1:7777;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
}
```

The proxy must run on the same machine and send `X-Forwarded-For`, or all players count as one address (see the limits). The relay believes that header only from the loopback address. These two configurations are written from the programs' manuals and have not been tried here; the relay's side of them (the headers they send) has.

To keep it running, for example with systemd:

```
[Service]
WorkingDirectory=/srv/slimefall
Environment=SLIME_GRANT_NET=127.0.0.1:7777 SLIME_GRANT_FS_ROOT=dist SLIME_GRANT_FS_RO=1
ExecStart=/srv/slimefall/build/relay/relay --host 127.0.0.1
Restart=always
DynamicUser=yes
```

| Setting | Meaning |
| --- | --- |
| `--port 7777` `--host 0.0.0.0` | where it listens; the grant must allow it |
| `--page index.html` | the file it serves, inside the granted folder. A new build is picked up within two seconds |
| `--turn 1` | how many ticks travel together, 1 to 6. More saves small packets and adds delay |
| `--pace 1` | runs matches faster than life, for tests |

`GET /health` answers `ok rooms=2 players=11`. SIGTERM closes it. Rooms live in memory: restarting the relay ends them.

**On Cloudflare** no server is needed. `wrangler.jsonc` describes one Worker, `leyfall`: Cloudflare hands out `live/page/index.html` by itself, and `cloud/worker.mjs` answers `/ws`. Every room is a Durable Object of its own, which runs the same rules for rooms as the relay does, compiled from the same Slime (`live/net.wasm`, from `packages/net`). It wakes when somebody comes. With nobody connected it waits ten minutes for those who are only away (a phone drops the line as soon as it shows something else), five while a match runs, one when all have left on purpose; it also closes after two hours in which nobody does anything. The page names its room in the address of the line (`/ws?room=KFKQB`, `/ws?room=new`), because Cloudflare has to know the room before it can open the line.

```sh
npx wrangler@4 dev                    # serve the committed game locally
# In another terminal with Playwright and Chromium installed
node tools/nettabs.mjs http://127.0.0.1:8787
```

Beside the rooms stands one more Durable Object, the Hall: accounts, who is online, and matches for whoever has nobody to play with. It is in [ACCOUNTS.md](ACCOUNTS.md). Rooms of friends do not need it, and go on when it is away.

Page and rooms must come from the same build, which `tools/live.sh` sees to; whoever still has an older page open is told to reload. When a new version goes live, rooms in play are cut off sooner or later, as with a relay that is started again. The [release checks](DEPLOY.md#verify-a-release) cover live rooms, reconnects and matchmaking.

**A page elsewhere** can use a relay with `?relay=wss://play.example.org`. A page served by `https` can only reach `wss`.

**Without any server**, two tabs or windows of the same browser play together when the game is opened as a file. The tab that opens the room keeps it; when it closes, the room is gone. `?relay=tabs` does the same on a served page. A page inside another page does it too, as it does not come from a relay; when it is sealed off, so that it has no origin of its own, tabs cannot find each other either, and it offers no rooms.

## How it works

Every page runs the whole match. Only orders travel, and everyone carries out the same orders at the same tick, so all see the same world.

The relay is the clock. Thirty times a second it closes a tick with whatever orders have come in, and appends it to the room's **log**. Every member is fed from that log, each from their own place in it. Being on time, falling behind and coming back after ten minutes are therefore one mechanism, and nobody ever waits for a slow player.

A page plays a tick a little after the soonest it could have come: the **cushion**, 0.8 to 6 ticks, follows how unevenly ticks arrive. It bends its speed by a few percent to stay there. When it is more than twelve ticks behind it runs as fast as the machine can.

From a click to its tick passes the way to the relay and back, half a tick of waiting on average, and the cushion. Measured by `tools/nettest.mjs`, give or take ten from run to run, before the full rules were in:

| Each way | Order carried out after | Nine in ten within |
| --- | --- | --- |
| 0 ms | 65 ms | 80 ms |
| 20 to 25 ms | 105 ms | 120 ms |
| 50 to 65 ms | 180 ms | 195 ms |

Every five seconds each page tells the relay what its world adds up to. If one disagrees with the rest, it alone starts the match anew from the log; after the second time it says so (`NO_DRIFT`). With two players who disagree, the host is believed.

Places are rounded to 1/512 before the player's own page uses them, so everyone gets the same ones. A walking order is six bytes, a second of a quiet match thirty.

| File | What it does |
| --- | --- |
| `packages/net/src/order.slime` | an `Order` as bytes, and which orders are allowed at all |
| `lobby.slime` | the room as everyone sees it, names, room codes |
| `room.slime` | the relay's side: seats, the clock, the log, checking sums. Knows no sockets |
| `link.slime` | the player's side: what menus and the frame loop call |
| `tab.slime` | the same room for a browser worker |
| `sum.slime` | what a world adds up to |
| `trial.slime` | tests: whole evenings over a bad wire in made-up time |
| `packages/relay/src/main.slime`, `web.slime` | sockets, HTTP, WebSocket |
| `web/net.mjs` | the browser's connection: hello, heartbeat, coming back, tabs |

If a new kind of `Order` is added to `sim`, or an `a` may be larger, say so in `sound` in `order.slime`: what it does not know the relay drops. If the messages or the log change, raise `PROTOCOL` in `lobby.slime` and in `web/net.mjs`. If `World` gets a new field that decides a match, add it to `hash` in `sim`.

## For menus

`play.Game.link` is a `net.Link`. `play.Game.hall` is the way to the Hall ([ACCOUNTS.md](ACCOUNTS.md)). Read the link's fields, call its functions; changes show up a moment later. All of it works the same in a room of one's own with no wire (`alone`), so one screen of choosing serves both.

| Read | |
| --- | --- |
| `wire` | `WIRE_NONE` alone, `WIRE_CALLING`, `WIRE_ROOM`, `WIRE_LOST` |
| `trouble` | why something ended or was refused, `NO_*` in `room.slime`; show it, then set it to 0 |
| `lobby.code`, `code_text(code)` | the room and its five letters; `code_number(letters)` is 0 when they are none |
| `lobby.phase` | `PHASE_LOBBY`, `PHASE_PLAY`, `PHASE_OVER` |
| `lobby.chairs[0..9]` | `owner` (member or -1), `champ` (-1 not chosen), `spell`, `bot` (0 open, 1 to 4), `ready`, `held` (a bot plays for them) |
| `lobby.members[0..15]` | `here` (`GONE`, `HERE`, `AWAY`), `seat` (-1 watches), `ping`, `name` |
| `lobby.seat()`, `lobby.hosting()`, `lobby.free(champ, seat)`, `lobby.can_start()` | |
| `lobby.count` | thousandths of a second until the first tick |
| `lobby.made` | the Hall made this room: nobody is host, everybody chooses until the time is up, and it begins by itself |
| `lobby.winner` | -1, 0 or 1 once the match is over |
| `said[(said_n - 1) % 24]` | newest line of chat or news: `what` (`SAY_*`), `name`, `text`, `n`, `age` |
| `rtt`, `delay`, `lead` | there and back; from an order to its tick; the cushion in ticks |
| `stalled` | seconds without news of the match; worth showing above 0.7 |
| `hurry`, `done()` | catching up, and how far |

| Call | |
| --- | --- |
| `alone()` | a room with no wire. `alone_with(setup)` begins at once |
| `host()`, `join(code)`, `leave()`, `copy_link()` | |
| `name(n)` | once is enough, also before joining; `name_of("Rowan")` makes one |
| `sit(seat)` | -1 watches. In a running match a watcher may take a bot's place; the relay does it by itself for whoever comes in |
| `champ(seat, c)`, `spell(seat, s)` | one's own seat until ready; the host also chooses for bots. What a bot has is free for a person: the bot takes another |
| `ready(on)` | |
| `bot(seat, strength)` | host only; seat -1 is how strong all bots are, also those that fill open places |
| `start()`, `again()`, `kick(member)` | host only, but anyone may call `again` after a match |
| `chat(letters, side)` | |
| `paused` | set it to stop time; alone only |

## When people leave

| What happens | What follows |
| --- | --- |
| A connection breaks for less than 2.5 s | Nothing. The page comes back by itself and catches up |
| It breaks for longer | A bot of strength 3 plays for them, from the same tick on every page. The page keeps trying for three minutes, and for as long as it is out of sight |
| The page is out of sight or its machine sleeps | The same after 8 s |
| They come back | They get the match so far, run through it quickly, and have their seat again once they are within 1.5 s of the present. A page that comes back into sight, or hears of another net, asks at once whether its line still holds and calls anew after 1.5 s of silence; without such a sign after 4 s. Reloading the page or opening the link again in the same browser is enough; with several tabs in one room, a new tab gets the seat of the one closed last |
| They leave on purpose | The bot stays. When they come back while the match runs, it hands the champion back |
| Someone new comes while a match runs | They take over the first champion that a bot leads. When people lead all ten, they watch |
| The match is over | Chairs that were open before it are open again |
| The host goes | After 8 s whoever has been there longest is host |
| Somebody goes before a match | Their place waits two minutes, and nobody has to wait for them: the match can begin, with a bot for them |
| Everyone goes | The match stands still. The room waits ten minutes for people whose line broke (a phone that shows the messenger has none), five when all have left a match on purpose, one when all have left before it |

## Limits

| | |
| --- | --- |
| Connections, rooms | 240 and 48; from one address 40 and 6 |
| Wrong room codes from one address | 12 a minute |
| One message from a player | 4096 bytes |
| Orders, other wishes, lines of chat for each player | 30, 10 and 1 a second, with some to spare |
| A reader too slow for | 256 KB is let go |
| A connection that says nothing | is let go after 15 s; the relay asks after 4 s |
| Rooms where nobody does a thing | close after two hours |
| A match | three hours |

Ten people in one match cost the relay about 2% of one core and 3 MB.

Nothing a player sends is trusted: every length and number is checked, orders are given for the player's own seat only, and what cannot be is dropped. What this design cannot stop: every page knows the whole world, so a changed page can show what should be hidden. It cannot do what the rules do not allow. The relay has no accounts, and whoever has the link can come in; the host can turn people out. At Cloudflare people may have accounts ([ACCOUNTS.md](ACCOUNTS.md)): a room checks the token of whoever signed in, and what it writes down about a match is what most pages agree on.

## Checks

```sh
$SLIME test packages/net --backend jit --no-record
$SLIME test packages/relay --backend jit --no-record
node tools/nettest.mjs            # 50 s: a real relay, three players on slow, uneven and breaking wires, hostile visitors
node tools/nettest.mjs quick      # half a minute
node tools/nettest.mjs relay=wss://play.example.org       # is my server all right?
node tools/nettabs.mjs            # 20 s: two real pages, as tabs of a file and over the relay
node tools/menutest.mjs           # a minute: clicks through every page alone, then two tabs meet, talk, get ready and play
```

`press`, `told`, `give` and `hash_now` in `packages/play` exist for the last four.

## What Slime 0.0.9 lacked

- **Waiting for several sockets at once.** `std` can wait for one. The relay looks at all of them and then rests in `accept`: 2 ms while a match runs, 8 ms with only a lobby, 200 ms when nobody is connected.
- **Sockets in lists.** A `TcpStream` must be used up exactly once. A `Vec` of structs that hold one works when they leave through `swap_remove` and are taken apart, and when the function that owns the list never returns; the relay therefore ends with `Process.exit`.
- **`Ws.decode_frame` works only natively and copies.** The relay reads frames with the plain `parse_frame_header` from `std.ws` and takes the mask off itself, which can also be tested.
- **Random numbers fit for secrets.** The secret that gives a seat back is made in the browser. Room codes come from ordinary dice stirred with the clock and those secrets, and guessing is slowed down.
- **Compression.** The page goes out as it is; a proxy in front can compress it. Browsers that have it are told so with an `ETag`.
- **Bytes in WebAssembly.** An array of `u8` takes four bytes for each there, while `slime inspect layout` counts one. Lasting bytes in `net` are packed into `u32`, and `tools/bundle.mjs` adds room for the others.
- **`slime run` passes SIGTERM on to nobody**: a relay started with it from a service manager would live on. Ctrl-C in a terminal reaches both. Servers should run the built program.
