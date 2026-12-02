// Rastreador de movimento global da câmera (puro, testado em Node). Estima, a cada quadro, o movimento entre o quadro
// atual e o anterior como uma semelhança 2D (translação + rotação + escala) por Gauss-Newton em pirâmide, com
// ponderação robusta (Huber, ignora objetos que se mexem) e ganho/viés de brilho (autoexposição não atrapalha).
// É o que mantém a máscara "colada" na parede quando a mão treme: a segmentação chega com atraso, o rastreador
// leva a máscara do quadro em que ela foi calculada até o quadro que está na tela.
import { identity, similarityToNormalized, motionMagnitude } from './transform.js';

/** Tamanho da imagem de rastreio (múltiplos de 4) para um quadro w x h: lado maior = `longest`. */
export function trackerSize(frameW, frameH, longest = 128) {
  const r4 = (v) => Math.max(32, Math.round(v / 4) * 4);
  return frameH >= frameW ? [r4(longest * frameW / frameH), longest] : [longest, r4(longest * frameH / frameW)];
}

const Q_FLAT = 0.25;            // "energia de gradiente mínima" (níveis de cinza^2 por pixel) que amortece estimativas sem textura

export class MotionTracker {
  constructor({ levels = 3, iters = [6, 4, 3] } = {}) {
    this.levels = levels;
    this.iters = iters;                       // iterações por nível, do mais grosso ao mais fino
    this.w = 0; this.h = 0;
    this.havePrev = false;
    this._Hm = new Float64Array(36);
    this._bv = new Float64Array(6);
    this._dx = new Float64Array(6);
    this._L = new Float64Array(36);
  }

  reset() { this.havePrev = false; }

  _alloc(w, h) {
    this.w = w; this.h = h;
    this.W = []; this.H = []; this.cur = []; this.prev = []; this.gx = []; this.gy = [];
    for (let l = 0; l < this.levels; l++) {
      const lw = w >> l, lh = h >> l;
      this.W.push(lw); this.H.push(lh);
      this.cur.push(new Float32Array(lw * lh)); this.prev.push(new Float32Array(lw * lh));
      this.gx.push(new Float32Array(lw * lh)); this.gy.push(new Float32Array(lw * lh));
    }
    this.havePrev = false;
  }

  _pyramid(levelsArr, gray) {
    const w = this.W[0], h = this.H[0];
    const l0 = levelsArr[0];
    for (let i = 0, n = w * h; i < n; i++) l0[i] = gray[i];
    for (let l = 1; l < this.levels; l++) {
      const sw = this.W[l - 1], dw = this.W[l], dh = this.H[l];
      const s = levelsArr[l - 1], d = levelsArr[l];
      for (let y = 0; y < dh; y++) {
        const r0 = 2 * y * sw, r1 = r0 + sw;
        for (let x = 0; x < dw; x++) {
          const i = r0 + 2 * x, j = r1 + 2 * x;
          d[y * dw + x] = 0.25 * (s[i] + s[i + 1] + s[j] + s[j + 1]);
        }
      }
    }
  }

  _gradients() {
    for (let l = 0; l < this.levels; l++) {
      const w = this.W[l], h = this.H[l], I = this.prev[l], GX = this.gx[l], GY = this.gy[l];
      for (let y = 0; y < h; y++) {
        const ym = y > 0 ? y - 1 : 0, yp = y < h - 1 ? y + 1 : h - 1;
        for (let x = 0; x < w; x++) {
          const xm = x > 0 ? x - 1 : 0, xp = x < w - 1 ? x + 1 : w - 1;
          GX[y * w + x] = 0.5 * (I[y * w + xp] - I[y * w + xm]);
          GY[y * w + x] = 0.5 * (I[yp * w + x] - I[ym * w + x]);
        }
      }
    }
  }

  /** Nitidez relativa do quadro (soma de |gradientes| no nível mais fino): borrão por movimento derruba o valor. */
  _sharpness() {
    const w = this.W[0], h = this.H[0], I = this.cur[0];
    let s = 0, n = 0;
    for (let y = 1; y < h - 1; y += 2) for (let x = 1; x < w - 1; x += 2) {
      const i = y * w + x;
      s += Math.abs(I[i + 1] - I[i - 1]) + Math.abs(I[i + w] - I[i - w]); n++;
    }
    return n ? s / n : 0;
  }

  /**
   * @param gray Uint8Array|Uint8ClampedArray|Float32Array w*h (luma, de cima para baixo)
   * @returns {{ok:boolean, flat:boolean, first:boolean, D:Float64Array, motion:number, tx:number, ty:number, rot:number, scale:number, ncc:number, sharp:number}}
   *   D leva coordenadas normalizadas do quadro ATUAL às do quadro ANTERIOR.
   */
  track(gray, w, h) {
    if (w !== this.w || h !== this.h) this._alloc(w, h);
    this._pyramid(this.cur, gray);
    const sharp = this._sharpness();
    if (!this.havePrev) {
      this._swap();
      this.havePrev = true;
      return { ok: true, flat: false, first: true, D: identity(), motion: 0, tx: 0, ty: 0, rot: 0, scale: 1, ncc: 1, sharp };
    }
    const p = { a: 0, b: 0, tx: 0, ty: 0, dg: 0, c: 0 };
    for (let l = this.levels - 1; l >= 0; l--) {
      if (l < this.levels - 1) { p.tx *= 2; p.ty *= 2; }
      this._gaussNewton(l, p, this.iters[this.levels - 1 - l] ?? 3);
    }
    const q = this._quality(p);
    // medido em cenas sintéticas: alinhado dmed <= 0,65 (até ruído 6 níveis); sem relação dmed >= 1,4
    const ok = q.flat || (q.rrel < 0.8 && q.validFrac >= 0.35 && (q.ninf < 40 || q.dmed < 1));
    let res;
    if (ok) {
      const D = similarityToNormalized(p.a, p.b, p.tx, p.ty, w, h);
      res = { ok: true, flat: q.flat, first: false, D, motion: motionMagnitude(D, h / w), tx: p.tx, ty: p.ty, rot: p.b, scale: 1 + p.a, ncc: q.ncc, sharp };
    } else {
      res = { ok: false, flat: false, first: false, D: identity(), motion: 0, tx: 0, ty: 0, rot: 0, scale: 1, ncc: q.ncc, sharp };
    }
    this._swap();
    return res;
  }

  _swap() {
    const t = this.cur; this.cur = this.prev; this.prev = t;
    this._gradients();
  }

  _gaussNewton(l, p, iters) {
    const w = this.W[l], h = this.H[l];
    const cur = this.cur[l], prev = this.prev[l], GX = this.gx[l], GY = this.gy[l];
    const cx = (w - 1) / 2, cy = (h - 1) / 2;
    const step = l === 0 ? 2 : 1;
    const maxT = 0.4 * w;
    let scale = 1e9;
    for (let it = 0; it < iters; it++) {
      const A = 1 + p.a, B = p.b, g = 1 + p.dg, c = p.c, tx = p.tx, ty = p.ty;
      let H00 = 0, H01 = 0, H02 = 0, H03 = 0, H04 = 0, H05 = 0, H11 = 0, H12 = 0, H13 = 0, H14 = 0, H15 = 0,
        H22 = 0, H23 = 0, H24 = 0, H25 = 0, H33 = 0, H34 = 0, H35 = 0, H44 = 0, H45 = 0, H55 = 0;
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0;
      let n = 0, sumAbs = 0, sumR2 = 0;
      for (let y = 2; y < h - 2; y += step) {
        const yc = y - cy;
        for (let x = 2; x < w - 2; x += step) {
          const xc = x - cx;
          const xp = A * xc - B * yc + tx + cx;
          const yp = B * xc + A * yc + ty + cy;
          if (xp < 1 || yp < 1 || xp >= w - 2 || yp >= h - 2) continue;
          const x0 = xp | 0, y0 = yp | 0;
          const fx = xp - x0, fy = yp - y0;
          const i = y0 * w + x0;
          const w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy;
          const pv = prev[i] * w00 + prev[i + 1] * w10 + prev[i + w] * w01 + prev[i + w + 1] * w11;
          const gx = GX[i] * w00 + GX[i + 1] * w10 + GX[i + w] * w01 + GX[i + w + 1] * w11;
          const gy = GY[i] * w00 + GY[i + 1] * w10 + GY[i + w] * w01 + GY[i + w + 1] * w11;
          const r = cur[y * w + x] - (g * pv + c);
          const ar = r < 0 ? -r : r;
          const wt = ar <= scale ? 1 : scale / ar;
          sumAbs += ar; n++; sumR2 += xc * xc + yc * yc;
          const j0 = g * (gx * xc + gy * yc), j1 = g * (gy * xc - gx * yc), j2 = g * gx, j3 = g * gy;
          const w0 = wt * j0, w1 = wt * j1, w2 = wt * j2, w3 = wt * j3, w4 = wt * pv;
          H00 += w0 * j0; H01 += w0 * j1; H02 += w0 * j2; H03 += w0 * j3; H04 += w0 * pv; H05 += w0;
          H11 += w1 * j1; H12 += w1 * j2; H13 += w1 * j3; H14 += w1 * pv; H15 += w1;
          H22 += w2 * j2; H23 += w2 * j3; H24 += w2 * pv; H25 += w2;
          H33 += w3 * j3; H34 += w3 * pv; H35 += w3;
          H44 += w4 * pv; H45 += w4; H55 += wt;
          b0 += w0 * r; b1 += w1 * r; b2 += w2 * r; b3 += w3 * r; b4 += w4 * r; b5 += wt * r;
        }
      }
      if (n < 20) return;
      // amortecimento: sem textura (gradiente ~ ruído) o movimento estimado tende a zero em vez de "voar"
      const lt = Q_FLAT * n, lab = Q_FLAT * sumR2 * 0.5;
      H00 += lab; H11 += lab; H22 += lt; H33 += lt;
      H44 = H44 * 1.001 + 1; H55 = H55 * 1.001 + 1;
      const M = this._Hm;
      M[0] = H00; M[1] = H01; M[2] = H02; M[3] = H03; M[4] = H04; M[5] = H05;
      M[7] = H11; M[8] = H12; M[9] = H13; M[10] = H14; M[11] = H15;
      M[14] = H22; M[15] = H23; M[16] = H24; M[17] = H25;
      M[21] = H33; M[22] = H34; M[23] = H35;
      M[28] = H44; M[29] = H45; M[35] = H55;
      for (let r = 1; r < 6; r++) for (let cc = 0; cc < r; cc++) M[r * 6 + cc] = M[cc * 6 + r];
      const bv = this._bv; bv[0] = b0; bv[1] = b1; bv[2] = b2; bv[3] = b3; bv[4] = b4; bv[5] = b5;
      const d = this._solve6(M, bv);
      if (!d) return;
      p.a += d[0]; p.b += d[1]; p.tx += d[2]; p.ty += d[3]; p.dg += d[4]; p.c += d[5];
      p.a = Math.max(-0.25, Math.min(0.25, p.a)); p.b = Math.max(-0.35, Math.min(0.35, p.b));
      p.tx = Math.max(-maxT, Math.min(maxT, p.tx)); p.ty = Math.max(-maxT, Math.min(maxT, p.ty));
      p.dg = Math.max(-0.5, Math.min(0.5, p.dg));
      scale = Math.max(3, 1.5 * sumAbs / n);
      if (Math.abs(d[2]) < 0.004 * w && Math.abs(d[3]) < 0.004 * w && Math.abs(d[0]) < 2e-4 && Math.abs(d[1]) < 2e-4) {
        if (it >= 1) return;
      }
    }
  }

  /** Cholesky 6x6 (M simétrica positiva definida). Devolve null se não for. */
  _solve6(M, b) {
    const L = this._L, x = this._dx;
    for (let i = 0; i < 6; i++) {
      for (let j = 0; j <= i; j++) {
        let s = M[i * 6 + j];
        for (let k = 0; k < j; k++) s -= L[i * 6 + k] * L[j * 6 + k];
        if (i === j) { if (!(s > 1e-9)) return null; L[i * 6 + i] = Math.sqrt(s); } else L[i * 6 + j] = s / L[j * 6 + j];
      }
    }
    for (let i = 0; i < 6; i++) { let s = b[i]; for (let k = 0; k < i; k++) s -= L[i * 6 + k] * x[k]; x[i] = s / L[i * 6 + i]; }
    for (let i = 5; i >= 0; i--) { let s = x[i]; for (let k = i + 1; k < 6; k++) s -= L[k * 6 + i] * x[k]; x[i] = s / L[i * 6 + i]; }
    return x;
  }

  /**
   * Qualidade do alinhamento (nível mais fino): (1) resíduo mediano relativo ao contraste da imagem — bom alinhamento:
   * resíduo ~ ruído; rastreio perdido: ~ contraste — e (2) resíduo mediano em pixels ao longo do gradiente, só nas
   * bordas (cenas dominadas por parede lisa casam com qualquer imagem, mas as bordas não mentem). A mediana ignora
   * um objeto que se mexe sozinho (até ~40% dos pixels).
   */
  _quality(p) {
    const w = this.W[0], h = this.H[0], cur = this.cur[0], prev = this.prev[0];
    const cx = (w - 1) / 2, cy = (h - 1) / 2, A = 1 + p.a, B = p.b, g = 1 + p.dg, c = p.c;
    const hist = this._hist || (this._hist = new Uint32Array(256)); hist.fill(0);
    const dh = this._dh || (this._dh = new Uint32Array(64)); dh.fill(0);      // resíduo em "pixels" ao longo do gradiente (bins de 0,25 px)
    let n = 0, ninf = 0, sc = 0, scc = 0, sp = 0, spp = 0;
    for (let y = 2; y < h - 2; y++) {
      const yc = y - cy;
      for (let x = 2; x < w - 2; x++) {
        const xc = x - cx;
        const xp = A * xc - B * yc + p.tx + cx, yp = B * xc + A * yc + p.ty + cy;
        if (xp < 1 || yp < 1 || xp >= w - 2 || yp >= h - 2) continue;
        const x0 = xp | 0, y0 = yp | 0, fx = xp - x0, fy = yp - y0, i = y0 * w + x0;
        const pv = g * (prev[i] * (1 - fx) * (1 - fy) + prev[i + 1] * fx * (1 - fy) + prev[i + w] * (1 - fx) * fy + prev[i + w + 1] * fx * fy) + c;
        const cv = cur[y * w + x];
        let r = cv - pv; if (r < 0) r = -r;
        hist[r > 255 ? 255 : r | 0]++;
        // só os pixels informativos (bordas) dizem se o alinhamento é real: áreas lisas "casam" com qualquer imagem
        const gx = 0.5 * (cur[y * w + x + 1] - cur[y * w + x - 1]), gy = 0.5 * (cur[(y + 1) * w + x] - cur[(y - 1) * w + x]);
        const gm = Math.sqrt(gx * gx + gy * gy);
        if (gm > 5) { const d = r / gm; dh[d >= 16 ? 63 : (d * 4) | 0]++; ninf++; }
        n++; sc += cv; scc += cv * cv; sp += pv; spp += pv * pv;
      }
    }
    const total = (w - 4) * (h - 4);
    if (n < 50) return { ncc: 0, rrel: 9, flat: false, validFrac: n / total, dmed: 99, ninf: 0 };
    const mc = sc / n, mp = sp / n;
    const vc = scc / n - mc * mc, vp = spp / n - mp * mp;
    const flat = vc < 9 || vp < 9;                    // desvio padrão < 3 níveis: nada para rastrear
    let acc = 0, med = 0; const half = n / 2;
    for (let k = 0; k < 256; k++) { acc += hist[k]; if (acc >= half) { med = k + 0.5; break; } }
    const rrel = flat ? 0 : med / Math.max(1e-6, 0.6745 * Math.sqrt(vc));
    let dmed = 0;
    if (ninf >= 40) { let a = 0; for (let k = 0; k < 64; k++) { a += dh[k]; if (a >= ninf / 2) { dmed = (k + 0.5) / 4; break; } } }
    return { ncc: Math.max(0, 1 - 0.5 * rrel * rrel), rrel, flat, validFrac: n / total, dmed, ninf };
  }
}
