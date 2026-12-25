// Menus: título, garagem, estádio, copa, opções, pausa e resultado. Só HTML; quem manda no jogo é principal.js.
import { CARROS, ATRIBUTOS, PECAS, ESTADIOS, MODOS, DIFICULDADES, COPA, carroDe, estadioDe, niveisDe } from './dados.js';
import { TELA_OFICINA, MOEDA, milhar } from './oficina.js';

const bola = '<svg class="gomo" viewBox="-50 -50 100 100" aria-hidden="true"><circle r="46" fill="#fff" stroke="currentColor" stroke-width="7"/><path fill="currentColor" d="M0-19 18-6 11 15H-11L-18-6ZM0-46 13-38 8-29H-8L-13-38ZM44-14 41 1 31 3 26-12 34-20ZM27 37 14 41 9 32 21 23 30 28ZM-27 37-14 41-9 32-21 23-30 28ZM-44-14-41 1-31 3-26-12-34-20Z"/></svg>';
const seta = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d === 'e' ? 'M15 4 7 12l8 8' : 'M9 4l8 8-8 8'}" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="square"/></svg>`;
export const voltar = `<button class="volta" data-a="volta" aria-label="Voltar">${seta('e')}</button>`;
export const passa = `<button class="passa e" data-a="antes" aria-label="Carro anterior">${seta('e')}</button><button class="passa d" data-a="depois" aria-label="Próximo carro">${seta('d')}</button>`;
const TEMPOS = [[60, '1 min'], [120, '2 min'], [240, '4 min']];
export const grupo = (nome, chave, itens, extra = '') => `<fieldset class="opc" data-chave="${chave}"><legend>${nome}${extra}</legend><div>${itens.map(([v, t]) => `<button type="button" data-v="${v}">${t}</button>`).join('')}</div></fieldset>`;
const dificuldade = () => grupo('Dificuldade', 'dif', DIFICULDADES.map((d, i) => [i, d.nome]), '<span data-difdica></span>');

export class Telas {
  constructor(raiz, prefs, acoes) {
    this.raiz = raiz; this.prefs = prefs; this.ac = acoes; this.atual = null; this.pilha = [];
    raiz.innerHTML = `
    <section class="tela titulo" data-t="titulo"><div class="placa lado-e"><h1 class="logo">Autob${bola}l</h1><p class="sub">Futebol de carros</p>
      <nav><button class="b forte" data-a="jogar">Futebol <small>5 estádios</small></button><button class="b forte rubra" data-a="mundo">Mundo aberto <small>Itália</small></button>${dificuldade()}<span class="par"><button class="b" data-a="copa">Copa <small data-copa></small></button><button class="b" data-a="oficina">Oficina <small data-saldo></small></button></span><span class="par"><button class="b fino" data-a="opcoes">Opções</button><button class="b fino" data-a="ajuda">Como jogar</button></span></nav></div></section>

    <section class="tela garagem" data-t="garagem"><header>${voltar}<h2>Escolha o carro</h2></header>
      <div class="gira" aria-hidden="true"></div>${passa}
      <div class="placa lado-d"><div class="ficha"><p class="esp"></p><h3></h3><p class="frase"></p><dl class="notas">${ATRIBUTOS.map(([k, n]) => `<div data-k="${k}"><dt>${n}</dt><dd><i></i><u></u></dd></div>`).join('')}</dl></div>
        <div class="fila" role="group" aria-label="Carros">${CARROS.map(c => `<button type="button" data-carro="${c.id}">${c.nome}</button>`).join('')}</div><span class="par"><button class="b" data-a="melhora">Oficina</button><button class="b forte" data-a="escolheu">Escolher</button></span></div></section>
${TELA_OFICINA(voltar, passa)}

    <section class="tela estadio" data-t="estadio"><header>${voltar}<h2>Escolha o estádio</h2></header>
      <div class="tiras">${ESTADIOS.map(e => `<button type="button" class="tira" data-est="${e.id}" style="--foto:url(tex/mini_${e.id}.jpg)"><span><b>${e.nome}</b><i>${e.lugar}</i><em>${e.dica}</em></span></button>`).join('')}</div>
      <footer>${grupo('Times', 'modo', MODOS.map(m => [m.id, m.nome]))}${dificuldade()}${grupo('Tempo', 'tempo', TEMPOS)}<button class="b forte" data-a="partida">Jogar</button></footer></section>

    <section class="tela copa" data-t="copa"><header>${voltar}<h2>Copa dos Cinco Estádios</h2></header><ol class="chave"></ol><footer>${dificuldade()}<p class="recado"></p><button class="b fino" data-a="recomeca">Recomeçar</button><button class="b fino" data-a="melhoracopa">Oficina</button><button class="b forte" data-a="jogacopa"></button></footer></section>

    <section class="tela folha" data-t="opcoes"><div class="papel"><h2>Opções</h2><div class="lista">
      ${grupo('Câmera', 'camera', [['tv', 'De cima'], ['atras', 'Atrás do carro']])}${grupo('Som', 'som', [[true, 'Ligado'], [false, 'Desligado']])}${grupo('Música', 'musica', [[true, 'Ligada'], [false, 'Desligada']])}${grupo('Torcida', 'torcida', [[true, 'Com'], [false, 'Sem']])}${grupo('Replay dos gols', 'replay', [[true, 'Mostrar'], [false, 'Pular']])}${grupo('Direção no futebol', 'pedais', [[false, 'Só analógico'], [true, 'Com pedais']])}${grupo('Vibração', 'vibra', [[true, 'Sim'], [false, 'Não']])}${grupo('Analógico', 'canhoto', [[false, 'Na esquerda'], [true, 'Na direita']])}${grupo('Imagem', 'qualidade', [['auto', 'Automática'], ['alta', 'Bonita'], ['leve', 'Leve']])}${grupo('Quadros por segundo', 'fps', [[false, 'Esconder'], [true, 'Mostrar']])}</div><button class="b forte" data-a="volta">Pronto</button></div></section>

    <section class="tela folha" data-t="ajuda"><div class="papel"><h2>Como jogar</h2><ul class="regras">
      <li><b>Dirija</b> com o analógico. Prefere volante e pedais? Ligue nas Opções.<kbd>Setas ou WASD</kbd></li><li><b>Encoste na bola</b> e ela gruda na frente do carro. Leve até o gol lá em cima.</li><li><b>LANÇAR</b> chuta a bola. Segure para ir mais longe, solte para chutar.<kbd>Espaço</kbd></li>
      <li><b>Sem a bola</b>, encoste no rival ou aperte <b>BOTE</b> para roubar. Ele também pode roubar a sua.</li><li><b>TURBO</b> acelera. Os raios no chão enchem o tanque.<kbd>Shift</kbd></li><li><b>Curva fechada com turbo</b> faz a bola escapar. O Besouro não sofre com isso.</li></ul><button class="b forte" data-a="volta">Entendi</button></div></section>

    <section class="tela folha" data-t="pausa"><div class="papel estreito"><h2>Pausado</h2><nav><button class="b forte" data-a="continua">Continuar</button><button class="b" data-a="camera">Câmera: <span data-cam></span></button><button class="b" data-a="opcoes">Opções</button><button class="b" data-a="reinicia">Recomeçar a partida</button><button class="b" data-a="sair">Sair para o menu</button></nav></div></section>

    <section class="tela resultado" data-t="resultado"><div class="papel"><p class="onde"></p><h2></h2><div class="final"><span class="azul"><b></b><i></i></span><span class="rubro"><i></i><b></b></span></div><dl class="numeros"></dl><p class="ganhou"></p><nav></nav></div></section>`;
    raiz.addEventListener('click', e => this.clica(e)); this.q = s => raiz.querySelector(s);
    this.escutaGira();
  }

  /** Liga o arrastar das áreas que giram o carro. */
  escutaGira() {
    let x0 = null; for (const g of this.raiz.querySelectorAll('.gira')) { if (g.ouve) continue; g.ouve = true; g.addEventListener('pointerdown', e => { x0 = this.x1 = e.clientX; this.giro = 0; try { g.setPointerCapture(e.pointerId); } catch {} }); g.addEventListener('pointermove', e => { if (x0 === null) return; this.ac.gira(e.clientX - this.x1); this.x1 = e.clientX; }); g.addEventListener('click', () => { if (this.q('.oficina.cena')) this.ac.pulaCena(); }); for (const n of ['pointerup', 'pointercancel']) g.addEventListener(n, () => { x0 = null; }); }
  }

  clica(e) {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset, P = this.prefs; this.ac.clique();
    if (d.carro) { this.carro(d.carro); return; }
    if (d.mafia) { this.ac.mafia(d.mafia); return; } if (d.cor) { this.ac.cor(+d.cor); return; } if (d.tb) { this.extra.escolhe(d.tb); return; }
    if (d.peca) { this.ac.peca(+d.peca); return; } if (d.nivel) { this.ac.nivel(+d.nivel); return; }
    if (d.est) { if (P.estadio === d.est && b.classList.contains('sim')) this.ac.partida(); else { P.estadio = d.est; P.salva(); this.marca(); } return; }
    if (d.v !== undefined) { const k = b.closest('[data-chave]').dataset.chave, v = d.v; P[k] = v === 'true' ? true : v === 'false' ? false : /^\d+$/.test(v) ? +v : v; P.salva(); this.marca(); this.ac.mudou(k); return; }
    switch (d.a) {
      case 'volta': this.volta(); break;
      case 'antes': case 'depois': { const i = CARROS.findIndex(c => c.id === P.carro); this.carro(CARROS[(i + (d.a === 'antes' ? 5 : 1)) % 6].id); break; }
      case 'opcoes': this.abre('opcoes', true); break;
      case 'ajuda': this.abre('ajuda', true); break;
      default: if (d.a) this.ac[d.a](); }
  }

  /** Mostra uma tela; empilha = true guarda a anterior para o botão voltar. */
  abre(nome, empilha = false) {
    if (empilha && this.atual) this.pilha.push(this.atual); else if (!empilha) this.pilha.length = 0;
    for (const t of this.raiz.children) t.classList.toggle('ativa', t.dataset.t === nome); this.atual = nome; document.body.dataset.tela = nome || ''; if (!nome) { document.activeElement && document.activeElement.blur && document.activeElement.blur(); return; }
    this.marca(); const f = this.q(`[data-t="${nome}"] .forte`); if (f && this.teclado) f.focus({ preventScroll: true }); this.ac.abriu(nome);
  }
  volta() { const t = this.pilha.pop(); if (t) { const p = [...this.pilha]; this.abre(t, false); this.pilha = p; } else this.ac.voltou(this.atual); }

  carro(id) { this.prefs.carro = id; this.prefs.salva(); this.marca(); this.ac.vitrine(id); }

  /** Atualiza o que está marcado em todas as telas. */
  marca() {
    const P = this.prefs, c = carroDe(P.carro);
    this.raiz.querySelectorAll('[data-chave]').forEach(f => f.querySelectorAll('[data-v]').forEach(b => { const s = b.dataset.v === String(P[f.dataset.chave]); b.classList.toggle('sim', s); b.setAttribute('aria-pressed', s); }));
    this.raiz.querySelectorAll('[data-carro]').forEach(b => { const s = b.dataset.carro === c.id; b.classList.toggle('sim', s); b.setAttribute('aria-pressed', s); }); this.raiz.querySelectorAll('[data-est]').forEach(b => { const s = b.dataset.est === P.estadio; b.classList.toggle('sim', s); b.setAttribute('aria-pressed', s); });
    this.q('.ficha h3').textContent = c.nome; this.q('.ficha .esp').textContent = c.titulo; this.q('.ficha .frase').textContent = c.frase;
    const pecas = niveisDe(P.oficina, c.id); PECAS.forEach((p, i) => { const k = p.nota, l = this.q(`.ficha [data-k="${k}"]`), d = l.querySelector('dd'), m = pecas[i] - 1; l.classList.toggle('top', k === c.esp); d.style.setProperty('--n', c[k]); d.style.setProperty('--m', m); d.setAttribute('aria-label', m ? `${c[k] + m}, sendo ${m} da oficina` : `${c[k]}`); });
    this.raiz.querySelectorAll('[data-difdica]').forEach(s => { s.textContent = ['moedas x1', 'moedas x1,5', 'moedas x2'][P.dif]; }); this.raiz.querySelectorAll('[data-saldo]').forEach(s => { s.innerHTML = `${MOEDA}${milhar(P.moedas)}`; });
    if (this.extra) this.extra.marca();
    this.q('[data-cam]').textContent = P.camera === 'atras' ? 'atrás do carro' : 'de cima'; const k = P.copa; this.q('[data-copa]').textContent = k && !k.fim && k.etapa > 0 ? COPA[k.etapa].fase : P.copas ? `${P.copas} ${P.copas > 1 ? 'taças' : 'taça'}` : ''; this.copa();
  }

  copa() {
    const k = this.prefs.copa || { etapa: 0, jogos: [] };
    this.q('.chave').innerHTML = COPA.map((j, i) => { const e = estadioDe(j.estadio), r = k.jogos[i], s = r ? 'feito' : i === k.etapa ? 'vez' : 'falta'; return `<li class="${s}" style="--foto:url(tex/mini_${e.id}.jpg)"><span><i>${j.fase}</i><b>${e.nome}</b><em>${r ? `${r[0]} a ${r[1]}` : i === k.etapa ? `contra ${carroDe(j.rival).nome}` : ''}</em></span></li>`; }).join('');
    const j = COPA[k.etapa]; this.q('[data-a="recomeca"]').hidden = !k.etapa; this.q('[data-a="melhoracopa"]').hidden = !k.carro; this.q('[data-a="jogacopa"]').textContent = k.etapa ? `Jogar: ${j.fase}` : 'Começar'; this.q('.copa .recado').textContent = k.etapa ? `Seu carro: ${carroDe(k.carro).nome}` : 'Vença os cinco jogos para levar a taça.';
  }

  resultado(r, extra) {
    const s = this.q('.resultado'), $ = q => s.querySelector(q); s.classList.toggle('venceu', r.ganhou); $('.onde').textContent = extra.onde; $('h2').textContent = extra.titulo;
    $('.azul b').textContent = r.nomes[0]; $('.azul i').textContent = r.placar[0]; $('.rubro b').textContent = r.nomes[1]; $('.rubro i').textContent = r.placar[1];
    $('.numeros').innerHTML = r.linhas.map(([n, a, b, u]) => `<div><dd>${a}${u}</dd><dt>${n}</dt><dd>${b}${u}</dd></div>`).join(''); $('.ganhou').innerHTML = extra.moedas || ''; $('nav').innerHTML = extra.botoes.map(([a, t, f]) => `<button class="b ${f ? 'forte' : ''}" data-a="${a}">${t}</button>`).join(''); this.abre('resultado');
  }

  /** Setas, Enter e controle de videogame andam pelos botões da tela aberta. */
  navega(k) {
    if (!this.atual) return false; if (this.q('.oficina.cena')) { this.ac.pulaCena(); return true; } const D = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], PadCima: [0, -1], PadBaixo: [0, 1], PadEsq: [-1, 0], PadDir: [1, 0] }[k]; this.teclado = true;
    if (k === 'Escape' || k === 'PadB') { if (this.atual === 'pausa') this.ac.continua(); else if (this.atual === 'pausam') this.ac.mcontinua(); else if (this.atual === 'feito') this.ac.msegue(); else if (this.atual !== 'titulo' && this.atual !== 'resultado') this.volta(); return true; } if (k === 'PadA') { const f = document.activeElement; if (f && f.click && f !== document.body) f.click(); return true; } if (!D) return false;
    // garagem: para os lados sempre troca o carro; para cima e para baixo anda entre Voltar, Escolher e Oficina
    if (this.atual === 'garagem') { if (D[0]) this.clica({ target: this.q(`[data-a="${D[0] < 0 ? 'antes' : 'depois'}"]`) }); else { const l = ['volta', 'escolheu', 'melhora'].map(a => this.q(`[data-t="garagem"] [data-a="${a}"]`)), i = l.indexOf(document.activeElement); l[i < 0 ? 1 : Math.max(0, Math.min(2, i + D[1]))].focus(); } return true; }
    if (this.atual === 'mundo') { if (D[0]) this.clica({ target: this.q(`[data-a="${D[0] < 0 ? 'mantes' : 'mdepois'}"]`) }); else { const l = ['volta', 'cor', 'hora', 'dirigir'].map(a => this.q(`[data-t="mundo"] ${a === 'cor' ? '[data-cor]:not(.sim)' : a === 'hora' ? '[data-chave="hora"] button:not(.sim)' : `[data-a="${a}"]`}`)), i = l.findIndex(b => b === document.activeElement || (b.parentNode.contains(document.activeElement) && b.dataset.a === undefined)); l[i < 0 ? 3 : Math.max(0, Math.min(3, i + D[1]))].focus(); } return true; }
    const T = this.q(`[data-t="${this.atual}"]`), bs = [...T.querySelectorAll('button')].filter(b => b.offsetParent && !b.closest('[aria-hidden]')), a = document.activeElement; if (!bs.includes(a)) { (bs.find(b => b.matches('.forte')) || bs.find(b => b.matches('[data-tb]')) || bs[0]).focus(); return true; }
    const c = e => { const q = e.getBoundingClientRect(); return [q.x + q.width / 2, q.y + q.height / 2]; }, [ax, ay] = c(a); let m = null, mv = 1e9;
    for (const b of bs) { if (b === a) continue; const [x, y] = c(b), f = (x - ax) * D[0] + (y - ay) * D[1], l = Math.abs((x - ax) * D[1]) + Math.abs((y - ay) * D[0]); if (f > 4 && f + l * 2.2 < mv) { mv = f + l * 2.2; m = b; } } if (m) m.focus(); return true;
  }
}
