// Camada transparente sobre o canvas: arrastar a divisória Antes | Depois (cortina), toque curto (selecionar parede /
// calibrar), segurar (ver o original) e pincel. Usa Pointer Events (toque e mouse).
import { clampSplit, knobCenter, grabOffset, dragSplit } from '../core/divider.js';

const HOLD_MS = 350;
const SLOP_PX = 10;

export class GestureLayer {
  /** @param handlers {onSplit(x), onTap(nx,ny), onHold(active), onBrush(nx,ny), onStroke(nx,ny,first), onZoom(fator, nx, ny, dx, dy)} */
  constructor(el, curtainEl, handlers) {
    this.el = el; this.curtainEl = curtainEl; this.handlers = handlers;
    this.curtainVisible = true;
    this.holdToCompare = false;
    this.brushActive = false;
    this.strokeActive = false;          // arrastar desenha um traço (exclusão de objeto); toque curto continua sendo "toque"
    this._split = 0.5;                  // 0 = tudo pintado, 1 = tudo original
    this.zoomActive = false;            // dois dedos (ou a roda do mouse) dão zoom: só na revisão
    this._pts = new Map();              // dedos na tela
    this._pinch = null;
    this._down = null;
    this._timer = null;
    el.addEventListener('wheel', (e) => {
      if (!this.zoomActive) return;
      e.preventDefault();
      const { nx, ny } = this._norm(e);
      this.handlers.onZoom?.(Math.exp(-e.deltaY * 0.002), nx, ny, 0, 0);
    }, { passive: false });
    el.addEventListener('pointerdown', (e) => this._onDown(e));
    el.addEventListener('pointermove', (e) => this._onMove(e));
    el.addEventListener('pointerup', (e) => this._onUp(e));
    el.addEventListener('pointercancel', (e) => this._onCancel(e));
    if (typeof ResizeObserver === 'function') new ResizeObserver(() => this._applyCurtain()).observe(el);   // girar a tela mexe na alça
    this._applyCurtain();
  }

  get splitX() { return this._split; }
  set splitX(v) { this._split = clampSplit(v); this._applyCurtain(); }

  setCurtainVisible(v) { this.curtainVisible = v; this._applyCurtain(); }

  _width() { return this.el.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : 0); }

  _applyCurtain() {
    const c = this.curtainEl, s = this._split, w = this._width();
    if (this.curtainVisible) c.removeAttribute('hidden'); else c.setAttribute('hidden', '');
    c.style.left = (s * 100) + '%';
    c.style.setProperty('--knob-dx', (knobCenter(s, w) - s * w) + 'px');   // a alça fica inteira na tela mesmo com a linha na borda
    c.classList.toggle('at-left', s <= 0);                                  // setas que não têm mais para onde ir ficam apagadas
    c.classList.toggle('at-right', s >= 1);
  }

  _norm(e) {
    const r = this.el.getBoundingClientRect();
    return { nx: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), ny: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)), r };
  }

  _pinchState(r) {
    const [a, b] = [...this._pts.values()];
    return { d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), nx: ((a.x + b.x) / 2 - r.left) / r.width, ny: ((a.y + b.y) / 2 - r.top) / r.height };
  }

  _onDown(e) {
    const { nx, ny, r } = this._norm(e);
    this.el.setPointerCapture?.(e.pointerId);
    this._pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.zoomActive && this._pts.size === 2) {           // segundo dedo: vira zoom, o que o primeiro começou é cancelado
      this._cancelDown();
      this._pinch = this._pinchState(r);
      return;
    }
    if (this._pts.size > 1) return;
    const grab = this.curtainVisible && !this.brushActive ? grabOffset(e.clientX - r.left, this._split, r.width) : null;
    const dragging = grab !== null;
    this._down = { x: e.clientX, y: e.clientY, sx: nx, sy: ny, moved: false, holding: false, dragging, grab: grab || 0, stroking: false };
    if (this.brushActive && !this.zoomActive) this.handlers.onBrush?.(nx, ny);
    else if (this.holdToCompare && !dragging && !this.brushActive) {
      this._timer = setTimeout(() => {
        if (this._down && !this._down.moved) { this._down.holding = true; this.handlers.onHold?.(true); }
      }, HOLD_MS);
    }
  }

  _onMove(e) {
    if (this._pts.has(e.pointerId)) this._pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this._pinch) {
      if (this._pts.size < 2) return;
      const p = this._pinch, q = this._pinchState(this.el.getBoundingClientRect());
      this.handlers.onZoom?.(q.d / p.d, p.nx, p.ny, q.nx - p.nx, q.ny - p.ny);
      this._pinch = q;
      return;
    }
    const d = this._down;
    if (!d) return;
    const { nx, ny, r } = this._norm(e);
    if (Math.abs(e.clientX - d.x) > SLOP_PX || Math.abs(e.clientY - d.y) > SLOP_PX) { d.moved = true; clearTimeout(this._timer); }
    if (this.strokeActive && !d.dragging && !this.brushActive) {
      if (d.moved) {
        if (!d.stroking) { d.stroking = true; this.handlers.onStroke?.(d.sx, d.sy, true); }
        this.handlers.onStroke?.(nx, ny, false);
      }
      return;
    }
    if (this.brushActive) {
      if (!d.brushed) { d.brushed = true; this.handlers.onBrush?.(d.sx, d.sy); }   // com zoom, o traço só começa ao mexer: dois dedos não mancham a foto
      this.handlers.onBrush?.(nx, ny);
    } else if (d.dragging) { this.splitX = dragSplit(e.clientX - r.left, d.grab, r.width); this.handlers.onSplit?.(this._split); }
  }

  _onUp(e) {
    this._pts.delete(e.pointerId);
    if (this._pinch) { if (!this._pts.size) this._pinch = null; return; }
    const d = this._down;
    if (!d) return;
    clearTimeout(this._timer);
    const { nx, ny } = this._norm(e);
    if (d.holding) this.handlers.onHold?.(false);
    else if (this.brushActive && this.zoomActive && !d.brushed) this.handlers.onBrush?.(nx, ny);   // toque curto: um ponto
    else if (!d.moved && !d.dragging && !this.brushActive) this.handlers.onTap?.(nx, ny);
    this._down = null;
  }

  _onCancel(e) {
    this._pts.delete(e.pointerId);
    if (!this._pts.size) this._pinch = null;
    this._cancelDown();
  }

  _cancelDown() {
    clearTimeout(this._timer);
    if (this._down && this._down.holding) this.handlers.onHold?.(false);
    this._down = null;
  }
}
