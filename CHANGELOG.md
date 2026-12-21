# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.2] - 2026-12-21

### Added
- Custom macOS application icon (`build/icon.icns`)
- **Launch at Login** toggle in the menu bar tray
- Persistent user settings (`settings.json` for sensitivity, shortcut, and login item preference)
- Architecture diagram (`docs/how-it-works.svg`) in `README.md`

## [1.0.1] - 2026-12-21

### Added
- Prebuilt macOS `.dmg` and `.zip` packaging via `electron-builder` and GitHub Releases workflow
- Unit test suite (`npm test`) and syntax verification (`npm run check`) via GitHub Actions CI
- MIT `LICENSE`, `CONTRIBUTING.md`, `SECURITY.md`, and issue/PR templates
- Active radio checkmarks for Sensitivity and Switch Shortcut in the menu bar tray
- Automatic macOS `systemPreferences.askForMediaAccess('camera')` prompt on startup

### Fixed
- Exposed `onDetectorState` in `preload.js` so the floating Camera Preview overlay receives live hand tracking updates
- Fixed `computeCalibratedBoundaries` to use both left and right swipe directions symmetrically
- Used `execFile('osascript', ...)` in `macActions.js` and dynamic app name in Accessibility permission hints

## [1.0.0] - 2026-08-12

### Added
- Initial menu bar app with on-device MediaPipe hand tracking
- Position-based Left/Center/Right zone state machine with rest-to-rearm and hysteresis
- Optional floating camera preview window and swipe calibration
- Support for `Ctrl+Arrow` (macOS Spaces) and `` Cmd+` `` (app window cycling)
