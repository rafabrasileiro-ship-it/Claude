// Comparação de cores (puro, testado em Node): que cores sugerir ao lado da atual.
import { entryKey, findEntry } from './palette.js';

export const MAX_COMPARE = 4;

/**
 * A cor atual, as favoritas e recentes, e, se faltar, as vizinhas do mesmo tom (uma mais clara, uma mais escura...).
 * @param saved cores já guardadas pela pessoa ({product, color}), a mais importante primeiro
 * @param product linha atual: as sugestões que existem nela vêm antes
 * @returns entradas da paleta, sem repetir a mesma cor
 */
export function suggestCompare(palette, current, saved = [], n = MAX_COMPARE, product = null) {
  const out = [], hex = new Set();
  const add = (e) => { if (e && out.length < n && !hex.has(e.hex)) { hex.add(e.hex); out.push(e); } };
  const cur = findEntry(palette, current);
  add(cur);
  for (const { color } of saved) add(findEntry(palette, color));
  if (cur) {
    const near = palette.filter((e) => e.key !== entryKey(current)).map((e) => ({ e, d: Math.hypot((e.L - cur.L) * 0.5, e.lab[1] - cur.lab[1], e.lab[2] - cur.lab[2]), l: Math.abs(e.L - cur.L) }));
    const here = ({ e }) => (product && e.lines.some((l) => l.product === product) ? 0 : 1);
    near.sort((a, b) => here(a) - here(b) || a.d - b.d);
    for (const { e, l } of near) if (l > 0.06) add(e);       // mesmo tom, claridade visivelmente diferente
    for (const { e } of near) add(e);
  }
  return out;
}
