/* ============================================================
   Drp — overlay manager
   Timeline clips, stage placement, and canvas compositing for
   image / video overlays.
   ============================================================ */
(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const MIN_CLIP = 0.2;
  const MAX_OVERLAYS = 80;

  const IMAGE_RE = /\.(png|jpe?g|gif|webp|avif|bmp|svg)$/i;
  const VIDEO_RE = /\.(mp4|m4v|mov|webm|mkv|ogv)$/i;

  const TYPE_LABELS = { image: "Image", video: "Video", text: "Text" };

  const FONT_STACKS = {
    display: '"Outfit", "Inter", system-ui, sans-serif',
    sans: '"Inter", system-ui, sans-serif',
    serif: 'Georgia, "Times New Roman", serif',
    mono: '"JetBrains Mono", "Courier New", monospace'
  };

  const clamp01 = (v) => Math.min(1, Math.max(0, v));
  const easeOut = (v) => 1 - Math.pow(1 - v, 3);

  function makeTextOverlay(id, duration) {
    return {
      id,
      name: "Your title",
      type: "text",
      text: "Your title",
      lines: null,
      lyricName: "",
      font: "display",
      fontSize: 72,
      weight: 700,
      lineHeight: 1.22,
      align: "center",
      color: "#ffffff",
      animation: "fade",
      shadow: true,
      stroke: true,
      uppercase: false,
      showNextLine: false,
      letterSpacing: 0,
      start: 0,
      end: Math.max(0, duration || 0),
      full: true,
      x: 0.5,
      y: 0.5,
      scale: 1,
      rotation: 0,
      opacity: 1,
      fit: "contain",
      visible: true,
      ready: true,
      naturalW: 0,
      naturalH: 0,
      thumb: "",
      duration: 0
    };
  }

  const EYE_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z"/><circle cx="12" cy="12" r="2.6"/></svg>';
  const EYE_OFF_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18M10.6 6.2A10.8 10.8 0 0112 6c6 0 9.5 6 9.5 6a16 16 0 01-3 3.6M6.4 6.4A16.7 16.7 0 002.5 12s3.5 6 9.5 6a10 10 0 004.2-.9"/></svg>';
  const VIDEO_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="13" height="14" rx="2"/><path d="M16 10l5-3v10l-5-3"/></svg>';

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (ch) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[ch]));
  }

  function formatTime(sec) {
    if (!isFinite(sec) || sec < 0) sec = 0;
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  function roundTime(value) {
    return Math.round(value * 10) / 10;
  }

  class OverlayManager {
    constructor(options) {
      this.canvas = options.canvas;
      this.ctx = this.canvas.getContext("2d");
      this.stageFrame = options.stageFrame;
      this.getTime = options.getTime;
      this.getDuration = options.getDuration;
      this.seekTo = options.seekTo;
      this.isPlaying = options.isPlaying;
      this.isExporting = options.isExporting;
      this.toast = options.toast;

      this.overlays = [];
      this.selectedId = null;
      this.seq = 0;
      this.clipboard = null;
      this.drag = null;
      this.tlDrag = null;
      this.scrub = null;
      this._lastActive = null;
      this._lastPlayheadPaint = 0;
      this._lastStageInteraction = 0;
      this._lastTextBoxPaint = 0;
      this._textEditorId = null;
      this._rulerDuration = -1;
      this._lastDuration = -1;
      this._measureCanvas = null;

      this.dom = {
        addOverlayBtn: $("addOverlayBtn"),
        addTextBtn: $("addTextBtn"),
        addSpeakerBtn: $("addSpeakerBtn"),
        overlayInput: $("overlayInput"),
        overlayList: $("overlayList"),
        overlayCount: $("overlayCount"),
        overlayEditor: $("overlayEditor"),
        ovEditorName: $("ovEditorName"),
        ovEditorType: $("ovEditorType"),
        ovTextPanel: $("ovTextPanel"),
        ovPresetRow: $("ovPresetRow"),
        ovText: $("ovText"),
        ovFont: $("ovFont"),
        ovAnim: $("ovAnim"),
        ovFontSize: $("ovFontSize"),
        ovFontSizeValue: $("ovFontSizeValue"),
        ovShadow: $("ovShadow"),
        ovStroke: $("ovStroke"),
        ovUppercase: $("ovUppercase"),
        ovNextLine: $("ovNextLine"),
        ovAlignGroup: $("ovAlignGroup"),
        ovPosRow: $("ovPosRow"),
        ovColorRow: $("ovColorRow"),
        ovColor: $("ovColor"),
        ovLyricsBtn: $("ovLyricsBtn"),
        ovLyricsInput: $("ovLyricsInput"),
        ovLyricsStatus: $("ovLyricsStatus"),
        ovLyricsClear: $("ovLyricsClear"),
        ovFull: $("ovFull"),
        ovStart: $("ovStart"),
        ovEnd: $("ovEnd"),
        ovFitRow: $("ovFitRow"),
        ovFitGroup: $("ovFitGroup"),
        ovOpacity: $("ovOpacity"),
        ovOpacityValue: $("ovOpacityValue"),
        ovScale: $("ovScale"),
        ovScaleValue: $("ovScaleValue"),
        ovRotation: $("ovRotation"),
        ovRotationValue: $("ovRotationValue"),
        ovMotionRow: $("ovMotionRow"),
        ovMotion: $("ovMotion"),
        ovMotionAmount: $("ovMotionAmount"),
        ovMotionAmountValue: $("ovMotionAmountValue"),
        ovAddEffect: $("ovAddEffect"),
        ovEffectsList: $("ovEffectsList"),
        ovDuplicate: $("ovDuplicate"),
        ovForward: $("ovForward"),
        ovBackward: $("ovBackward"),
        ovRemove: $("ovRemove"),
        ovReset: $("ovReset"),
        overlayEditLayer: $("overlayEditLayer"),
        ovBox: $("ovBox"),
        ovBoxLabel: $("ovBoxLabel"),
        overlayTracks: $("overlayTracks"),
        tlEmpty: $("tlEmpty"),
        tlEmptyLane: $("tlEmptyLane"),
        tlRuler: $("tlRuler"),
        tlAudioLane: $("tlAudioLane"),
        tlPlayhead: $("tlPlayhead"),
        timelineScroll: $("timelineScroll"),
        timelineStatus: $("timelineStatus"),
        overlayMedia: $("overlayMedia")
      };

      this._onDragMove = this.onDragMove.bind(this);
      this._onDragEnd = this.onDragEnd.bind(this);
      this._onKeyDown = this.onKeyDown.bind(this);
      this._onTimelineMove = this.onTimelineMove.bind(this);
      this._onTimelineEnd = this.onTimelineEnd.bind(this);
      this._onScrubMove = this.onScrubMove.bind(this);
      this._onScrubEnd = this.onScrubEnd.bind(this);

      this._onFullscreenChange = () => this.updateEditLayer();

      this.bind();
      document.addEventListener("fullscreenchange", this._onFullscreenChange);
      document.addEventListener("webkitfullscreenchange", this._onFullscreenChange);
      this.renderList();
      this.buildTimeline();
      this.updateEditor();
      this.updateRuler();
      this.updatePlayhead();

      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(() => {
          const selected = this.getSelected();
          if (selected && selected.type === "text") this.updateEditLayer();
        }).catch(() => {});
      }

      if (window.ResizeObserver) {
        this._resizeObserver = new ResizeObserver(() => {
          this.updateEditLayer();
          this.updatePlayhead();
        });
        this._resizeObserver.observe(this.stageFrame);
        this._resizeObserver.observe(this.dom.timelineScroll);
      } else {
        this._onResize = () => {
          this.updateEditLayer();
          this.updatePlayhead();
        };
        window.addEventListener("resize", this._onResize);
      }
    }

    /* ---------- public API ---------- */

    setDuration(seconds) {
      const duration = Math.max(0, Number(seconds) || 0);
      if (Math.abs(duration - this._lastDuration) < 0.001) return;
      this._lastDuration = duration;

      this.overlays.forEach((ov) => {
        if (ov.full) {
          ov.start = 0;
          ov.end = duration;
        } else if (duration <= 0) {
          ov.start = 0;
          ov.end = 0;
        } else {
          if (ov.end > duration) ov.end = duration;
          if (ov.end < MIN_CLIP) {
            ov.start = 0;
            ov.end = duration;
          }
          if (ov.start > ov.end - Math.min(MIN_CLIP, duration)) {
            ov.start = Math.max(0, ov.end - Math.min(MIN_CLIP, duration));
          }
        }
      });

      this.updateRuler(true);
      this.updateTimelineClips();
      this.updateEditor();
      this.updateEditLayer();
      this.updatePlayhead();
    }

    hasUnready() {
      return this.overlays.some((ov) => {
        if (!ov.visible) return false;
        if (!ov.ready) return true;
        return ov.type === "video" && (!ov.el || ov.el.readyState < 2);
      });
    }

    onSeek() {
      this.syncVideos(true);
      this.updateEditLayer();
      this.updatePlayhead();
    }

    update(now) {
      const selected = this.getSelected();
      const currentTime = this.getTime();
      const active = !!(selected && this.isActive(selected, currentTime));
      if (active !== this._lastActive) {
        this._lastActive = active;
        this.updateEditLayer();
      }

      if (selected && selected.type === "text" && !this.isExporting() && now - this._lastTextBoxPaint > 120) {
        this._lastTextBoxPaint = now;
        this.updateEditLayer();
      }

      if (now - this._lastPlayheadPaint > 70) {
        this._lastPlayheadPaint = now;
        this.updatePlayhead();
      }

      this.syncVideos(false);
    }

    draw(features) {
      const t = this.getTime();
      const cw = this.canvas.width;
      const ch = this.canvas.height;
      if (!cw || !ch) return;

      for (let i = this.overlays.length - 1; i >= 0; i--) {
        const ov = this.overlays[i];
        if (!ov.ready || !this.isActive(ov, t)) continue;

        if (ov.type === "text") {
          this.drawTextOverlay(ov, t, cw, ch, features);
          continue;
        }

        const el = ov.el;
        if (!el) continue;
        if (ov.type === "video" && el.readyState < 2) continue;

        const size = this.getDrawSize(ov, cw, ch);
        if (!(size.w > 0) || !(size.h > 0)) continue;

        this.ctx.save();
        this.ctx.globalAlpha = ov.opacity;
        this.ctx.globalCompositeOperation = "source-over";
        this.ctx.translate(ov.x * cw, ov.y * ch);
        const motion = this.getEffectState(ov, t, features);
        this.ctx.globalAlpha *= motion.opacity;
        this.ctx.translate(motion.x, motion.y);
        this.ctx.rotate(((ov.rotation + motion.rotation) * Math.PI) / 180);
        this.ctx.scale(motion.scale, motion.scale);
        try {
          this.ctx.drawImage(el, -size.w / 2, -size.h / 2, size.w, size.h);
        } catch (e) { /* frame not ready */ }
        if (ov.speaker) this.drawSpeakerEffects(t, features, size, cw, ch);
        this.ctx.restore();
      }
    }

    drawSpeakerEffects(t, features, size, cw, ch) {
      const ctx = this.ctx;
      const level = clamp(((features && features.bass) || 0.25) * 0.75 + ((features && features.mid) || 0.2) * 0.25, 0.12, 1);
      const radius = Math.max(size.w, size.h) * 0.58;
      const cycle = (t * (0.75 + level * 0.5)) % 1;
      ctx.save();
      ctx.globalAlpha *= 0.58;
      for (let i = 0; i < 3; i++) {
        const p = (cycle + i / 3) % 1;
        ctx.beginPath();
        ctx.arc(size.w * 0.5, size.h * 0.52, radius * (0.35 + p * 1.6), -0.78, 0.78);
        ctx.strokeStyle = i % 2 ? "#67e8f9" : "#ffd166";
        ctx.lineWidth = Math.max(1, size.w * 0.018 * (1 - p));
        ctx.globalAlpha = (1 - p) * 0.55;
        ctx.stroke();
      }
      for (let i = 0; i < 7; i++) {
        const p = (cycle * 0.8 + i / 7) % 1;
        const angle = -0.72 + (i / 6) * 1.44;
        const distance = radius * (0.45 + p * 1.7);
        ctx.beginPath();
        ctx.arc(size.w * 0.5 + Math.cos(angle) * distance, size.h * 0.52 + Math.sin(angle) * distance, Math.max(1, size.w * 0.025 * (1 - p)), 0, Math.PI * 2);
        ctx.fillStyle = i % 2 ? "#67e8f9" : "#ffd166";
        ctx.globalAlpha = (1 - p) * 0.85;
        ctx.fill();
      }
      ctx.restore();
    }

    addSpeaker() {
      if (this.isExporting()) { this.toast("Stop the export before adding a speaker.", "info"); return; }
      if (this.overlays.length >= MAX_OVERLAYS) { this.toast(`You can add up to ${MAX_OVERLAYS} clips.`, "info"); return; }
      const id = `ov-${++this.seq}`;
      const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 260"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="#282133"/><stop offset="1" stop-color="#090710"/></linearGradient></defs><rect x="10" y="8" width="160" height="244" rx="20" fill="url(#g)" stroke="#ffd166" stroke-width="5"/><circle cx="90" cy="82" r="35" fill="#17111f" stroke="#67e8f9" stroke-width="5"/><circle cx="90" cy="82" r="12" fill="#67e8f9"/><circle cx="90" cy="182" r="52" fill="#17111f" stroke="#ff7a59" stroke-width="7"/><circle cx="90" cy="182" r="19" fill="#ff7a59"/></svg>';
      const url = `data:image/svg+xml,${encodeURIComponent(svg)}`;
      const ov = { id, name: "Reactive speaker", trackId: id, trackName: "Reactive speaker", type: "image", url, el: null, ready: false, naturalW: 180, naturalH: 260, duration: 0, start: 0, end: this.getDuration() || 0, full: true, x: 0.22 + Math.random() * 0.56, y: 0.24 + Math.random() * 0.52, scale: 0.65, rotation: 0, opacity: 1, fit: "contain", visible: true, thumb: "", speaker: true, motion: "none", motionAmount: 0.5 };
      this.overlays.unshift(ov); this.selectedId = ov.id; this.loadMedia(ov); this.renderList(); this.buildTimeline(); this.updateEditor(); this.updateEditLayer();
      this.toast("Speaker added at a random position. Drag it to arrange; add more speakers as needed.", "success");
    }

    consumeStageClick() {
      return performance.now() - this._lastStageInteraction < 350;
    }

    /* ---------- text overlays ---------- */

    addText() {
      if (this.isExporting()) {
        this.toast("Stop the export before adding text.", "info");
        return;
      }
      if (this.overlays.length >= MAX_OVERLAYS) {
        this.toast(`You can add up to ${MAX_OVERLAYS} clips.`, "info");
        return;
      }

      const ov = makeTextOverlay(`ov-${++this.seq}`, this.getDuration());
      ov.trackId = ov.id;
      ov.trackName = ov.name;
      this.overlays.unshift(ov);
      this.selectedId = ov.id;
      this.renderList();
      this.buildTimeline();
      this.updateEditor();
      this.updateEditLayer();

      if (this.dom.ovText) {
        this.dom.ovText.focus();
        this.dom.ovText.select();
      }
      this.toast("Text overlay added. Type in the panel or import lyrics.", "success");
    }

    syncTextName(ov) {
      if (!ov || ov.type !== "text") return;
      if (ov.lines && ov.lines.length) {
        ov.name = (ov.lyricName || "Lyrics").slice(0, 40);
      } else {
        const first = String(ov.text || "").replace(/\r/g, "").split("\n")
          .map((row) => row.trim()).find(Boolean);
        ov.name = first ? first.slice(0, 40) : "Text";
      }

      const trackId = ov.trackId || ov.id;
      const hasBase = this.overlays.some((entry) => entry.id === trackId);
      if (!hasBase || ov.id === trackId) {
        this.overlays.forEach((entry) => {
          if ((entry.trackId || entry.id) === trackId) entry.trackName = ov.name;
        });
      }
      this.buildTimeline();
    }

    textFont(ov, ch) {
      const px = Math.max(6, ((ov.fontSize || 72) * ch) / 720);
      return {
        px,
        family: FONT_STACKS[ov.font] || FONT_STACKS.display,
        weight: ov.weight || 700
      };
    }

    displayText(ov, text) {
      return ov.uppercase ? String(text).toUpperCase() : String(text);
    }

    lyricRows(ov, t) {
      if (!ov.lines || !ov.lines.length) return null;
      let index = -1;
      for (let i = 0; i < ov.lines.length; i++) {
        if (ov.lines[i].start <= t + 0.001) index = i;
        else break;
      }
      if (index < 0) return [];

      const current = ov.lines[index];
      const rows = [{
        text: this.displayText(ov, current.text),
        start: current.start,
        end: current.end,
        secondary: false
      }];

      const next = ov.lines[index + 1];
      if (ov.showNextLine && next) {
        rows.push({
          text: this.displayText(ov, next.text),
          start: next.start,
          end: next.end,
          secondary: true
        });
      }
      return rows;
    }

    buildTextRows(ov, t) {
      const lyricRows = this.lyricRows(ov, t);
      if (lyricRows) return lyricRows;

      const rows = String(ov.text || "").replace(/\r/g, "").split("\n")
        .filter((row) => row.trim().length);
      return rows.map((row) => ({
        text: this.displayText(ov, row),
        start: ov.start,
        end: ov.end,
        secondary: false
      }));
    }

    measurementRows(ov, t) {
      let rows = this.buildTextRows(ov, t);
      if (!rows.length && ov.lines && ov.lines.length) {
        const first = ov.lines[0];
        rows = [{
          text: this.displayText(ov, first.text),
          start: first.start,
          end: first.end,
          secondary: false
        }];
        if (ov.showNextLine && ov.lines[1]) {
          rows.push({
            text: this.displayText(ov, ov.lines[1].text),
            start: ov.lines[1].start,
            end: ov.lines[1].end,
            secondary: true
          });
        }
      }
      if (!rows.length) {
        rows = [{ text: ov.uppercase ? "TEXT" : "Text", start: ov.start, end: ov.end, secondary: false }];
      }
      return rows;
    }

    measureCanvasCtx() {
      if (!this._measureCanvas) {
        this._measureCanvas = document.createElement("canvas");
        this._measureCanvas.width = 8;
        this._measureCanvas.height = 8;
      }
      return this._measureCanvas.getContext("2d");
    }

    measureTextOverlay(ov, cw, ch, t) {
      const { px, family, weight } = this.textFont(ov, ch);
      const rows = this.measurementRows(ov, t);
      const ctx = this.measureCanvasCtx();

      ctx.font = `${weight} ${px}px ${family}`;
      if ("letterSpacing" in ctx) ctx.letterSpacing = `${ov.letterSpacing || 0}px`;
      let maxW = 0;
      rows.forEach((row) => {
        maxW = Math.max(maxW, ctx.measureText(row.text || " ").width);
      });
      if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";

      const fit = maxW > cw * 0.84 ? Math.max(0.2, (cw * 0.84) / maxW) : 1;
      const finalPx = px * fit;
      const lineH = finalPx * (ov.lineHeight || 1.22);
      const pad = finalPx * 0.4;
      return { w: Math.max(finalPx, maxW * fit + pad * 2), h: rows.length * lineH + pad * 2, px: finalPx };
    }

    getEffectState(ov, t, features) {
      const state = { scale: 1, rotation: 0, x: 0, y: 0, opacity: 1 };
      const audioEnergy = clamp((features && (features.bass * 0.65 + features.mid * 0.35)) || 0.35, 0.12, 1);
      const effects = (ov.effects || []).slice();
      if (ov.motion && ov.motion !== "none") effects.push({ type: ov.motion, amount: ov.motionAmount == null ? 0.5 : ov.motionAmount, opacity: 1, start: ov.start, end: ov.end, _legacy: true });
      effects.forEach((effect, index) => {
        if (t < effect.start || t > effect.end) return;
        const amount = clamp(Number(effect.amount) || 0, 0, 1) * clamp(Number(effect.opacity == null ? 1 : effect.opacity), 0, 1);
        const phase = (t - effect.start) * (effect.type === "vibrate" ? 32 : 2.4) + index * 0.61;
        if (effect.type === "zoom") state.scale *= 1 + Math.sin(phase) * amount * 0.16 * audioEnergy;
        if (effect.type === "vibrate") { state.x += Math.sin(phase) * amount * 8 * audioEnergy; state.y += Math.cos(phase * 1.37) * amount * 6 * audioEnergy; }
        if (effect.type === "rotate") state.rotation += Math.sin(phase) * amount * 12 * audioEnergy;
        if (effect.type === "pulse") state.opacity *= 1 - amount * (0.5 + 0.5 * Math.sin(phase));
      });
      return state;
    }

    drawTextOverlay(ov, t, cw, ch, features) {
      const rows = this.buildTextRows(ov, t);
      if (!rows.length) return;

      const ctx = this.ctx;
      const paused = !this.isPlaying();
      const font = this.textFont(ov, ch);
      let px = font.px;
      const family = font.family;
      const weight = font.weight;
      const align = ov.align || "center";
      const color = ov.color || "#ffffff";
      const motion = this.getEffectState(ov, t, features);

      ctx.save();
      ctx.globalCompositeOperation = "source-over";
      ctx.translate(ov.x * cw, ov.y * ch);
      ctx.translate(motion.x, motion.y);
      ctx.rotate(((ov.rotation + motion.rotation) * Math.PI) / 180);
      ctx.scale(ov.scale * motion.scale, ov.scale * motion.scale);
      ctx.font = `${weight} ${px}px ${family}`;
      ctx.textBaseline = "middle";
      if ("letterSpacing" in ctx) ctx.letterSpacing = `${ov.letterSpacing || 0}px`;

      let widths = rows.map((row) => ctx.measureText(row.text || " ").width);
      const rawWidth = Math.max(...widths, px * 0.5);
      if (rawWidth > cw * 0.84) {
        px *= Math.max(0.2, (cw * 0.84) / rawWidth);
        ctx.font = `${weight} ${px}px ${family}`;
        widths = rows.map((row) => ctx.measureText(row.text || " ").width);
      }

      const blockW = Math.max(...widths, px * 0.5);
      const blockH = rows.length * px * (ov.lineHeight || 1.22);
      const lineH = px * (ov.lineHeight || 1.22);
      const anchorX = align === "left" ? -blockW / 2 : align === "right" ? blockW / 2 : 0;
      ctx.textAlign = align;

      rows.forEach((row, index) => {
        if (!row.text) return;

        const elapsed = Math.max(0, t - row.start);
        const duration = Math.max(0.35, row.end - row.start);
        const appear = clamp01(elapsed / 0.42);
        const eased = easeOut(appear);
        let alpha;
        let dy = 0;

        if (row.secondary) {
          const parentElapsed = Math.max(0, t - rows[0].start);
          alpha = 0.45 * easeOut(clamp01(parentElapsed / 0.42));
        } else {
          alpha = eased;
        }

        if (ov.animation === "none" && !row.secondary) alpha = 1;
        if (ov.animation === "rise") dy = (1 - eased) * px * 0.32;
        if (row.secondary) dy = 0;
        if (paused) {
          alpha = row.secondary ? 0.45 : 1;
          dy = 0;
        }

        let text = row.text;
        if (ov.animation === "typewriter" && !row.secondary && !paused) {
          const reveal = clamp01(elapsed / Math.max(0.3, duration * 0.55));
          text = row.text.slice(0, Math.max(0, Math.floor(reveal * row.text.length)));
        }

        const y = -blockH / 2 + lineH * (index + 0.5) + dy;

        ctx.save();
        ctx.globalAlpha = clamp01(ov.opacity) * motion.opacity * alpha;

        if (ov.animation === "wordpop" && !row.secondary && !paused) {
          this.paintWords(ctx, text, anchorX, y, px, color, ov, elapsed, index);
        } else if (ov.animation === "karaoke" && !row.secondary && !paused) {
          const progress = clamp01((t - row.start) / duration);
          this.paintKaraoke(ctx, text, anchorX, y, px, color, ov, progress);
        } else {
          this.paintLine(ctx, text, anchorX, y, px, color, ov);
        }

        if (ov.animation === "typewriter" && !row.secondary && !paused && text.length < row.text.length && Math.floor(t * 3) % 2 === 0) {
          const fullW = widths[index];
          const partW = ctx.measureText(text).width;
          let caretX = anchorX;
          if (align === "center") caretX = anchorX - fullW / 2 + partW + px * 0.04;
          else if (align === "right") caretX = anchorX - fullW + partW + px * 0.04;
          else caretX = anchorX + partW + px * 0.04;
          ctx.fillStyle = color;
          ctx.fillRect(caretX, y - px * 0.42, Math.max(2, px * 0.07), px * 0.84);
        }

        ctx.restore();
      });

      if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
      ctx.restore();
    }

    paintLine(ctx, text, x, y, px, color, ov) {
      if (!text) return;
      if (ov.shadow) {
        ctx.shadowColor = "rgba(0,0,0,0.5)";
        ctx.shadowBlur = px * 0.32;
        ctx.shadowOffsetY = px * 0.06;
      }
      if (ov.stroke) {
        ctx.lineJoin = "round";
        ctx.lineWidth = Math.max(1, px * 0.09);
        ctx.strokeStyle = "rgba(0,0,0,0.58)";
        ctx.strokeText(text, x, y);
      }
      ctx.fillStyle = color;
      ctx.fillText(text, x, y);
      if (ov.shadow) {
        ctx.shadowColor = "transparent";
        ctx.shadowBlur = 0;
        ctx.shadowOffsetY = 0;
      }
    }

    paintKaraoke(ctx, text, x, y, px, color, ov, progress) {
      const baseAlpha = ctx.globalAlpha;
      const highlight = String(color).toLowerCase() === "#ffd166" ? "#ffffff" : "#ffd166";

      ctx.globalAlpha = baseAlpha * 0.32;
      this.paintLine(ctx, text, x, y, px, color, ov);
      if (progress <= 0) {
        ctx.globalAlpha = baseAlpha;
        return;
      }

      const width = ctx.measureText(text).width;
      let left = x;
      if (ctx.textAlign === "center") left = x - width / 2;
      else if (ctx.textAlign === "right") left = x - width;

      ctx.save();
      ctx.beginPath();
      ctx.rect(left - px * 0.04, y - px * 0.75, width * progress + px * 0.04, px * 1.5);
      ctx.clip();
      ctx.globalAlpha = baseAlpha;
      this.paintLine(ctx, text, x, y, px, highlight, ov);
      ctx.restore();
      ctx.globalAlpha = baseAlpha;
    }

    paintWords(ctx, text, x, y, px, color, ov, elapsed, rowIndex) {
      const parts = text.split(/(\s+)/);
      const fullWidth = ctx.measureText(text).width;
      let cursor = x;
      if (ctx.textAlign === "center") cursor = x - fullWidth / 2;
      else if (ctx.textAlign === "right") cursor = x - fullWidth;

      const baseAlpha = ctx.globalAlpha;
      const offset = rowIndex * 0.08;
      let wordIndex = 0;
      ctx.textAlign = "left";

      parts.forEach((part) => {
        const width = ctx.measureText(part).width;
        if (part.trim()) {
          const appear = clamp01((elapsed - offset - wordIndex * 0.045) / 0.3);
          const eased = easeOut(appear);
          ctx.globalAlpha = baseAlpha * eased;
          this.paintLine(ctx, part, cursor, y + (1 - eased) * px * 0.22, px, color, ov);
          wordIndex++;
        }
        cursor += width;
      });

      ctx.globalAlpha = baseAlpha;
      ctx.textAlign = ov.align || "center";
    }

    applyTextPreset(preset) {
      const ov = this.getSelected();
      if (!ov || ov.type !== "text") return;

      const presets = {
        title: { text: "YOUR TITLE", font: "display", fontSize: 82, weight: 800, uppercase: true, animation: "fade", align: "center", x: 0.5, y: 0.42, shadow: true, stroke: false, letterSpacing: 1, showNextLine: false, scale: 1 },
        artist: { text: "Artist Name", font: "sans", fontSize: 38, weight: 500, uppercase: false, animation: "rise", align: "center", x: 0.5, y: 0.54, shadow: true, stroke: false, letterSpacing: 0.5, showNextLine: false, scale: 1 },
        credit: { text: "Made with Drp", font: "sans", fontSize: 24, weight: 500, uppercase: true, animation: "fade", align: "center", x: 0.5, y: 0.88, shadow: true, stroke: false, letterSpacing: 1.5, showNextLine: false, scale: 1 },
        lyrics: { font: "sans", fontSize: 38, weight: 600, uppercase: false, animation: "rise", align: "center", x: 0.5, y: 0.8, shadow: true, stroke: false, letterSpacing: 0, showNextLine: true, scale: 1 }
      };
      const config = presets[preset];
      if (!config) return;

      Object.assign(ov, config);
      if (preset !== "lyrics") this.syncTextName(ov);

      this.updateEditor();
      this.renderList();
      this.updateEditLayer();

      if (preset === "lyrics" && !(ov.lines && ov.lines.length)) {
        this.toast("Import an LRC or SRT file to sync your lyrics.", "info");
        this.dom.ovLyricsInput.value = "";
        this.dom.ovLyricsInput.click();
      }
    }

    async loadLyrics(file) {
      const ov = this.getSelected();
      if (!ov || ov.type !== "text") {
        this.toast("Select a text overlay first.", "info");
        return;
      }
      if (this.isExporting()) {
        this.toast("Stop the export before importing lyrics.", "info");
        return;
      }
      if (!file) return;
      if (file.size > 512 * 1024) {
        this.toast("That lyrics file is too large.", "error");
        return;
      }

      let content = "";
      try {
        content = (await file.text()).replace(/^\uFEFF/, "");
      } catch (e) {
        this.toast("Could not read that lyrics file.", "error");
        return;
      }

      const ext = (file.name.split(".").pop() || "").toLowerCase();
      let lines;
      if (ext === "srt" || content.includes("-->")) {
        lines = this.parseSrt(content);
      } else if (ext === "lrc" || /\[\d{1,3}:\d{2}/.test(content)) {
        lines = this.parseLrc(content);
      } else {
        const duration = Math.max(0, this.getDuration());
        lines = this.parseTimedPlain(content, 0, duration || 60);
      }

      lines = lines.filter((line) => line.text && isFinite(line.start));
      if (!lines.length) {
        this.toast("No lyric lines found in that file.", "error");
        return;
      }

      lines.sort((a, b) => a.start - b.start);
      lines.forEach((line, i) => {
        if (!(line.end > line.start)) line.end = line.start + 4;
        if (i < lines.length - 1 && line.end > lines[i + 1].start) {
          line.end = Math.max(line.start + 0.3, lines[i + 1].start - 0.04);
        }
      });

      const duration = Math.max(0, this.getDuration());
      const lastEnd = lines.reduce((max, line) => Math.max(max, line.end), 0);

      ov.lines = lines;
      ov.lyricName = file.name.replace(/\.[^.]+$/, "").slice(0, 40);
      ov.full = true;
      ov.start = 0;
      ov.end = duration > 0 ? duration : Math.max(lastEnd, 10);
      ov.text = lines.map((line) => line.text).join("\n");
      this.syncTextName(ov);

      this.updateTimelineClips();
      this.updateEditor();
      this.renderList();
      this.ensurePreview(ov);
      this.updateEditLayer();
      this.syncVideos(true);
      this.toast(`${lines.length} lyric lines imported.`, "success");
    }

    parseLrc(content) {
      const entries = [];
      content.replace(/\r/g, "").split("\n").forEach((raw) => {
        const stamps = [...raw.matchAll(/\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g)];
        if (!stamps.length) return;
        const text = raw.replace(/\[[^\]]*\]/g, "").trim();
        if (!text) return;

        stamps.forEach((match) => {
          const ms = match[3] ? parseInt(match[3].padEnd(3, "0"), 10) : 0;
          entries.push({
            start: parseInt(match[1], 10) * 60 + parseInt(match[2], 10) + ms / 1000,
            text
          });
        });
      });

      entries.sort((a, b) => a.start - b.start);
      const lines = [];
      entries.forEach((entry) => {
        const previous = lines[lines.length - 1];
        if (previous && Math.abs(previous.start - entry.start) < 0.02) {
          if (!previous.text.includes(entry.text)) previous.text += " / " + entry.text;
        } else {
          lines.push({ start: entry.start, end: entry.start + 4, text: entry.text });
        }
      });

      lines.forEach((line, i) => {
        line.end = i < lines.length - 1
          ? Math.max(line.start + 0.3, lines[i + 1].start - 0.04)
          : line.start + 6;
      });
      return lines;
    }

    parseSrt(content) {
      const toSeconds = (h, m, s, ms) =>
        Number(h) * 3600 + Number(m) * 60 + Number(s) + Number(ms.padEnd(3, "0")) / 1000;

      const blocks = content.replace(/\r/g, "").split(/\n{2,}/);
      const lines = [];

      blocks.forEach((block) => {
        const rows = block.split("\n").filter((row) => row.trim().length);
        const timeIndex = rows.findIndex((row) => row.includes("-->"));
        if (timeIndex < 0) return;

        const match = rows[timeIndex].match(/(\d{1,3}):(\d{1,2}):(\d{1,2})[,.](\d{1,3})\s*-->\s*(\d{1,3}):(\d{1,2}):(\d{1,2})[,.](\d{1,3})/);
        if (!match) return;

        const text = rows.slice(timeIndex + 1).join(" ").replace(/\s+/g, " ").trim();
        if (!text) return;

        const start = toSeconds(match[1], match[2], match[3], match[4]);
        let end = toSeconds(match[5], match[6], match[7], match[8]);
        if (!(end > start)) end = start + 4;
        lines.push({ start, end, text });
      });
      return lines;
    }

    parseTimedPlain(content, start, end) {
      const rows = content.replace(/\r/g, "").split("\n").map((row) => row.trim()).filter(Boolean);
      const total = Math.max(1, end - start);
      const step = total / Math.max(1, rows.length);
      return rows.map((text, i) => ({
        text,
        start: start + i * step,
        end: start + (i + 1) * step
      }));
    }

    /* ---------- helpers ---------- */

    getSelected() {
      return this.overlays.find((ov) => ov.id === this.selectedId) || null;
    }

    isActive(ov, t) {
      return !!ov.visible && t >= ov.start - 0.0001 && t < ov.end - 0.0001;
    }

    getDrawSize(ov, cw, ch) {
      if (ov.type === "text") {
        const metrics = this.measureTextOverlay(ov, cw, ch, this.getTime());
        return { w: Math.max(1, metrics.w * ov.scale), h: Math.max(1, metrics.h * ov.scale) };
      }
      const iw = ov.naturalW || cw || 1;
      const ih = ov.naturalH || ch || 1;
      const fit = ov.fit === "contain" ? Math.min(cw / iw, ch / ih) : Math.max(cw / iw, ch / ih);
      return { w: iw * fit * ov.scale, h: ih * fit * ov.scale };
    }

    videoOffset(ov, t) {
      const d = isFinite(ov.duration) && ov.duration > 0 ? ov.duration : Math.max(0.1, ov.end - ov.start);
      let offset = t - ov.start;
      if (offset < 0) offset = 0;
      return d > 0 ? offset % d : 0;
    }

    seekVideo(video, time) {
      try {
        if (Math.abs(video.currentTime - time) > 0.01) video.currentTime = time;
      } catch (e) { /* ignore */ }
    }

    syncVideos(force) {
      const now = performance.now();
      const playing = this.isPlaying();
      const t = this.getTime();

      this.overlays.forEach((ov) => {
        if (ov.type !== "video" || !ov.el) return;
        const video = ov.el;
        if (!this.isActive(ov, t) || !ov.ready) {
          if (!video.paused) video.pause();
          return;
        }

        const expected = this.videoOffset(ov, t);
        if (!playing) {
          if (!video.paused) video.pause();
          if (force || Math.abs(video.currentTime - expected) > 0.12) this.seekVideo(video, expected);
          return;
        }

        if (video.paused) {
          this.seekVideo(video, expected);
          const promise = video.play();
          if (promise && typeof promise.catch === "function") promise.catch(() => {});
        } else if (force || now - (ov._lastSync || 0) > 1100) {
          ov._lastSync = now;
          if (Math.abs(video.currentTime - expected) > 0.35) this.seekVideo(video, expected);
        }
      });
    }

    /* ---------- file loading ---------- */

    async loadFiles(fileList) {
      if (this.isExporting()) {
        this.toast("Stop the export before adding overlays.", "info");
        return;
      }

      const files = Array.from(fileList || []);
      if (!files.length) return;
      let added = 0;

      for (const file of files) {
        if (this.overlays.length >= MAX_OVERLAYS) {
          this.toast(`You can add up to ${MAX_OVERLAYS} clips.`, "info");
          break;
        }
        const isImage = (file.type && file.type.startsWith("image/")) || IMAGE_RE.test(file.name);
        const isVideo = (file.type && file.type.startsWith("video/")) || VIDEO_RE.test(file.name);
        if (!isImage && !isVideo) {
          this.toast(`"${file.name}" is not an image or video.`, "error");
          continue;
        }
        this.addFile(file, isImage ? "image" : "video");
        added++;
      }

      this.dom.overlayInput.value = "";
      if (added) {
        this.toast(`${added} overlay${added === 1 ? "" : "s"} added.`, "success");
      }
    }

    addFile(file, type) {
      const id = `ov-${++this.seq}`;
      const name = (file.name.replace(/\.[^.]+$/, "").replace(/[_]+/g, " ").trim() || "Overlay").slice(0, 64);
      const ov = {
        id,
        name,
        trackId: id,
        trackName: name,
        type,
        url: URL.createObjectURL(file),
        el: null,
        ready: false,
        naturalW: 0,
        naturalH: 0,
        duration: 0,
        start: 0,
        end: this.getDuration() || 0,
        full: true,
        x: 0.5,
        y: 0.5,
        scale: 1,
        rotation: 0,
        opacity: 1,
        fit: "cover",
        visible: true,
        thumb: "",
        _lastSync: 0
      };

      this.overlays.unshift(ov);
      this.selectedId = ov.id;
      this.loadMedia(ov);
      this.renderList();
      this.buildTimeline();
      this.updateEditor();
      this.updateEditLayer();
    }

    loadMedia(ov) {
      if (!ov || !ov.url) return;

      if (ov.type === "image") {
        const img = new Image();
        img.decoding = "async";
        img.alt = "";
        img.onload = () => {
          if (!this.overlays.includes(ov)) return;
          ov.ready = true;
          ov.naturalW = img.naturalWidth || 0;
          ov.naturalH = img.naturalHeight || 0;
          this.renderList();
          this.updateTimelineClips();
          this.updateEditLayer();
        };
        img.onerror = () => {
          if (!this.overlays.includes(ov)) return;
          this.toast(`Could not load "${ov.name}".`, "error");
          this.removeOverlay(ov.id, true);
        };
        img.src = ov.url;
        ov.el = img;
        return;
      }

      if (ov.type !== "video") return;

      const video = document.createElement("video");
      video.muted = true;
      video.loop = true;
      video.playsInline = true;
      video.preload = "auto";
      video.src = ov.url;
      video.addEventListener("loadedmetadata", () => {
        if (!this.overlays.includes(ov)) return;
        ov.duration = isFinite(video.duration) ? video.duration : 0;
      });
      video.addEventListener("loadeddata", () => {
        if (!this.overlays.includes(ov)) return;
        ov.ready = true;
        ov.naturalW = video.videoWidth || 0;
        ov.naturalH = video.videoHeight || 0;
        if (!ov.thumb) this.captureVideoThumb(ov);
        this.renderList();
        this.updateTimelineClips();
        this.updateEditLayer();
      });
      video.addEventListener("error", () => {
        if (!this.overlays.includes(ov)) return;
        this.toast(`Could not decode "${ov.name}".`, "error");
        this.removeOverlay(ov.id, true);
      });
      this.dom.overlayMedia.appendChild(video);
      ov.el = video;
    }

    /* ---------- copy / paste ---------- */

    snapshotOverlay(ov) {
      const snapshot = {};
      Object.keys(ov).forEach((key) => {
        if (key === "id" || key === "el" || key.charAt(0) === "_") return;
        snapshot[key] = key === "lines" && ov.lines
          ? ov.lines.map((line) => ({ ...line }))
          : key === "effects" && ov.effects
            ? ov.effects.map((effect) => ({ ...effect }))
          : ov[key];
      });
      if (!snapshot.trackId) snapshot.trackId = ov.id || snapshot.id;
      if (!snapshot.trackName) snapshot.trackName = ov.name || "Overlay";
      return snapshot;
    }

    copySelected() {
      if (this.isExporting()) {
        this.toast("Stop the export before copying an overlay.", "info");
        return false;
      }
      const ov = this.getSelected();
      if (!ov) {
        this.toast("Select an overlay to copy.", "info");
        return false;
      }

      const previous = this.clipboard;
      this.clipboard = { data: this.snapshotOverlay(ov), anchorEnd: ov.end };
      if (previous && previous.data && previous.data.url) this.releaseUrl(previous.data.url);
      this.toast(`"${ov.name}" copied. Press Ctrl/⌘+V to paste it after this clip.`, "success");
      return true;
    }

    pasteClipboard() {
      if (this.isExporting()) {
        this.toast("Stop the export before pasting an overlay.", "info");
        return false;
      }
      if (!this.clipboard) {
        this.toast("Copy an overlay first with Ctrl/⌘+C.", "info");
        return false;
      }

      const copy = this.pasteSnapshot(this.clipboard.data, this.clipboard.anchorEnd);
      if (copy) this.clipboard.anchorEnd = copy.end;
      return !!copy;
    }

    duplicateSelected() {
      if (this.isExporting()) {
        this.toast("Stop the export before duplicating an overlay.", "info");
        return false;
      }
      const ov = this.getSelected();
      if (!ov) return false;
      return !!this.pasteSnapshot(this.snapshotOverlay(ov), ov.end, "Duplicated");
    }

    pasteSnapshot(snapshot, anchorEnd, action = "Pasted") {
      if (!snapshot) return null;
      if (this.overlays.length >= MAX_OVERLAYS) {
        this.toast(`You can add up to ${MAX_OVERLAYS} clips.`, "info");
        return null;
      }

      const duration = Math.max(0, this.getDuration());
      const full = !!snapshot.full;
      const sourceStart = Number.isFinite(snapshot.start) ? snapshot.start : 0;
      const sourceEnd = Number.isFinite(snapshot.end) ? snapshot.end : sourceStart + 3;
      let length = Math.max(MIN_CLIP, sourceEnd - sourceStart);
      if (duration > 0) length = Math.min(length, duration);

      let start = 0;
      if (!full) {
        start = Math.max(0, Number.isFinite(anchorEnd) ? anchorEnd : sourceEnd);
        if (duration > 0 && start + length > duration + 0.001) start = 0;
        if (duration > 0) start = clamp(start, 0, Math.max(0, duration - length));
      }

      let end = duration > 0 ? Math.min(duration, start + length) : start + length;
      if (full && duration > 0) {
        start = 0;
        end = duration;
      }
      if (!(end > start)) end = start + Math.max(MIN_CLIP, length);

      const copy = this.snapshotOverlay(snapshot);
      copy.id = `ov-${++this.seq}`;
      const baseName = String(copy.name || "Overlay").replace(/ copy(?:\s+\d+)?$/i, "").trim() || "Overlay";
      copy.name = `${baseName.slice(0, 57)} copy`;
      copy.trackId = snapshot.trackId || copy.id;
      const existingTrack = this.overlays.find((entry) => (entry.trackId || entry.id) === copy.trackId);
      copy.trackName = (existingTrack && existingTrack.trackName) || snapshot.trackName || baseName;
      copy.start = start;
      copy.end = end;
      copy.full = full;
      copy.ready = copy.type === "text";
      copy.el = null;
      copy._lastSync = 0;

      if (copy.lines && copy.lines.length) {
        const offset = start - sourceStart;
        copy.lines = copy.lines.map((line) => ({ ...line, start: line.start + offset, end: line.end + offset }));
      }

      this.overlays.unshift(copy);
      this.selectedId = copy.id;
      if (copy.type !== "text") this.loadMedia(copy);

      this.renderList();
      this.buildTimeline();
      this.updateEditor();
      this.ensurePreview(copy);
      this.updateEditLayer();
      this.syncVideos(true);
      this.toast(`${action} "${copy.name}" at ${formatTime(copy.start)}.`, "success");
      return copy;
    }

    releaseUrl(url) {
      if (!url) return;
      if (this.overlays.some((ov) => ov.url === url)) return;
      if (this.clipboard && this.clipboard.data && this.clipboard.data.url === url) return;
      URL.revokeObjectURL(url);
    }

    removeOverlay(id, silent) {
      const index = this.overlays.findIndex((ov) => ov.id === id);
      if (index < 0) return;
      const ov = this.overlays[index];

      if (ov.type === "video" && ov.el) {
        ov.el.pause();
        ov.el.removeAttribute("src");
        ov.el.load();
        ov.el.remove();
      }
      const url = ov.url;
      ov.el = null;

      this.overlays.splice(index, 1);
      if (this.selectedId === id) {
        const next = this.overlays[Math.min(index, this.overlays.length - 1)];
        this.selectedId = next ? next.id : null;
      }
      if (url) this.releaseUrl(url);

      this.renderList();
      this.buildTimeline();
      this.updateEditor();
      this.updateEditLayer();
      if (!silent) this.toast("Overlay removed.", "info");
    }

    captureVideoThumb(ov) {
      const video = ov.el;
      if (!video || !this.overlays.includes(ov) || video.readyState < 2 || !video.paused) return;

      const snap = () => {
        if (!this.overlays.includes(ov)) return;
        try {
          const canvas = document.createElement("canvas");
          canvas.width = 128;
          canvas.height = 72;
          const g = canvas.getContext("2d");
          const iw = video.videoWidth || 16;
          const ih = video.videoHeight || 9;
          const scale = Math.max(canvas.width / iw, canvas.height / ih);
          g.drawImage(video, (canvas.width - iw * scale) / 2, (canvas.height - ih * scale) / 2, iw * scale, ih * scale);
          ov.thumb = canvas.toDataURL("image/jpeg", 0.72);
          this.renderList();
        } catch (e) { /* ignore */ }
      };

      const target = Math.min(0.15, (video.duration || 1) * 0.1);
      if (target > 0.02 && video.currentTime < 0.01) {
        let done = false;
        const once = () => {
          if (done) return;
          done = true;
          snap();
        };
        video.addEventListener("seeked", once, { once: true });
        try { video.currentTime = target; } catch (e) { once(); }
        setTimeout(once, 450);
      } else {
        snap();
      }
    }

    /* ---------- layer list ---------- */

    renderList() {
      const list = this.dom.overlayList;
      list.innerHTML = "";

      if (!this.overlays.length) {
        const empty = document.createElement("div");
        empty.className = "overlay-empty";
        empty.innerHTML = "No overlays yet.<br><span>Add media or text to place it over the visuals.</span>";
        list.appendChild(empty);
      } else {
        this.overlays.forEach((ov) => {
          const item = document.createElement("div");
          item.className = "overlay-item" + (ov.id === this.selectedId ? " is-selected" : "") + (!ov.visible ? " is-hidden" : "");
          item.dataset.id = ov.id;
          item.tabIndex = 0;
          item.setAttribute("role", "button");
          item.setAttribute("aria-label", `Select overlay ${ov.name}`);

          let thumb;
          if (ov.thumb) {
            thumb = `<img src="${escapeHtml(ov.thumb)}" alt="" />`;
          } else if (ov.type === "image") {
            thumb = `<img src="${escapeHtml(ov.url)}" alt="" />`;
          } else if (ov.type === "text") {
            thumb = '<span class="ov-thumb-letter">Aa</span>';
          } else {
            thumb = VIDEO_SVG;
          }

          const timeLabel = ov.full ? "Full timeline" : `${formatTime(ov.start)} – ${formatTime(ov.end)}`;
          item.innerHTML = `
            <span class="ov-thumb ${ov.type}">${thumb}</span>
            <span class="ov-meta">
              <strong>${escapeHtml(ov.name)}</strong>
              <span>${timeLabel} · ${TYPE_LABELS[ov.type] || "Overlay"}</span>
            </span>
            <button class="ov-mini" type="button" data-action="visibility" aria-label="${ov.visible ? "Hide" : "Show"} overlay">${ov.visible ? EYE_SVG : EYE_OFF_SVG}</button>
            <button class="ov-mini danger" type="button" data-action="remove" aria-label="Remove overlay">×</button>
          `;
          list.appendChild(item);
        });
      }

      const n = this.overlays.length;
      const groups = this.trackGroups();
      this.dom.overlayCount.textContent = !n
        ? "0 layers"
        : groups.length === n
          ? `${n} layer${n === 1 ? "" : "s"}`
          : `${groups.length} track${groups.length === 1 ? "" : "s"} · ${n} clips`;
    }

    selectOverlay(id) {
      const ov = this.overlays.find((item) => item.id === id);
      if (!ov) return;

      this.selectedId = id;
      this.renderList();
      this.markSelectedClip();
      this.updateEditor();
      this.ensurePreview(ov);
      this.updateEditLayer();
    }

    ensurePreview(ov) {
      if (!ov) return;
      const t = this.getTime();
      let start = ov.start;
      if (ov.type === "text" && ov.lines && ov.lines.length) {
        start = Math.max(ov.start, ov.lines[0].start);
      }
      if (t < start || t >= ov.end) this.seekTo(start);
    }

    markSelectedClip() {
      this.dom.overlayTracks.querySelectorAll(".tl-clip").forEach((clip) => {
        clip.classList.toggle("is-selected", clip.dataset.id === this.selectedId);
      });
    }

    moveOverlay(id, delta) {
      const index = this.overlays.findIndex((ov) => ov.id === id);
      if (index < 0) return;
      const target = index + delta;
      if (target < 0 || target >= this.overlays.length) return;
      const [ov] = this.overlays.splice(index, 1);
      this.overlays.splice(target, 0, ov);
      this.renderList();
      this.buildTimeline();
      this.updateEditor();
      this.updateEditLayer();
    }

    /* ---------- editor ---------- */

    updateEditor() {
      const ov = this.getSelected();
      this.dom.overlayEditor.classList.toggle("hidden", !ov);
      if (!ov) {
        this._textEditorId = null;
        return;
      }

      this.dom.ovEditorName.textContent = ov.name;
      this.dom.ovEditorType.textContent = TYPE_LABELS[ov.type] || "Overlay";
      this.updateTextEditor(ov);
      const isMotionImage = ov.type === "image" && !ov.speaker;
      this.dom.ovMotionRow.classList.toggle("hidden", !isMotionImage);
      this.dom.ovMotion.value = ov.motion || "none";
      this.dom.ovMotionAmount.value = String(ov.motionAmount == null ? 0.5 : ov.motionAmount);
      this.dom.ovMotionAmountValue.textContent = `${Math.round((ov.motionAmount == null ? 0.5 : ov.motionAmount) * 100)}%`;
      this.renderEffects(ov);
      this.dom.ovFull.checked = ov.full;

      const duration = Math.max(0, this.getDuration());
      this.dom.ovStart.max = String(duration);
      this.dom.ovEnd.max = String(duration);
      this.dom.ovStart.disabled = ov.full;
      this.dom.ovEnd.disabled = ov.full;
      if (document.activeElement !== this.dom.ovStart) this.dom.ovStart.value = ov.start.toFixed(1);
      if (document.activeElement !== this.dom.ovEnd) this.dom.ovEnd.value = ov.end.toFixed(1);

      this.dom.ovFitGroup.querySelectorAll("button").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.fit === ov.fit);
      });

      this.dom.ovOpacity.value = String(ov.opacity);
      this.dom.ovOpacityValue.textContent = `${Math.round(ov.opacity * 100)}%`;
      this.updateTransformUI(ov);

      const index = this.overlays.indexOf(ov);
      this.dom.ovForward.disabled = index === 0;
      this.dom.ovBackward.disabled = index === this.overlays.length - 1;
    }

    updateTextEditor(ov) {
      const isText = ov.type === "text";
      this.dom.ovTextPanel.classList.toggle("hidden", !isText);
      this.dom.ovFitRow.classList.toggle("hidden", isText);
      if (!isText) {
        this._textEditorId = null;
        return;
      }

      const hasLyrics = !!(ov.lines && ov.lines.length);
      if (hasLyrics || this._textEditorId !== ov.id || document.activeElement !== this.dom.ovText) {
        this.dom.ovText.value = ov.text || "";
        this._textEditorId = ov.id;
      }

      this.dom.ovText.disabled = hasLyrics;
      this.dom.ovFont.value = ov.font || "display";
      this.dom.ovAnim.value = ov.animation || "fade";
      this.dom.ovFontSize.value = String(ov.fontSize || 72);
      this.dom.ovFontSizeValue.textContent = `${Math.round(ov.fontSize || 72)}px`;
      this.dom.ovShadow.checked = !!ov.shadow;
      this.dom.ovStroke.checked = !!ov.stroke;
      this.dom.ovUppercase.checked = !!ov.uppercase;
      this.dom.ovNextLine.checked = !!ov.showNextLine;
      this.dom.ovColor.value = ov.color || "#ffffff";

      this.dom.ovColorRow.querySelectorAll("[data-color]").forEach((btn) => {
        btn.classList.toggle("active", (btn.dataset.color || "").toLowerCase() === (ov.color || "").toLowerCase());
      });
      this.dom.ovAlignGroup.querySelectorAll("[data-align]").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.align === (ov.align || "center"));
      });

      this.dom.ovLyricsStatus.textContent = hasLyrics
        ? `${ov.lines.length} line${ov.lines.length === 1 ? "" : "s"}${ov.lyricName ? ` · ${ov.lyricName}` : ""}`
        : "";
      this.dom.ovLyricsClear.classList.toggle("hidden", !hasLyrics);
      this.dom.ovLyricsBtn.textContent = hasLyrics ? "Replace lyrics" : "Import LRC / SRT";
    }

    updateTransformUI(ov) {
      this.dom.ovScale.value = String(ov.scale);
      this.dom.ovScaleValue.textContent = `${Math.round(ov.scale * 100)}%`;
      this.dom.ovRotation.value = String(ov.rotation);
      this.dom.ovRotationValue.textContent = `${Math.round(ov.rotation)}°`;
    }

    renderEffects(ov) {
      const effects = ov.effects || [];
      this.dom.ovEffectsList.innerHTML = effects.length ? effects.map((effect, index) => `
        <div class="ov-effect" data-effect-index="${index}">
          <div class="ov-effect-top"><select class="select-input" data-effect-field="type" aria-label="Animation effect">
            <option value="zoom" ${effect.type === "zoom" ? "selected" : ""}>Zoom</option><option value="vibrate" ${effect.type === "vibrate" ? "selected" : ""}>Vibration</option><option value="rotate" ${effect.type === "rotate" ? "selected" : ""}>Rotation</option><option value="pulse" ${effect.type === "pulse" ? "selected" : ""}>Opacity pulse</option>
          </select><button class="ov-mini danger" type="button" data-effect-remove aria-label="Remove animation effect">×</button></div>
          <label class="range-row"><span>Strength <b>${Math.round((effect.amount || 0) * 100)}%</b></span><input class="range" data-effect-field="amount" type="range" min="0" max="1" step="0.01" value="${effect.amount || 0}" /></label>
          <label class="range-row"><span>Effect opacity <b>${Math.round((effect.opacity == null ? 1 : effect.opacity) * 100)}%</b></span><input class="range" data-effect-field="opacity" type="range" min="0" max="1" step="0.01" value="${effect.opacity == null ? 1 : effect.opacity}" /></label>
          <div class="ov-effect-times"><label>From (s)<input class="num-input" data-effect-field="start" type="number" min="0" step="0.1" value="${Number(effect.start || 0).toFixed(1)}" /></label><label>To (s)<input class="num-input" data-effect-field="end" type="number" min="0" step="0.1" value="${Number(effect.end || 0).toFixed(1)}" /></label></div>
        </div>`).join("") : '<div class="ov-effects-empty">No animation layers yet.</div>';
    }

    addEffect() {
      const ov = this.getSelected();
      if (!ov) return;
      if (!ov.effects) ov.effects = [];
      ov.effects.push({ type: "zoom", amount: 0.5, opacity: 1, start: ov.start, end: ov.end });
      this.renderEffects(ov);
    }

    updateEffectFromControl(event) {
      const control = event.target.closest("[data-effect-field]");
      const ov = this.getSelected();
      const row = control && control.closest("[data-effect-index]");
      if (!control || !ov || !row) return;
      const effect = ov.effects && ov.effects[Number(row.dataset.effectIndex)];
      if (!effect) return;
      const field = control.dataset.effectField;
      if (field === "type") effect.type = control.value;
      else {
        const value = parseFloat(control.value);
        if (!isFinite(value)) return;
        effect[field] = field === "start" || field === "end"
          ? roundTime(clamp(value, 0, this.getDuration()))
          : clamp(value, 0, 1);
        if (field === "start" && effect.start > effect.end) effect.end = effect.start;
        if (field === "end" && effect.end < effect.start) effect.start = effect.end;
      }
      const label = control.closest("label")?.querySelector("b");
      if (label && (field === "amount" || field === "opacity")) label.textContent = `${Math.round(effect[field] * 100)}%`;
      if (field === "start" || field === "end") {
        const timeInputs = row.querySelectorAll(".ov-effect-times input");
        if (timeInputs[0] !== control) timeInputs[0].value = effect.start.toFixed(1);
        if (timeInputs[1] !== control) timeInputs[1].value = effect.end.toFixed(1);
      }
    }

    applyTimes() {
      const ov = this.getSelected();
      if (!ov) return;

      const duration = Math.max(0, this.getDuration());
      let start = parseFloat(this.dom.ovStart.value);
      let end = parseFloat(this.dom.ovEnd.value);
      if (!isFinite(start)) start = ov.start;
      if (!isFinite(end)) end = ov.end;

      if (duration <= 0) {
        start = 0;
        end = 0;
      } else if (duration <= MIN_CLIP) {
        start = 0;
        end = duration;
      } else {
        start = clamp(start, 0, duration - MIN_CLIP);
        end = clamp(end, start + MIN_CLIP, duration);
      }

      ov.start = roundTime(start);
      ov.end = roundTime(end);
      ov.full = false;
      this.updateTimelineClips();
      this.updateEditor();
      this.ensurePreview(ov);
      this.updateEditLayer();
      this.syncVideos(true);
    }

    /* ---------- timeline ---------- */

    trackGroups() {
      const groups = [];
      const byTrack = new Map();

      this.overlays.forEach((ov) => {
        const trackId = ov.trackId || ov.id;
        let group = byTrack.get(trackId);
        if (!group) {
          group = { id: trackId, type: ov.type, items: [] };
          byTrack.set(trackId, group);
          groups.push(group);
        }
        group.items.push(ov);
      });

      groups.forEach((group) => {
        const base = group.items.find((ov) => ov.id === group.id) || group.items[0];
        group.name = base.trackName || base.name;
        group.type = base.type;
      });

      return groups;
    }

    buildTimeline() {
      const tracks = this.dom.overlayTracks;
      tracks.innerHTML = "";

      this.trackGroups().forEach((group) => {
        const base = group.items.find((ov) => ov.id === group.id) || group.items[0];
        const row = document.createElement("div");
        row.className = "tl-row";
        row.dataset.id = base.id;
        row.dataset.trackId = group.id;
        row.innerHTML = `
          <span class="tl-label" title="${escapeHtml(group.name)}">
            <span class="tl-type-dot ${group.type}"></span>
            <span class="tl-label-text">${escapeHtml(group.name)}</span>
            ${group.items.length > 1 ? `<span class="tl-track-count">${group.items.length}</span>` : ""}
          </span>
          <div class="tl-lane"></div>
        `;

        const lane = row.querySelector(".tl-lane");
        group.items
          .slice()
          .sort((a, b) => a.start - b.start)
          .forEach((ov) => {
            const clip = document.createElement("div");
            clip.className = `tl-clip ${ov.type}`;
            clip.dataset.id = ov.id;
            clip.innerHTML = `
              <span class="tl-clip-name">${escapeHtml(ov.name)}</span>
              <span class="tl-handle tl-handle-left" data-edge="start"></span>
              <span class="tl-handle tl-handle-right" data-edge="end"></span>
            `;
            lane.appendChild(clip);
          });
        tracks.appendChild(row);
      });

      this.updateTimelineClips();
      this.updateRuler();
      this.updatePlayhead();
    }

    updateTimelineClips() {
      const duration = Math.max(0.001, this.getDuration());

      this.overlays.forEach((ov) => {
        const clip = this.dom.overlayTracks.querySelector(`.tl-clip[data-id="${ov.id}"]`);
        if (!clip) return;

        const start = clamp(ov.start, 0, duration);
        const end = clamp(ov.end, start, duration);
        const width = ((end - start) / duration) * 100;
        clip.style.left = `${(start / duration) * 100}%`;
        clip.style.width = `${Math.max(0.4, width)}%`;
        clip.classList.toggle("is-selected", ov.id === this.selectedId);
        clip.classList.toggle("is-hidden", !ov.visible);
        clip.classList.toggle("is-full", ov.full);
        clip.title = ov.full
          ? `${ov.name} · Full timeline`
          : `${ov.name} · ${formatTime(ov.start)} – ${formatTime(ov.end)}`;
      });

      this.updateEmptyState();
    }

    updateEmptyState() {
      const count = this.overlays.length;
      const groups = this.trackGroups();
      this.dom.tlEmpty.classList.toggle("hidden", count > 0);

      if (!count) {
        this.dom.timelineStatus.textContent = "No overlays";
      } else if (groups.length === count) {
        this.dom.timelineStatus.textContent = `${count} overlay${count === 1 ? "" : "s"}`;
      } else {
        this.dom.timelineStatus.textContent = `${groups.length} track${groups.length === 1 ? "" : "s"} · ${count} clips`;
      }
    }

    updateRuler(force) {
      const duration = this.getDuration();
      if (!force && Math.abs(duration - this._rulerDuration) < 0.001) return;
      this._rulerDuration = duration;

      const ruler = this.dom.tlRuler;
      ruler.innerHTML = "";
      if (!(duration > 0)) return;

      const steps = duration > 180 ? 8 : duration > 60 ? 6 : 4;
      for (let i = 0; i <= steps; i++) {
        const tick = document.createElement("span");
        tick.style.left = `${(i / steps) * 100}%`;
        tick.textContent = formatTime((duration * i) / steps);
        if (i === 0) tick.classList.add("is-first");
        if (i === steps) tick.classList.add("is-last");
        ruler.appendChild(tick);
      }
    }

    updatePlayhead() {
      const lane = this.dom.tlAudioLane;
      const scroll = this.dom.timelineScroll;
      const playhead = this.dom.tlPlayhead;
      const duration = this.getDuration();

      if (!lane || !scroll || !playhead) return;
      if (!(duration > 0)) {
        playhead.classList.add("is-hidden");
        return;
      }

      const laneRect = lane.getBoundingClientRect();
      const scrollRect = scroll.getBoundingClientRect();
      if (laneRect.width <= 0) return;

      const pct = clamp(this.getTime() / duration, 0, 1);
      playhead.style.left = `${laneRect.left - scrollRect.left + pct * laneRect.width}px`;
      playhead.style.height = `${scroll.scrollHeight}px`;
      playhead.classList.remove("is-hidden");
    }

    seekFromPointer(lane, clientX) {
      const duration = this.getDuration();
      const rect = lane.getBoundingClientRect();
      if (!(duration > 0) || rect.width <= 0) return;
      const pct = clamp((clientX - rect.left) / rect.width, 0, 1);
      this.seekTo(pct * duration);
    }

    startClipDrag(event, clip) {
      if (event.button !== 0) return;
      const id = clip.dataset.id;
      const ov = this.overlays.find((item) => item.id === id);
      if (!ov) return;

      this.selectOverlay(id);

      const edge = event.target.dataset ? event.target.dataset.edge : "";
      const mode = edge === "start" || edge === "end" ? edge : "move";
      if (mode === "move" && ov.full) return;

      const lane = clip.closest(".tl-lane");
      if (!lane) return;
      const rect = lane.getBoundingClientRect();
      if (rect.width <= 0) return;

      this.tlDrag = {
        ov,
        mode,
        rect,
        startX: event.clientX,
        origStart: ov.start,
        origEnd: ov.end,
        duration: Math.max(0, this.getDuration()),
        moved: false
      };

      document.body.classList.add("ov-dragging");
      window.addEventListener("pointermove", this._onTimelineMove);
      window.addEventListener("pointerup", this._onTimelineEnd, { once: true });
      window.addEventListener("pointercancel", this._onTimelineEnd, { once: true });
      event.preventDefault();
      event.stopPropagation();
    }

    onTimelineMove(event) {
      const drag = this.tlDrag;
      if (!drag || !drag.duration) return;
      const ov = drag.ov;
      const duration = drag.duration;
      const delta = ((event.clientX - drag.startX) / drag.rect.width) * duration;
      if (Math.abs(event.clientX - drag.startX) > 1) drag.moved = true;

      if (drag.mode === "move") {
        const length = drag.origEnd - drag.origStart;
        let start = drag.origStart + delta;
        start = clamp(start, 0, Math.max(0, duration - length));
        ov.start = roundTime(start);
        ov.end = roundTime(start + length);
      } else if (drag.mode === "start") {
        let start = clamp(drag.origStart + delta, 0, drag.origEnd - Math.min(MIN_CLIP, duration));
        ov.start = roundTime(start);
        ov.end = drag.origEnd;
        ov.full = false;
      } else {
        let end = clamp(drag.origEnd + delta, drag.origStart + Math.min(MIN_CLIP, duration), duration);
        ov.end = roundTime(end);
        ov.start = drag.origStart;
        ov.full = false;
      }

      ov.start = clamp(ov.start, 0, duration);
      ov.end = clamp(ov.end, ov.start, duration);
      this.updateTimelineClips();
      this.updateEditor();
      this.updatePlayhead();
      this.updateEditLayer();
    }

    onTimelineEnd() {
      if (!this.tlDrag) return;
      const ov = this.tlDrag.ov;
      this.tlDrag = null;
      document.body.classList.remove("ov-dragging");
      window.removeEventListener("pointermove", this._onTimelineMove);
      window.removeEventListener("pointerup", this._onTimelineEnd);
      window.removeEventListener("pointercancel", this._onTimelineEnd);
      this.renderList();
      this.updateEditor();
      this.updateTimelineClips();
      this.ensurePreview(ov);
      this.updateEditLayer();
      this.syncVideos(true);
    }

    startScrub(event, lane) {
      if (event.button !== 0) return;
      this.seekFromPointer(lane, event.clientX);
      this.scrub = { lane };
      window.addEventListener("pointermove", this._onScrubMove);
      window.addEventListener("pointerup", this._onScrubEnd, { once: true });
      window.addEventListener("pointercancel", this._onScrubEnd, { once: true });
      event.preventDefault();
    }

    onScrubMove(event) {
      if (!this.scrub) return;
      this.seekFromPointer(this.scrub.lane, event.clientX);
    }

    onScrubEnd() {
      this.scrub = null;
      window.removeEventListener("pointermove", this._onScrubMove);
      window.removeEventListener("pointerup", this._onScrubEnd);
      window.removeEventListener("pointercancel", this._onScrubEnd);
    }

    /* ---------- stage editing ---------- */

    updateEditLayer() {
      const ov = this.getSelected();
      const layer = this.dom.overlayEditLayer;
      const box = this.dom.ovBox;
      const hasText = !ov || ov.type !== "text" || this.buildTextRows(ov, this.getTime()).length > 0;

      if (!ov || !ov.ready || !ov.visible || this.isExporting() || document.fullscreenElement || !hasText || !this.isActive(ov, this.getTime())) {
        layer.classList.add("hidden");
        box.classList.add("hidden");
        this.stageFrame.classList.remove("is-editing-overlay");
        return;
      }

      const cw = this.canvas.width || 1280;
      const ch = this.canvas.height || 720;
      const size = this.getDrawSize(ov, cw, ch);

      this.stageFrame.classList.add("is-editing-overlay");
      layer.classList.remove("hidden");
      box.classList.remove("hidden");
      box.style.left = `${ov.x * 100}%`;
      box.style.top = `${ov.y * 100}%`;
      box.style.width = `${(size.w / cw) * 100}%`;
      box.style.height = `${(size.h / ch) * 100}%`;
      box.style.transform = `translate(-50%, -50%) rotate(${ov.rotation}deg)`;
      this.dom.ovBoxLabel.textContent = ov.name;

      const stageRect = this.stageFrame.getBoundingClientRect();
      const topEdge = (ov.y - size.h / ch / 2) * stageRect.height;
      box.classList.toggle("is-tight-top", stageRect.height > 0 && topEdge < 34);
    }

    onEditPointerDown(event) {
      if (this.isExporting() || event.button !== 0) return;
      const box = event.target.closest("#ovBox");
      if (!box) return;
      const ov = this.getSelected();
      if (!ov) return;

      const handleEl = event.target.closest("[data-handle]");
      const rawMode = handleEl ? handleEl.dataset.handle : "move";
      const mode = rawMode === "rotate" ? "rotate" : rawMode === "move" ? "move" : "scale";
      const rect = this.stageFrame.getBoundingClientRect();
      const centerX = rect.left + ov.x * rect.width;
      const centerY = rect.top + ov.y * rect.height;

      this.drag = {
        ov,
        mode,
        rect,
        centerX,
        centerY,
        startX: event.clientX,
        startY: event.clientY,
        origX: ov.x,
        origY: ov.y,
        origScale: ov.scale,
        origRotation: ov.rotation,
        startDist: Math.max(1, Math.hypot(event.clientX - centerX, event.clientY - centerY)),
        startAngle: Math.atan2(event.clientY - centerY, event.clientX - centerX)
      };

      this._lastStageInteraction = performance.now();
      document.body.classList.add("ov-dragging");
      window.addEventListener("pointermove", this._onDragMove);
      window.addEventListener("pointerup", this._onDragEnd, { once: true });
      window.addEventListener("pointercancel", this._onDragEnd, { once: true });
      event.preventDefault();
      event.stopPropagation();
    }

    onDragMove(event) {
      const drag = this.drag;
      if (!drag) return;
      const ov = drag.ov;

      if (drag.mode === "move") {
        ov.x = clamp(drag.origX + (event.clientX - drag.startX) / drag.rect.width, -0.5, 1.5);
        ov.y = clamp(drag.origY + (event.clientY - drag.startY) / drag.rect.height, -0.5, 1.5);
      } else if (drag.mode === "rotate") {
        const angle = Math.atan2(event.clientY - drag.centerY, event.clientX - drag.centerX);
        let degrees = drag.origRotation + ((angle - drag.startAngle) * 180) / Math.PI;
        if (event.shiftKey) degrees = Math.round(degrees / 15) * 15;
        ov.rotation = ((degrees + 180) % 360 + 360) % 360 - 180;
      } else {
        const dist = Math.hypot(event.clientX - drag.centerX, event.clientY - drag.centerY);
        ov.scale = clamp(drag.origScale * (dist / drag.startDist), 0.1, 3);
      }

      this.updateEditLayer();
      this.updateTransformUI(ov);
    }

    onDragEnd() {
      if (!this.drag) return;
      this.drag = null;
      document.body.classList.remove("ov-dragging");
      window.removeEventListener("pointermove", this._onDragMove);
      window.removeEventListener("pointerup", this._onDragEnd);
      window.removeEventListener("pointercancel", this._onDragEnd);
      this._lastStageInteraction = performance.now();
      this.updateEditor();
      this.updateEditLayer();
    }

    /* ---------- events ---------- */

    onKeyDown(event) {
      if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey || event.repeat) return;
      const target = event.target;
      const tag = (target.tagName || "").toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select" || target.isContentEditable) return;

      const key = String(event.key || "").toLowerCase();
      const code = String(event.code || "");
      if (code === "KeyC" || key === "c") {
        if (!this.getSelected()) return;
        event.preventDefault();
        this.copySelected();
      } else if (code === "KeyV" || key === "v") {
        if (!this.clipboard) return;
        event.preventDefault();
        this.pasteClipboard();
      } else if (code === "KeyD" || key === "d") {
        if (!this.getSelected()) return;
        event.preventDefault();
        this.duplicateSelected();
      }
    }

    bind() {
      window.addEventListener("keydown", this._onKeyDown);
      this.dom.addOverlayBtn.addEventListener("click", () => this.dom.overlayInput.click());
      this.dom.addTextBtn.addEventListener("click", () => this.addText());
      this.dom.addSpeakerBtn.addEventListener("click", () => this.addSpeaker());
      this.dom.ovAddEffect.addEventListener("click", () => this.addEffect());
      this.dom.ovEffectsList.addEventListener("input", (event) => this.updateEffectFromControl(event));
      this.dom.ovEffectsList.addEventListener("change", (event) => this.updateEffectFromControl(event));
      this.dom.ovEffectsList.addEventListener("click", (event) => {
        const button = event.target.closest("[data-effect-remove]");
        if (!button) return;
        const ov = this.getSelected();
        const row = button.closest("[data-effect-index]");
        if (!ov || !row) return;
        ov.effects.splice(Number(row.dataset.effectIndex), 1);
        this.renderEffects(ov);
      });
      this.dom.overlayInput.addEventListener("change", () => {
        this.loadFiles(this.dom.overlayInput.files);
      });
      this.dom.tlEmptyLane.addEventListener("click", () => this.dom.overlayInput.click());

      this.dom.overlayList.addEventListener("click", (event) => {
        const actionBtn = event.target.closest("[data-action]");
        if (actionBtn) {
          const item = actionBtn.closest(".overlay-item");
          const ov = item && this.overlays.find((entry) => entry.id === item.dataset.id);
          if (!ov) return;
          if (actionBtn.dataset.action === "visibility") {
            ov.visible = !ov.visible;
            this.renderList();
            this.updateTimelineClips();
            this.updateEditLayer();
            this.syncVideos(true);
          } else if (actionBtn.dataset.action === "remove") {
            this.removeOverlay(ov.id);
          }
          return;
        }

        const item = event.target.closest(".overlay-item");
        if (item) this.selectOverlay(item.dataset.id);
      });

      this.dom.overlayList.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        if (event.target.closest("button")) return;
        const item = event.target.closest(".overlay-item");
        if (!item) return;
        event.preventDefault();
        this.selectOverlay(item.dataset.id);
      });

      /* ---------- text editor ---------- */

      this.dom.ovText.addEventListener("input", () => {
        const ov = this.getSelected();
        if (!ov || ov.type !== "text" || ov.lines) return;
        ov.text = this.dom.ovText.value;
        this.updateEditLayer();
      });

      this.dom.ovText.addEventListener("change", () => {
        const ov = this.getSelected();
        if (!ov || ov.type !== "text" || ov.lines) return;
        ov.text = this.dom.ovText.value;
        this.syncTextName(ov);
        this.renderList();
        this.updateEditor();
        this.updateEditLayer();
      });

      this.dom.ovFont.addEventListener("change", () => {
        const ov = this.getSelected();
        if (!ov || ov.type !== "text") return;
        ov.font = this.dom.ovFont.value;
        this.updateEditLayer();
      });

      this.dom.ovAnim.addEventListener("change", () => {
        const ov = this.getSelected();
        if (!ov || ov.type !== "text") return;
        ov.animation = this.dom.ovAnim.value;
        this.updateEditLayer();
      });

      this.dom.ovFontSize.addEventListener("input", () => {
        const ov = this.getSelected();
        if (!ov || ov.type !== "text") return;
        ov.fontSize = clamp(parseFloat(this.dom.ovFontSize.value) || 72, 18, 160);
        this.dom.ovFontSizeValue.textContent = `${Math.round(ov.fontSize)}px`;
        this.updateEditLayer();
      });

      const bindTextToggle = (element, property) => {
        element.addEventListener("change", () => {
          const ov = this.getSelected();
          if (!ov || ov.type !== "text") return;
          ov[property] = element.checked;
          this.updateEditLayer();
        });
      };
      bindTextToggle(this.dom.ovShadow, "shadow");
      bindTextToggle(this.dom.ovStroke, "stroke");
      bindTextToggle(this.dom.ovUppercase, "uppercase");
      bindTextToggle(this.dom.ovNextLine, "showNextLine");

      this.dom.ovAlignGroup.addEventListener("click", (event) => {
        const btn = event.target.closest("[data-align]");
        if (!btn) return;
        const ov = this.getSelected();
        if (!ov || ov.type !== "text") return;
        ov.align = btn.dataset.align;
        this.updateEditor();
        this.updateEditLayer();
      });

      this.dom.ovPosRow.addEventListener("click", (event) => {
        const btn = event.target.closest("[data-pos]");
        if (!btn) return;
        const ov = this.getSelected();
        if (!ov || ov.type !== "text") return;
        ov.x = 0.5;
        ov.y = btn.dataset.pos === "top" ? 0.18 : btn.dataset.pos === "bottom" ? 0.84 : 0.5;
        this.updateEditLayer();
        this.ensurePreview(ov);
      });

      this.dom.ovColorRow.addEventListener("click", (event) => {
        const btn = event.target.closest("[data-color]");
        if (!btn) return;
        const ov = this.getSelected();
        if (!ov || ov.type !== "text") return;
        ov.color = btn.dataset.color;
        this.updateEditor();
        this.updateEditLayer();
      });

      this.dom.ovColor.addEventListener("input", () => {
        const ov = this.getSelected();
        if (!ov || ov.type !== "text") return;
        ov.color = this.dom.ovColor.value;
        this.updateEditLayer();
      });

      this.dom.ovPresetRow.addEventListener("click", (event) => {
        const btn = event.target.closest("[data-preset]");
        if (!btn) return;
        this.applyTextPreset(btn.dataset.preset);
      });

      this.dom.ovLyricsBtn.addEventListener("click", () => {
        const ov = this.getSelected();
        if (!ov || ov.type !== "text") return;
        if (this.isExporting()) {
          this.toast("Stop the export before importing lyrics.", "info");
          return;
        }
        this.dom.ovLyricsInput.value = "";
        this.dom.ovLyricsInput.click();
      });

      this.dom.ovLyricsInput.addEventListener("change", () => {
        const file = this.dom.ovLyricsInput.files && this.dom.ovLyricsInput.files[0];
        this.dom.ovLyricsInput.value = "";
        if (file) this.loadLyrics(file);
      });

      this.dom.ovLyricsClear.addEventListener("click", () => {
        const ov = this.getSelected();
        if (!ov || ov.type !== "text") return;
        const first = ov.lines && ov.lines[0] ? ov.lines[0].text : "";
        ov.lines = null;
        ov.lyricName = "";
        ov.text = first || "Your title";
        this.syncTextName(ov);
        this.updateEditor();
        this.renderList();
        this.updateEditLayer();
        this.toast("Lyrics removed. The text field is editable again.", "info");
      });

      this.dom.ovFull.addEventListener("change", () => {
        const ov = this.getSelected();
        if (!ov) return;
        ov.full = this.dom.ovFull.checked;
        if (ov.full) {
          ov.start = 0;
          ov.end = Math.max(0, this.getDuration());
        }
        this.updateTimelineClips();
        this.updateEditor();
        this.updateEditLayer();
        this.syncVideos(true);
      });

      this.dom.ovStart.addEventListener("change", () => this.applyTimes());
      this.dom.ovEnd.addEventListener("change", () => this.applyTimes());

      this.dom.ovFitGroup.addEventListener("click", (event) => {
        const btn = event.target.closest("[data-fit]");
        if (!btn) return;
        const ov = this.getSelected();
        if (!ov) return;
        ov.fit = btn.dataset.fit;
        this.updateEditor();
        this.updateEditLayer();
      });

      this.dom.ovOpacity.addEventListener("input", () => {
        const ov = this.getSelected();
        if (!ov) return;
        ov.opacity = clamp(parseFloat(this.dom.ovOpacity.value) || 1, 0.05, 1);
        this.dom.ovOpacityValue.textContent = `${Math.round(ov.opacity * 100)}%`;
        this.updateEditLayer();
      });

      this.dom.ovScale.addEventListener("input", () => {
        const ov = this.getSelected();
        if (!ov) return;
        ov.scale = clamp(parseFloat(this.dom.ovScale.value) || 1, 0.1, 3);
        this.dom.ovScaleValue.textContent = `${Math.round(ov.scale * 100)}%`;
        this.updateEditLayer();
      });

      this.dom.ovRotation.addEventListener("input", () => {
        const ov = this.getSelected();
        if (!ov) return;
        ov.rotation = clamp(parseFloat(this.dom.ovRotation.value) || 0, -180, 180);
        this.dom.ovRotationValue.textContent = `${Math.round(ov.rotation)}°`;
        this.updateEditLayer();
      });

      this.dom.ovMotion.addEventListener("change", () => {
        const ov = this.getSelected();
        if (!ov || ov.type !== "image" || ov.speaker) return;
        ov.motion = this.dom.ovMotion.value;
      });
      this.dom.ovMotionAmount.addEventListener("input", () => {
        const ov = this.getSelected();
        if (!ov || ov.type !== "image" || ov.speaker) return;
        ov.motionAmount = clamp(parseFloat(this.dom.ovMotionAmount.value) || 0, 0, 1);
        this.dom.ovMotionAmountValue.textContent = `${Math.round(ov.motionAmount * 100)}%`;
      });

      this.dom.ovReset.addEventListener("click", () => {
        const ov = this.getSelected();
        if (!ov) return;
        ov.x = 0.5;
        ov.y = 0.5;
        ov.scale = 1;
        ov.rotation = 0;
        ov.opacity = 1;
        ov.fit = "cover";
        this.updateEditor();
        this.updateEditLayer();
      });

      this.dom.ovDuplicate.addEventListener("click", () => this.duplicateSelected());

      this.dom.ovForward.addEventListener("click", () => {
        const ov = this.getSelected();
        if (ov) this.moveOverlay(ov.id, -1);
      });

      this.dom.ovBackward.addEventListener("click", () => {
        const ov = this.getSelected();
        if (ov) this.moveOverlay(ov.id, 1);
      });

      this.dom.ovRemove.addEventListener("click", () => {
        const ov = this.getSelected();
        if (ov) this.removeOverlay(ov.id);
      });

      this.dom.overlayEditLayer.addEventListener("pointerdown", (event) => this.onEditPointerDown(event));

      this.dom.timelineScroll.addEventListener("pointerdown", (event) => {
        if (this.isExporting()) return;
        if (document.activeElement === this.dom.ovStart || document.activeElement === this.dom.ovEnd) {
          document.activeElement.blur();
        }

        if (event.target.closest("#tlEmptyLane")) return;

        const clip = event.target.closest(".tl-clip");
        if (clip) {
          this.startClipDrag(event, clip);
          return;
        }

        const label = event.target.closest(".tl-label");
        if (label) {
          const row = label.closest(".tl-row");
          if (row && row.dataset.id) this.selectOverlay(row.dataset.id);
          return;
        }

        const lane = event.target.closest(".tl-lane, .tl-ruler");
        if (lane) this.startScrub(event, lane);
      });
    }
  }

  window.DrpOverlays = { OverlayManager };
})();
