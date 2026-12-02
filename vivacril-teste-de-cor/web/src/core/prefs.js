// Favoritas e Recentes guardadas no aparelho (puro, testado em Node: o armazenamento entra por parâmetro).
// Cada cor é uma referência {p: id da linha, c: nome da cor}: continua valendo se o catálogo mudar o hex, e some se a cor sair dele.
// O localStorage pode faltar ou lançar erro (janela privada, dados bloqueados): nesse caso tudo funciona só até fechar o app.

export const PREFS_KEY = 'vtdc-prefs-v1';
export const MAX_RECENTS = 12;
export const MAX_FAVORITES = 60;

/** O localStorage do navegador, ou null se não der para usar. */
export function safeStorage() {
  try {
    const s = globalThis.localStorage;
    if (!s) return null;
    s.setItem('vtdc-probe', '1');
    s.removeItem('vtdc-probe');
    return s;
  } catch (_) { return null; }
}

export const refOf = (product, color) => ({ p: product.id, c: color.name });
const sameRef = (a, b) => a.p === b.p && a.c === b.c;

function clean(list, max) {
  const out = [];
  for (const r of Array.isArray(list) ? list : []) {
    if (!r || typeof r.p !== 'string' || typeof r.c !== 'string') continue;
    if (out.some((o) => sameRef(o, r))) continue;
    out.push({ p: r.p, c: r.c });
    if (out.length >= max) break;
  }
  return out;
}

/** Referências -> {product, color} do catálogo atual; as que não existem mais são ignoradas. */
export function resolveRefs(refs, products) {
  const byId = new Map(products.map((p) => [p.id, p]));
  const out = [];
  for (const r of refs) {
    const product = byId.get(r.p);
    const color = product && product.colors.find((c) => c.name === r.c);
    if (product && color) out.push({ product, color });
  }
  return out;
}

export class Prefs {
  constructor(storage = safeStorage()) {
    this.storage = storage;
    this.favorites = [];      // a mais nova primeiro
    this.recents = [];        // a mais recente primeiro
    this._load();
  }

  _load() {
    try {
      const raw = this.storage && this.storage.getItem(PREFS_KEY);
      if (!raw) return;
      const o = JSON.parse(raw);
      this.favorites = clean(o.f, MAX_FAVORITES);
      this.recents = clean(o.r, MAX_RECENTS);
    } catch (_) { this.favorites = []; this.recents = []; }
  }

  _save() {
    try { if (this.storage) this.storage.setItem(PREFS_KEY, JSON.stringify({ f: this.favorites, r: this.recents })); }
    catch (_) { /* sem espaço ou bloqueado: segue só na memória */ }
  }

  isFavorite(ref) { return this.favorites.some((f) => sameRef(f, ref)); }

  /** Guarda ou remove dos favoritos. @returns true se agora é favorita */
  toggleFavorite(ref) {
    const had = this.isFavorite(ref);
    this.favorites = had ? this.favorites.filter((f) => !sameRef(f, ref)) : [{ p: ref.p, c: ref.c }, ...this.favorites].slice(0, MAX_FAVORITES);
    this._save();
    return !had;
  }

  /** Marca como usada agora: vai para o início, sem repetir. */
  pushRecent(ref) {
    this.recents = [{ p: ref.p, c: ref.c }, ...this.recents.filter((r) => !sameRef(r, ref))].slice(0, MAX_RECENTS);
    this._save();
  }

  clear() { this.favorites = []; this.recents = []; this._save(); }
}
