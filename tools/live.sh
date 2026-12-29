#!/usr/bin/env bash
# Puts the built game into live/, which is what Cloudflare serves (wrangler.jsonc). It is kept in the repository, because Cloudflare builds
# from there and has no Slime compiler.      tools/build.sh && tools/live.sh, then commit and push
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p live/page
cp dist/index.html live/page/index.html
cp build/net.wasm live/net.wasm
ls -la live/page/index.html live/net.wasm
