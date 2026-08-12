// Runs in the hidden detector window. Tracks a hand with MediaPipe's
// on-device Hand Landmarker and fires a swipe event through the
// preload bridge.
//
// Nothing here writes video to disk or sends it anywhere. Frames are
// read from the camera stream, analyzed in memory, and discarded.
//
// Detection (zone-based):
//  The frame is split into three zones: LEFT | CENTER | RIGHT.
//  A swipe is defined purely by POSITION:
//    - Hand starts in the RIGHT zone and arrives in the LEFT zone  -> LEFT swipe
//    - Hand starts in the LEFT zone and arrives in the RIGHT zone  -> RIGHT swipe
//  No velocity thresholds. No hand-size math. Just "where did you start,
//  where did you land."
//
//  Re-arm rule: after a swipe fires, the hand must come to rest (sit still
//  in any zone for REARM_REST_MS) before the next swipe is recognized.
//  This stops the return stroke from firing the opposite direction.

import { HandLandmarker, FilesetResolver } from 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs';

const video = document.getElementById('video');

// Palm landmarks (wrist + finger MCPs) — stable base of the hand
const PALM = [0, 5, 9, 13, 17];

// Default zone boundaries as fractions of frame width (0..1).
// Left zone: x < LEFT_EDGE · Center: LEFT_EDGE..RIGHT_EDGE · Right zone: x > RIGHT_EDGE
const DEFAULT_BOUNDARIES = {
  low:    { left: 0.26, right: 0.74 },   // wide center = big movement needed
  medium: { left: 0.34, right: 0.66 },
  high:   { left: 0.42, right: 0.58 }    // narrow center = easier to trigger
};

const ZONE_CHANGE_BUFFER = 0.04;  // hysteresis around zone edges (prevents flicker)
const REARM_REST_MS = 220;        // hand must sit still this long before re-arming
const ARRIVE_HOLD_MS = 90;        // hand must hold the far zone this long to confirm arrival
const DROPOUT_MS = 300;           // tracking dropout tolerated mid-swipe (hand clipping at frame edges)
const MIN_FIRE_GAP = 400;         // absolute ms between fires
const GET_READY_MS = 1500;        // calibration countdown
const CALIB_WINDOW_MS = 8000;     // calibration capture window
const MIN_CALIB_SAMPLES = 3;      // swipes required for calibration success
const REPORT_EVERY = 80;          // ms between state reports to the preview overlay

let active = true;
let running = false;
let preset = 'medium';
let calibrated = null;   // { boundaries: {left, right}, samples } — learned from calibration

let handLandmarker = null;

// Frame-to-frame state
let rawX = 0;             // 0..1 palm x
let lastLmTime = 0;       // last frame we saw a hand
let currentZone = null;   // 'left' | 'center' | 'right' | null
let zoneEnteredAt = 0;    // when we entered currentZone
let zoneEntryX = 0;       // x position where we entered currentZone

// Swipe state machine
let armed = false;             // a swipe can fire
let armStartZone = null;       // zone the hand rested in (the "start" zone)
let restX = 0;                 // x where the hand rested
let swiping = false;           // hand is crossing toward a target zone
let swipeTarget = null;        // 'left' | 'right' — where the hand is headed
let swipeEntryX = 0;           // x at the start of the swipe
let lastFireAt = 0;

// Calibration session
let calibration = null;   // { captureAt, endAt, samples: [] }

let lastReport = 0;

window.electronAPI.onSetActive((val) => { active = val; });
window.electronAPI.onSetSensitivity((name) => {
  preset = DEFAULT_BOUNDARIES[name] ? name : 'medium';
  calibrated = null;
});
window.electronAPI.onCalibration(() => startCalibration());
window.electronAPI.onSetCalibration((model) => {
  if (model && model.boundaries) calibrated = model;
});
window.electronAPI.onResetCalibration(() => {
  calibrated = null;
  calibration = null;
  armed = false;
  swiping = false;
  currentZone = null;
});

function boundaries() {
  return (calibrated && calibrated.boundaries) || DEFAULT_BOUNDARIES[preset];
}

function startCalibration() {
  const now = performance.now();
  calibration = {
    captureAt: now + GET_READY_MS,
    endAt: now + GET_READY_MS + CALIB_WINDOW_MS,
    samples: []
  };
  armed = false;
  swiping = false;
  currentZone = null;
}

function percentile(arr, p) {
  if (arr.length === 0) return 0;
  const s = [...arr].sort((a, b) => a - b);
  const idx = Math.min(s.length - 1, Math.max(0, Math.floor(s.length * p)));
  return s[idx];
}

async function init() {
  console.log('[init] stage 1/4: loading MediaPipe');
  const vision = await FilesetResolver.forVisionTasks(
    // Loaded from the CDN once at startup; no camera data ever leaves the device.
    'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm'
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

  // Higher resolution = more stable landmarks = fewer tracking dropouts.
  console.log('[init] stage 3/4: requesting camera');
  const stream = await requestCamera();
  video.srcObject = stream;
  // Don't block on play(): a stream can exist while frames aren't flowing
  // (e.g. camera busy, hidden window). Fire-and-forget, and let the frame
  // watchdog below surface problems instead of hanging forever.
  video.play().catch((err) => console.error('[init] play failed:', err.message));
  console.log('[init] stage 4/4: stream acquired, waiting for frames');
  startFrameWatchdog();

  running = true;
  requestAnimationFrame(loop);
}

// If the camera stream never delivers frames (permission blocked, camera
// in use elsewhere, or a rendering issue) we'd otherwise sit silently. After
// 10s without a frame, surface the visible error UI.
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
      // Frames are flowing.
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
      setCameraError('Camera stream is stuck. Check System Settings → Privacy & Security → Camera → enable Electron, close other apps using the camera (FaceTime, Zoom…), then click Retry.');
    }
  }, 1000);
}

// Request the camera with a hard timeout. If macOS can't grant access
// getUserMedia can hang forever — so 10s of silence is treated as blocked
// and a visible error + retry UI is surfaced.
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
    box.textContent = 'Camera blocked: ' + msg + '\n\nGrant access: System Settings → Privacy & Security → Camera → enable Electron, then click Retry.';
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
    handleHandLost(timestamp);
    reportState(timestamp, false);
    return;
  }

  const lm = result.landmarks[0];

  // Hand size sanity check: if the "hand" is tiny it's probably a false
  // detection far away — ignore it.
  const handSize = Math.hypot(lm[9].x - lm[0].x, lm[9].y - lm[0].y);
  if (handSize < 0.015) {
    handleHandLost(timestamp);
    reportState(timestamp, false);
    return;
  }

  // Stable center of the palm.
  rawX = PALM.reduce((s, i) => s + lm[i].x, 0) / PALM.length;
  lastLmTime = timestamp;

  updateZoneMachine(timestamp);
  reportState(timestamp, true);
}

// The core zone state machine. Pure position logic — no velocity.
function updateZoneMachine(ts) {
  const b = boundaries();

  // Calibration session timer.
  if (calibration && ts >= calibration.endAt) finishCalibration();

  // Determine which zone we are in (with hysteresis to avoid edge flicker).
  let newZone;
  if (rawX < b.left - ZONE_CHANGE_BUFFER) newZone = 'left';
  else if (rawX > b.right + ZONE_CHANGE_BUFFER) newZone = 'right';
  else newZone = 'center';

  if (newZone !== currentZone) {
    currentZone = newZone;
    zoneEnteredAt = ts;
    zoneEntryX = rawX;
  }

  // --- Rest/re-arm logic ---
  // If the hand is sitting still in a zone, and we are not currently
  // mid-swipe, that zone becomes the "start" zone for the next swipe.
  if (!swiping && currentZone !== 'center' && ts - zoneEnteredAt > REARM_REST_MS) {
    if (!armed || armStartZone !== currentZone) {
      armed = true;
      armStartZone = currentZone;
      restX = zoneEntryX;
    }
  }

  // Hand is crossing from the start zone through the center.
  if (armed && swiping === false && currentZone === 'center' && armStartZone !== null) {
    swiping = true;
    swipeTarget = armStartZone === 'left' ? 'right' : 'left';
    swipeEntryX = restX;
  }

  // --- Arrival check ---
  if (swiping && currentZone === swipeTarget) {
    if (ts - zoneEnteredAt > ARRIVE_HOLD_MS) {
      // The hand has arrived and held the far zone. Fire the swipe.
      fireSwipe(ts);
    }
  }

  // If the hand went back to the start zone mid-swipe, cancel (return stroke).
  if (swiping && currentZone === armStartZone) {
    swiping = false;
  }
}

function fireSwipe(ts) {
  const dir = swipeTarget === 'right' ? 1 : -1;
  const endX = zoneEntryX;

  // Calibration: record the swipe, never actually fire.
  if (calibration && ts >= calibration.captureAt) {
    calibration.samples.push({ dir, startX: swipeEntryX, endX, zones: { start: armStartZone, end: swipeTarget } });
    swiping = false;
    armed = false;
    currentZone = null; // require a fresh rest before the next one
    return;
  }

  if (ts - lastFireAt > MIN_FIRE_GAP && armed) {
    lastFireAt = ts;
    window.electronAPI.sendSwipe(dir > 0 ? 'right' : 'left');
  }

  swiping = false;
  armed = false;
  currentZone = null; // re-arm requires a fresh rest
}

function handleHandLost(ts) {
  if (swiping && ts - lastLmTime > DROPOUT_MS) {
    // Hand vanished mid-swipe — too flaky, cancel.
    swiping = false;
  }
  if (armed && ts - lastLmTime > DROPOUT_MS) {
    armed = false;
  }
  if (ts - lastLmTime > DROPOUT_MS) {
    currentZone = null;
  }
}

function finishCalibration() {
  const samples = calibration.samples;
  calibration = null;

  const rightStarts = samples.filter((s) => s.dir > 0).map((s) => s.startX);
  const leftEnds = samples.filter((s) => s.dir > 0).map((s) => s.endX);

  if (rightStarts.length >= MIN_CALIB_SAMPLES && leftEnds.length >= MIN_CALIB_SAMPLES) {
    const learnedLeft = (percentile(rightStarts, 0.50) + percentile(leftEnds, 0.30)) / 2;
    // Clamp to a sane range: far enough out to need a real swipe, but far
    // enough in that the hand is still fully visible (not clipped at the edge).
    const left = Math.min(0.45, Math.max(0.20, learnedLeft));
    calibrated = {
      boundaries: { left, right: 1 - left },
      samples: samples.length
    };
    window.electronAPI.calibrationDone(calibrated);
  } else {
    window.electronAPI.calibrationDone(null);
  }
}

function reportState(ts, handVisible) {
  if (ts - lastReport < REPORT_EVERY) return;
  lastReport = ts;

  let calibrationInfo = null;
  if (calibration) {
    const now = performance.now();
    calibrationInfo = {
      capturing: now >= calibration.captureAt,
      remainingMs: Math.max(0, calibration.endAt - now),
      captured: calibration.samples.length
    };
    if (now >= calibration.endAt) finishCalibration();
  }

  window.electronAPI.reportState({
    handVisible,
    x: rawX,
    zone: currentZone,
    armed,
    swiping,
    target: swipeTarget,
    calibration: calibrationInfo,
    calibrated: !!calibrated,
    preset,
    active,
    boundaries: boundaries()
  });
}

init().catch((err) => {
  console.error('[init] FAILED:', err.name, err.message);
  try {
    window.electronAPI.cameraBlocked();
  } catch (_) {}
  setCameraError(err.message);
  try {
    window.electronAPI.reportState({ fatalError: err.name + ': ' + err.message, handVisible: false, x: 0, zone: null, armed: false, swiping: false, target: null, calibration: null, calibrated: false, preset, active, boundaries: boundaries() });
  } catch (_) {}
});

window.addEventListener('error', (e) => console.error('[page]', e.message));
window.addEventListener('unhandledrejection', (e) => console.error('[page] unhandled:', e.reason));
