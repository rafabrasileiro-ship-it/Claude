// Telas do mundo aberto: escolha do carro na própria ilha, pausa, mapa com os trabalhos e resultado. HTML e o que muda nele; quem manda é principal.js.
import { FROTA, carroDaMafia } from './frota.js';
import { TRABALHOS, NOME_TIPO, COR_TIPO, VEZES, relogio, trabalhoDe } from './trabalhos.js';
import { medalha } from './painel.js';
import { Carta, SINAIS } from './mapa.js';
import { MOEDA, milhar } from '../oficina.js';

const NOTAS = ['Velocidade', 'Arranque', 'Curva', 'Resistência'], HORAS = [['dia', 'Dia'], ['tarde', 'Fim de tarde'], ['noite', 'Noite']];
export const TELAS_MUNDO = (voltar, passa, grupo) => `
    <section class="tela garagem mundo" data-t="mundo"><header>${voltar}<h2>Escolha o carro</h2></header><div class="gira" aria-hidden="true"></div><div class="cores" role="group" aria-label="Cor do carro"></div>${passa.replace('"antes"', '"mantes"').replace('"depois"', '"mdepois"')}
      <div class="placa lado-d"><div class="ficha"><p class="esp"></p><h3></h3><p class="frase"></p><dl class="notas">${NOTAS.map(n => `<div><dt>${n}</dt><dd><i></i></dd></div>`).join('')}</dl></div>
        <div class="fila" role="group" aria-label="Carros">${FROTA.map(c => `<button type="button" data-mafia="${c.id}">${c.nome}</button>`).join('')}</div>${grupo('Hora do dia', 'hora', HORAS)}<button class="b forte" data-a="dirigir">Dirigir</button></div></section>

    <section class="tela folha" data-t="pausam"><div class="papel"><h2>Pausado</h2><nav class="duas"><button class="b forte" data-a="mcontinua">Continuar</button><button class="b" data-a="mmapa">Mapa e trabalhos</button><button class="b" data-a="mcarro">Trocar de carro</button><button class="b" data-a="mcamera">Câmera: <span data-camm></span></button><button class="b" data-a="mvolta">Voltar à estrada</button><button class="b" data-a="mlarga">Largar o trabalho</button><button class="b" data-a="opcoes">Opções</button><button class="b" data-a="majuda">Como dirigir</button><button class="b" data-a="msair">Sair para o menu</button></nav>${grupo('Hora do dia', 'hora', HORAS)}</div></section>

    <section class="tela mapao" data-t="mapa"><canvas></canvas><header>${voltar}<h2>Trabalhos da família</h2><p class="saldo" data-saldo></p></header><div class="lista-t"></div>
      <div class="serv"><p class="tipo"></p><h3></h3><p class="fala"></p><p class="paga"></p><span class="par"><button type="button" class="b" data-a="mmarca">Marcar no mapa</button><button type="button" class="b forte" data-a="mvai">Começar agora</button></span></div></section>

    <section class="tela resultado feito" data-t="feito"><div class="papel"><p class="onde"></p><h2></h2><div class="premio"></div><dl class="numeros"></dl><p class="ganhou"></p><nav><button class="b" data-a="mdenovo">De novo</button><button class="b forte" data-a="msegue">Continuar</button></nav></div></section>

    <section class="tela folha" data-t="ajudam"><div class="papel"><h2>Como dirigir</h2><ul class="regras">
      <li><b>O analógico é o volante.</b> Arraste o dedo para os lados.<kbd>A e D ou setas</kbd></li><li><b>ACELERAR</b> anda. <b>FREAR</b> para o carro e, parado, dá ré.<kbd>W e S ou setas</kbd></li><li><b>FREIO DE MÃO</b> solta a traseira nas curvas fechadas.<kbd>Espaço</kbd></li>
      <li><b>Buzina, farol e câmera</b> ficam nos botões menores.<kbd>H, L e C</kbd></li><li><b>Toque na bússola</b> para abrir o mapa, marcar um destino ou escolher um trabalho.<kbd>M</kbd></li><li><b>Pare num anel de luz</b> para aceitar o trabalho. Capotou ou caiu no mar? O carro volta sozinho.<kbd>R volta à estrada</kbd></li></ul><button class="b forte" data-a="volta">Entendi</button></div></section>`;

export class MenusMundo {
  constructor(telas, prefs, acoes) {
    this.t = telas; this.p = prefs; this.ac = acoes; const q = s => telas.raiz.querySelector(s); this.g = q('[data-t="mundo"]'); this.m = q('[data-t="mapa"]'); this.f = q('[data-t="feito"]'); this.pa = q('[data-t="pausam"]'); this.serv = this.m.querySelector('.serv'); this.carta = new Carta(this.m.querySelector('canvas'), (x, z, d) => { if (d) this.escolhe(d.id); else acoes.aponta(x, z); });
    this.m.querySelector('.lista-t').innerHTML = TRABALHOS.map(d => `<button type="button" data-tb="${d.id}" style="--k:${COR_TIPO[d.tipo]}"><i></i><b>${d.nome}</b><small>${NOME_TIPO[d.tipo]}</small><em></em></button>`).join('');
    const c = document.createElement('canvas'), g = c.getContext('2d'); this.m.querySelectorAll('[data-tb]').forEach(b => { const d = trabalhoDe(b.dataset.tb); c.width = c.height = 64; g.translate(32, 32); g.scale(24, 24); g.beginPath(); SINAIS[d.tipo](g); g.setTransform(1, 0, 0, 1, 0, 0); g.lineWidth = 6.5; g.lineJoin = g.lineCap = 'round'; g.strokeStyle = '#14171c'; g.stroke(); b.firstChild.style.backgroundImage = `url(${c.toDataURL()})`; });
  }
  marca() {
    const P = this.p, c = carroDaMafia(P.mafia), g = this.g, $ = s => g.querySelector(s); $('.esp').textContent = `${c.ano} · ${c.tipo}`; $('h3').textContent = c.nome; $('.frase').textContent = c.frase; g.querySelectorAll('.notas > div').forEach((e, i) => e.querySelector('dd').style.setProperty('--n', c.notas[i]));
    g.querySelectorAll('[data-mafia]').forEach(b => { const s = b.dataset.mafia === c.id; b.classList.toggle('sim', s); b.setAttribute('aria-pressed', s); }); const cor = P.coresM[c.id] || 0; if (this.dono !== c.id) { this.dono = c.id; $('.cores').innerHTML = c.cores.map(([n, k], i) => `<button type="button" data-cor="${i}" style="--k:${k}" aria-label="${n}"></button>`).join(''); } g.querySelectorAll('[data-cor]').forEach((b, i) => { b.classList.toggle('sim', i === cor); b.setAttribute('aria-pressed', i === cor); });
    this.pa.querySelector('[data-camm]').textContent = { perto: 'perto', longe: 'longe', capo: 'no capô' }[P.cameraM]; const T = this.ac.passeio(); this.pa.querySelector('[data-a="mlarga"]').hidden = !(T && T.trabalho); this.pa.querySelector('[data-a="mmapa"]').hidden = !!(T && T.trabalho); this.pa.querySelector('[data-a="mcarro"]').hidden = !!(T && T.trabalho);
    for (const b of this.m.querySelectorAll('[data-tb]')) b.lastChild.innerHTML = medalha(P.feitos[b.dataset.tb]);
  }
  abreMapa(passeio) { this.carta.marcado = null; this.serv.classList.remove('ver'); this.m.querySelectorAll('.sim').forEach(b => b.classList.remove('sim')); this.carta.abre(passeio, this.p); }
  /** Um trabalho escolhido na lista ou no mapa. */
  escolhe(id) {
    const d = trabalhoDe(id), s = this.serv, $ = q => s.querySelector(q), P = this.p; this.qual = d; this.carta.marcado = d; const o = this.carta.p.pontosT.find(q => q.d === d); this.carta.vai(o.x, o.z); this.m.querySelectorAll('[data-tb]').forEach(b => { const e = b.dataset.tb === id; b.classList.toggle('sim', e); if (e) b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); });
    s.style.setProperty('--k', COR_TIPO[d.tipo]); $('.tipo').innerHTML = `${NOME_TIPO[d.tipo]}${medalha(P.feitos[id])}`; $('h3').textContent = d.nome; $('.fala').textContent = d.texto; $('.paga').innerHTML = `${MOEDA}até ${milhar(Math.round(d.paga * VEZES[P.dif] / 5) * 5)}<small>${d.chefe}</small>`; s.classList.add('ver'); const q = document.activeElement; if (this.t.teclado && q && q.dataset.tb) $('.forte').focus({ preventScroll: true });
  }
  /** Fim do trabalho. */
  feito(r, melhor) {
    const $ = s => this.f.querySelector(s), d = r.d; this.f.classList.toggle('venceu', r.medalha > 0); $('.onde').textContent = `${NOME_TIPO[d.tipo]} · ${d.nome}`; $('h2').textContent = r.motivo; $('.premio').innerHTML = r.medalha ? medalha(r.medalha) : ''; $('.premio').hidden = !r.medalha;
    const l = []; if (d.tipo === 'deriva') l.push(['Pontos', milhar(r.pontos)]); else l.push(['Tempo', relogio(r.tempo)]); if (d.carga) l.push([d.carga, `${Math.round(r.inteiro)}%`]); if (r.lugar) l.push(['Chegada', `${r.lugar}º lugar`]); if (melhor) l.push(['Medalha', 'Recorde novo']); $('.numeros').innerHTML = l.map(([a, b]) => `<div class="um"><dt>${a}</dt><dd>${b}</dd></div>`).join('');
    $('.ganhou').innerHTML = r.medalha ? `<span><b>${MOEDA}+${milhar(r.moedas)}</b><small>Moedas valem na Oficina do futebol</small></span>` : '<span><small>Sem medalha desta vez. Quer tentar de novo?</small></span>'; this.t.abre('feito');
  }
}
