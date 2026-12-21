// Runs in the hidden detector window. Tracks a hand with MediaPipe's
// on-device Hand Landmarker and fires a swipe event through the
// preload bridge.
//
// Nothing here writes video to disk or sends it anywhere. Frames are
// read from the camera stream, analyzed in memory, and discarded.

import { HandLandmarker, FilesetResolver } from 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs';
import { createZoneDetector } from './zoneStateMachine.mjs';

const video = document.getElementById('video');

// Palm landmarks (wrist + finger MCPs) — stable base of the hand
const PALM = [0, 5, 9, 13, 17];
const REPORT_EVERY = 80; // ms between state reports to the preview overlay

let active = true;
let running = false;
let handLandmarker = null;
let lastReport = 0;

const detector = createZoneDetector({
  onSwipe: (dir) => window.electronAPI.sendSwipe(dir),
  onCalibrationDone: (result) => window.electronAPI.calibrationDone(result)
});

window.electronAPI.onSetActive((val) => { active = val; });
window.electronAPI.onSetSensitivity((name) => detector.setSensitivity(name));
window.electronAPI.onCalibration(() => detector.startCalibration(performance.now()));
window.electronAPI.onSetCalibration((model) => detector.setCalibration(model));
window.electronAPI.onResetCalibration(() => detector.resetCalibration());

async function init() {
  console.log('[init] stage 1/4: loading MediaPipe');
  const vision = await FilesetResolver.forVisionTasks(
    // Loaded from the CDN once at startup; no camera data ever leaves the device.
    'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm'
  );

  const baseOptions = {
    modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'
  };

  console.log('[init] stage 2/4: creating landmarker (GPU)');
  try {
    handLandmarker = await HandLandmarker.createFromOptions(vision, {
      baseOptions: { ...baseOptions, delegate: 'GPU' },
      runningMode: 'VIDEO',
      numHands: 1
    });
  } catch (err) {
    console.warn('[init] GPU delegate failed, falling back to CPU:', err.message);
    handLandmarker = await HandLandmarker.createFromOptions(vision, {
      baseOptions: { ...baseOptions, delegate: 'CPU' },
      runningMode: 'VIDEO',
      numHands: 1
    });
  }

  console.log('[init] stage 3/4: requesting camera');
  const stream = await requestCamera();
  video.srcObject = stream;
  // Don't block on play(): a stream can exist while frames aren't flowing.
  video.play().catch((err) => console.error('[init] play failed:', err.message));
  console.log('[init] stage 4/4: stream acquired, waiting for frames');
  startFrameWatchdog();

  running = true;
  requestAnimationFrame(loop);
}

let watchdogTimer = null;
let framesReceived = false;

function startFrameWatchdog() {
  let checks = 0;
  watchdogTimer = setInterval(() => {
    if (framesReceived) {
      clearInterval(watchdogTimer);
      watchdogTimer = null;
      return;
    }
    checks++;
    if (video.readyState >= 2) {
      framesReceived = true;
      console.log('[init] frames flowing');
      clearInterval(watchdogTimer);
      watchdogTimer = null;
      window.electronAPI.detectorReady();
    } else if (checks > 10) {
      clearInterval(watchdogTimer);
      watchdogTimer = null;
      console.error('[init] camera stream stuck — no frames after 10s');
      window.electronAPI.cameraBlocked();
      setCameraError('Camera stream is stuck. Check System Settings → Privacy & Security → Camera, close other apps using the camera (FaceTime, Zoom…), then click Retry.');
    }
  }, 1000);
}

function requestCamera() {
  return new Promise((resolve, reject) => {
    let settled = false;
    const timeout = setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error('Camera access timed out (10s). Check System Settings → Privacy & Security → Camera.'));
      }
    }, 10000);

    navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 }, audio: false })
      .then((s) => { if (!settled) { settled = true; clearTimeout(timeout); resolve(s); } })
      .catch((e) => { if (!settled) { settled = true; clearTimeout(timeout); reject(e); } });
  });
}

let retrying = false;

async function retryCamera() {
  if (retrying) return;
  retrying = true;
  setCameraError(null);
  try {
    const stream = await requestCamera();
    video.srcObject = stream;
    video.play().catch((err) => console.error('[init] play failed on retry:', err.message));
    framesReceived = false;
    startFrameWatchdog();
    running = true;
    requestAnimationFrame(loop);
    console.log('[init] retry: stream acquired');
  } catch (err) {
    console.error('[init] retry failed:', err.message);
    setCameraError(err.message);
  } finally {
    retrying = false;
  }
}

window.electronAPI.onCameraRetry(() => retryCamera());

function setCameraError(msg) {
  const box = document.getElementById('camera-status');
  const btn = document.getElementById('retry-btn');
  if (!box) return;
  if (msg) {
    box.textContent = 'Camera blocked: ' + msg + '\n\nGrant access in System Settings → Privacy & Security → Camera, then click Retry.';
    box.style.color = '#ff6b6b';
    if (btn) btn.style.display = 'block';
  } else {
    box.textContent = 'Requesting camera…';
    box.style.color = '#8a8a8a';
    if (btn) btn.style.display = 'none';
  }
}

function loop(timestamp) {
  if (!running) return;

  if (active && video.readyState >= 2) {
    const result = handLandmarker.detectForVideo(video, timestamp);
    processResult(result, timestamp);
  }

  requestAnimationFrame(loop);
}

function processResult(result, timestamp) {
  if (!result.landmarks || result.landmarks.length === 0) {
    detector.handleHandLost(timestamp);
    reportState(timestamp, false);
    return;
  }

  const lm = result.landmarks[0];

  // Hand size sanity check: if the "hand" is tiny it's probably a false detection far away.
  const handSize = Math.hypot(lm[9].x - lm[0].x, lm[9].y - lm[0].y);
  if (handSize < 0.015) {
    detector.handleHandLost(timestamp);
    reportState(timestamp, false);
    return;
  }

  const rawX = PALM.reduce((s, i) => s + lm[i].x, 0) / PALM.length;
  detector.updateHand(rawX, timestamp);
  reportState(timestamp, true);
}

function reportState(ts, handVisible) {
  if (ts - lastReport < REPORT_EVERY) return;
  lastReport = ts;
  window.electronAPI.reportState(detector.getState(ts, handVisible, active));
}

init().catch((err) => {
  console.error('[init] FAILED:', err.name, err.message);
  try {
    window.electronAPI.cameraBlocked();
  } catch (_) {}
  setCameraError(err.message);
  try {
    window.electronAPI.reportState({
      ...detector.getState(performance.now(), false, active),
      fatalError: err.name + ': ' + err.message
    });
  } catch (_) {}
});

window.addEventListener('error', (e) => console.error('[page]', e.message));
window.addEventListener('unhandledrejection', (e) => console.error('[page] unhandled:', e.reason));
