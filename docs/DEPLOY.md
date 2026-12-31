# Deploy Slimefall

[Play the live game](https://slimefall.slimelang.org/) · [Source on GitHub](https://github.com/robzilla1738/slimefall)

Keep the Worker named `leyfall` to preserve the existing Durable Objects and the original `leyfall.terminalmail.workers.dev` address. The custom domain in `wrangler.jsonc` serves the same game. Use `slimefall.slimelang.org` for production sign-in. Browser saves are local to each address.

## Automatic deployments

Every push to `main` triggers Cloudflare Workers Builds, including documentation changes. Deployments can interrupt active rooms. Choose a quiet time to push.

Under **Workers & Pages → leyfall → Settings → Builds**, the saved configuration is

| Setting | Value |
| --- | --- |
| GitHub repository | `robzilla1738/slimefall` |
| Production branch | `main` |
| Root directory | `/` |
| Build command | Empty |
| Deploy command | `npx wrangler deploy` |
| Preview builds | Off |

Cloudflare serves the committed `live/page/index.html` and runs `cloud/worker.mjs` with `live/net.wasm`. **Deploy the checked-in files without rebuilding.** Only when changing the client or compiled room logic, follow [Build and change](../README.md#build-and-change), run `tools/live.sh` and commit the matching artifacts together.

Check the commit and status under **leyfall → Deployments**. If the Git connection is lost, [reconnect the existing Worker](https://developers.cloudflare.com/workers/ci-cd/builds/#connect-an-existing-worker) using the settings above.

## Verify a release

From the checkout of the deployed commit, run these commands in fish. The browser test requires Node, Playwright and Chromium.

```fish
set game https://slimefall.slimelang.org
curl -fsS "$game/" | cmp - live/page/index.html && echo "Live page matches"
curl -fsS "$game/hall"
node tools/nettabs.mjs $game
```

- The page should match byte for byte once the deployment propagates. The Hall should return JSON with the public `key` from `wrangler.jsonc`.
- The room test checks joining, synchronized play, reconnecting to the same seat and leaving.
- Open two separate browser profiles and choose **Find a match** in each. With two players queued for the same land, both should reach champion selection in the same room after about 20 seconds.
- Check **Sign in** with an email code and test each enabled social provider in a separate session. Confirm the game shows a player profile and remembers it after reload. See [production configuration](ACCOUNTS.md#live-configuration).

## Manual deployment

Use this only if automatic deployment is unavailable. Start with a clean checkout of `main`.

```fish
git clone https://github.com/robzilla1738/slimefall.git
cd slimefall
npx wrangler@4 whoami
```

For an existing checkout, use `git switch main` and `git pull --ff-only`. If signed out, run `npx wrangler@4 login`. When several accounts are listed, use `set -gx CLOUDFLARE_ACCOUNT_ID ACCOUNT_ID` with the ID of the account that already owns `leyfall`. The wrong account creates a separate game.

```fish
npx wrangler@4 deploy --dry-run
```

Confirm the output lists `ROOMS`, `HALL`, `KNOCKS`, `DOORS` and `CLERK_KEY`. Then run `npx wrangler@4 deploy` and repeat the release checks.

## Recovery

- Inspect the build log for the failed commit. For runtime problems, run `npx wrangler@4 tail leyfall` in the selected account and check [account troubleshooting](ACCOUNTS.md#if-something-is-wrong).
- Keep the `rooms` and `hall` migrations. Fix forward if a deployment introduced a migration. A rollback cannot cross it.
- If sign-in is disrupting play, setting `CLERK_KEY` to an empty string and deploying temporarily disables sign-in and the Hall, including matchmaking. Solo play and private rooms remain available. Restore the publishable key after fixing the issue. No account data is deleted.
