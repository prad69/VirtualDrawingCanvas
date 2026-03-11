/**
 * HandTracker
 * Wraps MediaPipe Hands, detects gestures, smooths cursor,
 * and renders the hand skeleton onto an overlay canvas.
 *
 * Gestures:
 *   draw  – index finger extended, others folded
 *   erase – index + middle extended (peace ✌️)
 *   idle  – anything else (open palm, fist, etc.)
 *   none  – no hand detected
 *
 * Callback signature: cb(gesture, {x,y}, landmarks|null)
 *
 * Fixed:
 *  – Debounce no longer bypassed via ?? rawGest; uses _lastStableGesture
 *  – Hex TIP_COLOR converted to rgba properly via _hexToRgba()
 *  – Duplicate [0,5] connection removed from CONNECTIONS
 *  – destroy() stops camera stream cleanly
 */
class HandTracker {
  constructor(videoId, overlayId) {
    this.video   = document.getElementById(videoId);
    this.overlay = document.getElementById(overlayId);
    this.octx    = this.overlay.getContext('2d');

    this._cb     = null;
    this._hands  = null;
    this._camera = null;

    // EMA cursor smoothing
    this._sx = 0; this._sy = 0;
    this.SMOOTH = 0.35;

    // Gesture debounce
    this._gestureBuffer    = [];
    this._lastStableGesture = 'none';
    this.GESTURE_DEBOUNCE  = 4;

    this._resize();
    window.addEventListener('resize', () => this._resize());
  }

  _resize() {
    this.overlay.width  = window.innerWidth;
    this.overlay.height = window.innerHeight;
  }

  onGesture(cb) { this._cb = cb; }

  /* ─── Init ─────────────────────────────── */
  async init() {
    // Stop any previous instance
    this.destroy();

    this._hands = new Hands({
      locateFile: f => `https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4/${f}`
    });
    this._hands.setOptions({
      maxNumHands: 1,
      modelComplexity: 1,
      minDetectionConfidence: 0.72,
      minTrackingConfidence: 0.55
    });
    this._hands.onResults(r => this._onResults(r));

    this._camera = new Camera(this.video, {
      onFrame: async () => {
        await this._hands.send({ image: this.video });
      },
      width: 640, height: 480
    });
    await this._camera.start();
  }

  /* ─── Gesture detection ─────────────────── */
  _fingerUp(lm, tip, pip) {
    return lm[tip].y < lm[pip].y;
  }

  _detectGesture(lm) {
    const iUp = this._fingerUp(lm,  8,  6);
    const mUp = this._fingerUp(lm, 12, 10);
    const rUp = this._fingerUp(lm, 16, 14);
    const pUp = this._fingerUp(lm, 20, 18);

    if (iUp && !mUp && !rUp && !pUp)  return 'draw';
    if (iUp &&  mUp && !rUp && !pUp)  return 'erase';
    return 'idle';
  }

  /**
   * Require N identical consecutive gestures before committing.
   * Returns _lastStableGesture during warm-up instead of bypassing
   * the debounce with the raw value.
   */
  _stableGesture(raw) {
    this._gestureBuffer.push(raw);
    if (this._gestureBuffer.length > this.GESTURE_DEBOUNCE)
      this._gestureBuffer.shift();

    if (this._gestureBuffer.length < this.GESTURE_DEBOUNCE) {
      // Buffer still warming up – return last known stable gesture
      return this._lastStableGesture;
    }

    const first = this._gestureBuffer[0];
    if (this._gestureBuffer.every(g => g === first)) {
      this._lastStableGesture = first;
      return first;
    }
    return this._lastStableGesture;
  }

  /* ─── Coordinate mapping ─────────────────── */
  _toScreen(lm) {
    return {
      x: (1 - lm.x) * window.innerWidth,   // mirror X for selfie cam
      y:       lm.y  * window.innerHeight
    };
  }

  /* ─── Hex → rgba helper ──────────────────── */
  _hexToRgba(hex, alpha) {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r},${g},${b},${alpha})`;
  }

  /* ─── Result handler ─────────────────────── */
  _onResults(results) {
    this.octx.clearRect(0, 0, this.overlay.width, this.overlay.height);

    if (!results.multiHandLandmarks?.length) {
      this._lastStableGesture = 'none';
      this._gestureBuffer = [];
      this._cb?.('none', null, null);
      return;
    }

    const lm      = results.multiHandLandmarks[0];
    const gesture = this._stableGesture(this._detectGesture(lm));

    // EMA smooth index-finger-tip position
    const raw = this._toScreen(lm[8]);
    this._sx += (raw.x - this._sx) * this.SMOOTH;
    this._sy += (raw.y - this._sy) * this.SMOOTH;

    this._drawSkeleton(lm, gesture);
    this._cb?.(gesture, { x: this._sx, y: this._sy }, lm);
  }

  /* ─── Skeleton renderer ──────────────────── */
  _drawSkeleton(lm, gesture) {
    const ctx = this.octx;

    // Fixed: removed duplicate [0,5]; correct palm base is [0,17] only
    const CONNECTIONS = [
      [0,1],[1,2],[2,3],[3,4],           // thumb
      [0,5],[5,6],[6,7],[7,8],           // index
      [5,9],[9,10],[10,11],[11,12],      // middle
      [9,13],[13,14],[14,15],[15,16],    // ring
      [13,17],[17,18],[18,19],[19,20],   // pinky
      [0,17]                             // palm base (wrist→pinky MCP only)
    ];

    const LINE_COLOR = {
      draw:  'rgba(167,139,250,0.75)',
      erase: 'rgba(251,191,36,0.75)',
      idle:  'rgba(148,163,184,0.45)',
      none:  'rgba(148,163,184,0.45)'
    }[gesture] ?? 'rgba(148,163,184,0.45)';

    const TIP_HEX = {
      draw:  '#f472b6',
      erase: '#fbbf24',
      idle:  '#94a3b8',
      none:  '#94a3b8'
    }[gesture] ?? '#94a3b8';

    // Connections
    ctx.lineWidth   = 1.8;
    ctx.strokeStyle = LINE_COLOR;
    CONNECTIONS.forEach(([a, b]) => {
      const pa = this._toScreen(lm[a]);
      const pb = this._toScreen(lm[b]);
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      ctx.lineTo(pb.x, pb.y);
      ctx.stroke();
    });

    // Landmark dots
    lm.forEach((pt, i) => {
      const p          = this._toScreen(pt);
      const isIndexTip = (i === 8);
      const r          = isIndexTip ? 9 : (i % 4 === 0 ? 5 : 3.5);

      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);

      if (isIndexTip) {
        ctx.fillStyle   = TIP_HEX;
        ctx.shadowColor = TIP_HEX;
        ctx.shadowBlur  = 18;
        ctx.fill();
        ctx.shadowBlur  = 0;

        // Outer ring with correct semi-transparent colour (hex → rgba)
        ctx.beginPath();
        ctx.arc(p.x, p.y, 22, 0, Math.PI * 2);
        ctx.strokeStyle = this._hexToRgba(TIP_HEX, 0.35);
        ctx.lineWidth   = 2;
        ctx.stroke();

        // Reset for next iteration
        ctx.lineWidth   = 1.8;
        ctx.strokeStyle = LINE_COLOR;
      } else if (i === 0) {
        ctx.fillStyle = 'rgba(99,102,241,0.85)';
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(203,213,225,0.65)';
        ctx.fill();
      }
    });
  }

  destroy() {
    try { this._camera?.stop?.(); } catch (_) {}
    this._camera = null;
    this._hands  = null;
  }
}
