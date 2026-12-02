// Conversões e heurísticas de cor (puras, testáveis em Node). O pipeline pesado roda no shader.

export function srgbToLinear(c) {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

/** Tabela 8 bits -> linear, curva exata IEC 61966-2-1. */
export const SRGB_TO_LINEAR = (() => {
  const t = new Float32Array(256);
  for (let i = 0; i < 256; i++) t[i] = srgbToLinear(i / 255);
  return t;
})();

export function lumaLinear(r, g, b) {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** "#RRGGBB" -> [r, g, b] em sRGB 0..1. */
export function hexToRgb(hex) {
  const h = String(hex).replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(h)) throw new Error(`hex inválido: ${hex}`);
  const v = parseInt(h, 16);
  return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
}

/** LRV aproximado = luminância relativa Y (D65) x 100. */
export function lrvFromHex(hex) {
  const [r, g, b] = hexToRgb(hex).map(srgbToLinear);
  return Math.round(lumaLinear(r, g, b) * 100);
}

/** LRV 0..1 limitado ao intervalo que o shader aceita (0.05..0.95). */
export function lrvFraction(lrv) {
  return Math.min(0.95, Math.max(0.05, lrv / 100));
}

/**
 * Intensidade luminosa estimada do cômodo (0.6..1.3) a partir da luminância linear média da parede
 * vista pela câmera já auto-exposta: parede média (~0.45) => 1.0.
 */
export function autoExposure(wallMeanLuma) {
  const e = 0.6 + (wallMeanLuma - 0.1) * (0.7 / 0.6);
  return Math.min(1.3, Math.max(0.6, e));
}

// ---------- Oklab / OKLCH (mesmas matrizes do shader: o app compara cores do jeito que o shader as pinta) ----------

/** RGB LINEAR (0..1) -> [L, a, b] em Oklab. */
export function linearToOklab(r, g, b) {
  const l = Math.cbrt(Math.max(0, 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b));
  const m = Math.cbrt(Math.max(0, 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b));
  const s = Math.cbrt(Math.max(0, 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b));
  return [
    0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s,
  ];
}

/** "#RRGGBB" -> [L, a, b] em Oklab. */
export function hexToOklab(hex) {
  const [r, g, b] = hexToRgb(hex).map(srgbToLinear);
  return linearToOklab(r, g, b);
}

/** [L, a, b] -> {L, C, h}: claridade, croma e matiz em graus (0..360). */
export function oklabToLch([L, a, b]) {
  const C = Math.hypot(a, b);
  let h = (Math.atan2(b, a) * 180) / Math.PI;
  if (h < 0) h += 360;
  return { L, C, h };
}

/** Distância entre duas cores em Oklab: ~0,02 é a menor diferença que o olho nota; acima de ~0,1 já são cores distintas. */
export function oklabDistance(p, q) {
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}
