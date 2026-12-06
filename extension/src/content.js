// Routes every <video>/<audio> on the page through a Web Audio filter chain.
(function () {
  if (window.__softySoundLoaded) return;
  window.__softySoundLoaded = true;

  // Settings are per top-level site, so a YouTube embed on a blog follows the blog's setting.
  const topHost = (() => {
    try {
      const anc = location.ancestorOrigins;
      if (anc && anc.length) return new URL(anc[anc.length - 1]).hostname;
    } catch (e) {}
    return location.hostname;
  })();

  const isTopFrame = window === window.top;
  let settings = { ...SOFTY.DEFAULT_SETTINGS };
  let ctx = null;
  const chains = new Map(); // HTMLMediaElement -> chain
  const skipped = new WeakSet();

  function getCtx() {
    if (!ctx) ctx = new AudioContext({ latencyHint: "playback" });
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    return ctx;
  }

  // Web Audio silences cross-origin media that wasn't loaded with CORS.
  // Leave those elements untouched rather than muting them.
  // DRM-protected media (Netflix, Spotify Web, …) is silenced the same way.
  const protectedMedia = new WeakSet();
  function canProcess(el) {
    if (el.mediaKeys || protectedMedia.has(el)) return false;
    const src = el.currentSrc || el.src;
    if (!src) return false;
    if (src.startsWith("blob:") || src.startsWith("data:")) return true;
    try {
      if (new URL(src, location.href).origin === location.origin) return true;
    } catch (e) {
      return false;
    }
    return el.crossOrigin === "anonymous" || el.crossOrigin === "use-credentials";
  }

  function buildChain(el) {
    const ac = getCtx();
    const source = ac.createMediaElementSource(el);
    const chain = SOFTY.createChain(ac, source, ac.destination);
    SOFTY.applySettings(chain, settings, ac.currentTime, true);
    return chain;
  }

  function applyTo(chain, instant) {
    SOFTY.applySettings(chain, settings, getCtx().currentTime, instant);
  }

  function attach(el) {
    if (chains.has(el) || skipped.has(el)) return;
    if (!settings.enabled) return; // don't touch pages until the user turns it on
    if (!canProcess(el)) {
      skipped.add(el);
      return;
    }
    try {
      chains.set(el, buildChain(el));
    } catch (e) {
      // Another script may already own this element's audio.
      skipped.add(el);
    }
  }

  function attachAll() {
    document.querySelectorAll("video, audio").forEach((el) => {
      if (!el.paused) attach(el);
    });
  }

  function applyAll() {
    for (const chain of chains.values()) applyTo(chain, false);
    if (settings.enabled) attachAll();
  }

  // Media events don't bubble, but they are visible in the capture phase.
  document.addEventListener(
    "encrypted",
    (e) => {
      if (e.target instanceof HTMLMediaElement) protectedMedia.add(e.target);
    },
    true
  );

  // "playing" (not "play"): by then DRM players have set up their keys,
  // so canProcess() can recognize and skip them.
  document.addEventListener(
    "playing",
    (e) => {
      const el = e.target;
      if (el instanceof HTMLMediaElement) {
        attach(el);
        if (ctx && ctx.state === "suspended") ctx.resume().catch(() => {});
      }
    },
    true
  );

  const key = SOFTY.siteKey(topHost);

  chrome.storage.local.get([key, "default"], (res) => {
    settings = { ...SOFTY.DEFAULT_SETTINGS, ...(res.default || {}), ...(res[key] || {}) };
    applyAll();
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    if (changes[key]) {
      settings = { ...SOFTY.DEFAULT_SETTINGS, ...changes[key].newValue };
      applyAll();
    } else if (changes.default) {
      chrome.storage.local.get(key, (res) => {
        if (res[key]) return; // site has its own settings
        settings = { ...SOFTY.DEFAULT_SETTINGS, ...changes.default.newValue };
        applyAll();
      });
    }
  });

  if (isTopFrame) {
    chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
      if (msg && msg.type === "softy:hello") {
        reply({ host: topHost });
      }
    });
  }
})();
