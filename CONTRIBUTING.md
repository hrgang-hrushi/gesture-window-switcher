# Contributing to Gesture Window Switcher

Thanks for helping improve Gesture Window Switcher! Contributions of all sizes—bug fixes, gesture tuning, macOS compatibility improvements, tests, and documentation—are welcome.

## Development Setup

Requirements:
- macOS with a webcam (for testing camera/AppleScript end-to-end)
- Node.js 20+ and npm

```bash
git clone https://github.com/hrgang-hrushi/gesture-window-switcher.git
cd gesture-window-switcher
npm install
npm test
npm start
```

## Project Layout

- `main.js` — Electron main process: menu bar tray, IPC, calibration persistence
- `preload.js` — `contextIsolation` IPC bridge between main and renderer
- `macActions.js` — `osascript` System Events keyboard bridge
- `renderer/zoneStateMachine.mjs` — Pure zone detection and calibration logic
- `renderer/gestureDetector.js` — Camera stream + MediaPipe Hand Landmarker loop
- `renderer/previewOverlay.js` — Floating camera preview zone overlay
- `test/` — Node built-in test suite (`npm test`)

## Checks Before Opening a PR

1. Run syntax checks and tests:
   ```bash
   npm run check
   npm test
   ```
2. Keep `renderer/zoneStateMachine.mjs` free of DOM/Electron imports so state-machine changes stay unit-testable.
3. Preserve the privacy guarantee: camera frames must stay in memory and never be persisted or transmitted.
4. Update `README.md` or `CHANGELOG.md` if your change alters user-facing behavior or settings.

## Pull Request Process

- Keep PRs focused on one fix or feature.
- Describe how you tested the change (automated tests + manual macOS version/camera verification if applicable).
- For larger changes (like bundling MediaPipe offline or adding new gesture actions), open an issue first to align on approach.
