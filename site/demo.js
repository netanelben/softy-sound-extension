// Live demo: synthesizes a deliberately harsh clip and plays it through the
// extension's real filter chain (presets.js, copied from extension/src at build time).
(function () {
  const playBtn = document.getElementById("play");
  const segBtns = [...document.querySelectorAll(".seg button")];
  const strengthEl = document.getElementById("strength");
  const strengthOut = document.getElementById("strengthOut");
  const canvas = document.getElementById("viz");
  const meterEl = document.getElementById("meter");
  const note = document.getElementById("demoNote");
  const g = canvas.getContext("2d");

  const state = { mode: "off", strength: 60 };
  let ac = null, chain = null, analyser = null, clip = null, source = null, playing = false, raf = 0;

  const settings = () => ({
    enabled: state.mode !== "off",
    mode: state.mode === "off" ? "soft" : state.mode,
    strength: state.strength
  });

  function ensureGraph() {
    if (ac) return;
    ac = new AudioContext();
    const input = ac.createGain();
    analyser = ac.createAnalyser();
    analyser.fftSize = 4096;
    analyser.smoothingTimeConstant = 0.8;
    analyser.connect(ac.destination);
    chain = SOFTY.createChain(ac, input, analyser);
    chain.input = input;
    SOFTY.applySettings(chain, settings(), ac.currentTime, true);
  }

  // ---- The harsh sample -------------------------------------------------
  async function makeClip() {
    const SR = 44100, LEN = 10;
    const oc = new OfflineAudioContext(1, SR * LEN, SR);

    const bus = oc.createGain();
    // Make it tinny: two sharp resonant boosts in the "ouch" range.
    const tin1 = oc.createBiquadFilter(); tin1.type = "peaking"; tin1.frequency.value = 3800; tin1.Q.value = 2; tin1.gain.value = 12;
    const tin2 = oc.createBiquadFilter(); tin2.type = "peaking"; tin2.frequency.value = 7500; tin2.Q.value = 2.5; tin2.gain.value = 10;
    const thin = oc.createBiquadFilter(); thin.type = "highpass"; thin.frequency.value = 180;
    // Loud section: volume jumps, then gets clipped into crackle.
    const level = oc.createGain();
    level.gain.setValueAtTime(0.25, 0);
    level.gain.setValueAtTime(1.6, 4);
    level.gain.setValueAtTime(0.25, 7);
    const clipper = oc.createWaveShaper();
    const curve = new Float32Array(1024);
    for (let i = 0; i < curve.length; i++) {
      const x = (i / (curve.length - 1)) * 2 - 1;
      curve[i] = Math.max(-0.55, Math.min(0.55, x * 1.2));
    }
    clipper.curve = curve;
    bus.connect(thin).connect(tin1).connect(tin2).connect(level).connect(clipper).connect(oc.destination);

    const beat = 0.25; // 8th notes at 120 bpm
    const melody = [76, 79, 81, 79, 76, 74, 72, 74, 76, 76, 79, 83, 81, 79, 76, 74];
    const bassline = [45, 45, 41, 41, 43, 43, 40, 40];
    const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

    const noiseBuf = oc.createBuffer(1, SR * 0.1, SR);
    const nd = noiseBuf.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;

    for (let step = 0, t = 0; t < LEN - 0.3; step++, t += beat) {
      // Lead: bright saw + square, fast attack.
      for (const type of ["sawtooth", "square"]) {
        const o = oc.createOscillator(); o.type = type;
        o.frequency.value = hz(melody[step % melody.length]);
        const e = oc.createGain();
        e.gain.setValueAtTime(0, t);
        e.gain.linearRampToValueAtTime(type === "square" ? 0.12 : 0.18, t + 0.005);
        e.gain.exponentialRampToValueAtTime(0.001, t + beat * 0.95);
        o.connect(e).connect(bus); o.start(t); o.stop(t + beat);
      }
      // Hissy hi-hat on every step.
      const n = oc.createBufferSource(); n.buffer = noiseBuf;
      const hp = oc.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 6500;
      const ne = oc.createGain();
      ne.gain.setValueAtTime(step % 2 ? 0.12 : 0.22, t);
      ne.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
      n.connect(hp).connect(ne).connect(bus); n.start(t);
      // Bass every two steps.
      if (step % 2 === 0) {
        const b = oc.createOscillator(); b.type = "triangle";
        b.frequency.value = hz(bassline[(step / 2) % bassline.length]);
        const be = oc.createGain();
        be.gain.setValueAtTime(0.35, t);
        be.gain.exponentialRampToValueAtTime(0.001, t + beat * 2);
        b.connect(be).connect(bus); b.start(t); b.stop(t + beat * 2);
      }
    }
    const buf = await oc.startRendering();
    // Normalize so the loudest moment sits just under full scale.
    const d = buf.getChannelData(0);
    let peak = 0;
    for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]));
    const k = 0.8 / (peak || 1);
    for (let i = 0; i < d.length; i++) d[i] *= k;
    return buf;
  }

  // ---- Playback ---------------------------------------------------------
  async function start() {
    ensureGraph();
    await ac.resume();
    if (!clip) {
      note.textContent = "Preparing the clip…";
      clip = await makeClip();
    }
    source = ac.createBufferSource();
    source.buffer = clip;
    source.loop = true;
    source.connect(chain.input);
    source.start();
    playing = true;
    playBtn.classList.add("on");
    playBtn.setAttribute("aria-label", "Stop demo");
    note.textContent = "The loud, crackly part starts after 4 seconds. Try Calm there.";
    loop();
  }

  function stop() {
    if (source) { source.stop(); source.disconnect(); source = null; }
    playing = false;
    playBtn.classList.remove("on");
    playBtn.setAttribute("aria-label", "Play demo");
    cancelAnimationFrame(raf);
    meterEl.style.width = "0";
    draw(false);
  }

  playBtn.addEventListener("click", () => (playing ? stop() : start()));

  function apply() {
    segBtns.forEach((b) => b.setAttribute("aria-checked", String(b.dataset.mode === state.mode)));
    strengthOut.textContent = state.strength + "%";
    ensureGraph();
    SOFTY.applySettings(chain, settings(), ac.currentTime, false);
    if (!playing) setTimeout(() => draw(false), 400); // let parameters settle, then redraw curve
  }

  segBtns.forEach((b) => b.addEventListener("click", () => { state.mode = b.dataset.mode; apply(); }));
  strengthEl.addEventListener("input", () => { state.strength = Number(strengthEl.value); apply(); });

  // ---- Drawing ----------------------------------------------------------
  const F_MIN = 40, F_MAX = 20000, N = 240;
  const freqs = new Float32Array(N);
  for (let i = 0; i < N; i++) freqs[i] = F_MIN * Math.pow(F_MAX / F_MIN, i / (N - 1));
  const mag = new Float32Array(N), phase = new Float32Array(N);
  let spec = null;

  function css(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); }

  function size() {
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { w, h };
  }

  function curveDb() {
    const total = new Float32Array(N).fill(1);
    if (state.mode === "off") return total.fill(0);
    for (const f of [chain.highpass, chain.lowShelf, chain.mud, chain.presence, chain.harsh, chain.sibilance, chain.highShelf, chain.lowpass]) {
      f.getFrequencyResponse(freqs, mag, phase);
      for (let i = 0; i < N; i++) total[i] *= mag[i];
    }
    for (let i = 0; i < N; i++) total[i] = 20 * Math.log10(total[i] + 1e-6);
    return total;
  }

  function draw(withSpectrum) {
    ensureGraph();
    const { w, h } = size();
    g.clearRect(0, 0, w, h);
    const x = (f) => (Math.log(f / F_MIN) / Math.log(F_MAX / F_MIN)) * w;

    const marks = [[100, "100 Hz"], [1000, "1 kHz"], [5000, "5 kHz"], [10000, "10 kHz"]];
    g.strokeStyle = css("--line");
    g.lineWidth = 1;
    for (const [f] of marks) {
      g.beginPath(); g.moveTo(x(f), 0); g.lineTo(x(f), h); g.stroke();
    }

    // Spectrum
    if (withSpectrum && analyser) {
      if (!spec) spec = new Float32Array(analyser.frequencyBinCount);
      analyser.getFloatFrequencyData(spec);
      const binHz = ac.sampleRate / analyser.fftSize;
      g.beginPath();
      g.moveTo(0, h);
      for (let i = 0; i < N; i++) {
        const db = spec[Math.min(spec.length - 1, Math.round(freqs[i] / binHz))];
        const y = h - Math.max(0, Math.min(1, (db + 100) / 80)) * (h - 20);
        g.lineTo(x(freqs[i]), y);
      }
      g.lineTo(w, h);
      g.closePath();
      g.fillStyle = css("--spec");
      g.globalAlpha = 0.55;
      g.fill();
      g.globalAlpha = 1;
    }

    // Labels on top of the spectrum so they stay readable.
    g.font = "600 11px Inter, system-ui, sans-serif";
    g.fillStyle = css("--text");
    g.globalAlpha = 0.7;
    for (const [f, label] of marks) g.fillText(label, x(f) + 4, h - 6);
    g.fillText("bass", 6, 14);
    g.textAlign = "right";
    g.fillText("treble", w - 6, 14);
    g.textAlign = "left";
    g.globalAlpha = 1;

    // Tone curve (±15 dB around the middle)
    const db = curveDb();
    const mid = h * 0.45, scale = (h * 0.35) / 15;
    g.setLineDash([4, 4]);
    g.strokeStyle = css("--muted");
    g.globalAlpha = 0.5;
    g.beginPath(); g.moveTo(0, mid); g.lineTo(w, mid); g.stroke();
    g.setLineDash([]);
    g.globalAlpha = 1;
    g.strokeStyle = css("--curve");
    g.lineWidth = 3;
    g.lineJoin = "round";
    g.beginPath();
    for (let i = 0; i < N; i++) {
      const y = mid - Math.max(-15, Math.min(15, db[i])) * scale;
      i ? g.lineTo(x(freqs[i]), y) : g.moveTo(x(freqs[i]), y);
    }
    g.stroke();
  }

  const timeBuf = new Float32Array(2048);
  function loop() {
    draw(true);
    analyser.getFloatTimeDomainData(timeBuf);
    let s = 0;
    for (let i = 0; i < timeBuf.length; i++) s += timeBuf[i] * timeBuf[i];
    const rmsDb = 10 * Math.log10(s / timeBuf.length + 1e-9);
    meterEl.style.width = Math.max(0, Math.min(100, ((rmsDb + 48) / 48) * 100)) + "%";
    raf = requestAnimationFrame(loop);
  }

  // Redraw whenever the canvas gets laid out or resized (including tabs opened in the background).
  new ResizeObserver(() => { if (!playing) draw(false); }).observe(canvas);
})();
