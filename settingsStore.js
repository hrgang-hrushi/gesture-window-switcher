const fs = require('fs');
const path = require('path');

const VALID_SENSITIVITIES = new Set(['low', 'medium', 'high']);
const VALID_SHORTCUTS = new Set(['control-arrow', 'cmd-backtick']);

const DEFAULT_SETTINGS = {
  sensitivity: 'medium',
  shortcut: 'control-arrow',
  openAtLogin: false
};

function sanitizeSettings(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    sensitivity: VALID_SENSITIVITIES.has(src.sensitivity) ? src.sensitivity : DEFAULT_SETTINGS.sensitivity,
    shortcut: VALID_SHORTCUTS.has(src.shortcut) ? src.shortcut : DEFAULT_SETTINGS.shortcut,
    openAtLogin: typeof src.openAtLogin === 'boolean' ? src.openAtLogin : DEFAULT_SETTINGS.openAtLogin
  };
}

function loadSettings(filePath) {
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return sanitizeSettings(parsed);
  } catch (_) {
    return { ...DEFAULT_SETTINGS };
  }
}

function saveSettings(filePath, settings) {
  const clean = sanitizeSettings(settings);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(clean, null, 2));
  return clean;
}

module.exports = {
  DEFAULT_SETTINGS,
  sanitizeSettings,
  loadSettings,
  saveSettings
};
