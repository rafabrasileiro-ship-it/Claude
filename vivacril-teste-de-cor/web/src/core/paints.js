// Que tinta vai em cada superfície (puro, testado em Node). Com uma superfície marcada, a cor escolhida é dela. Com duas ou três, cada
// uma tem a sua, e a pessoa escolhe em qual está mexendo. Uma superfície recém-marcada começa com a cor que está na tela.
export const ORDER = ['wall', 'ceiling', 'floor'];          // mesma ordem das camadas do shader

export class SurfacePaints {
  constructor(enabled = { wall: true }) {
    this.map = { wall: null, ceiling: null, floor: null };   // {product, color}
    this.enabled = {};
    this.touched = new Set();                               // superfícies cuja cor foi escolhida a dedo
    this.active = 'wall';
    this.setEnabled(enabled);
  }

  get list() { return ORDER.filter((k) => this.enabled[k]); }
  get multi() { return this.list.length > 1; }
  get current() { return this.map[this.active]; }
  get activeIndex() { return ORDER.indexOf(this.active); }

  setEnabled(enabled) {
    const before = this.enabled, shown = this.map[this.active];
    this.enabled = Object.fromEntries(ORDER.map((k) => [k, !!enabled[k]]));
    for (const k of this.list) if (!before[k] && !(this.map[k] && this.touched.has(k))) this.map[k] = shown;
    if (!this.enabled[this.active] && this.list.length) this.active = this.list[0];
  }

  /** Muda a superfície que recebe a próxima cor. false se ela não está marcada. */
  activate(k) { if (!this.enabled[k]) return false; this.active = k; return true; }

  /** Cor escolhida para a superfície ativa. */
  pick(product, color) {
    this.map[this.active] = { product, color };
    if (this.multi) this.touched.add(this.active);           // sobrevive a desmarcar e marcar de novo
  }

  /** Tinta de cada camada do shader; as desmarcadas repetem a ativa (não aparecem). */
  layers() { return ORDER.map((k) => (this.enabled[k] && this.map[k]) || this.current); }

  /** [{surface, product, color}] das superfícies marcadas. */
  entries() { return this.list.map((surface) => ({ surface, ...this.map[surface] })); }

  toRefs() { return Object.fromEntries(this.entries().map((e) => [e.surface, { p: e.product.id, c: e.color.name }])); }

  /** Restaura de um teste guardado; cores que saíram do catálogo são ignoradas. */
  fromRefs(refs, products) {
    for (const k of ORDER) {
      const r = refs && refs[k], product = r && products.find((p) => p.id === r.p), color = product && product.colors.find((c) => c.name === r.c);
      if (color) { this.map[k] = { product, color }; this.touched.add(k); }
    }
  }
}
