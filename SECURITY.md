# Security Policy

## Privacy & Camera Architecture

Gesture Window Switcher processes camera frames **entirely in memory on your Mac**:

- No video, frames, or landmark coordinates are recorded, written to disk, or sent over the network.
- At startup, the detector window downloads MediaPipe's WebAssembly runtime (`@mediapipe/tasks-vision`) and `hand_landmarker.task` model from public CDNs (jsDelivr and Google Cloud Storage) so hand tracking runs locally on-device.
- Calibration boundaries are stored locally in Electron's `userData` directory (`calibration.json`).
- Window switching relies on macOS `System Events` (`osascript`) with explicit user-granted Camera and Accessibility permissions.

## Supported Versions

| Version | Supported |
| --- | --- |
| `1.x` | Yes |

## Reporting a Vulnerability

If you discover a security or privacy issue (for example, unintended IPC exposure in `preload.js` or AppleScript execution issues in `macActions.js`):

1. **Do not open a public issue** with exploit details.
2. Report it privately via GitHub Security Advisories on `hrgang-hrushi/gesture-window-switcher` or email `bussiwhrushi@gmail.com`.
3. Include steps to reproduce, affected version/macOS release, and potential impact.

We will acknowledge reports within 72 hours and coordinate a fix before public disclosure.
