# Putting Slimefall live

For whoever does it, person or agent. Everything that is served is already built and in the repository: **do not build anything**, no Slime compiler is needed.

`wrangler.jsonc` describes one Worker. It is called `leyfall`, the game's old name, on purpose: that keeps the address people know and what their browsers have saved. Do not rename it.

## Do this

```sh
git clone https://github.com/robzilla1738/leyfall && cd leyfall   # or, where it is already: git checkout main && git pull --ff-only
npx wrangler@4 whoami                                        # not logged in? npx wrangler@4 login, a person has to agree in the browser
npx wrangler@4 deploy --dry-run                              # must list ROOMS, HALL, KNOCKS, DOORS and CLERK_KEY
npx wrangler@4 deploy
```

More than one account at Cloudflare? Take the one that already has the Worker `leyfall`, and say so before the last two commands: `export CLOUDFLARE_ACCOUNT_ID=…` (`whoami` lists them). In the wrong account a second, empty game would appear at another address.

The first time, this creates the Hall: the class `Hall` with a database of its own, for accounts and for finding a match (the migration `hall`). Nothing has to be set up by hand and there is no secret to enter. `CLERK_KEY` is a publishable key and may be seen by everybody.

Whoever is in a room with friends at that moment is cut off. Take a quiet hour.

## Then look

`deploy` prints the address. With it:

```sh
A=https://…workers.dev
curl -s $A/ | cmp - live/page/index.html && echo "the page is the one in the repository"
curl -s $A/hall                                              # {"key":"pk_test_…"}
```

By hand, once, because no program can do it: open the address, "Sign in", and make a new account with a code by e-mail, then with Google, then with Discord. Then "Find a match" in two browsers, which should find each other.

With Playwright installed, `node tools/nettabs.mjs $A` has two real pages meet in a room there.

## If it goes wrong

- **Accounts make trouble, the game itself does not**: set `"CLERK_KEY": ""` in `wrangler.jsonc` and deploy. The game is there without "Sign in" and without the Hall; nothing is deleted.
- **What else you see**: the table in [ACCOUNTS.md](ACCOUNTS.md#if-something-is-wrong). The Worker's log is in the dashboard under Workers & Pages, `leyfall`, Logs, or `npx wrangler@4 tail leyfall`.
- Do not go back to a version from before the Hall with `wrangler rollback`: Cloudflare does not go back past a migration. Go forward with a corrected version.

## So that a push does it from now on

A push to `main` alone changes nothing yet: the Worker is not connected with this repository. To connect it, once, in the dashboard: Workers & Pages, `leyfall`, Settings, Builds, Connect, this repository, branch `main`, no build command, deploy command `npx wrangler deploy`. The next push to `main` then goes live by itself. ([Cloudflare: connect an existing Worker](https://developers.cloudflare.com/workers/ci-cd/builds/#connect-an-existing-worker))

A domain of its own, and accounts for more than a hundred people: [ACCOUNTS.md](ACCOUNTS.md#later-for-real-a-domain-of-your-own).
