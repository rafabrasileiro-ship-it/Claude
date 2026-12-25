// A rede de estradas: onde elas se encontram, o caminho mais rápido entre dois pontos e o motorista automático que sabe segui-lo.
// Sem nada de desenho: também roda nos testes.
const lim = (v, a, b) => v < a ? a : v > b ? b : v, giro = a => { a = (a + Math.PI) % (2 * Math.PI); return a < 0 ? a + Math.PI : a - Math.PI; };
/** Velocidade de passeio (m/s) por tipo: estatal, provinciale, estrada branca, rua calçada. */
export const RITMO = [22, 17, 12, 8.5];
const TOCA = 6.5, CASA = 8;

export class Rotas {
  constructor(chao) {
    this.chao = chao; const { E, P, Y } = chao, n = P.length / 2, dono = chao.donoSeg, mapa = new Map(), cel = (x, z) => (Math.floor(x / CASA) + 4096) * 8192 + Math.floor(z / CASA) + 4096;
    for (let k = 0; k < n; k++) { const c = cel(P[k * 2], P[k * 2 + 1]); let l = mapa.get(c); if (!l) mapa.set(c, l = []); l.push(k); }
    // encontros: para cada par de estradas, os trechos em que uma chega perto da outra
    const pares = new Map();
    for (let k = 0; k < n; k++) { const x = P[k * 2], z = P[k * 2 + 1], a = dono[k]; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const l = mapa.get(cel(x + i * CASA, z + j * CASA)); if (l) for (const q of l) { const b = dono[q]; if (b <= a) continue; const d = Math.hypot(P[q * 2] - x, P[q * 2 + 1] - z); if (d > TOCA || Math.abs(Y[q * 4 + 1] - Y[k * 4 + 1]) > 2.5) continue; const c = a * 1000 + b; let p = pares.get(c); if (!p) pares.set(c, p = []); p.push([k, q, d]); } } }
    const cortes = E.map(() => new Map()), nos = this.nos = [];
    const no = (x, z, y) => { for (const q of nos) if (Math.hypot(q.x - x, q.z - z) < 9 && Math.abs(q.y - y) < 3) return q; const q = { i: nos.length, x, z, y, l: [] }; nos.push(q); return q; };
    for (const p of pares.values()) { p.sort((a, b) => a[0] - b[0] || a[2] - b[2]); let ini = 0; for (let i = 1; i <= p.length; i++) if (i === p.length || p[i][0] - p[i - 1][0] > 6) { let m = p[ini]; for (let j = ini; j < i; j++) if (p[j][2] < m[2]) m = p[j]; ini = i; const [k, q] = m, w = no(P[k * 2], P[k * 2 + 1], Y[k * 4 + 1]); cortes[dono[k]].set(k - E[dono[k]].o, w); cortes[dono[q]].set(q - E[dono[q]].o, w); } }
    E.forEach((e, r) => { if (e.fecha) { if (!cortes[r].size) cortes[r].set(0, no(P[e.o * 2], P[e.o * 2 + 1], Y[e.o * 4 + 1])); return; } for (const i of [0, e.q - 1]) { let perto = false; for (const k of cortes[r].keys()) if (Math.abs(k - i) < 4) perto = true; if (!perto) cortes[r].set(i, no(P[(e.o + i) * 2], P[(e.o + i) * 2 + 1], Y[(e.o + i) * 4 + 1])); } });
    // trechos entre dois encontros seguidos
    this.trechos = []; this.dePonto = new Int32Array(n).fill(-1);
    E.forEach((e, r) => {
      const c = [...cortes[r]].sort((a, b) => a[0] - b[0]), m = c.length, pega = (i, j, a, b) => { if (a === b && j - i < 6) return; const pts = []; let L = 0; for (let k = i; k <= j; k++) { const q = e.o + k % e.q; if (k > i) { const w = pts[pts.length - 1]; L += Math.hypot(P[q * 2] - P[w * 2], P[q * 2 + 1] - P[w * 2 + 1]); } pts.push(q); if (k < j || !e.fecha) this.dePonto[q] = this.trechos.length; } const t = { i: this.trechos.length, e, pts, L, a, b, custo: L / RITMO[e.tipo] + 1.5 }; this.trechos.push(t); a.l.push([t, 1]); b.l.push([t, -1]); };
      for (let i = 0; i + 1 < m; i++) pega(c[i][0], c[i + 1][0], c[i][1], c[i + 1][1]); if (e.fecha) pega(c[m - 1][0], c[0][0] + e.q, c[m - 1][1], c[0][1]);
    });
  }

  /** Ponto da rede mais perto de (x, z): { t: trecho, k: posição na lista de pontos, d }. filtro(trecho) escolhe quais valem. */
  perto(x, z, filtro) { const P = this.chao.P; let m = 1e18, r = null; for (const t of this.trechos) { if (filtro && !filtro(t)) continue; for (let k = 0; k < t.pts.length; k++) { const q = t.pts[k] * 2, dx = P[q] - x, dz = P[q + 1] - z, d = dx * dx + dz * dz; if (d < m) { m = d; r = r || {}; r.t = t; r.k = k; } } } if (r) r.d = Math.sqrt(m); return r; }

  /** Caminho mais rápido de um ponto a outro: índices de pontos da estrada, na ordem. foge(no) soma um castigo ao passar por um encontro. */
  caminho(x0, z0, x1, z1, foge) {
    const a = this.perto(x0, z0), b = this.perto(x1, z1); if (!a || !b) return [];
    if (a.t === b.t && Math.abs(a.k - b.k) * 4 < a.t.L * 0.6 + 40) { const s = a.k < b.k ? 1 : -1, l = []; for (let k = a.k; k !== b.k + s; k += s) l.push(a.t.pts[k]); return l; }
    const N = this.nos.length, D = new Float64Array(N).fill(1e18), de = new Array(N).fill(null), feito = new Uint8Array(N), v = RITMO[a.t.e.tipo], w = RITMO[b.t.e.tipo], ka = a.k / (a.t.pts.length - 1), kb = b.k / (b.t.pts.length - 1);
    D[a.t.a.i] = ka * a.t.L / v; de[a.t.a.i] = [a.t, -1, -1]; { const q = (1 - ka) * a.t.L / v; if (q < D[a.t.b.i]) { D[a.t.b.i] = q; de[a.t.b.i] = [a.t, 1, -1]; } }
    for (;;) { let u = -1, m = 1e17; for (let i = 0; i < N; i++) if (!feito[i] && D[i] < m) { m = D[i]; u = i; } if (u < 0) break; feito[u] = 1; for (const [t, s] of this.nos[u].l) { const o = s > 0 ? t.b : t.a, d = m + t.custo + (foge ? foge(o) : 0); if (d < D[o.i]) { D[o.i] = d; de[o.i] = [t, s, u]; } } }
    const fa = D[b.t.a.i] + kb * b.t.L / w, fb = D[b.t.b.i] + (1 - kb) * b.t.L / w; let u = fa < fb ? b.t.a.i : b.t.b.i; const partes = [];
    { const l = []; if (fa < fb) for (let k = 0; k <= b.k; k++) l.push(b.t.pts[k]); else for (let k = b.t.pts.length - 1; k >= b.k; k--) l.push(b.t.pts[k]); partes.push(l); }
    for (let n = 0; n < 400; n++) { const q = de[u]; if (!q) break; const [t, s, antes] = q, l = []; if (antes === -1) { if (s < 0) for (let k = a.k; k >= 0; k--) l.push(t.pts[k]); else for (let k = a.k; k < t.pts.length; k++) l.push(t.pts[k]); partes.push(l); break; } if (s > 0) for (let k = 0; k < t.pts.length; k++) l.push(t.pts[k]); else for (let k = t.pts.length - 1; k >= 0; k--) l.push(t.pts[k]); partes.push(l); u = antes; }
    return partes.reverse().flat();
  }

  /** Comprimento (m) de uma lista de pontos. */
  mede(l) { const P = this.chao.P; let L = 0; for (let i = 1; i < l.length; i++) L += Math.hypot(P[l[i] * 2] - P[l[i - 1] * 2], P[l[i] * 2 + 1] - P[l[i - 1] * 2 + 1]); return L; }

  /** Linha para seguir, a partir dos pontos: [x, z, y, velocidade segura]. faixa: metros à direita do eixo (fração da meia pista se < 1). aperto: aceleração lateral aceita (m/s²). */
  linha(l, { faixa = 0.45, aperto = 4.2, teto = 40, freia = 3.6, corta = 0, fecha = false } = {}) {
    const { P, Y, E, donoSeg } = this.chao, n = l.length, r = []; for (let i = 0; i < n; i++) { const k = l[i]; if (r.length && Math.hypot(P[k * 2] - r[r.length - 1][0], P[k * 2 + 1] - r[r.length - 1][1]) < 1.2) continue; const e = E[donoSeg[k]]; r.push([P[k * 2], P[k * 2 + 1], Y[k * 4 + 1], 0, e.hw, e.tipo]); }
    const m = r.length; if (m < 3) return r.map(q => [q[0], q[1], q[2], 5]);
    const at = i => fecha ? r[(i + m) % m] : r[lim(i, 0, m - 1)], q = r.map((p, i) => { const a = at(i - 1), b = at(i + 1), L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, f = Math.min(faixa < 1 ? p[4] * faixa : faixa, Math.max(0, p[4] - 1.0)); return [p[0] - (b[1] - a[1]) / L * f, p[1] + (b[0] - a[0]) / L * f, p[2], 0, p[5]]; });
    for (let v = 0; v < 2 + corta; v++) { const c = q.map(p => [p[0], p[1]]); for (let i = fecha ? 0 : 1; i < (fecha ? m : m - 1); i++) { const a = c[(i - 1 + m) % m], b = c[i], d = c[(i + 1) % m]; q[i][0] = b[0] * 0.5 + (a[0] + d[0]) * 0.25; q[i][1] = b[1] * 0.5 + (a[1] + d[1]) * 0.25; } }
    const ap = [1, 1, 0.66, 0.86]; for (let i = 0; i < m; i++) { const a = fecha ? q[(i - 2 + m) % m] : q[Math.max(0, i - 2)], b = q[i], d = fecha ? q[(i + 2) % m] : q[Math.min(m - 1, i + 2)], l1 = Math.hypot(b[0] - a[0], b[1] - a[1]), l2 = Math.hypot(d[0] - b[0], d[1] - b[1]), g = l1 > 0.5 && l2 > 0.5 ? Math.abs(giro(Math.atan2(d[0] - b[0], d[1] - b[1]) - Math.atan2(b[0] - a[0], b[1] - a[1]))) / ((l1 + l2) / 2) : 0; b[3] = Math.min(teto, Math.sqrt(aperto * ap[b[4]] / Math.max(g, 0.0008))); }
    for (let v = 0; v < (fecha ? 2 : 1); v++) for (let i = fecha ? m - 1 : m - 2; i >= 0; i--) { const d = q[(i + 1) % m]; q[i][3] = Math.min(q[i][3], Math.sqrt(d[3] * d[3] + 2 * freia * Math.hypot(d[0] - q[i][0], d[1] - q[i][1]))); }
    return q;
  }
}

/** Dirige um Carro (dirige.js) por uma linha de rotas.js. */
export class Piloto {
  constructor(carro, linha, { fecha = false, garra = 1 } = {}) { this.c = carro; this.garra = garra; this.poe(linha, fecha); this.travado = 0; this.re = 0; this.fim = false; this.voltas = 0; }
  poe(linha, fecha = false) { this.l = linha; this.fecha = fecha; this.i = 0; this.fim = false; this.voltas = 0; }
  /** Acha o ponto da linha mais perto do carro, olhando só em volta de onde estava (ou na linha toda). */
  acha(tudo = false) { const l = this.l, n = l.length, c = this.c; let m = 1e9, r = this.i; for (let k = tudo ? 0 : -3; k < (tudo ? n : 12); k++) { let j = tudo ? k : this.i + k; if (this.fecha) j = (j + n) % n; else if (j < 0 || j >= n) continue; const d = Math.hypot(l[j][0] - c.x, l[j][1] - c.z); if (d < m) { m = d; r = j; } } if (this.fecha && r < this.i - n / 2) this.voltas++; this.i = r; this.fora = m; return r; }
  /** Comanda os pedais e o volante. limite: velocidade máxima agora (m/s). */
  passo(dt, limite = 99) {
    const c = this.c, l = this.l, n = l.length; if (n < 2) { c.com.gas = 0; c.com.freio = 1; return; } this.acha(); const v = Math.max(0, c.vf), alvo = Math.max(5.5, v * 0.50 + 2); let j = this.i, d = 0; while (d < alvo) { let k = j + 1; if (k >= n) { if (!this.fecha) break; k = 0; } d += Math.hypot(l[k][0] - l[j][0], l[k][1] - l[j][1]); j = k; if (j === this.i) break; }
    if (!this.fecha && this.i >= n - 2) this.fim = true; const p = l[j], q = l[Math.min(n - 1, this.i + 1)], h = c.h, erro = giro(Math.atan2(p[0] - c.x, p[1] - c.z) - h); let vq = Math.min(limite, Math.min(l[this.i][3], q[3]) * this.garra);
    if (this.fora > 9) vq = Math.min(vq, 11); if (Math.abs(erro) > 1.2) vq = Math.min(vq, 5);
    if (this.re > 0) { this.re -= dt; c.com.dir = lim(erro * 2, -1, 1); c.com.gas = 0; c.com.freio = 0.9; c.com.mao = 0; if (this.re <= 0) this.travado = 0; return; }
    c.com.dir = lim(-erro * 2.3 / (1 + v * 0.012), -1, 1); const dv = vq - v; c.com.gas = dv > 0.3 ? lim(0.35 + dv * 0.35, 0, 1) : 0; c.com.freio = dv < -1.0 ? lim(-dv * 0.22, 0.15, 1) : 0; c.com.mao = 0;
    if (Math.abs(c.vf) < 1.0 && vq > 2 && c.noChao > 1) { this.travado += dt; if (this.travado > 1.6) { this.re = 1.5; } } else this.travado = Math.max(0, this.travado - dt * 2);
  }
}
