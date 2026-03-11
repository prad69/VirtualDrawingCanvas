/**
 * DrawingCanvas
 * Manages smooth brush strokes, erasing, undo history, and export.
 *
 * Fixed:
 *  – Resize uses _dirty flag instead of broken 'data:,' sentinel
 *  – _resizing guard prevents draw-during-async-restore race condition
 *  – _saveHistory only on genuinely new strokes (not gesture-flicker restarts)
 *  – _applyEraserStyle explicitly sets fillStyle
 *  – pts trimmed to last 3 (safe Bezier continuity, zero memory growth)
 *  – saveImage appends anchor to DOM for Firefox compatibility
 *  – Loader removed from DOM after fade-out
 */
class DrawingCanvas {
  constructor(canvasId) {
    // Accept either an id string or a direct element (for tests)
    this.el  = typeof canvasId === 'string'
      ? document.getElementById(canvasId)
      : canvasId;
    this.ctx = this.el.getContext('2d');

    // State
    this.color     = '#f472b6';
    this.brushSize = 6;
    this.tool      = 'pen';   // 'pen' | 'eraser'
    this.drawing   = false;

    // Bezier smoothing – current stroke points
    this.pts = [];

    // Undo history (base64 snapshots)
    this.history    = [];
    this.maxHistory = 40;

    // Resize guards
    this._dirty    = false;   // canvas has content worth preserving
    this._resizing = false;   // async restore in flight

    this._resize();
    window.addEventListener('resize', () => this._resize());
  }

  /* ─── Resize ─────────────────────────────── */
  _resize() {
    if (this._resizing) return;

    if (!this._dirty) {
      // Nothing on canvas yet – just resize directly
      this.el.width  = window.innerWidth;
      this.el.height = window.innerHeight;
      return;
    }

    // Snapshot → resize → async restore
    this._resizing = true;
    const snapshot = this.el.toDataURL();
    this.el.width  = window.innerWidth;
    this.el.height = window.innerHeight;

    const img = new Image();
    img.src = snapshot;
    img.onload = () => {
      this.ctx.drawImage(img, 0, 0);
      this._resizing = false;
    };
  }

  /* ─── History ────────────────────────────── */
  _saveHistory() {
    if (this.history.length >= this.maxHistory) this.history.shift();
    this.history.push(this.el.toDataURL());
  }

  undo() {
    if (!this.history.length) return;
    const img = new Image();
    img.src = this.history.pop();
    img.onload = () => {
      this.ctx.clearRect(0, 0, this.el.width, this.el.height);
      this.ctx.drawImage(img, 0, 0);
    };
  }

  /* ─── Stroke helpers ─────────────────────── */
  _applyPenStyle() {
    const ctx = this.ctx;
    ctx.globalCompositeOperation = 'source-over';
    ctx.lineWidth   = this.brushSize;
    ctx.lineCap     = 'round';
    ctx.lineJoin    = 'round';
    ctx.strokeStyle = this.color;
    ctx.shadowColor = this.color;
    ctx.shadowBlur  = this.brushSize * 0.8;
  }

  _applyEraserStyle() {
    const ctx = this.ctx;
    ctx.globalCompositeOperation = 'destination-out';
    ctx.lineWidth   = this.brushSize * 4;
    ctx.lineCap     = 'round';
    ctx.lineJoin    = 'round';
    ctx.strokeStyle = 'rgba(0,0,0,1)';
    ctx.fillStyle   = 'rgba(0,0,0,1)';   // explicit – avoids inheriting pen color
    ctx.shadowBlur  = 0;
  }

  _resetComposite() {
    this.ctx.globalCompositeOperation = 'source-over';
    this.ctx.shadowBlur = 0;
  }

  /* ─── Public API ─────────────────────────── */
  startDraw(x, y) {
    // Save history only at the beginning of a genuinely new stroke,
    // not on every gesture-flicker restart.
    if (!this.drawing) {
      this._saveHistory();
      this._dirty = true;
    }
    this.drawing = true;
    this.pts = [{ x, y }];

    // Paint an initial dot so small taps register
    const ctx = this.ctx;
    ctx.beginPath();
    if (this.tool === 'eraser') {
      this._applyEraserStyle();
      ctx.arc(x, y, this.brushSize * 2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      this._applyPenStyle();
      ctx.arc(x, y, this.brushSize / 2, 0, Math.PI * 2);
      ctx.fillStyle = this.color;
      ctx.fill();
    }
    this._resetComposite();
  }

  draw(x, y) {
    if (!this.drawing || this._resizing) return;
    this.pts.push({ x, y });

    const pts = this.pts;
    const n   = pts.length;
    const ctx = this.ctx;

    if (n < 3) {
      // Straight line for the very first segment
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      ctx.lineTo(pts[n - 1].x, pts[n - 1].y);
      this.tool === 'eraser' ? this._applyEraserStyle() : this._applyPenStyle();
      ctx.stroke();
      this._resetComposite();
      return;
    }

    // Quadratic Bezier through midpoints → smooth curve
    const p0   = pts[n - 3];
    const p1   = pts[n - 2];
    const p2   = pts[n - 1];
    const mid1 = { x: (p0.x + p1.x) / 2, y: (p0.y + p1.y) / 2 };
    const mid2 = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };

    ctx.beginPath();
    ctx.moveTo(mid1.x, mid1.y);
    ctx.quadraticCurveTo(p1.x, p1.y, mid2.x, mid2.y);

    this.tool === 'eraser' ? this._applyEraserStyle() : this._applyPenStyle();
    ctx.stroke();
    this._resetComposite();

    // Keep only the last 3 points – Bezier only needs them
    // (safe trim with no continuity disruption)
    if (pts.length > 6) this.pts = pts.slice(-3);
  }

  stopDraw() {
    this.drawing = false;
    this.pts = [];
    this._resetComposite();
  }

  clear() {
    this._saveHistory();
    this.ctx.clearRect(0, 0, this.el.width, this.el.height);
    this._dirty = false;
  }

  /* ─── Settings ───────────────────────────── */
  setColor(c)     { this.color = c; this.tool = 'pen'; }
  setTool(t)      { this.tool  = t; }
  setBrushSize(s) { this.brushSize = s; }

  /* ─── Save ───────────────────────────────── */
  saveImage() {
    const tmp = document.createElement('canvas');
    tmp.width  = this.el.width;
    tmp.height = this.el.height;
    const tc = tmp.getContext('2d');
    tc.fillStyle = '#07071a';
    tc.fillRect(0, 0, tmp.width, tmp.height);
    tc.drawImage(this.el, 0, 0);

    const a = document.createElement('a');
    a.download = `drawing-${Date.now()}.png`;
    a.href = tmp.toDataURL('image/png');
    // Must be in DOM for Firefox compatibility
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }
}
