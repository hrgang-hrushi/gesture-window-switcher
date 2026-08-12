// This file only drives the OPTIONAL floating preview window.
// It opens its own camera stream purely for display - it does not
// do gesture detection (that happens in the hidden detector window).

const video = document.getElementById('video');

navigator.mediaDevices.getUserMedia({ video: { width: 260, height: 195 }, audio: false })
  .then((stream) => {
    video.srcObject = stream;
  })
  .catch((err) => {
    document.getElementById('status').textContent = 'Camera access denied';
    console.error('Preview camera error:', err);
  });
