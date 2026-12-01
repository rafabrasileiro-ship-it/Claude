// Diálogo simples e acessível.
import { $, h } from './dom.js';

let current = null;

export function closeModal() {
  if (current) { current.el.remove(); current.onClose?.(); current = null; }
}

export const isModalOpen = () => current !== null;

/**
 * @param opts {title, body?:string|Node, content?:Node, actions:[{label, primary?, onClick?, keepOpen?}], onClose?}
 * @returns {{el:HTMLElement, setBody(text:string):void, close():void}}
 */
export function showModal({ title, body, content, actions = [], onClose }) {
  closeModal();
  const bodyEl = h('div', { class: 'body' }, typeof body === 'string' ? body : body ?? '');
  const btns = h('div', { class: 'btns' }, actions.map((a) => h('button', {
    class: 'pill' + (a.primary ? ' primary' : ''), type: 'button',
    onclick: () => { if (!a.keepOpen) closeModal(); a.onClick?.(); },
  }, a.label)));
  const el = h('div', { class: 'modal-back', onclick: (e) => { if (e.target === el) closeModal(); } },
    h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true' }, h('h2', {}, title), bodyEl, content ?? '', btns));
  $('modalRoot').append(el);
  current = { el, onClose };
  return { el, setBody: (t) => { bodyEl.textContent = t; }, close: closeModal };
}
