// Auxiliares dos testes: cena analítica (sabemos o quadro exato para qualquer pose da câmera).
import { apply, similarityToNormalized } from '../../src/core/transform.js';

// ---------- cena analítica: sabemos o quadro exato para qualquer pose da câmera ----------
export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function makeScene(seed = 1) {
  const r = rng(seed);
  const rects = [], blobs = [];
  for (let i = 0; i < 14; i++) rects.push({ x: -0.5 + 2 * r(), y: -0.5 + 2 * r(), w: 0.08 + 0.3 * r(), h: 0.08 + 0.3 * r(), v: -70 + 140 * r() });
  for (let i = 0; i < 24; i++) blobs.push({ x: -0.5 + 2 * r(), y: -0.5 + 2 * r(), s: 0.01 + 0.03 * r(), v: -80 + 160 * r() });
  const edge = (d) => 1 / (1 + Math.exp(-d / 0.004));         // degrau suave (~0,4% do quadro)
  return (U, V) => {
    let v = 120 + 20 * U - 10 * V;
    for (const q of rects) v += q.v * edge(U - q.x) * edge(q.x + q.w - U) * edge(V - q.y) * edge(q.y + q.h - V);
    for (const b of blobs) v += b.v * Math.exp(-((U - b.x) ** 2 + (V - b.y) ** 2) / (2 * b.s * b.s));
    return v;
  };
}

/** Quadro w x h (cinza) visto da pose T (T leva coordenadas do quadro às do mundo). Supersample 2x2. */
export function render(scene, T, w, h, { noise = 0, gain = 1, bias = 0, seed = 5, patch = null } = {}) {
  const out = new Uint8ClampedArray(w * h), r = rng(seed);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0;
    for (let sy = 0; sy < 2; sy++) for (let sx = 0; sx < 2; sx++) {
      const [U, V] = apply(T, (x + 0.25 + 0.5 * sx) / w, (y + 0.25 + 0.5 * sy) / h);
      s += scene(U, V);
    }
    let v = gain * (s / 4) + bias;
    if (noise) v += noise * (r() + r() + r() + r() - 2) * 1.73;     // ~ gaussiano
    out[y * w + x] = v;
  }
  if (patch) for (let y = patch.y0; y < patch.y1; y++) for (let x = patch.x0; x < patch.x1; x++) out[y * w + x] = patch.v;
  return out;
}

export const pose = (dxPx, dyPx, rotDeg, scale, w, h) => {
  // translação em pixels do quadro de rastreio, rotação em graus em torno do centro, escala
  const a = scale - 1, b = rotDeg * Math.PI / 180 * scale;
  return similarityToNormalized(a, b, dxPx, dyPx, w, h);
};

/** erro máximo (em px do quadro de rastreio) entre duas matrizes normalizadas, medido em 5 pontos */
export function pointErr(A, B, w, h) {
  let m = 0;
  for (const [u, v] of [[0.5, 0.5], [0.1, 0.1], [0.9, 0.1], [0.1, 0.9], [0.9, 0.9]]) {
    const p = apply(A, u, v), q = apply(B, u, v);
    m = Math.max(m, Math.hypot((p[0] - q[0]) * w, (p[1] - q[1]) * h));
  }
  return m;
}

