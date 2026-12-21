const { app, Tray, Menu, BrowserWindow, ipcMain, nativeImage, systemPreferences } = require('electron');
const path = require('path');
const fs = require('fs');
const macActions = require('./macActions');
const { loadSettings, saveSettings } = require('./settingsStore');

let tray = null;
let detectorWindow = null;   // hidden window that runs the camera + hand tracking
let previewWindow = null;    // optional small floating preview, opened on demand
let isActive = true;
let settings = { sensitivity: 'medium', shortcut: 'control-arrow', openAtLogin: false };
let lastSwipeAt = 0;

const USER_DATA = app.getPath('userData');
const CALIBRATION_PATH = path.join(USER_DATA, 'calibration.json');
const SETTINGS_PATH = path.join(USER_DATA, 'settings.json');

function loadJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (_) {
    return null;
  }
}

function saveJson(file, data) {
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(data, null, 2));
  } catch (err) {
    console.error('Failed to save ' + file + ':', err.message);
  }
}

const loadCalibration = () => loadJson(CALIBRATION_PATH);
const saveCalibration = (t) => saveJson(CALIBRATION_PATH, t);

function persistSettings(patch) {
  try {
    settings = saveSettings(SETTINGS_PATH, { ...settings, ...patch });
  } catch (err) {
    console.error('Failed to save settings:', err.message);
  }
}

function sendToDetector(channel, payload) {
  if (detectorWindow && !detectorWindow.isDestroyed()) {
    detectorWindow.webContents.send(channel, payload);
  }
}

// Keep the app out of the Dock and Cmd+Tab list - menu bar only.
if (app.dock) app.dock.hide();

function createDetectorWindow() {
  detectorWindow = new BrowserWindow({
    width: 320,
    height: 260,
    show: true,                // starts visible so the macOS camera prompt can attach; auto-hides once streaming
    frame: false,
    resizable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    webPreferences: {
      contextIsolation: true,
      backgroundThrottling: false,   // keep the camera loop full-speed while hidden
      preload: path.join(__dirname, 'preload.js')
    }
  });
  detectorWindow.setPosition(40, 40);
  detectorWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  detectorWindow.on('closed', () => { detectorWindow = null; });
}

function togglePreview() {
  if (previewWindow && !previewWindow.isDestroyed()) {
    previewWindow.close();
    previewWindow = null;
    return;
  }
  previewWindow = new BrowserWindow({
    width: 260,
    height: 220,
    alwaysOnTop: true,
    frame: false,
    resizable: false,
    webPreferences: {
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js')
    }
  });
  previewWindow.loadFile(path.join(__dirname, 'renderer', 'preview.html'));
  previewWindow.on('closed', () => {
    previewWindow = null;
    if (tray) tray.setContextMenu(buildMenu());
  });
}

function flashTray(text, ms) {
  if (!tray) return;
  tray.setTitle(text);
  setTimeout(() => {
    if (tray && !tray.isDestroyed()) tray.setTitle('🖐️');
  }, ms || 400);
}

function setSensitivity(level) {
  persistSettings({ sensitivity: level });
  sendToDetector('set-sensitivity', settings.sensitivity);
  if (tray) tray.setContextMenu(buildMenu());
}

function setShortcut(name) {
  if (macActions.setShortcut(name)) {
    persistSettings({ shortcut: name });
    if (tray) tray.setContextMenu(buildMenu());
  }
}

function setOpenAtLogin(enabled) {
  persistSettings({ openAtLogin: enabled });
  if (process.platform === 'darwin' && app.isPackaged) {
    app.setLoginItemSettings({ openAtLogin: settings.openAtLogin });
  }
  if (tray) tray.setContextMenu(buildMenu());
}

function buildMenu() {
  const shortcut = macActions.getShortcut();
  return Menu.buildFromTemplate([
    { label: isActive ? 'Status: Active' : 'Status: Paused', enabled: false },
    { type: 'separator' },
    {
      label: isActive ? 'Pause Detection' : 'Resume Detection',
      click: () => {
        isActive = !isActive;
        sendToDetector('set-active', isActive);
        tray.setContextMenu(buildMenu());
      }
    },
    {
      label: previewWindow ? 'Hide Camera Preview' : 'Show Camera Preview',
      click: () => {
        togglePreview();
        tray.setContextMenu(buildMenu());
      }
    },
    { type: 'separator' },
    {
      label: 'Sensitivity',
      submenu: [
        { label: 'Low (fewer false triggers)', type: 'radio', checked: settings.sensitivity === 'low', click: () => setSensitivity('low') },
        { label: 'Medium (default)', type: 'radio', checked: settings.sensitivity === 'medium', click: () => setSensitivity('medium') },
        { label: 'High (easier to trigger)', type: 'radio', checked: settings.sensitivity === 'high', click: () => setSensitivity('high') }
      ]
    },
    {
      label: 'Test Action (Ctrl+→)',
      click: () => {
        flashTray('🧪', 400);
        macActions.swipeRight(actionError('test'));
      }
    },
    {
      label: 'Calibrate to My Swipes',
      click: () => {
        sendToDetector('start-calibration');
        flashTray('🎯', 600);
      }
    },
    {
      label: 'Reset Calibration',
      click: () => {
        try { fs.unlinkSync(CALIBRATION_PATH); } catch (_) {}
        sendToDetector('reset-calibration');
        flashTray('🧹');
      }
    },
    {
      label: 'Switch Shortcut',
      submenu: [
        { label: 'Control + Arrow (Spaces, default)', type: 'radio', checked: shortcut === 'control-arrow', click: () => setShortcut('control-arrow') },
        { label: 'Cmd + ` (cycle app windows)', type: 'radio', checked: shortcut === 'cmd-backtick', click: () => setShortcut('cmd-backtick') }
      ]
    },
    { type: 'separator' },
    {
      label: 'Launch at Login',
      type: 'checkbox',
      checked: settings.openAtLogin,
      click: (item) => setOpenAtLogin(!!item.checked)
    },
    { type: 'separator' },
    { label: 'Quit Gesture Switcher', click: () => app.quit() }
  ]);
}

function actionError(direction) {
  return (err) => {
    if (!err) return;
    const appLabel = app.isPackaged ? app.getName() : 'Electron';
    const msg = /assistive/i.test(err.message)
      ? `Accessibility permission missing — enable ${appLabel} in System Settings → Privacy & Security → Accessibility`
      : err.message;
    console.error('[action] swipe ' + direction + ' failed:', msg);
    flashTray('⚠️', 1200);
    if (tray) tray.setToolTip('Gesture Window Switcher — action failed: ' + msg);
  };
}

app.whenReady().then(async () => {
  settings = loadSettings(SETTINGS_PATH);
  macActions.setShortcut(settings.shortcut);
  if (process.platform === 'darwin' && app.isPackaged) {
    app.setLoginItemSettings({ openAtLogin: settings.openAtLogin });
  }

  if (process.platform === 'darwin' && systemPreferences.askForMediaAccess) {
    try {
      await systemPreferences.askForMediaAccess('camera');
    } catch (err) {
      console.warn('[camera] askForMediaAccess error:', err.message);
    }
  }

  // Text-only tray item - no icon asset needed.
  tray = new Tray(nativeImage.createEmpty());
  tray.setTitle('🖐️');
  tray.setToolTip('Gesture Window Switcher');
  tray.setContextMenu(buildMenu());

  createDetectorWindow();

  // Camera is streaming — the detector window can go back to being invisible.
  ipcMain.on('detector-ready', () => {
    if (detectorWindow && !detectorWindow.isDestroyed()) {
      detectorWindow.hide();
    }
  });

  // Camera access is stuck/denied — surface a small window with instructions + Retry.
  ipcMain.on('camera-blocked', () => {
    if (detectorWindow && !detectorWindow.isDestroyed()) {
      detectorWindow.setPosition(40, 40);
      detectorWindow.show();
    }
    flashTray('📷', 800);
  });

  ipcMain.on('camera-retry-clicked', () => {
    sendToDetector('camera-retry');
  });

  // Flash the tray title briefly when a swipe fires, as visual confirmation.
  ipcMain.on('swipe', (_event, direction) => {
    if (!isActive) return;
    const now = Date.now();
    if (now - lastSwipeAt < 700) return; // debounce at the IPC boundary too
    lastSwipeAt = now;

    if (direction === 'left') macActions.swipeLeft(actionError(direction));
    if (direction === 'right') macActions.swipeRight(actionError(direction));

    console.log('[swipe]', direction, '-> sending keys at', new Date().toLocaleTimeString());
    flashTray(direction === 'left' ? '⬅️' : '➡️', 250);
  });

  // Live detector state -> preview overlay (hand position, phase, thresholds).
  let lastStateLog = 0;
  ipcMain.on('detector-state', (_event, state) => {
    if (previewWindow && !previewWindow.isDestroyed()) {
      previewWindow.webContents.send('detector-state', state);
    }
    const now = Date.now();
    if (now - lastStateLog > 1000) {
      lastStateLog = now;
      const c = state.calibration;
      console.log('[detect]', state.handVisible ? 'hand@' + state.x.toFixed(2) : 'no-hand',
        'zone=' + state.zone, 'armed=' + state.armed, 'swiping=' + state.swiping,
        'calibrated=' + state.calibrated,
        c ? 'CALIB(' + c.captured + ')' : '');
    }
  });

  // Calibration finished in the detector; persist the learned zone boundaries.
  ipcMain.on('calibration-done', (_event, thresholds) => {
    if (thresholds && thresholds.boundaries) {
      saveCalibration(thresholds);
      flashTray('✅', 800);
      const b = thresholds.boundaries;
      tray.setToolTip('Gesture Window Switcher — calibrated (zones ' + b.left.toFixed(2) + '–' + b.right.toFixed(2) + ')');
    } else {
      flashTray('⚠️', 800);
      tray.setToolTip('Gesture Window Switcher — calibration failed: need more swipes. Try again!');
    }
  });

  // After the detector window loads, restore saved sensitivity and calibration.
  detectorWindow.webContents.on('did-finish-load', () => {
    sendToDetector('set-sensitivity', settings.sensitivity);
    const cal = loadCalibration();
    if (cal) {
      sendToDetector('set-calibration', cal);
    }
  });
});

app.on('window-all-closed', (e) => {
  // Menu bar apps should keep running even with no visible windows.
  e.preventDefault();
});
