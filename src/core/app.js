/* ============================================================
   Drp app — audio engine, uploads, playback & MP4 export
   ============================================================ */
(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  const dom = {
    canvas: $("vizCanvas"),
    stageFrame: $("stageFrame"),
    stageTitle: $("stageTitle"),
    stageSubtitle: $("stageSubtitle"),
    formatBadge: $("formatBadge"),
    recBadge: $("recBadge"),
    recTime: $("recTime"),
    stagePlayBtn: $("stagePlayBtn"),
    dropOverlay: $("dropOverlay"),
    exportOverlay: $("exportOverlay"),
    exportProgressLabel: $("exportProgressLabel"),
    exportProgressText: $("exportProgressText"),
    exportBar: $("exportBar"),
    playBtn: $("playBtn"),
    playIcon: $("playIcon"),
    pauseIcon: $("pauseIcon"),
    currentTime: $("currentTime"),
    duration: $("duration"),
    seek: $("seek"),
    volume: $("volume"),
    muteBtn: $("muteBtn"),
    volIcon: $("volIcon"),
    muteIcon: $("muteIcon"),
    fullscreenBtn: $("fullscreenBtn"),
    modeToggle: $("modeToggle"),
    modeToggleIcon: $("modeToggleIcon"),
    sidebar: $("sidebar"),
    sourceBadge: $("sourceBadge"),
    fileMeta: $("fileMeta"),
    dropzone: $("dropzone"),
    fileInput: $("fileInput"),
    trackCard: $("trackCard"),
    coverArt: $("coverArt"),
    coverInitial: $("coverInitial"),
    trackTitle: $("trackTitle"),
    trackArtist: $("trackArtist"),
    trackDetails: $("trackDetails"),
    replaceBtn: $("replaceBtn"),
    demoBtn: $("demoBtn"),
    styleName: $("styleName"),
    styleGrid: $("styleGrid"),
    genreRow: $("genreRow"),
    themeName: $("themeName"),
    themeRow: $("themeRow"),
    intensity: $("intensity"),
    intensityValue: $("intensityValue"),
    aspectGroup: $("aspectGroup"),
    exportBtn: $("exportBtn"),
    exportBtnLabel: $("exportBtnLabel"),
    exportHint: $("exportHint"),
    exportFormatBadge: $("exportFormatBadge"),
    hqToggle: $("hqToggle"),
    resultCard: $("resultCard"),
    resultList: $("resultList"),
    clearResultsBtn: $("clearResultsBtn"),
    downloadModal: $("downloadModal"),
    downloadSubtitle: $("downloadSubtitle"),
    downloadName: $("downloadName"),
    downloadExt: $("downloadExt"),
    downloadNameHint: $("downloadNameHint"),
    appendToggle: $("appendToggle"),
    appendPanel: $("appendPanel"),
    clipPicker: $("clipPicker"),
    appendPosition: $("appendPosition"),
    betweenRow: $("betweenRow"),
    betweenSlider: $("betweenSlider"),
    betweenValue: $("betweenValue"),
    betweenMaxLabel: $("betweenMaxLabel"),
    appendHint: $("appendHint"),
    downloadError: $("downloadError"),
    downloadProgress: $("downloadProgress"),
    downloadProgressLabel: $("downloadProgressLabel"),
    downloadProgressPct: $("downloadProgressPct"),
    downloadProgressBar: $("downloadProgressBar"),
    downloadPreviewWrap: $("downloadPreviewWrap"),
    downloadClose: $("downloadClose"),
    downloadCancel: $("downloadCancel"),
    downloadConfirm: $("downloadConfirm"),
    toast: $("toast"),
    toastMsg: $("toastMsg"),
    toastClose: $("toastClose"),
    mediaEl: $("mediaEl"),
    meterBass: $("meterBass"),
    meterLow: $("meterLow"),
    meterMid: $("meterMid"),
    meterHigh: $("meterHigh")
  };

  const { Visualizer, THEMES } = window.DrpVisualizer;
  const viz = new Visualizer(dom.canvas);
  const mediaEl = dom.mediaEl;
  let overlays = null;

  const state = {
    sourceType: "demo",
    mediaKind: "audio",
    ready: false,
    isPlaying: false,
    isExporting: false,
    isPreviewMode: false,
    duration: 0,
    currentTime: 0,
    volume: 0.85,
    muted: false,
    aspect: "16:9",
    style: "aurora",
    theme: "sunset",
    intensity: 1,
    trackTitle: "Midnight Groove",
    trackArtist: "Drp demo",
    demoBuffer: null,
    demoSource: null,
    demoStartAt: 0,
    mediaUrl: null,
    coverUrl: null,
    results: [],
    resultSeq: 0,
    downloadTargetId: null,
    appendPosition: "end",
    isComposing: false,
    exportDims: { w: 1280, h: 720 },
    exportDuration: 0,
    exportStartedAt: 0,
    mediaRecorder: null,
    recordedChunks: [],
    exportDest: null,
    exportStream: null,
    recordExt: "mp4",
    exportFinalized: false,
    discardExport: false,
    isFinalizing: false
  };

  const STYLE_NAMES = {
    aurora: "Aurora", spectrum: "Spectrum", particles: "Particles",
    orbit: "Orbit", warp: "Warp", retro: "Retro",
    bubbles: "Bubbles", confetti: "Confetti", rings: "Rings",
    rain: "Rain", cozy: "Cozy", tape: "Tape",
    halo: "Halo", diya: "Diya",
    ink: "Ink", stainedglass: "Stained Glass",
    mandala: "Mandala", petals: "Petals",
    tunnel: "Tunnel", lasers: "Lasers",
    shockwave: "Shockwave", electric: "Electric",
    splatter: "Splatter", subwoofer: "Subwoofer",
    nebula: "Nebula", vhs: "VHS"
  };

  // The background worker ships a compact visualizer with these styles only.
  const WORKER_STYLES = new Set(["aurora", "spectrum", "particles", "orbit", "warp", "retro"]);

  function rgba(hex, a) {
    let h = hex.replace("#", "");
    if (h.length === 3) h = h.split("").map((c) => c + c).join("");
    const n = parseInt(h, 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  }

  function formatTime(sec) {
    if (!isFinite(sec) || sec < 0) sec = 0;
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  function formatBytes(bytes) {
    if (!bytes) return "0 MB";
    const mb = bytes / (1024 * 1024);
    if (mb >= 100) return `${mb.toFixed(0)} MB`;
    if (mb >= 1) return `${mb.toFixed(1)} MB`;
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }

  function sanitizeName(name) {
    return (name || "drp").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "drp";
  }

  /* ---------- toast ---------- */

  let toastTimer = null;
  function toast(message, type) {
    dom.toastMsg.textContent = message;
    dom.toast.className = "toast " + (type === "error" ? "error" : type === "success" ? "success" : "");
    dom.toast.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => dom.toast.classList.add("hidden"), 4500);
  }
  dom.toastClose.addEventListener("click", () => dom.toast.classList.add("hidden"));

  /* ---------- settings ---------- */

  function saveSettings() {
    try {
      const cardOrder = Array.from(dom.sidebar.querySelectorAll(".card")).map(c => c.dataset.cardId);
      localStorage.setItem("drp.settings", JSON.stringify({
        style: state.style, theme: state.theme, aspect: state.aspect,
        intensity: state.intensity, volume: state.volume, muted: state.muted,
        cardOrder: cardOrder
      }));
    } catch (e) { /* ignore */ }
  }

  function loadSettings() {
    try {
      const raw = localStorage.getItem("drp.settings") || localStorage.getItem("pulsewave.settings");
      if (!raw) return;
      const s = JSON.parse(raw);
      if (STYLE_NAMES[s.style]) state.style = s.style;
      if (THEMES[s.theme]) state.theme = s.theme;
      if (["16:9", "9:16", "1:1"].includes(s.aspect)) state.aspect = s.aspect;
      if (typeof s.intensity === "number") state.intensity = clamp(s.intensity, 0.4, 1.6);
      if (typeof s.volume === "number") state.volume = clamp(s.volume, 0, 1);
      if (typeof s.muted === "boolean") state.muted = s.muted;
      if (Array.isArray(s.cardOrder)) {
        s.cardOrder.forEach((id, i) => {
          const card = dom.sidebar.querySelector(`.card[data-card-id="${id}"]`);
          if (card) dom.sidebar.insertBefore(card, dom.sidebar.children[i]);
        });
      }
    } catch (e) { /* ignore */ }
  }

  /* ---------- theme & style ---------- */

  function applyTheme(name, silent) {
    if (!THEMES[name]) return;
    state.theme = name;
    viz.setTheme(name);
    const t = THEMES[name];
    const root = document.documentElement;
    root.style.setProperty("--accent", t.colors[0]);
    root.style.setProperty("--accent-2", t.colors[1]);
    root.style.setProperty("--accent-3", t.colors[2]);
    root.style.setProperty("--accent-soft", rgba(t.colors[0], 0.14));
    root.style.setProperty("--accent-glow", rgba(t.colors[0], 0.35));
    document.body.dataset.theme = name;
    dom.themeName.textContent = t.name;
    dom.themeRow.querySelectorAll(".theme-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.theme === name);
    });
    updateCover();
    if (!silent) saveSettings();
  }

  function applyStyle(name, silent) {
    if (!STYLE_NAMES[name]) return;
    state.style = name;
    viz.setStyle(name);
    dom.styleName.textContent = STYLE_NAMES[name];
    if (activeGenre !== "all") {
      const btn = dom.styleGrid.querySelector(`.style-btn[data-style="${name}"]`);
      if (btn && !(btn.dataset.genre || "").split(/\s+/).includes(activeGenre)) {
        setGenreFilter("all");
      }
    }
    dom.styleGrid.querySelectorAll(".style-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.style === name);
    });
    if (!silent) saveSettings();
  }

  let activeGenre = "all";

  function setGenreFilter(genre) {
    if (!dom.genreRow) return;
    activeGenre = genre || "all";
    dom.genreRow.querySelectorAll(".genre-chip").forEach((chip) => {
      chip.classList.toggle("active", chip.dataset.genre === activeGenre);
    });
    dom.styleGrid.querySelectorAll(".style-btn").forEach((btn) => {
      const genres = (btn.dataset.genre || "").split(/\s+/);
      const show = activeGenre === "all" || genres.includes(activeGenre);
      btn.classList.toggle("hidden", !show);
    });
  }

  function applyIntensity(value, silent) {
    state.intensity = clamp(value, 0.4, 1.6);
    viz.setIntensity(state.intensity);
    dom.intensity.value = String(state.intensity);
    dom.intensityValue.textContent = `${state.intensity.toFixed(1)}×`;
    if (!silent) saveSettings();
  }

  function aspectSize(aspect) {
    if (aspect === "9:16") return { w: 720, h: 1280 };
    if (aspect === "1:1") return { w: 1080, h: 1080 };
    return { w: 1280, h: 720 };
  }

  function applyAspect(aspect, silent) {
    if (!["16:9", "9:16", "1:1"].includes(aspect)) return;
    if (state.isExporting) { toast("Stop the export before changing the format.", "info"); return; }
    state.aspect = aspect;
    dom.stageFrame.dataset.aspect = aspect;
    dom.formatBadge.textContent = aspect === "9:16" ? "9:16 REELS" : aspect === "1:1" ? "1:1 SQUARE" : "16:9";
    const size = aspectSize(aspect);
    viz.resize(size.w, size.h);
    if (overlays) overlays.updateEditLayer();
    dom.aspectGroup.querySelectorAll("button").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.aspect === aspect);
    });
    if (!silent) saveSettings();
  }

  function updateCover() {
    if (state.coverUrl) {
      dom.coverArt.style.backgroundImage = `url("${state.coverUrl}")`;
      dom.coverArt.classList.add("has-image");
    } else {
      dom.coverArt.style.backgroundImage = "";
      dom.coverArt.classList.remove("has-image");
      dom.coverInitial.textContent = (state.trackTitle || "M").trim().charAt(0).toUpperCase() || "M";
    }
  }

  /* ---------- track / source UI ---------- */

  function updateSourceBadge() {
    if (state.sourceType === "demo") {
      dom.sourceBadge.textContent = "Demo track";
    } else if (state.mediaKind === "video") {
      dom.sourceBadge.textContent = "Video audio";
    } else {
      dom.sourceBadge.textContent = "Your track";
    }
  }

  function updateTrackUI() {
    dom.stageTitle.textContent = state.trackTitle;
    dom.stageSubtitle.textContent = state.sourceType === "demo"
      ? "Built-in demo · synthesized locally"
      : state.mediaKind === "video" ? "Video · audio visualizer" : "Audio file";
    dom.trackTitle.textContent = state.trackTitle;
    dom.trackArtist.textContent = state.trackArtist || (state.sourceType === "demo" ? "Drp demo" : "Unknown artist");
    dom.trackDetails.textContent = state.sourceType === "demo"
      ? "Synthesized in your browser"
      : `${state.mediaKind === "video" ? "Video" : "Audio"} · ${formatTime(state.duration)}`;
    dom.trackCard.classList.toggle("hidden", state.sourceType === "demo");
    dom.demoBtn.classList.toggle("hidden", state.sourceType === "demo");
    dom.fileMeta.textContent = state.sourceType === "demo" ? "Demo" : state.mediaKind === "video" ? "Video" : "Audio";
    updateSourceBadge();
    updateCover();
    document.title = `${state.trackTitle} — Drp`;
  }

  function updateTimelineUI() {
    dom.currentTime.textContent = formatTime(state.currentTime);
    dom.duration.textContent = formatTime(state.duration);
    if (document.activeElement !== dom.seek) {
      dom.seek.max = String(state.duration || 0);
      dom.seek.value = String(state.currentTime || 0);
    }
    const pct = state.duration > 0 ? clamp((state.currentTime / state.duration) * 100, 0, 100) : 0;
    dom.seek.style.background = `linear-gradient(90deg, var(--accent) ${pct}%, rgba(255,255,255,0.12) ${pct}%)`;
  }

  function updatePlayUI() {
    const playing = state.isPlaying;
    dom.playIcon.classList.toggle("hidden", playing);
    dom.pauseIcon.classList.toggle("hidden", !playing);
    dom.stageFrame.classList.toggle("is-playing", playing);
    dom.playBtn.setAttribute("aria-label", playing ? "Pause" : "Play");
    dom.stagePlayBtn.setAttribute("aria-label", playing ? "Pause" : "Play");
  }

  function updateVolumeUI() {
    const muted = state.muted || state.volume === 0;
    dom.volIcon.classList.toggle("hidden", muted);
    dom.muteIcon.classList.toggle("hidden", !muted);
    dom.volume.value = String(state.volume);
    if (audio.gain) audio.gain.gain.value = muted ? 0 : state.volume;
    dom.muteBtn.setAttribute("aria-label", muted ? "Unmute" : "Mute");
  }

  /* ---------- audio engine ---------- */

  const audio = {
    ctx: null,
    analyser: null,
    gain: null,
    freq: null,
    wave: null,
    mediaSource: null,
    peaks: { bass: 0.1, low: 0.1, mid: 0.1, high: 0.1 },
    energies: { bass: 0.08, low: 0.08, mid: 0.08, high: 0.08, level: 0.08 },
    lastBeat: 0,
    beatPulse: 0,
    beatStrength: 0,
    prevRawBass: 0,
    fluxAvg: 0,
    envReady: false
  };

  function ensureAudio() {
    if (!audio.ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      audio.ctx = new Ctx();
      audio.analyser = audio.ctx.createAnalyser();
      audio.analyser.fftSize = 2048;
      audio.analyser.smoothingTimeConstant = 0.68;
      audio.freq = new Uint8Array(audio.analyser.frequencyBinCount);
      audio.wave = new Uint8Array(audio.analyser.fftSize);
      audio.prevSpec = new Uint8Array(audio.analyser.frequencyBinCount);
      audio.gain = audio.ctx.createGain();
      audio.gain.gain.value = state.muted ? 0 : state.volume;
      audio.analyser.connect(audio.gain);
      audio.gain.connect(audio.ctx.destination);
    }
    if (audio.ctx.state === "suspended") audio.ctx.resume().catch(() => {});
  }

  function connectMediaSource() {
    ensureAudio();
    if (audio.mediaSource) return;
    try {
      audio.mediaSource = audio.ctx.createMediaElementSource(mediaEl);
      audio.mediaSource.connect(audio.analyser);
    } catch (e) {
      console.warn("Media source connection failed", e);
    }
  }

  /* ---------- demo track synthesis ---------- */

  async function generateDemoTrack() {
    const sampleRate = 32000;
    const bpm = 92;
    const beat = 60 / bpm;
    const bar = beat * 4;
    const bars = 8; // rendered once, then duplicated into a 16-bar loop
    const duration = bar * bars;
    const OfflineCtx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!OfflineCtx) throw new Error("Offline audio is not supported");

    const offline = new OfflineCtx(2, Math.ceil(duration * sampleRate), sampleRate);
    const master = offline.createGain();
    master.gain.value = 0.9;
    const comp = offline.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.knee.value = 22;
    comp.ratio.value = 3;
    comp.attack.value = 0.004;
    comp.release.value = 0.24;
    master.connect(comp);
    comp.connect(offline.destination);

    const delay = offline.createDelay(1);
    delay.delayTime.value = beat * 0.75;
    const feedback = offline.createGain();
    feedback.gain.value = 0.24;
    const wet = offline.createGain();
    wet.gain.value = 0.14;
    delay.connect(feedback);
    feedback.connect(delay);
    delay.connect(wet);
    wet.connect(master);

    const noise = offline.createBuffer(1, sampleRate * 2, sampleRate);
    const noiseData = noise.getChannelData(0);
    for (let i = 0; i < noiseData.length; i++) noiseData[i] = Math.random() * 2 - 1;

    const chords = [
      [174.61, 220.0, 261.63, 329.63],
      [146.83, 220.0, 261.63, 349.23],
      [130.81, 196.0, 246.94, 293.66],
      [164.81, 246.94, 293.66, 392.0]
    ];
    const bassNotes = [87.31, 73.42, 65.41, 82.41];

    for (let b = 0; b < bars; b++) {
      const start = b * bar;
      const chord = chords[b % chords.length];

      chord.slice(0, 3).forEach((freq, idx) => {
        const osc = offline.createOscillator();
        const gain = offline.createGain();
        const filter = offline.createBiquadFilter();
        const pan = offline.createStereoPanner();
        osc.type = idx % 2 ? "sine" : "triangle";
        osc.frequency.value = freq;
        filter.type = "lowpass";
        filter.frequency.value = 1150;
        filter.Q.value = 0.4;
        pan.pan.value = (idx - 1) * 0.3;
        gain.gain.setValueAtTime(0, start);
        gain.gain.linearRampToValueAtTime(0.038, start + 0.22);
        gain.gain.setValueAtTime(0.038, start + bar * 0.72);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + bar * 0.98);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(pan);
        pan.connect(master);
        pan.connect(delay);
        osc.start(start);
        osc.stop(start + bar);
      });

      [0, 1.5, 2, 3.5].forEach((pos) => {
        const t0 = start + pos * beat;
        const osc = offline.createOscillator();
        const gain = offline.createGain();
        const filter = offline.createBiquadFilter();
        osc.type = "sine";
        osc.frequency.setValueAtTime(bassNotes[b % bassNotes.length], t0);
        filter.type = "lowpass";
        filter.frequency.value = 320;
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.linearRampToValueAtTime(0.17, t0 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + beat * 0.9);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(master);
        osc.start(t0);
        osc.stop(t0 + beat * 0.95);
      });

      [0, 2, 3.5].forEach((pos, i) => {
        if (i === 2 && b % 2 === 1) return;
        const t0 = start + pos * beat;
        const osc = offline.createOscillator();
        const gain = offline.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(145, t0);
        osc.frequency.exponentialRampToValueAtTime(44, t0 + 0.13);
        gain.gain.setValueAtTime(0.44, t0);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.24);
        osc.connect(gain);
        gain.connect(master);
        osc.start(t0);
        osc.stop(t0 + 0.27);
      });

      [1, 3].forEach((pos) => {
        const t0 = start + pos * beat;
        const src = offline.createBufferSource();
        const filter = offline.createBiquadFilter();
        const gain = offline.createGain();
        src.buffer = noise;
        filter.type = "bandpass";
        filter.frequency.value = 1850;
        filter.Q.value = 1.1;
        gain.gain.setValueAtTime(0.12, t0);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.17);
        src.connect(filter);
        filter.connect(gain);
        gain.connect(master);
        gain.connect(delay);
        src.start(t0);
        src.stop(t0 + 0.19);
      });

      for (let i = 0; i < 4; i++) {
        const t0 = start + i * beat;
        const src = offline.createBufferSource();
        const filter = offline.createBiquadFilter();
        const gain = offline.createGain();
        src.buffer = noise;
        filter.type = "highpass";
        filter.frequency.value = 7200;
        gain.gain.setValueAtTime(i % 2 ? 0.03 : 0.052, t0);
        gain.gain.exponentialRampToValueAtTime(0.0004, t0 + 0.055);
        src.connect(filter);
        filter.connect(gain);
        gain.connect(master);
        src.start(t0);
        src.stop(t0 + 0.065);
      }

      for (let i = 0; i < 3; i++) {
        const t0 = start + (i * 2.5 + 1) * (beat / 2);
        const osc = offline.createOscillator();
        const gain = offline.createGain();
        const filter = offline.createBiquadFilter();
        osc.type = "sine";
        osc.frequency.value = chord[(i + b) % chord.length] * 2;
        filter.type = "lowpass";
        filter.frequency.value = 2600;
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.linearRampToValueAtTime(0.026, t0 + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.3);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(master);
        gain.connect(delay);
        osc.start(t0);
        osc.stop(t0 + 0.32);
      }
    }

    const rendered = await offline.startRendering();

    // fade the tail so the 8-bar phrase loops cleanly, then duplicate it
    const fade = Math.floor(sampleRate * 0.12);
    for (let c = 0; c < rendered.numberOfChannels; c++) {
      const data = rendered.getChannelData(c);
      for (let i = 0; i < fade; i++) data[data.length - 1 - i] *= i / fade;
    }

    const buffer = offline.createBuffer(2, rendered.length * 2, sampleRate);
    for (let c = 0; c < 2; c++) {
      const src = rendered.getChannelData(c);
      const dst = buffer.getChannelData(c);
      dst.set(src, 0);
      dst.set(src, src.length);
    }

    let peak = 0;
    for (let c = 0; c < buffer.numberOfChannels; c++) {
      const data = buffer.getChannelData(c);
      for (let i = 0; i < data.length; i++) {
        const v = Math.abs(data[i]);
        if (v > peak) peak = v;
      }
    }
    if (peak > 0) {
      const scale = 0.9 / peak;
      for (let c = 0; c < buffer.numberOfChannels; c++) {
        const data = buffer.getChannelData(c);
        for (let i = 0; i < data.length; i++) data[i] *= scale;
      }
    }
    return buffer;
  }

  async function initDemo() {
    dom.stageSubtitle.textContent = "Built-in demo · synthesizing…";
    try {
      const buffer = await generateDemoTrack();
      state.demoBuffer = buffer;
      if (state.sourceType === "demo") {
        state.duration = buffer.duration;
        state.ready = true;
        if (overlays) overlays.setDuration(state.duration);
        dom.stageSubtitle.textContent = "Built-in demo · synthesized locally";
        updateTimelineUI();
        dom.seek.disabled = false;
        dom.playBtn.disabled = false;
        dom.stagePlayBtn.disabled = false;
      }
    } catch (e) {
      console.error(e);
      dom.stageSubtitle.textContent = "Demo unavailable — upload a track";
      toast("Could not synthesize the demo track. Upload your own audio or video.", "error");
    }
  }

  /* ---------- playback ---------- */

  function startDemoSource(offset) {
    if (!audio.ctx || !state.demoBuffer) return;
    stopDemoSource();
    const safeOffset = clamp(offset, 0, Math.max(0, state.duration - 0.02));
    const src = audio.ctx.createBufferSource();
    src.buffer = state.demoBuffer;
    src.connect(audio.analyser);
    src.onended = () => {
      if (state.isPlaying && state.sourceType === "demo") handleTrackEnded();
    };
    src.start(0, safeOffset);
    state.demoSource = src;
    state.demoStartAt = audio.ctx.currentTime - safeOffset;
  }

  function stopDemoSource() {
    if (state.demoSource) {
      state.demoSource.onended = null;
      try { state.demoSource.stop(); } catch (e) { /* ignore */ }
      state.demoSource = null;
    }
  }

  async function playPlayback() {
    if (state.isPlaying) return;
    ensureAudio();
    if (state.sourceType === "file") {
      if (!mediaEl.src) return;
      connectMediaSource();
      try {
        await mediaEl.play();
        state.isPlaying = true;
      } catch (e) {
        toast("Your browser blocked playback. Press play to start.", "info");
        return;
      }
    } else {
      if (!state.demoBuffer) { toast("The demo is still rendering — try again in a moment.", "info"); return; }
      if (state.currentTime >= state.duration - 0.05) state.currentTime = 0;
      startDemoSource(state.currentTime);
      state.isPlaying = true;
    }
    updatePlayUI();
    if (overlays) overlays.syncVideos(true);
  }

  function pausePlayback() {
    if (!state.isPlaying) return;
    if (state.sourceType === "demo" && audio.ctx) {
      state.currentTime = clamp(audio.ctx.currentTime - state.demoStartAt, 0, state.duration);
    }
    state.isPlaying = false;
    if (state.sourceType === "file") mediaEl.pause();
    else stopDemoSource();
    updatePlayUI();
    updateTimelineUI();
    if (overlays) overlays.syncVideos(true);
  }

  function togglePlayback() {
    if (state.isExporting) return;
    if (state.isPlaying) pausePlayback();
    else playPlayback();
  }

  function seekTo(seconds) {
    if (state.isExporting) return;
    const target = clamp(seconds, 0, state.duration || 0);
    state.currentTime = target;
    if (state.sourceType === "file") {
      if (mediaEl.readyState > 0) {
        try { mediaEl.currentTime = target; } catch (e) { /* ignore */ }
      }
    } else if (state.isPlaying) {
      startDemoSource(target);
    }
    updateTimelineUI();
    if (overlays) overlays.onSeek();
  }

  function handleTrackEnded() {
    if (state.isExporting) {
      stopExport();
      return;
    }
    pausePlayback();
    state.currentTime = 0;
    if (state.sourceType === "file") {
      try { mediaEl.currentTime = 0; } catch (e) { /* ignore */ }
    }
    updateTimelineUI();
    if (overlays) overlays.onSeek();
  }

  mediaEl.addEventListener("ended", () => {
    if (state.sourceType === "file") handleTrackEnded();
  });

  /* ---------- file upload ---------- */

  const AUDIO_RE = /\.(mp3|wav|ogg|oga|flac|m4a|aac|opus|weba|aiff|aif)$/i;
  const VIDEO_RE = /\.(mp4|m4v|mov|webm|mkv|avi|ogv)$/i;

  async function handleFiles(fileList) {
    const file = fileList && fileList[0];
    if (!file) return;
    if (state.isExporting) { toast("Stop the export before loading a new track.", "info"); return; }

    const isVideo = (file.type && file.type.startsWith("video/")) || VIDEO_RE.test(file.name);
    const isAudio = (file.type && file.type.startsWith("audio/")) || AUDIO_RE.test(file.name);
    if (!isVideo && !isAudio) {
      toast("Please choose an audio or video file.", "error");
      return;
    }

    pausePlayback();
    stopDemoSource();
    if (state.mediaUrl) URL.revokeObjectURL(state.mediaUrl);
    if (state.coverUrl) URL.revokeObjectURL(state.coverUrl);
    state.mediaUrl = URL.createObjectURL(file);
    state.coverUrl = null;
    state.sourceType = "file";
    state.mediaKind = isVideo ? "video" : "audio";
    state.ready = false;
    state.currentTime = 0;
    state.duration = 0;
    state.trackTitle = file.name.replace(/\.[^.]+$/, "").replace(/[_]+/g, " ").trim() || "Untitled track";
    state.trackArtist = "";
    updateTrackUI();
    updateTimelineUI();
    dom.seek.disabled = true;
    dom.stageSubtitle.textContent = "Loading…";
    dom.fileInput.value = "";

    mediaEl.pause();
    mediaEl.src = state.mediaUrl;
    mediaEl.load();
    ensureAudio();
    connectMediaSource();

    const onMeta = () => {
      mediaEl.removeEventListener("loadedmetadata", onMeta);
      if (state.sourceType !== "file" || mediaEl.src !== state.mediaUrl) return;
      const dur = mediaEl.duration;
      state.duration = isFinite(dur) && dur > 0 ? dur : 0;
      if (overlays) overlays.setDuration(state.duration);
      state.ready = true;
      dom.seek.disabled = false;
      dom.seek.max = String(state.duration);
      dom.stageSubtitle.textContent = isVideo ? "Video · audio visualizer" : "Audio file";
      dom.trackDetails.textContent = `${isVideo ? "Video" : "Audio"} · ${formatTime(state.duration)}`;
      updateTimelineUI();
      playPlayback();
      toast(`Loaded "${file.name}" — visuals follow the audio.`, "success");
    };
    mediaEl.addEventListener("loadedmetadata", onMeta);

    mediaEl.onerror = () => {
      toast("That file could not be decoded. Try MP3, WAV, M4A, MP4 or WebM.", "error");
      switchToDemo(true);
    };

    if (isAudio) parseID3(file).then((tags) => {
      if (!tags || state.sourceType !== "file") return;
      if (tags.title) state.trackTitle = tags.title;
      if (tags.artist) state.trackArtist = tags.artist;
      if (tags.pictureUrl) {
        if (state.coverUrl) URL.revokeObjectURL(state.coverUrl);
        state.coverUrl = tags.pictureUrl;
      }
      updateTrackUI();
    }).catch(() => {});
  }

  function switchToDemo(silent) {
    pausePlayback();
    stopDemoSource();
    mediaEl.onerror = null;
    mediaEl.pause();
    mediaEl.removeAttribute("src");
    mediaEl.load();
    if (state.mediaUrl) { URL.revokeObjectURL(state.mediaUrl); state.mediaUrl = null; }
    if (state.coverUrl) { URL.revokeObjectURL(state.coverUrl); state.coverUrl = null; }
    state.sourceType = "demo";
    state.mediaKind = "audio";
    state.currentTime = 0;
    state.duration = state.demoBuffer ? state.demoBuffer.duration : 0;
    if (overlays) overlays.setDuration(state.duration);
    state.ready = !!state.demoBuffer;
    state.trackTitle = "Midnight Groove";
    state.trackArtist = "Drp demo";
    updateTrackUI();
    updateTimelineUI();
    if (overlays) overlays.onSeek();
    dom.seek.disabled = !state.ready;
    if (!silent) toast("Switched to the built-in demo groove.", "info");
  }

  /* ---------- lightweight ID3v2 tag reader ---------- */

  function decodeId3Text(data, version) {
    if (!data || !data.length) return "";
    const enc = data[0];
    let body = data.subarray(1);
    let text = "";
    try {
      if (enc === 0) text = new TextDecoder("iso-8859-1").decode(body);
      else if (enc === 1) text = new TextDecoder("utf-16").decode(body);
      else if (enc === 2) text = new TextDecoder("utf-16be").decode(body);
      else text = new TextDecoder("utf-8").decode(body);
    } catch (e) { return ""; }
    return text.replace(/\u0000.*$/s, "").replace(/\u0000/g, " ").trim();
  }

  function parseApic(data) {
    if (!data || data.length < 6) return null;
    const enc = data[0];
    let p = 1;
    let mime = "";
    while (p < data.length && data[p] !== 0) { mime += String.fromCharCode(data[p]); p++; }
    p++;
    if (p >= data.length) return null;
    p++; // picture type
    if (enc === 1 || enc === 2) {
      while (p + 1 < data.length && !(data[p] === 0 && data[p + 1] === 0)) p += 2;
      p += 2;
    } else {
      while (p < data.length && data[p] !== 0) p++;
      p++;
    }
    if (p >= data.length - 4) return null;
    const blob = new Blob([data.subarray(p)], { type: mime || "image/jpeg" });
    if (!blob.size) return null;
    return URL.createObjectURL(blob);
  }

  async function parseID3(file) {
    if (!/\.(mp3)$/i.test(file.name) && file.type !== "audio/mpeg") return null;
    try {
      const slice = file.slice(0, Math.min(file.size, 3 * 1024 * 1024));
      const bytes = new Uint8Array(await slice.arrayBuffer());
      if (bytes.length < 10 || bytes[0] !== 0x49 || bytes[1] !== 0x44 || bytes[2] !== 0x33) return null;
      const version = bytes[3];
      if (version < 3) return null;
      const flags = bytes[5];
      const tagSize = ((bytes[6] & 0x7f) << 21) | ((bytes[7] & 0x7f) << 14) | ((bytes[8] & 0x7f) << 7) | (bytes[9] & 0x7f);
      let offset = 10;
      if (flags & 0x40) {
        if (version === 4) {
          const extSize = ((bytes[offset] & 0x7f) << 21) | ((bytes[offset + 1] & 0x7f) << 14) | ((bytes[offset + 2] & 0x7f) << 7) | (bytes[offset + 3] & 0x7f);
          offset += extSize;
        } else {
          const extSize = (bytes[offset] << 24) | (bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3];
          offset += 4 + extSize;
        }
      }
      const end = Math.min(bytes.length, 10 + tagSize);
      const tags = { title: "", artist: "", pictureUrl: null };

      while (offset + 10 <= end) {
        const id = String.fromCharCode(bytes[offset], bytes[offset + 1], bytes[offset + 2], bytes[offset + 3]);
        if (!/^[A-Z0-9]{4}$/.test(id)) break;
        let size;
        if (version === 4) {
          size = ((bytes[offset + 4] & 0x7f) << 21) | ((bytes[offset + 5] & 0x7f) << 14) | ((bytes[offset + 6] & 0x7f) << 7) | (bytes[offset + 7] & 0x7f);
        } else {
          size = (bytes[offset + 4] << 24) | (bytes[offset + 5] << 16) | (bytes[offset + 6] << 8) | bytes[offset + 7];
        }
        const dataStart = offset + 10;
        if (size <= 0 || dataStart + size > end) break;
        const data = bytes.subarray(dataStart, dataStart + size);
        if (id === "TIT2") tags.title = decodeId3Text(data, version);
        else if (id === "TPE1") tags.artist = decodeId3Text(data, version);
        else if (id === "APIC" && !tags.pictureUrl) tags.pictureUrl = parseApic(data);
        offset = dataStart + size;
      }
      return tags;
    } catch (e) {
      return null;
    }
  }

  /* ---------- audio feature extraction ---------- */

  function computeFeatures(now, dt) {
    const active = state.isPlaying && (
      state.sourceType === "file"
        ? !mediaEl.paused && !mediaEl.ended
        : !!state.demoSource
    );

    let targetBass = 0.09, targetLow = 0.08, targetMid = 0.07, targetHigh = 0.06;
    let beat = false;

    if (audio.analyser && active) {
      audio.analyser.getByteFrequencyData(audio.freq);
      audio.analyser.getByteTimeDomainData(audio.wave);

      const nyquist = audio.ctx.sampleRate / 2;
      const binHz = nyquist / audio.freq.length;
      const band = (lo, hi) => {
        const start = Math.max(1, Math.floor(lo / binHz));
        const end = Math.min(audio.freq.length - 1, Math.ceil(hi / binHz));
        let sum = 0, count = 0;
        for (let i = start; i <= end; i++) { sum += audio.freq[i]; count++; }
        return count ? sum / (count * 255) : 0;
      };

      const rawBass = band(28, 150);
      const rawLow = band(150, 400);
      const rawMid = band(400, 2200);
      const rawHigh = band(2200, 9000);

      const normalize = (raw, key) => {
        audio.peaks[key] = Math.max(raw, audio.peaks[key] * 0.9992);
        const ceiling = Math.max(0.09, audio.peaks[key]);
        return Math.pow(clamp((raw / ceiling) * 0.95, 0, 1), 1.25);
      };

      const bass = normalize(rawBass, "bass");
      const low = normalize(rawLow, "low");
      const mid = normalize(rawMid, "mid");
      const high = normalize(rawHigh, "high");

      targetBass = bass;
      targetLow = low;
      targetMid = mid;
      targetHigh = high;

      // onset detection: broadband spectral flux with an adaptive threshold
      if (!audio.envReady) {
        audio.prevSpec.set(audio.freq);
        audio.fluxAvg = 0;
        audio.prevRawBass = rawBass;
        audio.envReady = true;
      }
      const maxBin = Math.min(audio.freq.length - 1, Math.floor(10000 / binHz));
      let flux = 0;
      for (let i = 1; i <= maxBin; i++) {
        const diff = audio.freq[i] - audio.prevSpec[i];
        if (diff > 0) flux += diff;
        audio.prevSpec[i] = audio.freq[i];
      }
      flux = flux / (Math.max(1, maxBin) * 255);
      audio.fluxAvg = audio.fluxAvg * 0.93 + flux * 0.07;

      const bassRise = (rawBass - audio.prevRawBass) / Math.max(0.008, dt);
      audio.prevRawBass = rawBass;

      const fluxHit = flux > 0.004 && flux > audio.fluxAvg * 1.45;
      const bassHit = bassRise > 1.6 && rawBass > 0.2;
      if ((fluxHit || bassHit) && now - audio.lastBeat > 450) {
        audio.lastBeat = now;
        const strength = fluxHit ? clamp((flux - audio.fluxAvg) / (audio.fluxAvg + 0.01), 0.3, 1) : clamp(bassRise / 6, 0.3, 1);
        audio.beatStrength = strength;
        beat = true;
      }
    } else {
      audio.prevRawBass = 0;
      audio.fluxAvg = 0;
      audio.envReady = false;
      if (audio.freq) audio.freq.fill(0);
      if (audio.prevSpec) audio.prevSpec.fill(0);
      if (audio.wave) audio.wave.fill(128);
    }

    const smooth = (key, target) => {
      const current = audio.energies[key];
      audio.energies[key] = current + (target - current) * (target > current ? 0.46 : 0.15);
    };
    smooth("bass", targetBass);
    smooth("low", targetLow);
    smooth("mid", targetMid);
    smooth("high", targetHigh);
    audio.energies.level = (audio.energies.bass + audio.energies.low + audio.energies.mid + audio.energies.high) / 4;

    audio.beatPulse = Math.max(0, audio.beatPulse - dt * 3.2);
    if (beat) audio.beatPulse = 1;

    return {
      bass: audio.energies.bass,
      low: audio.energies.low,
      mid: audio.energies.mid,
      high: audio.energies.high,
      level: audio.energies.level,
      beat,
      beatPulse: audio.beatPulse,
      beatStrength: audio.beatStrength,
      playing: active,
      freq: audio.freq || new Uint8Array(1024),
      waveform: audio.wave || new Uint8Array(2048)
    };
  }

  function updateMeters(f) {
    const scale = (v) => clamp(Math.pow(v, 0.85) * 1.18, 0.03, 1);
    dom.meterBass.style.transform = `scaleX(${scale(f.bass)})`;
    dom.meterLow.style.transform = `scaleX(${scale(f.low)})`;
    dom.meterMid.style.transform = `scaleX(${scale(f.mid)})`;
    dom.meterHigh.style.transform = `scaleX(${scale(f.high)})`;
  }

  /* ---------- render loop ---------- */

  let lastFrame = performance.now();
  let lastTimelinePaint = 0;

  function frame(now) {
    const dt = Math.min(0.05, (now - lastFrame) / 1000);
    lastFrame = now;

    if (state.isPlaying) {
      if (state.sourceType === "file") {
        state.currentTime = clamp(mediaEl.currentTime || 0, 0, state.duration || 0);
        if (isFinite(mediaEl.duration) && mediaEl.duration > 0 && Math.abs(mediaEl.duration - state.duration) > 0.25) {
          state.duration = mediaEl.duration;
          if (overlays) overlays.setDuration(state.duration);
        }
      } else if (audio.ctx && state.demoSource) {
        state.currentTime = clamp(audio.ctx.currentTime - state.demoStartAt, 0, state.duration);
        if (state.currentTime >= state.duration - 0.03) {
          handleTrackEnded();
        }
      }
      if (now - lastTimelinePaint > 90) {
        updateTimelineUI();
        lastTimelinePaint = now;
      }
    }

    const f = computeFeatures(now, dt);
    viz.draw(now, f, dt);
    if (overlays) {
      overlays.update(now);
      overlays.draw(f);
    }
    updateMeters(f);
    if (state.isExporting) updateExportProgress();

    requestAnimationFrame(frame);
  }

  /* ---------- recording / export ---------- */

  function recordingFormat() {
    if (typeof window.MediaRecorder === "undefined" || typeof dom.canvas.captureStream !== "function") return null;
    const pixels = dom.canvas.width * dom.canvas.height;
    const codec = pixels > 921600 ? "avc1.420028" : "avc1.42001f";
    const candidates = [
      `video/mp4;codecs=${codec}`,
      "video/mp4;codecs=avc1.420028",
      "video/mp4;codecs=avc1",
      "video/mp4",
      "video/webm;codecs=vp9,opus",
      "video/webm;codecs=vp8,opus",
      "video/webm"
    ];
    for (const mime of candidates) {
      if (MediaRecorder.isTypeSupported(mime)) {
        return { mime, ext: mime.indexOf("mp4") !== -1 ? "mp4" : "webm" };
      }
    }
    return { mime: "", ext: "webm" };
  }

  function updateExportSupportUI() {
    const fmt = recordingFormat();
    if (!fmt) {
      dom.exportBtn.disabled = true;
      dom.exportBtnLabel.textContent = "Export unavailable";
      dom.exportFormatBadge.textContent = "—";
      dom.exportHint.textContent = "This browser cannot record canvas video. Try Chrome, Edge or Safari.";
      return;
    }
    state.recordExt = fmt.ext;
    dom.exportBtn.disabled = false;
    dom.exportFormatBadge.textContent = fmt.ext.toUpperCase();
    dom.exportBtnLabel.textContent = `Export ${fmt.ext.toUpperCase()}`;
    dom.exportHint.textContent = "Records the full track with audio in real time.";
  }

  /* ---------- exported versions ---------- */

  const APPEND_CLIPS = {
    follow: {
      id: "follow",
      label: "Follow",
      src: "src/appent-videos/follow.mp4",
      duration: 7.93,
      width: 1280,
      height: 720,
      blob: null
    },
    subscribe: {
      id: "subscribe",
      label: "Subscribe",
      src: "src/appent-videos/subscribe.mp4",
      duration: 8.042667,
      width: 640,
      height: 360,
      blob: null
    }
  };

  function getResult(id) {
    return state.results.find((result) => result.id === id) || null;
  }

  function stripVideoExtension(name) {
    return String(name || "").replace(/\.(mp4|webm|mov|m4v)$/i, "");
  }

  function normalizeDownloadName(raw, ext) {
    let base = stripVideoExtension(raw)
      .replace(/[\\/:*?"<>|]+/g, "-")
      .replace(/\s+/g, " ")
      .replace(/[. ]+$/g, "")
      .trim()
      .slice(0, 90);
    if (!base) base = "drp-video";
    return `${base}.${ext}`;
  }

  function renderResults() {
    dom.resultList.textContent = "";
    if (!state.results.length) {
      dom.resultCard.classList.add("hidden");
      return;
    }
    dom.resultCard.classList.remove("hidden");
    [...state.results].reverse().forEach((result) => {
      const item = document.createElement("li");
      item.className = "result-item";
      item.dataset.resultId = result.id;

      const info = document.createElement("div");
      info.className = "result-info";
      const name = document.createElement("strong");
      name.textContent = result.name;
      name.title = result.name;
      const meta = document.createElement("span");
      meta.textContent = `${formatBytes(result.size)} · ${formatTime(result.duration)} · ${result.aspect}`;
      info.append(name, meta);

      const actions = document.createElement("div");
      actions.className = "result-actions";
      const download = document.createElement("button");
      download.type = "button";
      download.className = "download-btn";
      download.dataset.action = "download";
      download.textContent = "Download";
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "result-remove";
      remove.dataset.action = "remove";
      remove.textContent = "×";
      remove.title = "Remove this version";
      remove.setAttribute("aria-label", `Remove ${result.name}`);
      actions.append(download, remove);

      item.append(info, actions);
      dom.resultList.appendChild(item);
    });
  }

  function addResult(blob, name, ext) {
    const result = {
      id: `result-${Date.now()}-${++state.resultSeq}`,
      name,
      ext,
      blob,
      size: blob.size,
      url: URL.createObjectURL(blob),
      duration: state.exportDuration || state.duration || 0,
      aspect: state.aspect,
      width: state.exportDims.w,
      height: state.exportDims.h,
      createdAt: Date.now()
    };
    state.results.push(result);
    renderResults();
    dom.resultCard.scrollIntoView({ behavior: "smooth", block: "nearest" });
    return result;
  }

  function removeResult(id) {
    const index = state.results.findIndex((result) => result.id === id);
    if (index < 0) return;
    const [result] = state.results.splice(index, 1);
    URL.revokeObjectURL(result.url);
    if (state.downloadTargetId === id) closeDownloadModal(true);
    renderResults();
    toast("Exported version removed.", "info");
  }

  function clearResults() {
    if (!state.results.length) return;
    state.results.forEach((result) => URL.revokeObjectURL(result.url));
    state.results = [];
    closeDownloadModal(true);
    renderResults();
    toast("All exported versions cleared.", "info");
  }

  /* ---------- download dialog ---------- */

  function selectedClipId() {
    const checked = dom.clipPicker.querySelector('input[name="appendClip"]:checked');
    return checked ? checked.value : "follow";
  }

  function updateClipSelection() {
    dom.clipPicker.querySelectorAll(".clip-option").forEach((option) => {
      const input = option.querySelector('input[name="appendClip"]');
      option.classList.toggle("selected", !!(input && input.checked));
    });
  }

  function updateAppendHint() {
    if (!dom.appendToggle.checked) {
      dom.appendHint.textContent = "No clip will be added — the exported version downloads unchanged.";
      return;
    }
    const clip = APPEND_CLIPS[selectedClipId()] || APPEND_CLIPS.follow;
    if (state.appendPosition === "start") {
      dom.appendHint.textContent = `${clip.label} plays before your video. The final file is saved as MP4.`;
    } else if (state.appendPosition === "between") {
      const at = parseFloat(dom.betweenSlider.value) || 0;
      dom.appendHint.textContent = `${clip.label} plays in the middle at ${formatTime(at)}. The final file is saved as MP4.`;
    } else {
      dom.appendHint.textContent = `${clip.label} plays after your video. The final file is saved as MP4.`;
    }
  }

  function setAppendEnabled(enabled) {
    dom.appendPanel.classList.toggle("is-off", !enabled);
    dom.appendPanel.setAttribute("aria-hidden", String(!enabled));
    dom.clipPicker.querySelectorAll("input").forEach((input) => { input.disabled = !enabled; });
    dom.appendPosition.querySelectorAll("button").forEach((button) => { button.disabled = !enabled; });
    dom.betweenSlider.disabled = !enabled;
    updateAppendHint();
  }

  function setAppendPosition(position) {
    state.appendPosition = position;
    dom.appendPosition.querySelectorAll("button").forEach((button) => {
      button.classList.toggle("active", button.dataset.pos === position);
    });
    dom.betweenRow.classList.toggle("hidden", position !== "between");
    updateAppendHint();
  }

  function updateBetweenUI() {
    const value = parseFloat(dom.betweenSlider.value) || 0;
    const max = parseFloat(dom.betweenSlider.max) || 0;
    dom.betweenValue.textContent = formatTime(value);
    dom.betweenMaxLabel.textContent = formatTime(max);
    updateAppendHint();
  }

  function hideDownloadError() {
    dom.downloadError.classList.add("hidden");
    dom.downloadError.textContent = "";
  }

  function showDownloadError(message) {
    dom.downloadError.textContent = message;
    dom.downloadError.classList.remove("hidden");
  }

  function showDownloadProgress(label, pct) {
    const value = clamp(Number(pct) || 0, 0, 100);
    dom.downloadProgress.classList.remove("hidden");
    dom.downloadProgressLabel.textContent = label;
    dom.downloadProgressPct.textContent = `${Math.round(value)}%`;
    dom.downloadProgressBar.style.width = `${value}%`;
  }

  function hideDownloadProgress() {
    dom.downloadProgress.classList.add("hidden");
    dom.downloadProgressBar.style.width = "0%";
    dom.downloadProgressPct.textContent = "0%";
  }

  function setDownloadBusy(busy) {
    dom.downloadModal.querySelector(".modal-card").classList.toggle("busy", busy);
    dom.downloadConfirm.textContent = busy ? "Preparing…" : "Download";
  }

  function openDownloadModal(id) {
    const result = getResult(id);
    if (!result) return;
    state.downloadTargetId = id;
    dom.downloadSubtitle.textContent = `${result.name} · ${formatBytes(result.size)} · ${formatTime(result.duration)}`;
    dom.downloadName.value = stripVideoExtension(result.name);
    dom.downloadExt.textContent = `.${result.ext}`;
    dom.downloadNameHint.textContent = "Choose a name, then pick where to save it.";
    dom.appendToggle.checked = true;
    setAppendEnabled(true);
    setAppendPosition("end");
    const max = Math.max(0.5, result.duration - 0.5);
    dom.betweenSlider.min = "0.5";
    dom.betweenSlider.max = max.toFixed(1);
    dom.betweenSlider.value = Math.max(0.5, result.duration / 2).toFixed(1);
    updateBetweenUI();
    updateClipSelection();
    hideDownloadError();
    hideDownloadProgress();
    setDownloadBusy(false);
    dom.downloadModal.classList.remove("hidden");
    document.body.classList.add("modal-open");
    dom.clipPicker.querySelectorAll("video").forEach((video) => {
      try { video.currentTime = 0; } catch (e) { /* ignore */ }
      video.play().catch(() => {});
    });
    setTimeout(() => dom.downloadName.focus(), 40);
  }

  function closeDownloadModal(force) {
    if (state.isComposing && !force) return;
    dom.downloadModal.classList.add("hidden");
    document.body.classList.remove("modal-open");
    dom.clipPicker.querySelectorAll("video").forEach((video) => video.pause());
    state.downloadTargetId = null;
  }

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    anchor.rel = "noopener";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  async function handleDownloadConfirm() {
    if (state.isComposing) return;
    const result = getResult(state.downloadTargetId);
    if (!result) { closeDownloadModal(true); return; }

    const append = dom.appendToggle.checked;
    const clip = APPEND_CLIPS[selectedClipId()] || APPEND_CLIPS.follow;
    const outputExt = append ? "mp4" : result.ext;
    const filename = normalizeDownloadName(dom.downloadName.value, outputExt);
    dom.downloadName.value = stripVideoExtension(filename);
    dom.downloadExt.textContent = `.${outputExt}`;

    hideDownloadError();

    // Ask for the destination first, while the click still counts as a user gesture.
    let saveHandle = null;
    if (typeof window.showSaveFilePicker === "function") {
      try {
        saveHandle = await window.showSaveFilePicker({
          suggestedName: filename,
          types: [{
            description: outputExt === "mp4" ? "MP4 video" : "WebM video",
            accept: { [outputExt === "mp4" ? "video/mp4" : "video/webm"]: [`.${outputExt}`] }
          }]
        });
      } catch (error) {
        if (error && error.name === "AbortError") {
          saveHandle = null;
        } else {
          console.warn("Save picker unavailable, falling back to a download link:", error);
          saveHandle = null;
        }
      }
    }

    state.isComposing = true;
    setDownloadBusy(true);
    showDownloadProgress(append ? "Loading video engine…" : "Preparing download…", 2);

    try {
      let finalBlob = result.blob;
      let finalExt = result.ext;
      if (append) {
        const between = clamp(
          parseFloat(dom.betweenSlider.value) || 0,
          0.25,
          Math.max(0.25, result.duration - 0.25)
        );
        const composed = await composeWithClip(result, clip, state.appendPosition, between, showDownloadProgress);
        finalBlob = composed.blob;
        finalExt = composed.ext;
      }
      const filename = normalizeDownloadName(dom.downloadName.value, finalExt);
      dom.downloadName.value = stripVideoExtension(filename);
      dom.downloadExt.textContent = `.${finalExt}`;

      showDownloadProgress("Saving…", 99);
      if (saveHandle) {
        const writable = await saveHandle.createWritable();
        await writable.write(finalBlob);
        await writable.close();
        toast(`Saved ${filename}.`, "success");
      } else {
        triggerDownload(finalBlob, filename);
        toast(`Downloading ${filename}.`, "success");
      }
      state.isComposing = false;
      setDownloadBusy(false);
      hideDownloadProgress();
      closeDownloadModal(true);
    } catch (error) {
      console.error("Could not prepare the download:", error);
      state.isComposing = false;
      setDownloadBusy(false);
      hideDownloadProgress();
      showDownloadError(append
        ? `Could not add the clip: ${error.message || error}. Switch off "Add a Drp clip" to download the exported version unchanged.`
        : `Could not save the video: ${error.message || error}.`);
    }
  }

  function cleanupExportAudio() {
    if (state.exportDest) {
      try { audio.analyser.disconnect(state.exportDest); } catch (e) { /* ignore */ }
      state.exportDest.stream.getTracks().forEach((t) => t.stop());
      state.exportDest = null;
    }
    if (state.exportStream) {
      state.exportStream.getTracks().forEach((t) => t.stop());
      state.exportStream = null;
    }
  }

  function updateExportProgress() {
    const pct = state.duration > 0 ? clamp(state.currentTime / state.duration, 0, 1) : 0;
    dom.exportBar.style.width = `${Math.round(pct * 100)}%`;
    dom.exportProgressText.textContent = `${Math.round(pct * 100)}%`;
    const elapsed = (performance.now() - state.exportStartedAt) / 1000;
    dom.recTime.textContent = formatTime(elapsed);
  }

  async function startExport() {
    if (state.isExporting) { stopExport(); return; }
    if (state.isFinalizing) { toast("The previous export is still finishing.", "info"); return; }
    if (!state.ready) { toast("Load a track or wait for the demo to finish rendering.", "info"); return; }
    if (state.sourceType === "demo" && !state.demoBuffer) { toast("The demo is still rendering.", "info"); return; }
    if (overlays && overlays.hasUnready()) { toast("Wait for your image or video overlays to finish loading.", "info"); return; }

    const fmt = recordingFormat();
    if (!fmt) { toast("Video recording is not supported in this browser.", "error"); return; }

    // Try background worker first, fall back to real-time if not supported.
    // The worker only implements the original six styles and cannot composite
    // media/text overlays, so any overlay forces the real-time path.
    const hasOverlays = !!(overlays && overlays.overlays.length);
    const useWorker = typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined' && WORKER_STYLES.has(state.style) && !hasOverlays;
    if (useWorker) {
      try {
        await startExportWorker(fmt);
        return;
      } catch (e) {
        console.warn('Worker export failed, falling back to real-time:', e);
        toast("Background render unavailable, using real-time export", "info");
      }
    }

    // Original real-time export
    await startExportRealtime(fmt);
  }

  async function startExportWorker(fmt) {
    ensureAudio();
    if (state.sourceType === "file") {
      if (!mediaEl.src) { toast("Load a track first.", "error"); return; }
      connectMediaSource();
    }

    pausePlayback();
    seekTo(0);
    state.exportFinalized = false;
    state.discardExport = false;
    state.exportDims = aspectSize(state.aspect);
    state.exportDuration = state.duration;

    // Prepare overlay data for worker
    const overlayData = overlays ? overlays.overlays.map(ov => ({
      id: ov.id,
      type: ov.type,
      url: ov.url,
      start: ov.start,
      end: ov.end,
      full: ov.full,
      x: ov.x,
      y: ov.y,
      scale: ov.scale,
      rotation: ov.rotation,
      opacity: ov.opacity,
      fit: ov.fit,
      visible: ov.visible,
      naturalW: ov.naturalW,
      naturalH: ov.naturalH,
      duration: ov.duration
    })) : [];

    // Get canvas size (using global aspectSize function)
    const size = aspectSize(state.aspect);

    // Create worker
    const worker = new Worker('src/export/render-worker.js');
    state.renderWorker = worker;

    // Prepare config
    const config = {
      width: size.w,
      height: size.h,
      duration: state.duration,
      overlays: overlayData,
      visualizerSettings: {
        style: state.style,
        theme: state.theme,
        intensity: state.intensity
      },
      mimeType: fmt.mime
    };

    // Handle worker messages
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        worker.terminate();
        reject(new Error('Worker timeout'));
      }, state.duration * 1000 * 2 + 30000); // 2x duration + 30s buffer

      worker.onmessage = (e) => {
        const { type, payload } = e.data;

        switch (type) {
          case 'ready':
            sendAudioToWorker(worker).then(() => {
              worker.postMessage({ type: 'start', payload: { startTime: 0, mimeType: fmt.mime } });
            }).catch(err => {
              console.error('Failed to send audio to worker:', err);
              worker.postMessage({ type: 'start', payload: { startTime: 0, mimeType: fmt.mime } });
            });
            break;

          case 'progress':
            console.log('Worker progress:', payload);
            updateWorkerExportProgress(payload);
            break;

          case 'complete':
            console.log('Worker complete');
            clearTimeout(timeout);
            handleWorkerExportComplete(payload.blob, fmt.ext);
            worker.terminate();
            state.renderWorker = null;
            resolve();
            break;

          case 'error':
            console.error('Worker error:', payload.error);
            clearTimeout(timeout);
            worker.terminate();
            state.renderWorker = null;
            reject(new Error(payload.error));
            break;
        }
      };

      worker.onerror = (err) => {
        console.error('Worker onerror:', err);
        clearTimeout(timeout);
        worker.terminate();
        state.renderWorker = null;
        reject(err);
      };

      // Initialize worker
      console.log('Initializing worker with config:', config);
      worker.postMessage({ type: 'init', payload: config });

      // Show UI
      state.isExporting = true;
      state.exportStartedAt = performance.now();
      document.body.classList.add("is-exporting");
      dom.recBadge.classList.remove("hidden");
      dom.recTime.textContent = "00:00";
      dom.exportOverlay.classList.remove("hidden");
      dom.exportProgressLabel.textContent = "Rendering in background";
      dom.exportBar.style.width = "0%";
      dom.exportProgressText.textContent = "0%";
      dom.exportBtn.classList.add("recording");
      dom.exportBtnLabel.textContent = "Cancel";
      dom.exportHint.textContent = "Background render — you can continue editing";
    });
  }

  async function sendAudioToWorker(worker) {
    // Send audio buffer to worker
    if (state.sourceType === "demo" && state.demoBuffer) {
      // Send demo buffer
      const buffer = state.demoBuffer;
      const channelData = [];
      for (let c = 0; c < buffer.numberOfChannels; c++) {
        channelData.push(buffer.getChannelData(c));
      }
      worker.postMessage({
        type: 'audio',
        payload: {
          sampleRate: buffer.sampleRate,
          length: buffer.length,
          numberOfChannels: buffer.numberOfChannels,
          channelData
        }
      }, channelData.map(d => d.buffer)); // Transfer ownership
      await new Promise(r => setTimeout(r, 10));
    } else if (state.sourceType === "file" && mediaEl.src) {
      // Decode uploaded file audio for worker
      try {
        const response = await fetch(mediaEl.src);
        const arrayBuffer = await response.arrayBuffer();
        const audioCtx = new AudioContext({ sampleRate: 48000 });
        const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer);

        const channelData = [];
        for (let c = 0; c < audioBuffer.numberOfChannels; c++) {
          channelData.push(audioBuffer.getChannelData(c));
        }
        worker.postMessage({
          type: 'audio',
          payload: {
            sampleRate: audioBuffer.sampleRate,
            length: audioBuffer.length,
            numberOfChannels: audioBuffer.numberOfChannels,
            channelData
          }
        }, channelData.map(d => d.buffer));

        await audioCtx.close();
      } catch (e) {
        console.warn('Failed to decode audio for worker, using mock:', e);
        // Worker will use mock features
      }
    }
  }

  function updateWorkerExportProgress(payload) {
    const pct = payload.progress || 0;
    dom.exportBar.style.width = `${Math.round(pct * 100)}%`;
    dom.exportProgressText.textContent = `${Math.round(pct * 100)}%`;
    dom.recTime.textContent = formatTime(payload.elapsed || 0);
  }

  async function handleWorkerExportComplete(blob, ext) {
    state.isExporting = false;
    document.body.classList.remove("is-exporting");
    dom.recBadge.classList.add("hidden");
    dom.exportBtn.classList.remove("recording");
    updateExportSupportUI();
    await handleExportBlob(blob, ext);
  }

  async function handleExportBlob(blob, ext) {
    if (state.discardExport) {
      state.discardExport = false;
      state.isFinalizing = false;
      dom.exportOverlay.classList.add("hidden");
      return;
    }

    if (!blob || !blob.size) {
      state.isFinalizing = false;
      dom.exportOverlay.classList.add("hidden");
      toast("No video data was captured. Try again.", "error");
      return;
    }

    state.isFinalizing = true;
    dom.exportBtn.disabled = true;
    const name = `${sanitizeName(state.trackTitle)}-${state.style}-${state.aspect.replace(":", "x")}.${ext}`;
    const shouldReencode = ext === "mp4" && !!(dom.hqToggle && dom.hqToggle.checked);

    if (!shouldReencode) {
      addResult(blob, name, ext);
      dom.exportOverlay.classList.add("hidden");
      state.isFinalizing = false;
      dom.exportBtn.disabled = false;
      updateExportSupportUI();
      toast(`Video ready — ${ext.toUpperCase()} (${formatBytes(blob.size)}). Export another version or download this one.`, "success");
      return;
    }

    dom.exportOverlay.classList.remove("hidden");
    dom.exportProgressLabel.textContent = "Post-processing (high quality)…";
    dom.exportBar.style.width = "0%";
    dom.exportProgressText.textContent = "0%";
    dom.exportHint.textContent = "Re-encoding with high-quality settings (this can take a moment)…";

    try {
      const hqBlob = await postProcessWithFFmpeg(blob, ext, name, (pct) => {
        dom.exportBar.style.width = `${Math.round(pct * 100)}%`;
        dom.exportProgressText.textContent = `${Math.round(pct * 100)}%`;
      });
      addResult(hqBlob, name, ext);
      dom.exportOverlay.classList.add("hidden");
      toast(`High-quality video ready — ${ext.toUpperCase()} (${formatBytes(hqBlob.size)}). Export another version or download this one.`, "success");
    } catch (e) {
      console.error("FFmpeg post-processing failed:", e);
      toast("High-quality encoding unavailable, keeping the original recording.", "warning");
      addResult(blob, name, ext);
      dom.exportOverlay.classList.add("hidden");
    } finally {
      state.isFinalizing = false;
      dom.exportBtn.disabled = false;
      updateExportSupportUI();
    }
  }

  async function startExportRealtime(fmt) {
    ensureAudio();
    if (state.sourceType === "file") {
      if (!mediaEl.src) { toast("Load a track first.", "error"); return; }
      connectMediaSource();
    }

    pausePlayback();
    seekTo(0);
    state.exportFinalized = false;
    state.discardExport = false;
    state.exportDims = aspectSize(state.aspect);
    state.exportDuration = state.duration;

    try {
      // Higher bitrate for better quality: 20 Mbps for 1080p equivalent at 30fps
      // Scale based on resolution
      const videoBitrate = (() => {
        const pixels = dom.canvas.width * dom.canvas.height;
        if (pixels >= 1920 * 1080) return 25000000;  // 25 Mbps for 1080p+
        if (pixels >= 1280 * 720) return 15000000;   // 15 Mbps for 720p
        return 10000000;                              // 10 Mbps for lower
      })();

      const canvasStream = dom.canvas.captureStream(60); // 60fps capture for smoother motion
      const dest = audio.ctx.createMediaStreamDestination();
      audio.analyser.connect(dest);
      dest.stream.getAudioTracks().forEach((track) => canvasStream.addTrack(track));
      state.exportStream = canvasStream;
      state.exportDest = dest;

      let recorder;
      try {
        recorder = new MediaRecorder(canvasStream, {
          mimeType: fmt.mime || undefined,
          videoBitsPerSecond: videoBitrate,
          audioBitsPerSecond: 256000 // Higher audio quality
        });
      } catch (e) {
        recorder = new MediaRecorder(canvasStream);
      }

      state.mediaRecorder = recorder;
      state.recordedChunks = [];
      state.recordExt = (recorder.mimeType || fmt.mime).indexOf("mp4") !== -1 ? "mp4" : "webm";

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) state.recordedChunks.push(event.data);
      };
      recorder.onerror = () => {
        toast("The recorder ran into an error. Try a shorter track or another browser.", "error");
        stopExport(true);
      };
      recorder.onstop = finalizeExport;

      state.isExporting = true;
      state.exportStartedAt = performance.now();
      document.body.classList.add("is-exporting");
      dom.recBadge.classList.remove("hidden");
      dom.recTime.textContent = "00:00";
      dom.exportOverlay.classList.remove("hidden");
      dom.exportProgressLabel.textContent = "Rendering video";
      dom.exportBar.style.width = "0%";
      dom.exportProgressText.textContent = "0%";
      dom.exportBtn.classList.add("recording");
      dom.exportBtnLabel.textContent = "Stop & save";
      dom.exportHint.textContent = "Recording in real time — keep this tab visible.";

      recorder.start(1000);
      await playPlayback();

      if (!state.isPlaying) {
        toast("Playback could not start, so the export was cancelled.", "error");
        state.discardExport = true;
        stopExport(true);
        return;
      }
      toast("Recording started. Keep this tab visible for smooth frames.", "info");
    } catch (e) {
      console.error(e);
      state.discardExport = true;
      if (state.isExporting) {
        stopExport(true);
      } else {
        cleanupExportAudio();
        document.body.classList.remove("is-exporting");
        dom.exportOverlay.classList.add("hidden");
        dom.recBadge.classList.add("hidden");
        dom.exportBtn.classList.remove("recording");
        updateExportSupportUI();
      }
      toast("Could not start the video export: " + e.message, "error");
    }
  }

  function stopExport(cancelled) {
    if (!state.isExporting) return;

    // Handle worker export cancellation
    if (state.renderWorker) {
      state.renderWorker.postMessage({ type: 'stop' });
      state.renderWorker.terminate();
      state.renderWorker = null;
      state.isExporting = false;
      state.isFinalizing = false;
      state.discardExport = true;
      document.body.classList.remove("is-exporting");
      dom.recBadge.classList.add("hidden");
      dom.exportOverlay.classList.add("hidden");
      dom.exportBtn.classList.remove("recording");
      updateExportSupportUI();
      if (cancelled) toast("Background render cancelled.", "info");
      return;
    }

    // Original real-time export cancellation
    state.isExporting = false;
    state.isFinalizing = true;
    document.body.classList.remove("is-exporting");
    dom.recBadge.classList.add("hidden");
    dom.exportBtn.classList.remove("recording");
    dom.exportBtn.disabled = true;
    dom.exportProgressLabel.textContent = "Finalizing video…";
    dom.exportBtnLabel.textContent = "Finishing…";
    pausePlayback();

    const recorder = state.mediaRecorder;
    if (recorder && recorder.state !== "inactive") {
      try { recorder.stop(); } catch (e) { finalizeExport(); }
    } else {
      finalizeExport();
    }

    state.currentTime = 0;
    if (state.sourceType === "file") {
      try { mediaEl.currentTime = 0; } catch (e) { /* ignore */ }
    }
    updateTimelineUI();
    if (overlays) overlays.onSeek();
    if (cancelled) toast("Export cancelled.", "info");
  }

  let ffmpegInstance = null;
  let ffmpegLoadPromise = null;
  let ffmpegProgressCallback = null;

  async function getFFmpeg() {
    if (ffmpegInstance) return ffmpegInstance;
    if (!ffmpegLoadPromise) {
      ffmpegLoadPromise = (async () => {
        const FFmpegClass = window.FFmpegWASM && window.FFmpegWASM.FFmpeg;
        const util = window.FFmpegUtil;
        if (!FFmpegClass || !util || typeof util.toBlobURL !== "function") {
          throw new Error("The video engine could not load. Check your connection and reload the page.");
        }
        const ffmpeg = new FFmpegClass();
        ffmpeg.on("progress", ({ progress }) => {
          if (ffmpegProgressCallback) ffmpegProgressCallback(clamp(progress, 0, 1));
        });
        const baseURL = "https://unpkg.com/@ffmpeg/core@0.12.6/dist/umd/";
        await ffmpeg.load({
          coreURL: await util.toBlobURL(`${baseURL}ffmpeg-core.js`, "text/javascript"),
          wasmURL: await util.toBlobURL(`${baseURL}ffmpeg-core.wasm`, "application/wasm")
        });
        ffmpegInstance = ffmpeg;
        return ffmpeg;
      })().catch((error) => {
        ffmpegLoadPromise = null;
        throw error;
      });
    }
    return ffmpegLoadPromise;
  }

  async function toFFmpegData(blob) {
    const util = window.FFmpegUtil;
    if (util && typeof util.fetchFile === "function") return util.fetchFile(blob);
    return new Uint8Array(await blob.arrayBuffer());
  }

  async function getClipBlob(clip) {
    if (clip.blob) return clip.blob;
    const response = await fetch(clip.src);
    if (!response.ok) {
      throw new Error(`Could not load ${clip.label} (${response.status}). Serve the app over a local web server.`);
    }
    const blob = await response.blob();
    if (!blob.size) throw new Error(`The ${clip.label} clip is empty.`);
    clip.blob = blob;
    return blob;
  }

  function evenSize(value) {
    return Math.max(2, Math.round((Number(value) || 2) / 2) * 2);
  }

  async function postProcessWithFFmpeg(blob, ext, originalName, onProgress) {
    // WebM is already usable as-is; re-encoding VP9 in wasm is very slow.
    if (ext !== "mp4") {
      if (onProgress) onProgress(1);
      return blob;
    }

    const ffmpeg = await getFFmpeg();
    const stamp = Date.now();
    const inputName = `input-${stamp}.mp4`;
    const outputName = `hq-${stamp}.mp4`;

    try {
      await ffmpeg.writeFile(inputName, await toFFmpegData(blob));
      ffmpegProgressCallback = (progress) => {
        if (onProgress) onProgress(progress);
      };
      const code = await ffmpeg.exec([
        "-i", inputName,
        "-c:v", "libx264",
        "-preset", "veryfast",
        "-crf", "20",
        "-profile:v", "high",
        "-level", "4.2",
        "-pix_fmt", "yuv420p",
        "-movflags", "+faststart",
        "-c:a", "aac",
        "-b:a", "192k",
        outputName
      ]);
      if (code !== 0) throw new Error(`ffmpeg exited with code ${code}`);
      const data = await ffmpeg.readFile(outputName);
      return new Blob([data], { type: "video/mp4" });
    } finally {
      ffmpegProgressCallback = null;
      try { await ffmpeg.deleteFile(inputName); } catch (e) { /* ignore */ }
      try { await ffmpeg.deleteFile(outputName); } catch (e) { /* ignore */ }
    }
  }

  function waitForVideoReady(video, src) {
    return new Promise((resolve, reject) => {
      let settled = false;
      const cleanup = () => {
        video.removeEventListener("loadedmetadata", onReady);
        video.removeEventListener("canplay", onReady);
        video.removeEventListener("error", onError);
      };
      const done = (fn, value) => {
        if (settled) return;
        settled = true;
        cleanup();
        fn(value);
      };
      const onReady = () => {
        if (video.readyState >= 1) done(resolve);
      };
      const onError = () => done(reject, new Error("Could not load a video for the final file."));
      video.addEventListener("loadedmetadata", onReady);
      video.addEventListener("canplay", onReady);
      video.addEventListener("error", onError);
      video.src = src;
      video.load();
    });
  }

  function playVideoRange(video, start, end) {
    return new Promise((resolve, reject) => {
      const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : end;
      const from = clamp(start, 0, Math.max(0, duration - 0.01));
      const to = clamp(end, from + 0.01, duration);
      let raf = 0;
      let settled = false;

      const cleanup = () => {
        video.removeEventListener("error", onError);
        if (raf) cancelAnimationFrame(raf);
      };
      const finish = (error) => {
        if (settled) return;
        settled = true;
        cleanup();
        if (error) reject(error);
        else resolve();
      };
      const onError = () => finish(new Error("Video playback failed while adding the clip."));
      const startPlayback = () => {
        video.play().then(() => {
          const tick = () => {
            if (settled) return;
            if (video.ended || video.currentTime >= to - 0.02) {
              video.pause();
              finish();
              return;
            }
            raf = requestAnimationFrame(tick);
          };
          raf = requestAnimationFrame(tick);
        }).catch((error) => finish(error));
      };

      video.addEventListener("error", onError);
      if (Math.abs(video.currentTime - from) < 0.03) {
        startPlayback();
      } else {
        video.addEventListener("seeked", startPlayback, { once: true });
        try { video.currentTime = from; } catch (error) { finish(error); }
      }
    });
  }

  async function composeWithClipRealtime(result, clip, position, between, format, onProgress) {
    ensureAudio();
    if (!audio.ctx) throw new Error("Audio is not ready for the final recording.");

    const width = evenSize(result.width || 1280);
    const height = evenSize(result.height || 720);

    const host = document.createElement("div");
    host.className = "composition-host";
    host.setAttribute("aria-hidden", "true");

    const mainVideo = document.createElement("video");
    mainVideo.playsInline = true;
    mainVideo.preload = "auto";
    const clipVideo = document.createElement("video");
    clipVideo.playsInline = true;
    clipVideo.preload = "auto";
    host.append(mainVideo, clipVideo);
    document.body.appendChild(host);

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    canvas.className = "download-preview-canvas";
    const context2d = canvas.getContext("2d");
    dom.downloadPreviewWrap.textContent = "";
    dom.downloadPreviewWrap.appendChild(canvas);
    dom.downloadPreviewWrap.classList.remove("hidden");

    let mainSource = null;
    let clipSource = null;
    let destination = null;
    let stream = null;
    let recorder = null;
    let drawRaf = 0;
    let progressTimer = 0;
    let drawActive = true;
    let activeVideo = mainVideo;

    const drawFrame = () => {
      if (!drawActive) return;
      context2d.fillStyle = "#000";
      context2d.fillRect(0, 0, width, height);
      if (activeVideo.readyState >= 2) {
        const videoWidth = activeVideo.videoWidth || width;
        const videoHeight = activeVideo.videoHeight || height;
        const scale = Math.min(width / videoWidth, height / videoHeight);
        const drawWidth = videoWidth * scale;
        const drawHeight = videoHeight * scale;
        context2d.drawImage(
          activeVideo,
          (width - drawWidth) / 2,
          (height - drawHeight) / 2,
          drawWidth,
          drawHeight
        );
      }
      drawRaf = requestAnimationFrame(drawFrame);
    };

    try {
      onProgress("Preparing the clip…", 4);
      await Promise.all([
        waitForVideoReady(mainVideo, result.url),
        waitForVideoReady(clipVideo, clip.src)
      ]);

      const mainDuration = Number.isFinite(mainVideo.duration) && mainVideo.duration > 0
        ? mainVideo.duration
        : (result.duration || 1);
      const clipDuration = Number.isFinite(clipVideo.duration) && clipVideo.duration > 0
        ? clipVideo.duration
        : clip.duration;
      const cut = clamp(Number(between) || 0, 0.25, Math.max(0.25, mainDuration - 0.25));
      const totalDuration = Math.max(1, mainDuration + clipDuration);

      mainSource = audio.ctx.createMediaElementSource(mainVideo);
      clipSource = audio.ctx.createMediaElementSource(clipVideo);
      destination = audio.ctx.createMediaStreamDestination();
      mainSource.connect(destination);
      clipSource.connect(destination);

      stream = canvas.captureStream(30);
      destination.stream.getAudioTracks().forEach((track) => stream.addTrack(track));

      const mime = format && format.mime ? format.mime : "";
      try {
        recorder = new MediaRecorder(stream, {
          mimeType: mime || undefined,
          videoBitsPerSecond: 15000000,
          audioBitsPerSecond: 192000
        });
      } catch (e) {
        recorder = new MediaRecorder(stream);
      }

      const chunks = [];
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size) chunks.push(event.data);
      };
      const stopped = new Promise((resolve, reject) => {
        recorder.onstop = resolve;
        recorder.onerror = () => reject(new Error("The browser recorder failed while adding the clip."));
      });

      drawFrame();
      recorder.start(1000);
      await new Promise((resolve) => setTimeout(resolve, 120));

      const startedAt = performance.now();
      progressTimer = setInterval(() => {
        const elapsed = (performance.now() - startedAt) / 1000;
        onProgress("Recording the final video…", 5 + Math.min(1, elapsed / totalDuration) * 90);
      }, 250);

      if (position === "start") {
        activeVideo = clipVideo;
        await playVideoRange(clipVideo, 0, clipDuration);
        activeVideo = mainVideo;
        await playVideoRange(mainVideo, 0, mainDuration);
      } else if (position === "between") {
        activeVideo = mainVideo;
        await playVideoRange(mainVideo, 0, cut);
        activeVideo = clipVideo;
        await playVideoRange(clipVideo, 0, clipDuration);
        activeVideo = mainVideo;
        await playVideoRange(mainVideo, cut, mainDuration);
      } else {
        activeVideo = mainVideo;
        await playVideoRange(mainVideo, 0, mainDuration);
        activeVideo = clipVideo;
        await playVideoRange(clipVideo, 0, clipDuration);
      }

      clearInterval(progressTimer);
      progressTimer = 0;
      onProgress("Finishing the file…", 98);
      await new Promise((resolve) => setTimeout(resolve, 180));
      recorder.stop();
      await stopped;
      drawActive = false;
      cancelAnimationFrame(drawRaf);

      const finalMime = recorder.mimeType || mime || "video/webm";
      const ext = finalMime.indexOf("mp4") !== -1 ? "mp4" : "webm";
      return { blob: new Blob(chunks, { type: finalMime }), ext };
    } finally {
      drawActive = false;
      if (drawRaf) cancelAnimationFrame(drawRaf);
      if (progressTimer) clearInterval(progressTimer);
      if (recorder && recorder.state !== "inactive") {
        try { recorder.stop(); } catch (e) { /* ignore */ }
      }
      if (mainSource) { try { mainSource.disconnect(); } catch (e) { /* ignore */ } }
      if (clipSource) { try { clipSource.disconnect(); } catch (e) { /* ignore */ } }
      if (destination) destination.stream.getTracks().forEach((track) => track.stop());
      if (stream) stream.getTracks().forEach((track) => track.stop());
      mainVideo.pause();
      clipVideo.pause();
      mainVideo.removeAttribute("src");
      clipVideo.removeAttribute("src");
      mainVideo.load();
      clipVideo.load();
      host.remove();
      canvas.remove();
      dom.downloadPreviewWrap.classList.add("hidden");
    }
  }

  async function composeWithClip(result, clip, position, between, onProgress) {
    const format = recordingFormat();
    return composeWithClipRealtime(result, clip, position, between, format, onProgress);
  }

  async function finalizeExport() {
    if (state.exportFinalized) return;
    state.exportFinalized = true;
    const discard = state.discardExport;
    state.discardExport = false;
    const recorder = state.mediaRecorder;
    const chunks = state.recordedChunks;
    const mime = (recorder && recorder.mimeType) || (recordingFormat() || {}).mime || "video/webm";
    const ext = mime.indexOf("mp4") !== -1 ? "mp4" : "webm";
    state.mediaRecorder = null;
    state.recordedChunks = [];
    cleanupExportAudio();
    dom.recBadge.classList.add("hidden");
    dom.exportBtn.classList.remove("recording");
    updateExportSupportUI();

    if (discard) {
      state.isFinalizing = false;
      dom.exportOverlay.classList.add("hidden");
      return;
    }

    if (!chunks || !chunks.length) {
      state.isFinalizing = false;
      dom.exportOverlay.classList.add("hidden");
      toast("No video data was captured. Try again with the tab visible.", "error");
      return;
    }

    const blob = new Blob(chunks, { type: mime });
    await handleExportBlob(blob, ext);
  }

  /* ---------- UI events ---------- */

  function toggleFullscreen() {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else if (dom.stageFrame.requestFullscreen) {
      dom.stageFrame.requestFullscreen().catch(() => toast("Fullscreen is not available here.", "info"));
    }
  }

  function togglePreviewMode() {
    const enabled = !state.isPreviewMode;
    state.isPreviewMode = enabled;
    document.body.classList.toggle("preview-mode", enabled);
    dom.modeToggle.setAttribute("aria-pressed", String(enabled));
    dom.modeToggle.setAttribute("aria-label", enabled ? "Switch to edit mode" : "Switch to preview mode");
    dom.modeToggle.title = enabled ? "Edit mode (P)" : "Preview mode (P)";

    if (enabled) {
      // Enter preview: pause playback, seek to start, hide overlay edit layer
      if (state.isPlaying) pausePlayback();
      seekTo(0);
      if (overlays) overlays.updateEditLayer();
      toast("Preview mode — press P to return to editor", "info");
    } else {
      toast("Edit mode", "info");
    }
  }

  // Keyboard shortcut for preview mode
  const originalKeydown = window.onkeydown;
  window.addEventListener("keydown", (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const tag = (event.target.tagName || "").toLowerCase();
    if (tag === "input" || tag === "textarea" || tag === "select" || event.target.isContentEditable) return;
    if (event.key === "p" || event.key === "P") {
      event.preventDefault();
      togglePreviewMode();
    }
  });

  dom.playBtn.addEventListener("click", togglePlayback);
  dom.stagePlayBtn.addEventListener("click", (event) => {
    event.stopPropagation();
    togglePlayback();
  });
  dom.stageFrame.addEventListener("click", (event) => {
    if (event.target.closest("button")) return;
    if (event.target.closest("#overlayEditLayer")) return;
    if (overlays && overlays.consumeStageClick()) return;
    togglePlayback();
  });

  dom.seek.addEventListener("input", () => {
    seekTo(parseFloat(dom.seek.value));
  });

  dom.volume.addEventListener("input", () => {
    state.volume = clamp(parseFloat(dom.volume.value), 0, 1);
    if (state.volume > 0) state.muted = false;
    updateVolumeUI();
    saveSettings();
  });

  dom.muteBtn.addEventListener("click", () => {
    state.muted = !state.muted;
    updateVolumeUI();
    saveSettings();
  });

  dom.fullscreenBtn.addEventListener("click", toggleFullscreen);

  dom.modeToggle.addEventListener("click", togglePreviewMode);

  // Card toggle (collapse/expand)
  dom.sidebar.addEventListener("click", (event) => {
    const toggle = event.target.closest(".card-toggle");
    if (!toggle) return;
    const card = toggle.closest(".card");
    if (!card) return;
    card.classList.toggle("collapsed");
    toggle.setAttribute("aria-label", card.classList.contains("collapsed") ? "Expand" : "Collapse");
  });

  // Card drag to reorder
  let draggedCard = null;
  let dragOverCard = null;
  let lastInsertIndex = -1;

  dom.sidebar.addEventListener("mousedown", (event) => {
    const dragHandle = event.target.closest(".card-drag");
    if (!dragHandle) return;
    event.preventDefault();
    const card = dragHandle.closest(".card");
    if (!card) return;

    draggedCard = card;
    card.classList.add("dragging");

    // Track original position of dragged card
    const allCards = Array.from(dom.sidebar.children);
    const originalIndex = allCards.indexOf(draggedCard);
    let lastInsertIndex = -1;

    let onMouseMove = (e) => {
        if (!draggedCard) return;

        // Get all non-dragging cards
        const cards = Array.from(dom.sidebar.querySelectorAll(".card:not(.dragging)"));

      // Find the card directly under the mouse cursor (with generous padding)
      let target = null;
      for (const c of cards) {
        const rect = c.getBoundingClientRect();
        // Generous padding to bridge gaps between cards
        if (e.clientY >= rect.top - 12 && e.clientY <= rect.bottom + 12) {
          target = c;
          break;
        }
      }

      // Determine desired insert index
      let insertIndex = -1;
      let insertBefore = null;

      if (target) {
        const rect = target.getBoundingClientRect();
        const midY = rect.top + rect.height / 2;
        const targetIndex = cards.indexOf(target);
        if (e.clientY < midY) {
          insertIndex = targetIndex;
          insertBefore = target;
        } else {
          insertIndex = targetIndex + 1;
          insertBefore = target.nextSibling;
        }
      } else if (cards.length > 0) {
        // Not over any card - check top/bottom/gaps
        const firstRect = cards[0].getBoundingClientRect();
        const lastRect = cards[cards.length - 1].getBoundingClientRect();

        if (e.clientY < firstRect.top - 12) {
          insertIndex = 0;
          insertBefore = cards[0];
        } else if (e.clientY > lastRect.bottom + 12) {
          insertIndex = cards.length;
          insertBefore = null;
        } else {
          // In a gap between cards - find which gap
          for (let i = 0; i < cards.length - 1; i++) {
            const rect1 = cards[i].getBoundingClientRect();
            const rect2 = cards[i + 1].getBoundingClientRect();
            const gapTop = rect1.bottom - 12;
            const gapBottom = rect2.top + 12;
            if (e.clientY >= gapTop && e.clientY <= gapBottom) {
              insertIndex = i + 1;
              insertBefore = cards[i + 1];
              break;
            }
          }
        }
      }

      // Only update DOM if insert position changed AND it's different from original position
      if (insertIndex !== -1 && insertIndex !== lastInsertIndex && insertIndex !== originalIndex) {
        lastInsertIndex = insertIndex;

        // Clear previous drag-over
        if (dragOverCard) dragOverCard.classList.remove("drag-over");
        dragOverCard = target || null;
        if (target) target.classList.add("drag-over");

        // Remove dragged card from current position
        if (draggedCard.parentNode) {
          draggedCard.parentNode.removeChild(draggedCard);
        }

        // Insert at new position
        if (insertBefore) {
          dom.sidebar.insertBefore(draggedCard, insertBefore);
        } else {
          dom.sidebar.appendChild(draggedCard);
        }
      }
    };

    const onMouseUp = () => {
      if (!draggedCard) return;
      draggedCard.classList.remove("dragging");
      if (dragOverCard) dragOverCard.classList.remove("drag-over");
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("mouseup", onMouseUp);
      draggedCard = null;
      dragOverCard = null;
      lastInsertIndex = -1;
      saveSettings(); // Persist order
    };

    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("mouseup", onMouseUp);
  });

  dom.dropzone.addEventListener("click", () => dom.fileInput.click());
  dom.dropzone.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      dom.fileInput.click();
    }
  });
  dom.replaceBtn.addEventListener("click", () => dom.fileInput.click());
  dom.fileInput.addEventListener("change", () => handleFiles(dom.fileInput.files));

  ["dragenter", "dragover"].forEach((type) => {
    dom.dropzone.addEventListener(type, (event) => {
      event.preventDefault();
      dom.dropzone.classList.add("dragover");
    });
  });
  ["dragleave", "drop"].forEach((type) => {
    dom.dropzone.addEventListener(type, (event) => {
      event.preventDefault();
      dom.dropzone.classList.remove("dragover");
    });
  });

  function hasFiles(event) {
    return event.dataTransfer && Array.from(event.dataTransfer.types || []).indexOf("Files") !== -1;
  }

  let dragDepth = 0;
  window.addEventListener("dragenter", (event) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    dragDepth++;
    dom.dropOverlay.classList.remove("hidden");
  });
  window.addEventListener("dragover", (event) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
  });
  window.addEventListener("dragleave", (event) => {
    if (!hasFiles(event)) return;
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) dom.dropOverlay.classList.add("hidden");
  });
  window.addEventListener("drop", (event) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    dragDepth = 0;
    dom.dropOverlay.classList.add("hidden");
    if (event.dataTransfer.files && event.dataTransfer.files.length) {
      handleFiles(event.dataTransfer.files);
    }
  });

  dom.styleGrid.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-style]");
    if (!btn) return;
    applyStyle(btn.dataset.style);
  });

  if (dom.genreRow) {
    dom.genreRow.addEventListener("click", (event) => {
      const chip = event.target.closest("[data-genre]");
      if (!chip) return;
      setGenreFilter(chip.dataset.genre);
    });
  }

  dom.themeRow.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-theme]");
    if (!btn) return;
    applyTheme(btn.dataset.theme);
  });

  dom.intensity.addEventListener("input", () => {
    applyIntensity(parseFloat(dom.intensity.value));
  });

  dom.aspectGroup.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-aspect]");
    if (!btn || state.isExporting) return;
    applyAspect(btn.dataset.aspect);
  });

  dom.demoBtn.addEventListener("click", () => switchToDemo(false));
  dom.exportBtn.addEventListener("click", () => {
    if (state.isExporting) stopExport(false);
    else startExport();
  });
  dom.resultList.addEventListener("click", (event) => {
    const button = event.target.closest("[data-action]");
    const item = event.target.closest("[data-result-id]");
    if (!button || !item) return;
    if (button.dataset.action === "download") openDownloadModal(item.dataset.resultId);
    else if (button.dataset.action === "remove") removeResult(item.dataset.resultId);
  });
  dom.clearResultsBtn.addEventListener("click", clearResults);

  dom.downloadClose.addEventListener("click", () => closeDownloadModal(false));
  dom.downloadCancel.addEventListener("click", () => closeDownloadModal(false));
  dom.downloadModal.querySelector('[data-close="download"]').addEventListener("click", () => closeDownloadModal(false));
  dom.downloadConfirm.addEventListener("click", handleDownloadConfirm);
  dom.downloadName.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    handleDownloadConfirm();
  });
  dom.appendToggle.addEventListener("change", () => setAppendEnabled(dom.appendToggle.checked));
  dom.clipPicker.addEventListener("change", () => {
    updateClipSelection();
    updateAppendHint();
  });
  dom.appendPosition.addEventListener("click", (event) => {
    const button = event.target.closest("[data-pos]");
    if (!button) return;
    setAppendPosition(button.dataset.pos);
  });
  dom.betweenSlider.addEventListener("input", updateBetweenUI);
  window.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (dom.downloadModal.classList.contains("hidden")) return;
    event.preventDefault();
    closeDownloadModal(false);
  });

  window.addEventListener("keydown", (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const tag = (event.target.tagName || "").toLowerCase();
    if (tag === "input" || tag === "textarea" || tag === "select" || event.target.isContentEditable) return;
    if (event.code === "Space") {
      if (event.target.closest("button, a")) return;
      event.preventDefault();
      togglePlayback();
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      seekTo(state.currentTime + 5);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      seekTo(state.currentTime - 5);
    } else if (event.key === "f" || event.key === "F") {
      toggleFullscreen();
    } else if (/^[1-6]$/.test(event.key)) {
      applyStyle(["aurora", "spectrum", "particles", "orbit", "warp", "retro"][Number(event.key) - 1]);
    } else if (event.key === "[" || event.key === "]") {
      const names = Object.keys(STYLE_NAMES);
      const idx = names.indexOf(state.style);
      const next = (idx + (event.key === "]" ? 1 : -1) + names.length) % names.length;
      applyStyle(names[next]);
    }
  });

  document.addEventListener("fullscreenchange", () => {
    dom.fullscreenBtn.setAttribute("aria-label", document.fullscreenElement ? "Exit fullscreen" : "Fullscreen");
  });

  /* ---------- boot ---------- */

  function init() {
    loadSettings();
    applyTheme(state.theme, true);
    applyStyle(state.style, true);
    setGenreFilter("all");
    applyIntensity(state.intensity, true);
    applyAspect(state.aspect, true);
    updateVolumeUI();
    updatePlayUI();
    updateTimelineUI();
    updateTrackUI();
    updateExportSupportUI();
    dom.seek.disabled = true;
    mediaEl.volume = 1;

    const yearEl = $("copyrightYear");
    if (yearEl) yearEl.textContent = String(new Date().getFullYear());

    overlays = new window.DrpOverlays.OverlayManager({
      canvas: dom.canvas,
      stageFrame: dom.stageFrame,
      getTime: () => state.currentTime,
      getDuration: () => state.duration,
      seekTo: (time) => seekTo(time),
      isPlaying: () => state.isPlaying,
      isExporting: () => state.isExporting,
      toast: (message, type) => toast(message, type)
    });

    initDemo();
    requestAnimationFrame(frame);
  }

  init();
})();
