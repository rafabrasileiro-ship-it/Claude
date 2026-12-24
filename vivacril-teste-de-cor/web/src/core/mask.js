// Estado da máscara de tinta (puro, testado em Node).
//
// A segmentação chega com atraso (e a mão treme enquanto isso). Aqui a máscara vive no referencial do quadro em que foi
// calculada; a cada quadro ela é levada ao quadro que está na tela com a transformação estimada pelo rastreador
// (core/motion.js). Cada nova segmentação é fundida ao estado com uma regra de segurança: PINTA DEVAGAR (precisa de
// confirmação) e DESPINTA RÁPIDO (um objeto novo tira a tinta na hora). Área que a câmera acabou de descobrir (sem
// dados) fica sem tinta até a próxima segmentação.
import { inv } from './transform.js';
import { SRGB_TO_LINEAR, lumaLinear } from './color.js';

const smooth = (a, b, x) => { const t = x <= a ? 0 : x >= b ? 1 : (x - a) / (b - a); return t * t * (3 - 2 * t); };
const clampInt = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

/**
 * Toque para escolher UMA parede: componente conexo da máscara que contém o ponto tocado.
 * @returns {Uint8Array|null} 1 onde pertence à parede tocada; null se não há parede perto do toque.
 */
export function selectRegion(mask, size, nx, ny, threshold = 0.4, searchRadius = Math.max(2, Math.round(size * 0.047))) {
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

/**
 * Amostra src (n x n) bilinear nas posições M·(u,v) para cada pixel de saída. M leva coordenadas normalizadas da SAÍDA
 * às da FONTE. normalize=true: divide pela cobertura (para o "prior" da fusão) e grava a cobertura em cov;
 * normalize=false: o que cai fora conta como 0 (para desenhar).
 */
export function warpBilinear(src, n, M, dst, cov, normalize) {
  const m0 = M[0], m1 = M[1], m2 = M[2], m3 = M[3], m4 = M[4], m5 = M[5], last = n - 1;
  for (let y = 0; y < n; y++) {
    const v = (y + 0.5) / n;
    for (let x = 0; x < n; x++) {
      const u = (x + 0.5) / n;
      const fx = (m0 * u + m1 * v + m2) * n - 0.5, fy = (m3 * u + m4 * v + m5) * n - 0.5;
      const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
      let acc, wsum;
      if (x0 >= 0 && y0 >= 0 && x0 < last && y0 < last) {
        const i = y0 * n + x0;
        acc = (src[i] * (1 - tx) + src[i + 1] * tx) * (1 - ty) + (src[i + n] * (1 - tx) + src[i + n + 1] * tx) * ty;
        wsum = 1;
      } else {
        acc = 0; wsum = 0;
        const w00 = (1 - tx) * (1 - ty), w10 = tx * (1 - ty), w01 = (1 - tx) * ty, w11 = tx * ty;
        const xin0 = x0 >= 0 && x0 <= last, xin1 = x0 + 1 >= 0 && x0 + 1 <= last, yin0 = y0 >= 0 && y0 <= last, yin1 = y0 + 1 >= 0 && y0 + 1 <= last;
        if (xin0 && yin0) { acc += src[y0 * n + x0] * w00; wsum += w00; }
        if (xin1 && yin0) { acc += src[y0 * n + x0 + 1] * w10; wsum += w10; }
        if (xin0 && yin1) { acc += src[(y0 + 1) * n + x0] * w01; wsum += w01; }
        if (xin1 && yin1) { acc += src[(y0 + 1) * n + x0 + 1] * w11; wsum += w11; }
      }
      const o = y * n + x;
      if (normalize) { dst[o] = wsum > 1e-6 ? acc / wsum : 0; cov[o] = wsum; } else dst[o] = acc;
    }
  }
}

/** Vizinho mais próximo (para máscaras 0/1/-1): fora da fonte vale `fill`. */
export function warpNearest(src, n, M, dst, fill = 0) {
  const m0 = M[0], m1 = M[1], m2 = M[2], m3 = M[3], m4 = M[4], m5 = M[5];
  for (let y = 0; y < n; y++) {
    const v = (y + 0.5) / n;
    for (let x = 0; x < n; x++) {
      const u = (x + 0.5) / n;
      const sx = Math.floor((m0 * u + m1 * v + m2) * n), sy = Math.floor((m3 * u + m4 * v + m5) * n);
      dst[y * n + x] = sx >= 0 && sy >= 0 && sx < n && sy < n ? src[sy * n + sx] : fill;
    }
  }
}

/** Erosão (mínimo numa janela (2r+1)^2) com borda replicada: a borda do quadro não "come" a tinta. */
export function erodeU8(src, n, r, tmp, out) {
  for (let y = 0; y < n; y++) {
    const row = y * n;
    for (let x = 0; x < n; x++) {
      let m = 255;
      for (let d = -r; d <= r; d++) { const v = src[row + clampInt(x + d, 0, n - 1)]; if (v < m) m = v; }
      tmp[row + x] = m;
    }
  }
  for (let x = 0; x < n; x++) {
    for (let y = 0; y < n; y++) {
      let m = 255;
      for (let d = -r; d <= r; d++) { const v = tmp[clampInt(y + d, 0, n - 1) * n + x]; if (v < m) m = v; }
      out[y * n + x] = m;
    }
  }
  return out;
}

export const FUSION_DEFAULTS = Object.freeze({ up: 0.5, down: 0.85 });

export class MaskPipeline {
  constructor(size = 192) {
    this.size = size;
    const n = size * size;
    this.state = new Float32Array(n);             // "quanto pintar" 0..1 no referencial do quadro `frameId`
    this.hasState = false;
    this.frameId = -1;
    this.edits = new Int8Array(n);                // pincel (revisão): +1 restaurar, -1 apagar
    this.excl = new Uint8Array(n);                // exclusões por toque (ao vivo)
    this.selection = null;                        // só uma parede (toque)
    this.seed = null;                             // [u,v] no referencial do estado
    this.shares = null;                           // {ceil, floor}: que fração do ponto é teto/piso (só com mais de uma superfície)
    this._hasEdits = false; this._hasExcl = false;
    this._prior = new Float32Array(n); this._cov = new Float32Array(n);
    this._aux8 = new Uint8Array(n); this._auxI8 = new Int8Array(n);
    this.out = new Uint8Array(n); this._tmp = new Uint8Array(n); this._er = new Uint8Array(n);
  }

  get hasSelection() { return this.seed !== null; }
  get hasExclusions() { return this._hasExcl; }
  /** Estado bruto (compatível com os testes de interface). */
  get smoothed() { return this.hasState ? this.state : null; }

  reset() {
    this.hasState = false; this.frameId = -1;
    this.state.fill(0); this.edits.fill(0); this.excl.fill(0);
    this.selection = null; this.seed = null; this.shares = null; this._hasEdits = false; this._hasExcl = false;
  }

  /**
   * Funde uma nova observação (quadro `frameId`) ao estado.
   * @param obs Float32Array n*n (0..1) no referencial do quadro da observação
   * @param Mso leva coordenadas do quadro da observação às do estado anterior (null = sem estado anterior utilizável)
   * @param lost true se o rastreio se perdeu: o estado antigo não vale, usa só a observação
   * @param shares {ceil, floor} do mesmo quadro (n*n, 0..1) ou null; copiadas
   * @param keepAux (só com lost) mantém exclusões/seleção/edições acompanhando a cena com Mso; false descarta (cena desconhecida)
   */
  integrate(obs, Mso, { frameId = this.frameId + 1, lost = false, keepAux = true, shares = null, up = FUSION_DEFAULTS.up, down = FUSION_DEFAULTS.down } = {}) {
    const n = this.size * this.size, s = this.state;
    if (!this.hasState || !Mso || lost) {
      if (this.hasState && Mso && keepAux) this._warpAux(Mso);      // sem confiança no estado antigo, mas exclusões/edições acompanham a cena
      else this._clearAux();
      s.set(obs);
      this._fuseShares(shares, null);
      this.hasState = true; this.frameId = frameId;
      if (this.seed) this._recomputeSelection();
      return;
    }
    warpBilinear(s, this.size, Mso, this._prior, this._cov, true);
    this._warpAux(Mso);
    const prior = this._prior, cov = this._cov;
    for (let i = 0; i < n; i++) {
      const o = obs[i];
      if (cov[i] < 0.5) { s[i] = o; continue; }
      const p = prior[i];
      s[i] = p + (o < p ? down : up) * (o - p);
    }
    this._fuseShares(shares, Mso);
    this.frameId = frameId;
    if (this.seed) this._recomputeSelection();
  }

  /** Teto/piso: mesma fusão no tempo, mas simétrica (nenhum dos lados é "mais seguro"). */
  _fuseShares(next, M) {
    if (!next) { this.shares = null; return; }
    const old = this.shares, out = {};
    for (const k of ['ceil', 'floor']) {
      const a = Float32Array.from(next[k]);
      if (old && M) {
        warpBilinear(old[k], this.size, M, this._prior, this._cov, true);
        for (let i = 0; i < a.length; i++) if (this._cov[i] >= 0.5) a[i] = 0.6 * a[i] + 0.4 * this._prior[i];
      }
      out[k] = a;
    }
    this.shares = out;
  }

  _clearAux() {
    this.excl.fill(0); this.edits.fill(0); this._hasExcl = false; this._hasEdits = false; this.selection = null; this.seed = null;
  }

  /** Leva o estado (e exclusões/edições/seleção) a outro referencial; Mns leva o referencial NOVO ao do estado. */
  rebase(Mns, frameId) {
    if (!this.hasState) { this.frameId = frameId; return; }
    warpBilinear(this.state, this.size, Mns, this._prior, this._cov, true);
    for (let i = 0; i < this._prior.length; i++) this.state[i] = this._cov[i] < 0.5 ? 0 : this._prior[i];
    if (this.shares) for (const k of ['ceil', 'floor']) { warpBilinear(this.shares[k], this.size, Mns, this._prior, this._cov, true); this.shares[k].set(this._prior); }
    this._warpAux(Mns);
    this.frameId = frameId;
  }

  _warpAux(M) {
    const n = this.size;
    if (this._hasExcl) { warpNearest(this.excl, n, M, this._aux8, 0); this.excl.set(this._aux8); }
    if (this._hasEdits) { warpNearest(this.edits, n, M, this._auxI8, 0); this.edits.set(this._auxI8); }
    if (this.selection) { warpNearest(this.selection, n, M, this._aux8, 0); this.selection = Uint8Array.from(this._aux8); }
    if (this.seed) {
      const Mi = inv(M);                                   // seed estava no referencial antigo: leva ao novo
      if (Mi) this.seed = [Mi[0] * this.seed[0] + Mi[1] * this.seed[1] + Mi[2], Mi[3] * this.seed[0] + Mi[4] * this.seed[1] + Mi[5]];
    }
  }

  /** Seleciona só a parede tocada (u,v no referencial do estado). false se não há parede perto do toque. */
  selectAt(u, v) {
    if (!this.hasState) return false;
    const sel = selectRegion(this.state, this.size, u, v, 0.5);
    if (!sel) return false;
    this.seed = [u, v]; this.selection = sel;
    return true;
  }

  clearSelection() { this.seed = null; this.selection = null; }

  _recomputeSelection() {
    if (!this.seed) return;
    const sel = selectRegion(this.state, this.size, this.seed[0], this.seed[1], 0.5);
    if (sel) this.selection = sel;
  }

  /** Marca como "não pintar" a região (Uint8 n*n, referencial ATUAL); Mcs leva coordenadas do quadro atual às do estado. */
  addExclusion(region, Mcs) {
    const n = this.size, Msc = inv(Mcs);
    if (!Msc) return 0;
    let added = 0;
    for (let y = 0; y < n; y++) {
      const v = (y + 0.5) / n;
      for (let x = 0; x < n; x++) {
        const u = (x + 0.5) / n;                              // pixel do ESTADO -> quadro atual
        const cx = Math.floor((Msc[0] * u + Msc[1] * v + Msc[2]) * n), cy = Math.floor((Msc[3] * u + Msc[4] * v + Msc[5]) * n);
        if (cx >= 0 && cy >= 0 && cx < n && cy < n && region[cy * n + cx] && !this.excl[y * n + x]) { this.excl[y * n + x] = 1; added++; }
      }
    }
    if (added) this._hasExcl = true;
    return added;
  }

  clearExclusions() { this.excl.fill(0); this._hasExcl = false; }
  clearEdits() { this.edits.fill(0); this._hasEdits = false; }

  /** Pincel circular em coordenadas normalizadas do estado. restore=true restaura pintura; false apaga. */
  brush(nx, ny, radiusNorm, restore) {
    const s = this.size;
    const cx = nx * s, cy = ny * s, r = radiusNorm * s;
    const v = restore ? 1 : -1;
    for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(s - 1, Math.floor(cy + r)); y++) {
      for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(s - 1, Math.floor(cx + r)); x++) {
        if ((x - cx) * (x - cx) + (y - cy) * (y - cy) <= r * r) this.edits[y * s + x] = v;
      }
    }
    this._hasEdits = true;
  }

  /**
   * Máscara para a GPU (R8 n*n) vista do quadro atual.
   * @param M leva coordenadas do quadro ATUAL às do referencial do estado
   * @param erode raio (em pixels da máscara) da margem de segurança; lo/hi = rampa que endurece a borda
   */
  render(M, { erode = 0, lo = 0.3, hi = 0.7 } = {}) {
    const n = this.size, s = this.state, out = this.out;
    if (!this.hasState) { out.fill(0); return out; }
    const m0 = M[0], m1 = M[1], m2 = M[2], m3 = M[3], m4 = M[4], m5 = M[5], last = n - 1;
    const sel = this.selection, ex = this._hasExcl ? this.excl : null, ed = this._hasEdits ? this.edits : null;
    const inv = 1 / (hi - lo);
    for (let y = 0; y < n; y++) {
      const v = (y + 0.5) / n;
      for (let x = 0; x < n; x++) {
        const u = (x + 0.5) / n;
        const fx = (m0 * u + m1 * v + m2) * n - 0.5, fy = (m3 * u + m4 * v + m5) * n - 0.5;
        const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
        let val;
        if (x0 >= 0 && y0 >= 0 && x0 < last && y0 < last) {
          const i = y0 * n + x0;
          val = (s[i] * (1 - tx) + s[i + 1] * tx) * (1 - ty) + (s[i + n] * (1 - tx) + s[i + n + 1] * tx) * ty;
        } else {
          val = 0;
          const w00 = (1 - tx) * (1 - ty), w10 = tx * (1 - ty), w01 = (1 - tx) * ty, w11 = tx * ty;
          const xin0 = x0 >= 0 && x0 <= last, xin1 = x0 + 1 >= 0 && x0 + 1 <= last, yin0 = y0 >= 0 && y0 <= last, yin1 = y0 + 1 >= 0 && y0 + 1 <= last;
          if (xin0 && yin0) val += s[y0 * n + x0] * w00;
          if (xin1 && yin0) val += s[y0 * n + x0 + 1] * w10;
          if (xin0 && yin1) val += s[(y0 + 1) * n + x0] * w01;
          if (xin1 && yin1) val += s[(y0 + 1) * n + x0 + 1] * w11;
        }
        if (sel || ex || ed) {
          const nx = Math.floor(fx + 0.5), ny = Math.floor(fy + 0.5);
          if (nx < 0 || ny < 0 || nx >= n || ny >= n) val = 0;
          else {
            const j = ny * n + nx;
            if (sel && !sel[j]) val = 0;
            if (ex && ex[j]) val = 0;
            if (ed) { if (ed[j] === 1) val = 1; else if (ed[j] === -1) val = 0; }
          }
        }
        let t = (val - lo) * inv; t = t <= 0 ? 0 : t >= 1 ? 1 : t;
        out[y * n + x] = (t * t * (3 - 2 * t)) * 255 + 0.5;
      }
    }
    return erode > 0 ? erodeU8(out, n, erode, this._tmp, this._er) : out;
  }

  /** Frações de teto e piso (RG, 2 bytes por ponto) vistas do quadro atual; null se só há uma superfície. */
  renderShares(M) {
    if (!this.shares || !this.hasState) return null;
    const N = this.size * this.size, out = this._rg || (this._rg = new Uint8Array(2 * N));
    ['ceil', 'floor'].forEach((k, c) => {
      warpBilinear(this.shares[k], this.size, M, this._prior, this._cov, true);
      for (let i = 0; i < N; i++) out[2 * i + c] = this._prior[i] * 255 + 0.5;
    });
    return out;
  }

  /**
   * Recebe a máscara em alta definição da foto (still.js) e traz junto o que a pessoa já fez na máscara provisória `from`:
   * exclusões, pincel e parede escolhida.
   */
  adoptStill({ state, ceil, floor }, from = null) {
    const n = this.size;
    this.reset();
    this.state.set(state);
    if (ceil || floor) this.shares = { ceil: ceil || new Float32Array(n * n), floor: floor || new Float32Array(n * n) };
    this.hasState = true; this.frameId = 0;
    if (!from) return;
    if (from._hasExcl || from._hasEdits) {
      const m = from.size;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const j = Math.floor((y * m) / n) * m + Math.floor((x * m) / n);
        this.excl[y * n + x] = from.excl[j]; this.edits[y * n + x] = from.edits[j];
      }
      this._hasExcl = from._hasExcl; this._hasEdits = from._hasEdits;
    }
    if (from.seed) this.selectAt(from.seed[0], from.seed[1]);
  }

  /** Máscara final como números 0..1 no referencial do estado (sem erosão): revisão, testes. */
  finalMask() {
    const n = this.size, id = new Float64Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);
    const b = this.render(id);
    const f = new Float32Array(n * n);
    for (let i = 0; i < f.length; i++) f[i] = b[i] / 255;
    return f;
  }

  toBytes(mask) {
    const out = new Uint8Array(mask.length);
    for (let i = 0; i < mask.length; i++) out[i] = Math.round(Math.min(1, Math.max(0, mask[i])) * 255);
    return out;
  }
}

/** Média da luminância e da cor lineares da superfície (referência do sombreamento e da luz) com suavização no tempo. */
export class LightingEstimator {
  constructor() {
    this.wallMeanLuma = 0.30;
    this.meanRGB = [0.30, 0.30, 0.30];
    this.primed = false;
  }

  /**
   * @param rgba pixels R x R RGBA (miniatura do quadro); @param mask máscara 0..1 de n x n (n pode diferir de R)
   * @param pick (i) => boolean: só os pontos desta superfície
   */
  update(rgba, mask, maskSize = Math.round(Math.sqrt(mask.length)), pick = null) {
    const R = Math.round(Math.sqrt(rgba.length / 4)), n = maskSize, k = R / n;
    let sr = 0, sg = 0, sb = 0, cnt = 0;
    const step = Math.max(2, Math.round(n / 64));
    for (let y = 0; y < n; y += step) {
      for (let x = 0; x < n; x += step) {
        if (mask[y * n + x] > 0.6 && (!pick || pick(y * n + x))) {
          const o = (Math.floor(y * k) * R + Math.floor(x * k)) * 4;
          sr += SRGB_TO_LINEAR[rgba[o]]; sg += SRGB_TO_LINEAR[rgba[o + 1]]; sb += SRGB_TO_LINEAR[rgba[o + 2]];
          cnt++;
        }
      }
    }
    if (cnt < 100) return;                     // parede quase ausente: mantém o último valor
    const m = [sr / cnt, sg / cnt, sb / cnt], t = this.primed ? 0.15 : 1;
    this.meanRGB = this.meanRGB.map((v, i) => (1 - t) * v + t * m[i]);
    this.wallMeanLuma = lumaLinear(...this.meanRGB);
    this.primed = true;
  }
}

/** Uma média de luz por superfície (parede, teto, piso): o teto costuma ser bem mais claro ou escuro que a parede. */
export class SurfaceLighting {
  constructor() { this.all = new LightingEstimator(); this.each = [0, 1, 2].map(() => new LightingEstimator()); }

  get wallMeanLuma() { return this.all.wallMeanLuma; }
  get primed() { return this.all.primed; }

  /** @param shares {ceil, floor} do mesmo quadro que `obs`, ou null (só uma superfície) */
  update(rgba, obs, n, shares) {
    this.all.update(rgba, obs, n);
    if (!shares) return;
    const { ceil, floor } = shares;
    const pick = [(i) => ceil[i] < 0.3 && floor[i] < 0.3, (i) => ceil[i] > 0.7, (i) => floor[i] > 0.7];
    this.each.forEach((e, k) => e.update(rgba, obs, n, pick[k]));
  }

  /** Média da camada k; se a superfície ainda não apareceu o bastante, vale a média geral. */
  mean(k, multi) { return multi && this.each[k].primed ? this.each[k].meanRGB : this.all.meanRGB; }
}
