// Pós-processamento da máscara de parede (puro): suavização de borda -> estabilização temporal (EMA)
// -> seleção de uma parede -> edições do pincel. Mesma lógica do app nativo Android.
import { SRGB_TO_LINEAR, lumaLinear } from './color.js';

/**
 * Toque para escolher UMA parede: componente conexo da máscara que contém o ponto tocado.
 * @returns {Uint8Array|null} 1 onde pertence à parede tocada; null se não há parede perto do toque.
 */
export function selectRegion(mask, size, nx, ny, threshold = 0.15, searchRadius = 24) {
  const sx = clampInt(Math.floor(nx * size), 0, size - 1);
  const sy = clampInt(Math.floor(ny * size), 0, size - 1);
  const seed = nearestWall(mask, size, sx, sy, threshold, searchRadius);
  if (seed < 0) return null;
  const sel = new Uint8Array(size * size);
  const stack = new Int32Array(size * size);
  let sp = 0;
  stack[sp++] = seed;
  sel[seed] = 1;
  while (sp > 0) {
    const p = stack[--sp];
    const x = p % size;
    const y = (p - x) / size;
    if (x > 0) sp = push(mask, sel, stack, sp, p - 1, threshold);
    if (x < size - 1) sp = push(mask, sel, stack, sp, p + 1, threshold);
    if (y > 0) sp = push(mask, sel, stack, sp, p - size, threshold);
    if (y < size - 1) sp = push(mask, sel, stack, sp, p + size, threshold);
  }
  return sel;
}

function push(mask, sel, stack, sp, idx, thr) {
  if (sel[idx] || mask[idx] < thr) return sp;
  sel[idx] = 1;
  stack[sp] = idx;
  return sp + 1;
}

function nearestWall(mask, size, x, y, thr, r) {
  if (mask[y * size + x] >= thr) return y * size + x;
  let best = -1;
  let bestD = Infinity;
  for (let yy = Math.max(0, y - r); yy <= Math.min(size - 1, y + r); yy++) {
    for (let xx = Math.max(0, x - r); xx <= Math.min(size - 1, x + r); xx++) {
      if (mask[yy * size + xx] >= thr) {
        const d = (xx - x) * (xx - x) + (yy - y) * (yy - y);
        if (d < bestD && d <= r * r) { bestD = d; best = yy * size + xx; }
      }
    }
  }
  return best;
}

function clampInt(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

export class MaskPipeline {
  constructor(size = 512, blurRadius = 2) {
    this.size = size;
    this.blurRadius = blurRadius;
    this.smoothed = null;                         // todas as paredes, suavizada no tempo
    this.seed = null;                             // toque que escolheu uma parede (null = todas)
    this.edits = new Int8Array(size * size);      // pincel: +1 restaurar, -1 apagar
    this.selection = null;
  }

  get hasSelection() { return this.seed !== null; }

  /**
   * @param wallClass 1 onde o modelo disse "parede", 0 no resto (size*size)
   * @param gyroRadPerSec velocidade angular do aparelho (giroscópio)
   * @returns {Float32Array} máscara final 0..1
   */
  update(wallClass, gyroRadPerSec = 0) {
    const cur = this._blur(wallClass);
    const prev = this.smoothed;
    if (prev === null) {
      this.smoothed = cur;
    } else {
      // EMA 70% atual / 30% anterior; se a cena mudou muito (câmera em movimento), confia mais no atual.
      let diff = 0;
      let n = 0;
      for (let i = 0; i < cur.length; i += 7) { diff += Math.abs(cur[i] - prev[i]); n++; }
      const moving = diff / n > 0.10 || gyroRadPerSec > 0.4;   // giroscópio: celular girando
      const a = moving ? 0.9 : 0.7;
      for (let i = 0; i < cur.length; i++) prev[i] = a * cur[i] + (1 - a) * prev[i];
    }
    if (this.seed !== null) this._recomputeSelection();
    return this.finalMask();
  }

  /** Seleciona só a parede tocada. Retorna false se não há parede perto do toque. */
  selectAt(nx, ny) {
    if (!this.smoothed) return false;
    const sel = selectRegion(this.smoothed, this.size, nx, ny);
    if (!sel) return false;
    this.seed = [nx, ny];
    this.selection = sel;
    return true;
  }

  clearSelection() { this.seed = null; this.selection = null; }

  clearEdits() { this.edits.fill(0); }

  /** Pincel circular em coordenadas normalizadas. restore=true restaura pintura; false apaga. */
  brush(nx, ny, radiusNorm, restore) {
    const s = this.size;
    const cx = nx * s, cy = ny * s, r = radiusNorm * s;
    const v = restore ? 1 : -1;
    for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(s - 1, Math.floor(cy + r)); y++) {
      for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(s - 1, Math.floor(cx + r)); x++) {
        if ((x - cx) * (x - cx) + (y - cy) * (y - cy) <= r * r) this.edits[y * s + x] = v;
      }
    }
  }

  _recomputeSelection() {
    if (!this.seed || !this.smoothed) return;
    const sel = selectRegion(this.smoothed, this.size, this.seed[0], this.seed[1]);
    if (sel) this.selection = sel;
  }

  finalMask() {
    const base = this.smoothed;
    const out = new Float32Array(this.size * this.size);
    if (!base) return out;
    const sel = this.selection;
    const ed = this.edits;
    for (let i = 0; i < out.length; i++) {
      let v = sel && !sel[i] ? 0 : base[i];
      if (ed[i] === 1) v = 1;
      else if (ed[i] === -1) v = 0;
      out[i] = v;
    }
    return out;
  }

  toBytes(mask) {
    const out = new Uint8Array(mask.length);
    for (let i = 0; i < mask.length; i++) out[i] = Math.round(Math.min(1, Math.max(0, mask[i])) * 255);
    return out;
  }

  /** Caixa separável com bordas replicadas. */
  _blur(src) {
    const s = this.size, r = this.blurRadius;
    const tmp = new Float32Array(src.length);
    const out = new Float32Array(src.length);
    const k = 1 / (2 * r + 1);
    for (let y = 0; y < s; y++) {
      const row = y * s;
      for (let x = 0; x < s; x++) {
        let sum = 0;
        for (let d = -r; d <= r; d++) sum += src[row + clampInt(x + d, 0, s - 1)];
        tmp[row + x] = sum * k;
      }
    }
    for (let x = 0; x < s; x++) {
      for (let y = 0; y < s; y++) {
        let sum = 0;
        for (let d = -r; d <= r; d++) sum += tmp[clampInt(y + d, 0, s - 1) * s + x];
        out[y * s + x] = sum * k;
      }
    }
    return out;
  }
}

/** Média da luminância linear da parede (para o sombreamento) com suavização no tempo. */
export class LightingEstimator {
  constructor() {
    this.wallMeanLuma = 0.30;
    this.primed = false;
  }

  /** @param rgba pixels 512x512 RGBA; @param mask máscara 0..1 de mesmo tamanho. */
  update(rgba, mask) {
    let sum = 0, n = 0;
    for (let i = 0; i < mask.length; i += 3) {
      if (mask[i] > 0.6) {
        const o = i * 4;
        sum += lumaLinear(SRGB_TO_LINEAR[rgba[o]], SRGB_TO_LINEAR[rgba[o + 1]], SRGB_TO_LINEAR[rgba[o + 2]]);
        n++;
      }
    }
    if (n < 400) return;                       // parede quase ausente: mantém o último valor
    const m = sum / n;
    this.wallMeanLuma = this.primed ? 0.85 * this.wallMeanLuma + 0.15 * m : m;
    this.primed = true;
  }
}
