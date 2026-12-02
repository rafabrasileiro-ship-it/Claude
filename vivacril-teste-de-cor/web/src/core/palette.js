// Paleta completa do catálogo (puro, testado em Node): cores únicas, famílias de tom e busca.
// O catálogo repete as mesmas cores em várias linhas (42 cores iguais em 4 linhas): aqui cada cor aparece UMA vez e guarda
// em quais linhas ela existe. Duas cores só são "a mesma" se tiverem o mesmo hex E o mesmo nome (ex.: "Prata" tem 3 tons).
import { hexToOklab, oklabToLch } from './color.js';

/** Famílias de tom, na ordem em que aparecem em "Todas as cores". */
export const TONES = [
  { id: 'brancos', label: 'Brancos' },
  { id: 'cinzas', label: 'Cinzas' },
  { id: 'pretos', label: 'Pretos e grafites' },
  { id: 'beges', label: 'Beges e marrons' },
  { id: 'vermelhos', label: 'Vermelhos e terracotas' },
  { id: 'amarelos', label: 'Amarelos e dourados' },
  { id: 'verdes', label: 'Verdes' },
  { id: 'azuis', label: 'Azuis e violetas' },
];

/**
 * Limiares medidos nas 118 cores do catálogo (OKLCH): abaixo de NEUTRAL_C a cor parece "sem tom" (cinza); SATURATED_C separa
 * o bege/marrom suave do amarelo ou vermelho de verdade. Mudar estes números muda em que grupo cada cor cai.
 */
export const NEUTRAL_C = 0.018;
export const SATURATED_C = 0.06;
const WHITE_L = 0.90;           // claridade mínima de um "branco" (inclui off-whites e cremes de croma baixo)
const WHITE_MAX_C = 0.04;
const BLACK_L = 0.50;           // neutros mais escuros que isto são "pretos e grafites"

/** Família de tom de uma cor em OKLCH ({L, C, h}). */
export function toneOf({ L, C, h }) {
  if (L >= WHITE_L && C < WHITE_MAX_C) return 'brancos';
  if (C < NEUTRAL_C) return L < BLACK_L ? 'pretos' : 'cinzas';
  if (C >= SATURATED_C) {
    if (h < 50 || h >= 340) return 'vermelhos';        // vermelho, terracota, rosa
    if (h < 110) return 'amarelos';                    // amarelo, dourado, laranja
    if (h < 190) return 'verdes';
    return 'azuis';
  }
  // croma baixo e com tom: terrosos quentes viram bege/marrom; o resto segue o matiz
  if (h >= 30 && h < 112) return 'beges';
  if (h < 30 || h >= 340) return 'vermelhos';
  if (h < 190) return 'verdes';
  return 'azuis';
}

/** Minúsculas e sem acento: "Cinza Pérola" casa com "perola". */
export const normalizeText = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/** Chave de uma cor única: mesmo hex e mesmo nome. */
export const entryKey = (color) => `${String(color.hex).toUpperCase()}|${color.name}`;

/**
 * @param products catálogo já interpretado (`parseCatalog`)
 * @returns cores únicas, na ordem do catálogo: {key, name, hex, lrv, lab, L, C, h, tone, lines:[{product,color}], ambiguous, search}
 */
export function buildPalette(products) {
  const byKey = new Map();
  for (const product of products) {
    for (const color of product.colors) {
      const key = entryKey(color);
      let e = byKey.get(key);
      if (!e) {
        const lab = hexToOklab(color.hex);
        const lch = oklabToLch(lab);
        e = { key, name: color.name, hex: String(color.hex).toUpperCase(), lrv: color.lrv, lab, L: lch.L, C: lch.C, h: lch.h, tone: toneOf(lch), lines: [], ambiguous: false, search: '' };
        byKey.set(key, e);
      }
      e.lines.push({ product, color });
    }
  }
  const palette = [...byKey.values()];
  const names = new Map();
  for (const e of palette) names.set(e.name, (names.get(e.name) || 0) + 1);
  const toneLabel = Object.fromEntries(TONES.map((t) => [t.id, t.label]));
  for (const e of palette) {
    e.ambiguous = names.get(e.name) > 1;       // mesmo nome, tons diferentes (ex.: "Prata"): a tela mostra também a linha
    e.search = normalizeText([e.name, toneLabel[e.tone], ...e.lines.map((l) => l.product.name)].join(' '));
  }
  return palette;
}

/** A entrada da paleta que corresponde a uma cor do catálogo (ou null). */
export const findEntry = (palette, color) => {
  const key = entryKey(color);
  return palette.find((e) => e.key === key) || null;
};

/** Em qual linha aplicar a cor: a linha atual se ela tiver a cor; senão a primeira linha do catálogo que a tenha. */
export const lineFor = (entry, currentProduct) => entry.lines.find((l) => l.product === currentProduct) || entry.lines[0];

/** Filtra por família ('todos' = todas) e pelo texto digitado (todas as palavras precisam aparecer: nome, linha ou família). */
export function filterPalette(palette, { tone = 'todos', query = '' } = {}) {
  const tokens = normalizeText(query).split(/\s+/).filter(Boolean);
  return palette.filter((e) => (tone === 'todos' || e.tone === tone) && tokens.every((t) => e.search.includes(t)));
}

/** Agrupa por família (só as que têm cores); dentro de cada uma, da mais clara para a mais escura. */
export function groupByTone(entries) {
  const groups = [];
  for (const tone of TONES) {
    const list = entries.filter((e) => e.tone === tone.id).sort((a, b) => b.L - a.L || a.name.localeCompare(b.name, 'pt-BR'));
    if (list.length) groups.push({ tone, entries: list });
  }
  return groups;
}
