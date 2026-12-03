/* ============================================================
   Drp visualizer engine — pure canvas 2D, no dependencies
   ============================================================ */
(function () {
  "use strict";

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  function hexToRgb(hex) {
    let h = hex.replace("#", "");
    if (h.length === 3) h = h.split("").map((c) => c + c).join("");
    const n = parseInt(h, 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }
  function rgba(hex, a) {
    const c = hexToRgb(hex);
    return `rgba(${c.r},${c.g},${c.b},${a})`;
  }
  function mixHex(a, b, t) {
    const ca = hexToRgb(a), cb = hexToRgb(b);
    const r = Math.round(lerp(ca.r, cb.r, t));
    const g = Math.round(lerp(ca.g, cb.g, t));
    const bl = Math.round(lerp(ca.b, cb.b, t));
    return `rgb(${r},${g},${bl})`;
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  const THEMES = {
    sunset: {
      name: "Sunset",
      bg: ["#170b21", "#2c1029", "#0f0817"],
      colors: ["#fb7185", "#fbbf24", "#a78bfa", "#f472b6", "#fda4af"]
    },
    ocean: {
      name: "Ocean",
      bg: ["#04131d", "#072033", "#020e17"],
      colors: ["#22d3ee", "#38bdf8", "#818cf8", "#2dd4bf", "#67e8f9"]
    },
    neon: {
      name: "Neon",
      bg: ["#0b0614", "#1b0a2b", "#08040f"],
      colors: ["#f0abfc", "#22d3ee", "#a3e635", "#fb7185", "#c084fc"]
    },
    ember: {
      name: "Ember",
      bg: ["#180a06", "#2b1107", "#100604"],
      colors: ["#fb923c", "#f59e0b", "#ef4444", "#fde68a", "#fdba74"]
    },
    mono: {
      name: "Mono",
      bg: ["#0a0a0c", "#17171d", "#070709"],
      colors: ["#f4f4f5", "#a1a1aa", "#d4d4d8", "#71717a", "#e4e4e7"]
    }
  };

  class Visualizer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d", { alpha: false });
      this.themeName = "sunset";
      this.theme = THEMES.sunset;
      this.style = "aurora";
      this.intensity = 1;
      this.clock = 0;
      this.w = 1280;
      this.h = 720;
      this.glowSprites = new Map();
      this.waves = [];
      this.barValues = new Array(84).fill(0);
      this.particles = [];
      this.stars = [];
      this.dust = [];
      this.warpStars = [];
      this.noisePattern = this.makeNoisePattern();
      this.buildGlowSprites();
      this.resize(1280, 720);
    }

    /* ---------- setup ---------- */

    buildGlowSprites() {
      this.glowSprites.clear();
      this.theme.colors.forEach((color) => {
        const c = document.createElement("canvas");
        c.width = c.height = 128;
        const g = c.getContext("2d");
        const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
        grad.addColorStop(0, rgba(color, 1));
        grad.addColorStop(0.28, rgba(color, 0.58));
        grad.addColorStop(0.62, rgba(color, 0.16));
        grad.addColorStop(1, rgba(color, 0));
        g.fillStyle = grad;
        g.fillRect(0, 0, 128, 128);
        this.glowSprites.set(color, c);
      });
      const white = document.createElement("canvas");
      white.width = white.height = 128;
      const wg = white.getContext("2d");
      const wgrad = wg.createRadialGradient(64, 64, 0, 64, 64, 64);
      wgrad.addColorStop(0, "rgba(255,255,255,1)");
      wgrad.addColorStop(0.3, "rgba(255,255,255,0.45)");
      wgrad.addColorStop(1, "rgba(255,255,255,0)");
      wg.fillStyle = wgrad;
      wg.fillRect(0, 0, 128, 128);
      this.glowSprites.set("#ffffff", white);
    }

    makeNoisePattern() {
      const c = document.createElement("canvas");
      c.width = c.height = 128;
      const g = c.getContext("2d");
      const img = g.createImageData(128, 128);
      for (let i = 0; i < img.data.length; i += 4) {
        const v = Math.random() * 255;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
        img.data[i + 3] = 255;
      }
      g.putImageData(img, 0, 0);
      return this.ctx.createPattern(c, "repeat");
    }

    setTheme(name) {
      if (!THEMES[name]) return;
      this.themeName = name;
      this.theme = THEMES[name];
      this.buildGlowSprites();
    }

    setStyle(name) {
      this.style = name;
      this.waves.length = 0;
      this.barValues.fill(0);
      if (name === "bubbles" && this.bubbles && this.bubbles.length === 0) this.seedBubbles();
      if (name === "confetti" && this.confetti && this.confetti.length === 0) this.seedConfetti();
    }

    setIntensity(v) {
      this.intensity = clamp(v, 0.4, 1.6);
    }

    resize(w, h) {
      this.w = w;
      this.h = h;
      this.canvas.width = w;
      this.canvas.height = h;
      this.waves.length = 0;
      this.barValues = new Array(84).fill(0);
      this.makeStars();
      this.makeDust();
      this.makeWarpStars();
      this.makeParticles();
      this.makeRain();
      this.makePetals();
      this.bubbles = [];
      this.confetti = [];
      this.splats = [];
      this.shockwaves = [];
      this.ringBursts = [];
      this.bubbleAccum = 0;
      this.confettiAccum = 0;
    }

    makeStars() {
      this.stars = Array.from({ length: 150 }, () => ({
        x: Math.random(),
        y: Math.random(),
        size: 0.6 + Math.random() * 1.9,
        phase: Math.random() * Math.PI * 2,
        speed: 0.4 + Math.random() * 1.6,
        color: Math.floor(Math.random() * 4)
      }));
    }

    makeDust() {
      this.dust = Array.from({ length: 42 }, () => ({
        x: Math.random(),
        y: Math.random(),
        size: 0.8 + Math.random() * 2.6,
        phase: Math.random() * Math.PI * 2,
        speed: 0.008 + Math.random() * 0.02,
        color: Math.floor(Math.random() * 4),
        alpha: 0.2 + Math.random() * 0.5
      }));
    }

    makeWarpStars() {
      this.warpStars = Array.from({ length: 190 }, () => ({
        x: Math.random() * 2 - 1,
        y: Math.random() * 2 - 1,
        z: 0.04 + Math.random() * 0.96,
        color: Math.floor(Math.random() * 4)
      }));
    }

    makeParticles() {
      this.particles = Array.from({ length: 130 }, () => this.newAmbientParticle(true));
    }

    makeRain() {
      this.rainDrops = Array.from({ length: 90 }, () => ({
        x: Math.random() * this.w,
        y: Math.random() * this.h,
        len: 10 + Math.random() * 40,
        speed: 5 + Math.random() * 10,
        drift: -1 + Math.random() * 2,
        width: 0.5 + Math.random() * 1.4,
        alpha: 0.15 + Math.random() * 0.4,
        color: Math.floor(Math.random() * 4)
      }));
    }

    makePetals() {
      this.petals = Array.from({ length: 26 }, () => ({
        x: Math.random() * this.w,
        y: Math.random() * this.h,
        size: 5 + Math.random() * 12,
        speed: 12 + Math.random() * 30,
        drift: -10 + Math.random() * 20,
        phase: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 1.4,
        rot: Math.random() * Math.PI * 2,
        color: Math.floor(Math.random() * 4),
        alpha: 0.35 + Math.random() * 0.45
      }));
    }

    seedBubbles() {
      const p = this.theme.colors;
      this.bubbles = Array.from({ length: 22 }, () => {
        const r = Math.min(this.w, this.h) * (0.012 + Math.random() * 0.045);
        return {
          x: Math.random() * this.w,
          y: Math.random() * this.h,
          r,
          vx: (Math.random() - 0.5) * 18,
          vy: -(20 + Math.random() * 60),
          phase: Math.random() * Math.PI * 2,
          color: Math.floor(Math.random() * p.length),
          wobble: 0.4 + Math.random() * 0.9
        };
      });
    }

    seedConfetti() {
      for (let i = 0; i < 40; i++) {
        this.spawnConfetti(1, false);
        const c = this.confetti[this.confetti.length - 1];
        c.y = Math.random() * this.h;
        c.vy = 40 + Math.random() * 120;
      }
    }

    newAmbientParticle(seed) {
      const angle = Math.random() * Math.PI * 2;
      const dist = seed ? Math.random() : 0.1;
      return {
        x: this.w * (0.5 + Math.cos(angle) * dist * 0.4),
        y: this.h * (0.48 + Math.sin(angle) * dist * 0.4),
        vx: Math.cos(angle + Math.PI / 2) * (12 + Math.random() * 30),
        vy: Math.sin(angle + Math.PI / 2) * (12 + Math.random() * 30),
        life: 2 + Math.random() * 4,
        maxLife: 2 + Math.random() * 4,
        size: 0.8 + Math.random() * 2.2,
        color: Math.floor(Math.random() * this.theme.colors.length),
        drag: 0.988
      };
    }

    /* ---------- primitives ---------- */

    drawGlow(x, y, r, color, alpha) {
      const sprite = this.glowSprites.get(color) || this.glowSprites.get("#ffffff");
      if (!sprite) return;
      const prev = this.ctx.globalAlpha;
      this.ctx.globalAlpha = clamp(alpha, 0, 1);
      this.ctx.drawImage(sprite, x - r, y - r, r * 2, r * 2);
      this.ctx.globalAlpha = prev;
    }

    getCenter() {
      if (this.style === "retro") return { x: this.w * 0.5, y: this.h * 0.55 };
      return { x: this.w * 0.5, y: this.h * 0.47 };
    }

    spawnWave(x, y, color, strength) {
      this.waves.push({
        x, y,
        life: 0,
        maxLife: 0.7 + Math.random() * 0.35,
        maxR: Math.min(this.w, this.h) * (0.2 + strength * 0.32),
        color,
        width: 1.6 + strength * 2.4
      });
      if (this.waves.length > 14) this.waves.shift();
    }

    drawWaves(dt) {
      const ctx = this.ctx;
      if (!this.waves.length) return;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (let i = this.waves.length - 1; i >= 0; i--) {
        const wave = this.waves[i];
        wave.life += dt;
        const p = wave.life / wave.maxLife;
        if (p >= 1) { this.waves.splice(i, 1); continue; }
        const ease = 1 - Math.pow(1 - p, 2.4);
        const r = wave.maxR * ease;
        ctx.beginPath();
        ctx.arc(wave.x, wave.y, r, 0, Math.PI * 2);
        ctx.strokeStyle = rgba(wave.color, (1 - p) * 0.55);
        ctx.lineWidth = Math.max(0.4, wave.width * (1 - p));
        ctx.stroke();
      }
      ctx.restore();
    }

    /* ---------- backdrop ---------- */

    drawBackdrop(f) {
      const ctx = this.ctx;
      const { w, h } = this;
      const t = this.clock;
      const bg = this.theme.bg;

      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, bg[0]);
      grad.addColorStop(0.48, bg[1]);
      grad.addColorStop(1, bg[2]);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const p = this.theme.colors;
      const breathe = 1 + f.bass * 0.35 + f.beatPulse * 0.12;
      this.drawGlow(
        w * (0.28 + Math.sin(t * 0.11) * 0.07),
        h * (0.3 + Math.cos(t * 0.13) * 0.06),
        Math.min(w, h) * (0.46 + f.bass * 0.18) * breathe,
        p[0], 0.16 + f.bass * 0.12
      );
      this.drawGlow(
        w * (0.76 + Math.cos(t * 0.09) * 0.06),
        h * (0.64 + Math.sin(t * 0.12) * 0.05),
        Math.min(w, h) * (0.4 + f.mid * 0.14) * breathe,
        p[1], 0.12 + f.mid * 0.1
      );
      this.drawGlow(
        w * 0.52,
        h * 0.46,
        Math.min(w, h) * (0.24 + f.bass * 0.1),
        p[2], 0.09 + f.high * 0.07
      );
      ctx.restore();

      const vg = ctx.createRadialGradient(w * 0.5, h * 0.48, Math.min(w, h) * 0.18, w * 0.5, h * 0.48, Math.max(w, h) * 0.78);
      vg.addColorStop(0, "rgba(0,0,0,0)");
      vg.addColorStop(0.68, "rgba(0,0,0,0.08)");
      vg.addColorStop(1, "rgba(0,0,0,0.62)");
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, w, h);
    }

    /* ---------- aurora ---------- */

    drawAurora(t, f) {
      const ctx = this.ctx;
      const { w, h } = this;
      const p = this.theme.colors;
      const ampBase = h * (0.035 + f.bass * 0.085 + f.mid * 0.04) * this.intensity;

      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      for (let b = 0; b < 4; b++) {
        const x = w * (0.18 + b * 0.22) + Math.sin(t * 0.22 + b * 1.7) * w * 0.045;
        const beamW = w * (0.1 + (b % 2) * 0.06);
        const beam = ctx.createLinearGradient(0, 0, 0, h);
        beam.addColorStop(0, rgba(p[b % p.length], 0));
        beam.addColorStop(0.38, rgba(p[b % p.length], 0.018 + f.mid * 0.028));
        beam.addColorStop(0.72, rgba(p[(b + 1) % p.length], 0.014 + f.bass * 0.024));
        beam.addColorStop(1, rgba(p[b % p.length], 0));
        ctx.fillStyle = beam;
        ctx.fillRect(x - beamW / 2, 0, beamW, h);
      }

      const ribbons = 5;
      for (let i = 0; i < ribbons; i++) {
        const baseY = h * (0.29 + i * 0.083);
        const freq = 0.0038 + i * 0.0009;
        const speed = (0.9 + i * 0.28) * (0.6 + f.mid * 1.5);
        const edge = Math.sin(((i + 1) / (ribbons + 1)) * Math.PI);

        const strokeGrad = ctx.createLinearGradient(0, 0, w, 0);
        strokeGrad.addColorStop(0, rgba(p[i % p.length], 0.05));
        strokeGrad.addColorStop(0.2, rgba(p[(i + 1) % p.length], 0.8));
        strokeGrad.addColorStop(0.52, rgba(p[(i + 2) % p.length], 0.95));
        strokeGrad.addColorStop(0.82, rgba(p[(i + 3) % p.length], 0.7));
        strokeGrad.addColorStop(1, rgba(p[(i + 4) % p.length], 0.05));

        ctx.beginPath();
        const steps = 120;
        for (let s = 0; s <= steps; s++) {
          const nx = s / steps;
          const px = nx * w;
          const envelope = Math.sin(nx * Math.PI);
          const wobble =
            Math.sin(px * freq + t * speed + i * 1.3) * 0.68 +
            Math.sin(px * freq * 2.3 - t * speed * 0.7 + i) * 0.24 * (0.4 + f.high) +
            Math.cos(px * freq * 0.5 + t * speed * 0.4) * 0.18;
          const py = baseY + wobble * ampBase * (0.45 + edge * 0.8) * envelope;
          if (s === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }

        ctx.lineCap = "round";
        ctx.strokeStyle = strokeGrad;
        ctx.globalAlpha = 0.16;
        ctx.lineWidth = (22 + i * 5) * (1 + f.bass * 0.25);
        ctx.stroke();
        ctx.globalAlpha = 0.92;
        ctx.lineWidth = (2.1 + i * 0.35) * (1 + f.high * 0.7);
        ctx.stroke();

        if (i < 2) {
          ctx.lineTo(w, h);
          ctx.lineTo(0, h);
          ctx.closePath();
          const fill = ctx.createLinearGradient(0, baseY - ampBase, 0, h);
          fill.addColorStop(0, rgba(p[(i + 1) % p.length], 0.1 + f.bass * 0.08));
          fill.addColorStop(1, rgba(this.theme.bg[2], 0));
          ctx.fillStyle = fill;
          ctx.globalAlpha = 0.5;
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;

      const cx = w * 0.5;
      const cy = h * 0.44;
      const orbR = Math.min(w, h) * (0.1 + f.bass * 0.035 + f.beatPulse * 0.015);
      this.drawGlow(cx, cy, orbR * 2.6, p[0], 0.3 + f.bass * 0.18);
      this.drawGlow(cx, cy, orbR * 1.2, p[1], 0.5 + f.mid * 0.2);
      ctx.beginPath();
      ctx.arc(cx, cy, orbR, 0, Math.PI * 2);
      ctx.strokeStyle = rgba("#ffffff", 0.24 + f.high * 0.3);
      ctx.lineWidth = 1.2;
      ctx.stroke();

      this.drawDust(t, f, 0.4);
      ctx.restore();
    }

    drawDust(t, f, speedMul) {
      const ctx = this.ctx;
      const { w, h } = this;
      const p = this.theme.colors;
      for (const d of this.dust) {
        if (f.playing) {
          d.y -= d.speed * (0.4 + f.mid * 2.2) * speedMul * 0.016;
          if (d.y < -0.05) { d.y = 1.05; d.x = Math.random(); }
        }
        const x = (d.x + Math.sin(t * 0.5 + d.phase) * 0.008) * w;
        const y = d.y * h;
        ctx.beginPath();
        ctx.arc(x, y, d.size * (1 + f.high * 0.4), 0, Math.PI * 2);
        ctx.fillStyle = rgba(p[d.color % p.length], d.alpha * (0.5 + f.high * 0.5));
        ctx.fill();
      }
    }

    /* ---------- circular spectrum ---------- */

    drawSpectrum(t, f) {
      const ctx = this.ctx;
      const { w, h } = this;
      const p = this.theme.colors;
      const cx = w * 0.5;
      const cy = h * 0.47;
      const minDim = Math.min(w, h);
      const inner = minDim * 0.155;
      const maxLen = minDim * 0.21;
      const bars = 84;
      const freq = f.freq || [];

      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      const halfBars = bars / 2;
      for (let i = 0; i <= halfBars; i++) {
        const frac = i / halfBars;
        const bin = Math.floor(Math.pow(frac, 1.75) * (freq.length * 0.72)) + 1;
        let target = freq.length ? (freq[Math.min(freq.length - 1, bin)] || 0) / 255 : 0;
        if (!f.playing || target < 0.01) {
          target = 0.11 + 0.07 * Math.sin(t * 1.4 + i * 0.32);
        }
        this.barValues[i] = lerp(this.barValues[i] || 0, target, 0.24);
        if (i > 0 && i < halfBars) this.barValues[bars - i] = this.barValues[i];
      }

      for (let i = 0; i < bars; i++) {
        const frac = i / bars;
        const v = this.barValues[i];
        const angle = -Math.PI / 2 + frac * Math.PI * 2;
        const len = inner * 0.08 + v * maxLen * (0.55 + this.intensity * 0.55) + f.bass * minDim * 0.018;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        const x1 = cx + cos * inner;
        const y1 = cy + sin * inner;
        const x2 = cx + cos * (inner + len);
        const y2 = cy + sin * (inner + len);
        const color = p[i % p.length];

        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.strokeStyle = rgba(color, 0.16);
        ctx.lineWidth = 7.5;
        ctx.lineCap = "round";
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.strokeStyle = rgba(color, 0.92);
        ctx.lineWidth = 2.3 + v * 2.2;
        ctx.stroke();
      }

      const waveR = inner * 0.73;
      const wave = f.waveform || [];
      ctx.beginPath();
      const points = 128;
      for (let i = 0; i <= points; i++) {
        const frac = i / points;
        const angle = -Math.PI / 2 + frac * Math.PI * 2;
        let sample = 128;
        if (wave.length) sample = wave[Math.floor(frac * wave.length)];
        else sample = 128 + Math.sin(frac * Math.PI * 8 + t * 2) * 20;
        const r = waveR + ((sample - 128) / 128) * inner * (0.16 + f.bass * 0.16);
        const x = cx + Math.cos(angle) * r;
        const y = cy + Math.sin(angle) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.strokeStyle = rgba(p[0], 0.65);
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(t * 0.18);
      ctx.setLineDash([2, 11]);
      ctx.beginPath();
      ctx.arc(0, 0, inner * 0.9, 0, Math.PI * 2);
      ctx.strokeStyle = rgba(p[1], 0.4);
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      this.drawGlow(cx, cy, inner * (1.5 + f.bass * 0.35), p[0], 0.34);
      this.drawGlow(cx, cy, inner * 0.72, p[1], 0.45 + f.bass * 0.2);

      ctx.globalCompositeOperation = "source-over";
      const coreR = inner * 0.5;
      const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreR);
      core.addColorStop(0, rgba(p[0], 0.24));
      core.addColorStop(0.55, rgba(p[2], 0.08));
      core.addColorStop(1, "rgba(4,3,9,0.94)");
      ctx.beginPath();
      ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
      ctx.fillStyle = core;
      ctx.fill();
      ctx.strokeStyle = rgba(p[0], 0.5 + f.beatPulse * 0.4);
      ctx.lineWidth = 1.4 + f.beatPulse * 1.4;
      ctx.stroke();

      this.drawGlow(cx, cy, coreR * 0.48, p[1], 0.35 + f.bass * 0.2);
      ctx.beginPath();
      ctx.arc(cx, cy, coreR * (0.13 + f.bass * 0.06), 0, Math.PI * 2);
      ctx.fillStyle = rgba("#ffffff", 0.72);
      ctx.fill();

      ctx.restore();
    }

    /* ---------- particle bloom ---------- */

    drawParticles(t, f, dt) {
      const ctx = this.ctx;
      const { w, h } = this;
      const p = this.theme.colors;
      const cx = w * 0.5;
      const cy = h * 0.47;
      const minDim = Math.min(w, h);

      this.particleAccum = (this.particleAccum || 0) + dt * (38 + f.mid * 85 + f.high * 40);
      while (this.particleAccum >= 1 && this.particles.length < 440) {
        this.particleAccum -= 1;
        this.particles.push(this.newAmbientParticle(false));
      }

      if (f.beat) {
        const count = Math.round(18 + f.beatStrength * 34);
        for (let i = 0; i < count && this.particles.length < 480; i++) {
          const angle = Math.random() * Math.PI * 2;
          const speed = (70 + Math.random() * 280) * (0.7 + f.beatStrength * 0.9) * this.intensity;
          this.particles.push({
            x: cx + Math.cos(angle) * minDim * 0.03,
            y: cy + Math.sin(angle) * minDim * 0.03,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            life: 1.2 + Math.random() * 2.2,
            maxLife: 3.4,
            size: 1 + Math.random() * 3.4,
            color: Math.floor(Math.random() * p.length),
            drag: 0.982
          });
        }
      }

      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      for (let i = this.particles.length - 1; i >= 0; i--) {
        const part = this.particles[i];
        part.life -= dt;
        if (part.life <= 0) {
          this.particles.splice(i, 1);
          continue;
        }

        const dx = part.x - cx;
        const dy = part.y - cy;
        const dist = Math.max(1, Math.hypot(dx, dy));
        const swirl = (14 + f.mid * 70) * this.intensity;
        part.vx += (-dy / dist) * swirl * dt;
        part.vy += (dx / dist) * swirl * dt;
        const drag = Math.pow(part.drag, dt * 60);
        part.vx *= drag;
        part.vy *= drag;
        part.x += part.vx * dt;
        part.y += part.vy * dt;

        const alpha = clamp(part.life / Math.min(part.maxLife, 1.6), 0, 1);
        const color = p[part.color % p.length];
        const tail = 0.022 + f.bass * 0.018;

        ctx.beginPath();
        ctx.moveTo(part.x - part.vx * tail, part.y - part.vy * tail);
        ctx.lineTo(part.x, part.y);
        ctx.strokeStyle = rgba(color, alpha * 0.8);
        ctx.lineWidth = part.size;
        ctx.lineCap = "round";
        ctx.stroke();

        if (part.size > 2.2) {
          this.drawGlow(part.x, part.y, part.size * 4.5, color, alpha * 0.22);
        }
      }

      const pulseR = minDim * (0.026 + f.bass * 0.014 + f.beatPulse * 0.008);
      this.drawGlow(cx, cy, pulseR * 4.2, p[0], 0.26 + f.bass * 0.15);
      this.drawGlow(cx, cy, pulseR * 1.7, p[1], 0.38);
      const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, pulseR * 1.5);
      core.addColorStop(0, "rgba(255,255,255,0.92)");
      core.addColorStop(0.32, rgba(p[1], 0.7));
      core.addColorStop(1, rgba(p[0], 0));
      ctx.beginPath();
      ctx.arc(cx, cy, pulseR * 1.5, 0, Math.PI * 2);
      ctx.fillStyle = core;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx, cy, pulseR * 2.4, 0, Math.PI * 2);
      ctx.strokeStyle = rgba(p[0], 0.24 + f.beatPulse * 0.25);
      ctx.lineWidth = 1.1;
      ctx.stroke();

      ctx.save();
      ctx.translate(cx, cy);
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(0, 0, minDim * (0.13 + i * 0.05), t * (0.2 + i * 0.07), t * (0.2 + i * 0.07) + Math.PI * 1.15);
        ctx.strokeStyle = rgba(p[(i + 2) % p.length], 0.16 + f.high * 0.16);
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      ctx.restore();
      ctx.restore();
    }

    /* ---------- cosmic orbit ---------- */

    drawOrbit(t, f) {
      const ctx = this.ctx;
      const { w, h } = this;
      const p = this.theme.colors;
      const cx = w * 0.5;
      const cy = h * 0.47;
      const minDim = Math.min(w, h);

      ctx.save();
      for (const star of this.stars) {
        const twinkle = 0.25 + 0.55 * Math.abs(Math.sin(t * star.speed + star.phase));
        ctx.beginPath();
        ctx.arc(star.x * w, star.y * h, star.size, 0, Math.PI * 2);
        ctx.fillStyle = rgba(p[star.color % p.length], twinkle * 0.55);
        ctx.fill();
      }

      const sunR = minDim * (0.075 + f.bass * 0.022 + f.beatPulse * 0.012);
      this.drawGlow(cx, cy, sunR * 4.2, p[1], 0.3 + f.bass * 0.2);
      this.drawGlow(cx, cy, sunR * 1.7, p[0], 0.55);
      const sunGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, sunR);
      sunGrad.addColorStop(0, "#fff9ef");
      sunGrad.addColorStop(0.45, mixHex(p[1], "#ffffff", 0.35));
      sunGrad.addColorStop(1, p[0]);
      ctx.beginPath();
      ctx.arc(cx, cy, sunR, 0, Math.PI * 2);
      ctx.fillStyle = sunGrad;
      ctx.fill();

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(t * 0.12);
      const rays = 16;
      for (let i = 0; i < rays; i++) {
        const a = (i / rays) * Math.PI * 2;
        const len = sunR * (0.35 + f.high * 0.55 + (i % 2) * 0.16);
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * sunR * 1.15, Math.sin(a) * sunR * 1.15);
        ctx.lineTo(Math.cos(a) * (sunR * 1.15 + len), Math.sin(a) * (sunR * 1.15 + len));
        ctx.strokeStyle = rgba(p[1], 0.18 + f.high * 0.3);
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }
      ctx.restore();

      const orbits = [
        { rx: 0.23, ry: 0.082, tilt: -0.2, speed: 0.22, planets: [{ a: 0, s: 0.011, c: 0 }, { a: 2.3, s: 0.008, c: 2 }] },
        { rx: 0.32, ry: 0.115, tilt: 0.25, speed: -0.16, planets: [{ a: 1.1, s: 0.014, c: 1 }, { a: 4.2, s: 0.009, c: 3 }] },
        { rx: 0.41, ry: 0.15, tilt: -0.12, speed: 0.11, planets: [{ a: 3.1, s: 0.01, c: 2 }, { a: 5.4, s: 0.012, c: 0 }] }
      ];

      orbits.forEach((orbit, oi) => {
        const rx = minDim * orbit.rx * (1 + f.bass * 0.08 * this.intensity);
        const ry = minDim * orbit.ry * (1 + f.bass * 0.1 * this.intensity);
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(orbit.tilt);
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.strokeStyle = rgba(p[(oi + 1) % p.length], 0.16 + f.mid * 0.1);
        ctx.lineWidth = 1.1;
        ctx.stroke();

        orbit.planets.forEach((planet) => {
          const angle = planet.a + t * orbit.speed * (1 + f.mid * 1.4);
          const px = Math.cos(angle) * rx;
          const py = Math.sin(angle) * ry;
          const pr = minDim * (planet.s + f.high * 0.004);
          ctx.save();
          ctx.rotate(-orbit.tilt);
          const color = p[planet.c % p.length];
          this.drawGlow(px, py, pr * 5.5, color, 0.35 + f.high * 0.15);
          ctx.beginPath();
          ctx.arc(px, py, pr, 0, Math.PI * 2);
          ctx.fillStyle = mixHex(color, "#ffffff", 0.35);
          ctx.fill();
          ctx.restore();
        });
        ctx.restore();
      });

      this.drawDust(t, f, 0.25);
      ctx.restore();
    }

    /* ---------- hyperspace warp ---------- */

    drawWarp(t, f, dt) {
      const ctx = this.ctx;
      const { w, h } = this;
      const p = this.theme.colors;
      const cx = w * 0.5;
      const cy = h * 0.47;
      const scale = Math.min(w, h) * 0.62;
      const speed = (0.22 + f.bass * 1.5 + f.mid * 0.4) * this.intensity * (1 + f.beatPulse * 1.6);

      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      for (const star of this.warpStars) {
        const prevZ = star.z;
        star.z -= speed * dt * 0.55;
        if (star.z <= 0.02) {
          star.z = 1;
          star.x = Math.random() * 2 - 1;
          star.y = Math.random() * 2 - 1;
        }
        const k = 1 / star.z;
        const pk = 1 / Math.max(0.02, prevZ);
        const sx = cx + star.x * k * scale * 0.34;
        const sy = cy + star.y * k * scale * 0.34;
        const px = cx + star.x * pk * scale * 0.34;
        const py = cy + star.y * pk * scale * 0.34;
        const depth = 1 - star.z;
        const alpha = clamp(depth * 1.1, 0, 1);
        const color = p[star.color % p.length];

        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(sx, sy);
        ctx.strokeStyle = rgba(color, alpha * 0.85);
        ctx.lineWidth = 0.6 + depth * 2.1;
        ctx.lineCap = "round";
        ctx.stroke();

        if (depth > 0.72) {
          this.drawGlow(sx, sy, 6 + depth * 10, color, alpha * 0.24);
        }
      }

      const coreR = Math.min(w, h) * (0.018 + f.bass * 0.008);
      this.drawGlow(cx, cy, coreR * 6, p[0], 0.22 + f.bass * 0.13);
      this.drawGlow(cx, cy, coreR * 2.4, "#ffffff", 0.32 + f.beatPulse * 0.18);
      const warpCore = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreR * 2.2);
      warpCore.addColorStop(0, "rgba(255,255,255,0.95)");
      warpCore.addColorStop(0.35, rgba(p[1], 0.7));
      warpCore.addColorStop(1, rgba(p[0], 0));
      ctx.beginPath();
      ctx.arc(cx, cy, coreR * 2.2, 0, Math.PI * 2);
      ctx.fillStyle = warpCore;
      ctx.fill();

      const flare = 0.12 + f.beatPulse * 0.22;
      const hf = ctx.createLinearGradient(0, 0, w, 0);
      hf.addColorStop(0.42, rgba(p[1], 0));
      hf.addColorStop(0.5, rgba(p[1], flare));
      hf.addColorStop(0.58, rgba(p[1], 0));
      ctx.fillStyle = hf;
      ctx.fillRect(0, cy - 1.5, w, 3);
      const vf = ctx.createLinearGradient(0, 0, 0, h);
      vf.addColorStop(0.42, rgba(p[0], 0));
      vf.addColorStop(0.5, rgba(p[0], flare));
      vf.addColorStop(0.58, rgba(p[0], 0));
      ctx.fillStyle = vf;
      ctx.fillRect(cx - 1.5, 0, 3, h);

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-t * 0.1);
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.arc(0, 0, Math.min(w, h) * (0.12 + i * 0.07) * (1 + f.bass * 0.08), 0, Math.PI * 2);
        ctx.strokeStyle = rgba(p[(i + 1) % p.length], 0.1 + f.high * 0.12);
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      ctx.restore();
      ctx.restore();
    }

    /* ---------- synthwave retro ---------- */

    drawRetro(t, f) {
      const ctx = this.ctx;
      const { w, h } = this;
      const p = this.theme.colors;
      const cx = w * 0.5;
      const horizon = h * 0.555;

      const sky = ctx.createLinearGradient(0, 0, 0, horizon);
      sky.addColorStop(0, this.theme.bg[0]);
      sky.addColorStop(0.62, this.theme.bg[1]);
      sky.addColorStop(1, mixHex(this.theme.bg[1], p[1], 0.18));
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, horizon);

      ctx.save();
      for (const star of this.stars) {
        const sy = star.y * horizon * 0.92;
        const twinkle = 0.2 + 0.6 * Math.abs(Math.sin(t * star.speed + star.phase));
        ctx.beginPath();
        ctx.arc(star.x * w, sy, star.size * 0.8, 0, Math.PI * 2);
        ctx.fillStyle = rgba("#ffffff", twinkle * 0.5);
        ctx.fill();
      }

      const sunR = Math.min(w, h) * (0.16 + f.bass * 0.025 + f.beatPulse * 0.012);
      const sunY = horizon - sunR * 0.34;
      this.drawGlow(cx, sunY, sunR * 3.3, p[1], 0.3 + f.bass * 0.15);
      this.drawGlow(cx, sunY, sunR * 1.6, p[0], 0.4);
      const sun = ctx.createLinearGradient(0, sunY - sunR, 0, sunY + sunR);
      sun.addColorStop(0, mixHex(p[1], "#ffffff", 0.4));
      sun.addColorStop(0.48, p[1]);
      sun.addColorStop(1, p[0]);
      ctx.beginPath();
      ctx.arc(cx, sunY, sunR, 0, Math.PI * 2);
      ctx.fillStyle = sun;
      ctx.fill();

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, sunY, sunR - 1, 0, Math.PI * 2);
      ctx.clip();
      const stripeGap = Math.max(7, sunR * 0.085);
      for (let y = sunY - sunR * 0.1; y < sunY + sunR; y += stripeGap) {
        const cut = (y - (sunY - sunR * 0.1)) / (sunR * 1.1);
        ctx.fillStyle = rgba(this.theme.bg[1], 0.55 + cut * 0.4);
        ctx.fillRect(cx - sunR, y, sunR * 2, stripeGap * (0.3 + cut * 0.35));
      }
      ctx.restore();

      const mountains = (offset, color, alpha, peak) => {
        ctx.beginPath();
        ctx.moveTo(0, horizon);
        const segments = 12;
        for (let i = 0; i <= segments; i++) {
          const x = (i / segments) * w;
          const n = Math.sin(i * 1.7 + offset) * 0.5 + Math.sin(i * 0.8 + offset * 2) * 0.5;
          const y = horizon - Math.abs(n) * h * peak - h * 0.01;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(w, horizon);
        ctx.closePath();
        ctx.fillStyle = rgba(color, alpha);
        ctx.fill();
      };
      mountains(0.8, this.theme.bg[2], 0.92, 0.075);
      mountains(3.2, "#05030a", 0.96, 0.045);

      ctx.strokeStyle = rgba(p[0], 0.85);
      ctx.lineWidth = 1.4 + f.bass * 1.2;
      ctx.beginPath();
      ctx.moveTo(0, horizon);
      ctx.lineTo(w, horizon);
      ctx.stroke();

      const floor = ctx.createLinearGradient(0, horizon, 0, h);
      floor.addColorStop(0, rgba(p[2], 0.14));
      floor.addColorStop(0.35, rgba(this.theme.bg[2], 0.75));
      floor.addColorStop(1, this.theme.bg[2]);
      ctx.fillStyle = floor;
      ctx.fillRect(0, horizon, w, h - horizon);

      ctx.save();
      ctx.beginPath();
      ctx.rect(0, horizon, w, h - horizon);
      ctx.clip();
      ctx.globalCompositeOperation = "lighter";

      const scroll = (t * (0.18 + f.mid * 0.28) + f.bass * 0.12) % 1;
      const rows = 22;
      for (let i = 0; i < rows; i++) {
        const z = (i + scroll) / rows;
        const y = horizon + Math.pow(z, 2.15) * (h - horizon);
        const alpha = 0.05 + z * 0.32;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.strokeStyle = rgba(p[0], alpha);
        ctx.lineWidth = 0.7 + z * 1.3;
        ctx.stroke();
      }

      const cols = 24;
      for (let i = -cols; i <= cols; i++) {
        const bottomX = cx + (i / cols) * w * 1.5;
        ctx.beginPath();
        ctx.moveTo(cx, horizon);
        ctx.lineTo(bottomX, h);
        ctx.strokeStyle = rgba(p[1], 0.11 + f.mid * 0.08);
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
      ctx.restore();

      this.drawDust(t, f, 0.2);
      ctx.restore();
    }

    /* ---------- genre styles: pop ---------- */

    drawBubbles(t, f, dt) {
      const ctx = this.ctx;
      const { w, h } = this;
      const p = this.theme.colors;
      const minDim = Math.min(w, h);

      this.bubbleAccum = (this.bubbleAccum || 0) + dt * (8 + f.mid * 22);
      while (this.bubbleAccum >= 1 && this.bubbles.length < 70) {
        this.bubbleAccum -= 1;
        const r = minDim * (0.012 + Math.random() * 0.045);
        this.bubbles.push({
          x: Math.random() * w,
          y: h + r,
          r,
          vx: (Math.random() - 0.5) * 18,
          vy: -(20 + Math.random() * 60),
          phase: Math.random() * Math.PI * 2,
          color: Math.floor(Math.random() * p.length),
          wobble: 0.4 + Math.random() * 0.9
        });
      }
      if (f.beat) {
        for (const b of this.bubbles) b.vy -= 6 + f.beatStrength * 22;
      }

      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (let i = this.bubbles.length - 1; i >= 0; i--) {
        const b = this.bubbles[i];
        b.x += (b.vx + Math.sin(t * 1.6 + b.phase) * 26 * b.wobble) * dt;
        b.y += b.vy * dt * (0.55 + f.bass * 1.3);
        if (b.y < -b.r * 2 || b.x < -b.r * 3 || b.x > w + b.r * 3) {
          this.bubbles.splice(i, 1);
          continue;
        }
        const color = p[b.color % p.length];
        const r = b.r * (1 + f.bass * 0.22 + f.beatPulse * 0.16);
        this.drawGlow(b.x, b.y, r * 2.4, color, 0.16 + f.high * 0.1);
        const grad = ctx.createRadialGradient(b.x - r * 0.35, b.y - r * 0.35, r * 0.08, b.x, b.y, r);
        grad.addColorStop(0, rgba("#ffffff", 0.5));
        grad.addColorStop(0.22, rgba(color, 0.22));
        grad.addColorStop(0.75, rgba(color, 0.05));
        grad.addColorStop(1, rgba(color, 0.35));
        ctx.beginPath();
        ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
        ctx.fillStyle = grad;
        ctx.fill();
        ctx.strokeStyle = rgba("#ffffff", 0.18 + f.high * 0.18);
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(b.x - r * 0.32, b.y - r * 0.36, r * 0.16, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(255,255,255,0.55)";
        ctx.fill();
      }
      ctx.restore();
      this.drawDust(t, f, 0.3);
    }

    spawnConfetti(count, burst) {
      const p = this.theme.colors;
      for (let i = 0; i < count; i++) {
        const spread = burst ? Math.PI * 1.4 : 0.9;
        const angle = -Math.PI / 2 + (Math.random() - 0.5) * spread;
        const speed = burst ? 240 + Math.random() * 520 : 40 + Math.random() * 120;
        this.confetti.push({
          x: this.w * (0.5 + (Math.random() - 0.5) * (burst ? 0.14 : 1)),
          y: burst ? this.h * 0.45 : -20,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          w: 4 + Math.random() * 8,
          h: 8 + Math.random() * 12,
          rot: Math.random() * Math.PI * 2,
          spin: (Math.random() - 0.5) * 12,
          color: Math.floor(Math.random() * p.length)
        });
      }
    }

    drawConfetti(t, f, dt) {
      const ctx = this.ctx;
      const { w, h } = this;
      const p = this.theme.colors;

      this.confettiAccum = (this.confettiAccum || 0) + dt * (10 + f.high * 26);
      while (this.confettiAccum >= 1 && this.confetti.length < 220) {
        this.confettiAccum -= 1;
        this.spawnConfetti(1, false);
      }
      if (f.beat) {
        const n = 14 + Math.round(f.beatStrength * 30);
        for (let i = 0; i < n; i++) this.spawnConfetti(1, true);
      }

      ctx.save();
      for (let i = this.confetti.length - 1; i >= 0; i--) {
        const c = this.confetti[i];
        c.vy += 320 * dt;
        c.vx *= Math.pow(0.985, dt * 60);
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.rot += c.spin * dt;
        if (c.y > h + 30 || c.x < -50 || c.x > w + 50) {
          this.confetti.splice(i, 1);
          continue;
        }
        const color = p[c.color % p.length];
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.rotate(c.rot);
        ctx.scale(1, Math.cos(c.rot * 1.7) * 0.7 + 0.3);
        ctx.fillStyle = rgba(color, 0.92);
        ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
        ctx.restore();
      }
      ctx.restore();

      const cx = w * 0.5;
      const cy = h * 0.45;
      const minDim = Math.min(w, h);
      this.drawGlow(cx, cy, minDim * (0.22 + f.bass * 0.05), p[0], 0.12 + f.beatPulse * 0.2);
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.beginPath();
      ctx.arc(cx, cy, minDim * (0.05 + f.bass * 0.02), 0, Math.PI * 2);
      ctx.fillStyle = rgba("#ffffff", 0.35 + f.high * 0.3);
      ctx.fill();
      ctx.restore();
    }

    drawRings(t, f, dt) {
      const ctx = this.ctx;
      const { w, h } = this;
      const p = this.theme.colors;
      const cx = w * 0.5;
      const cy = h * 0.47;
      const minDim = Math.min(w, h);

      if (f.beat) {
        this.ringBursts.push({
          life: 0,
          maxLife: 1.5 + Math.random() * 0.6,
          color: p[Math.floor(Math.random() * p.length)],
          maxR: minDim * (0.34 + Math.random() * 0.28),
          width: 2 + f.beatStrength * 5
        });
        if (this.ringBursts.length > 10) this.ringBursts.shift();
      }

      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (let i = this.ringBursts.length - 1; i >= 0; i--) {
        const r = this.ringBursts[i];
        r.life += dt;
        const k = r.life / r.maxLife;
        if (k >= 1) {
          this.ringBursts.splice(i, 1);
          continue;
        }
        const radius = minDim * 0.08 + r.maxR * (1 - Math.pow(1 - k, 2.2));
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.strokeStyle = rgba(r.color, (1 - k) * 0.8);
        ctx.lineWidth = Math.max(0.5, r.width * (1 - k));
        ctx.stroke();
      }

      for (let i = 0; i < 4; i++) {
        const radius = minDim * (0.12 + i * 0.075) * (1 + f.bass * 0.08) + Math.sin(t * 0.8 + i) * 4;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.strokeStyle = rgba(p[i % p.length], 0.14 + f.mid * 0.14);
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(t * 0.3);
      ctx.lineCap = "round";
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(0, 0, minDim * (0.26 + i * 0.06), i * 2.1, i * 2.1 + 1.4 + f.high * 0.8);
        ctx.strokeStyle = rgba(p[(i + 1) % p.length], 0.5);
        ctx.lineWidth = 2.4;
        ctx.stroke();
      }
      ctx.restore();

      const orbR = minDim * (0.045 + f.bass * 0.02);
      this.drawGlow(cx, cy, orbR * 3.6, p[0], 0.3 + f.bass * 0.2);
      this.drawGlow(cx, cy, orbR * 1.5, p[1], 0.55);
      ctx.beginPath();
      ctx.arc(cx, cy, orbR, 0, Math.PI * 2);
      ctx.fillStyle = rgba("#ffffff", 0.7 + f.high * 0.25);
      ctx.fill();
      ctx.restore();
    }

    /* ---------- genre styles: lofi ---------- */

    drawRain(t, f, dt) {
      const ctx = this.ctx;
      const { w, h } = this;
      const p = this.theme.colors;
      const minDim = Math.min(w, h);

      const warm = ctx.createLinearGradient(0, h * 0.55, 0, h);
      warm.addColorStop(0, rgba(p[2], 0));
      warm.addColorStop(1, rgba(p[1], 0.08 + f.bass * 0.05));
      ctx.fillStyle = warm;
      ctx.fillRect(0, 0, w, h);

      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < 7; i++) {
        const x = w * (0.1 + i * 0.13) + Math.sin(t * 0.2 + i) * 12;
        const y = h * (0.55 + Math.sin(i * 2.1) * 0.15);
        this.drawGlow(x, y, minDim * (0.05 + (i % 3) * 0.02), p[i % p.length], 0.05 + f.mid * 0.03);
      }
      ctx.restore();

      ctx.save();
      ctx.lineCap = "round";
      for (const d of this.rainDrops) {
        d.y += d.speed * (1 + f.mid * 0.8) * dt * 60;
        d.x += d.drift * dt * 60;
        if (d.y > h + d.len) {
          d.y = -d.len - Math.random() * h * 0.2;
          d.x = Math.random() * (w + 120) - 60;
        }
        ctx.beginPath();
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x - d.drift * 0.6, d.y - d.len);
        ctx.strokeStyle = rgba(p[d.color % p.length], d.alpha * (0.5 + f.high * 0.5));
        ctx.lineWidth = d.width;
        ctx.stroke();
      }
      ctx.restore();

      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < 5; i++) {
        const x = w * (0.18 + i * 0.16) + Math.sin(t * 0.3 + i * 2) * 18;
        const y = h * (0.18 + (i % 2) * 0.14) + Math.cos(t * 0.4 + i) * 10;
        const r = minDim * (0.008 + (i % 3) * 0.004) * (1 + f.beatPulse * 0.8);
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fillStyle = rgba("#ffffff", 0.14 + f.high * 0.12);
        ctx.fill();
      }
      ctx.restore();
      this.drawDust(t, f, 0.25);
    }

    drawCozy(t, f) {
      const ctx = this.ctx;
      const { w, h } = this;
      const p = this.theme.colors;
      const minDim = Math.min(w, h);

      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const blobs = [
        { x: 0.3, y: 0.62, r: 0.3, c: 0, s: 0.13 },
        { x: 0.68, y: 0.38, r: 0.26, c: 1, s: -0.11 },
        { x: 0.5, y: 0.55, r: 0.22, c: 2, s: 0.17 },
        { x: 0.22, y: 0.32, r: 0.18, c: 3, s: -0.09 }
      ];
      for (const b of blobs) {
        const x = w * (b.x + Math.sin(t * b.s + b.c * 2) * 0.06);
        const y = h * (b.y + Math.cos(t * b.s * 1.3 + b.c) * 0.08);
        const r = minDim * b.r * (1 + f.bass * 0.12 + Math.sin(t * 0.7 + b.c) * 0.05);
        this.drawGlow(x, y, r, p[b.c % p.length], 0.2 + f.mid * 0.08);
      }
      ctx.restore();

      const lampX = w * 0.78;
      const lampY = h * 0.24;
      const lampR = minDim * (0.035 + f.bass * 0.01);
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      this.drawGlow(lampX, lampY, lampR * 5, p[1], 0.16 + f.bass * 0.1);
      ctx.beginPath();
      ctx.arc(lampX, lampY, lampR, 0, Math.PI * 2);
      ctx.fillStyle = rgba("#fff3d6", 0.55);
      ctx.fill();
      ctx.restore();

      this.drawDust(t, f, 0.35);
    }

    drawTape(t, f) {
      const ctx = this.ctx;
      const { w, h } = this;
      const p = this.theme.colors;
      const cx = w * 0.5;
      const cy = h * 0.5;
      const minDim = Math.min(w, h);
      const bw = minDim * 0.66;
      const bh = minDim * 0.42;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-0.03);
      this.drawGlow(0, 0, minDim * 0.55, p[0], 0.12 + f.bass * 0.08);

      roundRectPath(ctx, -bw / 2, -bh / 2, bw, bh, minDim * 0.035);
      ctx.fillStyle = rgba(this.theme.bg[2], 0.82);
      ctx.fill();
      ctx.strokeStyle = rgba(p[0], 0.45);
      ctx.lineWidth = 2;
      ctx.stroke();

      roundRectPath(ctx, -bw * 0.4, -bh * 0.36, bw * 0.8, bh * 0.16, bh * 0.04);
      const label = ctx.createLinearGradient(-bw * 0.4, 0, bw * 0.4, 0);
      label.addColorStop(0, rgba(p[0], 0.55));
      label.addColorStop(0.5, rgba(p[1], 0.4));
      label.addColorStop(1, rgba(p[2], 0.55));
      ctx.fillStyle = label;
      ctx.fill();

      const reelR = bh * 0.24;
      const spin = t * (0.8 + f.mid * 3);
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(side * bw * 0.24, bh * 0.08);
        ctx.rotate(spin * side);
        ctx.beginPath();
        ctx.arc(0, 0, reelR, 0, Math.PI * 2);
        ctx.fillStyle = rgba(this.theme.bg[0], 0.9);
        ctx.fill();
        ctx.strokeStyle = rgba(p[side > 0 ? 1 : 0], 0.6);
        ctx.lineWidth = 1.5;
        ctx.stroke();
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(a) * reelR * 0.78, Math.sin(a) * reelR * 0.78);
          ctx.strokeStyle = rgba(p[(i + 1) % p.length], 0.4);
          ctx.lineWidth = 2;
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(0, 0, reelR * 0.22, 0, Math.PI * 2);
        ctx.fillStyle = rgba("#ffffff", 0.7);
        ctx.fill();
        ctx.restore();
      }

      ctx.beginPath();
      ctx.moveTo(-bw * 0.24 + reelR, bh * 0.08 - reelR * 0.2);
      ctx.lineTo(bw * 0.24 - reelR, bh * 0.08 - reelR * 0.2);
      ctx.strokeStyle = rgba(p[3], 0.5);
      ctx.lineWidth = 2;
      ctx.stroke();

      const wave = f.waveform || [];
      const ww = bw * 0.48;
      const wy = bh * 0.08;
      ctx.beginPath();
      for (let i = 0; i <= 64; i++) {
        const k = i / 64;
        const sample = wave.length ? wave[Math.floor(k * wave.length)] : 128 + Math.sin(k * Math.PI * 8 + t * 3) * 30;
        const x = -ww / 2 + k * ww;
        const y = wy + ((sample - 128) / 128) * bh * 0.18;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = rgba(p[1], 0.7 + f.high * 0.3);
      ctx.lineWidth = 1.4;
      ctx.stroke();

      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          ctx.beginPath();
          ctx.arc(sx * bw * 0.45, sy * bh * 0.42, 2, 0, Math.PI * 2);
          ctx.fillStyle = rgba(p[3], 0.5);
          ctx.fill();
        }
      }
      ctx.restore();
      this.drawDust(t, f, 0.3);
    }

    /* ---------- genre styles: devotional ---------- */

    drawHalo(t, f) {
      const ctx = this.ctx;
      const { w, h } = this;
      const p = this.theme.colors;
      const cx = w * 0.5;
      const cy = h * 0.47;
      const minDim = Math.min(w, h);
      const R = minDim * (0.2 + f.bass * 0.02);

      ctx.save();
      ctx.translate(cx, cy);
      ctx.globalCompositeOperation = "lighter";

      ctx.save();
      ctx.rotate(t * 0.08);
      const rays = 36;
      for (let i = 0; i < rays; i++) {
        const a = (i / rays) * Math.PI * 2;
        const len = R * (1.35 + Math.sin(i * 1.7 + t * 0.9) * 0.18 + f.high * 0.35);
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * R * 1.02, Math.sin(a) * R * 1.02);
        ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
        ctx.strokeStyle = rgba(p[i % p.length], 0.1 + f.high * 0.18);
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      ctx.restore();

      for (let ring = 0; ring < 3; ring++) {
        const count = 12 + ring * 6;
        const rad = R * (0.72 + ring * 0.28);
        const rot = t * (ring % 2 ? -0.12 : 0.18) + ring * 0.4;
        for (let i = 0; i < count; i++) {
          const a = rot + (i / count) * Math.PI * 2;
          ctx.save();
          ctx.translate(Math.cos(a) * rad, Math.sin(a) * rad);
          ctx.rotate(a + Math.PI / 2);
          ctx.beginPath();
          ctx.ellipse(0, 0, R * 0.045, R * 0.11, 0, 0, Math.PI * 2);
          ctx.strokeStyle = rgba(p[(i + ring) % p.length], 0.3 + f.mid * 0.25);
          ctx.lineWidth = 1.2;
          ctx.stroke();
          ctx.restore();
        }
      }

      this.drawGlow(0, 0, R * 1.9, p[0], 0.4 + f.bass * 0.2);
      this.drawGlow(0, 0, R * 0.8, p[1], 0.6);
      const core = ctx.createRadialGradient(0, 0, 0, 0, 0, R * 0.55);
      core.addColorStop(0, "rgba(255,255,255,0.85)");
      core.addColorStop(0.45, rgba(p[1], 0.3));
      core.addColorStop(1, rgba(p[0], 0));
      ctx.beginPath();
      ctx.arc(0, 0, R * 0.55, 0, Math.PI * 2);
      ctx.fillStyle = core;
      ctx.fill();
      ctx.restore();

      this.drawDust(t, f, 0.4);
    }

    drawDiya(t, f) {
      const ctx = this.ctx;
      const { w, h } = this;
      const p = this.theme.colors;
      const minDim = Math.min(w, h);

      if (!this.diyas) {
        this.diyas = Array.from({ length: 9 }, (_, i) => ({
          x: 0.1 + (i / 8) * 0.8,
          y: 0.72 + Math.random() * 0.2,
          scale: 0.5 + Math.random() * 0.8,
          phase: Math.random() * Math.PI * 2,
          speed: 0.15 + Math.random() * 0.3
        }));
      }

      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (const d of this.diyas) {
        const x = w * d.x + Math.sin(t * 0.4 + d.phase) * w * 0.02;
        const y = h * d.y + Math.sin(t * 0.7 + d.phase) * h * 0.01;
        const s = minDim * 0.06 * d.scale * (1 + f.bass * 0.12 + Math.sin(t * 2.2 + d.phase) * 0.05);

        ctx.beginPath();
        ctx.ellipse(x, y, s, s * 0.32, 0, 0, Math.PI * 2);
        ctx.fillStyle = rgba(p[2], 0.35);
        ctx.fill();
        ctx.strokeStyle = rgba(p[3], 0.3);
        ctx.lineWidth = 1;
        ctx.stroke();

        const flick = 0.75 + Math.sin(t * 9 + d.phase) * 0.12 + f.high * 0.35;
        this.drawGlow(x, y - s * 0.5, s * 2.4, p[0], 0.28 + f.bass * 0.18);
        const flameH = s * (1.1 + f.mid * 0.5) * flick;
        ctx.beginPath();
        ctx.moveTo(x, y - s * 0.35);
        ctx.quadraticCurveTo(x + s * 0.35, y - flameH * 0.55, x, y - s * 0.35 - flameH);
        ctx.quadraticCurveTo(x - s * 0.35, y - flameH * 0.55, x, y - s * 0.35);
        const fg = ctx.createLinearGradient(x, y - s * 0.35 - flameH, x, y);
        fg.addColorStop(0, rgba("#fff7d6", 0.95));
        fg.addColorStop(0.5, rgba(p[1], 0.85));
        fg.addColorStop(1, rgba(p[0], 0.15));
        ctx.fillStyle = fg;
        ctx.fill();
      }
      ctx.restore();
      this.drawDust(t, f, 0.5);
    }

    /* ---------- genre styles: classical ---------- */

    drawInk(t, f) {
      const ctx = this.ctx;
      const { w, h } = this;
      const p = this.theme.colors;
      const cx = w * 0.5;
      const cy = h * 0.48;
      const minDim = Math.min(w, h);

      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const tendrils = 7;
      for (let i = 0; i < tendrils; i++) {
        const baseA = (i / tendrils) * Math.PI * 2 + t * 0.03;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        const steps = 26;
        for (let s = 1; s <= steps; s++) {
          const k = s / steps;
          const a = baseA + Math.sin(t * 0.5 + i * 1.7 + k * 3.2) * 0.5 * k;
          const radius = minDim * 0.42 * k * (0.7 + f.bass * 0.3);
          const x = cx + Math.cos(a) * radius + Math.sin(t + s * 0.6 + i) * 10 * k;
          const y = cy + Math.sin(a) * radius * 0.85 + Math.cos(t * 0.8 + s * 0.4 + i) * 8 * k;
          ctx.lineTo(x, y);
        }
        const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, minDim * 0.45);
        grad.addColorStop(0, rgba(p[i % p.length], 0.5));
        grad.addColorStop(0.5, rgba(p[(i + 2) % p.length], 0.18));
        grad.addColorStop(1, rgba(p[i % p.length], 0));
        ctx.strokeStyle = grad;
        ctx.lineWidth = (1.4 + (i % 3)) * (1 + f.high * 0.6);
        ctx.lineCap = "round";
        ctx.stroke();
      }
      ctx.restore();

      const orbR = minDim * (0.04 + f.bass * 0.02);
      this.drawGlow(cx, cy, orbR * 5, p[1], 0.16 + f.beatPulse * 0.12);
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.beginPath();
      ctx.arc(cx, cy, orbR, 0, Math.PI * 2);
      ctx.fillStyle = rgba("#ffffff", 0.55);
      ctx.fill();
      ctx.restore();
      this.drawDust(t, f, 0.2);
    }

    drawStainedGlass(t, f) {
      const ctx = this.ctx;
      const { w, h } = this;
      const p = this.theme.colors;
      const cx = w * 0.5;
      const cy = h * 0.47;
      const R = Math.min(w, h) * 0.42;

      ctx.save();
      ctx.translate(cx, cy);
      this.drawGlow(0, 0, R * 1.6, p[1], 0.24 + f.bass * 0.14);
      ctx.rotate(t * 0.04);
      const wedges = 12;
      for (let i = 0; i < wedges; i++) {
        const a0 = (i / wedges) * Math.PI * 2;
        const a1 = ((i + 1) / wedges) * Math.PI * 2;
        const pulse = 1 + f.bass * 0.06 * Math.sin(i + t);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, R * pulse, a0, a1);
        ctx.closePath();
        const grad = ctx.createRadialGradient(0, 0, R * 0.08, 0, 0, R);
        grad.addColorStop(0, rgba(p[i % p.length], 0.55 + f.mid * 0.2));
        grad.addColorStop(0.45, rgba(p[(i + 2) % p.length], 0.3));
        grad.addColorStop(1, rgba(p[(i + 4) % p.length], 0.12));
        ctx.fillStyle = grad;
        ctx.fill();
        ctx.strokeStyle = "rgba(5,3,10,0.92)";
        ctx.lineWidth = 3.5;
        ctx.stroke();

        for (let k = 1; k <= 3; k++) {
          ctx.beginPath();
          ctx.arc(0, 0, R * k * 0.24, a0 + 0.04, a1 - 0.04);
          ctx.strokeStyle = "rgba(5,3,10,0.65)";
          ctx.lineWidth = 1.6;
          ctx.stroke();
        }
      }

      ctx.beginPath();
      ctx.arc(0, 0, R, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(5,3,10,0.9)";
      ctx.lineWidth = 6;
      ctx.stroke();

      const roseR = R * (0.17 + f.bass * 0.02);
      ctx.beginPath();
      ctx.arc(0, 0, roseR, 0, Math.PI * 2);
      const rose = ctx.createRadialGradient(0, 0, 0, 0, 0, roseR);
      rose.addColorStop(0, "rgba(255,255,255,0.9)");
      rose.addColorStop(0.4, rgba(p[1], 0.75));
      rose.addColorStop(1, rgba(p[0], 0.2));
      ctx.fillStyle = rose;
      ctx.fill();
      ctx.strokeStyle = "rgba(5,3,10,0.9)";
      ctx.lineWidth = 2.5;
      ctx.stroke();

      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + t * 0.2;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * roseR * 0.55, Math.sin(a) * roseR * 0.55, roseR * 0.12, 0, Math.PI * 2);
        ctx.fillStyle = rgba(p[(i + 2) % p.length], 0.8);
        ctx.fill();
      }
      ctx.restore();

      this.drawGlow(cx, cy, R * 1.15, p[0], 0.14 + f.bass * 0.1);
    }

    /* ---------- genre styles: folk ---------- */

    drawMandala(t, f) {
      const ctx = this.ctx;
      const { w, h } = this;
      const p = this.theme.colors;
      const cx = w * 0.5;
      const cy = h * 0.47;
      const R = Math.min(w, h) * (0.2 + f.bass * 0.02);

      ctx.save();
      ctx.translate(cx, cy);
      ctx.globalCompositeOperation = "lighter";
      for (let layer = 0; layer < 4; layer++) {
        const count = 8 + layer * 8;
        const rad = R * (0.5 + layer * 0.22);
        const rot = t * (layer % 2 ? -0.1 : 0.14) + layer;
        ctx.save();
        ctx.rotate(rot);
        for (let i = 0; i < count; i++) {
          const a = (i / count) * Math.PI * 2;
          ctx.save();
          ctx.translate(Math.cos(a) * rad, Math.sin(a) * rad);
          ctx.rotate(a);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(R * 0.09, -R * 0.05, 0, -R * 0.16);
          ctx.quadraticCurveTo(-R * 0.09, -R * 0.05, 0, 0);
          ctx.strokeStyle = rgba(p[(i + layer) % p.length], 0.4 + f.mid * 0.25);
          ctx.lineWidth = 1.3;
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(0, -R * 0.1, 1.6, 0, Math.PI * 2);
          ctx.fillStyle = rgba(p[(i + layer + 1) % p.length], 0.6);
          ctx.fill();
          ctx.restore();
        }
        ctx.beginPath();
        ctx.arc(0, 0, rad, 0, Math.PI * 2);
        ctx.strokeStyle = rgba(p[layer % p.length], 0.18);
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
      }

      const orbR = R * (0.16 + f.beatPulse * 0.05);
      this.drawGlow(0, 0, orbR * 2.6, p[0], 0.35 + f.bass * 0.2);
      ctx.beginPath();
      ctx.arc(0, 0, orbR, 0, Math.PI * 2);
      ctx.strokeStyle = rgba(p[1], 0.6);
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();

      this.drawDust(t, f, 0.3);
    }

    drawPetals(t, f, dt) {
      const ctx = this.ctx;
      const { w, h } = this;
      const p = this.theme.colors;
      const minDim = Math.min(w, h);

      ctx.save();
      for (const pt of this.petals) {
        pt.y += pt.speed * (0.6 + f.mid * 1.2) * dt;
        pt.x += (pt.drift + Math.sin(t * 0.7 + pt.phase) * 22) * dt;
        pt.rot += pt.spin * dt;
        if (pt.y > h + pt.size * 2) {
          pt.y = -pt.size * 2;
          pt.x = Math.random() * w;
        }
        if (pt.x < -pt.size * 2) pt.x = w + pt.size;
        if (pt.x > w + pt.size * 2) pt.x = -pt.size;

        const s = pt.size * (0.8 + f.bass * 0.25);
        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.rotate(pt.rot);
        ctx.beginPath();
        ctx.moveTo(0, -s);
        ctx.bezierCurveTo(s * 0.8, -s * 0.6, s * 0.7, s * 0.5, 0, s);
        ctx.bezierCurveTo(-s * 0.7, s * 0.5, -s * 0.8, -s * 0.6, 0, -s);
        ctx.fillStyle = rgba(p[pt.color % p.length], pt.alpha * (0.6 + f.high * 0.4));
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();

      this.drawGlow(w * 0.5, h * 0.5, minDim * 0.45, p[0], 0.08 + f.bass * 0.05);
      this.drawDust(t, f, 0.3);
    }

    /* ---------- genre styles: edm ---------- */

    drawTunnel(t, f) {
      const ctx = this.ctx;
      const { w, h } = this;
      const p = this.theme.colors;
      const cx = w * 0.5;
      const cy = h * 0.47;
      const minDim = Math.min(w, h);
      const freq = f.freq || [];

      ctx.save();
      ctx.translate(cx, cy);
      ctx.globalCompositeOperation = "lighter";

      const rings = 16;
      const sides = 8;
      for (let i = 0; i < rings; i++) {
        const z = ((i / rings) + t * 0.18) % 1;
        const scale = Math.pow(z, 2.4);
        const radius = minDim * (0.06 + scale * 0.7);
        const rot = t * 0.15 + i * 0.18;
        ctx.beginPath();
        for (let s = 0; s <= sides; s++) {
          const a = rot + (s / sides) * Math.PI * 2;
          const rr = radius * (1 + f.bass * 0.12 * Math.sin(s * 3 + t * 2));
          const x = Math.cos(a) * rr;
          const y = Math.sin(a) * rr * 0.85;
          if (s === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.strokeStyle = rgba(p[i % p.length], (1 - z) * 0.5 + 0.04);
        ctx.lineWidth = 1 + (1 - z) * 2.4;
        ctx.stroke();
      }

      const bars = 64;
      for (let i = 0; i < bars; i++) {
        const a = (i / bars) * Math.PI * 2 + t * 0.1;
        const v = freq.length
          ? (freq[Math.min(freq.length - 1, Math.floor((i / bars) * freq.length * 0.7))] || 0) / 255
          : 0.15 + Math.abs(Math.sin(i * 0.7 + t)) * 0.1;
        const inner = minDim * 0.11;
        const len = v * minDim * 0.24 * this.intensity;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner * 0.85);
        ctx.lineTo(Math.cos(a) * (inner + len), Math.sin(a) * (inner + len) * 0.85);
        ctx.strokeStyle = rgba(p[i % p.length], 0.55);
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      this.drawGlow(0, 0, minDim * (0.12 + f.bass * 0.05), p[0], 0.4 + f.bass * 0.2);
      ctx.beginPath();
      ctx.arc(0, 0, minDim * (0.03 + f.bass * 0.015), 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      ctx.fill();
      ctx.restore();
    }

    drawLasers(t, f) {
      const ctx = this.ctx;
      const { w, h } = this;
      const p = this.theme.colors;
      const cx = w * 0.5;
      const cy = h * 0.55;

      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      this.drawGlow(cx, cy, Math.min(w, h) * 0.6, p[0], 0.12 + f.bass * 0.08);

      const beams = 10;
      for (let i = 0; i < beams; i++) {
        const side = i % 2 ? 1 : -1;
        const originX = cx + side * w * 0.45;
        const originY = h * (i < 4 ? 0.05 : 0.95);
        const baseAngle = Math.atan2(cy - originY, cx - originX);
        const sweep = Math.sin(t * (0.7 + (i % 3) * 0.2) + i * 1.7) * 0.55;
        const a = baseAngle + sweep;
        const len = Math.hypot(w, h) * 1.1;
        const x2 = originX + Math.cos(a) * len;
        const y2 = originY + Math.sin(a) * len;
        const color = p[i % p.length];

        ctx.beginPath();
        ctx.moveTo(originX, originY);
        ctx.lineTo(x2, y2);
        ctx.strokeStyle = rgba(color, 0.06 + f.high * 0.08);
        ctx.lineWidth = 14;
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(originX, originY);
        ctx.lineTo(x2, y2);
        ctx.strokeStyle = rgba(color, 0.5 + f.high * 0.3);
        ctx.lineWidth = 1.4;
        ctx.stroke();

        this.drawGlow(originX, originY, 28, color, 0.25 + f.beatPulse * 0.3);
      }

      ctx.strokeStyle = rgba(p[1], 0.12 + f.mid * 0.08);
      ctx.lineWidth = 1;
      for (let i = 0; i < 5; i++) {
        const y = h * (0.62 + i * 0.075);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      if (f.beatPulse > 0.08) {
        ctx.fillStyle = rgba(p[0], f.beatPulse * 0.04);
        ctx.fillRect(0, 0, w, h);
      }
      ctx.restore();
    }

    /* ---------- genre styles: rock ---------- */

    drawShockwave(t, f, dt) {
      const ctx = this.ctx;
      const { w, h } = this;
      const p = this.theme.colors;
      const cx = w * 0.5;
      const cy = h * 0.47;
      const minDim = Math.min(w, h);

      if (f.beat) {
        this.shockwaves.push({
          life: 0,
          maxLife: 1.4,
          color: p[Math.floor(Math.random() * p.length)],
          spikes: Array.from({ length: 24 }, () => 0.82 + Math.random() * 0.36)
        });
        if (this.shockwaves.length > 8) this.shockwaves.shift();
      }

      ctx.save();
      ctx.translate(cx, cy);
      ctx.globalCompositeOperation = "lighter";
      for (let i = this.shockwaves.length - 1; i >= 0; i--) {
        const s = this.shockwaves[i];
        s.life += dt;
        const k = s.life / s.maxLife;
        if (k >= 1) {
          this.shockwaves.splice(i, 1);
          continue;
        }
        const base = minDim * 0.08 + minDim * 0.5 * (1 - Math.pow(1 - k, 2));
        ctx.beginPath();
        for (let j = 0; j < s.spikes.length; j++) {
          const a = (j / s.spikes.length) * Math.PI * 2 + i;
          const rr = base * s.spikes[j] * (1 + f.bass * 0.15);
          const x = Math.cos(a) * rr;
          const y = Math.sin(a) * rr;
          if (j === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.strokeStyle = rgba(s.color, (1 - k) * 0.85);
        ctx.lineWidth = 3 * (1 - k) + 1;
        ctx.stroke();
      }

      const coreR = minDim * (0.1 + f.bass * 0.03);
      const core = ctx.createRadialGradient(0, 0, coreR * 0.1, 0, 0, coreR);
      core.addColorStop(0, "rgba(6,3,6,0.95)");
      core.addColorStop(0.7, rgba(p[0], 0.35));
      core.addColorStop(1, rgba(p[1], 0.8));
      ctx.beginPath();
      ctx.arc(0, 0, coreR, 0, Math.PI * 2);
      ctx.fillStyle = core;
      ctx.fill();

      ctx.save();
      ctx.rotate(t * 0.4);
      for (let i = 0; i < 20; i++) {
        const a = (i / 20) * Math.PI * 2;
        const len = coreR * (0.2 + f.high * 0.5 + (i % 2) * 0.15);
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * coreR * 1.02, Math.sin(a) * coreR * 1.02);
        ctx.lineTo(Math.cos(a) * (coreR + len), Math.sin(a) * (coreR + len));
        ctx.strokeStyle = rgba(p[i % p.length], 0.25 + f.high * 0.4);
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
      ctx.restore();
      ctx.restore();

      this.drawDust(t, f, 0.7);
    }

    drawElectric(t, f) {
      const ctx = this.ctx;
      const { w, h } = this;
      const p = this.theme.colors;
      const cx = w * 0.5;
      const cy = h * 0.47;
      const minDim = Math.min(w, h);
      const coreR = minDim * (0.07 + f.bass * 0.02);

      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      this.drawGlow(cx, cy, coreR * 3.5, p[1], 0.3 + f.bass * 0.2);

      const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreR);
      core.addColorStop(0, "rgba(255,255,255,0.9)");
      core.addColorStop(0.5, rgba(p[1], 0.5));
      core.addColorStop(1, rgba(p[0], 0));
      ctx.beginPath();
      ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
      ctx.fillStyle = core;
      ctx.fill();

      const bolts = 6;
      for (let b = 0; b < bolts; b++) {
        const angle = t * (0.2 + b * 0.03) + b * 1.3;
        const reach = minDim * (0.24 + f.high * 0.25 + Math.random() * 0.05);
        const startR = coreR * 0.9;
        const segments = 9;
        ctx.beginPath();
        for (let s = 0; s <= segments; s++) {
          const k = s / segments;
          const a = angle + Math.sin(s * 1.7 + t * 8 + b) * 0.18;
          const rr = startR + reach * k;
          const x = cx + Math.cos(a) * rr;
          const y = cy + Math.sin(a) * rr;
          if (s === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = rgba(p[(b + 1) % p.length], 0.16);
        ctx.lineWidth = 8;
        ctx.stroke();
        ctx.strokeStyle = rgba(p[(b + 1) % p.length], 0.85);
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }

      for (let i = 0; i < 3; i++) {
        const y = h * (0.25 + i * 0.25);
        ctx.beginPath();
        ctx.moveTo(0, y);
        for (let x = 0; x <= w; x += w / 14) {
          ctx.lineTo(x, y + Math.sin(x * 0.02 + t * 9 + i) * (2 + f.high * 8));
        }
        ctx.strokeStyle = rgba(p[i % p.length], 0.1 + f.high * 0.15);
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      ctx.restore();

      if (f.beatPulse > 0.25) {
        ctx.fillStyle = rgba("#ffffff", f.beatPulse * 0.035);
        ctx.fillRect(0, 0, w, h);
      }
    }

    /* ---------- genre styles: hip-hop ---------- */

    makeSplat() {
      const p = this.theme.colors;
      return {
        x: this.w * (0.15 + Math.random() * 0.7),
        y: this.h * (0.15 + Math.random() * 0.7),
        r: Math.min(this.w, this.h) * (0.05 + Math.random() * 0.09),
        blob: Array.from({ length: 18 }, () => 0.65 + Math.random() * 0.5),
        drops: Array.from({ length: 10 }, () => {
          const a = Math.random() * Math.PI * 2;
          const dist = 1.1 + Math.random() * 1.3;
          return { x: Math.cos(a) * dist, y: Math.sin(a) * dist, r: 0.06 + Math.random() * 0.16 };
        }),
        color: p[Math.floor(Math.random() * p.length)],
        life: 0,
        hold: 1.4 + Math.random() * 1.2
      };
    }

    drawSplatter(t, f, dt) {
      const ctx = this.ctx;
      const { w, h } = this;
      const p = this.theme.colors;

      if (f.beat) {
        this.splats.push(this.makeSplat());
        if (this.splats.length > 14) this.splats.shift();
      }

      ctx.save();
      for (const s of this.splats) {
        s.life += dt;
        const alpha = clamp(1 - (s.life - s.hold) / 1.6, 0, 1);
        if (alpha <= 0) continue;
        const scale = 1 + Math.min(s.life, 0.25) * 1.2;
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.scale(scale, scale);
        ctx.globalAlpha = alpha * 0.9;

        ctx.beginPath();
        for (let i = 0; i <= s.blob.length; i++) {
          const a = (i / s.blob.length) * Math.PI * 2;
          const rr = s.r * s.blob[i % s.blob.length];
          const x = Math.cos(a) * rr;
          const y = Math.sin(a) * rr;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fillStyle = rgba(s.color, 0.8);
        ctx.fill();

        for (const d of s.drops) {
          ctx.beginPath();
          ctx.arc(d.x * s.r, d.y * s.r, d.r * s.r, 0, Math.PI * 2);
          ctx.fillStyle = rgba(s.color, 0.7);
          ctx.fill();
        }
        ctx.restore();
      }
      ctx.restore();

      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      this.drawGlow(w * 0.5, h * 0.5, Math.min(w, h) * 0.3, p[0], 0.05 + f.bass * 0.05);
      ctx.restore();
      this.drawDust(t, f, 0.4);
    }

    drawSubwoofer(t, f) {
      const ctx = this.ctx;
      const { w, h } = this;
      const p = this.theme.colors;
      const cx = w * 0.5;
      const cy = h * 0.47;
      const minDim = Math.min(w, h);
      const baseR = minDim * 0.19;
      const freq = f.freq || [];

      ctx.save();
      ctx.translate(cx, cy);

      ctx.beginPath();
      ctx.arc(0, 0, baseR * 1.28, 0, Math.PI * 2);
      ctx.fillStyle = rgba(this.theme.bg[2], 0.65);
      ctx.fill();
      ctx.strokeStyle = rgba(p[0], 0.35);
      ctx.lineWidth = 2;
      ctx.stroke();

      for (let ring = 1; ring <= 4; ring++) {
        const rr = baseR * (0.45 + ring * 0.2);
        const count = 12 + ring * 6;
        for (let i = 0; i < count; i++) {
          const a = (i / count) * Math.PI * 2 + ring * 0.2;
          ctx.beginPath();
          ctx.arc(Math.cos(a) * rr, Math.sin(a) * rr, 1.3, 0, Math.PI * 2);
          ctx.fillStyle = rgba(p[(i + ring) % p.length], 0.25);
          ctx.fill();
        }
      }

      const coneR = baseR * (1 + f.bass * 0.14 + f.beatPulse * 0.05);
      const cone = ctx.createRadialGradient(0, 0, 0, 0, 0, coneR);
      cone.addColorStop(0, rgba("#ffffff", 0.9));
      cone.addColorStop(0.15, rgba(p[1], 0.75));
      cone.addColorStop(0.6, rgba(p[0], 0.35));
      cone.addColorStop(1, rgba(this.theme.bg[2], 0.9));
      ctx.beginPath();
      ctx.arc(0, 0, coneR, 0, Math.PI * 2);
      ctx.fillStyle = cone;
      ctx.fill();

      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(0, 0, coneR * (0.35 + i * 0.18), 0, Math.PI * 2);
        ctx.strokeStyle = rgba(p[(i + 2) % p.length], 0.4);
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      for (let i = 0; i < 4; i++) {
        const rr = baseR * (1.5 + ((t * 0.5 + i * 0.25) % 1) * 1.6);
        ctx.beginPath();
        ctx.arc(0, 0, rr, 0, Math.PI * 2);
        ctx.strokeStyle = rgba(p[i % p.length], 0.12 + f.bass * 0.15);
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      ctx.restore();

      const bars = 48;
      const bw = w / bars;
      for (let i = 0; i < bars; i++) {
        const v = freq.length
          ? (freq[Math.min(freq.length - 1, Math.floor((i / bars) * freq.length * 0.8))] || 0) / 255
          : 0.15 + Math.abs(Math.sin(t + i)) * 0.1;
        const bh = v * h * 0.18 * this.intensity + 2;
        ctx.fillStyle = rgba(p[i % p.length], 0.5);
        ctx.fillRect(i * bw + 1, h - bh, Math.max(1, bw - 2), bh);
      }
    }

    /* ---------- genre styles: ambient / retro ---------- */

    drawNebula(t, f) {
      const ctx = this.ctx;
      const { w, h } = this;
      const p = this.theme.colors;
      const minDim = Math.min(w, h);

      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const clouds = [
        { x: 0.32, y: 0.4, r: 0.42, c: 0, s: 0.05 },
        { x: 0.66, y: 0.5, r: 0.36, c: 1, s: -0.04 },
        { x: 0.5, y: 0.35, r: 0.3, c: 2, s: 0.07 },
        { x: 0.2, y: 0.62, r: 0.26, c: 3, s: -0.06 },
        { x: 0.78, y: 0.32, r: 0.22, c: 4, s: 0.05 }
      ];
      for (const c of clouds) {
        const x = w * (c.x + Math.sin(t * c.s + c.c * 1.7) * 0.05);
        const y = h * (c.y + Math.cos(t * c.s * 1.4 + c.c) * 0.06);
        this.drawGlow(x, y, minDim * c.r * (1 + f.bass * 0.08), p[c.c % p.length], 0.09 + f.mid * 0.05);
      }
      for (const star of this.stars) {
        const tw = 0.25 + 0.6 * Math.abs(Math.sin(t * star.speed + star.phase));
        ctx.beginPath();
        ctx.arc(star.x * w, star.y * h, star.size, 0, Math.PI * 2);
        ctx.fillStyle = rgba("#ffffff", tw * 0.4);
        ctx.fill();
      }
      ctx.restore();
      this.drawDust(t, f, 0.25);
    }

    drawVhs(t, f) {
      const ctx = this.ctx;
      const { w, h } = this;
      const p = this.theme.colors;
      const cx = w * 0.5;
      const cy = h * 0.47;
      const minDim = Math.min(w, h);

      ctx.save();
      const rings = [
        { dx: -9, dy: 3, color: "#ff2d55", alpha: 0.38, width: 2.6 },
        { dx: 0, dy: 0, color: "#ffffff", alpha: 0.58, width: 2 },
        { dx: 9, dy: -3, color: "#00e5ff", alpha: 0.38, width: 2.6 }
      ];
      for (const r of rings) {
        ctx.beginPath();
        ctx.arc(cx + r.dx, cy + r.dy, minDim * (0.2 + f.bass * 0.025), 0, Math.PI * 2);
        ctx.strokeStyle = rgba(r.color, r.alpha);
        ctx.lineWidth = r.width;
        ctx.stroke();
      }

      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.arc(cx, cy, minDim * (0.06 + i * 0.032) + Math.sin(t * 0.8 + i) * 3, 0, Math.PI * 2);
        ctx.strokeStyle = rgba(p[i % p.length], 0.12 + f.mid * 0.12);
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }

      for (let i = 0; i < 3; i++) {
        const phase = t * (0.35 + i * 0.12) + i * 1.7;
        const y = ((Math.sin(phase) * 0.5 + 0.5) * 0.8 + 0.1) * h;
        const barH = 3 + (Math.sin(phase * 2.3) * 0.5 + 0.5) * 14;
        ctx.fillStyle = rgba("#ffffff", 0.03 + f.high * 0.04);
        ctx.fillRect(0, y, w, barH);
        ctx.fillStyle = rgba(p[i % p.length], 0.06 + f.mid * 0.05);
        ctx.fillRect(0, y + barH, w, 1.5);
      }

      ctx.globalAlpha = 0.14;
      ctx.fillStyle = "#000";
      for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1);
      ctx.globalAlpha = 1;

      const bandY = ((t * 0.12) % 1.2 - 0.1) * h;
      const band = ctx.createLinearGradient(0, bandY - 30, 0, bandY + 30);
      band.addColorStop(0, "rgba(255,255,255,0)");
      band.addColorStop(0.5, "rgba(255,255,255,0.08)");
      band.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = band;
      ctx.fillRect(0, bandY - 30, w, 60);

      if (f.beatPulse > 0.12) {
        for (let i = 0; i < 5; i++) {
          const sy = Math.random() * h;
          const sh = 2 + Math.random() * 14;
          const shift = (Math.random() - 0.5) * 60 * f.beatPulse;
          ctx.drawImage(this.canvas, 0, sy, w, sh, shift, sy, w, sh);
        }
      }
      ctx.restore();

      if (this.noisePattern) {
        ctx.save();
        ctx.globalAlpha = 0.06;
        ctx.fillStyle = this.noisePattern;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }
    }

    /* ---------- main draw ---------- */

    draw(now, f, dt) {
      this.clock += dt;
      const t = this.clock;
      this.drawBackdrop(f);

      if (f.beat) {
        const c = this.getCenter();
        this.spawnWave(c.x, c.y, this.theme.colors[Math.floor(Math.random() * 3)], f.beatStrength || 0.5);
      }

      switch (this.style) {
        case "spectrum": this.drawSpectrum(t, f); break;
        case "particles": this.drawParticles(t, f, dt); break;
        case "orbit": this.drawOrbit(t, f); break;
        case "warp": this.drawWarp(t, f, dt); break;
        case "retro": this.drawRetro(t, f); break;
        case "bubbles": this.drawBubbles(t, f, dt); break;
        case "confetti": this.drawConfetti(t, f, dt); break;
        case "rings": this.drawRings(t, f, dt); break;
        case "rain": this.drawRain(t, f, dt); break;
        case "cozy": this.drawCozy(t, f); break;
        case "tape": this.drawTape(t, f); break;
        case "halo": this.drawHalo(t, f); break;
        case "diya": this.drawDiya(t, f); break;
        case "ink": this.drawInk(t, f); break;
        case "stainedglass": this.drawStainedGlass(t, f); break;
        case "mandala": this.drawMandala(t, f); break;
        case "petals": this.drawPetals(t, f, dt); break;
        case "tunnel": this.drawTunnel(t, f); break;
        case "lasers": this.drawLasers(t, f); break;
        case "shockwave": this.drawShockwave(t, f, dt); break;
        case "electric": this.drawElectric(t, f); break;
        case "splatter": this.drawSplatter(t, f, dt); break;
        case "subwoofer": this.drawSubwoofer(t, f); break;
        case "nebula": this.drawNebula(t, f); break;
        case "vhs": this.drawVhs(t, f); break;
        default: this.drawAurora(t, f); break;
      }

      this.drawWaves(dt);

      const ctx = this.ctx;
      if (f.beatPulse > 0.01) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.fillStyle = rgba(this.theme.colors[0], f.beatPulse * 0.045);
        ctx.fillRect(0, 0, this.w, this.h);
        ctx.restore();
      }

      if (this.noisePattern) {
        ctx.save();
        ctx.globalCompositeOperation = "overlay";
        ctx.globalAlpha = 0.028;
        ctx.fillStyle = this.noisePattern;
        ctx.fillRect(0, 0, this.w, this.h);
        ctx.restore();
      }
    }
  }

  window.DrpVisualizer = { Visualizer, THEMES };
})();