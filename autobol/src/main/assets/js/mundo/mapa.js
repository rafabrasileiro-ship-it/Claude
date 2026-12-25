// O mapa de papel: bússola redonda no canto durante o passeio e a carta inteira, com arrastar, aproximar e marcar destino.
import { LUGARES, TRABALHOS, COR_TIPO } from './trabalhos.js';
import { LADO, MEIO } from './chao.js';

const TINTA = '#2b241d', PAPEL = '#f7eed6', lim = (v, a, b) => v < a ? a : v > b ? b : v, TAU = Math.PI * 2;
let folha = null;                                          // a imagem do mapa, buscada uma vez
export const carta = () => folha || (folha = new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = 'mundo/mapa.webp'; i.decode && i.decode().catch(() => {}); }));

/** Linha do caminho a seguir: pontos [x, z] em metros. */
function caminho(g, pts, larg, cor) { if (pts.length < 2) return; g.lineJoin = g.lineCap = 'round'; g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); g.strokeStyle = TINTA; g.lineWidth = larg * 1.75; g.stroke(); g.strokeStyle = cor; g.lineWidth = larg; g.stroke(); }
/** Pontos do caminho ainda por andar, a partir do carro. */
export function rota(p, passo = 1) {
  const a = p.alvo, c = p.carro, r = [[c.x, c.z]]; if (!a) return r; if (a.rota) { for (let i = a.de; i < a.ate; i += passo) r.push([a.rota[i][0], a.rota[i][1]]); return r; }
  const l = p.rota, P = p.chao.P; for (let i = 0; i < l.length; i += passo) r.push([P[l[i] * 2], P[l[i] * 2 + 1]]); if (l.length) r.push([a.x, a.z]); return r;
}
function disco(g, x, y, r, cor, borda = TINTA) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = borda; g.fill(); g.beginPath(); g.arc(x, y, r * 0.74, 0, TAU); g.fillStyle = cor; g.fill(); }
/** Desenho de cada tipo de trabalho, num quadrado de -1 a 1. */
export const SINAIS = {
  carga: g => { g.rect(-0.52, -0.42, 1.04, 0.84); g.moveTo(-0.52, -0.08); g.lineTo(0.52, -0.08); }, pessoa: g => { g.arc(0, -0.28, 0.24, 0, TAU); g.moveTo(-0.46, 0.56); g.quadraticCurveTo(0, -0.24, 0.46, 0.56); g.closePath(); }, corrida: g => { g.moveTo(-0.40, 0.62); g.lineTo(-0.40, -0.52); g.lineTo(0.52, -0.52); g.lineTo(0.28, -0.20); g.lineTo(0.52, 0.12); g.lineTo(-0.40, 0.12); },
  tempo: g => { g.arc(0, 0.06, 0.48, 0, TAU); g.moveTo(0, 0.06); g.lineTo(0, -0.26); g.moveTo(0, 0.06); g.lineTo(0.22, 0.16); g.moveTo(-0.14, -0.62); g.lineTo(0.14, -0.62); }, fuga: g => { g.moveTo(-0.58, 0); g.lineTo(0.30, 0); g.moveTo(0.02, -0.38); g.lineTo(0.48, 0); g.lineTo(0.02, 0.38); }, deriva: g => { g.moveTo(-0.52, 0.42); g.bezierCurveTo(-0.52, -0.36, 0.0, -0.60, 0.14, -0.10); g.bezierCurveTo(0.24, 0.30, 0.52, 0.18, 0.52, -0.42); },
  oficina: g => { g.moveTo(-0.46, 0.46); g.lineTo(0.14, -0.14); g.moveTo(0.52, -0.30); g.arc(0.28, -0.28, 0.27, -0.1, 4.4); },
};
function sinal(g, tipo, x, y, r, cor, tinta) { disco(g, x, y, r, cor); g.save(); g.translate(x, y); g.scale(r * 0.60, r * 0.60); g.beginPath(); SINAIS[tipo](g); g.restore(); g.strokeStyle = tinta; g.lineWidth = r * 0.17; g.lineJoin = g.lineCap = 'round'; g.stroke(); }
const claro = c => ['#ffc81a', '#f7f4ec', '#ff8a1f', '#39c08a'].includes(c) ? '#14171c' : '#ffffff';
/** O carro no mapa: seta apontando para cima quando h = pi (norte). */
function seta(g, r, cor = '#e5281c') { g.beginPath(); g.moveTo(0, -r); g.lineTo(r * 0.74, r * 0.82); g.lineTo(0, r * 0.42); g.lineTo(-r * 0.74, r * 0.82); g.closePath(); g.fillStyle = cor; g.fill(); g.lineJoin = 'round'; g.lineWidth = r * 0.26; g.strokeStyle = '#fff'; g.stroke(); }

/** Bússola: pedaço do mapa em volta do carro, virado para onde ele vai. */
export class Bussola {
  constructor(tela) { this.el = tela; this.g = tela.getContext('2d'); this.raio = 150; this.t = 0; carta().then(i => { this.img = i; }).catch(() => {}); }
  mede() { const r = this.el.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1), n = Math.round(r.width * d); if (n > 10 && n !== this.el.width) this.el.width = this.el.height = n; }
  quadro(p, x, z, h, dt) {
    this.t += dt; if (this.t < 0.032) return; dt = this.t; this.t = 0; const g = this.g, n = this.el.width, m = n / 2; if (n < 20) { this.mede(); return; } const c = p.carro, vel = Math.hypot(c.vx, c.vz), quer = 120 + Math.min(110, vel * 4.2); this.raio += (quer - this.raio) * Math.min(1, dt * 1.6); const R = this.raio, e = m / R, a = h - Math.PI, ca = Math.cos(a), sa = Math.sin(a), oy = m * 0.22;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, n, n); g.save(); g.beginPath(); g.arc(m, m, m - 1, 0, TAU); g.clip(); g.fillStyle = '#8fb9bb'; g.fillRect(0, 0, n, n); g.translate(m, m + oy); g.rotate(a); g.scale(e, e); g.translate(-x, -z);
    if (this.img) { const k = this.img.width / LADO, q = R * 1.32, x0 = Math.max(-MEIO, x - q), z0 = Math.max(-MEIO, z - q), x1 = Math.min(MEIO, x + q), z1 = Math.min(MEIO, z + q); if (x1 > x0 && z1 > z0) g.drawImage(this.img, (x0 + MEIO) * k, (z0 + MEIO) * k, (x1 - x0) * k, (z1 - z0) * k, x0, z0, x1 - x0, z1 - z0); }
    const alvo = p.alvo; if (alvo) caminho(g, rota(p, alvo.rota ? 1 : 2), R * 0.050, '#2f7bff'); g.restore(); g.save(); g.beginPath(); g.arc(m, m, m - 1, 0, TAU); g.clip();
    // marcas: sempre de pé; o que está fora da bússola fica na borda
    const poe = (px, pz, f, borda) => { const dx = (px - x) * e, dz = (pz - z) * e; let u = dx * ca - dz * sa, v = dx * sa + dz * ca + oy; const d = Math.hypot(u, v), M = m * 0.86; if (d > M) { if (!borda) return; u *= M / d; v *= M / d; } f(m + u, m + v); }, r = n * 0.052;
    if (!p.trabalho) { for (const q of p.pontosT) if (Math.hypot(q.x - x, q.z - z) < R * 1.5) poe(q.x, q.z, (u, v) => sinal(g, q.d.tipo, u, v, r, COR_TIPO[q.d.tipo], claro(COR_TIPO[q.d.tipo]))); poe(p.oficina.x, p.oficina.z, (u, v) => sinal(g, 'oficina', u, v, r, COR_TIPO.oficina, TINTA)); }
    else for (const v of p.trabalho.rivais) poe(v.x, v.z, (u, w) => { g.save(); g.translate(u, w); g.rotate(a - v.h + Math.PI); seta(g, r * 1.05, p.trabalho.d.tipo === 'fuga' ? '#14171c' : '#1559e8'); g.restore(); }, p.trabalho.d.tipo === 'fuga');
    if (alvo && !alvo.rota) poe(alvo.x, alvo.z, (u, v) => { disco(g, u, v, r * 1.15, alvo.cor || '#ffc81a'); disco(g, u, v, r * 0.42, TINTA); }, true); g.save(); g.translate(m, m + oy); g.rotate(a - h + Math.PI); seta(g, n * 0.062); g.restore();
    const nx = m + Math.sin(a) * m * 0.86, ny = m - Math.cos(a) * m * 0.86; disco(g, nx, ny, n * 0.062, PAPEL); g.fillStyle = TINTA; g.font = `800 ${n * 0.085}px 'Barlow Condensed'`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('N', nx, ny + n * 0.004); g.restore();
  }
}

const POR_TAMANHO = [...LUGARES.filter(l => l.cidade), ...LUGARES.filter(l => !l.cidade)];
/** A carta aberta na tela inteira. toca(x, z, lugar ou trabalho): o jogador encostou num ponto. */
export class Carta {
  constructor(tela, toca) {
    this.el = tela; this.g = tela.getContext('2d'); this.toca = toca; this.x = 0; this.z = 0; this.e = 0.2; this.dedos = new Map(); this.p = null; this.marcado = null; const t = tela;
    t.addEventListener('pointerdown', e => { try { t.setPointerCapture(e.pointerId); } catch {} this.dedos.set(e.pointerId, [e.clientX, e.clientY]); this.andou = this.dedos.size > 1 ? 99 : 0; this.pinca = 0; });
    t.addEventListener('pointermove', e => { const a = this.dedos.get(e.pointerId); if (!a) return; const dx = e.clientX - a[0], dy = e.clientY - a[1]; a[0] = e.clientX; a[1] = e.clientY; this.andou += Math.abs(dx) + Math.abs(dy); const l = [...this.dedos.values()]; if (l.length === 1) this.move(-dx / this.e, -dy / this.e); else { const d = Math.hypot(l[0][0] - l[1][0], l[0][1] - l[1][1]), q = this.el.getBoundingClientRect(); this.move(-dx / this.e / 2, -dy / this.e / 2); if (this.pinca) this.zoom(d / this.pinca, (l[0][0] + l[1][0]) / 2 - q.left, (l[0][1] + l[1][1]) / 2 - q.top); this.pinca = d; } });
    for (const n of ['pointerup', 'pointercancel']) t.addEventListener(n, e => { const a = this.dedos.get(e.pointerId); this.dedos.delete(e.pointerId); this.pinca = 0; if (a && n === 'pointerup' && this.andou < 9 && !this.dedos.size) this.escolhe(e.clientX, e.clientY); });
    t.addEventListener('wheel', e => { e.preventDefault(); const q = t.getBoundingClientRect(); this.zoom(Math.exp(-e.deltaY * 0.0016), e.clientX - q.left, e.clientY - q.top); }, { passive: false });
  }
  async abre(p, prefs) { this.p = p; this.prefs = prefs; this.mede(); const c = p.carro; this.e = Math.max(this.minimo, Math.min(this.lx / 1500, this.ly / 1000)); this.x = c.x; this.z = c.z; this.move(0, 0, true); this.img = await carta(); this.desenha(); }
  fecha() { this.p = null; }
  mede() { const q = this.el.getBoundingClientRect(), d = this.d = Math.min(2, devicePixelRatio || 1); this.w = q.width; this.h = q.height; this.el.width = Math.round(q.width * d); this.el.height = Math.round(q.height * d); const { x, z } = this; this.cx = this.cy = 0; this.folga(); this.x = x; this.z = z; }
  /** Parte livre da tela: o mapa se centra nela, sem nada escondido atrás do cabeçalho, da lista ou da ficha do trabalho. O desenho não sai do lugar quando ela muda. */
  folga() {
    const q = this.el.getBoundingClientRect(), R = s => { const e = this.el.parentElement.querySelector(s), r = e && e.getBoundingClientRect(); return r && r.width ? r : null; }, cab = R('header'), li = R('.lista-t'), f = R('.serv.ver'), y0 = cab ? cab.bottom - q.top : 0; let x1 = this.w, y1 = this.h;
    if (li) { if (li.width < this.w * 0.7) x1 = li.left - q.left; else y1 = li.top - q.top; } this.minimo = Math.min(x1 / 3270, (y1 - y0) / 2850); if (f) y1 = Math.min(y1, f.top - q.top); const cx = x1 / 2, cy = (y0 + y1) / 2; this.x += (cx - this.cx) / this.e; this.z += (cy - this.cy) / this.e; this.cx = cx; this.cy = cy; this.lx = x1; this.ly = y1 - y0;
  }
  move(dx, dz, duro) { this.x = this.prende(this.x, dx, this.lx, duro); this.z = this.prende(this.z, dz, this.ly, duro); this.pede(); }
  /** Não deixa passar da beira da folha; quem já estava além dela só pode voltar. */
  prende(v, dv, lado, duro) { const f = Math.max(0, MEIO - lado / 2 / this.e); return lim(v + dv, duro ? -f : Math.min(-f, v), duro ? f : Math.max(f, v)); }
  zoom(k, cx, cy) { const e0 = this.e, e1 = lim(e0 * k, this.minimo, 1.8), wx = this.x + (cx - this.cx) / e0, wz = this.z + (cy - this.cy) / e0; this.e = e1; this.x = wx - (cx - this.cx) / e1; this.z = wz - (cy - this.cy) / e1; this.move(0, 0, true); }
  vai(x, z) { this.folga(); this.x = x; this.z = z; this.e = Math.max(this.e, Math.min(this.w, this.h) / 1100); this.move(0, 0, true); }
  pede() { if (!this.vez) { this.vez = true; requestAnimationFrame(() => { this.vez = false; if (this.p) this.desenha(); }); } }
  tela(x, z) { return [(x - this.x) * this.e + this.cx, (z - this.z) * this.e + this.cy]; }
  escolhe(cx, cy) {
    const q = this.el.getBoundingClientRect(), x = cx - q.left, y = cy - q.top; let m = 26, r = null; for (const t of this.icones()) { const d = Math.hypot(t.x - x, t.y - y); if (d < m) { m = d; r = t; } }
    if (r && !r.d) { const o = this.p.oficina; this.toca(o.x, o.z, null); } else this.toca(this.x + (x - this.cx) / this.e, this.z + (y - this.cy) / this.e, r && r.d);
  }
  get raio() { return lim(11 + (this.e - 0.2) * 9, 11, 17); }
  /** Trabalhos e oficina com o lugar deles na tela. Os que cairiam um em cima do outro se afastam o bastante para os dois aparecerem. */
  icones() {
    const { p } = this, r = this.raio, l = [{ q: p.oficina }, ...p.pontosT.map(q => ({ q, d: q.d }))]; for (const i of l) [i.x, i.y] = this.tela(i.q.x, i.q.z);
    for (let n = 0; n < 10; n++) for (let i = 0; i < l.length; i++) for (let k = i + 1; k < l.length; k++) { const a = l[i], b = l[k], dx = b.x - a.x || 0.01, dy = b.y - a.y, m = Math.hypot(dx, dy), f = (r * 2.2 - m) / m / 2; if (f > 0) { a.x -= dx * f; a.y -= dy * f; b.x += dx * f; b.y += dy * f; } }
    return l;
  }
  desenha() {
    const { g, p, w, h, d, e } = this; if (!p || !this.img) return; g.setTransform(d, 0, 0, d, 0, 0); g.fillStyle = '#4f7f86'; g.fillRect(0, 0, w, h); const [x0, y0] = this.tela(-MEIO, -MEIO), l = LADO * e; g.fillStyle = '#14171c40'; g.fillRect(x0 - 2, y0 + 1, l + 12, l + 12); g.fillStyle = '#f7eed6'; g.fillRect(x0 - 5, y0 - 5, l + 10, l + 10); g.imageSmoothingQuality = 'high'; g.drawImage(this.img, x0, y0, l, l);
    g.save(); g.translate(this.cx, this.cy); g.scale(e, e); g.translate(-this.x, -this.z); if (p.alvo) caminho(g, rota(p), 4.5 / e, '#2f7bff'); g.restore();
    const tam = lim(13 + (e - 0.2) * 16, 11, 21); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    const r = this.raio, icones = this.icones();
    // cada nome procura o lugar vazio mais perto do seu (em cima, embaixo, um pouco para os lados); o de um lugar pequeno que não couber só aparece mais de perto
    const cheio = icones.map(i => ({ x: i.x, y: i.y, a: r, b: r })); { const [x, y] = this.tela(p.carro.x, p.carro.z); cheio.push({ x, y, a: 11, b: 12 }); if (p.alvo && !p.alvo.rota) { const [u, v] = this.tela(p.alvo.x, p.alvo.z); cheio.push({ x: u, y: v - 22, a: 11, b: 14 }); } }
    for (const L of POR_TAMANHO) {
      const [x, y] = this.tela(L.x, L.z), f = L.cidade ? tam : tam * 0.80, sabe = this.prefs.lugares.includes(L.id), nome = L.cidade ? L.nome.toUpperCase() : L.nome; g.font = L.cidade ? `700 ${f}px Cinzel` : `700 ${f * 1.12}px 'Barlow Condensed'`; const a = g.measureText(nome).width / 2, b = f * 0.52, R = L.r * 0.70 * e; let melhor = null, custo = L.cidade ? 1e9 : f * 4.5;
      for (let i = 0; i < 9; i++) for (const s of [-1, 1]) for (const l of [0, -0.45, 0.45, -0.9, 0.9]) { const dy = s < 0 ? -R - f * (0.6 + i * 0.4) : R + f * (0.75 + i * 0.4), c = Math.abs(dy) + (s > 0 ? f * 0.7 : 0) + Math.abs(l) * a * 0.8; if (c >= custo) continue; const u = x + l * a, v = y + dy; if (cheio.some(q => Math.abs(q.x - u) < q.a + a + 2 && Math.abs(q.y - v) < q.b + b)) continue; custo = c; melhor = [u, v]; }
      if (!melhor && L.cidade) melhor = [x, y - R - f * 0.6]; if (melhor) { const [u, v] = melhor; cheio.push({ x: u, y: v, a, b }); g.lineWidth = f * 0.32; g.strokeStyle = '#f7eed6ee'; g.strokeText(nome, u, v); g.fillStyle = sabe ? TINTA : '#7a6a55'; g.fillText(nome, u, v); } if (!L.cidade) disco(g, x, y, 5, sabe ? '#c2392b' : '#b9a98c');
    }
    for (const { x, y, d: t } of icones) { if (!t) { sinal(g, 'oficina', x, y, r * 0.95, COR_TIPO.oficina, TINTA); continue; } const s = this.marcado === t; if (s) disco(g, x, y, r * 1.42, '#ffffff'); sinal(g, t.tipo, x, y, s ? r * 1.18 : r, COR_TIPO[t.tipo], claro(COR_TIPO[t.tipo])); const f = this.prefs.feitos[t.id]; if (f) disco(g, x + r * 0.8, y - r * 0.8, r * 0.46, ['', '#c57b41', '#d5dae0', '#ffc81a'][f]); }
    if (p.alvo && !p.alvo.rota) { const [x, y] = this.tela(p.alvo.x, p.alvo.z); g.beginPath(); g.moveTo(x, y); g.lineTo(x - 9, y - 20); g.arc(x, y - 24, 10, Math.PI * 0.86, Math.PI * 0.14); g.closePath(); g.fillStyle = '#2f7bff'; g.fill(); g.lineWidth = 2.5; g.strokeStyle = '#fff'; g.stroke(); disco(g, x, y - 24, 4.5, '#fff', '#fff'); }
    { const c = p.carro, [x, y] = this.tela(c.x, c.z); g.save(); g.translate(x, y); g.rotate(Math.PI - c.h); seta(g, 14); g.restore(); }
  }
}
export { TRABALHOS };
