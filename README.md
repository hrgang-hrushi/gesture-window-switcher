# Gesture Window Switcher

Lives in your macOS menu bar (🖐️ icon). Swipe your open hand left or right in
front of your webcam and it sends the same shortcut as a 4-finger trackpad
swipe, so you can switch between full-screen windows/Spaces without a
trackpad.

**Nothing is recorded.** Camera frames are read, analyzed in memory, and
thrown away immediately. No video is written to disk, stored, or sent over
the network. The hand-tracking model runs entirely on your machine (its code
is loaded once from a CDN at startup, same as loading any web page's
JavaScript — your camera footage itself never leaves your device).

## Setup

1. Install [Node.js](https://nodejs.org) if you don't have it.
2. In this folder, run:
   ```
   npm install
   npm start
   ```
3. macOS will prompt for **Camera** access — allow it.
4. Go to **System Settings → Privacy & Security → Accessibility**, and enable
   this app (it needs this to simulate the swipe keystroke — without it,
   detection will run but nothing will actually switch windows).
5. Look for the 🖐️ icon in your menu bar — that's the app. Click it for
   status, pause/resume, sensitivity, shortcut choice, and an optional
   camera preview.

## Using it

- Hold your open hand up so the camera can see it, then swipe it briskly
  left or right (like turning a small steering wheel), roughly all the way
  across the frame.
- Slow or small movements are ignored on purpose, so it doesn't fire from
  normal typing/desk movement.
- If nothing happens even though you see the tray icon flash ⬅️/➡️, the
  Accessibility permission (step 4) probably isn't granted yet.

## Settings (from the menu bar dropdown)

- **Pause/Resume** — turn detection off without quitting
- **Show Camera Preview** — a small floating grayscale window with the live
  feed, useful for aiming/testing, off by default
- **Sensitivity** — Low/Medium/High controls how big and fast a swipe needs
  to be to trigger
- **Calibrate to My Swipes** — teaches the detector your natural swipe
  speed and distance: swipe left/right at least 3 times during the 8-second
  window. Thresholds are set slightly below what you do, so your swipes
  always register. Saved across restarts.
- **Switch Shortcut** — choose which macOS shortcut gets sent:
  - *Control + Arrow* (default) — matches macOS's built-in Spaces/full-screen
    app switching
  - *Cmd + `* — cycles between windows of the current app instead

  If you've customized your own Mission Control shortcuts in System
  Settings, pick whichever option matches, or edit the key codes directly in
  `macActions.js`.

## Known limitations

- Needs decent, consistent lighting to track your hand reliably.
- Works with one hand at a time (numHands: 1) — simplest and most reliable
  for this use case.
- Built and tested for macOS only; the AppleScript keystroke bridge is
  macOS-specific.
- This is a personal local tool, not signed/notarized for distribution —
  the Accessibility permission grant is tied to this specific build on this
  specific machine. If you rebuild it, you'll need to re-grant permission.

## Project structure

```
main.js                    Electron main process: tray icon, menu, IPC, app lifecycle
preload.js                  Safe bridge between renderer and main process
macActions.js                Sends the actual swipe keystroke via AppleScript
renderer/index.html          Hidden window - runs camera + hand tracking in the background
renderer/gestureDetector.js  MediaPipe hand tracking + swipe detection algorithm (v2)
renderer/preview.html        Optional floating grayscale preview window
renderer/previewOverlay.js   Draws hand position/thresholds on the preview window
renderer/camera.js           Drives the preview window's camera feed
```
