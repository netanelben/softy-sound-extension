<div align="center">

<img src="extension/icons/icon128.png" width="96" height="96" alt="Softy Sound icon">

# Softy Sound

**Harsh audio, made easy on the ears.**

A free, open-source Chrome extension that makes tinny, piercing or uneven audio on YouTube and other sites softer and comfortable to hear.

**[Add to Chrome](https://chromewebstore.google.com/detail/softy-sound/fpikeddbbfkmappeaolfdioinnhfdmkn)** ·
[Website & live demo](https://netanelben.github.io/softy-sound-extension/) ·
[Report a bug](https://github.com/netanelben/softy-sound-extension/issues/new/choose) ·
[Contribute](CONTRIBUTING.md)

[![Chrome Web Store](https://img.shields.io/chrome-web-store/v/fpikeddbbfkmappeaolfdioinnhfdmkn?label=Chrome%20Web%20Store&color=e07a87)](https://chromewebstore.google.com/detail/softy-sound/fpikeddbbfkmappeaolfdioinnhfdmkn)
[![Users](https://img.shields.io/chrome-web-store/users/fpikeddbbfkmappeaolfdioinnhfdmkn?color=e07a87)](https://chromewebstore.google.com/detail/softy-sound/fpikeddbbfkmappeaolfdioinnhfdmkn)
[![CI](https://github.com/netanelben/softy-sound-extension/actions/workflows/ci.yml/badge.svg)](https://github.com/netanelben/softy-sound-extension/actions/workflows/ci.yml)
[![Latest release](https://img.shields.io/github/v/release/netanelben/softy-sound-extension?color=e07a87)](https://github.com/netanelben/softy-sound-extension/releases/latest)
[![License: MIT](https://img.shields.io/badge/license-MIT-7266c9)](LICENSE)

<img src="site/images/social.png" width="720" alt="Softy Sound: the popup with three modes, Soft, Clear and Calm, and a strength slider.">

</div>

## Why

A lot of online audio is hard to listen to: shrill voices, hissy highs, over-compressed music, or videos where one part is whisper-quiet and the next is suddenly loud and crackling. Turning the volume down doesn't help — the harsh parts are still harsh. Softy Sound reshapes the sound itself, live, as it plays.

## Features

| | Mode | What it does | Good for |
|---|---|---|---|
| ☁️ | **Soft** | Turns down sharp, tinny highs and piercing "s" sounds, adds a little warmth | Shrill voices, harsh music |
| 💬 | **Clear** | Cuts rumble and mud, lifts the voice range, softens harshness | Talks, tutorials, podcasts |
| 🌙 | **Calm** | Brings quiet parts up and loud parts down | Videos with sudden volume jumps |

- **Strength slider** from gentle to strong.
- **On/off switch** to compare with the original instantly.
- **Remembers your choice per site** — "Use for new sites" sets a default for everywhere else.
- **Crackle guard**: every mode includes a limiter that catches sudden peaks before they distort.
- **Private**: no data collection, no network requests, no account. ([Privacy policy](https://netanelben.github.io/softy-sound-extension/privacy.html))
- Light and dark theme.

<p align="center">
  <img src="site/images/popup-clear-light.png" width="260" alt="Clear mode at 70%">
  <img src="site/images/popup-calm-dark.png" width="260" alt="Calm mode in dark theme">
  <img src="site/images/popup-off-light.png" width="260" alt="Switched off">
</p>

## Install

**[Get Softy Sound from the Chrome Web Store](https://chromewebstore.google.com/detail/softy-sound/fpikeddbbfkmappeaolfdioinnhfdmkn)** and click **Add to Chrome**. Then pin it from the puzzle-piece menu, open a video, and pick a mode.

Tabs that were already open need a reload. Works in Chrome and other Chromium browsers (Edge, Brave, Opera).

<details>
<summary>Install by hand instead (developer mode)</summary>

1. Download **[softy-sound.zip](https://github.com/netanelben/softy-sound-extension/releases/latest/download/softy-sound.zip)** and unzip it.
2. Open `chrome://extensions` and switch on **Developer mode** (top right).
3. Click **Load unpacked** and choose the unzipped `softy-sound` folder.

</details>

## Where it works

Any site that plays sound through a standard `<video>` or `<audio>` element: YouTube, Vimeo, Twitch clips, news sites, most podcast players.

**Known limits**

- **Copy-protected services** (Netflix, Spotify Web, Disney+ …) don't allow extensions to process their audio. Softy Sound detects them and leaves them untouched rather than muting them.
- **Media served from another domain without CORS** is skipped for the same reason.
- It can soften damage that's already baked into a recording, but it can't fully repair it.

## How it works

The content script routes each playing media element through a [Web Audio](https://developer.mozilla.org/docs/Web/API/Web_Audio_API) graph:

```
<video>/<audio> ─┬─ dry ───────────────────────────────────────────────────────────┬─▶ speakers
                 └─ headroom ▶ high-pass ▶ 5-band EQ ▶ low-pass ▶ compressor ▶ makeup ▶ limiter ─ wet ─┘
```

Each mode is a set of target values for that chain (`extension/src/presets.js`). The strength slider slides every value between "neutral" (0%) and the mode's target (100%). On/off crossfades between the dry and wet paths, so switching never clicks. Nothing runs on a site until you turn it on there.

## Project layout

```
extension/          The extension itself (this is what gets zipped and loaded)
  manifest.json
  src/presets.js    Modes, filter chain, settings → audio parameters
  src/content.js    Finds media on the page and connects it to the chain
  popup/            The toolbar popup (HTML/CSS/JS, inline SVG illustrations)
  icons/
site/               Landing page (GitHub Pages) with the live demo
tests/filters.html  Audio tests: renders noise through every mode and checks the result
tools/              Test, build, packaging and screenshot scripts
```

## Development

No build step and no dependencies. Load the `extension/` folder as an unpacked extension and you're running.

```bash
tools/test.sh                  # syntax checks + audio filter tests (headless Chrome)
tools/build-site.sh --serve    # landing page at http://localhost:8000
tools/package.sh               # dist/softy-sound.zip
```

See **[CONTRIBUTING.md](CONTRIBUTING.md)** for the full guide: setup, how to tune a mode, testing and releasing.

## Contributing

Bug reports, ideas and pull requests are welcome. Good first contributions:
fine-tuning a mode, testing on sites you use and reporting what you hear, translations, and accessibility improvements.
Please read the [contributing guide](CONTRIBUTING.md) and the [code of conduct](CODE_OF_CONDUCT.md).

## License

[MIT](LICENSE)
