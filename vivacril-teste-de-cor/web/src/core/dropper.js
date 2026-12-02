// Conta-gotas (puro, testado em Node): lê a cor de um ponto da imagem e acha as cores do catálogo mais parecidas.
// A câmera vê a cor sob a luz do cômodo, então o resultado é "mais parecida", nunca "igual".
import { SRGB_TO_LINEAR, linearToOklab, oklabDistance } from './color.js';

/** Raio (px) da janela lida em volta do toque: ~2% do lado menor da imagem, para a média não ser só ruído da textura. */
export const patchRadius = (w, h) => Math.max(6, Math.round(Math.min(w, h) * 0.02));

/**
 * Média LINEAR RGB de uma janela quadrada de uma imagem RGBA 8 bits em torno de (fx, fy) (0..1, origem no canto superior esquerdo).
 * @param img {data:Uint8ClampedArray, width, height} (ImageData)
 * @returns [r, g, b] linear, ou null se a janela cair fora da imagem
 */
export function samplePatchLinear(img, fx, fy, radius) {
  const { data, width: w, height: h } = img;
  const cx = Math.round(fx * w), cy = Math.round(fy * h);
  const x0 = Math.max(0, cx - radius), x1 = Math.min(w - 1, cx + radius);
  const y0 = Math.max(0, cy - radius), y1 = Math.min(h - 1, cy + radius);
  let R = 0, G = 0, B = 0, n = 0;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const o = (y * w + x) * 4;
      R += SRGB_TO_LINEAR[data[o]]; G += SRGB_TO_LINEAR[data[o + 1]]; B += SRGB_TO_LINEAR[data[o + 2]];
      n++;
    }
  }
  return n ? [R / n, G / n, B / n] : null;
}

/** RGB linear 0..1 -> "#RRGGBB" (para mostrar a cor lida). */
export function linearToHex(r, g, b) {
  const enc = (v) => {
    v = Math.min(1, Math.max(0, v));
    const s = v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
    return Math.round(s * 255).toString(16).padStart(2, '0');
  };
  return ('#' + enc(r) + enc(g) + enc(b)).toUpperCase();
}

/** Distâncias Oklab que separam "muito parecida" / "parecida" / "só aproximada" (0,02 é o limite do que o olho nota). */
export const MATCH_VERY_CLOSE = 0.035;
export const MATCH_CLOSE = 0.08;

export const MATCH_LABEL = { muito: 'Muito parecida', boa: 'Parecida', aproximada: 'Só aproximada' };

export function matchLevel(dE) {
  return dE < MATCH_VERY_CLOSE ? 'muito' : dE < MATCH_CLOSE ? 'boa' : 'aproximada';
}

/**
 * As `n` cores da paleta mais próximas de uma cor lida.
 * @param palette `buildPalette(...)`
 * @param linear [r, g, b] linear lido na imagem (câmera ou foto)
 * @param opts.gains ganho por canal da calibração com folha branca (neutraliza a cor da luz do cômodo); sem calibração, null
 * @returns [{entry, dE, level}] do mais próximo ao mais distante, sem repetir o mesmo hex (a mesma cor em 4 linhas conta uma vez)
 */
export function nearestColors(palette, linear, { n = 3, gains = null } = {}) {
  const g = gains || [1, 1, 1];
  const lab = linearToOklab(Math.min(1, linear[0] * g[0]), Math.min(1, linear[1] * g[1]), Math.min(1, linear[2] * g[2]));
  const scored = palette.map((entry) => ({ entry, dE: oklabDistance(lab, entry.lab) }));
  scored.sort((a, b) => a.dE - b.dE);
  const out = [], seen = new Set();
  for (const s of scored) {
    if (seen.has(s.entry.hex)) continue;
    seen.add(s.entry.hex);
    out.push({ entry: s.entry, dE: s.dE, level: matchLevel(s.dE) });
    if (out.length >= n) break;
  }
  return out;
}
