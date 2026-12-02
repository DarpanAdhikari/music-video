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