// "Fotos": abrir uma imagem da galeria ou continuar um teste guardado no aparelho.
import { h } from './dom.js';
import { showModal, closeModal } from './modal.js';
import { MAX_PROJECTS } from '../storage/projects.js';

const when = (t) => new Date(t).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' });

export function testTile(t, onOpen) {
  return h('button', { class: 'test', type: 'button', 'aria-label': `Abrir o teste ${t.label}, ${when(t.date)}`, onclick: () => onOpen(t.id) },
    h('img', { src: t.thumb, alt: '' }), h('b', {}, t.label), h('span', {}, when(t.date)));
}

/** @param o {tests:[{id,date,thumb,label}], onGallery(), onOpen(id), onRemove(id) -> Promise} */
export function showPhotosSheet({ tests, onGallery, onOpen, onRemove }) {
  let list = tests, removing = false;
  const grid = h('div', { class: 'tests' });
  const open = (id) => { closeModal(); onOpen(id); };
  const edit = h('button', { class: 'pill', id: 'btnEditTests', type: 'button', onclick: () => { removing = !removing; render(); } });
  const render = () => {
    edit.textContent = removing ? 'Pronto' : 'Apagar testes';
    edit.hidden = !list.length;
    grid.replaceChildren(...(list.length
      ? list.map((t) => {
        const el = testTile(t, removing ? async (id) => { await onRemove(id); list = list.filter((x) => x.id !== id); if (!list.length) removing = false; render(); } : open);
        if (removing) { el.classList.add('del'); el.setAttribute('aria-label', `Apagar o teste ${t.label}`); }
        return el;
      })
      : [h('p', { class: 'sheet-empty' }, 'Cada foto que você testar aparece aqui, para continuar depois.')]));
  };
  render();
  showModal({
    title: 'Fotos',
    className: 'sheet',
    content: h('div', { class: 'sheet-body' },
      h('button', { class: 'pill primary wide', id: 'btnGallery', type: 'button', onclick: () => { closeModal(); onGallery(); } }, 'Escolher da galeria'),
      h('div', { class: 'tests-head' }, h('h3', { class: 'sheet-group' }, 'Meus testes'), edit),
      h('div', { class: 'sheet-grid' }, grid),
      h('p', { class: 'sheet-count' }, `Guardados só neste aparelho, os ${MAX_PROJECTS} mais recentes.`)),
    actions: [{ label: 'Fechar' }],
  });
}
