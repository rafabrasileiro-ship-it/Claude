// Camada transparente sobre o canvas: arrastar a alça da cortina, toque curto (selecionar parede / calibrar),
// segurar (ver o original) e pincel. Usa Pointer Events (toque e mouse).

const HOLD_MS = 350;
const SLOP_PX = 10;
const KNOB_REACH_PX = 40;

export class GestureLayer {
  /** @param handlers {onSplit(x), onTap(nx,ny), onHold(active), onBrush(nx,ny), onStroke(nx,ny,first)} */
  constructor(el, curtainEl, handlers) {
    this.el = el; this.curtainEl = curtainEl; this.handlers = handlers;
    this.curtainVisible = true;
    this.holdToCompare = false;
    this.brushActive = false;
    this.strokeActive = false;          // arrastar desenha um traço (exclusão de objeto); toque curto continua sendo "toque"
    this._split = 0.5;
    this._down = null;
    this._timer = null;
    el.addEventListener('pointerdown', (e) => this._onDown(e));
    el.addEventListener('pointermove', (e) => this._onMove(e));
    el.addEventListener('pointerup', (e) => this._onUp(e));
    el.addEventListener('pointercancel', (e) => this._onCancel(e));
    this._applyCurtain();
  }

  get splitX() { return this._split; }
  set splitX(v) { this._split = Math.min(0.98, Math.max(0.02, v)); this._applyCurtain(); }

  setCurtainVisible(v) { this.curtainVisible = v; this._applyCurtain(); }

  _applyCurtain() {
    if (this.curtainVisible) this.curtainEl.removeAttribute('hidden'); else this.curtainEl.setAttribute('hidden', '');
    this.curtainEl.style.left = (this._split * 100) + '%';
  }

  _norm(e) {
    const r = this.el.getBoundingClientRect();
    return { nx: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), ny: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)), r };
  }

  _onDown(e) {
    const { nx, ny, r } = this._norm(e);
    this.el.setPointerCapture?.(e.pointerId);
    const dragging = this.curtainVisible && !this.brushActive && Math.abs(e.clientX - (r.left + this._split * r.width)) < KNOB_REACH_PX;
    this._down = { x: e.clientX, y: e.clientY, sx: nx, sy: ny, moved: false, holding: false, dragging, stroking: false };
    if (this.brushActive) this.handlers.onBrush?.(nx, ny);
    else if (this.holdToCompare && !dragging) {
      this._timer = setTimeout(() => {
        if (this._down && !this._down.moved) { this._down.holding = true; this.handlers.onHold?.(true); }
      }, HOLD_MS);
    }
  }

  _onMove(e) {
    const d = this._down;
    if (!d) return;
    const { nx, ny } = this._norm(e);
    if (Math.abs(e.clientX - d.x) > SLOP_PX || Math.abs(e.clientY - d.y) > SLOP_PX) { d.moved = true; clearTimeout(this._timer); }
    if (this.strokeActive && !d.dragging && !this.brushActive) {
      if (d.moved) {
        if (!d.stroking) { d.stroking = true; this.handlers.onStroke?.(d.sx, d.sy, true); }
        this.handlers.onStroke?.(nx, ny, false);
      }
      return;
    }
    if (this.brushActive) this.handlers.onBrush?.(nx, ny);
    else if (d.dragging) { this.splitX = nx; this.handlers.onSplit?.(this._split); }
  }

  _onUp(e) {
    const d = this._down;
    if (!d) return;
    clearTimeout(this._timer);
    const { nx, ny } = this._norm(e);
    if (d.holding) this.handlers.onHold?.(false);
    else if (!d.moved && !d.dragging && !this.brushActive) this.handlers.onTap?.(nx, ny);
    this._down = null;
  }

  _onCancel() {
    clearTimeout(this._timer);
    if (this._down && this._down.holding) this.handlers.onHold?.(false);
    this._down = null;
  }
}
