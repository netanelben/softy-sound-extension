#!/usr/bin/env bash
# Assembles the landing page into _site/ (what GitHub Pages serves).
# The demo uses the extension's real filter code, so presets.js and the icons
# are copied in from extension/ rather than duplicated.
#
#   tools/build-site.sh            # build
#   tools/build-site.sh --serve    # build, then serve at http://localhost:8000
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$ROOT/_site"

rm -rf "$OUT"
cp -R "$ROOT/site" "$OUT"
cp "$ROOT/extension/src/presets.js" "$OUT/presets.js"
cp -R "$ROOT/extension/icons" "$OUT/icons"
echo "Built $OUT"

if [[ "${1:-}" == "--serve" ]]; then
  echo "Serving at http://localhost:8000 (Ctrl+C to stop)"
  cd "$OUT" && python3 -m http.server 8000 --bind 127.0.0.1
fi
