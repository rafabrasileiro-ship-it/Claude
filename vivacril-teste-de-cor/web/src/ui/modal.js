// Diálogo simples e acessível.
import { $, h } from './dom.js';

let current = null;

export function closeModal() {
  if (current) { current.el.remove(); current.onClose?.(); current = null; }
}

export const isModalOpen = () => current !== null;

/**
 * @param opts {title, body?:string|Node, content?:Node, list?:[{id, label, detail, onClick}] (escolhas em linhas largas), actions:[{label, primary?, onClick?, keepOpen?}], onClose?, className?}
 *   className: classe extra do painel (ex.: 'sheet' para a grade de cores, que rola por dentro)
 * @returns {{el:HTMLElement, setBody(text:string):void, close():void}}
 */
export function showModal({ title, body, content, list, actions = [], onClose, className = '' }) {
  closeModal();
  const bodyEl = h('div', { class: 'body' }, typeof body === 'string' ? body : body ?? '');
  bodyEl.hidden = !body;
  if (list) content = h('div', { class: 'menu' }, list.map((i) => h('button', { id: i.id, type: 'button', onclick: () => { closeModal(); i.onClick(); } }, h('b', {}, i.label), h('span', {}, i.detail))));
  const btns = h('div', { class: 'btns' }, actions.map((a) => h('button', {
    class: 'pill' + (a.primary ? ' primary' : ''), type: 'button',
    onclick: () => { if (!a.keepOpen) closeModal(); a.onClick?.(); },
  }, a.label)));
  const el = h('div', { class: 'modal-back', onclick: (e) => { if (e.target === el) closeModal(); } },
    h('div', { class: className ? `modal ${className}` : 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, h('h2', {}, title), bodyEl, content ?? '', btns));
  $('modalRoot').append(el);
  current = { el, onClose };
  return { el, setBody: (t) => { bodyEl.textContent = t; bodyEl.hidden = !t; }, close: closeModal };
}
