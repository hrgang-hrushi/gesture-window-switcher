import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const macActions = require('../macActions.js');

test('defaults to control-arrow and rejects unknown shortcut names', () => {
  assert.equal(macActions.getShortcut(), 'control-arrow');
  assert.equal(macActions.setShortcut('invalid-shortcut'), false);
  assert.equal(macActions.getShortcut(), 'control-arrow');

  assert.equal(macActions.setShortcut('cmd-backtick'), true);
  assert.equal(macActions.getShortcut(), 'cmd-backtick');

  // Restore default
  assert.equal(macActions.setShortcut('control-arrow'), true);
});
