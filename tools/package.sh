#!/usr/bin/env bash
# Zips the extension for release / Chrome Web Store upload.
# Output: dist/softy-sound.zip (unzips to a softy-sound/ folder)
#         dist/softy-sound-<version>.zip (same content, versioned name)
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
VERSION="$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["version"])' "$ROOT/extension/manifest.json")"
DIST="$ROOT/dist"
STAGE="$(mktemp -d)"
trap 'rm -rf "$STAGE"' EXIT

rm -rf "$DIST" && mkdir -p "$DIST"
cp -R "$ROOT/extension" "$STAGE/softy-sound"
find "$STAGE" -name ".DS_Store" -delete
(cd "$STAGE" && zip -qr "$DIST/softy-sound.zip" softy-sound)
cp "$DIST/softy-sound.zip" "$DIST/softy-sound-$VERSION.zip"
echo "Packaged v$VERSION -> dist/softy-sound.zip"
