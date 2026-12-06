const $ = (id) => document.getElementById(id);
const els = {
  host: $("host"),
  enabled: $("enabled"),
  strength: $("strength"),
  strengthOut: $("strengthOut"),
  desc: $("desc"),
  main: $("main"),
  unavailable: $("unavailable"),
  makeDefault: $("makeDefault"),
  modes: [...document.querySelectorAll(".mode")]
};

let host = null;
let settings = { ...SOFTY.DEFAULT_SETTINGS };

function render() {
  document.body.classList.toggle("off", !settings.enabled);
  els.enabled.checked = settings.enabled;
  els.strength.value = settings.strength;
  els.strengthOut.textContent = settings.strength + "%";
  for (const btn of els.modes) {
    btn.setAttribute("aria-checked", String(btn.dataset.mode === settings.mode));
  }
  els.desc.textContent = settings.enabled
    ? SOFTY.MODES[settings.mode].blurb
    : "Turn on to soften the sound on this site.";
}

function save() {
  chrome.storage.local.set({ [SOFTY.siteKey(host)]: settings });
}

function update(patch) {
  settings = { ...settings, ...patch };
  render();
  save();
}

els.enabled.addEventListener("change", () => update({ enabled: els.enabled.checked }));

for (const btn of els.modes) {
  // Picking a mode also turns the filter on — that's almost always what you want.
  btn.addEventListener("click", () => update({ mode: btn.dataset.mode, enabled: true }));
}

els.strength.addEventListener("input", () => update({ strength: Number(els.strength.value) }));

els.makeDefault.addEventListener("click", () => {
  chrome.storage.local.set({ default: settings });
  els.makeDefault.textContent = "Set ✓";
  setTimeout(() => (els.makeDefault.textContent = "Use for new sites"), 1400);
});

function showUnavailable() {
  els.main.hidden = true;
  els.unavailable.hidden = false;
  els.enabled.disabled = true;
  els.host.textContent = "";
}

chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
  if (!tab || tab.id == null) return showUnavailable();
  chrome.tabs.sendMessage(tab.id, { type: "softy:hello" }, { frameId: 0 }, (res) => {
    if (chrome.runtime.lastError || !res || !res.host) return showUnavailable();
    host = res.host;
    els.host.textContent = host;
    const key = SOFTY.siteKey(host);
    chrome.storage.local.get([key, "default"], (stored) => {
      settings = { ...SOFTY.DEFAULT_SETTINGS, ...(stored.default || {}), ...(stored[key] || {}) };
      render();
    });
  });
});

render();
