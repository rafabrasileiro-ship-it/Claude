// Máscara em alta definição para FOTO PARADA (puro, testado em Node). Ao vivo o modelo lê o quadro inteiro uma vez (grade 32x32);
// numa foto dá tempo de ler mais: o quadro inteiro, o quadro espelhado e 4 recortes ampliados. As probabilidades são somadas numa
// grade de 256x256 e a borda é ajustada à imagem com um filtro guiado colorido em 512x512 (a tinta "encosta" no batente e no móvel).
import { GRID, NUM_CLASSES, SURFACE_CLASS, HAZARD_CLASSES, OBS_DEFAULTS } from './surfaces.js';

export const STILL_SIZE = 512;                 // lado da máscara final
export const FUSE_SIZE = 256;                  // lado da grade onde as leituras são somadas
export const TILE = 0.6;                       // cada recorte cobre 60% da largura e da altura (sobra sobreposição no meio)
export const TILE_WEIGHT = 2;                  // no miolo, um recorte (que vê mais detalhe) vale por duas leituras do quadro inteiro
export const SURFACES = ['wall', 'ceiling', 'floor'];

const off = 1 - TILE;
/** As leituras do modelo: retângulo do quadro (0..1) e se a imagem vai espelhada. */
export const VIEWS = Object.freeze([
  { x: 0, y: 0, w: 1, h: 1 }, { x: 0, y: 0, w: 1, h: 1, flip: true },
  { x: 0, y: 0, w: TILE, h: TILE }, { x: off, y: 0, w: TILE, h: TILE }, { x: 0, y: off, w: TILE, h: TILE }, { x: off, y: off, w: TILE, h: TILE },
]);

const smooth = (a, b, x) => { const t = x <= a ? 0 : x >= b ? 1 : (x - a) / (b - a); return t * t * (3 - 2 * t); };

/** Índices e pesos da interpolação bilinear de `n` amostras (centros) sobre `src` células. */
function axis(n, src) {
  const i0 = new Int32Array(n), i1 = new Int32Array(n), w = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const s = Math.min(src - 1, Math.max(0, ((i + 0.5) * src) / n - 0.5)), f = Math.floor(s);
    i0[i] = f; i1[i] = Math.min(src - 1, f + 1); w[i] = s - f;
  }
  return { i0, i1, w };
}

/** Soma as leituras do modelo (uma por item de VIEWS) por superfície, mais o veto dos objetos. */
export class StillFusion {
  constructor(size = FUSE_SIZE) {
    this.size = size;
    const n = size * size;
    this.p = { wall: new Float32Array(n), ceiling: new Float32Array(n), floor: new Float32Array(n) };
    this.hazard = new Float32Array(n);
    this.weight = new Float32Array(n);
  }

  /** @param probs Float32Array 32*32*32 (célula-major); @param view item de VIEWS */
  add(probs, view) {
    const R = this.size, G = GRID * GRID;
    const cells = SURFACES.map(() => new Float32Array(G)), hz = new Float32Array(G);
    for (let c = 0; c < G; c++) {
      const x = c % GRID, o = (view.flip ? c - x + (GRID - 1 - x) : c) * NUM_CLASSES;
      SURFACES.forEach((s, k) => { cells[k][c] = probs[o + SURFACE_CLASS[s]]; });
      let h = 0;
      for (const k of HAZARD_CLASSES) if (probs[o + k] > h) h = probs[o + k];
      hz[c] = h;
    }
    const nx = Math.round(view.w * R), ny = Math.round(view.h * R), ox = Math.round(view.x * R), oy = Math.round(view.y * R);
    const ax = axis(nx, GRID), ay = axis(ny, GRID), tile = view.w < 1;
    const feather = (i, n) => (tile ? Math.min(1, Math.max(0.02, Math.min(i + 0.5, n - i - 0.5) / (0.2 * n))) : 1);   // recorte some aos poucos nas próprias bordas
    const [pw, pc, pf] = SURFACES.map((s) => this.p[s]), [cw, cc, cf] = cells;
    for (let y = 0; y < ny; y++) {
      const ra = ay.i0[y] * GRID, rb = ay.i1[y] * GRID, v = ay.w[y], fy = feather(y, ny) * (tile ? TILE_WEIGHT : 1);
      for (let x = 0; x < nx; x++) {
        const a = ax.i0[x], b = ax.i1[x], u = ax.w[x], w = fy * feather(x, nx);
        const w00 = (1 - u) * (1 - v) * w, w10 = u * (1 - v) * w, w01 = (1 - u) * v * w, w11 = u * v * w;
        const i = (oy + y) * R + ox + x;
        pw[i] += cw[ra + a] * w00 + cw[ra + b] * w10 + cw[rb + a] * w01 + cw[rb + b] * w11;
        pc[i] += cc[ra + a] * w00 + cc[ra + b] * w10 + cc[rb + a] * w01 + cc[rb + b] * w11;
        pf[i] += cf[ra + a] * w00 + cf[ra + b] * w10 + cf[rb + a] * w01 + cf[rb + b] * w11;
        this.hazard[i] += hz[ra + a] * w00 + hz[ra + b] * w10 + hz[rb + a] * w01 + hz[rb + b] * w11;
        this.weight[i] += w;
      }
    }
  }

  /** Observação "quanto pintar" (n*n, 0..1) e a fração de teto e de piso em cada ponto, só com as superfícies marcadas. */
  observe(enabled, n = STILL_SIZE, { lo, hi, h0, h1 } = OBS_DEFAULTS) {
    const R = this.size, a = axis(n, R), W = this.weight, H = this.hazard;
    const obs = new Float32Array(n * n), ceil = new Float32Array(n * n), floor = new Float32Array(n * n);
    const P = SURFACES.map((s) => (enabled[s] ? this.p[s] : null));
    const at = (A, r0, r1, x, u, v) => (A ? (A[r0 + a.i0[x]] * (1 - u) + A[r0 + a.i1[x]] * u) * (1 - v) + (A[r1 + a.i0[x]] * (1 - u) + A[r1 + a.i1[x]] * u) * v : 0);
    for (let y = 0; y < n; y++) {
      const r0 = a.i0[y] * R, r1 = a.i1[y] * R, v = a.w[y];
      for (let x = 0; x < n; x++) {
        const u = a.w[x], k = 1 / Math.max(1e-6, at(W, r0, r1, x, u, v)), i = y * n + x;
        const w = at(P[0], r0, r1, x, u, v), c = at(P[1], r0, r1, x, u, v), f = at(P[2], r0, r1, x, u, v), s = w + c + f;
        obs[i] = smooth(lo, hi, s * k) * (1 - smooth(h0, h1, at(H, r0, r1, x, u, v) * k));
        ceil[i] = s > 1e-6 ? c / s : 0; floor[i] = s > 1e-6 ? f / s : 0;
      }
    }
    return { obs, ceil, floor };
  }
}

/** Média numa janela (2r+1)² com borda replicada, em duas passadas de soma corrida (custo não depende do raio). */
export function boxMean(src, w, h, r, dst = new Float32Array(src.length), tmp = new Float32Array(src.length)) {
  const k = 1 / (2 * r + 1);
  for (let y = 0; y < h; y++) {
    const o = y * w, first = src[o], last = src[o + w - 1];
    let s = first * r;                                      // a janela de x=0 sem a última amostra: r cópias da borda + r amostras
    for (let x = 0; x < r; x++) s += src[o + Math.min(w - 1, x)];
    for (let x = 0; x < w; x++) {
      s += x + r < w ? src[o + x + r] : last;
      tmp[o + x] = s * k;
      s -= x - r >= 0 ? src[o + x - r] : first;
    }
  }
  const acc = new Float64Array(w);
  for (let x = 0; x < w; x++) acc[x] = tmp[x] * r;
  for (let y = 0; y < r; y++) { const o = Math.min(h - 1, y) * w; for (let x = 0; x < w; x++) acc[x] += tmp[o + x]; }
  for (let y = 0; y < h; y++) {
    const add = Math.min(h - 1, y + r) * w, sub = Math.max(0, y - r) * w, o = y * w;
    for (let x = 0; x < w; x++) { acc[x] += tmp[add + x]; dst[o + x] = acc[x] * k; acc[x] -= tmp[sub + x]; }
  }
  return dst;
}

/** Filtro guiado colorido (He et al.): suaviza `p` sem atravessar as bordas da imagem-guia. As estatísticas da guia são reaproveitadas. */
export class GuidedFilter {
  /** @param rgba guia RGBA 8 bits (n*n) */
  constructor(rgba, n, r = 12, eps = 1e-4) {
    this.n = n; this.r = r;
    const N = n * n;
    this.tmp = new Float32Array(N);
    this.I = [0, 1, 2].map((c) => { const a = new Float32Array(N); for (let i = 0; i < N; i++) a[i] = rgba[i * 4 + c] / 255; return a; });
    this.m = this.I.map((a) => this._box(a));
    const prod = new Float32Array(N);
    const cov = (a, b) => {
      const A = this.I[a], B = this.I[b];
      for (let i = 0; i < N; i++) prod[i] = A[i] * B[i];
      const c = this._box(prod), ma = this.m[a], mb = this.m[b];
      for (let i = 0; i < N; i++) c[i] -= ma[i] * mb[i];
      return c;
    };
    // inversa da covariância 3x3 (simétrica) + eps na diagonal, ponto a ponto; guardada no lugar da própria covariância
    const V = [cov(0, 0), cov(0, 1), cov(0, 2), cov(1, 1), cov(1, 2), cov(2, 2)];
    for (let i = 0; i < N; i++) {
      const a = V[0][i] + eps, b = V[1][i], c = V[2][i], d = V[3][i] + eps, e = V[4][i], f = V[5][i] + eps;
      const A = d * f - e * e, B = c * e - b * f, C = b * e - c * d, k = 1 / (a * A + b * B + c * C);
      V[0][i] = A * k; V[1][i] = B * k; V[2][i] = C * k; V[3][i] = (a * f - c * c) * k; V[4][i] = (b * c - a * e) * k; V[5][i] = (a * d - b * b) * k;
    }
    this.inv = V;
  }

  _box(a, dst) { return boxMean(a, this.n, this.n, this.r, dst, this.tmp); }

  /** @returns Float32Array novo, limitado a 0..1 */
  run(p) {
    const N = p.length, I = this.I, m = this.m, V = this.inv, mp = this._box(p), prod = new Float32Array(N);
    const c = [0, 1, 2].map((k) => {
      const A = I[k], M = m[k];
      for (let i = 0; i < N; i++) prod[i] = A[i] * p[i];
      const q = this._box(prod);
      for (let i = 0; i < N; i++) q[i] -= M[i] * mp[i];
      return q;
    });
    for (let i = 0; i < N; i++) {
      const x = c[0][i], y = c[1][i], z = c[2][i];
      const a0 = V[0][i] * x + V[1][i] * y + V[2][i] * z, a1 = V[1][i] * x + V[3][i] * y + V[4][i] * z, a2 = V[2][i] * x + V[4][i] * y + V[5][i] * z;
      c[0][i] = a0; c[1][i] = a1; c[2][i] = a2;
      mp[i] -= a0 * m[0][i] + a1 * m[1][i] + a2 * m[2][i];
    }
    const [a0, a1, a2, b] = [...c, mp].map((a) => this._box(a));
    for (let i = 0; i < N; i++) {
      const q = a0[i] * I[0][i] + a1[i] * I[1][i] + a2[i] * I[2][i] + b[i];
      b[i] = q < 0 ? 0 : q > 1 ? 1 : q;
    }
    return b;
  }
}

/**
 * Compõe a máscara final das superfícies marcadas.
 * @returns {{state: Float32Array, ceil: Float32Array|null, floor: Float32Array|null, size}} ceil/floor só quando há mais de uma superfície
 */
export function composeStill(fusion, filter, enabled) {
  const { obs, ceil, floor } = fusion.observe(enabled, filter.n);
  const g = filter.run(obs);
  for (let i = 0; i < g.length; i++) g[i] = smooth(0.25, 0.75, g[i]);
  const multi = SURFACES.filter((s) => enabled[s]).length > 1;
  return { size: filter.n, state: filter.run(g), ceil: multi && enabled.ceiling ? filter.run(ceil) : null, floor: multi && enabled.floor ? filter.run(floor) : null };
}
