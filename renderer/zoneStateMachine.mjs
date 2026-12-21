// Pure zone-based swipe detection and calibration state machine.
// Kept free of DOM/MediaPipe APIs so it runs identically in Electron and Node tests.

export const DEFAULT_BOUNDARIES = {
  low:    { left: 0.26, right: 0.74 }, // wide center = big movement needed
  medium: { left: 0.34, right: 0.66 },
  high:   { left: 0.42, right: 0.58 }  // narrow center = easier to trigger
};

export const ZONE_CHANGE_BUFFER = 0.04; // hysteresis around zone edges (prevents flicker)
export const REARM_REST_MS = 220;       // hand must sit still this long before re-arming
export const ARRIVE_HOLD_MS = 90;       // hand must hold the far zone this long to confirm arrival
export const DROPOUT_MS = 300;          // tracking dropout tolerated mid-swipe (hand clipping at frame edges)
export const MIN_FIRE_GAP = 400;        // absolute ms between fires
export const GET_READY_MS = 1500;       // calibration countdown
export const CALIB_WINDOW_MS = 8000;    // calibration capture window
export const MIN_CALIB_SAMPLES = 3;     // swipes required for calibration success

export function percentile(arr, p) {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor(sorted.length * p)));
  return sorted[idx];
}

export function computeCalibratedBoundaries(samples) {
  if (!Array.isArray(samples) || samples.length < MIN_CALIB_SAMPLES) {
    return null;
  }

  // Normalize both directions to left-side reach (0..0.5):
  // - left -> right (dir > 0): startX is on the left, 1 - endX is mirrored from the right
  // - right -> left (dir < 0): endX is on the left, 1 - startX is mirrored from the right
  const leftEdges = [];
  for (const s of samples) {
    if (s.dir > 0) {
      leftEdges.push(s.startX, 1 - s.endX);
    } else {
      leftEdges.push(s.endX, 1 - s.startX);
    }
  }

  const medianEdge = percentile(leftEdges, 0.50);
  const left = Math.min(0.45, Math.max(0.20, medianEdge));
  return {
    boundaries: { left, right: 1 - left },
    samples: samples.length
  };
}

export function createZoneDetector({ onSwipe, onCalibrationDone } = {}) {
  let preset = 'medium';
  let calibrated = null;

  let rawX = 0;
  let lastLmTime = 0;
  let currentZone = null;
  let zoneEnteredAt = 0;
  let zoneEntryX = 0;

  let armed = false;
  let armStartZone = null;
  let restX = 0;
  let swiping = false;
  let swipeTarget = null;
  let swipeEntryX = 0;
  let lastFireAt = -Infinity;

  let calibration = null;

  function boundaries() {
    return (calibrated && calibrated.boundaries) || DEFAULT_BOUNDARIES[preset];
  }

  function setSensitivity(name) {
    preset = DEFAULT_BOUNDARIES[name] ? name : 'medium';
    calibrated = null;
  }

  function setCalibration(model) {
    if (model && model.boundaries) {
      calibrated = model;
    }
  }

  function resetCalibration() {
    calibrated = null;
    calibration = null;
    armed = false;
    swiping = false;
    swipeTarget = null;
    currentZone = null;
  }

  function startCalibration(now) {
    calibration = {
      captureAt: now + GET_READY_MS,
      endAt: now + GET_READY_MS + CALIB_WINDOW_MS,
      samples: []
    };
    armed = false;
    swiping = false;
    swipeTarget = null;
    currentZone = null;
  }

  function finishCalibration() {
    const samples = calibration ? calibration.samples : [];
    calibration = null;
    const result = computeCalibratedBoundaries(samples);
    if (result) {
      calibrated = result;
    }
    if (onCalibrationDone) onCalibrationDone(result);
  }

  function fireSwipe(ts) {
    const dir = swipeTarget === 'right' ? 1 : -1;
    const endX = zoneEntryX;

    if (calibration && ts >= calibration.captureAt) {
      calibration.samples.push({
        dir,
        startX: swipeEntryX,
        endX,
        zones: { start: armStartZone, end: swipeTarget }
      });
      swiping = false;
      swipeTarget = null;
      armed = false;
      currentZone = null;
      return;
    }

    if (ts - lastFireAt > MIN_FIRE_GAP && armed) {
      lastFireAt = ts;
      if (onSwipe) onSwipe(dir > 0 ? 'right' : 'left');
    }

    swiping = false;
    swipeTarget = null;
    armed = false;
    currentZone = null;
  }

  function updateHand(x, ts) {
    rawX = x;
    lastLmTime = ts;

    const b = boundaries();
    if (calibration && ts >= calibration.endAt) {
      finishCalibration();
    }

    let newZone;
    if (rawX < b.left - ZONE_CHANGE_BUFFER) newZone = 'left';
    else if (rawX > b.right + ZONE_CHANGE_BUFFER) newZone = 'right';
    else newZone = 'center';

    if (newZone !== currentZone) {
      currentZone = newZone;
      zoneEnteredAt = ts;
      zoneEntryX = rawX;
    }

    if (!swiping && currentZone !== 'center' && ts - zoneEnteredAt > REARM_REST_MS) {
      if (!armed || armStartZone !== currentZone) {
        armed = true;
        armStartZone = currentZone;
        restX = zoneEntryX;
      }
    }

    if (armed && !swiping && currentZone === 'center' && armStartZone !== null) {
      swiping = true;
      swipeTarget = armStartZone === 'left' ? 'right' : 'left';
      swipeEntryX = restX;
    }

    if (swiping && currentZone === swipeTarget && ts - zoneEnteredAt > ARRIVE_HOLD_MS) {
      fireSwipe(ts);
    }

    if (swiping && currentZone === armStartZone) {
      swiping = false;
      swipeTarget = null;
    }
  }

  function handleHandLost(ts) {
    if (swiping && ts - lastLmTime > DROPOUT_MS) {
      swiping = false;
      swipeTarget = null;
    }
    if (armed && ts - lastLmTime > DROPOUT_MS) {
      armed = false;
    }
    if (ts - lastLmTime > DROPOUT_MS) {
      currentZone = null;
    }
  }

  function getState(ts, handVisible, active = true) {
    let calibrationInfo = null;
    if (calibration) {
      calibrationInfo = {
        capturing: ts >= calibration.captureAt,
        remainingMs: Math.max(0, calibration.endAt - ts),
        captured: calibration.samples.length
      };
      if (ts >= calibration.endAt) {
        finishCalibration();
      }
    }

    return {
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
    };
  }

  return {
    updateHand,
    handleHandLost,
    startCalibration,
    setCalibration,
    resetCalibration,
    setSensitivity,
    boundaries,
    getState
  };
}
