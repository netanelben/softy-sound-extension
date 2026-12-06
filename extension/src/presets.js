// Shared between the content script and the popup.
// Each mode describes the filter chain at full strength (strength = 1).
// At lower strength every value slides toward NEUTRAL, so 0 means "no change".

var SOFTY = (function () {
  const NEUTRAL = {
    highpassHz: 20,       // removes rumble below this
    lowShelfDb: 0,        // +warmth around 200 Hz
    mudDb: 0,             // peak around 350 Hz
    presenceDb: 0,        // peak around 2.5 kHz (voice clarity)
    harshDb: 0,           // peak around 5.5 kHz (harshness / "tinny")
    sibilanceDb: 0,       // peak around 8 kHz ("s" sounds)
    highShelfDb: 0,       // overall brightness above 10 kHz
    lowpassHz: 20000,     // cuts everything above this
    compThresholdDb: 0,   // leveler threshold
    compRatio: 1,         // leveler ratio
    makeupDb: 0           // volume lift after leveling
  };

  const MODES = {
    soft: {
      label: "Soft",
      blurb: "Warm and gentle. Tames sharp, tinny highs.",
      params: {
        highpassHz: 30,
        lowShelfDb: 2.5,
        mudDb: 0,
        presenceDb: -1.5,
        harshDb: -7,
        sibilanceDb: -9,
        highShelfDb: -8,
        lowpassHz: 9000,
        compThresholdDb: -24,
        compRatio: 2,
        makeupDb: 1.5
      }
    },
    clear: {
      label: "Clear",
      blurb: "Voices up front, without the sting.",
      params: {
        highpassHz: 110,
        lowShelfDb: -1,
        mudDb: -4,
        presenceDb: 3,
        harshDb: -5,
        sibilanceDb: -6,
        highShelfDb: -3,
        lowpassHz: 13000,
        compThresholdDb: -28,
        compRatio: 3,
        makeupDb: 3
      }
    },
    calm: {
      label: "Calm",
      blurb: "Evens out loud jumps and stops crackling peaks.",
      params: {
        highpassHz: 40,
        lowShelfDb: 1,
        mudDb: 0,
        presenceDb: 0,
        harshDb: -3,
        sibilanceDb: -4,
        highShelfDb: -4,
        lowpassHz: 14000,
        compThresholdDb: -36,
        compRatio: 6,
        makeupDb: 4
      }
    }
  };

  const DEFAULT_SETTINGS = { enabled: false, mode: "soft", strength: 60 };

  // Frequencies interpolate on a log scale so the slider feels even.
  const LOG_KEYS = new Set(["highpassHz", "lowpassHz"]);

  function resolve(mode, strength) {
    const target = (MODES[mode] || MODES.soft).params;
    const s = Math.max(0, Math.min(100, strength)) / 100;
    const out = {};
    for (const key of Object.keys(NEUTRAL)) {
      const a = NEUTRAL[key];
      const b = target[key];
      out[key] = LOG_KEYS.has(key)
        ? Math.exp(Math.log(a) + (Math.log(b) - Math.log(a)) * s)
        : a + (b - a) * s;
    }
    return out;
  }

  function siteKey(host) {
    return "site:" + host;
  }

  // Builds the filter graph: input -> (dry | filters -> wet) -> output.
  // Works with a live AudioContext or an OfflineAudioContext (used for testing).
  function createChain(ac, input, output) {
    const dry = ac.createGain();
    const wet = ac.createGain();
    const out = ac.createGain();

    const pad = ac.createGain(); // headroom so EQ boosts never clip
    pad.gain.value = 0.85;

    const mk = (type, freq, q) => {
      const f = ac.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      if (q) f.Q.value = q;
      return f;
    };
    const highpass = mk("highpass", 20, 0.707);
    const lowShelf = mk("lowshelf", 200);
    const mud = mk("peaking", 350, 1.0);
    const presence = mk("peaking", 2500, 0.9);
    const harsh = mk("peaking", 5500, 1.2);
    const sibilance = mk("peaking", 8000, 1.5);
    const highShelf = mk("highshelf", 10000);
    const lowpass = mk("lowpass", 20000, 0.5);

    const comp = ac.createDynamicsCompressor();
    comp.knee.value = 18;
    comp.attack.value = 0.008;
    comp.release.value = 0.25;

    const makeup = ac.createGain();

    // Brick-wall-ish limiter: catches peaks so loud spikes don't crackle.
    const limiter = ac.createDynamicsCompressor();
    limiter.threshold.value = -3;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.001;
    limiter.release.value = 0.1;

    input.connect(dry).connect(out);
    input
      .connect(pad)
      .connect(highpass)
      .connect(lowShelf)
      .connect(mud)
      .connect(presence)
      .connect(harsh)
      .connect(sibilance)
      .connect(highShelf)
      .connect(lowpass)
      .connect(comp)
      .connect(makeup)
      .connect(limiter)
      .connect(wet)
      .connect(out);
    out.connect(output);

    return { dry, wet, highpass, lowShelf, mud, presence, harsh, sibilance, highShelf, lowpass, comp, makeup };
  }

  function applySettings(chain, settings, now, instant) {
    const tc = instant ? 0.001 : 0.08; // smooth changes, no clicks
    const set = (param, v) => param.setTargetAtTime(v, now, tc);
    const p = resolve(settings.mode, settings.strength);

    set(chain.highpass.frequency, p.highpassHz);
    set(chain.lowShelf.gain, p.lowShelfDb);
    set(chain.mud.gain, p.mudDb);
    set(chain.presence.gain, p.presenceDb);
    set(chain.harsh.gain, p.harshDb);
    set(chain.sibilance.gain, p.sibilanceDb);
    set(chain.highShelf.gain, p.highShelfDb);
    set(chain.lowpass.frequency, p.lowpassHz);
    set(chain.comp.threshold, p.compThresholdDb);
    set(chain.comp.ratio, p.compRatio);
    set(chain.makeup.gain, Math.pow(10, p.makeupDb / 20));

    set(chain.wet.gain, settings.enabled ? 1 : 0);
    set(chain.dry.gain, settings.enabled ? 0 : 1);
  }

  return { NEUTRAL, MODES, DEFAULT_SETTINGS, resolve, siteKey, createChain, applySettings };
})();
