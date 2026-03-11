# 🎨 Virtual Drawing Canvas

A browser-based drawing app controlled entirely by hand gestures — no mouse or stylus needed. Uses your webcam and MediaPipe Hands to track finger movements in real time.

![Dark glassmorphism UI with neon brush strokes](.github/preview.png)

---

## Features

- **Hand tracking** — powered by [MediaPipe Hands](https://google.github.io/mediapipe/solutions/hands), runs entirely in the browser (no server, no install)
- **Gesture controls** — draw, erase, and pause using natural hand poses
- **Smooth brush strokes** — quadratic Bézier curves with neon glow
- **Color palette** — 10 preset colors + custom color picker
- **Eraser** — gesture-activated or toolbar button
- **Undo / Clear / Save** — full undo history (40 steps), export to PNG
- **Mouse / touch fallback** — works without a camera too
- **Keyboard shortcuts** — for power users

---

## Gestures

| Gesture | Action |
|---------|--------|
| ☝️ Index finger up | **Draw** |
| ✌️ Index + middle up (peace sign) | **Erase** |
| ✋ Open palm / fist / any other pose | **Lift pen** (stop drawing) |

The tracker requires 4 consecutive identical frames before switching gesture — this prevents flicker and accidental tool changes.

---

## Getting Started

### Requirements

- A modern browser (Chrome, Edge, or Safari 15+)
- A webcam
- A local HTTP server (camera access requires `localhost` or HTTPS)

### Run locally

```bash
# Clone or download the project
cd VirtualDrawingCanvas

# Start a local server (any of these work)
python3 -m http.server 8080
# or: npx serve .
# or: npx http-server .

# Open in browser
open http://localhost:8080
```

The first load downloads the MediaPipe hand-tracking model (~10 MB) from jsDelivr CDN — subsequent loads are cached.

---

## Keyboard Shortcuts

| Key | Action |
|-----|--------|
| `P` | Switch to Pen |
| `E` | Switch to Eraser |
| `C` | Clear canvas |
| `Ctrl / ⌘` + `Z` | Undo |
| `Ctrl / ⌘` + `S` | Save as PNG |
| `Escape` | Stop current stroke |

---

## Project Structure

```
VirtualDrawingCanvas/
├── index.html          # App shell, canvas layers, toolbar markup
├── styles.css          # Dark glassmorphism theme (CSS variables)
├── js/
│   ├── canvas.js       # DrawingCanvas – Bézier strokes, undo, eraser, export
│   ├── handTracker.js  # HandTracker – MediaPipe wrapper, gesture detection, skeleton
│   ├── ui.js           # UI – color palette, tool buttons, status indicator
│   └── app.js          # Entry point – wires all modules, mouse/touch fallback
└── tests/
    └── test.html       # 65 browser-based unit tests (no external dependencies)
```

---

## Running Tests

Open the test suite in your browser:

```bash
open http://localhost:8080/tests/test.html
```

Click **Run All Tests**. All 65 tests cover:

- `DrawingCanvas` — stroke lifecycle, undo history, Bézier smoothing, eraser compositing
- `HandTracker` — gesture detection, debounce stability, coordinate mapping
- `UI` — tool selection, color picking, status updates, gesture hints
- Keyboard shortcuts
- Mouse/touch fallback mode
- Palette data integrity

---

## How It Works

1. `getUserMedia` opens the webcam stream into a `<video>` element
2. MediaPipe Hands processes each frame and returns 21 3D hand landmarks
3. `HandTracker` maps landmark positions to screen coordinates (mirroring X to match the CSS-flipped video), detects the current gesture, and smooths the cursor with an exponential moving average
4. `app.js` translates gestures into `startDraw / draw / stopDraw` calls on `DrawingCanvas`
5. `DrawingCanvas` renders smooth Bézier curves with neon `shadowBlur` glow onto an HTML5 Canvas

---

## Browser Compatibility

| Browser | Support |
|---------|---------|
| Chrome 90+ | ✅ Full |
| Edge 90+ | ✅ Full |
| Safari 15.4+ | ✅ Full (`backdrop-filter` supported) |
| Firefox 103+ | ✅ Full |
| Mobile Chrome/Safari | ✅ Touch fallback |

> Camera access requires `localhost` or an HTTPS origin (`getUserMedia` restriction).

---

## License

MIT
