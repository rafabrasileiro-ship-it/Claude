// O chão do mundo aberto: altura, inclinação e tipo de piso em qualquer ponto, e tudo o que é sólido. Sem nada de desenho: também roda nos testes.
import { medida } from './pacote.js';

export const LADO = 3200, MEIO = 1600, N = 1025, PASSO = 3.125;
/** Tipos de piso: aderência e o quanto segura o carro ficam em dirige.js. */
export const PISO = { asfalto: 0, pedra: 1, cascalho: 2, capim: 3, terra: 4, rocha: 5, areia: 6, madeira: 7, po: 8 };
const CASA = 12.5, NC = 256;                              // malha de busca das estradas e dos sólidos
const OMBRO = 1.3;                                        // faixa em que a pista desce até o terreno

/** Índice por quadrados do mapa: junta(i, x0, z0, x1, z1) guarda o item i em todos os quadrados que ele toca. */
class Malha {
  constructor() { this.pares = []; }
  junta(i, x0, z0, x1, z1) { const a = Math.max(0, Math.floor((x0 + MEIO) / CASA)), b = Math.min(NC - 1, Math.floor((x1 + MEIO) / CASA)), c = Math.max(0, Math.floor((z0 + MEIO) / CASA)), d = Math.min(NC - 1, Math.floor((z1 + MEIO) / CASA)); for (let z = c; z <= d; z++) for (let x = a; x <= b; x++) this.pares.push(z * NC + x, i); }
  fecha() { const P = this.pares, ini = this.ini = new Uint32Array(NC * NC + 1); for (let k = 0; k < P.length; k += 2) ini[P[k] + 1]++; for (let i = 0; i < NC * NC; i++) ini[i + 1] += ini[i]; const vez = ini.slice(), l = this.lista = new Uint32Array(P.length / 2); for (let k = 0; k < P.length; k += 2) l[vez[P[k]]++] = P[k + 1]; this.pares = null; return this; }
  casa(x, z) { const a = Math.floor((x + MEIO) / CASA), b = Math.floor((z + MEIO) / CASA); return a < 0 || b < 0 || a >= NC || b >= NC ? -1 : b * NC + a; }
}

export class Chao {
  /** relevo, estradas: pacotes; cidades: { nome: pacote }; lugares: o .json dos nomes. */
  constructor({ relevo, estradas, cidades, lugares }) {
    this.H = medida(relevo.v.h); this.mistura = null; this.lugares = lugares; this.agua = null;
    // estradas, na ordem de importância: nos cruzamentos vale a primeira
    const P = medida(estradas.v.p), Y = medida(estradas.v.y), m = new Malha(); this.P = P; this.Y = Y; this.E = []; let o = 0; this.donoSeg = new Uint16Array(P.length / 2); this.sai = { y: 0, nx: 0, ny: 1, nz: 0, piso: 3, estrada: -1, lado: 0, seg: -1 };
    estradas.extra.e.forEach((e, r) => {
      const k = { nome: e.n, hw: e.hw, tipo: e.t, fecha: !!e.f, cidade: e.c || null, o, q: e.q }; this.E.push(k); const n = e.f ? e.q : e.q - 1;
      for (let i = 0; i < e.q; i++) this.donoSeg[o + i] = r;
      if (!e.c) for (let i = 0; i < n; i++) { const a = (o + i) * 2, b = (o + (i + 1) % e.q) * 2, f = e.hw + OMBRO + 0.3; m.junta(o + i, Math.min(P[a], P[b]) - f, Math.min(P[a + 1], P[b + 1]) - f, Math.max(P[a], P[b]) + f, Math.max(P[a + 1], P[b + 1]) + f); }
      o += e.q;
    });
    this.malhaE = m.fecha();
    // cidades: superfície lisa das ruas e mapa de rua (1) e calçada (2)
    this.C = []; this.S = []; const s = this.S;           // sólidos: [x, z, ux, uz, meio comprimento, meia largura, base, topo] ou, redondos, [x, z, raio, 0, 0, 0, base, topo, 'c']
    for (const nome in cidades) {
      const { v, extra } = cidades[nome]; if (v.t) { const [x0, z0, d, w, h] = extra.piso; this.C.push({ nome, x0, z0, d, w, h, x1: x0 + w * d, z1: z0 + h * d, piso: Uint8Array.from(v.piso.a), t: medida(v.t), tw: v.t.c, i0: extra.t[0], j0: extra.t[1] }); }
      const b = v.b.a, e = v.b.e, a = v.ba.a; for (let i = 0; i < v.b.q; i++) { const g = a[i] * v.ba.e; s.push([b[i * 6] * e, b[i * 6 + 1] * e, Math.cos(g), Math.sin(g), b[i * 6 + 2] * e, b[i * 6 + 3] * e, b[i * 6 + 4] * e, b[i * 6 + 5] * e]); }
    }
    if (lugares.pier) { const [x, z0, z1, y] = lugares.pier; s.push([x, (z0 + z1) / 2, 0, 1, (z1 - z0) / 2 + 1, 1.95, y - 0.5, y]); this.pier = s.length - 1; }
    this.arruma();
  }

  /** Tronco, poste ou pilar: um sólido redondo. Depois de acrescentar, chamar arruma(). */
  redondo(x, z, raio, base, topo) { this.S.push([x, z, raio, 0, 0, 0, base, topo, 'c']); }
  /** Refaz a busca dos sólidos (depois de acrescentar algum). */
  arruma() { const m = new Malha(); this.S.forEach(([x, z, ux, uz, a, b], i) => { const rx = Math.abs(ux) * a + Math.abs(uz) * b, rz = Math.abs(uz) * a + Math.abs(ux) * b; m.junta(i, x - rx, z - rz, x + rx, z + rz); }); this.malhaS = m.fecha(); }

  /** Altura do terreno, nos mesmos triângulos do desenho. g (opcional) recebe a inclinação [dy/dx, dy/dz]. */
  terra(x, z, g) {
    const u = Math.min(N - 1.0001, Math.max(0, (x + MEIO) / PASSO)), v = Math.min(N - 1.0001, Math.max(0, (z + MEIO) / PASSO)), j = u | 0, i = v | 0, a = u - j, b = v - i, k = i * N + j, H = this.H, h1 = H[k + 1], h2 = H[k + N];
    if (a + b < 1) { const h0 = H[k], p = h1 - h0, q = h2 - h0; if (g) { g[0] = p / PASSO; g[1] = q / PASSO; } return h0 + p * a + q * b; }
    const h3 = H[k + N + 1], p = h3 - h2, q = h3 - h1; if (g) { g[0] = p / PASSO; g[1] = q / PASSO; } return h3 - p * (1 - a) - q * (1 - b);
  }

  cidade(x, z) { for (const c of this.C) if (x > c.x0 && z > c.z0 && x < c.x1 && z < c.z1) return c; return null; }
  /** Piso da cidade em (x, z): quanto é calçado (0 a 1), quanto é calçada alta, altura e inclinação. */
  rua(c, x, z, s) {
    const u = Math.max(0, Math.min(c.w - 1.001, (x - c.x0) / c.d - 0.5)), v = Math.max(0, Math.min(c.h - 1.001, (z - c.z0) / c.d - 0.5)), i = v | 0, j = u | 0, a = u - j, b = v - i, P = c.piso, k = i * c.w + j, w0 = (1 - a) * (1 - b), w1 = a * (1 - b), w2 = (1 - a) * b, w3 = a * b, p0 = P[k], p1 = P[k + 1], p2 = P[k + c.w], p3 = P[k + c.w + 1];
    s.k = (p0 ? w0 : 0) + (p1 ? w1 : 0) + (p2 ? w2 : 0) + (p3 ? w3 : 0); if (!s.k) return s; s.alta = ((p0 === 2 ? w0 : 0) + (p1 === 2 ? w1 : 0) + (p2 === 2 ? w2 : 0) + (p3 === 2 ? w3 : 0)) / s.k;
    const U = (x + MEIO) / PASSO - c.j0, V = (z + MEIO) / PASSO - c.i0, J = U | 0, I = V | 0, A = U - J, B = V - I, q = I * c.tw + J, T = c.t, a0 = T[q], a1 = T[q + 1], a2 = T[q + c.tw], a3 = T[q + c.tw + 1];
    s.y = (a0 * (1 - A) + a1 * A) * (1 - B) + (a2 * (1 - A) + a3 * A) * B + 0.12 * s.alta; s.gx = ((a1 - a0) * (1 - B) + (a3 - a2) * B) / PASSO; s.gz = ((a2 - a0) * (1 - A) + (a3 - a1) * A) / PASSO; return s;
  }

  /**
   * O chão embaixo do ponto (x, z) para quem está na altura y (embaixo de uma ponte vale o terreno; em cima dela, a pista).
   * Devolve sempre o mesmo objeto: { y, nx, ny, nz, piso, estrada, lado (metros do eixo), seg }.
   */
  acha(x, z, y = 1e9) {
    const s = this.sai, g = G; let h = this.terra(x, z, g), gx = g[0], gz = g[1], piso = this.pisoTerra(x, z); s.estrada = -1; s.seg = -1; s.lado = 0;
    const c = this.cidade(x, z); let kc = 0; if (c) { const r = this.rua(c, x, z, R); kc = r.k; }
    if (kc < 0.75) {
      const k = this.malhaE.casa(x, z);
      if (k >= 0) {
        const { ini, lista } = this.malhaE, P = this.P, Y = this.Y; let dono = -1, d = 1e9, bs = 0, bt = 0, bl = 0, feito = false, mt = 2, my = 0, mgx = 0, mgz = 0, mpiso = 0, me = -1, ml = 0, mk = -1;
        const fecha = () => {
          if (dono < 0) return; const e = this.E[dono], n = bs, i = n * 2, j = (n + 1 - e.o < e.q ? n + 1 : e.o) * 2, ex = P[j] - P[i], ez = P[j + 1] - P[i + 1], L = Math.hypot(ex, ez) || 1, tx = ex / L, tz = ez / L, q = Math.max(-1, Math.min(1, bl / e.hw)), o = q < 0 ? 0 : 2, a = n * 4, b = j * 2, m0 = Y[a + 1], m1 = Y[b + 1], e0 = Y[a + o], e1 = Y[b + o], f = Math.abs(q), y0 = m0 + (e0 - m0) * f, y1 = m1 + (e1 - m1) * f, yy = y0 + (y1 - y0) * bt, ponte = Y[a + 3] > 0 || Y[b + 3] > 0;
          if (ponte && y < yy - 1.6) return; const fora = Math.abs(d) - e.hw, t = ponte ? (fora < 0.7 ? 0 : 2) : Math.max(0, fora / OMBRO); if (t >= 1 || t >= mt) return;
          const ao = (y1 - y0) / L, ca = q < 0 ? (m0 + (m1 - m0) * bt - (e0 + (e1 - e0) * bt)) / e.hw : ((e0 + (e1 - e0) * bt) - (m0 + (m1 - m0) * bt)) / e.hw; mt = t; my = yy; mgx = tx * ao - tz * ca; mgz = tz * ao + tx * ca; mpiso = e.tipo === 2 ? 2 : 0; me = dono; ml = bl; mk = n; if (t === 0) feito = true;
        };
        for (let q = ini[k]; q < ini[k + 1] && !feito; q++) {
          const n = lista[q], r = this.donoSeg[n]; if (r !== dono) { fecha(); if (feito) break; dono = r; d = 1e9; }
          const e = this.E[r], i = n * 2, j = (n + 1 - e.o < e.q ? n + 1 : e.o) * 2, x0 = P[i], z0 = P[i + 1], ex = P[j] - x0, ez = P[j + 1] - z0, L2 = ex * ex + ez * ez || 1, t = Math.max(0, Math.min(1, ((x - x0) * ex + (z - z0) * ez) / L2)), dx = x - x0 - ex * t, dz = z - z0 - ez * t, w = Math.hypot(dx, dz);
          if (w < d) { d = w; bs = n; bt = t; bl = w * ((z - z0) * ex - (x - x0) * ez < 0 ? -1 : 1); }
        }
        if (!feito) fecha();
        if (me >= 0) { const t = mt * mt * (3 - 2 * mt); h = my + (h - my) * t; gx = mgx + (gx - mgx) * t; gz = mgz + (gz - mgz) * t; if (mt < 0.5) piso = mpiso; s.estrada = me; s.lado = ml; s.seg = mk; }
      }
    }
    if (kc > 0.25) { const t0 = Math.min(1, (kc - 0.25) * 2), t = t0 * t0 * (3 - 2 * t0); h += (R.y - h) * t; gx += (R.gx - gx) * t; gz += (R.gz - gz) * t; if (t > 0.5) piso = 1; }
    // em cima de alguma coisa sólida (molhe, píer, muro, telhado)
    const ks = this.malhaS.casa(x, z);
    if (ks >= 0) { const { ini, lista } = this.malhaS; for (let q = ini[ks]; q < ini[ks + 1]; q++) { const b = this.S[lista[q]], top = b[7]; if (b.length > 8 || top <= h || top > y + 0.42) continue; const dx = x - b[0], dz = z - b[1]; if (Math.abs(dx * b[2] + dz * b[3]) > b[4] || Math.abs(dz * b[2] - dx * b[3]) > b[5]) continue; h = top; gx = gz = 0; piso = lista[q] === this.pier ? 7 : 1; s.estrada = -1; } }
    const L = 1 / Math.sqrt(1 + gx * gx + gz * gz); s.y = h; s.nx = -gx * L; s.ny = L; s.nz = -gz * L; s.piso = piso; return s;
  }
  altura(x, z, y) { return this.acha(x, z, y).y; }

  /** Tipo do terreno fora das estradas, pela mistura pintada (terra, rocha, areia; o resto é capim). */
  pisoTerra(x, z) {
    const q = this.lugares && this.lugares.pontos && this.lugares.pontos.pedreira; if (q && (x - q[0]) ** 2 + (z - q[1] + 15) ** 2 < 3400) return 8;   // pó branco da pedreira
    const m = this.mistura; if (!m) return 3; const n = m.lado, j = Math.max(0, Math.min(n - 1, ((x + MEIO) / LADO * n) | 0)), i = Math.max(0, Math.min(n - 1, ((z + MEIO) / LADO * n) | 0)), k = (i * n + j) * m.c, a = m.a; return a[k + 2] > 110 ? 6 : a[k + 1] > 110 ? 5 : a[k] > 120 ? 4 : 3;
  }

  /** Passa por todos os sólidos perto de (x, z). */
  solidos(x, z, r, faz) {
    const { ini, lista } = this.malhaS, a = Math.max(0, Math.floor((x - r + MEIO) / CASA)), b = Math.min(NC - 1, Math.floor((x + r + MEIO) / CASA)), c = Math.max(0, Math.floor((z - r + MEIO) / CASA)), d = Math.min(NC - 1, Math.floor((z + r + MEIO) / CASA)); const vez = this.vez = (this.vez || 0) + 1, v = this.visto || (this.visto = new Uint32Array(this.S.length + 4096));
    for (let i = c; i <= d; i++) for (let j = a; j <= b; j++) { const k = i * NC + j; for (let q = ini[k]; q < ini[k + 1]; q++) { const n = lista[q]; if (v[n] === vez) continue; v[n] = vez; faz(this.S[n], n); } }
  }

  /** Estrada mais perto de (x, z), entre todas: { e, seg (dentro dela), t, d, x, z, y, tx, tz }. filtro(estrada) escolhe quais valem. */
  perto(x, z, filtro) {
    let m = 1e18, r = null; const P = this.P;
    for (const e of this.E) {
      if (filtro && !filtro(e)) continue; const n = e.fecha ? e.q : e.q - 1;
      for (let i = 0; i < n; i++) { const a = (e.o + i) * 2, b = (e.o + (i + 1) % e.q) * 2, x0 = P[a], z0 = P[a + 1], ex = P[b] - x0, ez = P[b + 1] - z0, t = Math.max(0, Math.min(1, ((x - x0) * ex + (z - z0) * ez) / (ex * ex + ez * ez || 1))), dx = x - x0 - ex * t, dz = z - z0 - ez * t, d = dx * dx + dz * dz; if (d < m) { m = d; r = r || {}; r.e = e; r.seg = i; r.t = t; r.x = x0 + ex * t; r.z = z0 + ez * t; const L = Math.hypot(ex, ez) || 1; r.tx = ex / L; r.tz = ez / L; r.y = this.Y[(e.o + i) * 4 + 1] * (1 - t) + this.Y[(e.o + (i + 1) % e.q) * 4 + 1] * t; } }
    }
    if (r) r.d = Math.sqrt(m); return r;
  }
}
const G = [0, 0], R = { k: 0, alta: 0, y: 0, gx: 0, gz: 0 };
