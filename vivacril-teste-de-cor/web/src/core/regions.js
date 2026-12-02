// Exclusão de objetos por toque (puro, testado em Node): do ponto tocado, cresce uma região de cor parecida que para nas
// bordas; se ela vaza (cobre uma fatia grande do quadro, ex.: uma porta branca numa parede branca) cai num disco ao redor
// do toque. Também há o pincel (disco) para arrastar o dedo sobre o objeto.

/** Reduz RGBA (srcN x srcN) para n x n por média de caixa (srcN múltiplo de n). */
export function downsampleRGBA(src, srcN, n, out = new Uint8ClampedArray(n * n * 4)) {
  const k = srcN / n, kk = Math.max(1, Math.round(k));
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      let r = 0, g = 0, b = 0, c = 0;
      for (let j = 0; j < kk; j++) {
        const row = (Math.min(srcN - 1, Math.floor(y * k) + j) * srcN + Math.floor(x * k)) * 4;
        for (let i = 0; i < kk; i++) { const o = row + i * 4; r += src[o]; g += src[o + 1]; b += src[o + 2]; c++; }
      }
      const o = (y * n + x) * 4;
      out[o] = r / c; out[o + 1] = g / c; out[o + 2] = b / c; out[o + 3] = 255;
    }
  }
  return out;
}

/** Disco de raio r (px da máscara) centrado em (cx,cy) px: Uint8 n*n. */
export function discRegion(n, cx, cy, r, out = new Uint8Array(n * n)) {
  const r2 = r * r;
  for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(n - 1, Math.ceil(cy + r)); y++) {
    for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(n - 1, Math.ceil(cx + r)); x++) {
      if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r2) out[y * n + x] = 1;
    }
  }
  return out;
}

/**
 * Região conexa de cor parecida em torno da semente.
 * @param rgba n*n*4 (RGBA já reduzido ao tamanho da máscara)
 * @param opts tol: diferença máxima (por canal) para a cor média da semente; step: diferença máxima entre vizinhos
 *             (para na borda de um objeto); maxFrac: fração máxima do quadro (acima disso o crescimento é considerado um vazamento)
 * @returns {{region:Uint8Array, area:number, capped:boolean}}
 */
export function growRegion(rgba, n, sx, sy, { tol = 30, step = 14, maxFrac = 0.25 } = {}) {
  sx = Math.min(n - 1, Math.max(0, Math.floor(sx))); sy = Math.min(n - 1, Math.max(0, Math.floor(sy)));
  let sr = 0, sg = 0, sb = 0, sc = 0;
  for (let y = Math.max(0, sy - 1); y <= Math.min(n - 1, sy + 1); y++) {
    for (let x = Math.max(0, sx - 1); x <= Math.min(n - 1, sx + 1); x++) { const o = (y * n + x) * 4; sr += rgba[o]; sg += rgba[o + 1]; sb += rgba[o + 2]; sc++; }
  }
  sr /= sc; sg /= sc; sb /= sc;
  const region = new Uint8Array(n * n), stack = new Int32Array(n * n), limit = maxFrac * n * n;
  let sp = 0, area = 0;
  const start = sy * n + sx;
  region[start] = 1; stack[sp++] = start;
  while (sp > 0) {
    const p = stack[--sp];
    area++;
    if (area > limit) return { region, area, capped: true };
    const x = p % n, y = (p - x) / n, po = p * 4;
    const pr = rgba[po], pg = rgba[po + 1], pb = rgba[po + 2];
    for (let d = 0; d < 4; d++) {
      const qx = d === 0 ? x - 1 : d === 1 ? x + 1 : x, qy = d === 2 ? y - 1 : d === 3 ? y + 1 : y;
      if (qx < 0 || qy < 0 || qx >= n || qy >= n) continue;
      const q = qy * n + qx;
      if (region[q]) continue;
      const qo = q * 4, r = rgba[qo], g = rgba[qo + 1], b = rgba[qo + 2];
      if (Math.abs(r - sr) > tol || Math.abs(g - sg) > tol || Math.abs(b - sb) > tol) continue;
      if (Math.abs(r - pr) > step || Math.abs(g - pg) > step || Math.abs(b - pb) > step) continue;
      region[q] = 1; stack[sp++] = q;
    }
  }
  return { region, area, capped: false };
}

/**
 * Região a excluir para um toque em (nx,ny) 0..1: cresce por cor; se vazar ou ficar minúscula, usa um disco.
 * @returns {{region:Uint8Array, kind:'cor'|'disco', area:number}}
 */
export function objectAt(rgba, n, nx, ny) {
  const sx = nx * n, sy = ny * n;
  const grown = growRegion(rgba, n, sx, sy);
  const minArea = 0.002 * n * n;
  if (!grown.capped && grown.area >= minArea) {
    // fecha pequenos furos e dá uma folga de 1 px (a borda do objeto é suave)
    return { region: dilate(grown.region, n), kind: 'cor', area: grown.area };
  }
  const region = discRegion(n, sx, sy, 0.07 * n);
  let area = 0; for (let i = 0; i < region.length; i++) area += region[i];
  return { region, kind: 'disco', area };
}

function dilate(src, n) {
  const out = new Uint8Array(src);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (src[y * n + x]) continue;
      if ((x > 0 && src[y * n + x - 1]) || (x < n - 1 && src[y * n + x + 1]) || (y > 0 && src[(y - 1) * n + x]) || (y < n - 1 && src[(y + 1) * n + x])) out[y * n + x] = 1;
    }
  }
  return out;
}
