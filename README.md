# Drp — Music Video Studio

Turn any song or video into a beat-reactive visualizer, place image or video overlays on top, and download the result as a video. Everything runs locally in the browser: no uploads, no accounts, no server.

Made by [darpanadhikari.com.np](https://darpanadhikari.com.np).

## Features

- **Any audio or video** — MP3, WAV, OGG, FLAC, M4A, AAC, Opus, MP4, MOV, WebM, MKV and more (whatever the browser can decode).
- **Video uploads use only the audio track.** The original footage is replaced by the generated visuals.
- **Six visual styles** — Aurora, Spectrum, Particles, Orbit, Warp and Retro.
- **Five color themes** — Sunset, Ocean, Neon, Ember and Mono.
- **Beat-reactive rendering** — bass, low, mid and high bands drive the animation, with spectral-flux beat detection.
- **Image and video overlays** — add logos, artwork, titles or footage on top of the visuals. Each overlay can cover the full timeline or a custom time range.
- **Stage editing** — drag to move, drag a corner to resize, use the top handle to rotate, and fine-tune fit, opacity, scale and rotation from the panel.
- **Layer management** — reorder overlays, toggle visibility, trim or move clips on the timeline, and remove what you do not need.
- **Three export formats** — 16:9 (1280×720), 9:16 (720×1280) and 1:1 (1080×1080).
- **MP4 export** — H.264 video with audio where the browser supports it, WebM fallback otherwise. Overlays are composited into the exported frames.
- **Built-in demo track** — “Midnight Groove” is synthesized locally so the studio works before you upload anything.

## Getting started

Open `index.html` directly in a modern browser, or serve the folder:

```bash
python3 -m http.server 8080
# then open http://localhost:8080
```

The demo track starts rendering as soon as the page loads. Press play, pick a style and theme, then upload your own track.

> Opening via `file://` works in Chrome and Firefox. If your browser restricts local files, use the local server above.

## Adding overlays

1. Click **Add image or video** in the Overlays card (or the dashed lane in the timeline).
2. The overlay is placed full-screen and covers the whole timeline by default.
3. Select it in the layer list, then:
   - Drag it on the stage to move it.
   - Drag a corner handle to resize it.
   - Drag the round handle above the box to rotate it.
   - Adjust **Fit**, **Opacity**, **Scale** and **Rotation** in the panel.
   - Uncheck **Full timeline** to set a start and end time, or drag / trim its clip on the timeline.
   - Use **Forward** / **Backward** to change layer order, the eye button to hide it, and **Remove** to delete it.
4. Overlays are drawn on the canvas, so they appear in exports exactly as placed. Selection handles are editing-only and never recorded.

Notes:

- Overlay videos are muted and loop within their clip; only the main track's audio is exported.
- Up to 12 overlays can be added at once.
- Wait for an overlay to finish loading before exporting; the export button will remind you if one is still decoding.

## Exporting

1. Load a track and choose an aspect ratio.
2. Add and arrange any overlays.
3. Click **Export MP4** (or **Export WEBM** if MP4 recording is unavailable).
4. Keep the tab visible while recording — export happens in real time, so a 3-minute song takes about 3 minutes.
5. When the track ends (or you click **Stop & save**), the result appears below the button. Click **Download**.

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
| `1`–`6` | Switch visual style |
| `F` | Fullscreen |

## Project structure

```
index.html      Markup and studio layout
styles.css      Dark glass UI, responsive layout, timeline and overlay styles
visualizer.js   Canvas engine: themes, styles, shared effects
overlays.js     Overlay manager: uploads, stage editing, layers, timeline, compositing
app.js          Audio graph, uploads, playback, feature extraction, MP4 export
```

No build step or dependencies are required. The only external request is the Google Fonts stylesheet; the app itself works offline once cached.

## How it works

- A single `AudioContext` feeds an `AnalyserNode`.
- Audio files play through a hidden `<video>` element connected via `MediaElementAudioSourceNode`; video files use the same path but only their audio is visualized.
- The demo is rendered with `OfflineAudioContext` and looped from an `AudioBufferSourceNode`.
- Every animation frame reads the frequency and time-domain data, smooths the four bands, detects onsets with spectral flux, and passes the feature object to the canvas renderer.
- Overlays are drawn onto the same canvas after the visualizer each frame, with their own position, scale, rotation, opacity and time range. Video overlays are kept in sync with playback and loop inside their clip.
- Export combines `canvas.captureStream(30)` with a `MediaStreamDestination` tap and records via `MediaRecorder`.

## Troubleshooting

- **No sound after upload** — some browsers block autoplay until you press play. Click the play button.
- **Export button says unavailable** — the browser lacks canvas `captureStream` or `MediaRecorder` support. Try Chrome, Edge or Safari.
- **Export is choppy** — keep the tab focused and close heavy background tabs. Recording is real time.
- **A file will not decode** — the browser may not support its codec. Try MP3, WAV, M4A, MP4 (H.264/AAC) or WebM.
- **An overlay will not load** — the browser may not support its codec. Try PNG, JPEG, WebP, MP4 (H.264) or WebM.
- **Demo still says “synthesizing…”** — offline audio rendering can take a few seconds on slower machines. Upload a track meanwhile if you prefer.

## Privacy

Files are read locally with the File API and never leave the device. There is no analytics or backend.
