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
  const MAX_OVERLAYS = 12;

  const IMAGE_RE = /\.(png|jpe?g|gif|webp|avif|bmp|svg)$/i;
  const VIDEO_RE = /\.(mp4|m4v|mov|webm|mkv|ogv)$/i;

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
      this.drag = null;
      this.tlDrag = null;
      this.scrub = null;
      this._lastActive = null;
      this._lastPlayheadPaint = 0;
      this._lastStageInteraction = 0;
      this._rulerDuration = -1;
      this._lastDuration = -1;

      this.dom = {
        addOverlayBtn: $("addOverlayBtn"),
        overlayInput: $("overlayInput"),
        overlayList: $("overlayList"),
        overlayCount: $("overlayCount"),
        overlayEditor: $("overlayEditor"),
        ovEditorName: $("ovEditorName"),
        ovEditorType: $("ovEditorType"),
        ovFull: $("ovFull"),
        ovStart: $("ovStart"),
        ovEnd: $("ovEnd"),
        ovFitGroup: $("ovFitGroup"),
        ovOpacity: $("ovOpacity"),
        ovOpacityValue: $("ovOpacityValue"),
        ovScale: $("ovScale"),
        ovScaleValue: $("ovScaleValue"),
        ovRotation: $("ovRotation"),
        ovRotationValue: $("ovRotationValue"),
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
      const active = !!(selected && this.isActive(selected, this.getTime()));
      if (active !== this._lastActive) {
        this._lastActive = active;
        this.updateEditLayer();
      }

      if (now - this._lastPlayheadPaint > 70) {
        this._lastPlayheadPaint = now;
        this.updatePlayhead();
      }

      this.syncVideos(false);
    }

    draw() {
      const t = this.getTime();
      const cw = this.canvas.width;
      const ch = this.canvas.height;
      if (!cw || !ch) return;

      for (let i = this.overlays.length - 1; i >= 0; i--) {
        const ov = this.overlays[i];
        if (!ov.ready || !this.isActive(ov, t)) continue;
        const el = ov.el;
        if (!el) continue;
        if (ov.type === "video" && el.readyState < 2) continue;

        const size = this.getDrawSize(ov, cw, ch);
        if (!(size.w > 0) || !(size.h > 0)) continue;

        this.ctx.save();
        this.ctx.globalAlpha = ov.opacity;
        this.ctx.globalCompositeOperation = "source-over";
        this.ctx.translate(ov.x * cw, ov.y * ch);
        this.ctx.rotate((ov.rotation * Math.PI) / 180);
        try {
          this.ctx.drawImage(el, -size.w / 2, -size.h / 2, size.w, size.h);
        } catch (e) { /* frame not ready */ }
        this.ctx.restore();
      }
    }

    consumeStageClick() {
      return performance.now() - this._lastStageInteraction < 350;
    }

    /* ---------- helpers ---------- */

    getSelected() {
      return this.overlays.find((ov) => ov.id === this.selectedId) || null;
    }

    isActive(ov, t) {
      return !!ov.visible && t >= ov.start - 0.0001 && t < ov.end - 0.0001;
    }

    getDrawSize(ov, cw, ch) {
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
          this.toast(`You can add up to ${MAX_OVERLAYS} overlays.`, "info");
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
      const ov = {
        id: `ov-${++this.seq}`,
        name: (file.name.replace(/\.[^.]+$/, "").replace(/[_]+/g, " ").trim() || "Overlay").slice(0, 64),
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

      if (type === "image") {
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
          this.toast(`Could not load "${file.name}".`, "error");
          this.removeOverlay(ov.id, true);
        };
        img.src = ov.url;
        ov.el = img;
      } else {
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
          this.captureVideoThumb(ov);
          this.renderList();
          this.updateTimelineClips();
          this.updateEditLayer();
        });
        video.addEventListener("error", () => {
          if (!this.overlays.includes(ov)) return;
          this.toast(`Could not decode "${file.name}".`, "error");
          this.removeOverlay(ov.id, true);
        });
        this.dom.overlayMedia.appendChild(video);
        ov.el = video;
      }

      this.renderList();
      this.buildTimeline();
      this.updateEditor();
      this.updateEditLayer();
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
      if (ov.url) URL.revokeObjectURL(ov.url);
      ov.el = null;

      this.overlays.splice(index, 1);
      if (this.selectedId === id) {
        const next = this.overlays[Math.min(index, this.overlays.length - 1)];
        this.selectedId = next ? next.id : null;
      }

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
        empty.innerHTML = "No overlays yet.<br><span>Add an image or video to place it over the visuals.</span>";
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
          } else {
            thumb = VIDEO_SVG;
          }

          const timeLabel = ov.full ? "Full timeline" : `${formatTime(ov.start)} – ${formatTime(ov.end)}`;
          item.innerHTML = `
            <span class="ov-thumb ${ov.type}">${thumb}</span>
            <span class="ov-meta">
              <strong>${escapeHtml(ov.name)}</strong>
              <span>${timeLabel} · ${ov.type === "video" ? "Video" : "Image"}</span>
            </span>
            <button class="ov-mini" type="button" data-action="visibility" aria-label="${ov.visible ? "Hide" : "Show"} overlay">${ov.visible ? EYE_SVG : EYE_OFF_SVG}</button>
            <button class="ov-mini danger" type="button" data-action="remove" aria-label="Remove overlay">×</button>
          `;
          list.appendChild(item);
        });
      }

      const n = this.overlays.length;
      this.dom.overlayCount.textContent = `${n} layer${n === 1 ? "" : "s"}`;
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
      if (t < ov.start || t >= ov.end) this.seekTo(ov.start);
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
      if (!ov) return;

      this.dom.ovEditorName.textContent = ov.name;
      this.dom.ovEditorType.textContent = ov.type === "video" ? "Video" : "Image";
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

    updateTransformUI(ov) {
      this.dom.ovScale.value = String(ov.scale);
      this.dom.ovScaleValue.textContent = `${Math.round(ov.scale * 100)}%`;
      this.dom.ovRotation.value = String(ov.rotation);
      this.dom.ovRotationValue.textContent = `${Math.round(ov.rotation)}°`;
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

    buildTimeline() {
      const tracks = this.dom.overlayTracks;
      tracks.innerHTML = "";

      this.overlays.forEach((ov) => {
        const row = document.createElement("div");
        row.className = "tl-row";
        row.dataset.id = ov.id;
        row.innerHTML = `
          <span class="tl-label" title="${escapeHtml(ov.name)}">
            <span class="tl-type-dot ${ov.type}"></span>
            <span class="tl-label-text">${escapeHtml(ov.name)}</span>
          </span>
          <div class="tl-lane">
            <div class="tl-clip ${ov.type}" data-id="${ov.id}">
              <span class="tl-clip-name">${escapeHtml(ov.name)}</span>
              <span class="tl-handle tl-handle-left" data-edge="start"></span>
              <span class="tl-handle tl-handle-right" data-edge="end"></span>
            </div>
          </div>
        `;
        tracks.appendChild(row);
      });

      this.updateTimelineClips();
      this.updateRuler();
      this.updatePlayhead();
    }

    updateTimelineClips() {
      const duration = Math.max(0.001, this.getDuration());

      this.overlays.forEach((ov) => {
        const row = this.dom.overlayTracks.querySelector(`.tl-row[data-id="${ov.id}"]`);
        if (!row) return;
        const clip = row.querySelector(".tl-clip");
        if (!clip) return;

        const start = clamp(ov.start, 0, duration);
        const end = clamp(ov.end, start, duration);
        const width = ((end - start) / duration) * 100;
        clip.style.left = `${(start / duration) * 100}%`;
        clip.style.width = `${Math.max(0.4, width)}%`;
        clip.classList.toggle("is-selected", ov.id === this.selectedId);
        clip.classList.toggle("is-hidden", !ov.visible);
        clip.classList.toggle("is-full", ov.full);
        clip.title = ov.full ? "Full timeline" : `${formatTime(ov.start)} – ${formatTime(ov.end)}`;
      });

      this.updateEmptyState();
    }

    updateEmptyState() {
      const count = this.overlays.length;
      this.dom.tlEmpty.classList.toggle("hidden", count > 0);
      this.dom.timelineStatus.textContent = count ? `${count} overlay${count === 1 ? "" : "s"}` : "No overlays";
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

      if (!ov || !ov.ready || !ov.visible || this.isExporting() || document.fullscreenElement || !this.isActive(ov, this.getTime())) {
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

    bind() {
      this.dom.addOverlayBtn.addEventListener("click", () => this.dom.overlayInput.click());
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
