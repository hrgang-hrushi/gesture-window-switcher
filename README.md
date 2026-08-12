# Gesture Window Switcher

Swipe your hand left or right in front of your Mac's camera to switch
between full-screen desktops (Spaces) — like a 4-finger trackpad swipe,
but with your hand in the air. The app lives quietly in your menu bar as a
🖐️ icon.

**Nothing is recorded.** Your camera frames are analyzed on your Mac in
memory and thrown away instantly. No video is saved, stored, or sent
anywhere. The hand-tracking model runs on your device.

---

## Requirements

- A Mac with a built-in or external camera (webcam)
- [Node.js](https://nodejs.org) — click the big green button, install it,
  and accept all defaults. (You only need this to run the app; after
  installing it you never have to think about it again.)
- Two or more desktops set up (see step 6 below — this is a very common
  reason "it doesn't do anything")

---

## Setup (10 minutes, most of it one-time permissions)

### 1. Open Terminal

Press `Cmd + Space`, type **Terminal**, and press Enter.

### 2. Download the app

```bash
cd ~/Downloads/gesture-window-switcher
```

If the folder is somewhere else, type `cd ` (with a space), then drag the
folder into the Terminal window, and press Enter.

### 3. Install the dependencies (first time only)

```bash
npm install
```

This downloads the tools the app needs. It takes a minute and only needs
to be done once.

### 4. Start the app

```bash
npm start
```

Keep this Terminal window open while you use the app — closing it quits
the app.

### 5. Grant camera permission

macOS will ask *"Electron wants to use your camera"* — click **Allow**.
If you missed it, or the app can't see your hand:

> **System Settings → Privacy & Security → Camera** → enable **Electron**

### 6. Set up at least 2 desktops (important!)

The app sends the same shortcut as a trackpad swipe, and macOS only
switches desktops if you have more than one.

1. Press **F3** (or swipe up with 3 fingers) to open Mission Control
2. Move your cursor to the very top of the screen
3. Click the **+** button in the top-right corner (add a desktop)
4. Add a second one if you like, then click one of the desktops to return

### 7. Grant accessibility permission (required for swiping to work)

Without this, the app can track your hand but **cannot switch anything**.

> **System Settings → Privacy & Security → Accessibility** → enable
> **Electron**

> If Electron isn't listed, run the app first (step 4), then check again.
> You may need to restart the app after granting it: menu bar 🖐️ → Quit,
> then `npm start` again.

### 8. Verify it works (30 seconds)

Click the **🖐️** icon in your menu bar and choose **Test Action (Ctrl+→)**.

- ✅ Your desktop switches → everything is working. Swipe away!
- ❌ Nothing happens → you probably don't have 2+ desktops (step 6), or
  the Accessibility permission (step 7) isn't granted.

---

## Using it

1. Make sure your hand is visible to the camera, open palm
2. **Swipe left → right** across the camera view: go to the next desktop
3. **Swipe right → left**: go to the previous desktop
4. Let your hand come to rest briefly between swipes so the return motion
   isn't counted as another swipe

The tray icon flashes ⬅️ / ➡️ every time it fires, so you always know it
saw you.

---

## Menu bar settings (click the 🖐️ icon)

| Setting | What it does |
|---|---|
| **Pause / Resume Detection** | Stop/start hand tracking without quitting |
| **Show Camera Preview** | Small floating window showing the camera feed + zone lines — great for aiming |
| **Sensitivity** | Low / Medium / High — how far your hand must travel to trigger |
| **Calibrate to My Swipes** | Swipe left/right a few times during the 8-second window; the app remembers your reach |
| **Test Action (Ctrl+→)** | Sends one real Ctrl+→ keystroke so you can confirm permissions work |
| **Switch Shortcut** | `Ctrl+Arrow` = switch desktops (default) · `` Cmd+` `` = cycle windows of the current app |
| **Quit** | Exit the app |

---

## Troubleshooting

| Problem | Fix |
|---|---|
| Tray flashes ⬅️/➡️ but nothing switches | You need 2+ desktops (step 6) or Accessibility permission (step 7) |
| Tray flashes ⚠️ | Hover the tray icon — it shows the exact reason |
| "Camera stream is stuck" window | Camera in use by another app (FaceTime/Zoom) or Camera permission missing |
| Hand not detected at all | Lighting — face a light source; keep your hand close enough to fill the frame |
| Swipes fire in both directions from one motion | Rest your hand between swipes (the app ignores the return stroke only after a pause) |
| App won't start | Run `npm install` again, then `npm start` |

---

## Project structure

```
main.js                    Menu bar app: tray icon, menu, shortcuts, IPC
preload.js                 Small bridge between the app windows
macActions.js              Sends the Ctrl+Arrow keystroke via AppleScript
renderer/index.html        Hidden window that runs the camera + tracking
renderer/gestureDetector.js  MediaPipe hand tracking + swipe detection (zone-based)
renderer/preview.html      Optional floating camera preview window
renderer/previewOverlay.js Draws hand position + zone lines on the preview
renderer/camera.js         Camera feed for the preview window
```

---

## Notes

- macOS only (the keystroke bridge uses AppleScript)
- One hand at a time — deliberately simple and reliable
- Not signed/notarized, so permissions are tied to this build on this
  machine. If you rebuild or move the app, grant permissions again.
