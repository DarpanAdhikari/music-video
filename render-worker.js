/* ============================================================
   Drp — Background Render Worker
   Uses OffscreenCanvas + MediaRecorder for non-blocking exports
   Includes full visualizer logic for background rendering
   ============================================================ */

// ===== THEMES (copied from visualizer.js) =====
const THEMES = {
  sunset: { name: "Sunset", colors: ["#ff7a59", "#ff4d6a", "#d94077", "#9b3080"] },
  ocean: { name: "Ocean", colors: ["#00d4ff", "#00b4d8", "#0077b6", "#023e8a"] },
  neon: { name: "Neon", colors: ["#ff00ff", "#00ffff", "#ffff00", "#ff6600"] },
  ember: { name: "Ember", colors: ["#ff6b35", "#f7931e", "#ffcc00", "#fff"] },
  mono: { name: "Mono", colors: ["#ffffff", "#cccccc", "#999999", "#666666"] }
};

const STYLE_NAMES = { aurora: "Aurora", spectrum: "Spectrum", particles: "Particles", orbit: "Orbit", warp: "Warp", retro: "Retro" };

// ===== VISUALIZER CLASS (adapted for worker) =====
class WorkerVisualizer {
  constructor(canvas, width, height) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.width = width;
    this.height = height;
    this.style = "aurora";
    this.theme = "sunset";
    this.intensity = 1;
    this.time = 0;

    // Animation state
    this.phase = 0;
    this.beatFlash = 0;
    this.particles = [];
    this.rings = [];
    this.waves = [];
    this.orbits = [];
    this.warpPoints = [];
    this.retroBars = [];

    this.initParticles();
    this.initRings();
    this.initWaves();
    this.initOrbits();
    this.initWarp();
    this.initRetro();
  }

  setStyle(name) { this.style = name; }
  setTheme(name) { this.theme = name; }
  setIntensity(v) { this.intensity = v; }

  resize(w, h) { this.width = w; this.height = h; this.canvas.width = w; this.canvas.height = h; }

  initParticles() {
    this.particles = [];
    for (let i = 0; i < 120; i++) {
      this.particles.push({
        x: Math.random() * this.width,
        y: Math.random() * this.height,
        vx: (Math.random() - 0.5) * 0.5,
        vy: (Math.random() - 0.5) * 0.5,
        size: Math.random() * 3 + 1,
        hue: Math.random() * 360,
        life: Math.random()
      });
    }
  }

  initRings() {
    this.rings = [];
    for (let i = 0; i < 12; i++) {
      this.rings.push({ radius: 0, maxRadius: 0, alpha: 0, color: 0, delay: 0 });
    }
  }

  initWaves() {
    this.waves = [];
    for (let i = 0; i < 6; i++) {
      this.waves.push({ offset: Math.random() * Math.PI * 2, amplitude: 1, frequency: 0.01 + Math.random() * 0.02 });
    }
  }

  initOrbits() {
    this.orbits = [];
    for (let i = 0; i < 8; i++) {
      this.orbits.push({
        angle: Math.random() * Math.PI * 2,
        radius: 50 + Math.random() * 200,
        speed: 0.005 + Math.random() * 0.02,
        size: 3 + Math.random() * 6,
        hue: Math.random() * 360,
        trail: []
      });
    }
  }

  initWarp() {
    this.warpPoints = [];
    const gridSize = 20;
    for (let x = 0; x <= gridSize; x++) {
      for (let y = 0; y <= gridSize; y++) {
        this.warpPoints.push({
          x: (x / gridSize) * this.width,
          y: (y / gridSize) * this.height,
          ox: (x / gridSize) * this.width,
          oy: (y / gridSize) * this.height,
          vx: 0, vy: 0
        });
      }
    }
  }

  initRetro() {
    this.retroBars = [];
    for (let i = 0; i < 64; i++) {
      this.retroBars.push({ height: 0, targetHeight: 0, color: 0 });
    }
  }

  getThemeColors() {
    return THEMES[this.theme]?.colors || THEMES.sunset.colors;
  }

  draw(features, dt) {
    this.time += dt;
    this.phase += dt * 0.5;

    const colors = this.getThemeColors();
    const cx = this.width / 2;
    const cy = this.height / 2;
    const maxDim = Math.max(this.width, this.height);

    // Clear
    this.ctx.fillStyle = "#05040a";
    this.ctx.fillRect(0, 0, this.width, this.height);

    // Beat flash
    if (features.beat) this.beatFlash = 1;
    this.beatFlash *= 0.85;
    if (this.beatFlash > 0.01) {
      this.ctx.fillStyle = `rgba(255,255,255,${this.beatFlash * 0.15})`;
      this.ctx.fillRect(0, 0, this.width, this.height);
    }

    // Dispatch to style
    switch (this.style) {
      case "aurora": this.drawAurora(features, colors, cx, cy, maxDim); break;
      case "spectrum": this.drawSpectrum(features, colors, cx, cy); break;
      case "particles": this.drawParticles(features, colors, cx, cy); break;
      case "orbit": this.drawOrbit(features, colors, cx, cy); break;
      case "warp": this.drawWarp(features, colors, cx, cy); break;
      case "retro": this.drawRetro(features, colors); break;
    }
  }

  drawAurora(features, colors, cx, cy, maxDim) {
    const bands = [features.bass, features.low, features.mid, features.high];
    const intensity = this.intensity;

    for (let i = 0; i < 4; i++) {
      const band = bands[i];
      const color = colors[i % colors.length];
      const radius = maxDim * 0.35 * (0.4 + band * 0.8 * intensity);
      const alpha = 0.08 + band * 0.25 * intensity;

      this.ctx.save();
      this.ctx.globalCompositeOperation = "screen";
      this.ctx.translate(cx, cy);
      this.ctx.rotate(this.phase * (0.5 + i * 0.2));

      const gradient = this.ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
      gradient.addColorStop(0, this.hexToRgba(color, alpha * 3));
      gradient.addColorStop(0.5, this.hexToRgba(color, alpha));
      gradient.addColorStop(1, this.hexToRgba(color, 0));

      this.ctx.fillStyle = gradient;
      this.ctx.beginPath();
      this.ctx.ellipse(0, 0, radius, radius * 0.6, 0, 0, Math.PI * 2);
      this.ctx.fill();
      this.ctx.restore();
    }

    // Silk ribbons
    this.ctx.globalCompositeOperation = "screen";
    for (let r = 0; r < 6; r++) {
      const color = colors[r % colors.length];
      this.ctx.strokeStyle = this.hexToRgba(color, 0.15 * intensity);
      this.ctx.lineWidth = 2 * intensity;
      this.ctx.beginPath();
      for (let x = -this.width; x < this.width * 2; x += 10) {
        const y = Math.sin(x * 0.01 + this.phase + r) * 80 * intensity * (0.5 + features.mid) + cy;
        if (x === -this.width) this.ctx.moveTo(x, y);
        else this.ctx.lineTo(x, y);
      }
      this.ctx.stroke();
    }
  }

  drawSpectrum(features, colors, cx, cy) {
    const spectrum = features.spectrum || new Float32Array(128).fill(0.3);
    const barCount = Math.min(128, spectrum.length);
    const barWidth = this.width / barCount;
    const intensity = this.intensity;

    for (let i = 0; i < barCount; i++) {
      const val = spectrum[i] || 0;
      const h = val * this.height * 0.6 * intensity;
      const x = i * barWidth;
      const y = this.height - h;
      const color = colors[i % colors.length];

      const gradient = this.ctx.createLinearGradient(0, this.height, 0, y);
      gradient.addColorStop(0, this.hexToRgba(color, 0.9));
      gradient.addColorStop(1, this.hexToRgba(color, 0.2));
      this.ctx.fillStyle = gradient;
      this.ctx.fillRect(x, y, barWidth * 0.8, h);

      // Mirror top
      this.ctx.fillRect(x, 0, barWidth * 0.8, h);
    }
  }

  drawParticles(features, colors, cx, cy) {
    const intensity = this.intensity;
    const bass = features.bass;

    this.ctx.globalCompositeOperation = "screen";

    this.particles.forEach(p => {
      // Update
      const force = bass * 2 * intensity;
      p.vx += (Math.random() - 0.5) * force * 0.1;
      p.vy += (Math.random() - 0.5) * force * 0.1;
      p.vx *= 0.98;
      p.vy *= 0.98;
      p.x += p.vx;
      p.y += p.vy;

      // Wrap
      if (p.x < 0) p.x = this.width;
      if (p.x > this.width) p.x = 0;
      if (p.y < 0) p.y = this.height;
      if (p.y > this.height) p.y = 0;

      // Draw
      const alpha = 0.3 + p.life * 0.5;
      this.ctx.fillStyle = this.hexToRgba(colors[Math.floor(p.hue / 90) % colors.length], alpha);
      this.ctx.beginPath();
      this.ctx.arc(p.x, p.y, p.size * (0.5 + bass * intensity), 0, Math.PI * 2);
      this.ctx.fill();
    });

    // Connections
    this.ctx.strokeStyle = this.hexToRgba(colors[0], 0.05 * intensity);
    this.ctx.lineWidth = 1;
    for (let i = 0; i < this.particles.length; i += 4) {
      for (let j = i + 1; j < this.particles.length && j < i + 10; j += 3) {
        const dx = this.particles[i].x - this.particles[j].x;
        const dy = this.particles[i].y - this.particles[j].y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 120) {
          this.ctx.beginPath();
          this.ctx.moveTo(this.particles[i].x, this.particles[i].y);
          this.ctx.lineTo(this.particles[j].x, this.particles[j].y);
          this.ctx.stroke();
        }
      }
    }
  }

  drawOrbit(features, colors, cx, cy) {
    const intensity = this.intensity;
    const bass = features.bass;

    this.ctx.globalCompositeOperation = "screen";

    this.orbits.forEach((o, i) => {
      o.angle += o.speed * (1 + bass * 3) * intensity;
      const x = cx + Math.cos(o.angle) * o.radius;
      const y = cy + Math.sin(o.angle) * o.radius;

      o.trail.push({ x, y, alpha: 1 });
      if (o.trail.length > 30) o.trail.shift();

      // Draw trail
      o.trail.forEach((t, idx) => {
        const a = (idx / o.trail.length) * 0.3 * intensity;
        this.ctx.fillStyle = this.hexToRgba(colors[i % colors.length], a);
        this.ctx.beginPath();
        this.ctx.arc(t.x, t.y, o.size * (idx / o.trail.length) * (0.5 + bass), 0, Math.PI * 2);
        this.ctx.fill();
      });

      // Core
      this.ctx.fillStyle = this.hexToRgba(colors[i % colors.length], 0.9);
      this.ctx.beginPath();
      this.ctx.arc(x, y, o.size * (1 + bass * intensity), 0, Math.PI * 2);
      this.ctx.fill();
    });

    // Central pulse
    const pulse = 50 + bass * 100 * intensity;
    this.ctx.strokeStyle = this.hexToRgba(colors[0], 0.4);
    this.ctx.lineWidth = 3;
    this.ctx.beginPath();
    this.ctx.arc(cx, cy, pulse, 0, Math.PI * 2);
    this.ctx.stroke();
  }

  drawWarp(features, colors, cx, cy) {
    const intensity = this.intensity;
    const bass = features.bass;
    const mid = features.mid;

    this.ctx.globalCompositeOperation = "screen";

    this.warpPoints.forEach(p => {
      const dx = p.ox - cx;
      const dy = p.oy - cy;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const angle = Math.atan2(dy, dx);

      const force = (bass * 200 + mid * 100) * intensity * Math.exp(-dist / 300);
      const fx = Math.cos(angle) * force;
      const fy = Math.sin(angle) * force;

      p.vx = p.vx * 0.9 + fx * 0.1;
      p.vy = p.vy * 0.9 + fy * 0.1;
      p.x = p.ox + p.vx;
      p.y = p.oy + p.vy;
    });

    // Draw grid lines
    const gridSize = 20;
    this.ctx.strokeStyle = this.hexToRgba(colors[0], 0.1 * intensity);
    this.ctx.lineWidth = 1;

    // Horizontal lines
    for (let y = 0; y <= gridSize; y++) {
      this.ctx.beginPath();
      for (let x = 0; x <= gridSize; x++) {
        const p = this.warpPoints[y * (gridSize + 1) + x];
        if (x === 0) this.ctx.moveTo(p.x, p.y);
        else this.ctx.lineTo(p.x, p.y);
      }
      this.ctx.stroke();
    }

    // Vertical lines
    for (let x = 0; x <= gridSize; x++) {
      this.ctx.beginPath();
      for (let y = 0; y <= gridSize; y++) {
        const p = this.warpPoints[y * (gridSize + 1) + x];
        if (y === 0) this.ctx.moveTo(p.x, p.y);
        else this.ctx.lineTo(p.x, p.y);
      }
      this.ctx.stroke();
    }
  }

  drawRetro(features, colors) {
    const intensity = this.intensity;
    const spectrum = features.spectrum || new Float32Array(64).fill(0.3);
    const barCount = this.retroBars.length;
    const barWidth = this.width / barCount;

    this.ctx.globalCompositeOperation = "source-over";

    this.retroBars.forEach((bar, i) => {
      const val = spectrum[i] || 0;
      bar.targetHeight = val * this.height * 0.8 * intensity;
      bar.height += (bar.targetHeight - bar.height) * 0.3;
      bar.color = colors[i % colors.length];

      const x = i * barWidth;
      const y = this.height - bar.height;

      // Gradient
      const gradient = this.ctx.createLinearGradient(0, this.height, 0, y);
      gradient.addColorStop(0, this.hexToRgba(bar.color, 1));
      gradient.addColorStop(0.5, this.hexToRgba(bar.color, 0.6));
      gradient.addColorStop(1, this.hexToRgba(bar.color, 0.1));
      this.ctx.fillStyle = gradient;
      this.ctx.fillRect(x + 1, y, barWidth - 2, bar.height);

      // Mirror
      this.ctx.fillRect(x + 1, 0, barWidth - 2, bar.height);
    });

    // Scanlines
    this.ctx.strokeStyle = "rgba(255,255,255,0.03)";
    this.ctx.lineWidth = 1;
    for (let y = 0; y < this.height; y += 4) {
      this.ctx.beginPath();
      this.ctx.moveTo(0, y + (this.time * 50) % 4);
      this.ctx.lineTo(this.width, y + (this.time * 50) % 4);
      this.ctx.stroke();
    }
  }

  hexToRgba(hex, alpha) {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r},${g},${b},${alpha})`;
  }
}

// ===== WORKER STATE =====
let visualizer = null;
let audioContext = null;
let audioBuffer = null;
let audioSource = null;
let analyser = null;
let canvas = null;
let ctx = null;
let mediaRecorder = null;
let recordedChunks = [];
let animationId = null;
let startTime = 0;
let currentTime = 0;
let duration = 0;
let isPlaying = false;
let overlays = [];
let visualizerSettings = { style: 'aurora', theme: 'sunset', intensity: 1 };
let width = 1280;
let height = 720;
let frameCount = 0;
let lastFrameTime = 0;
let sampleRate = 48000;

self.onmessage = async function(e) {
  const { type, payload } = e.data;
  console.log('Worker received message:', type);

  switch (type) {
    case 'init':
      await initWorker(payload);
      break;
    case 'start':
      console.log('Worker start, audioBuffer exists:', !!audioBuffer);
      startRender(payload);
      break;
    case 'stop':
      stopRender();
      break;
    case 'audio':
      console.log('Worker received audio data');
      receiveAudioData(payload);
      break;
    case 'updateSettings':
      visualizerSettings = { ...visualizerSettings, ...payload };
      if (visualizer) {
        visualizer.setStyle(visualizerSettings.style);
        visualizer.setTheme(visualizerSettings.theme);
        visualizer.setIntensity(visualizerSettings.intensity);
      }
      break;
  }
};

async function initWorker(config) {
  width = config.width;
  height = config.height;
  duration = config.duration;
  overlays = config.overlays || [];
  visualizerSettings = config.visualizerSettings || { style: 'aurora', theme: 'sunset', intensity: 1 };

  canvas = new OffscreenCanvas(width, height);
  ctx = canvas.getContext('2d');

  visualizer = new WorkerVisualizer(canvas, width, height);
  visualizer.setStyle(visualizerSettings.style);
  visualizer.setTheme(visualizerSettings.theme);
  visualizer.setIntensity(visualizerSettings.intensity);

  // Check for AudioContext in worker
  const AudioContextCtor = self.AudioContext || self.webkitAudioContext;
  if (AudioContextCtor) {
    try {
      audioContext = new AudioContextCtor();
      sampleRate = audioContext.sampleRate;
      analyser = audioContext.createAnalyser();
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0.8;
    } catch (e) {
      console.warn('AudioContext creation failed in worker:', e);
      audioContext = null;
    }
    if (!audioContext) {
      self.postMessage({ type: 'error', payload: { error: 'AudioContext not available in worker' } });
      return;
    }
  } else {
    self.postMessage({ type: 'error', payload: { error: 'AudioContext not available in worker' } });
    return;
  }

  self.postMessage({ type: 'ready' });
}

function receiveAudioData(payload) {
  const { sampleRate: sr, length, numberOfChannels, channelData } = payload;
  if (!audioContext) return;
  try {
    audioBuffer = audioContext.createBuffer(numberOfChannels, length, sr);
    channelData.forEach((data, i) => {
      audioBuffer.copyToChannel(data, i);
    });
  } catch (e) {
    console.error('Failed to create audio buffer in worker:', e);
  }
}

function startRender(config) {
  if (isPlaying) return;
  
  // Set isPlaying to true immediately so waitForAudio doesn't reject
  isPlaying = true;
  
  // Wait for audio buffer to be ready
  const waitForAudio = () => {
    return new Promise((resolve, reject) => {
      const check = () => {
        if (audioBuffer) {
          resolve();
        } else if (!isPlaying) {
          reject(new Error('Render stopped'));
        } else {
          setTimeout(check, 10);
        }
      };
      check();
    });
  };

  waitForAudio().then(() => {
    if (!audioContext) {
      self.postMessage({ type: 'error', payload: { error: 'AudioContext not available in worker' } });
      return;
    }

    isPlaying = true;
    currentTime = config.startTime || 0;
    startTime = performance.now();
    lastFrameTime = startTime;

    // Create audio source from buffer
    audioSource = audioContext.createBufferSource();
    audioSource.buffer = audioBuffer;
    audioSource.connect(analyser);
    const dest = audioContext.createMediaStreamDestination();
    audioSource.connect(dest);

    // Higher bitrate for better quality
    const videoBitrate = (() => {
      const pixels = width * height;
      if (pixels >= 1920 * 1080) return 25000000;
      if (pixels >= 1280 * 720) return 15000000;
      return 10000000;
    })();

    // Create MediaRecorder from canvas stream at 60fps
    const canvasStream = canvas.captureStream(60);
    dest.stream.getAudioTracks().forEach(track => canvasStream.addTrack(track));

    const mimeType = config.mimeType || 'video/webm;codecs=vp9,opus';
    try {
      mediaRecorder = new MediaRecorder(canvasStream, { mimeType, videoBitsPerSecond: videoBitrate, audioBitsPerSecond: 256000 });
    } catch (e) {
      mediaRecorder = new MediaRecorder(canvasStream);
    }

    recordedChunks = [];
    mediaRecorder.ondataavailable = (event) => {
      if (event.data.size > 0) recordedChunks.push(event.data);
    };
    mediaRecorder.onstop = () => {
      const blob = new Blob(recordedChunks, { type: mediaRecorder.mimeType });
      self.postMessage({ type: 'complete', payload: { blob } }, [blob]);
    };
    mediaRecorder.onerror = (e) => {
      self.postMessage({ type: 'error', payload: { error: e.message } });
    };

    mediaRecorder.start(1000);
    audioSource.start(0, currentTime);

    // Also send progress immediately
    self.postMessage({ type: 'progress', payload: { progress: 0, elapsed: 0 } });

    renderLoop();
  }).catch(err => {
    self.postMessage({ type: 'error', payload: { error: err.message } });
  });
}

function stopRender() {
  isPlaying = false;
  if (animationId) {
    cancelAnimationFrame(animationId);
    animationId = null;
  }
  if (mediaRecorder && mediaRecorder.state !== 'inactive') {
    mediaRecorder.stop();
  }
  if (audioSource) {
    try { audioSource.stop(); } catch (e) {}
    audioSource = null;
  }
  if (audioContext) {
    audioContext.close().catch(() => {});
  }
}

function renderLoop() {
  if (!isPlaying) return;

  const now = performance.now();
  const dt = Math.min(0.05, (now - lastFrameTime) / 1000);
  lastFrameTime = now;

  currentTime += dt;

  let features;
  try {
    features = getAudioFeatures(dt);
  } catch (e) {
    features = getMockFeatures(dt);
  }

  try {
    visualizer.draw(features, dt);
    drawOverlays();
  } catch (e) {}

  frameCount++;
  if (frameCount % 30 === 0) {
    const progress = Math.min(1, currentTime / duration);
    const elapsed = (performance.now() - startTime) / 1000;
    self.postMessage({ type: 'progress', payload: { progress, elapsed } });
  }

  if (currentTime >= duration) {
    self.postMessage({ type: 'progress', payload: { progress: 1, elapsed: (performance.now() - startTime) / 1000 } });
    stopRender();
    return;
  }

  animationId = requestAnimationFrame(renderLoop);
}

function getAudioFeatures(dt) {
  if (!analyser) return getMockFeatures(dt);

  const freqData = new Float32Array(analyser.frequencyBinCount);
  const timeData = new Float32Array(analyser.frequencyBinCount);
  analyser.getFloatFrequencyData(freqData);
  analyser.getFloatTimeDomainData(timeData);

  // Convert dB to 0-1
  const toLinear = (db) => Math.max(0, Math.min(1, (db + 100) / 100));

  // Calculate bands
  const nyquist = sampleRate / 2;
  const binHz = nyquist / freqData.length;

  const getBand = (fromHz, toHz) => {
    const fromBin = Math.floor(fromHz / binHz);
    const toBin = Math.floor(toHz / binHz);
    let sum = 0, count = 0;
    for (let i = fromBin; i <= toBin && i < freqData.length; i++) {
      sum += toLinear(freqData[i]);
      count++;
    }
    return count ? sum / count : 0;
  };

  const bass = getBand(20, 120);
  const low = getBand(120, 300);
  const mid = getBand(300, 2500);
  const high = getBand(2500, 8000);

  // Beat detection (simple onset)
  let flux = 0;
  if (!this.prevSpectrum) this.prevSpectrum = new Float32Array(freqData.length);
  for (let i = 0; i < freqData.length; i++) {
    const diff = freqData[i] - this.prevSpectrum[i];
    if (diff > 0) flux += diff;
  }
  this.prevSpectrum.set(freqData);
  const beat = flux > 50; // threshold

  return {
    bass, low, mid, high,
    beat,
    waveform: timeData,
    spectrum: freqData,
    now: performance.now(),
    dt
  };
}

function getMockFeatures(dt) {
  return {
    bass: 0.5 + Math.sin(performance.now() / 500) * 0.3,
    low: 0.4 + Math.sin(performance.now() / 700) * 0.2,
    mid: 0.3 + Math.sin(performance.now() / 900) * 0.2,
    high: 0.2 + Math.sin(performance.now() / 1100) * 0.15,
    beat: Math.random() > 0.95,
    waveform: new Float32Array(1024).map(() => Math.random() * 2 - 1),
    spectrum: new Float32Array(1024).map(() => Math.random()),
    now: performance.now(),
    dt
  };
}

function drawOverlays() {
  if (!overlays.length) return;

  const now = currentTime;

  overlays.forEach(ov => {
    if (!ov.visible) return;
    if (now < ov.start || now >= ov.end) return;

    const x = (ov.x || 0.5) * width;
    const y = (ov.y || 0.5) * height;
    const w = (ov.naturalW || width) * (ov.scale || 1);
    const h = (ov.naturalH || height) * (ov.scale || 1);

    ctx.save();
    ctx.globalAlpha = ov.opacity || 1;
    ctx.translate(x, y);
    ctx.rotate(((ov.rotation || 0) * Math.PI) / 180);

    // Draw placeholder - in real implementation would draw actual image/video
    ctx.fillStyle = ov.type === 'video' ? 'rgba(255,100,100,0.5)' : 'rgba(100,200,255,0.5)';
    ctx.fillRect(-w/2, -h/2, w, h);

    ctx.restore();
  });
}
