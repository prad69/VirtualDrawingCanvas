/**
 * UI
 * Manages toolbar interactions: color palette, tool buttons,
 * brush slider, action buttons, and status display.
 */

const PALETTE_COLORS = [
  { hex: '#f472b6', name: 'Pink'       },
  { hex: '#fb923c', name: 'Orange'     },
  { hex: '#facc15', name: 'Yellow'     },
  { hex: '#4ade80', name: 'Green'      },
  { hex: '#22d3ee', name: 'Cyan'       },
  { hex: '#60a5fa', name: 'Blue'       },
  { hex: '#a78bfa', name: 'Violet'     },
  { hex: '#f87171', name: 'Red'        },
  { hex: '#ffffff', name: 'White'      },
  { hex: '#94a3b8', name: 'Grey'       },
];

class UI {
  constructor(drawingCanvas) {
    this.dc          = drawingCanvas;
    this.activeTool  = 'pen';
    this.activeColor = PALETTE_COLORS[0].hex;

    this._buildPalette();
    this._bindToolBtns();
    this._bindSizeSlider();
    this._bindActionBtns();
    this._bindCustomColor();
  }

  /* ─── Palette ─────────────────────────── */
  _buildPalette() {
    const el = document.getElementById('palette');
    PALETTE_COLORS.forEach((c, i) => {
      const btn = document.createElement('button');
      btn.className = 'swatch' + (i === 0 ? ' active' : '');
      btn.style.background = c.hex;
      btn.title = c.name;
      btn.addEventListener('click', () => this.pickColor(c.hex, btn));
      el.appendChild(btn);
    });

    // Set initial canvas color
    this.dc.setColor(this.activeColor);
  }

  pickColor(hex, btnEl) {
    this.activeColor = hex;
    this.dc.setColor(hex);
    if (this.activeTool === 'eraser') this.selectTool('pen');

    document.querySelectorAll('.swatch').forEach(b => b.classList.remove('active'));
    btnEl?.classList.add('active');
  }

  /* ─── Custom colour input ─────────────── */
  _bindCustomColor() {
    const input = document.getElementById('custom-color');
    const wrap  = input.closest('.custom-color-wrap');

    input.addEventListener('input', () => {
      wrap.style.background = input.value;
      document.querySelectorAll('.swatch').forEach(b => b.classList.remove('active'));
      this.dc.setColor(input.value);
      if (this.activeTool === 'eraser') this.selectTool('pen');
    });
  }

  /* ─── Tool buttons ────────────────────── */
  _bindToolBtns() {
    document.querySelectorAll('.tool-btn').forEach(btn => {
      btn.addEventListener('click', () => this.selectTool(btn.dataset.tool));
    });
  }

  selectTool(tool) {
    this.activeTool = tool;
    this.dc.setTool(tool);
    document.querySelectorAll('.tool-btn').forEach(b =>
      b.classList.toggle('active', b.dataset.tool === tool)
    );
  }

  /* ─── Brush size ──────────────────────── */
  _bindSizeSlider() {
    const slider  = document.getElementById('size-slider');
    const display = document.getElementById('size-val');
    slider.addEventListener('input', () => {
      const v = +slider.value;
      display.textContent = v;
      this.dc.setBrushSize(v);
    });
  }

  /* ─── Action buttons ──────────────────── */
  _bindActionBtns() {
    document.getElementById('undo-btn') .addEventListener('click', () => this.dc.undo());
    document.getElementById('clear-btn').addEventListener('click', () => this.dc.clear());
    document.getElementById('save-btn') .addEventListener('click', () => this.dc.saveImage());
  }

  /* ─── Status pill ─────────────────────── */
  setStatus(state, label) {
    const dot = document.getElementById('status-dot');
    const lbl = document.getElementById('status-lbl');
    dot.className = '';
    if (state) dot.classList.add(state);   // 'drawing' | 'erasing' | 'ready'
    lbl.textContent = label ?? state ?? '';
  }

  /* ─── Gesture → auto-tool ─────────────── */
  applyGestureHint(gesture) {
    if (gesture === 'draw'  && this.activeTool !== 'pen')    this.selectTool('pen');
    if (gesture === 'erase' && this.activeTool !== 'eraser') this.selectTool('eraser');
  }
}
