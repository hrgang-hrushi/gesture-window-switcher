# Gesture Window Switcher

[![CI](https://github.com/hrgang-hrushi/gesture-window-switcher/actions/workflows/ci.yml/badge.svg)](https://github.com/hrgang-hrushi/gesture-window-switcher/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Platform: macOS](https://img.shields.io/badge/platform-macOS-lightgrey.svg)](https://github.com/hrgang-hrushi/gesture-window-switcher/releases)

Swipe your hand left or right in front of your Mac's camera to switch between full-screen desktops (Spaces) — like a 4-finger trackpad swipe, but with your hand in the air. The app lives quietly in your menu bar as a 🖐️ icon.

**Nothing is recorded.** Your camera frames are analyzed on your Mac in memory using MediaPipe's Hand Landmarker and thrown away instantly. No video is saved, stored, or sent anywhere. (MediaPipe's WASM runtime and hand-landmarker model are fetched from CDN once at startup; camera data stays 100% on-device.)

![How Gesture Window Switcher works](docs/how-it-works.svg)

---

## Requirements

- A Mac with a built-in or external webcam
- Two or more desktops (Spaces) set up in Mission Control (see **Set up at least 2 desktops** below)
- Camera & Accessibility permissions granted in macOS System Settings

---

## Install

### Option A: Download the Mac App (recommended)

1. Download the latest `.dmg` (Apple Silicon `arm64` or Intel `x64`) from [GitHub Releases](https://github.com/hrgang-hrushi/gesture-window-switcher/releases).
2. Drag **Gesture Window Switcher.app** into **Applications**.
3. Because releases are currently unsigned, remove the quarantine flag or right-click → **Open** on first launch:
   ```bash
   xattr -cr "/Applications/Gesture Window Switcher.app"
   ```
4. Launch **Gesture Window Switcher** and allow Camera + Accessibility permissions when prompted.

### Option B: Run from Source

Requires [Node.js](https://nodejs.org) 20+:

```bash
git clone https://github.com/hrgang-hrushi/gesture-window-switcher.git
cd gesture-window-switcher
npm install
npm start
```

Keep the Terminal window open while running from source (closing it quits the app).

---

## First-Time Permissions & Spaces Setup

### 1. Grant Camera permission
macOS will ask to allow camera access on first launch. If you missed it:

> **System Settings → Privacy & Security → Camera** → enable **Gesture Window Switcher** (or **Electron** if running via `npm start`)

### 2. Set up at least 2 desktops (important!)
The app sends the same shortcut as a trackpad swipe (`Ctrl+←` / `Ctrl+→`), and macOS only switches desktops if you have more than one Space:

1. Press **F3** (or swipe up with 3 fingers) to open Mission Control
2. Move your cursor to the top edge of the screen
3. Click **+** in the top-right corner to add another desktop, then click a desktop to exit

### 3. Grant Accessibility permission (required for swiping to work)
Without Accessibility access, the app tracks your hand but cannot send keystrokes:

> **System Settings → Privacy & Security → Accessibility** → enable **Gesture Window Switcher** (or **Electron**)

Restart the app after granting Accessibility permission (menu bar 🖐️ → **Quit** → relaunch).

### 4. Verify it works
Click **🖐️** in the menu bar and select **Test Action (Ctrl+→)**.
- Desktop switches → permissions are working.
- Nothing happens → make sure you have 2+ Spaces and Accessibility permission enabled.

---

## Using It

1. Hold an open palm in front of the camera.
2. **Swipe left → right** to switch to the next desktop.
3. **Swipe right → left** to switch to the previous desktop.
4. Let your hand pause briefly between swipes (`~220 ms`) so the return motion isn't counted as another swipe.

The tray icon flashes ⬅️ or ➡️ whenever a swipe triggers.

---

## Menu Bar Settings (🖐️)

| Setting | What it does |
| --- | --- |
| **Pause / Resume Detection** | Stop or start hand tracking without quitting |
| **Show Camera Preview** | Floating preview showing camera feed, zone lines, and hand indicator |
| **Sensitivity** | Low / Medium / High — controls how far your hand must travel to trigger |
| **Calibrate to My Swipes** | Swipe left and right during the 8-second window to tailor zones to your reach |
| **Test Action (Ctrl+→)** | Sends one real `Ctrl+→` keystroke to verify Accessibility permission |
| **Switch Shortcut** | `Control + Arrow` (Spaces, default) · `` Cmd + ` `` (cycle app windows) |
| **Launch at Login** | Automatically start in the menu bar when you sign in to macOS |
| **Quit** | Exit the app |

---

## Troubleshooting

| Problem | Fix |
| --- | --- |
| Tray flashes ⬅️/➡️ but nothing switches | Add 2+ Spaces in Mission Control or enable Accessibility permission |
| Tray flashes ⚠️ | Hover the tray icon to see the exact error message |
| "Camera stream is stuck" window | Close other apps using the camera (FaceTime/Zoom) and check Camera permission |
| Hand not detected | Improve front lighting; keep your hand close enough to be clearly visible |
| Swipes fire in both directions | Pause briefly between swipes so the state machine re-arms cleanly |

---

## Development

```bash
npm run check     # syntax check all main, preload, and renderer scripts
npm test          # run unit tests for the zone state machine & shortcut bridge
npm run dist:mac  # build macOS .dmg and .zip installers into dist/
```

### Project Structure

```
main.js                       Menu bar tray, window lifecycle, IPC, calibration storage
preload.js                    Context-isolated bridge between main and renderer windows
macActions.js                 AppleScript bridge (osascript System Events)
renderer/index.html           Hidden detector window host
renderer/zoneStateMachine.mjs  Pure position-based zone & calibration state machine
renderer/gestureDetector.js   MediaPipe Hand Landmarker + camera loop
renderer/preview.html         Optional floating camera preview window
renderer/previewOverlay.js    Draws zone lines, calibration state, and hand position
renderer/camera.js            Camera stream for the preview window
test/                         Unit tests (node --test)
```

---

## Contributing & Security

- Contributions are welcome! See [CONTRIBUTING.md](CONTRIBUTING.md).
- For security or privacy reports, see [SECURITY.md](SECURITY.md).
- Licensed under the [MIT License](LICENSE).
