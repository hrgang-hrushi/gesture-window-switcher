// Drives the overlay on the optional preview window. Receives live detector
// state from the hidden detector window and draws zone lines + hand position
// on top of the camera feed.

const canvas = document.getElementById('overlay');
const ctx = canvas.getContext('2d');
const W = canvas.width;
const H = canvas.height;

let state = null;

window.electronAPI.onDetectorState((s) => { state = s; });

function draw() {
  ctx.clearRect(0, 0, W, H);

  if (state) {
    const b = state.boundaries;

    // Zone boundary lines
    const lx = b.left * W;
    const rx = b.right * W;
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(lx, 0); ctx.lineTo(lx, H);
    ctx.moveTo(rx, 0); ctx.lineTo(rx, H);
    ctx.stroke();
    ctx.setLineDash([]);

    // Zone labels
    ctx.font = '10px sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.textAlign = 'center';
    ctx.fillText('LEFT', lx / 2, 10);
    ctx.fillText('CENTER', (lx + rx) / 2, 10);
    ctx.fillText('RIGHT', W - (W - rx) / 2, 10);

    // Hand position indicator
    if (state.handVisible) {
      const x = state.x * W;
      const y = H / 2;

      ctx.beginPath();
      ctx.arc(x, y, 6, 0, Math.PI * 2);
      ctx.fillStyle = state.swiping ? '#ffd60a' : state.armed ? '#30d158' : '#9a9aa3';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(0,0,0,0.4)';
      ctx.stroke();

      // Direction arrow while crossing
      if (state.swiping && state.target) {
        ctx.font = '26px sans-serif';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(255, 214, 10, 0.9)';
        ctx.fillText(state.target === 'right' ? '→' : '←', W / 2, H / 2);
      }
    } else {
      ctx.font = '12px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.fillText('No hand detected', W / 2, H / 2);
    }

    // Status line
    ctx.font = '10px -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = 'rgba(255,255,255,0.75)';

    if (state.calibration) {
      ctx.fillStyle = '#ffd60a';
      ctx.fillText(`🎯 CALIBRATING — swipe L & R — ${state.calibration.captured} captured`, 4, H - 4);
    } else {
      const tag = state.calibrated ? 'calibrated' : state.preset;
      ctx.fillText(`zones: ${b.left.toFixed(2)}–${b.right.toFixed(2)} · ${tag}${state.armed ? ' · ARMED' : ''}`, 4, H - 4);
    }

    if (!state.active) {
      ctx.font = '12px -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255, 80, 80, 0.95)';
      ctx.fillText('PAUSED', W / 2, 16);
    }
  }

  requestAnimationFrame(draw);
}

requestAnimationFrame(draw);
