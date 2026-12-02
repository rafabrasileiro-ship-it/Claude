// Divisória Antes | Depois ("cortina"): geometria pura, em pixels CSS da camada de gestos (largura `width`).
// A divisória vai de 0 (tudo pintado) a 1 (tudo original); a alça (bolinha com setas) acompanha a linha, mas nunca sai da tela.

export const GRAB_PX = 40;        // alcance do toque em volta da linha e da alça (faixa de 80 px: dedo trêmulo também pega)
export const EDGE_MARGIN = 40;    // o centro da alça fica pelo menos a esta distância das bordas (longe do gesto "voltar" do sistema)
export const SNAP_PX = EDGE_MARGIN + 4;   // perto da borda a divisória gruda nela: dá para chegar a "tudo pintado" / "tudo original"
export const CENTER_SNAP_PX = 10;         // perto do meio também gruda: voltar à tela dividida 50/50 não exige pontaria
export const KEY_STEP = 0.05;             // teclado (computador): setas ← → andam 5%; com Shift, 20%
export const KEY_STEP_BIG = 0.2;

export function clampSplit(v) {
  if (!Number.isFinite(v)) return 0.5;
  return Math.min(1, Math.max(0, v));
}

/** Centro da alça (px): a linha em si, a não ser perto das bordas, onde a alça fica inteira dentro da tela. */
export function knobCenter(split, width) {
  if (!(width > 0)) return 0;
  const lo = Math.min(EDGE_MARGIN, width / 2), hi = Math.max(width - EDGE_MARGIN, width / 2);
  return Math.min(hi, Math.max(lo, clampSplit(split) * width));
}

/**
 * Um toque em [x] pega a divisória? Devolve o deslocamento entre o dedo e a alça (ou a linha, a que estiver mais perto),
 * para a divisória não "pular" para baixo do dedo ao começar o arrasto; `null` se o toque está longe das duas.
 */
export function grabOffset(x, split, width) {
  if (!(width > 0)) return null;
  const dl = x - clampSplit(split) * width;
  const dk = x - knobCenter(split, width);
  if (Math.abs(dl) > GRAB_PX && Math.abs(dk) > GRAB_PX) return null;
  return Math.abs(dk) <= Math.abs(dl) ? dk : dl;
}

/** Nova posição (0..1) com o dedo em [x] e o deslocamento de pega [grab]; com ímã nas duas bordas e no meio. */
export function dragSplit(x, grab, width) {
  if (!(width > 0)) return 0.5;
  const c = x - grab;
  if (c <= SNAP_PX) return 0;
  if (c >= width - SNAP_PX) return 1;
  if (Math.abs(c - width / 2) <= CENTER_SNAP_PX) return 0.5;
  return c / width;
}

/** Teclado: anda [steps] passos para a direita (positivo) ou esquerda (negativo), sempre entre 0 e 1. */
export function nudgeSplit(split, steps, step = KEY_STEP) {
  const v = Math.round((clampSplit(split) + steps * step) * 1e6) / 1e6;
  return clampSplit(v);
}
