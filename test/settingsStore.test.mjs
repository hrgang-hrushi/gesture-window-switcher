import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { DEFAULT_SETTINGS, sanitizeSettings, loadSettings, saveSettings } = require('../settingsStore.js');

test('sanitizeSettings falls back to defaults for invalid values', () => {
  assert.deepEqual(sanitizeSettings(null), DEFAULT_SETTINGS);
  assert.deepEqual(
    sanitizeSettings({ sensitivity: 'extreme', shortcut: 'nope', openAtLogin: 'yes' }),
    DEFAULT_SETTINGS
  );
  assert.deepEqual(
    sanitizeSettings({ sensitivity: 'high', shortcut: 'cmd-backtick', openAtLogin: true }),
    { sensitivity: 'high', shortcut: 'cmd-backtick', openAtLogin: true }
  );
});

test('saveSettings and loadSettings round-trip cleanly', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gws-settings-'));
  const file = path.join(dir, 'nested', 'settings.json');

  assert.deepEqual(loadSettings(file), DEFAULT_SETTINGS);

  const saved = saveSettings(file, { sensitivity: 'low', shortcut: 'cmd-backtick', openAtLogin: true });
  assert.deepEqual(saved, { sensitivity: 'low', shortcut: 'cmd-backtick', openAtLogin: true });
  assert.deepEqual(loadSettings(file), saved);

  fs.rmSync(dir, { recursive: true, force: true });
});
