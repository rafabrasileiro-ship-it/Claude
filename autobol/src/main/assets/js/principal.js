// Liga tudo: carregamento, menus, garagem, partida, copa e o laço de quadros.
import * as THREE from './lib/three.module.min.js';
import { prefs } from './prefs.js';
import { Motor } from './motor.js';
import { Camera } from './camera.js';
import { Controles } from './controles.js';
import { Hud } from './hud.js';
import { Som, OFICINA } from './som.js';
import { Jogo, CORES } from './jogo.js';
import { Telas } from './telas.js';
import { Vitrine } from './vitrine.js';
import { Oficina, MOEDA, milhar } from './oficina.js';
import { COPA, DIFICULDADES, estadioDe, niveisDe, premio } from './dados.js';

const $ = s => document.querySelector(s), corpo = document.body, carga = $('#carga'), url = new URLSearchParams(location.search);
const calma = matchMedia('(prefers-reduced-motion: reduce)');
let motor, camera, ctl, hud, som, jogo, telas, oficina, modelos, vitrine = null, ocupado = true, copa = false, ultima = null, ajuste = 0;

const progresso = (p, txt) => { carga.style.setProperty('--p', p); if (txt) carga.querySelector('.txt').textContent = txt; };
const espera = ms => new Promise(ok => setTimeout(ok, ms));

function falha(e) {
  console.error(e); carga.classList.remove('sai'); const t = carga.querySelector('.txt'); t.classList.add('erro');
  t.textContent = /webgl/i.test(String(e && e.message)) ? 'Este aparelho não conseguiu ligar o 3D (WebGL).' : 'Não deu para carregar. Confira a internet e abra de novo.';
}

async function vaiPara(id, texto) {
  if (motor.E && motor.E.id === id) return motor.E;
  ocupado = true; jogo.desmonta(); tiraVitrine(); progresso(0, texto || `Carregando: ${estadioDe(id).nome}`); carga.classList.remove('sai'); await espera(60);
  const E = await motor.estadio(id, CORES, p => progresso(p)); progresso(1); ocupado = false; return E;
}
const pronto = () => { carga.classList.add('sai'); ocupado = false; antes = performance.now(); };
function tiraVitrine() { if (vitrine) { oficina.sai(); vitrine.descarta(camera); vitrine = null; camera.corta(); } }

function titulo() { tiraVitrine(); copa = false; if (!jogo.fundo || jogo.estado === 'nada') jogo.monta(motor.E, { fundo: true, modo: 2 }); jogo.pausado = false; ctl.ativo = false; som.menu(true); telas.abre('titulo'); }
function naVitrine(tela, empilha) { jogo.desmonta(); if (!vitrine) { vitrine = new Vitrine(motor.E, modelos.carros, CORES[0], motor, som); camera.corta(); } vitrine.mostra(prefs.carro, niveisDe(prefs.oficina, prefs.carro)); telas.abre(tela, empilha); }
const garagem = () => naVitrine('garagem');

async function partida(cfg, est) {
  try {
    som.liga(); cfg.niveis = niveisDe(prefs.oficina, cfg.meu); ultima = { cfg, est }; const E = await vaiPara(est); tiraVitrine(); telas.abre(null); ocupado = true; jogo.monta(E, cfg); jogo.quadro(0.001); await motor.aquece(camera.cam); som.partida(jogo); ctl.ativo = true; ctl.descansa(); $('#toque').classList.add('ativo'); hud.mede(); pronto();
  } catch (e) { falha(e); }
}
const jogaCopa = () => { const k = prefs.copa, j = COPA[k.etapa]; partida({ meu: k.carro, modo: 1, dif: j.dif[prefs.dif], tempo: 120, rival: j.rival, nomes: ['VOCÊ', estadioDe(j.estadio).time] }, j.estadio); };

const acoes = {
  clique() { som.liga(); som.toca('clique', 0.5, { bus: som.tela, varia: 0.04 }); }, abriu(t) { if (t === 'oficina') { som.carrega(OFICINA); oficina.entra(vitrine); } else oficina.sai(); }, gira: dx => vitrine && vitrine.arrasta(dx),
  vitrine(id) { if (!vitrine) return; vitrine.mostra(id, niveisDe(prefs.oficina, id)); oficina.troca(); som.toca('troca', 0.55, { bus: som.tela }); },
  oficina() { copa = false; naVitrine('oficina'); }, melhora() { telas.abre('oficina', true); }, investe() { prefs.carro = ultima.cfg.meu; naVitrine('oficina'); }, melhoracopa() { prefs.carro = prefs.copa.carro; naVitrine('oficina'); }, peca: i => oficina.peca(i), nivel: n => oficina.nivel(n), capo: () => oficina.capo(), instala: () => oficina.instala(), pulaCena: () => vitrine && vitrine.pula(),
  jogar() { copa = false; garagem(); }, copa() { copa = true; if (prefs.copa && prefs.copa.etapa > 0) telas.abre('copa'); else garagem(); },
  escolheu() { som.toca('confirma', 0.6, { bus: som.tela, varia: 0 }); if (copa) { prefs.copa = { etapa: 0, jogos: [], carro: prefs.carro }; prefs.salva(); telas.abre('copa', true); } else telas.abre('estadio', true); },
  partida() { partida({ meu: prefs.carro, modo: prefs.modo, dif: prefs.dif, tempo: prefs.tempo, nomes: ['VOCÊ', estadioDe(prefs.estadio).time] }, prefs.estadio); },
  jogacopa: jogaCopa, recomeca() { prefs.copa = null; prefs.salva(); garagem(); },
  continua() { telas.abre(null); jogo.continua(); }, camera() { jogo.trocaCamera(); telas.marca(); }, reinicia() { jogo.pausado = false; som.pausa(false); partida(ultima.cfg, ultima.est); },
  sair() { jogo.pausado = false; som.pausa(false); jogo.desmonta(); if (copa && prefs.copa) { jogo.monta(motor.E, { fundo: true, modo: 2 }); som.menu(true); telas.abre('copa'); } else titulo(); }, denovo() { partida(ultima.cfg, ultima.est); }, desafia() { prefs.dif = ultima.cfg.dif = ultima.cfg.dif + ajuste; prefs.salva(); partida(ultima.cfg, ultima.est); }, trocacarro() { copa = false; garagem(); }, menu: titulo,
  vecopa() { copa = true; jogo.monta(motor.E, { fundo: true, modo: 2 }); som.menu(true); telas.abre('copa'); }, voltou(t) { if (t === 'oficina' && copa && prefs.copa) { tiraVitrine(); acoes.vecopa(); } else titulo(); },
  mudou(k) { if (k === 'fps') motor.conta_fps(prefs.fps); if (k === 'camera' && jogo.rolando) { jogo.camera.modo = prefs.camera; camera.corta(); } if (k === 'qualidade') motor.escolhe(); if (k === 'canhoto') corpo.classList.toggle('canhoto', prefs.canhoto); if (k === 'vibra') ctl.vibra = prefs.vibra; som.ajusta(); },
};

/** Paga a partida e devolve o recado das moedas para a tela de resultado. taca = prêmio da copa. */
function paga(r, taca = 0) {
  r.nivel = copa ? prefs.dif : r.cfg.dif; const p = premio(r), t = Math.round(taca * p.vezes); prefs.moedas += p.total + t; som.carrega(['moedas']).then(() => som.toca('moedas', 0.5, { bus: som.tela, atraso: 0.35 }));
  const conta = [...p.itens.map(([n, v]) => `${n} ${v}`), p.vezes > 1 && `${DIFICULDADES[r.nivel].nome} x${String(p.vezes).replace('.', ',')}`, t && `Copa ${t}`].filter(Boolean).join(' · ');
  return `<span><b>${MOEDA}+${milhar(p.total + t)}</b><small>${conta}</small></span>${oficina.podeComprar(r.cfg.meu) ? '<button type="button" class="b fino" data-a="investe">Melhorar o carro</button>' : ''}`;
}

function fim(r) {
  ctl.ativo = false; prefs.jogos++; if (r.ganhou) prefs.vitorias++; const onde = `${r.estadio.nome}, ${r.estadio.lugar}${r.ouro ? ' (gol de ouro)' : ''}`;
  if (copa) {
    const k = prefs.copa, j = COPA[k.etapa], moedas = paga(r, r.ganhou ? j.taca : 0);
    if (r.ganhou) { k.jogos[k.etapa] = r.placar; if (k.etapa === COPA.length - 1) { prefs.copas++; prefs.copa = null; prefs.salva(); telas.resultado(r, { moedas, onde: `Final: ${onde}`, titulo: 'Campeão!', botoes: [['menu', 'Voltar ao menu', true]] }); return; } k.etapa++; prefs.salva(); telas.resultado(r, { moedas, onde: `${j.fase}: ${onde}`, titulo: 'Classificado!', botoes: [['menu', 'Menu'], ['vecopa', `Próximo: ${COPA[k.etapa].fase}`, true]] }); }
    else { prefs.salva(); telas.resultado(r, { moedas, onde: `${j.fase}: ${onde}`, titulo: 'Não foi dessa vez', botoes: [['menu', 'Menu'], ['denovo', 'Tentar de novo', true]] }); }
    return;
  }
  // goleou: oferece rival mais forte; perdeu: oferece rival mais fraco
  const dif = r.cfg.dif; ajuste = r.ganhou ? (r.placar[0] - r.placar[1] > 2 && dif < 2 ? 1 : 0) : dif > 0 ? -1 : 0;
  const moedas = paga(r); prefs.salva(); telas.resultado(r, { moedas, onde, titulo: r.ganhou ? 'Vitória!' : 'Derrota', botoes: [['menu', 'Menu'], ajuste ? ['desafia', `Jogar no ${DIFICULDADES[dif + ajuste].nome}`] : ['trocacarro', 'Trocar de carro'], ['denovo', 'Jogar de novo', true]] });
}

/* ---------------------------------------------------------------- laço */
let antes = 0;
function quadro(agora) {
  requestAnimationFrame(quadro); if (ocupado || !motor.E) { motor.ritmo.tela((agora - antes) / 1000); antes = agora; return; }
  const dt = Math.min(0.25, Math.max(0.0005, (agora - antes) / 1000)); antes = agora; if (telas.atual) ctl.le();
  if (vitrine) { const pe = innerWidth < innerHeight; vitrine.quadro(dt, camera, pe ? { x: 0, y: 0.23 } : { x: 0.2, y: -0.03 }); som.quadro(dt, null); } else jogo.quadro(calma.matches && !jogo.rolando ? dt * 0.4 : dt);
  motor.desenha(motor.E.cena, camera.cam); motor.mede(dt, !vitrine && jogo.estado !== 'jogo' || jogo.fundo);
}

function tamanho() { motor.tela(); camera.tela(innerWidth, innerHeight); ctl.descansa(); hud.mapa && jogo.p && hud.mede(); }

/** Botão de tela cheia: só aparece onde o navegador deixa. No aplicativo o jogo já ocupa a tela toda. */
function telaCheia() {
  if (!document.fullscreenEnabled || location.hostname === 'appassets.androidplatform.net') return;
  const b = $('#cheia'), marca = () => { const s = !!document.fullscreenElement; corpo.classList.toggle('sai-cheia', s); b.setAttribute('aria-label', s ? 'Sair da tela cheia' : 'Tela cheia'); };
  corpo.classList.add('pode-cheia'); document.addEventListener('fullscreenchange', marca);
  b.addEventListener('click', () => { const r = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen({ navigationUI: 'hide' }); if (r) r.catch(() => corpo.classList.remove('pode-cheia')); });
}

/** Na página publicada, uma versão nova recarrega o jogo: a partida em andamento volta pausada, com o mesmo placar e tempo. */
function retoma() {
  const h = window.claude && window.claude.hot; if (!h || !h.snapshot) return;
  h.snapshot(() => { const p = jogo.p; return ultima && p && !jogo.fundo && p.fase !== 'fim' ? { ultima, copa, placar: [...p.placar], tempo: p.tempo, ouro: p.ouro } : {}; });
  const volta = async d => {
    if (!d || !d.ultima || telas.atual !== 'titulo') return; copa = !!d.copa && !!prefs.copa; await partida(d.ultima.cfg, d.ultima.est);
    const p = jogo.p; if (p && !jogo.fundo) { p.placar = [...d.placar]; p.tempo = d.tempo; p.ouro = !!d.ouro; jogo.pausa(); }
  };
  if (h.ready) h.ready(volta); else volta(h.data);
}

async function comeca() {
  try {
    progresso(0.04); motor = new Motor($('#cena'), prefs); camera = new Camera(); ctl = new Controles($('#toque')); hud = new Hud($('#hud')); som = new Som(prefs); ctl.vibra = prefs.vibra; motor.conta_fps(prefs.fps); corpo.classList.toggle('canhoto', prefs.canhoto); corpo.classList.toggle('teclado', !ctl.tocou);
    const fontes = Promise.all(["400 40px 'Shrikhand'", "600 20px 'Barlow Condensed'", "700 20px 'Barlow Condensed'", "800 20px 'Barlow Condensed'", "700 20px 'Cinzel'"].map(f => document.fonts.load(f))).catch(() => {});
    const inicial = estadioDe(url.get('estadio') || 'coliseu').id; let a = 0, b = 0; const soma = () => progresso(0.08 + 0.3 * a + 0.6 * b);
    await fontes; const [m] = await Promise.all([motor.modelos().then(r => { a = 1; soma(); return r; }), motor.estadio(inicial, CORES, p => { b = p; soma(); })]); modelos = m;
    jogo = new Jogo({ motor, camera, hud, controles: ctl, som, prefs, modelos }); telas = new Telas($('#telas'), prefs, acoes); oficina = new Oficina($('#telas'), prefs, (n, v, op) => som.toca(n, v, { bus: som.tela, ...op })); jogo.aoFim = fim; jogo.aoPausar = p => { if (p) { ctl.ativo = false; telas.abre('pausa'); } else ctl.ativo = true; };
    tamanho(); addEventListener('resize', tamanho); addEventListener('orientationchange', () => setTimeout(tamanho, 200));
    ctl.aoTecla = (k, e) => { som.liga(); if (telas.atual) { if (telas.navega(k) && e) e.preventDefault(); return; } if (k === 'Escape' || k === 'KeyP') jogo.pausa(); else if (k === 'KeyC') jogo.trocaCamera(); else if (/Space|Enter|PadA|KeyJ/.test(k)) jogo.pula(); };
    $('#pausar').addEventListener('click', () => jogo.pausa()); for (const g of ['click', 'touchend', 'keydown']) addEventListener(g, () => som.liga(), { capture: true, passive: true }); addEventListener('pointerdown', e => { if (e.pointerType === 'touch' && corpo.classList.contains('teclado')) { corpo.classList.remove('teclado'); ctl.descansa(); } if (!telas.atual && e.target.id !== 'pausar') jogo.pula(); }, true);
    addEventListener('visibilitychange', () => { if (document.hidden) { jogo.pausa(); som.dorme(true); } else som.dorme(false); }); addEventListener('contextmenu', e => e.preventDefault());
    window.autobol = { som, voltar() { if (vitrine && vitrine.tr) { vitrine.pula(); return true; } if (!telas.atual) { jogo.pausa(); return true; } if (telas.atual === 'titulo') return false; if (telas.atual === 'pausa') acoes.continua(); else if (telas.atual === 'resultado') titulo(); else telas.volta(); return true; }, pausar() { jogo.pausa(); som.dorme(true); }, acordar() { som.dorme(false); }, jogo, motor, camera, telas, prefs, acoes, ctl, get vitrine() { return vitrine; }, get oficina() { return oficina; } };
    if (url.has('jogar')) await partida({ meu: url.get('carro') || prefs.carro, modo: +(url.get('modo') || 1), dif: +(url.get('dif') || 1), tempo: +(url.get('tempo') || 120), rival: url.get('rival'), nomes: ['VOCÊ', motor.E.est.time] }, inicial); else { titulo(); jogo.quadro(0.001); await motor.aquece(camera.cam); }
    progresso(1); requestAnimationFrame(quadro); pronto(); window.pronto = true; telaCheia(); retoma();
  } catch (e) { falha(e); }
}
comeca();
