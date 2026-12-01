// Catálogo de linhas/cores (shared/assets/catalog/vivacril_catalog.json) e texturas de acabamento.
import { hexToRgb, lrvFraction } from './core/color.js';

const base = () => new URL('./', document.baseURI);

export function parseCatalog(json) {
  return json.products.map((p) => ({
    ...p,
    shortName: p.name.split(' – ')[0].replace('Hidrorepelente', '').trim(),
    colors: p.colors.map((c) => ({ ...c, rgb: hexToRgb(c.hex), lrvFraction: lrvFraction(c.lrv) })),
  }));
}

export async function loadCatalog() {
  const r = await fetch(new URL('catalog/vivacril_catalog.json', base()));
  if (!r.ok) throw new Error('Não foi possível carregar o catálogo (' + r.status + ').');
  return parseCatalog(await r.json());
}

const patternCache = new Map();

/** Textura de relevo do acabamento como ImageBitmap (cacheada). */
export async function loadPattern(name) {
  if (!name) return null;
  if (!patternCache.has(name)) {
    patternCache.set(name, (async () => {
      const r = await fetch(new URL('textures/' + name, base()));
      if (!r.ok) throw new Error('textura ' + name + ': ' + r.status);
      return createImageBitmap(await r.blob());
    })());
  }
  return patternCache.get(name);
}
