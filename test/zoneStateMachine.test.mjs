import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_BOUNDARIES,
  computeCalibratedBoundaries,
  createZoneDetector
} from '../renderer/zoneStateMachine.mjs';

function feedMotion(detector, steps) {
  for (const [x, ts] of steps) {
    detector.updateHand(x, ts);
  }
}

test('fires right swipe when resting in left zone, crossing center, and holding right zone', () => {
  const swipes = [];
  const detector = createZoneDetector({ onSwipe: (dir) => swipes.push(dir) });

  feedMotion(detector, [
    [0.20, 0],     // enter left zone
    [0.20, 250],   // rested > REARM_REST_MS (220ms) -> armed
    [0.50, 300],   // enter center -> swiping toward right
    [0.78, 350],   // enter right zone
    [0.78, 460]    // held > ARRIVE_HOLD_MS (90ms) -> fire
  ]);

  assert.deepEqual(swipes, ['right']);
});

test('fires left swipe when resting in right zone, crossing center, and holding left zone', () => {
  const swipes = [];
  const detector = createZoneDetector({ onSwipe: (dir) => swipes.push(dir) });

  feedMotion(detector, [
    [0.80, 0],
    [0.80, 250],
    [0.50, 300],
    [0.22, 350],
    [0.22, 460]
  ]);

  assert.deepEqual(swipes, ['left']);
});

test('cancels swipe if hand returns to start zone mid-swipe', () => {
  const swipes = [];
  const detector = createZoneDetector({ onSwipe: (dir) => swipes.push(dir) });

  feedMotion(detector, [
    [0.20, 0],
    [0.20, 250],   // armed in left
    [0.50, 300],   // enter center
    [0.20, 350],   // return to left -> cancels swipe
    [0.78, 400],
    [0.78, 520]
  ]);

  assert.deepEqual(swipes, []);
});

test('does not fire return stroke immediately without resting to re-arm', () => {
  const swipes = [];
  const detector = createZoneDetector({ onSwipe: (dir) => swipes.push(dir) });

  feedMotion(detector, [
    [0.20, 0],
    [0.20, 250],
    [0.50, 300],
    [0.78, 350],
    [0.78, 460],   // fires 'right'
    [0.50, 500],   // immediate return without rest
    [0.20, 540],
    [0.20, 650]
  ]);

  assert.deepEqual(swipes, ['right']);
});

test('cancels active swipe after hand dropout exceeds DROPOUT_MS', () => {
  const swipes = [];
  const detector = createZoneDetector({ onSwipe: (dir) => swipes.push(dir) });

  feedMotion(detector, [
    [0.20, 0],
    [0.20, 250],
    [0.50, 300]
  ]);
  detector.handleHandLost(700); // 400ms > 300ms DROPOUT_MS
  feedMotion(detector, [
    [0.78, 720],
    [0.78, 830]
  ]);

  assert.deepEqual(swipes, []);
});

test('sensitivity presets update zone boundaries', () => {
  const detector = createZoneDetector();
  assert.deepEqual(detector.boundaries(), DEFAULT_BOUNDARIES.medium);
  detector.setSensitivity('high');
  assert.deepEqual(detector.boundaries(), DEFAULT_BOUNDARIES.high);
  detector.setSensitivity('low');
  assert.deepEqual(detector.boundaries(), DEFAULT_BOUNDARIES.low);
});

test('calibration learns symmetric boundaries from both left and right swipes', () => {
  const results = [];
  const detector = createZoneDetector({ onCalibrationDone: (res) => results.push(res) });

  detector.startCalibration(0);

  // Swipe 1: left -> right (at t = 1600ms, after 1500ms get-ready)
  feedMotion(detector, [
    [0.24, 1550],
    [0.24, 1800],
    [0.50, 1850],
    [0.76, 1900],
    [0.76, 2010]
  ]);

  // Swipe 2: right -> left
  feedMotion(detector, [
    [0.76, 2400],
    [0.76, 2650],
    [0.50, 2700],
    [0.24, 2750],
    [0.24, 2860]
  ]);

  // Swipe 3: left -> right
  feedMotion(detector, [
    [0.24, 3200],
    [0.24, 3450],
    [0.50, 3500],
    [0.76, 3550],
    [0.76, 3660]
  ]);

  // Finish after 9500ms
  detector.updateHand(0.50, 9600);

  assert.equal(results.length, 1);
  assert.ok(results[0], 'expected calibration result');
  assert.equal(results[0].samples, 3);
  assert.ok(Math.abs(results[0].boundaries.left - 0.24) < 0.001);
  assert.ok(Math.abs(results[0].boundaries.right - 0.76) < 0.001);
});

test('computeCalibratedBoundaries returns null with fewer than 3 samples', () => {
  assert.equal(computeCalibratedBoundaries([{ dir: 1, startX: 0.2, endX: 0.8 }]), null);
});
