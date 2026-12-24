// "Comparar cores": a MESMA foto pintada com até 4 cores, lado a lado. Tocar numa imagem fica com aquela cor.
import { h, $, show, say } from './dom.js';
import { imageDataToCanvas } from '../storage/image.js';
import { MAX_COMPARE } from '../core/compare.js';

const LABEL_FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif';

/** Montagem das cores comparadas numa imagem só. @param cells [{canvas, name, line}] */
export function compareMontage(cells, title) {
  const cols = cells.length > 1 ? 2 : 1, rows = Math.ceil(cells.length / cols), { width: w, height: hh } = cells[0].canvas;
  const band = Math.max(44, Math.round(hh * 0.085)), gap = Math.max(6, Math.round(w * 0.012));
  const c = h('canvas'), ctx = c.getContext('2d');
  c.width = cols * w + (cols - 1) * gap; c.height = rows * (hh + band) + (rows - 1) * gap + band;
  ctx.fillStyle = '#18181B'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle';
  const fit = (text, weight, size, max) => {                     // o nome nunca passa da largura da própria foto
    do { ctx.font = `${weight} ${size}px ${LABEL_FONT}`; size--; } while (size > 9 && ctx.measureText(text).width > max);
  };
  cells.forEach((cell, i) => {
    const x = (i % cols) * (w + gap), y = Math.floor(i / cols) * (hh + band + gap);
    ctx.drawImage(cell.canvas, x, y);
    const text = `${cell.name}  •  ${cell.line}`;
    fit(text, 700, Math.round(band * 0.4), w - band * 0.6);
    ctx.fillText(text, x + band * 0.3, y + hh + band / 2);
  });
  fit(title, 400, Math.round(band * 0.38), c.width - band * 0.6);
  ctx.fillText(title, band * 0.3, c.height - band / 2);
  return c;
}

export class CompareScreen {
  /** @param o {render(entry) -> ImageData, pickColor(onPick), onUse(entry), onSave(cells), onShare(cells), lineOf(entry) -> string} */
  constructor(o) { Object.assign(this, o); this.root = $('compare'); this.entries = []; this.cells = []; }

  get open() { return !this.root.hidden; }

  show(entries, currentKey) {
    this.entries = entries.slice(0, MAX_COMPARE);
    this.currentKey = currentKey;
    show(this.root, true);
    this._render();
  }

  close() { show(this.root, false); this.root.replaceChildren(); this.cells = []; }

  _swap(i) {
    this.pickColor((entry) => {
      if (this.entries.some((e, j) => j !== i && e.key === entry.key)) { say('Essa cor já está na comparação.', 3000); return; }
      this.entries[i] = entry;
      this._render();
    });
  }

  _cell(entry, i) {
    const canvas = imageDataToCanvas(this.render(entry)), line = this.lineOf(entry);
    this.cells[i] = { canvas, name: entry.name, line };
    canvas.setAttribute('aria-hidden', 'true');
    return h('div', { class: 'cmp-cell' + (entry.key === this.currentKey ? ' on' : '') },
      h('button', { class: 'cmp-img', type: 'button', 'aria-label': `Ficar com ${entry.name}`, onclick: () => { this.close(); this.onUse(entry); } }, canvas),
      h('div', { class: 'cmp-bar' },
        h('span', { class: 'cmp-sw', style: `background:${entry.hex}` }),
        h('div', { class: 'cmp-tx' }, h('b', {}, entry.name), h('span', {}, line)),
        h('button', { class: 'pill', type: 'button', 'aria-label': `Trocar ${entry.name} por outra cor`, onclick: () => this._swap(i) }, 'Trocar')));
  }

  _render() {
    this.cells = [];
    this.root.replaceChildren(
      h('div', { class: 'cmp-top' }, h('b', {}, 'Comparar cores'), h('span', {}, 'Toque na imagem para ficar com a cor')),
      h('div', { class: 'cmp-grid' }, this.entries.map((e, i) => this._cell(e, i))),
      h('div', { class: 'cmp-actions' },
        h('button', { class: 'pill', id: 'cmpClose', type: 'button', onclick: () => this.close() }, 'Fechar'),
        h('button', { class: 'pill', id: 'cmpSave', type: 'button', onclick: () => this.onSave(this.cells) }, 'Salvar'),
        h('button', { class: 'pill primary grow', id: 'cmpShare', type: 'button', onclick: () => this.onShare(this.cells) }, 'Enviar comparação')));
  }
}
