// Zoom da revisão (puro): {s: escala, x, y: centro da vista em 0..1 do recorte}.
export const MAX_ZOOM = 6;
export const NO_ZOOM = Object.freeze({ s: 1, x: 0.5, y: 0.5 });

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/**
 * Multiplica o zoom mantendo o ponto (nx, ny) da tela (0..1) sob os dedos, e depois anda (dx, dy) em frações da tela.
 * A vista nunca sai da imagem.
 */
export function zoomBy(z, factor, nx = 0.5, ny = 0.5, dx = 0, dy = 0) {
  let s = clamp(z.s * factor, 1, MAX_ZOOM);
  if (s < 1.02) s = 1;                                      // quase 1: encaixa, para não sobrar uma vista levemente cortada
  const x = z.x + (nx - 0.5) * (1 / z.s - 1 / s) - dx / s, y = z.y + (ny - 0.5) * (1 / z.s - 1 / s) - dy / s, h = 0.5 / s;
  return { s, x: clamp(x, h, 1 - h), y: clamp(y, h, 1 - h) };
}
