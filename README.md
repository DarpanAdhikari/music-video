# Drp — Music Video Studio

Turn any song or video into a beat-reactive visualizer, place image, video or text overlays on top, and download the result as a video. Everything runs locally in the browser: no uploads, no accounts, no server.

Made by [darpanadhikari.com.np](https://darpanadhikari.com.np).

## Features

- **Any audio or video** — MP3, WAV, OGG, FLAC, M4A, AAC, Opus, MP4, MOV, WebM, MKV and more (whatever the browser can decode).
- **Video uploads use only the audio track.** The original footage is replaced by the generated visuals.
- **26 visual styles, organized by genre** — filter the Visual style card by Pop, Lofi, Devotional, Classical, Folk, EDM, Rock, Hip-Hop, Ambient or Retro. See [Visual styles by genre](#visual-styles-by-genre).
- **Five color themes** — Sunset, Ocean, Neon, Ember and Mono.
- **Beat-reactive rendering** — bass, low, mid and high bands drive the animation, with spectral-flux beat detection.
- **Image and video overlays** — add logos, artwork, titles or footage on top of the visuals. Each overlay can cover the full timeline or a custom time range.
- **Text and lyrics overlays** — add titles, artist names, credits or synced lyrics. Import `.lrc` or `.srt` files for automatic timing, then style with fonts, colors, outlines and six entrance/emphasis animations.
- **Stage editing** — drag to move, drag a corner to resize, use the top handle to rotate, and fine-tune fit, opacity, scale and rotation from the panel.
- **Layer management** — reorder overlays, toggle visibility, trim or move clips on the timeline, copy and duplicate clips, and remove what you do not need. Copies sit on the original's timeline track, keep its styling and duration, and stay fully independent.
- **Three export formats** — 16:9 (1280×720), 9:16 (720×1280) and 1:1 (1080×1080).
- **MP4 export** — H.264 video with audio where the browser supports it, WebM fallback otherwise. Overlays are composited into the exported frames.
- **High-quality post-processing** — when ffmpeg.wasm is available, exports can be re-encoded at CRF 20 with the veryfast preset for a cleaner, higher-bitrate result (opt-in via the **High-quality re-encode** checkbox in the Export card).
- **Built-in demo track** — “Midnight Groove” is synthesized locally so the studio works before you upload anything.
- **Multiple exports per session** — every click of **Export MP4** creates a new version that stays in the **Exported versions** list until you remove it.
- **Optional Drp clips on download** — when downloading, a dialog lets you prepend or append the bundled **Follow** or **Subscribe** clip (from `src/appent-videos/`) or insert it at a custom point. You can also download the raw exported file unchanged.
- **Choose save location and filename** — uses the browser's Save As picker when available, with a fallback to the standard download link.

## Visual styles by genre

Use the chips above the style grid to filter. Every style is driven by the same live audio features, so you can switch styles while recording.

| Genre | Styles |
| --- | --- |
| Pop | Spectrum, Particles, Bubbles, Confetti, Rings |
| Lofi | Rain, Cozy, Tape |
| Devotional | Halo, Diya |
| Classical | Ink, Stained Glass |
| Folk | Mandala, Petals |
| EDM | Warp, Tunnel, Lasers |
| Rock | Shockwave, Electric |
| Hip-Hop | Splatter, Subwoofer |
| Ambient | Aurora, Orbit, Nebula |
| Retro | Retro, VHS |

## Getting started

Open `index.html` directly in a modern browser, or serve the folder:

```bash
python3 -m http.server 8080
# then open http://localhost:8080
```

The demo track starts rendering as soon as the page loads. Press play, pick a style and theme, then upload your own track.

> Opening via `file://` works in Chrome and Firefox. If your browser restricts local files, use the local server above.

## Adding overlays

1. Click **Media** or **Text** in the Overlays card (or the dashed lane in the timeline to add media).
2. An overlay is placed over the whole timeline by default.
3. Select it in the layer list, then:
   - Drag it on the stage to move it.
   - Drag a corner handle to resize it.
   - Drag the round handle above the box to rotate it.
   - Adjust **Opacity**, **Scale** and **Rotation** in the panel.
   - Uncheck **Full timeline** to set a start and end time, or drag / trim its clip on the timeline.
   - Use **Forward** / **Backward** to change layer order, the eye button to hide it, and **Remove** to delete it.
4. Overlays are drawn on the canvas, so they appear in exports exactly as placed. Selection handles are editing-only and never recorded.

### Text and lyrics

- **Text** creates an editable title or caption layer. Switch between Title, Artist, Lyrics and Credit presets, then type directly in the panel.
- Choose a font (Display, Sans, Serif, Mono), size, alignment, color, shadow, outline, uppercase and quick top/middle/bottom position.
- **Animations:** Fade, Rise, Typewriter, Word Pop, Karaoke or None. Text animates from its line start and is shown fully while paused so it stays easy to edit.
- **Lyrics:** click **Import LRC / SRT** and pick a `.lrc`, `.srt` or plain `.txt` file. LRC/SRT timestamps are used directly; plain text lines are spaced evenly across the track. Use **Next line** to show the upcoming line and **Karaoke** to fill the current line in gold as it is sung.
- Long lines automatically shrink to fit the frame, so 9:16 reels and 1:1 posts stay readable. Drag the text on the stage to reposition it, or use the Top/Middle/Bottom buttons.

### Copying and duplicating clips

- Select an overlay and press **Ctrl/⌘+C**, then **Ctrl/⌘+V** to paste an independent copy immediately after the original clip. The copy stays on the same timeline track, right next to the source, so repeated pastes build a continuous sequence across the full song.
- **Duplicate** in the overlay panel (or **Ctrl/⌘+D**) does the same in one click.
- The copy keeps the source clip's length, styling, animation, text and media, but it is a separate clip: moving it, trimming it, retyping its text or deleting it never changes the original. Lyrics copies shift their line timing with the new clip start.
- When a pasted clip would run past the end of the track it wraps back to the start, so keep an eye on placement if you chain many copies.

Notes:

- Overlay videos are muted and loop within their clip; only the main track's audio is exported.
- Up to 80 clips can be added at once. Copies of the same overlay share one timeline track, and the track label shows how many clips it contains.
- Wait for an overlay to finish loading before exporting; the export button will remind you if one is still decoding.

## Exporting

1. Load a track and choose an aspect ratio.
2. Add and arrange any overlays.
3. Click **Export MP4** (or **Export WEBM** if MP4 recording is unavailable).
4. Keep the tab visible while recording — export happens in real time, so a 3-minute song takes about 3 minutes.
5. When the track ends (or you click **Stop & save**), the result is added to the **Exported versions** list below the button.
6. Click **Download** on any version. A dialog opens where you can:
   - **Choose a filename** and pick the save folder (Save As picker) or use the standard download.
   - **Toggle “Add a Drp clip”** to prepend/append/insert the Follow or Subscribe clip (about 8 seconds each).
   - **Position:** Beginning, End, or Between (with a slider to set the insert point).
   - Uncheck “Add a Drp clip” to download the raw exported file.
7. You can export as many versions as you like — earlier versions stay in the list until you remove them individually or click **Clear all**.

Notes:

- Chrome/Edge record **MP4 with H.264 video and Opus audio**.
- Safari may produce MP4 with AAC audio.
- Browsers without MP4 canvas recording fall back to WebM.
- The exported file contains only the canvas animation and overlays, not the surrounding UI.
- Audio is recorded pre-volume, so muting the preview does not mute the export.

## Keyboard shortcuts

| Key | Action |
| --- | --- |
| `Space` | Play / pause |
| `←` / `→` | Seek 5 seconds |
| `1`–`6` | Switch to Aurora, Spectrum, Particles, Orbit, Warp or Retro |
| `[` / `]` | Cycle through every visual style |
| `F` | Fullscreen |

## Project structure

```
index.html                    Markup and studio layout
src/core/app.js               Audio graph, uploads, playback, feature extraction, MP4 export
src/visualizer/visualizer.js  Canvas engine: themes, 26 styles, shared effects
src/overlay/overlays.js       Overlay manager: media/text, LRC/SRT lyrics, stage editing, layers, timeline, compositing
src/export/render-worker.js   Optional OffscreenCanvas background renderer
src/ui/styles.css             Dark glass UI, responsive layout, timeline and overlay styles
```

No build step or dependencies are required. The only external requests are the Google Fonts stylesheet and the optional ffmpeg.wasm CDN scripts used for high-quality export; the studio still works offline with the real-time encoder if they are unavailable.

## How it works

- A single `AudioContext` feeds an `AnalyserNode`.
- Audio files play through a hidden `<video>` element connected via `MediaElementAudioSourceNode`; video files use the same path but only their audio is visualized.
- The demo is rendered with `OfflineAudioContext` and looped from an `AudioBufferSourceNode`.
- Every animation frame reads the frequency and time-domain data, smooths the four bands, detects onsets with spectral flux, and passes the feature object to the canvas renderer.
- Overlays are drawn onto the same canvas after the visualizer each frame, with their own position, scale, rotation, opacity and time range. Video overlays are kept in sync with playback and loop inside their clip. Text overlays are rendered with the Canvas 2D text API, measured to auto-fit the frame, and lyrics advance with the track time.
- Export combines `canvas.captureStream(60)` with a `MediaStreamDestination` tap and records via `MediaRecorder`. Exports with overlays use the real-time path so every layer is composited into the recording.

## Bundled clips for download

The `src/appent-videos/` folder contains two short clips that can be appended to exports at download time:

- **follow.mp4** — 7.9 s, 1280×720, H.264/AAC
- **subscribe.mp4** — 8.0 s, 640×360, H.264/AAC

When you open the download dialog, you can choose one of these clips and place it at the beginning, end, or a custom point inside your video. The clips are re-encoded on the fly to match your export resolution and frame rate (30 fps, yuv420p). If you don't want a clip, just switch the toggle off and the original exported file downloads unchanged.

## Troubleshooting

- **No sound after upload** — some browsers block autoplay until you press play. Click the play button.
- **Export button says unavailable** — the browser lacks canvas `captureStream` or `MediaRecorder` support. Try Chrome, Edge or Safari.
- **Export is choppy** — keep the tab focused and close heavy background tabs. Recording is real time.
- **A file will not decode** — the browser may not support its codec. Try MP3, WAV, M4A, MP4 (H.264/AAC) or WebM.
- **An overlay will not load** — the browser may not support its codec. Try PNG, JPEG, WebP, MP4 (H.264) or WebM.
- **Demo still says “synthesizing…”** — offline audio rendering can take a few seconds on slower machines. Upload a track meanwhile if you prefer.

## Privacy

Files are read locally with the File API and never leave the device. There is no analytics or backend.
