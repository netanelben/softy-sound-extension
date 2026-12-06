#!/usr/bin/env bash
# Checks syntax of every script and runs the audio filter tests in headless Chrome.
#   tools/test.sh
# Needs Node 22+ and Chrome/Chromium (set CHROME=/path/to/chrome if not found).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

echo "== Syntax"
python3 -c 'import json; json.load(open("extension/manifest.json"))' && echo "manifest.json ok"
for f in extension/src/*.js extension/popup/*.js site/*.js; do
  node --check "$f" && echo "$f ok"
done

echo "== Audio filter tests"
node tools/run-tests.mjs
