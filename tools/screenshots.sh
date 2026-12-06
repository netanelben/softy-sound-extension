#!/usr/bin/env bash
# Renders the real popup with a fake `chrome` API and saves PNG screenshots
# to site/images/. Requires Google Chrome (or set CHROME=/path/to/chrome).
#
#   tools/screenshots.sh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$ROOT/site/images"
CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
mkdir -p "$OUT"

# Fake chrome.* API. State comes from the URL: popup.html?mode=calm&on=1&strength=70
cat > "$TMP/stub.js" <<'EOF'
const q = new URLSearchParams(location.search);
const state = { enabled: q.get("on") === "1", mode: q.get("mode") || "soft", strength: Number(q.get("strength") || 60) };
window.chrome = {
  runtime: { lastError: null },
  tabs: {
    query: (_q, cb) => cb([{ id: 1 }]),
    sendMessage: (_id, _m, _o, cb) => cb(q.get("na") ? undefined : { host: q.get("host") || "www.youtube.com" })
  },
  storage: { local: { get: (_k, cb) => cb({ "site:www.youtube.com": state }), set: () => {} } }
};
EOF

EXT="file://$ROOT/extension"
sed -e "s#\.\./icons/#$EXT/icons/#g" \
    -e "s#href=\"popup.css\"#href=\"$EXT/popup/popup.css\"#" \
    -e "s#src=\"\.\./src/presets.js\"#src=\"$EXT/src/presets.js\"#" \
    -e "s#src=\"popup.js\"#src=\"$EXT/popup/popup.js\"#" \
    -e "s#<script src=\"$EXT/src/presets.js\">#<script src=\"stub.js\"></script>&#" \
    "$ROOT/extension/popup/popup.html" > "$TMP/popup.html"

shot() { # name query scheme height
  local scheme_flag=()
  [[ "$3" == dark ]] && scheme_flag=(--blink-settings=preferredColorScheme=0)
  [[ "$3" == light ]] && scheme_flag=(--blink-settings=preferredColorScheme=1)
  "$CHROME" --headless=new --disable-gpu --hide-scrollbars --allow-file-access-from-files \
    --force-device-scale-factor=2 --window-size=360,"$4" "${scheme_flag[@]}" \
    --virtual-time-budget=1500 --screenshot="$OUT/$1.png" "file://$TMP/popup.html?$2" 2>/dev/null
  echo "saved site/images/$1.png"
}

shot popup-soft-light  "on=1&mode=soft&strength=60"  light 352
shot popup-clear-light "on=1&mode=clear&strength=70" light 352
shot popup-calm-light  "on=1&mode=calm&strength=80"  light 352
shot popup-calm-dark   "on=1&mode=calm&strength=80"  dark  352
shot popup-soft-dark   "on=1&mode=soft&strength=60"  dark  352
shot popup-off-light   "on=0&mode=soft&strength=60"  light 352

# Social preview card (GitHub / link previews), 1280x640
"$CHROME" --headless=new --disable-gpu --hide-scrollbars --allow-file-access-from-files \
  --force-device-scale-factor=1 --window-size=1280,640 --virtual-time-budget=1500 \
  --screenshot="$OUT/social.png" "file://$ROOT/tools/social-card.html" 2>/dev/null
echo "saved site/images/social.png"
