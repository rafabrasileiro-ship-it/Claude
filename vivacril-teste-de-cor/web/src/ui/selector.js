// Seletor inferior: nome da cor, ★ favorita, conta-gotas, "Todas as cores", faixa de cores e faixa de linhas (polegar alcança).
// Separa a VISTA (o que a faixa de cores mostra: uma linha do catálogo, "Recentes" ou "Favoritas") da SELEÇÃO (produto + cor que
// está pintando). Trocar de linha mantém a mesma cor quando a nova linha tem essa cor (ver a Cafe no Grafiato e na Textura
// Acrílica sem procurar de novo); "Recentes" e "Favoritas" guardam cores de linhas diferentes lado a lado.
import { h } from './dom.js';
import { refOf, resolveRefs } from '../core/prefs.js';
import { entryKey, lineFor } from '../core/palette.js';

const DWELL_MS = 2500;      // a cor só entra em "Recentes" se ficar escolhida por este tempo: passar o dedo pela faixa não enche a lista

export class PaintSelector {
  /**
   * @param o {nameEl, metaEl, swatchesEl, chipsEl, favBtn, prefs, onChange(p, c), onUserPick?(p, c), dwellMs?}
   *   onChange: a cor mudou (por qualquer motivo); onUserPick: a PESSOA escolheu (não a seleção inicial)
   */
  constructor({ nameEl, metaEl, swatchesEl, chipsEl, favBtn, prefs, onChange, onUserPick, dwellMs = DWELL_MS }) {
    Object.assign(this, { nameEl, metaEl, swatchesEl, chipsEl, favBtn, prefs, onChange, onUserPick, dwellMs });
    this.products = [];
    this.product = null; this.color = null;       // seleção
    this.view = null;                              // {kind:'line', product} | {kind:'recents'} | {kind:'favorites'}
    this._items = [];                              // o que a faixa de cores mostra: [{product, color}]
    this._pending = null;                          // cor escolhida que ainda não virou "recente"
    this._timer = null;
  }

  setCatalog(products) {
    this.products = products;
    this._renderChips();
    if (products.length) this._select(products[0], products[0].colors[0], { view: { kind: 'line', product: products[0] }, user: false });
  }

  current() { return this.product && this.color ? { product: this.product, color: this.color } : null; }

  // ---- escolhas da pessoa ----
  /** Toque numa bolinha da faixa de cores. */
  selectColor(p, c) { this._select(p, c, { user: true }); }

  /** Toque numa linha da faixa de baixo: mostra as cores dela e mantém a cor atual se a linha a tiver. */
  selectLine(p) {
    const key = this.color ? entryKey(this.color) : null;
    const keep = key && p.colors.find((c) => entryKey(c) === key);
    this._select(p, keep || p.colors[0], { view: { kind: 'line', product: p }, user: true, reveal: true });
  }

  /** Uma cor da paleta ("Todas as cores" ou conta-gotas): vai para a linha atual se ela tiver a cor, senão para a primeira que tiver. */
  selectEntry(entry) {
    const line = lineFor(entry, this.product);
    this._select(line.product, line.color, { view: { kind: 'line', product: line.product }, user: true, reveal: true });
  }

  /** Mostra uma tinta que já está em uso (outra superfície, teste reaberto): não é uma escolha nova. */
  display(product, color) {
    this.product = product; this.color = color;
    this.view = { kind: 'line', product };
    this._renderStrip();
    this._mark({ reveal: true });
  }

  /** "Recentes" / "Favoritas": só muda o que a faixa mostra (a cor continua a mesma até a pessoa tocar numa bolinha). */
  showView(kind) {
    this.view = { kind };
    this._renderStrip();
    this._mark({ reveal: true });
  }

  // ---- favoritas e recentes ----
  isFavorite() { return !!this.product && this.prefs.isFavorite(refOf(this.product, this.color)); }

  /** ★: guarda ou tira a cor atual das favoritas. @returns true se agora é favorita */
  toggleFavorite() {
    if (!this.product) return false;
    const now = this.prefs.toggleFavorite(refOf(this.product, this.color));
    this._renderChips();
    if (this.view.kind === 'favorites') {
      if (!this.prefs.favorites.length) this.view = { kind: 'line', product: this.product };    // acabaram: volta para a linha da cor
      this._renderStrip();
    }
    this._mark({});
    return now;
  }

  /** Grava já a cor atual em "Recentes" (ao tirar a foto ou enviar: a cor que valeu nunca fica de fora). */
  flushRecent() {
    clearTimeout(this._timer); this._timer = null;
    if (!this._pending) return;
    const had = this.prefs.recents.length;
    this.prefs.pushRecent(this._pending);
    this._pending = null;
    if (!had) this._renderChips();                // apareceu o primeiro "Recentes"
  }

  // ---- núcleo ----
  _select(p, c, { view, user, reveal } = {}) {
    this.product = p; this.color = c;
    const viewChanged = !!view;
    if (view) this.view = view;
    if (viewChanged) this._renderStrip();
    this._mark({ reveal: reveal || viewChanged });
    if (user) {
      this._pending = refOf(p, c);
      clearTimeout(this._timer);
      this._timer = setTimeout(() => this.flushRecent(), this.dwellMs);
      this.onUserPick?.(p, c);
    }
    this.onChange?.(p, c);
  }

  _viewItems() {
    const v = this.view;
    if (!v) return [];
    if (v.kind === 'line') return v.product.colors.map((color) => ({ product: v.product, color }));
    return resolveRefs(v.kind === 'recents' ? this.prefs.recents : this.prefs.favorites, this.products);
  }

  _renderStrip() {
    this._items = this._viewItems();
    const sw = this._items.map((it, i) => h('button', {
      class: 'swatch', type: 'button', 'data-i': i, 'aria-label': it.color.name, title: it.color.name,
      style: `background:${it.color.hex}`, onclick: () => this.selectColor(it.product, it.color),
    }));
    if (!sw.length) sw.push(h('div', { class: 'empty' }, this.view.kind === 'favorites' ? 'Toque na estrela para guardar as cores de que você gostou.' : 'As cores que você usar aparecem aqui.'));
    this.swatchesEl.replaceChildren(...sw);
    this.swatchesEl.scrollLeft = 0;
  }

  _renderChips() {
    const before = this.chipsEl.scrollWidth;
    const chip = (attrs, label) => h('button', { class: 'pill', type: 'button', ...attrs }, label);
    const chips = [];
    if (this.prefs.recents.length) chips.push(chip({ 'data-view': 'recents', onclick: () => this.showView('recents') }, 'Recentes'));
    if (this.prefs.favorites.length) chips.push(chip({ 'data-view': 'favorites', onclick: () => this.showView('favorites') }, '★ Favoritas'));
    for (const p of this.products) chips.push(chip({ 'data-id': p.id, onclick: () => this.selectLine(p) }, p.shortName));
    this.chipsEl.replaceChildren(...chips);
    if (this.chipsEl.scrollLeft > 0) this.chipsEl.scrollLeft += this.chipsEl.scrollWidth - before;   // não faz a faixa "pular" quando surge um chip novo
    this._markChips({});
  }

  /** Reflete a seleção na tela: bolinha marcada, nome, estrela e chips. */
  _mark({ reveal }) {
    const idx = this._items.findIndex((it) => it.product === this.product && it.color === this.color);
    Array.from(this.swatchesEl.querySelectorAll('.swatch')).forEach((el, i) => {
      const on = i === idx;
      el.classList.toggle('on', on);
      el.setAttribute('aria-pressed', String(on));
      if (on && reveal) el.scrollIntoView({ block: 'nearest', inline: 'center' });
    });
    const c = this.color, p = this.product;
    if (c && p) {
      this.nameEl.textContent = c.name;
      this.metaEl.textContent = `LRV ${c.lrv}% · ${p.shortName}`;
      const fav = this.isFavorite();
      this.favBtn.classList.toggle('on', fav);
      this.favBtn.setAttribute('aria-pressed', String(fav));
      this.favBtn.setAttribute('aria-label', fav ? 'Tirar das favoritas' : 'Guardar nas favoritas');
      this.favBtn.title = fav ? 'Tirar das favoritas' : 'Guardar nas favoritas';
    }
    this._markChips({ reveal });
  }

  _markChips({ reveal }) {
    for (const el of this.chipsEl.children) {
      const v = this.view;
      const on = !!v && (el.dataset.view ? v.kind === el.dataset.view : v.kind === 'line' && v.product.id === el.dataset.id);
      el.classList.toggle('on', on);
      if (on && reveal) el.scrollIntoView({ block: 'nearest', inline: 'center' });
    }
  }
}
