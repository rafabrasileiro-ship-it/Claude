// Amassados dos carros de futebol. Uma grade de nós envolve a lataria: a pancada empurra os nós da frente dela, cada um puxa os vizinhos
// por molas, e o que passa do que o metal aguenta não volta mais. Quem dirige não sente nada: a direção continua a mesma da partida.
// O desenho entorta a lataria com a mesma conta do mundo aberto (mundo/chapa.js), a partir da textura que `escreve` preenche.

export const NX = 5, NY = 4, NZ = 9, NOS = NX * NY * NZ;     // lados, alturas e fatias de trás para a frente
const PASSO = 1 / 240, W = 64, W2 = W * W, FREIO = 2 * 0.34 * W, PUXA = 0.55 * W2;
const lim = (v, a, b) => v < a ? a : v > b ? b : v, rampa = (v, a, b) => { v = lim((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
/** Número sempre igual para o mesmo nó e a mesma pancada: o replay e os testes repetem o amassado. */
const acaso = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };

/** Grade de um modelo de carro. caixa: [x0, y0, z0, x1, y1, z1] da lataria; rodas: [x, y, z, raio] de um lado, as mesmas do modelo. */
export class Grade {
  constructor(caixa, rodas, chao = 0.35) {
    const f = 0.02, [x0, y0, z0, x1, y1, z1] = caixa; this.o = [x0 - f, y0 - f, z0 - f]; this.d = [(x1 - x0 + 2 * f) / (NX - 1), (y1 - y0 + 2 * f) / (NY - 1), (z1 - z0 + 2 * f) / (NZ - 1)]; this.fim = [x1, y1, z1]; this.ini = [x0, y0, z0]; this.chao = chao;
    const X = this.X = new Float64Array(NOS * 3), M = this.mole = new Float64Array(NOS), T = this.teto = new Float64Array(NOS); let n = 0;
    for (let k = 0; k < NZ; k++) for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++, n++) {
      const x = X[n * 3] = this.o[0] + i * this.d[0], y = X[n * 3 + 1] = this.o[1] + j * this.d[1], z = X[n * 3 + 2] = this.o[2] + k * this.d[2], ponta = rampa(Math.abs(k / (NZ - 1) - 0.5), 0.22, 0.46), alto = rampa(j / (NY - 1), 0.45, 1.0); let q = 0.55 + 0.45 * ponta;
      for (const [wx, wy, wz, r] of rodas) { const d = Math.hypot(y - wy, z - wz); if (Math.abs(x) > wx - 0.45) q = Math.min(q, 0.40 + 0.60 * rampa(d, r * 0.7, r * 1.7)); }      // cubo e suspensão seguram o para-lama
      M[n] = q * (1 - 0.45 * alto); T[n] = 0.14 + 0.26 * ponta * (1 - 0.4 * alto);      // o quanto cada nó cede e até onde ele vai
    }
  }

  /** Os quatro nós que mandam no ponto e o peso de cada um (o pedaço da caixinha em que ele está). Põe em N e W a partir de i. */
  pesos(x, y, z, N, P, i) {
    const { o, d } = this, a = lim((x - o[0]) / d[0], 0, NX - 1.0001), b = lim((y - o[1]) / d[1], 0, NY - 1.0001), c = lim((z - o[2]) / d[2], 0, NZ - 1.0001), ia = a | 0, ib = b | 0, ic = c | 0, u = a - ia, v = b - ib, w = c - ic, n = ia + NX * (ib + NY * ic), A = 1, B = NX, C = NX * NY;
    let p, q, f, g, h; if (u >= v) { if (v >= w) { p = A; q = B; f = u; g = v; h = w; } else if (u >= w) { p = A; q = C; f = u; g = w; h = v; } else { p = C; q = A; f = w; g = u; h = v; } } else if (u >= w) { p = B; q = A; f = v; g = u; h = w; } else if (v >= w) { p = B; q = C; f = v; g = w; h = u; } else { p = C; q = B; f = w; g = v; h = u; }
    N[i] = n; N[i + 1] = n + p; N[i + 2] = n + p + q; N[i + 3] = n + A + B + C; const s1 = Math.round(f * 255), s2 = Math.round(g * 255), s3 = Math.round(h * 255); P[i] = 255 - s1; P[i + 1] = s1 - s2; P[i + 2] = s2 - s3; P[i + 3] = s3;
    if (P[i] === 0) { let m = 1; for (let k = 2; k < 4; k++) if (P[i + k] > P[i + m]) m = k; P[i] = 1; P[i + m]--; }      // o primeiro peso nunca é zero: é ele que diz que o ponto segue a grade
  }
}

export class Amassado {
  /** grade: a do modelo; duro: 1 sem proteção, menos com a blindagem da oficina. */
  constructor(grade, duro = 1) { this.g = grade; this.duro = duro; this.x = new Float64Array(NOS * 3); this.v = new Float64Array(NOS * 3); this.r = new Float64Array(NOS * 3); this.f = new Float64Array(NOS * 3); this.risco = new Float64Array(NOS); this.acordado = false; this.batidas = 0; this.versao = 0; this.resto = 0; this.total = 0; }

  /** Quanto a lataria entra, em metros, para uma pancada g (m/s que o carro sentiu). */
  fundo(g) { return g < 7 ? 0 : Math.min(0.40, 0.021 * Math.pow(g - 7, 0.90)) * this.duro; }

  /** Pancada no ponto (px, py, pz), empurrando para (dx, dy, dz), com força g. largo: meia largura do que bateu. Devolve o quanto amassou. */
  bate(px, py, pz, dx, dy, dz, g, largo = 0.55) {
    const { X, mole, teto } = this.g, { r, v, risco } = this, D = this.fundo(g), b = ++this.batidas, lado = Math.abs(dx) > Math.abs(dz), S = lado ? 0.75 : 1.25, sx = dz, sz = -dx; if (g < 5) return 0;
    for (let n = 0, i = 0; n < NOS; n++, i += 3) {
      const qx = X[i] + r[i] - px, qy = X[i + 1] + r[i + 1] - py, qz = X[i + 2] + r[i + 2] - pz, s = Math.max(0, qx * dx + qy * dy + qz * dz), l = qx * sx + qz * sz, t = s / S; if (t >= 1) continue;
      const perto = Math.exp(-((Math.max(0, Math.abs(l) - largo * 0.45) / 0.42) ** 2) - (qy > 0 ? qy / 0.62 : qy / 0.80) ** 2); if (perto < 0.02) continue; const a = acaso(n, b), c = acaso(n + 0.5, b), sobra = Math.max(0, 1 - Math.hypot(r[i], r[i + 1], r[i + 2]) / teto[n]);
      risco[n] += Math.max(0, 0.62 - risco[n]) * perto * Math.exp(-s * s * 9) * lim((g - 7) / 34, 0, 0.6) * (0.75 + 0.5 * a); if (!D) continue;
      const e = D * perto * mole[n] * sobra * Math.pow(1 - t, 1.15) * (1 + 0.32 * a), dobra = D * perto * mole[n] * sobra * 4 * t * (1 - t);      // o que entra e o que dobra para cima e para os lados no meio do caminho
      const ex = dx * e + sx * Math.sign(l || a) * dobra * (0.16 + 0.16 * c), ey = dy * e + dobra * (0.20 + 0.34 * a), ez = dz * e + sz * Math.sign(l || a) * dobra * (0.16 + 0.16 * c);
      r[i] += ex; r[i + 1] += ey; r[i + 2] += ez; v[i] += ex * W * 0.2; v[i + 1] += ey * W * 0.2; v[i + 2] += ez * W * 0.2;
    }
    if (D) { this.segura(); this.acordado = true; this.total += D; } this.versao++; return D;
  }

  /** Dois nós vizinhos nunca se cruzam nem se afastam demais: a chapa dobra, não vira do avesso. */
  segura() {
    const { r, g } = this, P = [1, NX, NX * NY], L = [NX, NY, NZ];
    for (let volta = 0; volta < 3; volta++) for (let e = 0; e < 3; e++) { const p = P[e], d = g.d[e], a = -0.48 * d, b = 0.30 * d;
      for (let n = 0; n < NOS; n++) { if (((n / p | 0) % L[e]) === L[e] - 1) continue; const i = n * 3 + e, j = (n + p) * 3 + e, s = r[j] - r[i], q = s < a ? (a - s) / 2 : s > b ? (b - s) / 2 : 0; if (q) { r[j] += q; r[i] -= q; } }
      for (let c = 0; c < 3; c++) if (c !== e) for (let n = 0; n < NOS; n++) { if (((n / p | 0) % L[e]) === L[e] - 1) continue; const i = n * 3 + c, j = (n + p) * 3 + c, s = r[j] - r[i], m = 0.55 * d, q = s < -m ? (-m - s) / 2 : s > m ? (m - s) / 2 : 0; if (q) { r[j] += q; r[i] -= q; } } }
  }

  /** Anda o tempo: a chapa vai até onde ficou amassada, passa um pouco, treme e para. */
  passo(dt) {
    if (!this.acordado) return false; this.resto = Math.min(this.resto + dt, 0.05); const { x, v, r, f } = this, A = 3, B = 3 * NX, C = 3 * NX * NY; let forte = 0;
    while (this.resto >= PASSO) {
      this.resto -= PASSO; forte = 0;
      for (let k = 0, n = 0; k < NZ; k++) for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++, n += 3) for (let c = n; c < n + 3; c++) {
        const e = x[c] - r[c]; let s = 0, m = 0; if (i) { s += x[c - A] - r[c - A]; m++; } if (i < NX - 1) { s += x[c + A] - r[c + A]; m++; } if (j) { s += x[c - B] - r[c - B]; m++; } if (j < NY - 1) { s += x[c + B] - r[c + B]; m++; } if (k) { s += x[c - C] - r[c - C]; m++; } if (k < NZ - 1) { s += x[c + C] - r[c + C]; m++; }
        f[c] = -W2 * e + PUXA * (s / m - e) - FREIO * v[c];
      }
      for (let c = 0; c < NOS * 3; c++) { v[c] += f[c] * PASSO; x[c] += v[c] * PASSO; const e = Math.abs(x[c] - r[c]) * W + Math.abs(v[c]); if (e > forte) forte = e; }
    }
    if (forte && forte < 0.06) { x.set(r); v.fill(0); this.acordado = false; } this.versao++; return true;
  }

  /** Quanto o carro está estragado, de 0 (novo) a 1. */
  get dano() { const { r } = this; let s = 0; for (let i = 0; i < r.length; i += 3) s += Math.hypot(r[i], r[i + 1], r[i + 2]); return Math.min(1, s / NOS / 0.09); }

  /** Preenche a textura dos nós (ver SEGUE em mundo/chapa.js): por nó, três linhas da matriz e uma do estrago. */
  escreve(d) {
    const { x, r, risco, g } = this, { X } = g, P = [1, NX, NX * NY], L = [NX, NY, NZ];
    for (let n = 0; n < NOS; n++) {
      const i = n * 3, o = n * 16; let dobra = 0, longe = 0;
      for (let e = 0; e < 3; e++) {
        const p = P[e], k = (n / p | 0) % L[e], a = k ? n - p : n, b = k < L[e] - 1 ? n + p : n, h = 1 / (g.d[e] * (b === a ? 1 : (b - a) / p));
        for (let c = 0; c < 3; c++) { const s = (x[b * 3 + c] - x[a * 3 + c]) * h; d[o + c * 4 + e] = s; dobra += Math.abs(r[b * 3 + c] - r[a * 3 + c]) * h; } longe = Math.max(longe, Math.hypot(r[a * 3], r[a * 3 + 1], r[a * 3 + 2]), Math.hypot(r[b * 3], r[b * 3 + 1], r[b * 3 + 2]));
      }
      for (let c = 0; c < 3; c++) d[o + c * 4 + 3] = x[i + c] - d[o + c * 4] * X[i] - d[o + c * 4 + 1] * X[i + 1] - d[o + c * 4 + 2] * X[i + 2];
      d[o + 12] = 1 - Math.exp(-Math.max(0, dobra - 0.05) * 2.2); d[o + 13] = risco[n]; d[o + 14] = longe < 0.015 ? 0 : Math.min(0.42, longe * 1.15); d[o + 15] = 0;
    }
  }
  zera() { for (const a of [this.x, this.v, this.r, this.risco]) a.fill(0); this.acordado = false; this.batidas = this.total = 0; this.versao++; }
}
