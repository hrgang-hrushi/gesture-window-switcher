const { execFile } = require('child_process');

// Key codes: 123 = Left Arrow, 124 = Right Arrow, 50 = ` (backtick)
const SHORTCUTS = {
  'control-arrow': { left: 'key code 123 using control down', right: 'key code 124 using control down' },
  'cmd-backtick':  { left: 'key code 50 using {command down, shift down}', right: 'key code 50 using command down' }
};

let currentShortcut = 'control-arrow';

function setShortcut(name) {
  if (!SHORTCUTS[name]) return false;
  currentShortcut = name;
  return true;
}

function getShortcut() {
  return currentShortcut;
}

// Runs a System Events AppleScript. Sending keys requires Accessibility
// permission for this app — if it's missing, macOS refuses with error -1743
// ("not allowed assistive access"). Errors are reported through onResult so
// the UI can surface them instead of failing silently.
function run(scriptBody, onResult) {
  const script = `tell application "System Events"\n${scriptBody}\nend tell`;
  execFile('osascript', ['-e', script], (err, _stdout, stderr) => {
    if (err) {
      const msg = (stderr || err.message || '').trim();
      console.error('AppleScript error:', msg);
      if (onResult) onResult(new Error(msg));
    } else if (onResult) {
      onResult(null);
    }
  });
}

function swipeLeft(onResult) {
  run(SHORTCUTS[currentShortcut].left, onResult);
}

function swipeRight(onResult) {
  run(SHORTCUTS[currentShortcut].right, onResult);
}

module.exports = { SHORTCUTS, swipeLeft, swipeRight, setShortcut, getShortcut };
