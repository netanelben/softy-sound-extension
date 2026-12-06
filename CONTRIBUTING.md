# Contributing to Softy Sound

Thanks for helping make the web easier on the ears! This guide gets you from zero to a merged pull request. If anything here is unclear, that's a bug too — open an issue.

## Ways to help

- **Report what you hear.** Found a site where a mode sounds wrong, or where Softy Sound doesn't work at all? [Open a bug report](https://github.com/netanelben/softy-sound-extension/issues/new/choose) with the site and what you expected.
- **Tune a mode.** If you have an ear for audio, small changes to the presets can make a big difference. See [Tuning a mode](#tuning-a-mode).
- **Improve the popup or website**: design, accessibility, wording, translations.
- **Pick up an issue** labelled `good first issue` or `help wanted`.

For anything bigger than a small fix, please open an issue first so we can agree on the approach before you spend time on it.

## Setup (about 2 minutes)

You need **Chrome** (or another Chromium browser). For running the tests you also need **Node 22+** and **Python 3**. There is no build step and nothing to install.

```bash
git clone https://github.com/netanelben/softy-sound-extension.git
cd softy-sound-extension
tools/test.sh
```

Load the extension:

1. Open `chrome://extensions` and switch on **Developer mode**.
2. Click **Load unpacked** and pick the **`extension/`** folder (not the repo root).
3. Open a YouTube video, click the Softy Sound icon, turn it on.

### The edit → reload loop

| You changed | Do this |
|---|---|
| `popup/*` | Close and reopen the popup |
| `src/content.js` or `src/presets.js` | Click ↻ on the extension card in `chrome://extensions`, then **reload the tab** |
| `manifest.json` | Click ↻ on the extension card, then reload tabs |

Debugging: right-click the popup → **Inspect** for popup logs. Content script logs appear in the page's own DevTools console (choose the extension in the context dropdown).

## How the code fits together

```
extension/
  manifest.json      Permissions: only "storage", plus a content script on all sites
  src/presets.js     SOFTY.MODES, createChain(), applySettings(), resolve()
  src/content.js     Per-page: finds playing <video>/<audio>, connects them, listens for setting changes
  popup/             UI. Writes settings to chrome.storage.local; never talks to the page's audio directly
site/                Landing page; demo.js plays a synthetic clip through the same presets.js
tests/filters.html   Offline audio tests for presets.js
tools/               test.sh, run-tests.mjs, build-site.sh, package.sh, screenshots.sh, make_icons.py
```

**Data flow.** The popup saves `{ enabled, mode, strength }` under the key `site:<hostname>` in `chrome.storage.local`. Every content script listens for storage changes for its site and updates its filters live. There is no background service worker.

**Audio chain** (built by `SOFTY.createChain`):

```
source ─┬─ dry ─────────────────────────────────────────────────────────────┬─▶ out
        └─ pad ▶ highpass ▶ lowShelf ▶ mud ▶ presence ▶ harsh ▶ sibilance
                 ▶ highShelf ▶ lowpass ▶ compressor ▶ makeup ▶ limiter ▶ wet ┘
```

**Rules that keep it safe** (please don't break these):

1. **Do nothing until the user turns it on** for a site. `attach()` bails out when disabled.
2. **Never mute a page.** Web Audio outputs silence for cross-origin media without CORS and for DRM-protected media; `canProcess()` skips those. If you change how media is detected, keep that check.
3. **`createMediaElementSource` can only be called once per element**, forever. That's why "off" is a dry/wet crossfade instead of disconnecting.
4. **Change parameters smoothly** (`setTargetAtTime`) so switching modes never clicks.
5. **Keep the limiter last** in the wet path.

## Tuning a mode

All the sound lives in `SOFTY.MODES` in `extension/src/presets.js`. Each mode lists target values at 100% strength:

| Parameter | Where | Effect |
|---|---|---|
| `highpassHz` | cutoff | Removes rumble below this frequency |
| `lowShelfDb` | ~200 Hz | Warmth (+) or thinness (−) |
| `mudDb` | ~350 Hz | Boxy / muddy sound |
| `presenceDb` | ~2.5 kHz | Voice clarity |
| `harshDb` | ~5.5 kHz | Harsh, tinny edge |
| `sibilanceDb` | ~8 kHz | Piercing "s" and "t" sounds |
| `highShelfDb` | 10 kHz+ | Air / hiss |
| `lowpassHz` | cutoff | Removes everything above this frequency |
| `compThresholdDb`, `compRatio` | dynamics | How much loud parts are pulled down |
| `makeupDb` | gain | Volume lift after compression |

Tips:

- Use the **landing page demo** (`tools/build-site.sh --serve`) — it draws the tone curve of the current mode and plays a harsh test clip through your changes.
- Then listen on **real content**: a talk, music, and a video with volume jumps.
- **Avoid making a mode much louder than "off".** A sudden volume jump when switching modes is exactly what users are trying to escape. `tests/filters.html` guards this.
- Run `tools/test.sh` after every change. If you intentionally change behavior, update the matching check in `tests/filters.html` and explain why in your PR.

## Testing

```bash
tools/test.sh
```

This checks the syntax of every script, then renders noise through each mode in headless Chrome and verifies, among other things, that:

- "off" is fully transparent, and strength 0 is close to neutral,
- Soft lowers the highs, Clear favors the voice range over harshness,
- Calm narrows the gap between quiet and loud parts by at least 8 dB,
- no mode clips, even at 100%.

To watch the tests in a browser, open `tests/filters.html` directly in Chrome. Chrome needs file access for this: run it with `--allow-file-access-from-files`, or serve the repo with `python3 -m http.server` and open `http://localhost:8000/tests/filters.html`.

**Manual checklist before a PR that touches audio or the content script:**

- [ ] YouTube: each mode sounds as described; switching modes and on/off doesn't click
- [ ] YouTube: navigating to another video keeps working (YouTube doesn't reload the page)
- [ ] A YouTube embed on another site follows *that site's* setting
- [ ] A DRM site (e.g. Netflix or Spotify Web) still plays normally with Softy Sound on
- [ ] Popup works in light and dark theme

## Website and screenshots

```bash
tools/build-site.sh --serve   # http://localhost:8000
tools/screenshots.sh          # re-renders site/images/*.png from the real popup (needs Chrome)
python3 tools/make_icons.py   # re-draws extension/icons/*.png
```

If you change the popup's look, run `tools/screenshots.sh` and commit the new images so the README and website stay accurate. Pushing to `main` deploys the website automatically.

## Code style

- Plain JavaScript, HTML and CSS. No frameworks, no bundler, no npm dependencies in the extension.
- 2-space indentation, double quotes, semicolons (see `.editorconfig`).
- Keep the permission list minimal. Adding a permission needs a clear reason in the PR.
- Comments explain *why*, not what.

## Pull requests

1. Fork and create a branch: `git checkout -b fix/clear-too-bright`.
2. Make your change, run `tools/test.sh`, and go through the manual checklist if relevant.
3. Write a clear commit message in the imperative: "Lower Clear's sibilance cut at low strength".
4. Open a PR and fill in the template. Screenshots or a short description of how it sounds before/after help a lot.

CI runs the same `tools/test.sh` on every PR.

## Releasing (maintainers)

1. Bump `version` in `extension/manifest.json` (semver).
2. Commit, then tag and push: `git tag v1.1.0 && git push origin main v1.1.0`.
3. The **Release** workflow checks the tag matches the manifest, builds `softy-sound.zip` and publishes a GitHub release. The website's download button always points to the latest release.

## Code of conduct

Be kind and assume good intent. See [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).
