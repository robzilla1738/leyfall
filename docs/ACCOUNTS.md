# Accounts, players and finding a match

People can play Slimefall as guests, with nothing but the page. Whoever signs in keeps a name, a rank, a record, friends and settings. Signing in is done by [Clerk](https://clerk.com); everything else is kept by the game itself, in one small database at Cloudflare, called the Hall.

## What the owner does

### Live configuration

[Slimefall](https://leyfall.terminalmail.workers.dev/) uses the Clerk development instance configured by the public `CLERK_KEY` in `wrangler.jsonc`. Email sign-up and sign-in use verification codes. Google and Discord use Clerk's shared credentials. Users can delete their own Clerk account.

The `leyfall` Worker serves the key at [`/hall`](https://leyfall.terminalmail.workers.dev/hall). The Hall Durable Object stores player records and manages matchmaking. No Clerk secret key goes in the Worker or the repository. See [deployment checks](DEPLOY.md#verify-a-release) to test a release.

### Development limits

- The default limit is **100 users**. The hundred and first person can still play as a guest, but cannot make an account. ([Clerk: instances](https://clerk.com/docs/guides/development/managing-environments))
- Its safety is "more relaxed" on purpose, and Clerk says it is not made for real use.
- Its e-mails say that they come from a development instance, and Google and Discord ask people whether they want to sign in to something at `accounts.dev`, because Clerk lends the game its own entry there.
- It keeps the session with the help of a parameter in the address (`__clerk_db_jwt`), since the game and Clerk have different addresses.

Use this instance for testing with friends. Switch to production before a wider launch.

### Production on a custom domain

A production instance needs a domain you own. `workers.dev` belongs to Cloudflare and will not do. About an hour of work, and then some waiting.

1. **The domain at Cloudflare.** Buy one or bring one (dashboard, "Domains"). For this Worker custom domain, manage its DNS in Cloudflare.
2. **The game on it.** Workers & Pages, `leyfall`, Settings, Domains & Routes, Add, Custom Domain: for example `play.example.org`. ([Cloudflare: custom domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/))
3. **The production instance.** In the [Clerk dashboard](https://dashboard.clerk.com), at the top, "Development", then "Create production instance". Take over the settings of the development instance and give it the domain. Clerk does not copy the ways to sign in (Google, Discord), nor the people. ([Clerk: deploying to production](https://clerk.com/docs/guides/development/deployment/production))
4. **The records Clerk asks for.** Its page "Domains" lists a few CNAME records. Add them at Cloudflare, DNS, Records, and switch each to **"DNS only"** (the grey cloud): with the orange one Clerk cannot check them. It can take up to 48 hours until everybody sees them. Then press "Deploy certificates" at Clerk.
5. **Your own entry at Google.** Clerk, SSO connections, Add connection, For all users, Google, with "Use custom credentials" on; keep the page open, it shows an "Authorized Redirect URI". At the [Google Cloud Console](https://console.cloud.google.com/): a new project, APIs & Services, Credentials, Create credentials, OAuth client ID, Web application; "Authorized JavaScript origins" is the address of the game, "Authorized redirect URIs" is what Clerk shows. Put the client ID and secret into Clerk's page. Last, in Google's "Audience", set the publishing status to **"In production"**, or only 100 test users can come in. ([Clerk: Google](https://clerk.com/docs/guides/configure/auth-strategies/social-connections/google))
6. **Your own entry at Discord.** Clerk, SSO connections, Add connection, Discord, "Use custom credentials". At the [Discord developer portal](https://discord.com/developers/applications): New Application, OAuth2, Add Redirect with the address Clerk shows, Save Changes; put the client ID and secret into Clerk's page. ([Clerk: Discord](https://clerk.com/docs/guides/configure/auth-strategies/social-connections/discord))
7. **One line in the game.** In Clerk, "API keys", copy the *publishable* key (`pk_live_…`) and put it in place of the old one in `wrangler.jsonc`:

   ```jsonc
   "vars": {"CLERK_KEY": "pk_live_…"},
   ```

   Commit and push to `main` to deploy automatically. The secret key (`sk_live_…`) is not needed. Never put it into the repository.

Two things to know beforehand. **Everybody begins anew**: the accounts of the development instance belong to it, so names, ranks and records made there are not taken over (they lie in the database until they are removed). And after the change people can sign in **only at your own domain**: at the old `workers.dev` address the game still works, but as a guest.

Clerk's prices are on [its page](https://clerk.com/pricing); look there before you begin, they change.

### If something is wrong

| What you see | What it is |
| --- | --- |
| No "Sign in" on the title at all | the page does not come from the Worker, or `CLERK_KEY` is empty or misspelt. `https://leyfall.terminalmail.workers.dev/hall` must answer with the key |
| "The window did not come. Is the net there? Try again." | the browser could not fetch Clerk's script: an ad blocker, or at a new domain the certificates are not ready |
| "We couldn't verify your browser" when making an account | Clerk's guard against robots could not load its script from `cdn.protect.clerk.com`: most often an ad blocker |
| Signed in at Clerk, still a guest in the game | the Hall does not accept the token. Most often the page is open at an address that is not the domain of the instance |
| "The hall is closed for a moment" | the Hall does not answer. The page tries again by itself. If it stays so until midnight UTC, the free plan's day is used up, see [costs](#what-it-costs) |

Cloudflare's dashboard, Workers & Pages, `leyfall`, Logs, shows what the Hall complains about. No name, address, token or number of a person is ever written there.

## What it is made of

| File | What it does |
| --- | --- |
| `cloud/hall.mjs` | the Hall: a Durable Object with its own SQLite. Who plays, what they did, who is here, who looks for a match |
| `cloud/rules.mjs` | what it decides, without any wire: names, who plays with whom, ratings |
| `cloud/token.mjs` | is somebody who they say they are? |
| `cloud/worker.mjs` | the door: `/hall` leads to the Hall, `/ws` to the rooms; and the rooms |
| `web/hall.mjs` | the page's end of the line, Clerk's windows, and what follows an account |
| `packages/net/src/hall.slime` | the messages read, checked and kept for the menus |
| `packages/front/src/seek.slime`, `souls`, `you`, `tops`, `badge`, `gate`, `tales` | the pages: finding a match, players, oneself, the best; badges and the corner on the title; what holds them together; all words |
| `tools/halltest.mjs`, `halltabs.mjs`, `clerkstand.mjs`, `dev.mjs`, `fakehall.mjs` | the tests, see below |

**Without the key**, opened from disk, or served by the plain relay, there is no Hall: the page asks for `/hall` once, gets no answer, and shows nothing of all this.

### Who is somebody?

Clerk's script is fetched only when somebody presses "Sign in" or was signed in the last time. The game starts without waiting for it. When it is there, the page asks Clerk for a token, which lives one minute, and sends it to the Hall and to the room it enters. Both check it themselves (`cloud/token.mjs`): signed with RS256 and no other way, by a key that Clerk publishes at `/.well-known/jwks.json`; from this very instance (`iss`); for this very page (`azp`); not too old and not too young. The keys are kept for six hours, for two days when Clerk cannot be reached.

What a page *says* about who it is counts for nothing. The Hall finds an account by a SHA-256 sum over Clerk's number of the user, and gives everybody a short random number of their own; that and the name are all that others ever see.

### Finding a match

Whoever presses "Find a match" stands in the queue, alone or with a party of up to five, for one land or any. The Hall makes a match as soon as ten have come together, or after twenty seconds with whoever is there, if there are at least two (`deal` in `rules.mjs`). Parties stay on one side; sides are first even in number, then in strength. Then it opens a room, which has no host: everybody has 45 seconds to choose, after that the room chooses, bots take the free places, and it begins.

Whoever is alone for thirty seconds is offered a match with bots. Such a match, and every other one with a bot in it, stays open for five minutes: whoever looks for a match in that time takes the place of a bot.

Closing the page or pressing "Cancel" leaves the queue at once. A page that waits says so again every ten seconds.

### How a match counts

When it is over, every page tells its room what its world has added up; the room believes what most of them say, and tells the Hall once. A match counts for the **record** from four minutes on. It counts for the **rank** if the Hall made it and there were people on both sides: Elo with the average of each side, where a bot is worth the average of all people in the match. A win or loss moves up to 32 points for the first twenty matches, then up to 20. Everybody starts at 1000.

Whoever leaves and is not back for the last three minutes has lost, for the rank too. If the pages do not agree, nothing is written at all.

Ranks are only names for ratings: Ember, Spark, Lantern, Beacon, Bloom, Starfall, Heartwell. "The best" are the first hundred with at least ten matches that counted.

A match alone against bots happens in one page only, and the Hall has to believe it. So it stands apart from everything else and moves no rank.

## What is kept about people

| Kept | Where | For how long |
| --- | --- | --- |
| E-mail, or the account at Google or Discord | at Clerk, never in the game | until the person deletes the account at Clerk |
| A sum over Clerk's number of the user, a random public number, the name, when it was changed, first and last visit | the Hall, table `players` | until deleted |
| Rating, how many matches counted, the record, the last twenty matches | the same | the same |
| Settings and last choices | the same | the same |
| Whom somebody has marked as a friend, from whom they want to hear nothing | `stars`, `hushed` | until undone, or one of the two is deleted |
| The number of a finished match, so that it is not written twice | `matches` | seven days |
| Who is connected: name, what they do, a sum over the network address | with the open line, in no table | until the page is closed |

Chat is not kept. The network address is never written down, only a sum of it is held while a line is open, for the brakes.

**Deleting.** On the page "You" there is "Delete everything". It asks once more and then removes the account from all tables at once. The Hall wants a fresh token for it: an open page alone is not enough. The sign-in at Clerk is the person's own and stays; the page says so and opens Clerk's window, where "Delete account" is. (Whether people see that button is decided in Clerk's dashboard: "User & authentication", "User model", "Allow users to delete their accounts". Look once that it is on.) If somebody writes to you instead, delete the user in Clerk's dashboard; what the Hall still has can then be connected with nobody, and disappears when you remove the row.

Settings follow the account: sound, picture, keys and last choices. What was changed last wins. The name on the page and the seat in a running match stay in the browser.

## The messages

One WebSocket at `/hall`, small binary messages. The first byte says which; numbers are little-endian; *num* is a number in seven-bit pieces; a *name* is one byte for its length (16 at most) and a *num* for each letter. Whoever sends something that cannot be read is let go. `cloud/hall.mjs` and `packages/net/src/hall.slime` are the two ends; if one changes, change the other.

| From the page | | |
| --- | --- | --- |
| 64 | hello | version (1), build (4 bytes), the page's own secret (8), a token or nothing. Again whenever somebody signs in or out |
| 65 | guest | the name of a guest |
| 66 | doing | 0 in the menus, 2 choosing, 3 playing, 4 watching, 5 alone; the room (4) |
| 67, 68 | look, stop | the land 0 to 2, or 3 for any |
| 69 | bots | begin with bots now |
| 70, 71, 72 | players, the best, me | from which place (2) |
| 73 | name | a new name |
| 74, 75 | star, hush | whose number (4), on or off |
| 76 | invite | whose number (4), 0 into my room, 1 into my party |
| 77 | answer | which invitation (4), 0 no, 1 yes, 2 no and never again |
| 78, 83 | leave the party, back into it | after the Hall was away: the party (4), do I lead |
| 79 | watch | whose number (4) |
| 80 | alone | champion, land, won, seconds (2), takedowns, falls, assists |
| 81 | keep | which setting, when it was changed (4), how many words, the words |
| 82 | erase | a token |

| From the Hall | | |
| --- | --- | --- |
| 96 | you are | signed in or not, public number (4), name, rating (2), how many counted (2), bits: 1 a new account, 2 no name chosen yet |
| 97 | count | here (2), looking (2) |
| 98 | no | to which message, why (`WHY` in `hall.mjs`) |
| 99 | players | how many in all (2), from (2), how many here; each: number, bits, name, rating, doing, minutes |
| 100 | the best | my own place (2), how many; each: number, name, rating, matches, wins |
| 101 | me | the record |
| 102 | looking | do I look, how many do (2), nobody else for thirty seconds, land, seconds waited (2) |
| 103 | found | the room (4), land, does it run already, ten seats: 0 a bot, 1 a guest, 2 somebody; name, rating |
| 104 | party | its number (4), who is in it |
| 105, 110 | an invitation, an answer to mine | |
| 106 | counted | how (`RATED`), rating before and after (2 each), how many counted, the room |
| 107 | kept | as 81 |
| 108 | go | to this room (4), 0 to watch, 1 invited |
| 109 | erased | |

The text `?` is a heartbeat every thirty seconds; Cloudflare answers it with `!` without waking the Hall.

Rooms and the Hall talk by calls between Durable Objects: the Hall calls `make` and `admit` of a room, a room calls `know` (whom does this token speak of?), `book` (this is how it ended) and `over`.

## Against mischief

- **Brakes.** Each line has thirty points and gets three a second, each message costs one to six; each address has ten times as much. Beyond that the answer is "not so fast", and far beyond it the line is cut. New lines: forty a minute from one address, sixty at a time. One message: 5000 bytes at most.
- **Names.** 2 to 16 letters, once an hour, each only once: large and small letters, spaces, dots, accents and look-alikes from other alphabets make no difference. A short list forbids a few insults and whatever would pass for the game itself. Names are drawn letter by letter by the game and never become HTML.
- **Invitations.** One to the same person every twenty seconds, four waiting at most, and "Hear no more from them". Whoever is not heard is not told so.
- **SQL** only with bound values. **Logs** name nobody.
- **Origin.** Only the game's own page may open the line.

What this cannot stop: ten people who agree among themselves on how a match ended are believed. Two friends can push each other's rating if they find each other in an empty queue. And as before, a changed page can show what should be hidden, since every page knows the whole world.

## What it costs

From Cloudflare's price lists for [Durable Objects](https://developers.cloudflare.com/durable-objects/platform/pricing/) and [Workers](https://developers.cloudflare.com/workers/platform/pricing/), December 2026. The page itself is a file, and files are free without limit.

| Free plan, each day | | One match of twenty minutes takes |
| --- | --- | --- |
| time in memory | 13,000 GB-s | **154** (a room is awake all the time: 0.128 GB for 1200 s) |
| requests to Durable Objects | 100,000 | with two people about 400, with ten about 1,900 (twenty messages count as one; I reckon with three a second from everybody who plays) |
| rows written | 100,000 | about 60: the room's own alarm every thirty seconds, one or two for each player, a handful for the Hall |
| rows read | 5,000,000 | a few dozen |
| calls to the Worker | 100,000 | one for each page and room |

So the free plan carries about **80 matches of twenty minutes a day** when two to four people play in each (the time in memory ends first), and about **50 with ten people in each** (the requests end first). A room in which people only wait costs as much as one in which they play, so it closes a minute after all have left.

The Hall itself is nearly free: it sleeps between messages, and a sleeping Durable Object costs nothing even with a thousand open lines. A page that stands open costs six requests an hour. Showing "The best" reads a hundred rows. Ten thousand accounts take about 20 MB of the 5 GB.

**When the day is used up**, Cloudflare refuses new work until 00:00 UTC: no rooms, and the Hall is closed. Alone against bots the game still works. The [paid plan](https://developers.cloudflare.com/workers/platform/pricing/) costs 5 dollars a month and holds 400,000 GB-s (some 2,600 such matches a month) and a million requests (some 500 matches with ten people in each, or 2,500 with two). Beyond that Cloudflare counts in whole millions: 12.50 dollars for a million GB-s, which is 6,500 matches more, and 0.15 for a million requests.

These are sums from price lists and from how often people click, not from a bill. The dashboard shows the real use under Workers & Pages, Durable Objects.

## Tests

Most tests need neither Clerk nor the net. A stand-in takes its place (`tools/clerkstand.mjs`): a small server on this computer with a key pair of its own, which answers `/.well-known/jwks.json` and gives the page a script that behaves like Clerk's. It works because a publishable key is nothing but the name of a host; only for `localhost` and `127.0.0.1` is plain http allowed.

```sh
export WRANGLER=path/to/node_modules/.bin/wrangler        # Cloudflare's runtime on this computer: npm install wrangler
tools/build.sh && tools/live.sh
node tools/halltest.mjs                  # four minutes: tokens good and bad, names, matches of two and ten, parties, results, ratings, leaving, floods, a Hall that is started anew
node tools/halltest.mjs match friends    # only these parts
node tools/halltabs.mjs                  # five minutes: real pages sign in, find each other, play, and one deletes everything. LOUD=1 shows every message
node tools/menutest.mjs                  # clicks through the pages of the Hall too, with a made-up Hall (tools/fakehall.mjs)
$SLIME test packages/net --backend jit --no-record
```

The same with the real Clerk:

```sh
REAL=pk_test_… node tools/halltabs.mjs                         # behind a proxy also NODE_USE_ENV_PROXY=1
```

It signs in as `ada+clerk_test@example.com` and `bo+clerk_test@example.com`, two people who exist in the development instance for this alone. Clerk [keeps such addresses for tests](https://clerk.com/docs/guides/development/testing/test-emails-and-phones): no letter is sent, the code is 424242. New accounts cannot be made by a program, Clerk's guard against robots stops them ("We couldn't verify your browser"), so that a new person can sign up, and that Google and Discord work, has to be tried by hand, once, at the live address. With a real key the Hall keeps to real time, whatever `PACE` says.

To try it by hand: `npx wrangler dev`, then `http://localhost:8787`. Signing in there uses the real development instance.
