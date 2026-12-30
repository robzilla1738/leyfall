#!/usr/bin/env bash
# Builds Slimefall into one file, dist/index.html. Usage: tools/build.sh [fast]
#   SLIME=path/to/slime   the Slime compiler, 0.0.9 or newer (default: slime on the PATH)
#   SHADE=path/to/slime   another compiler for the shaders (docs/CONTRACTS.md, "Which Slime")
#   fast                  only rebuild what changed since the last build
set -euo pipefail
cd "$(dirname "$0")/.."
SLIME="${SLIME:-slime}"; export SLIME
command -v "$SLIME" >/dev/null || { echo "Set SLIME to a Slime compiler, 0.0.9 or newer." >&2; exit 1; }
mkdir -p build dist
# Is $1 older than any source in the other arguments?
stale() { local out=$1; shift; [[ ! -e $out ]] || [[ -n $(find "$@" -newer "$out" -type f \( -name '*.slime' -o -name '*.toml' -o -name '*.json' \) -print -quit) ]]; }
wasm() { # name
  if [[ ${FAST:-} == 1 ]] && ! stale "build/$1.wasm" packages; then return; fi
  # An edit made while this builds must count as newer than what it makes.
  touch "build/$1.began"
  # A big array built as a value can make LLVM eat all memory; stop it long before that.
  ( ulimit -v "${BUILD_KB:-3500000}"; "$SLIME" build "packages/$1" --offline --lib --target web --release --opt "${OPT:-speed}" --host-allocator --out build >"build/$1.log" 2>&1 ) \
    || { echo "--- packages/$1"; grep -qE "clang wasm32 compilation failed" "build/$1.log" && echo "The C backend failed, maybe out of memory: is a big array built or returned as a value? See docs/CONTRACTS.md."; grep -A9 "^error" "build/$1.log" || tail -20 "build/$1.log"; return 1; }
  touch -r "build/$1.began" "build/$1.wasm"
}
[[ ${1:-} == fast ]] && FAST=1
pids=()
wasm play & pids+=($!)
wasm forge & pids+=($!)
wasm net & pids+=($!)
if [[ -d packages/speaker ]]; then wasm speaker & pids+=($!); fi
if [[ ${FAST:-} != 1 ]] || stale build/shade/figure/figure.manifest.json shaders; then SLIME="${SHADE:-$SLIME}" tools/shaders.sh & pids+=($!); fi
bad=0; for p in "${pids[@]}"; do wait "$p" || bad=1; done
[[ $bad == 0 ]] || exit 1
"$SLIME" inspect layout packages/play --type Game --target web --json >build/game.json
node tools/bundle.mjs
