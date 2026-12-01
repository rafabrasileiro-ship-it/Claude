// Seletor inferior: nome/LRV da cor, faixa de cores da linha e faixa de linhas (polegar alcança).
import { h } from './dom.js';

export class PaintSelector {
  constructor({ labelEl, swatchesEl, chipsEl, onChange }) {
    this.labelEl = labelEl; this.swatchesEl = swatchesEl; this.chipsEl = chipsEl; this.onChange = onChange;
    this.products = []; this.product = null; this.color = null;
  }

  setCatalog(products) {
    this.products = products;
    this.chipsEl.replaceChildren(...products.map((p) => h('button', {
      class: 'pill', type: 'button', 'data-id': p.id, onclick: () => this.selectProduct(p),
    }, p.shortName)));
    if (products.length) this.selectProduct(products[0]);
  }

  current() { return this.product && this.color ? { product: this.product, color: this.color } : null; }

  selectProduct(p, colorIndex = 0) {
    this.product = p;
    for (const c of this.chipsEl.children) {
      const on = c.dataset.id === p.id;
      c.classList.toggle('on', on);
      if (on) c.scrollIntoView({ block: 'nearest', inline: 'center' });
    }
    this.swatchesEl.replaceChildren(...p.colors.map((c, i) => h('button', {
      class: 'swatch', type: 'button', 'aria-label': c.name, title: c.name,
      style: `background:${c.hex}`, onclick: () => this.selectColor(p, c),
    })));
    this.swatchesEl.scrollLeft = 0;
    this.selectColor(p, p.colors[colorIndex] ?? p.colors[0]);
  }

  selectColor(p, c) {
    this.color = c;
    const idx = p.colors.indexOf(c);
    Array.from(this.swatchesEl.children).forEach((el, i) => el.classList.toggle('on', i === idx));
    this.labelEl.textContent = `${c.name} · LRV ${c.lrv}% · ${p.shortName}`;
    this.onChange?.(p, c);
  }
}
