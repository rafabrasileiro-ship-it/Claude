// Classes do modelo (ADE20K reduzido a 32 classes; 0 = "outros") e conversão das probabilidades 32x32 do modelo na
// "observação de tinta": quanto cada ponto parece uma superfície que o usuário quer pintar, com veto por objetos.
export const GRID = 32;
export const NUM_CLASSES = 32;

export const CLASS = Object.freeze({
  OTHER: 0, WALL: 1, BUILDING: 2, SKY: 3, FLOOR: 4, TREE: 5, CEILING: 6, ROAD: 7, BED: 8, WINDOW: 9, GRASS: 10, CABINET: 11,
  SIDEWALK: 12, PERSON: 13, EARTH: 14, DOOR: 15, TABLE: 16, MOUNTAIN: 17, PLANT: 18, CURTAIN: 19, CHAIR: 20, CAR: 21,
  WATER: 22, PAINTING: 23, SOFA: 24, SHELF: 25, HOUSE: 26, SEA: 27, MIRROR: 28, RUG: 29, FIELD: 30, ARMCHAIR: 31,
});

/** Nome (pt-BR) de cada classe, para avisar o usuário ("Espelho excluído"). */
export const CLASS_NAME_PT = [
  'objeto', 'parede', 'prédio', 'céu', 'piso', 'árvore', 'teto', 'rua', 'cama', 'janela', 'grama', 'armário', 'calçada',
  'pessoa', 'terra', 'porta', 'mesa', 'montanha', 'planta', 'cortina', 'cadeira', 'carro', 'água', 'quadro', 'sofá',
  'estante', 'casa', 'mar', 'espelho', 'tapete', 'campo', 'poltrona',
];

/** Superfícies que o usuário pode escolher pintar. */
export const SURFACE_CLASS = Object.freeze({ wall: CLASS.WALL, floor: CLASS.FLOOR, ceiling: CLASS.CEILING });
export const SURFACE_LABEL = Object.freeze({ wall: 'Parede', floor: 'Piso', ceiling: 'Teto' });

/** Objetos que NUNCA devem receber tinta e que costumam ser confundidos com parede (claros, planos, emoldurados). */
export const HAZARD_CLASSES = Object.freeze([
  CLASS.MIRROR, CLASS.PAINTING, CLASS.WINDOW, CLASS.DOOR, CLASS.CURTAIN, CLASS.CABINET, CLASS.SHELF, CLASS.SOFA,
  CLASS.TABLE, CLASS.CHAIR, CLASS.ARMCHAIR, CLASS.PERSON, CLASS.PLANT, CLASS.BED, CLASS.RUG,
]);

/**
 * Limiares da observação (calibrados em 561 fotos de interiores do ADE20K, ver README): `lo..hi` é a rampa de confiança da
 * superfície (centro 0,65: bem mais exigente que o argmax, que pinta a partir de ~0,35); `h0..h1` é a rampa do veto:
 * evidência de um objeto específico (espelho, porta, móvel...) impede a tinta mesmo quando a parede também é provável.
 * Troca deliberada: ~10 pontos a menos de cobertura da parede por ~45% menos tinta em objetos.
 */
export const OBS_DEFAULTS = Object.freeze({ lo: 0.50, hi: 0.80, h0: 0.15, h1: 0.40 });

const smooth = (a, b, x) => { const t = x <= a ? 0 : x >= b ? 1 : (x - a) / (b - a); return t * t * (3 - 2 * t); };

/** Tabelas de interpolação bilinear 32 -> n (centros de pixel). */
function axisTable(n) {
  const i0 = new Int16Array(n), i1 = new Int16Array(n), w = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let s = (i + 0.5) * GRID / n - 0.5;
    if (s < 0) s = 0; else if (s > GRID - 1) s = GRID - 1;
    const f = Math.floor(s);
    i0[i] = f; i1[i] = Math.min(GRID - 1, f + 1); w[i] = s - f;
  }
  return { i0, i1, w };
}

export class Observer {
  constructor(size) {
    this.size = size;
    this.ax = axisTable(size);
    this.pe = new Float32Array(GRID * GRID);     // soma das superfícies habilitadas, por célula
    this.hz = new Float32Array(GRID * GRID);     // maior probabilidade de objeto "perigoso", por célula
    this.out = new Float32Array(size * size);
  }

  /** Probabilidade conjunta e veto por célula (32x32). */
  cells(probs, enabled) {
    const { pe, hz } = this;
    const want = [];
    for (const k of Object.keys(SURFACE_CLASS)) if (enabled[k]) want.push(SURFACE_CLASS[k]);
    for (let c = 0; c < GRID * GRID; c++) {
      const o = c * NUM_CLASSES;
      let s = 0;
      for (let k = 0; k < want.length; k++) s += probs[o + want[k]];
      let h = 0;
      for (let k = 0; k < HAZARD_CLASSES.length; k++) { const p = probs[o + HAZARD_CLASSES[k]]; if (p > h) h = p; }
      pe[c] = s; hz[c] = h;
    }
  }

  /**
   * @param probs Float32Array(32*32*32) (célula-major): probabilidades por classe (softmax já aplicado)
   * @param enabled {wall, floor, ceiling} booleanos
   * @returns {Float32Array} n*n em 0..1 (reutilizado a cada chamada): quanto pintar em cada ponto
   */
  observe(probs, enabled, params = OBS_DEFAULTS) {
    const { lo, hi, h0, h1 } = params;
    this.cells(probs, enabled);
    const n = this.size, { i0, i1, w } = this.ax, { pe, hz, out } = this;
    for (let y = 0; y < n; y++) {
      const ra = i0[y] * GRID, rb = i1[y] * GRID, wy = w[y];
      for (let x = 0; x < n; x++) {
        const a = i0[x], b = i1[x], wx = w[x];
        const p = (pe[ra + a] * (1 - wx) + pe[ra + b] * wx) * (1 - wy) + (pe[rb + a] * (1 - wx) + pe[rb + b] * wx) * wy;
        const h = (hz[ra + a] * (1 - wx) + hz[ra + b] * wx) * (1 - wy) + (hz[rb + a] * (1 - wx) + hz[rb + b] * wx) * wy;
        out[y * n + x] = smooth(lo, hi, p) * (1 - smooth(h0, h1, h));
      }
    }
    return out;
  }

  /** Com mais de uma superfície marcada: que fração de cada ponto é teto e piso (o resto é parede). null se só há uma. */
  shares(probs, enabled) {
    if (['wall', 'floor', 'ceiling'].filter((k) => enabled[k]).length < 2) return null;
    const n = this.size, { i0, i1, w } = this.ax, G = GRID * GRID;
    if (!this._sh) this._sh = { ceil: new Float32Array(n * n), floor: new Float32Array(n * n) };
    const cell = (cls, on) => { const a = new Float32Array(G); if (on) for (let c = 0; c < G; c++) a[c] = probs[c * NUM_CLASSES + cls]; return a; };
    const W = cell(CLASS.WALL, enabled.wall), C = cell(CLASS.CEILING, enabled.ceiling), F = cell(CLASS.FLOOR, enabled.floor);
    for (let y = 0; y < n; y++) {
      const ra = i0[y] * GRID, rb = i1[y] * GRID, wy = w[y];
      for (let x = 0; x < n; x++) {
        const a = i0[x], b = i1[x], wx = w[x];
        const at = (A) => (A[ra + a] * (1 - wx) + A[ra + b] * wx) * (1 - wy) + (A[rb + a] * (1 - wx) + A[rb + b] * wx) * wy;
        const c = at(C), f = at(F), s = at(W) + c + f + 1e-6;
        this._sh.ceil[y * n + x] = c / s; this._sh.floor[y * n + x] = f / s;
      }
    }
    return this._sh;
  }

  /** Classe mais provável na célula sob (u,v) 0..1 (para dizer ao usuário o que ele tocou). */
  classAt(probs, u, v) {
    const cx = Math.min(GRID - 1, Math.max(0, Math.floor(u * GRID))), cy = Math.min(GRID - 1, Math.max(0, Math.floor(v * GRID)));
    const o = (cy * GRID + cx) * NUM_CLASSES;
    let best = 0;
    for (let c = 1; c < NUM_CLASSES; c++) if (probs[o + c] > probs[o + best]) best = c;
    return best;
  }
}

/** Softmax de logits (int8 quantizados com `scale`, ou float com scale=1) -> Float32 (célula-major). O ponto zero some no softmax. */
export function softmaxLogits(q, scale, zeroPoint, out = new Float32Array(GRID * GRID * NUM_CLASSES)) {
  for (let c = 0; c < GRID * GRID; c++) {
    const o = c * NUM_CLASSES;
    let m = -Infinity;
    for (let k = 0; k < NUM_CLASSES; k++) if (q[o + k] > m) m = q[o + k];
    let sum = 0;
    for (let k = 0; k < NUM_CLASSES; k++) { const e = Math.exp((q[o + k] - m) * scale); out[o + k] = e; sum += e; }
    const inv = 1 / sum;
    for (let k = 0; k < NUM_CLASSES; k++) out[o + k] *= inv;
  }
  return out;
}
