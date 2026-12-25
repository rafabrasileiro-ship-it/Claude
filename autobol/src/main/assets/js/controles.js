// Controles: analógico que nasce onde o dedo encosta (metade esquerda), botões grandes à direita, teclado e controle de videogame.
// Três jeitos: 'bola' (o analógico aponta para onde ir), 'pedais' (futebol com volante e pedais) e 'volante' (mundo aberto).
const icone = d => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="square">${d}</svg>`;
const PEDAL = (k, nome, dica) => `<button class="bt pedal ${k}" type="button" aria-label="${dica}"><i></i><b>${nome}</b></button>`;
/** Botões redondos da direção: [chave, rótulo, descrição, desenho]. */
const REDONDOS = [
  ['mao', 'FREIO<br>DE MÃO', 'Freio de mão', ''],
  ['buzina', '', 'Buzina', '<path d="M4 9.5h4.5L17 4.5v15l-8.5-5H4z" fill="currentColor" stroke-linejoin="round"/><path d="M20.5 9.2v5.6"/>'],
  ['farol', '', 'Farol', '<path d="M10.5 5C5.5 5 3.5 8.5 3.5 12s2 7 7 7z" fill="currentColor" stroke-linejoin="round"/><path d="M14.5 6.5 20.5 5M14.5 12H21M14.5 17.5l6 1.5"/>'],
  ['visao', '', 'Trocar a câmera', '<path d="M3.5 7.5h4L9 5h6l1.5 2.5h4V19h-17z" stroke-linejoin="round"/><circle cx="12" cy="13" r="3.4"/>'],
];

export class Controles {
  constructor(raiz) {
    this.raiz = raiz; this.x = 0; this.y = 0; this.chute = false; this.turbo = false; this.teclas = new Set(); this.id = null; this.ativo = false; this.tocou = matchMedia('(pointer: coarse)').matches;
    this.aoTecla = () => {}; this.aoBotao = () => {}; this.modo = 'bola'; this.gas = this.freio = this.mao = this.buzina = false; this.vx = 0; this.dedos = new Map(); this.sensivel = 1; this.padAntes = {};
    raiz.innerHTML = `<div class="zona" aria-hidden="true"></div>
      <div class="analogico" aria-hidden="true"><i class="base"></i><i class="volante"><svg viewBox="-50 -50 100 100"><circle r="42" fill="none" stroke="currentColor" stroke-width="10"/><path d="M-40 -4H40M0 0V40" stroke="currentColor" stroke-width="9"/><circle r="13" fill="currentColor"/></svg></i></div>
      <button class="bt turbo" type="button" aria-label="Turbo"><svg class="arco" viewBox="-50 -50 100 100"><circle class="trilho" r="45"/><circle class="nivel" r="45" pathLength="100"/></svg><b>TURBO</b></button>
      <button class="bt lancar" type="button" aria-label="Lançar"><svg class="arco" viewBox="-50 -50 100 100"><circle class="nivel" r="46" pathLength="100"/></svg><b>LANÇAR</b></button>
      ${PEDAL('frear', 'FREAR', 'Frear e dar ré')}${PEDAL('acelerar', 'ACELERAR', 'Acelerar')}${REDONDOS.map(([k, n, d, i]) => `<button class="bt redondo ${k}" type="button" aria-label="${d}">${n ? `<b>${n}</b>` : icone(i)}</button>`).join('')}`;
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
    botao(this.bL, 'chute'); botao(this.bT, 'turbo'); const $ = k => raiz.querySelector('.' + k); botao($('mao'), 'mao'); botao($('buzina'), 'buzina'); this.bF = $('farol');
    for (const k of ['farol', 'visao']) { const el = $(k); el.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && e.button) return; e.preventDefault(); el.classList.add('aperta'); this.aoBotao(k); }); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(n, () => el.classList.remove('aperta')); el.addEventListener('contextmenu', e => e.preventDefault()); }
    // pedais: o mesmo dedo escorrega de um para o outro sem levantar
    const P = this.pedais = [['gas', $('acelerar')], ['freio', $('frear')]], pisa = (id, k) => { this.dedos.set(id, k); for (const [q, el] of P) { const b = [...this.dedos.values()].includes(q); if (b !== this[q]) { this[q] = b; el.classList.toggle('aperta', b); } } }, qual = e => { let m = 28, r = null; for (const [k, el] of P) { const q = el.getBoundingClientRect(), d = Math.hypot(Math.max(q.left - e.clientX, 0, e.clientX - q.right), Math.max(q.top - e.clientY, 0, e.clientY - q.bottom)); if (d < m) { m = d; r = k; } } return r; };
    for (const [k, el] of P) {
      el.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && e.button) return; e.preventDefault(); this.tocou = true; try { el.setPointerCapture(e.pointerId); } catch {} pisa(e.pointerId, k); });
      el.addEventListener('pointermove', e => { if (this.dedos.has(e.pointerId)) { const q = qual(e); if (q && q !== this.dedos.get(e.pointerId)) pisa(e.pointerId, q); } });
      for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, e => { if (this.dedos.has(e.pointerId)) { this.dedos.delete(e.pointerId); pisa(-1, null); this.dedos.delete(-1); } }); el.addEventListener('contextmenu', e => e.preventDefault());
    }
    addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey) return; const k = e.code; if (!e.repeat) { this.teclas.add(k); this.aoTecla(k, e); } if (this.ativo && /^(Arrow|Space|Shift|Tab)/.test(k)) e.preventDefault(); });
    addEventListener('keyup', e => this.teclas.delete(e.code)); addEventListener('blur', () => this.larga());
    addEventListener('touchmove', e => { if (this.ativo) e.preventDefault(); }, { passive: false });
    this.descansa();
  }

  /** Troca o jeito de dirigir: 'bola', 'pedais' ou 'volante'. */
  jeito(m) { if (m === this.modo) return; this.larga(); this.modo = m; this.raiz.classList.toggle('volante', m === 'volante'); this.raiz.classList.toggle('pedais', m === 'pedais'); document.body.classList.toggle('compedais', m === 'pedais'); this.descansa(); }
  raioPx() { return this.an.offsetWidth * 0.38 || 50; }
  poe(px, py) {
    if (this.modo !== 'bola') {                              // volante: só conta o lado
      const r = this.raioPx() * 1.12; let dx = px - this.ox; if (Math.abs(dx) > r * 1.12) { this.ox += dx - Math.sign(dx) * r * 1.12; dx = px - this.ox; } const v = Math.max(-1, Math.min(1, dx / r)), m = Math.abs(v); this.vx = m < 0.05 ? 0 : Math.sign(v) * ((m - 0.05) / 0.95) ** 1.35; this.an.classList.add('usa'); this.desenha(this.ox, this.oy, v * r * 0.62, 0, v * 105); return;
    }
    const r = this.raioPx(); let dx = px - this.ox, dy = py - this.oy; const d = Math.hypot(dx, dy);
    if (d > r * 1.15) { const s = (d - r * 1.15) / d; this.ox += dx * s; this.oy += dy * s; dx = px - this.ox; dy = py - this.oy; }  // a base vem atrás do dedo
    const m = Math.min(1, Math.hypot(dx, dy) / r), a = Math.atan2(dy, dx), f = m < 0.14 ? 0 : Math.min(1, (m - 0.14) / 0.62);
    this.x = Math.cos(a) * f; this.y = Math.sin(a) * f; this.an.classList.add('usa'); this.desenha(this.ox, this.oy, Math.cos(a) * m * r, Math.sin(a) * m * r);
  }
  desenha(x, y, kx, ky, g = kx * 0.9) { const q = this.raiz.getBoundingClientRect(); this.an.style.transform = `translate(${x - q.left}px,${y - q.top}px)`; this.vol.style.transform = `translate(${kx}px,${ky}px) rotate(${g}deg)`; }
  descansa() { const w = innerWidth, h = innerHeight, v = Math.min(w, h); this.an.classList.remove('usa'); const lado = Math.max(v * 0.27, 92); this.ox = document.body.classList.contains('canhoto') ? w - lado : lado; this.oy = h - Math.max(v * 0.27, 96); this.desenha(this.ox, this.oy, 0, 0); }
  solta() { this.id = null; this.x = this.y = this.vx = 0; this.descansa(); }
  larga() { this.solta(); this.chute = this.turbo = this.gas = this.freio = this.mao = this.buzina = false; this.dedos.clear(); this.teclas.clear(); for (const b of this.raiz.querySelectorAll('.aperta')) b.classList.remove('aperta'); }

  /** Volante e pedais de agora: { dir (-1 esquerda a 1 direita), gas, freio, mao, buzina, digital (teclado: tudo ou nada) }. */
  dirige() {
    const T = this.teclas, on = (...k) => k.some(q => T.has(q)), r = this.volanteR || (this.volanteR = {}); r.dir = this.vx; r.gas = this.gas ? 1 : 0; r.freio = this.freio ? 1 : 0; r.mao = this.mao; r.buzina = this.buzina; r.digital = false; if (this.id !== null || this.gas || this.freio) this.meio = 'toque';
    const kx = (on('ArrowRight', 'KeyD') ? 1 : 0) - (on('ArrowLeft', 'KeyA') ? 1 : 0); if (kx) { r.dir = kx; r.digital = true; } if (on('ArrowUp', 'KeyW')) r.gas = 1; if (on('ArrowDown', 'KeyS')) r.freio = 1; if (on('Space')) r.mao = true; if (on('KeyH')) r.buzina = true; if (kx || on('ArrowUp', 'KeyW', 'ArrowDown', 'KeyS')) this.meio = 'teclado';
    for (const p of navigator.getGamepads ? navigator.getGamepads() : []) {
      if (!p || !p.connected) continue; const v = i => p.buttons[i] ? Math.max(p.buttons[i].value || 0, p.buttons[i].pressed ? 1 : 0) : 0, x = p.axes[0] || 0, m = Math.abs(x); if (m > 0.10) { r.dir = Math.sign(x) * Math.min(1, (m - 0.10) / 0.85) ** 1.5; r.digital = false; this.meio = 'controle'; } if (v(14) > 0.5) { r.dir = -1; r.digital = true; } if (v(15) > 0.5) { r.dir = 1; r.digital = true; }
      if (v(7) > 0.04) { r.gas = Math.max(r.gas, v(7)); this.meio = 'controle'; } if (v(6) > 0.04) r.freio = Math.max(r.freio, v(6)); if (v(0) > 0.5 || v(5) > 0.5) r.mao = true; if (v(2) > 0.5 || v(10) > 0.5) r.buzina = true;
      for (const [i, k] of [[9, 'Escape'], [3, 'KeyC'], [0, 'PadA'], [1, 'PadB'], [12, 'KeyL'], [8, 'KeyM'], [13, 'KeyR']]) { const b = v(i) > 0.5; if (b && !this.padAntes[i]) this.aoTecla(k); this.padAntes[i] = b; }
    }
    return r;
  }

  /** Estado de agora, juntando toque, teclado e gamepad: { x, y (para cima da tela = -1), chute, turbo }. */
  le() {
    const T = this.teclas, on = (...k) => k.some(q => T.has(q)); let x = this.x, y = this.y, c = this.chute, t = this.turbo;
    const kx = (on('ArrowRight', 'KeyD') ? 1 : 0) - (on('ArrowLeft', 'KeyA') ? 1 : 0), ky = (on('ArrowDown', 'KeyS') ? 1 : 0) - (on('ArrowUp', 'KeyW') ? 1 : 0);
    if (this.modo === 'pedais' && this.ativo) { const d = this.dirige(); x = d.dir; return { x, y: 0, pedais: true, gas: d.gas, freio: d.freio, chute: c || on('KeyJ', 'KeyX', 'Space') || this.bate([0, 2]), turbo: t || on('ShiftLeft', 'ShiftRight', 'KeyK', 'KeyZ') || this.bate([1, 5]) }; }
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

  /** Algum destes botões do controle de videogame está apertado? */
  bate(l) { for (const p of navigator.getGamepads ? navigator.getGamepads() : []) if (p && p.connected && l.some(i => p.buttons[i] && p.buttons[i].pressed)) return true; return false; }

  /** Rótulo e medidores dos botões. acao: 'lancar' | 'bote' | 'pedir'. */
  mostra(acao, carga, tanque, espera) {
    if (acao !== this.acao) { this.acao = acao; this.txt.textContent = { lancar: 'LANÇAR', bote: 'BOTE', pedir: 'PEDIR' }[acao]; this.bL.dataset.acao = acao; }
    const l = Math.round(201 - Math.max(0, carga) * 201) / 2, t = Math.round(201 - tanque * 201) / 2;            // só mexe na tela quando o medidor anda de verdade
    if (l !== this.vL) this.nivelL.style.strokeDashoffset = this.vL = l; if (t !== this.vT) { this.nivelT.style.strokeDashoffset = this.vT = t; this.bT.classList.toggle('vazio', tanque < 0.08); } if (espera !== this.vE) this.bL.classList.toggle('espera', this.vE = espera);
  }
}
