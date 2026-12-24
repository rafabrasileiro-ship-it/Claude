// Placar, minimapa, seta da bola, anel de pressão e avisos grandes durante a partida.
import * as THREE from './lib/three.module.min.js';
import { GOL } from './dados.js';

const TINTA = '#14171c';
const relogio = s => { s = Math.max(0, Math.ceil(s)); return `${s / 60 | 0}:${String(s % 60).padStart(2, '0')}`; };

export class Hud {
  constructor(raiz) {
    this.raiz = raiz; this.v = new THREE.Vector3(); this.antes = {};
    raiz.innerHTML = `<div class="placar" role="status"><span class="lado azul"><b data-n="0"></b><i data-g="0">0</i></span><span class="tempo">0:00</span><span class="lado rubro"><i data-g="1">0</i><b data-n="1"></b></span></div>
      <canvas class="mapa" width="10" height="10" aria-hidden="true"></canvas><div class="seta" aria-hidden="true"><svg viewBox="-50 -50 100 100"><path d="M44 0L6 30V-30Z" fill="currentColor"/><circle cx="-14" r="24" fill="#fff" stroke="${TINTA}" stroke-width="7"/><path d="M-14-11l11 8-4 13h-14l-4-13z" fill="${TINTA}"/></svg></div>
      <svg class="pressao" viewBox="-50 -50 100 100" aria-hidden="true"><circle r="42" class="t"/><circle r="42" class="n" pathLength="100"/></svg><div class="avisos" aria-live="polite"></div><div class="dica"></div>`;
    const $ = s => raiz.querySelector(s); this.placar = $('.placar'); this.tempo = $('.tempo'); this.mapa = $('.mapa'); this.g = this.mapa.getContext('2d'); this.seta = $('.seta'); this.press = $('.pressao'); this.pressN = $('.pressao .n'); this.avisos = $('.avisos'); this.dicaEl = $('.dica');
    this.gols = [...raiz.querySelectorAll('[data-g]')]; this.nomes = [...raiz.querySelectorAll('[data-n]')];
  }

  comeca(p, cores, nomes) { this.p = p; this.cores = cores; this.nomes.forEach((e, i) => { e.textContent = nomes[i]; }); this.antes = {}; this.avisos.replaceChildren(); this.dica(null); this.mede(); }

  mede() {
    const r = this.mapa.getBoundingClientRect(), d = Math.min(3, devicePixelRatio || 1); if (!r.width) return; this.mapa.width = Math.round(r.width * d); this.mapa.height = Math.round(r.height * d); this.fundo = null;
  }

  /** Campo do minimapa, desenhado uma vez. */
  campo() {
    const { W, L, rc } = this.p.est, w = this.mapa.width, h = this.mapa.height, e = Math.min(w / (2 * W + 6), h / (2 * L + 2 * GOL.gd + 6)), c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); this.esc = e;
    g.translate(w / 2, h / 2); g.scale(e, e); g.fillStyle = '#14171cb8'; g.strokeStyle = '#ffffffd0'; g.lineWidth = 1.6; g.beginPath(); g.roundRect(-W, -L, 2 * W, 2 * L, rc); g.fill(); g.stroke();
    g.lineWidth = 0.9; g.strokeStyle = '#ffffff70'; g.beginPath(); g.moveTo(-W, 0); g.lineTo(W, 0); g.stroke(); g.beginPath(); g.arc(0, 0, 9, 0, 7); g.stroke();
    for (const s of [-1, 1]) { g.fillStyle = this.cores[s < 0 ? 1 : 0]; g.fillRect(-GOL.gw, s < 0 ? -L - GOL.gd : L, 2 * GOL.gw, GOL.gd); }
    this.fundo = c;
  }

  quadro(p, vista, cam, meu, livre) {
    const A = this.antes, t = p.ouro ? 'OURO' : relogio(p.tempo);
    for (let i = 0; i < 2; i++) if (A['g' + i] !== p.placar[i]) { this.gols[i].textContent = p.placar[i]; if (A['g' + i] !== undefined) { this.gols[i].classList.remove('pula'); void this.gols[i].offsetWidth; this.gols[i].classList.add('pula'); } A['g' + i] = p.placar[i]; }
    if (A.t !== t) { this.tempo.textContent = A.t = t; this.tempo.classList.toggle('fim', !p.ouro && p.tempo <= 10); this.tempo.classList.toggle('ouro', p.ouro); }
    // minimapa: 30 vezes por segundo bastam
    const agora = performance.now(); if (agora - (this.tMapa || 0) > 30 && this.mapa.width > 10) { this.tMapa = agora;
      if (!this.fundo) this.campo(); const g = this.g, w = this.mapa.width, h = this.mapa.height, e = this.esc; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h); g.drawImage(this.fundo, 0, 0); g.setTransform(e, 0, 0, e, w / 2, h / 2);
      for (const q of p.pastilhas) if (q.espera <= 0) { g.fillStyle = '#3df0b4'; g.beginPath(); g.arc(q.x, q.z, 1.7, 0, 7); g.fill(); }
      vista.carros.forEach((v, i) => { const s = v.s; g.save(); g.translate(s.x, s.z); g.rotate(Math.PI - s.h); g.beginPath(); g.moveTo(0, -5.6); g.lineTo(4, 4.4); g.lineTo(-4, 4.4); g.closePath(); g.fillStyle = this.cores[v.c.time]; g.fill(); g.lineWidth = i === meu ? 2 : 1; g.strokeStyle = i === meu ? '#fff' : '#ffffff90'; g.stroke(); g.restore(); });
      if (vista.b.viva) { g.beginPath(); g.arc(vista.b.x, vista.b.z, 3.3, 0, 7); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 1.4; g.strokeStyle = TINTA; g.stroke(); }
    }
    // seta quando a bola sai da tela
    const b = vista.b, v = this.v.set(b.x, b.y, b.z).project(cam), W = innerWidth, H = innerHeight, atras = v.z > 1, fora = b.viva && !livre && (atras || Math.abs(v.x) > 0.98 || Math.abs(v.y) > 0.98);
    if (fora !== A.fora) { this.seta.classList.toggle('ver', fora); A.fora = fora; }
    if (fora) { let x = v.x, y = v.y; if (atras) { x = -x; y = -y; } const m = Math.max(Math.abs(x) / 0.86, Math.abs(y) / 0.72, 1e-3); x /= m; y /= m; const px = (x + 1) / 2 * W, py = (1 - y) / 2 * H; this.seta.style.transform = `translate(${px}px,${py}px) rotate(${Math.atan2(-y * H, x * W)}rad)`; }
    // pressão: quanto falta para a bola trocar de dono
    const d = p.bola.dono, pr = d && !livre ? Math.min(1, d.pressao) : 0, eu = meu >= 0 ? p.carros[meu] : null, ver = pr > 0.04 && !fora && eu; if (ver !== A.pr) { this.press.classList.toggle('ver', !!ver); A.pr = ver; }
    if (ver) { this.press.style.transform = `translate(${(v.x + 1) / 2 * W}px,${(1 - v.y) / 2 * H}px)`; this.pressN.style.strokeDashoffset = 100 - pr * 100; const bom = d.time !== eu.time; if (bom !== A.bom) { this.press.classList.toggle('bom', bom); A.bom = bom; } }
  }

  /** Aviso grande no meio da tela. tipo: '', 'gol', 'bom', 'ruim', 'num'. */
  aviso(txt, tipo = '', dura = 1.1, sub = '') {
    const e = document.createElement('div'); e.className = 'aviso ' + tipo; e.textContent = txt; if (sub) { const s = document.createElement('small'); s.textContent = sub; e.append(s); }
    e.style.setProperty('--dura', dura + 's'); while (this.avisos.childElementCount > 1) this.avisos.firstChild.remove(); if (tipo === 'num' || tipo.startsWith('gol')) this.avisos.replaceChildren(); this.avisos.append(e); setTimeout(() => e.remove(), dura * 1000);
  }
  limpa() { this.avisos.replaceChildren(); this.dica(null); }
  dica(txt) { if (txt === this.antes.dica) return; this.antes.dica = txt; this.dicaEl.textContent = txt || ''; this.dicaEl.classList.toggle('ver', !!txt); }
}
export { relogio };
