#!/usr/bin/env bash
# Compiles every shader package to GLSL ES. Each package is built on its own, because Slime 0.0.9
# does not find shader entry points that sit in submodules.
set -euo pipefail
cd "$(dirname "$0")/.."
SLIME="${SLIME:-slime}"
OUT="${1:-build/shade}"
mkdir -p "$OUT"
fail=0
pids=()
for dir in shaders/*/; do
  n=$(basename "$dir")
  [[ $n == common ]] && continue
  ( rm -rf "$OUT/$n"; "$SLIME" build "$dir" --offline --lib --target web --release --emit-shaders --emit-glsl-es --out "$OUT/$n" >"$OUT/$n.log" 2>&1 || { echo "--- shaders/$n"; grep -A8 "^error" "$OUT/$n.log" || tail -20 "$OUT/$n.log"; exit 1; } ) &
  pids+=($!)
done
for p in "${pids[@]}"; do wait "$p" || fail=1; done
exit $fail
