// Constantes do produto.
export const ALBUM = 'Vivacril Teste de Cor';
export const SOFTWARE = 'Vivacril Teste de Cor';
export const WHATSAPP_NUMBER = '5516993018137';            // (16) 99301-8137
export const EMAIL = 'vendas@amx.ind.br';
export const SITE = 'https://tintasvivacril.com/';

export const quoteMessage = (color, line) =>
  `Olá Vivacril! Testei a cor ${color} da linha ${line} na minha parede pelo app Vivacril Teste de Cor e gostaria de um orçamento.`;

export const whatsappUrl = (text) => `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;

export const stamp = (d = new Date()) => {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
};

/** Nome de arquivo seguro (mantém letras acentuadas). */
export const safeName = (s) => String(s).replace(/[^A-Za-z0-9À-ÿ]+/g, '-').replace(/^-+|-+$/g, '');
