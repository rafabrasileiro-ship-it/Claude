// Utilitários de DOM.
export const $ = (id) => document.getElementById(id);

export function show(el, visible) {
  if (visible) el.removeAttribute('hidden'); else el.setAttribute('hidden', '');
}

export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') el.className = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return el;
}

let bannerTimer = null;
/** Há uma mensagem na barra de aviso agora? (as dicas automáticas esperam o aviso atual sumir) */
export const bannerVisible = () => !$('banner').hasAttribute('hidden');
/** Mensagem temporária no topo da tela. */
export function say(msg, ms = 6000) {
  const b = $('banner');
  b.textContent = msg;
  show(b, true);
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => show(b, false), ms);
}
