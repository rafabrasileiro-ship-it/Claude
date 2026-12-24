// Controles: analógico que nasce onde o dedo encosta (metade esquerda), botões grandes à direita, teclado e controle de videogame.
const DIREITA = 0.46;                                      // o analógico ocupa a tela até aqui

export class Controles {
  constructor(raiz) {
    this.raiz = raiz; this.x = 0; this.y = 0; this.chute = false; this.turbo = false; this.teclas = new Set(); this.id = null; this.ativo = false; this.tocou = matchMedia('(pointer: coarse)').matches;
    this.aoTecla = () => {}; this.dedos = new Map(); this.sensivel = 1; this.padAntes = {};
    raiz.innerHTML = `<div class="zona" aria-hidden="true"></div>
      <div class="analogico" aria-hidden="true"><i class="base"></i><i class="volante"><svg viewBox="-50 -50 100 100"><circle r="42" fill="none" stroke="currentColor" stroke-width="10"/><path d="M-40 -4H40M0 0V40" stroke="currentColor" stroke-width="9"/><circle r="13" fill="currentColor"/></svg></i></div>
      <button class="bt turbo" type="button" aria-label="Turbo"><svg class="arco" viewBox="-50 -50 100 100"><circle class="trilho" r="45"/><circle class="nivel" r="45" pathLength="100"/></svg><b>TURBO</b></button>
      <button class="bt lancar" type="button" aria-label="Lançar"><svg class="arco" viewBox="-50 -50 100 100"><circle class="nivel" r="46" pathLength="100"/></svg><b>LANÇAR</b></button>`;
    this.zona = raiz.querySelector('.zona'); this.an = raiz.querySelector('.analogico'); this.vol = raiz.querySelector('.volante'); this.bL = raiz.querySelector('.lancar'); this.bT = raiz.querySelector('.turbo');
    this.txt = this.bL.querySelector('b'); this.nivelT = this.bT.querySelector('.nivel'); this.nivelL = this.bL.querySelector('.nivel');
    const z = this.zona;
    z.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && e.button) return; e.preventDefault(); if (this.id !== null) return; this.tocou = true; this.id = e.pointerId; try { z.setPointerCapture(e.pointerId); } catch {} this.ox = e.clientX; this.oy = e.clientY; this.poe(e.clientX, e.clientY); });
    z.addEventListener('pointermove', e => { if (e.pointerId === this.id) this.poe(e.clientX, e.clientY); });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) z.addEventListener(n, e => { if (e.pointerId === this.id) this.solta(); });
    const botao = (el, k) => {
      const on = e => { if (e.pointerType === 'mouse' && e.button) return; e.preventDefault(); this.tocou = true; try { el.setPointerCapture(e.pointerId); } catch {} this[k] = true; el.classList.add('aperta'); if (k === 'chute' && navigator.vibrate && this.vibra) navigator.vibrate(12); };
      const off = () => { this[k] = false; el.classList.remove('aperta'); };
      el.addEventListener('pointerdown', on); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, off); el.addEventListener('contextmenu', e => e.preventDefault()); el.addEventListener('click', e => e.preventDefault());
    };
    botao(this.bL, 'chute'); botao(this.bT, 'turbo');
    addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey) return; const k = e.code; if (!e.repeat) { this.teclas.add(k); this.aoTecla(k, e); } if (this.ativo && /^(Arrow|Space|Shift|Tab)/.test(k)) e.preventDefault(); });
    addEventListener('keyup', e => this.teclas.delete(e.code)); addEventListener('blur', () => this.larga());
    addEventListener('touchmove', e => { if (this.ativo) e.preventDefault(); }, { passive: false });
    this.descansa();
  }

  raioPx() { return this.an.offsetWidth * 0.38 || 50; }
  poe(px, py) {
    const r = this.raioPx(); let dx = px - this.ox, dy = py - this.oy; const d = Math.hypot(dx, dy);
    if (d > r * 1.15) { const s = (d - r * 1.15) / d; this.ox += dx * s; this.oy += dy * s; dx = px - this.ox; dy = py - this.oy; }  // a base vem atrás do dedo
    const m = Math.min(1, Math.hypot(dx, dy) / r), a = Math.atan2(dy, dx), f = m < 0.14 ? 0 : Math.min(1, (m - 0.14) / 0.62);
    this.x = Math.cos(a) * f; this.y = Math.sin(a) * f; this.an.classList.add('usa'); this.desenha(this.ox, this.oy, Math.cos(a) * m * r, Math.sin(a) * m * r);
  }
  desenha(x, y, kx, ky) { const q = this.raiz.getBoundingClientRect(); this.an.style.transform = `translate(${x - q.left}px,${y - q.top}px)`; this.vol.style.transform = `translate(${kx}px,${ky}px) rotate(${kx * 0.9}deg)`; }
  descansa() { const w = innerWidth, h = innerHeight, v = Math.min(w, h); this.an.classList.remove('usa'); this.ox = Math.max(v * 0.27, 92); this.oy = h - Math.max(v * 0.27, 96); this.desenha(this.ox, this.oy, 0, 0); }
  solta() { this.id = null; this.x = this.y = 0; this.descansa(); }
  larga() { this.solta(); this.chute = this.turbo = false; this.teclas.clear(); this.bL.classList.remove('aperta'); this.bT.classList.remove('aperta'); }

  /** Estado de agora, juntando toque, teclado e gamepad: { x, y (para cima da tela = -1), chute, turbo }. */
  le() {
    const T = this.teclas, on = (...k) => k.some(q => T.has(q)); let x = this.x, y = this.y, c = this.chute, t = this.turbo;
    const kx = (on('ArrowRight', 'KeyD') ? 1 : 0) - (on('ArrowLeft', 'KeyA') ? 1 : 0), ky = (on('ArrowDown', 'KeyS') ? 1 : 0) - (on('ArrowUp', 'KeyW') ? 1 : 0);
    if (kx || ky) { const m = Math.hypot(kx, ky); x = kx / m; y = ky / m; this.meio = 'teclado'; } else if (this.id !== null) this.meio = 'toque';
    c = c || on('Space', 'KeyJ', 'KeyX'); t = t || on('ShiftLeft', 'ShiftRight', 'KeyK', 'KeyZ');
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of pads) {
      if (!p || !p.connected) continue; const b = i => !!(p.buttons[i] && (p.buttons[i].pressed || p.buttons[i].value > 0.35));
      let gx = p.axes[0] || 0, gy = p.axes[1] || 0; if (b(14)) gx = -1; if (b(15)) gx = 1; if (b(12)) gy = -1; if (b(13)) gy = 1; const m = Math.hypot(gx, gy);
      if (m > 0.2) { const f = Math.min(1, (m - 0.2) / 0.7) / m; x = gx * f; y = gy * f; this.meio = 'controle'; } c = c || b(0) || b(2); t = t || b(1) || b(7) || b(5);
      for (const [i, k] of [[9, 'Escape'], [3, 'KeyC'], [0, 'PadA'], [1, 'PadB'], [12, 'PadCima'], [13, 'PadBaixo'], [14, 'PadEsq'], [15, 'PadDir']]) { const v = b(i); if (v && !this.padAntes[i]) this.aoTecla(k); this.padAntes[i] = v; }
    }
    return { x, y, chute: c, turbo: t };
  }

  /** Rótulo e medidores dos botões. acao: 'lancar' | 'bote' | 'pedir'. */
  mostra(acao, carga, tanque, espera) {
    if (acao !== this.acao) { this.acao = acao; this.txt.textContent = { lancar: 'LANÇAR', bote: 'BOTE', pedir: 'PEDIR' }[acao]; this.bL.dataset.acao = acao; }
    const l = Math.round(201 - Math.max(0, carga) * 201) / 2, t = Math.round(201 - tanque * 201) / 2;            // só mexe na tela quando o medidor anda de verdade
    if (l !== this.vL) this.nivelL.style.strokeDashoffset = this.vL = l; if (t !== this.vT) { this.nivelT.style.strokeDashoffset = this.vT = t; this.bT.classList.toggle('vazio', tanque < 0.08); } if (espera !== this.vE) this.bL.classList.toggle('espera', this.vE = espera);
  }
}
