// Duas folhas sobre a câmera: "Todas as cores" (grade por tom, com busca) e "Cor mais parecida" (resultado do conta-gotas).
import { h } from './dom.js';
import { showModal, closeModal } from './modal.js';
import { TONES, filterPalette, groupByTone, entryKey } from '../core/palette.js';
import { MATCH_LABEL } from '../core/dropper.js';

const linesText = (e) => (e.lines.length === 1 ? e.lines[0].product.shortName : `${e.lines[0].product.shortName} e mais ${e.lines.length - 1}`);

/**
 * "Todas as cores": todas as cores do catálogo (cada uma uma vez) agrupadas por tom, com busca por nome ou linha.
 * Tocar numa cor aplica e fecha. "Ver produto no site" abre a página da linha atual.
 * @param o {palette, current:{product,color}, isFavorite(entry), onPick(entry), onOpenProduct(product)}
 */
export function showColorSheet({ palette, current, isFavorite, onPick, onOpenProduct }) {
  const curKey = entryKey(current.color);
  let tone = 'todos';
  const search = h('input', {
    type: 'search', class: 'sheet-search', placeholder: 'Buscar por nome ou linha', 'aria-label': 'Buscar cor',
    autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'search',
  });
  const chips = h('div', { class: 'row scroll sheet-chips' });
  const grid = h('div', { class: 'sheet-grid' });
  const count = h('div', { class: 'sheet-count', role: 'status' });

  const tile = (e) => h('button', {
    class: 'tile' + (e.key === curKey ? ' on' : '') + (isFavorite(e) ? ' fav' : ''), type: 'button',
    'aria-label': `${e.name}, LRV ${e.lrv}%, ${linesText(e)}${isFavorite(e) ? ', favorita' : ''}`, title: `${e.name} · ${linesText(e)}`,
    onclick: () => { closeModal(); onPick(e); },
  },
  h('span', { class: 'tile-sw', style: `background:${e.hex}` }),
  h('span', { class: 'tile-nm' }, e.name),
  h('span', { class: 'tile-mt' }, e.ambiguous ? `LRV ${e.lrv}% · ${linesText(e)}` : `LRV ${e.lrv}%`));

  const renderChips = () => {
    const mk = (id, label, n) => h('button', {
      class: 'pill' + (tone === id ? ' on' : ''), type: 'button', 'data-tone': id,
      onclick: () => { tone = id; renderChips(); render(); },
    }, `${label} (${n})`);
    chips.replaceChildren(mk('todos', 'Todas', palette.length), ...TONES.map((t) => [t, palette.filter((e) => e.tone === t.id).length]).filter(([, n]) => n).map(([t, n]) => mk(t.id, t.label, n)));
  };

  const render = () => {
    const list = filterPalette(palette, { tone, query: search.value });
    const groups = groupByTone(list);
    grid.replaceChildren(...(groups.length
      ? groups.flatMap((g) => [h('h3', { class: 'sheet-group' }, g.tone.label), h('div', { class: 'tiles' }, g.entries.map(tile))])
      : [h('p', { class: 'sheet-empty' }, 'Nenhuma cor com esse nome. Tente outra palavra, ou use os grupos acima.')]));
    count.textContent = list.length === palette.length ? `${list.length} cores` : `${list.length} de ${palette.length} cores`;
    grid.scrollTop = 0;
  };

  search.addEventListener('input', () => { if (tone !== 'todos') { tone = 'todos'; renderChips(); } render(); });   // digitar procura em todas as famílias

  renderChips();
  render();
  const actions = [];
  if (current.product.url) actions.push({ label: 'Ver produto no site', keepOpen: true, onClick: () => onOpenProduct(current.product) });
  actions.push({ label: 'Fechar', primary: true });
  showModal({
    title: 'Todas as cores',
    className: 'sheet',
    content: h('div', { class: 'sheet-body' },
      h('p', { class: 'sheet-now' }, `Agora: ${current.color.name} · ${current.product.name}`),
      search, chips, count, grid),
    actions,
  });
  const on = grid.querySelector('.tile.on');
  if (on) on.scrollIntoView({ block: 'center' });          // a cor atual já aparece na grade
}

/**
 * Resultado do conta-gotas: a cor lida e as cores do catálogo mais parecidas. Tocar numa delas aplica e fecha.
 * @param o {hex: cor lida (já com a correção da calibração, se houver), matches: [{entry, dE, level}], calibrated, onPick(entry)}
 */
export function showMatchSheet({ hex, matches, calibrated, onPick }) {
  const list = matches.map(({ entry, level }) => h('button', {
    class: 'match', type: 'button', 'aria-label': `${entry.name}, ${MATCH_LABEL[level]}, ${linesText(entry)}`,
    onclick: () => { closeModal(); onPick(entry); },
  },
  h('span', { class: 'tile-sw', style: `background:${entry.hex}` }),
  h('span', { class: 'match-tx' },
    h('b', {}, entry.name),
    h('span', {}, `${MATCH_LABEL[level]} · LRV ${entry.lrv}%`),
    h('span', { class: 'dim' }, entry.lines.length === 1 ? `Linha ${linesText(entry)}` : `Em ${entry.lines.length} linhas`))));
  showModal({
    title: 'Cor mais parecida',
    body: calibrated
      ? 'É uma aproximação: a luz calibrada foi descontada, mas a câmera ainda muda um pouco a cor. Confira com a amostra física.'
      : 'É uma aproximação: a câmera vê a cor sob a luz do cômodo. Para mais fidelidade, use "Calibrar luz" antes.',
    content: h('div', {},
      h('div', { class: 'match-sample' }, h('span', { class: 'tile-sw big', style: `background:${hex}` }), h('b', {}, 'Cor lida na imagem')),
      ...list),
    actions: [{ label: 'Cancelar' }],
  });
}
