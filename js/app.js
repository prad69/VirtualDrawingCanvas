/**
 * app.js – main entry point
 *
 * Wires together DrawingCanvas, HandTracker, and UI.
 * Falls back to mouse/touch drawing if camera is unavailable.
 *
 * Fixed:
 *  – Loader removed from DOM after fade-out transition
 *  – Mouse/touch listeners registered only once (guard flag)
 *  – touchcancel handler added
 *  – visibilitychange handler stops camera when tab is hidden
 *  – tracker.destroy() called before retry to avoid double-pipeline
 */
(async () => {
  /* ── Module instances ───────────────────── */
  const dc      = new DrawingCanvas('drawing-canvas');
  const tracker = new HandTracker('webcam', 'overlay-canvas');
  const ui      = new UI(dc);

  /* ── State ──────────────────────────────── */
  let prevGesture           = null;
  let handDrawing           = false;
  let mouseMode             = false;
  let mouseDown             = false;
  let mouseListenersAdded   = false;   // guard against duplicate listeners

  /* ── Loader ─────────────────────────────── */
  const loader    = document.getElementById('loader');
  const loaderMsg = document.getElementById('loader-msg');
  const app       = document.getElementById('app');

  function showApp() {
    loader.classList.add('fade-out');
    app.classList.remove('hidden');

    // Remove loader from DOM after its CSS transition to free resources
    loader.addEventListener('transitionend', () => loader.remove(), { once: true });
  }

  /* ── Hand-gesture → drawing ─────────────── */
  tracker.onGesture((gesture, pos) => {
    if (mouseMode) return;

    switch (gesture) {
      case 'draw':  ui.setStatus('drawing', '✏️ Drawing');    break;
      case 'erase': ui.setStatus('erasing', '🧹 Erasing');    break;
      case 'idle':  ui.setStatus('ready',   '✋ Hand idle');  break;
      case 'none':  ui.setStatus('',        'No hand');       break;
    }

    if (gesture === 'draw' || gesture === 'erase')
      ui.applyGestureHint(gesture);

    if ((gesture === 'draw' || gesture === 'erase') && pos) {
      if (!handDrawing || gesture !== prevGesture) {
        if (handDrawing) dc.stopDraw();
        dc.startDraw(pos.x, pos.y);
        handDrawing = true;
      } else {
        dc.draw(pos.x, pos.y);
      }
    } else {
      if (handDrawing) { dc.stopDraw(); handDrawing = false; }
    }

    prevGesture = gesture;
  });

  /* ── Mouse / touch fallback ─────────────── */
  function enableMouseMode() {
    mouseMode = true;
    document.getElementById('mouse-banner').classList.remove('hidden');
    document.getElementById('cam-preview').style.opacity = '0.35';
    ui.setStatus('ready', '🖱️ Mouse mode');

    // Only register listeners once even if enableMouseMode() is called again
    if (mouseListenersAdded) return;
    mouseListenersAdded = true;

    const canvas = document.getElementById('drawing-canvas');

    function getPos(e) {
      const r   = canvas.getBoundingClientRect();
      const src = e.touches ? e.touches[0] : e;
      return { x: src.clientX - r.left, y: src.clientY - r.top };
    }

    function startMouse(e) {
      if (!mouseMode) return;
      dc.startDraw(getPos(e).x, getPos(e).y);
      mouseDown = true;
    }
    function moveMouse(e) {
      if (!mouseMode || !mouseDown) return;
      const p = getPos(e);
      dc.draw(p.x, p.y);
    }
    function endMouse() {
      if (!mouseDown) return;
      mouseDown = false;
      dc.stopDraw();
    }

    canvas.addEventListener('mousedown',  startMouse);
    canvas.addEventListener('mousemove',  moveMouse);
    canvas.addEventListener('mouseup',    endMouse);
    canvas.addEventListener('mouseleave', endMouse);

    canvas.addEventListener('touchstart', e => {
      e.preventDefault(); startMouse(e);
    }, { passive: false });
    canvas.addEventListener('touchmove', e => {
      e.preventDefault(); moveMouse(e);
    }, { passive: false });
    canvas.addEventListener('touchend',   endMouse);
    canvas.addEventListener('touchcancel', endMouse);   // prevent ghost lines
  }

  /* ── Retry camera ───────────────────────── */
  document.getElementById('cam-retry-btn').addEventListener('click', async () => {
    mouseMode = false;
    document.getElementById('mouse-banner').classList.add('hidden');
    document.getElementById('cam-preview').style.opacity = '';
    ui.setStatus('', 'Connecting camera…');
    try {
      await tracker.init();   // destroy() called inside init() before re-init
      ui.setStatus('ready', 'Camera ready 👋');
    } catch (err) {
      console.warn('Camera retry failed:', err);
      enableMouseMode();
    }
  });

  /* ── Keyboard shortcuts ─────────────────── */
  document.addEventListener('keydown', e => {
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key === 'z') { e.preventDefault(); dc.undo(); }
    if (mod && e.key === 's') { e.preventDefault(); dc.saveImage(); }
    if (!mod && e.key === 'p') ui.selectTool('pen');
    if (!mod && e.key === 'e') ui.selectTool('eraser');
    if (!mod && e.key === 'c') dc.clear();
    if (e.key === 'Escape') {
      dc.stopDraw();
      handDrawing = false;
      mouseDown   = false;
    }
  });

  /* ── Stop camera when tab is hidden ─────── */
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      tracker.destroy();
      if (handDrawing) { dc.stopDraw(); handDrawing = false; }
    }
  });

  /* ── Boot ───────────────────────────────── */
  loaderMsg.textContent = 'Requesting camera access…';

  try {
    await tracker.init();
    loaderMsg.textContent = 'Hand tracking ready!';
    await new Promise(r => setTimeout(r, 600));
    showApp();
    ui.setStatus('ready', 'Ready – show your hand 👋');
  } catch (err) {
    console.warn('Hand tracker failed, using mouse:', err);
    loaderMsg.textContent = 'Camera unavailable – using mouse/touch…';
    await new Promise(r => setTimeout(r, 1200));
    showApp();
    enableMouseMode();
  }
})();
