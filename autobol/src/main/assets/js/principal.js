// Liga tudo: carregamento, menus, garagem, partida, copa e o laço de quadros.
import * as THREE from './lib/three.module.min.js';
import { prefs } from './prefs.js';
import { Motor } from './motor.js';
import { Camera } from './camera.js';
import { Controles } from './controles.js';
import { Hud } from './hud.js';
import { Som, OFICINA } from './som.js';
import { Jogo, CORES } from './jogo.js';
import { Telas, grupo, passa, voltar } from './telas.js';
import { Vitrine } from './vitrine.js';
import { Oficina, MOEDA, milhar } from './oficina.js';
import { COPA, DIFICULDADES, estadioDe, niveisDe, premio } from './dados.js';

const $ = s => document.querySelector(s), corpo = document.body, carga = $('#carga'), url = new URLSearchParams(location.search);
const calma = matchMedia('(prefers-reduced-motion: reduce)');
let motor, camera, ctl, hud, som, jogo, telas, oficina, modelos, vitrine = null, ocupado = true, copa = false, ultima = null, ajuste = 0;
let passeio = null, painel = null, somM = null, menusM = null;      // mundo aberto: só é buscado quando o jogador entra nele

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
    som.liga(); cfg.niveis = niveisDe(prefs.oficina, cfg.meu); ultima = { cfg, est }; const E = await vaiPara(est); tiraVitrine(); telas.abre(null); ocupado = true; ctl.jeito(prefs.pedais ? 'pedais' : 'bola'); jogo.monta(E, cfg); jogo.quadro(0.001); await motor.aquece(camera.cam); som.partida(jogo); ctl.ativo = true; ctl.descansa(); $('#toque').classList.add('ativo'); hud.mede(); pronto();
  } catch (e) { falha(e); }
}
/* ---------------------------------------------------------------- mundo aberto */
const corDe = id => { const c = passeio.ficha(id).cores; return (c[prefs.coresM[id] || 0] || c[0])[1]; };
async function entraMundo() {
  if (ocupado || passeio) return; try {
    som.liga(); ocupado = true; jogo.desmonta(); tiraVitrine(); progresso(0.01, 'Carregando a ilha'); carga.classList.remove('sai'); await espera(60);
    const [{ Passeio }, { SomMundo }, { Painel }, { TELAS_MUNDO, MenusMundo }] = await Promise.all([import('./mundo/passeio.js'), import('./mundo/som_mundo.js'), import('./mundo/painel.js'), import('./mundo/menus.js')]);
    if (!painel) { telas.raiz.insertAdjacentHTML('beforeend', TELAS_MUNDO(voltar, passa, grupo)); telas.escutaGira(); painel = new Painel($('#painel'), { mapa: () => acoes.mmapa(), aceita: () => passeio.aceita() }); painel.prefs = prefs; menusM = telas.extra = new MenusMundo(telas, prefs, { passeio: () => passeio, aponta: (x, z) => { menusM.serv.classList.remove('ver'); menusM.carta.folga(); menusM.carta.marcado = null; passeio.aponta(x, z); menusM.carta.desenha(); } }); somM = new SomMundo(som); }
    const E = await motor.mundo(prefs.hora, p => progresso(0.03 + p * 0.85)); passeio = new Passeio({ motor, E, camera, ctl, som: somM, prefs, painel }); passeio.aoAcabar = acabouTrabalho; passeio.aoTrocar = f => painel.carro(f);
    passeio.aoGanhar = (n, motivo) => { prefs.moedas += n; prefs.salva(); painel.ganhou(n, motivo); som.carrega(['moedas']).then(() => som.toca('moedas', 0.45, { bus: som.tela })); }; motor.aoMudar = () => passeio && passeio.trocaMalha(); corpo.classList.add('mundo'); ctl.jeito('volante');
    await passeio.carrega(); progresso(0.92); await passeio.veste(prefs.mafia, corDe(prefs.mafia)); progresso(0.96); somM.entra(); passeio.garagem(); telas.abre('mundo'); passeio.quadro(0.001); await motor.aquece(camera.cam); pronto();
  } catch (e) { falha(e); }
}
async function saiMundo() {
  try {
    ocupado = true; telas.abre(null); progresso(0, 'Voltando ao estádio'); carga.classList.remove('sai'); await espera(60); passeio.descarta(); passeio = null; somM.sai(); motor.aoMudar = null; corpo.classList.remove('mundo'); ctl.ativo = false; ctl.jeito('bola'); camera.tela(innerWidth, innerHeight); camera.corta();
    await vaiPara(prefs.estadio); titulo(); jogo.quadro(0.001); await motor.aquece(camera.cam); pronto();
  } catch (e) { falha(e); }
}
function dirige() { telas.abre(null); passeio.dirige(); somM.pausa(false); ctl.ativo = true; ctl.descansa(); $('#toque').classList.add('ativo'); if (prefs.passeios < 3) { prefs.passeios++; prefs.salva(); passeio.ensina(); } }
function pausaMundo(tela = 'pausam') { if (!passeio || passeio.estado !== 'dirige' || passeio.pausado) return; passeio.pausado = true; ctl.larga(); ctl.ativo = false; somM.pausa(true); telas.abre(tela); if (tela === 'mapa') menusM.abreMapa(passeio); }
function segueMundo() { passeio.pausado = false; ctl.larga(); ctl.ativo = true; somM.pausa(false); telas.abre(null); }
function acabouTrabalho(r) {
  const id = r.d.id, melhor = r.medalha > (prefs.feitos[id] || 0); if (r.medalha) { if (melhor) prefs.feitos[id] = r.medalha; else r.moedas = Math.round(r.moedas / 10) * 5; prefs.moedas += r.moedas; prefs.salva(); som.carrega(['moedas']).then(() => som.toca('moedas', 0.5, { bus: som.tela, atraso: 0.35 })); } passeio.ultimo = r.d; passeio.pausado = true; ctl.larga(); ctl.ativo = false; somM.pausa(true); menusM.feito(r, melhor);
}
const jogaCopa = () => { const k = prefs.copa, j = COPA[k.etapa]; partida({ meu: k.carro, modo: 1, dif: j.dif[prefs.dif], tempo: 120, rival: j.rival, nomes: ['VOCÊ', estadioDe(j.estadio).time] }, j.estadio); };

const acoes = {
  clique() { som.liga(); som.toca('clique', 0.5, { bus: som.tela, varia: 0.04 }); }, abriu(t) { if (t === 'oficina') { som.carrega(OFICINA); oficina.entra(vitrine); } else oficina.sai(); }, gira: dx => passeio ? passeio.arrasta(dx, 0) : vitrine && vitrine.arrasta(dx),
  vitrine(id) { if (!vitrine) return; vitrine.mostra(id, niveisDe(prefs.oficina, id)); oficina.troca(); som.toca('troca', 0.55, { bus: som.tela }); },
  oficina() { copa = false; naVitrine('oficina'); }, melhora() { telas.abre('oficina', true); }, investe() { prefs.carro = ultima.cfg.meu; naVitrine('oficina'); }, melhoracopa() { prefs.carro = prefs.copa.carro; naVitrine('oficina'); }, peca: i => oficina.peca(i), nivel: n => oficina.nivel(n), capo: () => oficina.capo(), instala: () => oficina.instala(), pulaCena: () => vitrine && vitrine.pula(),
  jogar() { copa = false; garagem(); }, copa() { copa = true; if (prefs.copa && prefs.copa.etapa > 0) telas.abre('copa'); else garagem(); },
  escolheu() { som.toca('confirma', 0.6, { bus: som.tela, varia: 0 }); if (copa) { prefs.copa = { etapa: 0, jogos: [], carro: prefs.carro }; prefs.salva(); telas.abre('copa', true); } else telas.abre('estadio', true); },
  partida() { partida({ meu: prefs.carro, modo: prefs.modo, dif: prefs.dif, tempo: prefs.tempo, nomes: ['VOCÊ', estadioDe(prefs.estadio).time] }, prefs.estadio); },
  jogacopa: jogaCopa, recomeca() { prefs.copa = null; prefs.salva(); garagem(); },
  continua() { telas.abre(null); jogo.continua(); }, camera() { jogo.trocaCamera(); telas.marca(); }, reinicia() { jogo.pausado = false; som.pausa(false); partida(ultima.cfg, ultima.est); },
  mundo: entraMundo, mafia(id) { prefs.mafia = id; prefs.salva(); telas.marca(); passeio.veste(id, corDe(id)); som.toca('troca', 0.55, { bus: som.tela }); }, cor(i) { prefs.coresM[prefs.mafia] = i; prefs.salva(); telas.marca(); passeio.veste(prefs.mafia, corDe(prefs.mafia)); },
  mantes() { const l = passeio.ids, i = l.indexOf(prefs.mafia); acoes.mafia(l[(i + l.length - 1) % l.length]); }, mdepois() { const l = passeio.ids; acoes.mafia(l[(l.indexOf(prefs.mafia) + 1) % l.length]); }, dirigir() { som.toca('confirma', 0.6, { bus: som.tela, varia: 0 }); dirige(); },
  mcontinua: segueMundo, mmapa() { if (telas.atual === 'pausam') { telas.abre('mapa', true); menusM.abreMapa(passeio); } else pausaMundo('mapa'); }, mcarro() { passeio.pausado = false; somM.pausa(false); passeio.garagem(); telas.abre('mundo'); }, mcamera() { passeio.trocaCamera(); telas.marca(); }, mvolta() { segueMundo(); painel.apaga(() => passeio.volta()); }, mlarga() { passeio.largaTrabalho(); segueMundo(); }, majuda() { telas.abre('ajudam', true); }, msair: saiMundo,
  mmarca() { const d = menusM.qual; segueMundo(); passeio.guia(d); }, mvai() { const d = menusM.qual; segueMundo(); painel.apaga(() => passeio.comecaLa(d)); }, mdenovo() { segueMundo(); painel.apaga(() => passeio.comecaLa(passeio.ultimo)); }, msegue: segueMundo,
  sair() { jogo.pausado = false; som.pausa(false); jogo.desmonta(); if (copa && prefs.copa) { jogo.monta(motor.E, { fundo: true, modo: 2 }); som.menu(true); telas.abre('copa'); } else titulo(); }, denovo() { partida(ultima.cfg, ultima.est); }, desafia() { prefs.dif = ultima.cfg.dif = ultima.cfg.dif + ajuste; prefs.salva(); partida(ultima.cfg, ultima.est); }, trocacarro() { copa = false; garagem(); }, menu: titulo,
  vecopa() { copa = true; jogo.monta(motor.E, { fundo: true, modo: 2 }); som.menu(true); telas.abre('copa'); }, voltou(t) { if (passeio) { if (t === 'mapa') segueMundo(); else if (t === 'mundo' && passeio.andou) dirige(); else saiMundo(); return; } if (t === 'oficina' && copa && prefs.copa) { tiraVitrine(); acoes.vecopa(); } else titulo(); },
  mudou(k) { if (k === 'hora' && passeio) passeio.muda(prefs.hora); if (k === 'pedais') { if (prefs.pedais && prefs.camera !== 'atras') { prefs.camera = 'atras'; prefs.salva(); telas.marca(); if (jogo.rolando) { jogo.camera.modo = 'atras'; camera.corta(); } } if (!passeio && jogo.rolando) ctl.jeito(prefs.pedais ? 'pedais' : 'bola'); } if (k === 'fps') motor.conta_fps(prefs.fps); if (k === 'camera' && jogo.rolando) { jogo.camera.modo = prefs.camera; camera.corta(); } if (k === 'qualidade') motor.escolhe(); if (k === 'canhoto') { corpo.classList.toggle('canhoto', prefs.canhoto); ctl.descansa(); } if (k === 'vibra') ctl.vibra = prefs.vibra; som.ajusta(); },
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
  if (passeio) passeio.quadro(dt); else if (vitrine) { const pe = innerWidth < innerHeight; vitrine.quadro(dt, camera, pe ? { x: 0, y: 0.23 } : { x: 0.2, y: -0.03 }); som.quadro(dt, null); } else jogo.quadro(calma.matches && !jogo.rolando ? dt * 0.4 : dt);
  motor.desenha(motor.E.cena, camera.cam); motor.mede(dt, passeio ? passeio.estado !== 'dirige' || passeio.pausado : !vitrine && jogo.estado !== 'jogo' || jogo.fundo);
}

function tamanho() { motor.tela(); camera.tela(innerWidth, innerHeight); ctl.descansa(); if (passeio) { painel.bus.mede(); if (telas.atual === 'mapa') { menusM.carta.mede(); menusM.carta.zoom(1, menusM.carta.cx, menusM.carta.cy); } } else hud.mapa && jogo.p && hud.mede(); }

function teclaMundo(k) {
  if (!passeio || passeio.estado !== 'dirige' || passeio.pausado) return; if (k === 'Escape' || k === 'KeyP') pausaMundo(); else if (k === 'KeyC') { passeio.trocaCamera(); som.toca('clique', 0.4, { bus: som.tela }); } else if (k === 'KeyL') { passeio.farol = !passeio.farol; ctl.bF.classList.toggle('aceso', passeio.farol); som.toca('encaixe', 0.25, { bus: som.tela, taxa: 1.6 }); } else if (k === 'KeyM') acoes.mmapa(); else if (k === 'KeyR') painel.apaga(() => passeio.volta()); else if (/^(Enter|KeyE|PadA)$/.test(k)) passeio.aceita();
}
/** Arrastar o dedo (ou o mouse) no meio da tela olha em volta do carro. */
function olhaEmVolta() {
  const c = $('#cena'); let id = null, x = 0, y = 0; c.addEventListener('pointerdown', e => { if (!passeio || telas.atual || id !== null) return; id = e.pointerId; x = e.clientX; y = e.clientY; try { c.setPointerCapture(id); } catch {} }); c.addEventListener('pointermove', e => { if (e.pointerId !== id || !passeio) return; passeio.arrasta(e.clientX - x, e.clientY - y); x = e.clientX; y = e.clientY; }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) c.addEventListener(n, e => { if (e.pointerId === id) id = null; });
}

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
    progresso(0.04); motor = new Motor($('#cena'), prefs); camera = new Camera(); ctl = new Controles($('#toque')); hud = new Hud($('#hud')); som = new Som(prefs); ctl.vibra = prefs.vibra; motor.conta_fps(prefs.fps); corpo.classList.toggle('canhoto', prefs.canhoto); ctl.descansa(); corpo.classList.toggle('teclado', !ctl.tocou);
    const fontes = Promise.all(["400 40px 'Shrikhand'", "600 20px 'Barlow Condensed'", "700 20px 'Barlow Condensed'", "800 20px 'Barlow Condensed'", "700 20px 'Cinzel'"].map(f => document.fonts.load(f))).catch(() => {});
    const inicial = estadioDe(url.get('estadio') || 'coliseu').id; let a = 0, b = 0; const soma = () => progresso(0.08 + 0.3 * a + 0.6 * b);
    await fontes; const [m] = await Promise.all([motor.modelos().then(r => { a = 1; soma(); return r; }), motor.estadio(inicial, CORES, p => { b = p; soma(); })]); modelos = m;
    jogo = new Jogo({ motor, camera, hud, controles: ctl, som, prefs, modelos }); telas = new Telas($('#telas'), prefs, acoes); oficina = new Oficina($('#telas'), prefs, (n, v, op) => som.toca(n, v, { bus: som.tela, ...op })); jogo.aoFim = fim; jogo.aoPausar = p => { if (p) { ctl.ativo = false; telas.abre('pausa'); } else ctl.ativo = true; };
    tamanho(); addEventListener('resize', tamanho); addEventListener('orientationchange', () => setTimeout(tamanho, 200));
    ctl.aoTecla = (k, e) => { som.liga(); if (telas.atual) { if (telas.navega(k) && e) e.preventDefault(); return; } if (passeio) { teclaMundo(k); return; } if (k === 'Escape' || k === 'KeyP') jogo.pausa(); else if (k === 'KeyC') jogo.trocaCamera(); else if (/Space|Enter|PadA|KeyJ/.test(k)) jogo.pula(); };
    ctl.aoBotao = k => teclaMundo(k === 'farol' ? 'KeyL' : 'KeyC'); $('#pausar').addEventListener('click', () => passeio ? pausaMundo() : jogo.pausa()); olhaEmVolta(); for (const g of ['click', 'touchend', 'keydown']) addEventListener(g, () => som.liga(), { capture: true, passive: true }); addEventListener('pointerdown', e => { if (e.pointerType === 'touch' && corpo.classList.contains('teclado')) { corpo.classList.remove('teclado'); ctl.descansa(); } if (!telas.atual && !passeio && e.target.id !== 'pausar') jogo.pula(); }, true);
    addEventListener('visibilitychange', () => { if (document.hidden) { if (passeio) pausaMundo(); else jogo.pausa(); som.dorme(true); } else som.dorme(false); }); addEventListener('contextmenu', e => e.preventDefault());
    window.autobol = { som, voltar() { if (passeio) { if (ocupado) return true; const t = telas.atual; if (!t) pausaMundo(); else if (t === 'pausam' || t === 'feito') segueMundo(); else telas.volta(); return true; } if (vitrine && vitrine.tr) { vitrine.pula(); return true; } if (!telas.atual) { jogo.pausa(); return true; } if (telas.atual === 'titulo') return false; if (telas.atual === 'pausa') acoes.continua(); else if (telas.atual === 'resultado') titulo(); else telas.volta(); return true; }, pausar() { if (passeio) pausaMundo(); else jogo.pausa(); som.dorme(true); }, acordar() { som.dorme(false); }, jogo, motor, camera, telas, prefs, acoes, ctl, get vitrine() { return vitrine; }, get oficina() { return oficina; }, get passeio() { return passeio; }, get painel() { return painel; } };
    if (url.has('jogar')) await partida({ meu: url.get('carro') || prefs.carro, modo: +(url.get('modo') || 1), dif: +(url.get('dif') || 1), tempo: +(url.get('tempo') || 120), rival: url.get('rival'), nomes: ['VOCÊ', motor.E.est.time] }, inicial); else { titulo(); jogo.quadro(0.001); await motor.aquece(camera.cam); }
    progresso(1); requestAnimationFrame(quadro); pronto(); window.pronto = true; if (url.has('mundo')) entraMundo(); telaCheia(); retoma();
  } catch (e) { falha(e); }
}
comeca();
