// Oficina: escolhe a peça, compara os cinco níveis, paga com moedas e manda a cena (vitrine.js) montar.
import { PECAS, PRECOS, NIVEL_MAX, ATRIBUTOS, carroDe, niveisDe, precoAte, nomeDaPeca, fotoDaPeca } from './dados.js';

const NOTA = Object.fromEntries(ATRIBUTOS), $ = s => document.querySelector(s);
export const MOEDA = '<svg class="moeda" viewBox="-12 -12 24 24" aria-hidden="true"><circle r="11.5" fill="#c98a00"/><circle r="9.3" fill="#ffc81a"/><path fill="#c98a00" d="M0-4.6 4.4-1.4 2.7 3.8H-2.7L-4.4-1.4Z"/><path stroke="#c98a00" stroke-width="1.7" d="M0-4.6V-9M4.4-1.4 8.6-2.8M2.7 3.8 5.3 7.4M-2.7 3.8-5.3 7.4M-4.4-1.4-8.6-2.8"/></svg>';
export const milhar = n => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, '.');
const pontos = n => Array.from({ length: NIVEL_MAX }, (_, i) => `<i class="${i < n ? 'tem' : ''}"></i>`).join('');

export const TELA_OFICINA = (voltar, passa) => `
    <section class="tela oficina" data-t="oficina"><header>${voltar}<h2>Oficina</h2><p class="saldo"><span data-saldo></span></p></header>
      <div class="area"><div class="palco gira" aria-hidden="true"></div>${passa}</div>
      <div class="niveis" role="group" aria-label="Níveis da peça"></div>
      <div class="placa lado-d"><div class="dono"><h3></h3><button type="button" class="b fino capo" data-a="capo"></button></div>
        <div class="abas" role="group" aria-label="Peças">${PECAS.map((p, i) => `<button type="button" data-peca="${i}"><b>${p.nome}</b><span class="pontos"></span></button>`).join('')}</div>
        <div class="oferta"><img alt="" width="480" height="360"><div><p class="grau"></p><h4></h4><dl class="notas"><div><dt></dt><dd><i></i><u></u><s></s></dd></div></dl></div></div>
        <button type="button" class="b forte" data-a="instala"></button></div>
      <p class="pronta" role="status"><b></b><span></span></p><p class="saltar">Toque para pular</p></section>`;

export class Oficina {
  /** toca(nome, volume, opções): som de tela. */
  constructor(raiz, prefs, toca) { this.raiz = raiz; this.p = prefs; this.toca = toca; this.i = 0; this.n = 1; this.vit = null; this.q = s => raiz.querySelector('.oficina ' + s); addEventListener('resize', () => this.mede()); }

  get id() { return this.p.carro; }
  get tem() { return niveisDe(this.p.oficina, this.id); }
  proximo() { return Math.min(NIVEL_MAX, this.tem[this.i] + 1); }

  /** Abre a oficina na cena do carro. peca: qual aba. */
  entra(vit, peca = this.i) { this.vit = vit; vit.trabalha(true); this.peca(peca, false); this.mede(); }
  sai() { this.fecha && clearTimeout(this.fecha); this.cena(false); this.q('.pronta').classList.remove('ver'); if (this.vit) this.vit.trabalha(false); this.vit = null; }

  /** Outro carro. */
  troca() { if (!this.vit) return; this.n = this.proximo(); this.marca(); }
  peca(i, som = true) { this.i = i; this.n = this.proximo(); const v = this.vit; if (v) { v.parte = PECAS[i].id; if (i) v.abreCapo(false); if (som) this.toca('troca', 0.4); } this.marca(); }
  /** Cartão de um nível: mostra a oferta e, se for motor, abre o capô e põe aquele motor no cofre para ver. */
  nivel(n) { this.n = n; const v = this.vit; if (v && !this.i) { v.abreCapo(true); v.espia(n); } this.marca(); }
  capo() { const v = this.vit; if (!v || this.i) return; v.abreCapo(!v.querCapo); if (!v.querCapo) this.n = this.proximo(); this.marca(); }

  instala() {
    const tem = this.tem, de = tem[this.i], ate = this.n, preco = precoAte(de, ate), P = this.p, v = this.vit; if (ate <= de || P.moedas < preco || !v || v.tr) return;
    P.moedas -= preco; tem[this.i] = ate; P.oficina = { ...P.oficina, [this.id]: tem }; P.salva(); this.toca('moedas', 0.6);
    const fim = () => { this.cena(false); this.n = this.proximo(); this.marca(); this.avisa(ate, ate - de); };
    if (this.i) { v.celebra(PECAS[this.i].id, tem); this.marca(); fim(); } else { this.cena(true); this.marca(); v.troca(de, ate, fim); }
  }

  /** Durante a troca do motor os painéis saem e a cena ocupa a tela toda. */
  cena(b) { this.q('.palco').closest('.tela').classList.toggle('cena', b); this.mede(b); }
  avisa(n, mais) { const a = this.q('.pronta'), nota = NOTA[PECAS[this.i].nota]; a.querySelector('b').textContent = nomeDaPeca(this.id, this.i, n); a.querySelector('span').textContent = `+${mais} ${nota}`; a.classList.add('ver'); clearTimeout(this.fecha); this.fecha = setTimeout(() => a.classList.remove('ver'), 2600); }

  /** Diz à cena qual pedaço da tela está livre para o carro. */
  mede(tudo = this.q('.palco').closest('.tela').classList.contains('cena')) {
    if (!this.vit) return; if (tudo) { this.vit.livre = { x: 0.5, y: 0.5, w: 1, h: 0.94 }; return; }
    const r = this.q('.palco').getBoundingClientRect(); if (r.width > 20 && r.height > 20) this.vit.livre = { x: (r.left + r.width / 2) / innerWidth, y: (r.top + r.height / 2) / innerHeight, w: r.width / innerWidth, h: r.height / innerHeight };
  }

  marca() {
    const P = this.p, c = carroDe(this.id), tem = this.tem, { i, n } = this, de = tem[i], nota = PECAS[i].nota, base = c[nota], preco = precoAte(de, n), falta = preco - P.moedas, v = this.vit, b = this.q('[data-a="instala"]');
    this.raiz.querySelectorAll('[data-saldo]').forEach(s => { s.innerHTML = `${MOEDA}${milhar(P.moedas)}`; s.setAttribute('aria-label', `${milhar(P.moedas)} moedas`); });
    this.q('.dono h3').textContent = c.nome; this.raiz.querySelectorAll('[data-peca]').forEach(t => { const k = +t.dataset.peca, s = k === i; t.classList.toggle('sim', s); t.setAttribute('aria-pressed', s); t.querySelector('.pontos').innerHTML = pontos(tem[k]); t.setAttribute('aria-label', `${PECAS[k].nome}, nível ${tem[k]} de ${NIVEL_MAX}`); });
    const abre = this.q('.capo'); abre.hidden = i > 0; abre.textContent = v && v.querCapo ? 'Fechar o capô' : 'Abrir o capô';
    this.q('.niveis').innerHTML = Array.from({ length: NIVEL_MAX }, (_, k) => { const g = k + 1, nome = nomeDaPeca(c.id, i, g), est = g < de ? 'foi' : g === de ? 'usa' : 'falta', txt = g === de ? 'No carro' : g < de ? 'Já teve' : `${MOEDA}${milhar(precoAte(de, g))}`;
      return `<button type="button" class="${est}${g === n ? ' sim' : ''}" data-nivel="${g}" aria-pressed="${g === n}" aria-label="Nível ${g}: ${nome}"><img src="${fotoDaPeca(c.id, i, g)}" alt="" width="480" height="360"><b>${g}</b><span>${txt}</span></button>`; }).join('');
    const f = this.q('.oferta img'), src = fotoDaPeca(c.id, i, n); if (f.getAttribute('src') !== src) f.src = src; this.q('.oferta .grau').textContent = `${PECAS[i].nome}, nível ${n}`; this.q('.oferta h4').textContent = nomeDaPeca(c.id, i, n);
    this.q('.oferta dt').textContent = NOTA[nota]; const dd = this.q('.oferta dd'); dd.style.setProperty('--n', base); dd.style.setProperty('--m', Math.min(de, n) - 1); dd.style.setProperty('--g', Math.max(0, n - de)); dd.setAttribute('aria-label', n > de ? `${base + de - 1}, vai para ${base + n - 1}` : `${base + de - 1}`);
    b.disabled = n <= de || falta > 0; b.innerHTML = n <= de ? (de === NIVEL_MAX && n === de ? 'No máximo' : n === de ? 'Já está no carro' : 'O seu é melhor') : falta > 0 ? `Faltam <small>${MOEDA}${milhar(falta)}</small>` : `Instalar <small>${MOEDA}${milhar(preco)}</small>`;
  }

  /** Existe alguma peça que dá para comprar com o que o jogador tem? */
  podeComprar(id = this.id) { return niveisDe(this.p.oficina, id).some(n => n < NIVEL_MAX && PRECOS[n] <= this.p.moedas); }
}
