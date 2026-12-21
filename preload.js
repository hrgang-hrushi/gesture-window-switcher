const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  sendSwipe: (direction) => ipcRenderer.send('swipe', direction),
  reportState: (state) => ipcRenderer.send('detector-state', state),
  calibrationDone: (thresholds) => ipcRenderer.send('calibration-done', thresholds),

  onSetActive: (callback) => ipcRenderer.on('set-active', (_e, val) => callback(val)),
  onSetSensitivity: (callback) => ipcRenderer.on('set-sensitivity', (_e, val) => callback(val)),
  onCalibration: (callback) => ipcRenderer.on('start-calibration', () => callback()),
  onSetCalibration: (callback) => ipcRenderer.on('set-calibration', (_e, val) => callback(val)),
  onResetCalibration: (callback) => ipcRenderer.on('reset-calibration', () => callback()),
  onCameraRetry: (callback) => ipcRenderer.on('camera-retry', () => callback()),
  onDetectorState: (callback) => ipcRenderer.on('detector-state', (_e, val) => callback(val)),

  detectorReady: () => ipcRenderer.send('detector-ready'),
  cameraBlocked: () => ipcRenderer.send('camera-blocked'),
  cameraRetryClicked: () => ipcRenderer.send('camera-retry-clicked')
});
