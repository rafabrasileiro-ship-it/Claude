// Constantes do produto.
export const ALBUM = 'Vivacril Teste de Cor';
export const SOFTWARE = 'Vivacril Teste de Cor';
export const WHATSAPP_NUMBER = '5516993018137';            // (16) 99301-8137
export const EMAIL = 'vendas@amx.ind.br';
export const SITE = 'https://tintasvivacril.com/';

const SURFACE_TEXT = { wall: 'parede', ceiling: 'teto', floor: 'piso' };

/** "parede", "parede e piso", "parede, teto e piso": só o que estava marcado em "Pintar"; '' se nada. */
export function surfacePhrase(surfaces) {
  const list = ['wall', 'ceiling', 'floor'].filter((k) => surfaces && surfaces[k]).map((k) => SURFACE_TEXT[k]);
  return list.length <= 1 ? list.join('') : `${list.slice(0, -1).join(', ')} e ${list[list.length - 1]}`;
}

/**
 * Texto do pedido de orçamento (WhatsApp, e-mail e folha de compartilhar). A primeira frase é a mesma de antes; embaixo vão os
 * dados que o vendedor sempre pergunta: superfície, área (em branco, para a pessoa preencher) e o link da linha no site.
 * @param o {color, line, surfaces?: {wall,ceiling,floor}, url?, items?: [{surface, color, line, url}]} `items` com duas ou mais
 *   superfícies de cores diferentes: uma linha para cada
 */
export const quoteMessage = ({ color = '', line = '', surfaces, url, items = [] } = {}) => {
  if (new Set(items.map((i) => `${i.color}|${i.line}`)).size > 1) {
    const cap = (s) => s[0].toUpperCase() + s.slice(1);
    const rows = items.map((i) => `• ${cap(SURFACE_TEXT[i.surface])}: ${i.color} (${i.line})`);
    const urls = [...new Set(items.map((i) => i.url).filter(Boolean))].map((u) => `• Produto: ${u}`);
    return `Olá Vivacril! Testei estas cores pelo app Vivacril Teste de Cor e gostaria de um orçamento.\n\n${[...rows, '• Área aproximada: ____ m²', ...urls].join('\n')}`;
  }
  const where = surfacePhrase(surfaces);
  const details = [
    where && `• Superfície: ${where}`,
    '• Área aproximada: ____ m²',
    url && `• Produto: ${url}`,
  ].filter(Boolean);
  return `Olá Vivacril! Testei a cor ${color} da linha ${line} pelo app Vivacril Teste de Cor e gostaria de um orçamento.\n\n${details.join('\n')}`;
};

export const whatsappUrl = (text) => `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;

export const stamp = (d = new Date()) => {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
};

/** Nome de arquivo seguro (mantém letras acentuadas). */
export const safeName = (s) => String(s).replace(/[^A-Za-z0-9À-ÿ]+/g, '-').replace(/^-+|-+$/g, '');
