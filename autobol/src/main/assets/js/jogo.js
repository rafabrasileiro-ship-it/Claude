// Uma partida do começo ao fim: liga controles, simulação, IA, câmera, tela e som. Também toca a partida de fundo do menu.
import { Partida, PASSO, limita, volta } from './sim.js';
import { pensa } from './ia.js';
import { CARROS, carroDe, carroCom, reforca, reforcoDos, estadioDe, difDe } from './dados.js';
import { Vista, Gravador } from './partida3d.js';

export const CORES = ['#1559e8', '#e5281c'];
const R = Math.random, sorteia = l => l[R() * l.length | 0];

/** Escala os carros: o jogador, os companheiros e os rivais, sem repetir dentro do time. niveis: peças do carro do jogador;
    dif (0 a 2) diz quanto do investimento dele os outros acompanham: nada no Fácil, um terço no Médio, dois terços no Difícil. */
export function escala(meu, n, rival, niveis = null, dif = 0) {
  const t = [[], []], b = reforcoDos(niveis, dif);
  if (meu) t[0].push({ modelo: niveis ? carroCom(meu, niveis) : carroDe(meu), humano: true });
  if (rival) t[1].push({ modelo: reforca(carroDe(rival), b), humano: false });
  for (const time of t) while (time.length < n) time.push({ modelo: reforca(sorteia(CARROS.filter(c => !time.some(j => j.modelo.id === c.id) && !(n === 1 && c.id === meu))), b), humano: false });
  return t;
}

export class Jogo {
  constructor({ motor, camera, hud, controles, som, prefs, modelos }) { Object.assign(this, { motor, camera, hud, ctl: controles, som, prefs, modelos }); this.estado = 'nada'; this.vista = null; this.aoFim = () => {}; this.aoPausar = () => {}; }

  /** cfg: { meu, modo (1 a 3), dif (0 a 2), tempo (s), rival, nomes } ou { fundo: true } */
  monta(E, cfg) {
    this.desmonta(); const fundo = !!cfg.fundo, n = cfg.modo || 2, dif = difDe(cfg.dif ?? 1);
    this.cfg = cfg; this.E = E; this.fundo = fundo;
    this.p = new Partida({ estadio: E.est, times: cfg.times || escala(fundo ? null : cfg.meu, n, cfg.rival, cfg.niveis, cfg.dif ?? 1), tempo: cfg.tempo || 120, semente: R() * 1e9 | 0, difs: fundo ? [difDe(2), difDe(2)] : [difDe(Math.max(1, cfg.dif ?? 1)), dif], livre: fundo });
    this.meu = this.p.carros.findIndex(c => c.humano); this.eu = this.meu >= 0 ? this.p.carros[this.meu] : null;
    this.g = new Gravador(this.p); this.g.grava(); this.g.grava();
    this.vista = new Vista(E, this.p, this.modelos, { cores: CORES, meu: this.meu, reflexo: 1, leve: this.motor.leve, nivel: () => this.motor.nivel }); const vista = this.vista; if (this.eu) this.motor.detalhe(this.eu.modelo.id).then(m => { if (this.vista === vista) vista.enriquece(m); }).catch(() => {});
    this.nomes = cfg.nomes || ['AZUL', E.est.time]; this.acum = 0; this.t = 0; this.animo = [0.3, 0.3]; this.ola = -9; this.semGol = 0; this.pulaT = 0; this.lento = 1;
    this.camera.modo = fundo ? 'tv' : this.prefs.camera; this.camera.corta(); this.ctl.larga(); this.ganhou = null; this.dicas = fundo ? null : { passo: this.prefs.jogos ? 9 : 0, t: 0 };
    this.vista.le(this.g.foto(0), this.g.foto(1), 1); E.placar(this.nomes, [0, 0], null);
    if (fundo) this.estado = 'jogo'; else { this.hud.comeca(this.p, CORES, this.nomes); this.muda('abertura'); }
    return this;
  }

  desmonta() { if (this.vista) { this.vista.descarta(); this.vista = null; } this.estado = 'nada'; }
  muda(e) { this.estado = e; this.t = 0; document.body.classList.toggle('cena', e !== 'jogo' && e !== 'replay'); }
  get rolando() { return this.estado !== 'nada' && !this.fundo; }
  pausa() { if (!this.rolando || this.pausado || this.estado === 'acabou') return; this.pausado = true; this.ctl.larga(); this.som.pausa(true); this.aoPausar(true); }
  continua() { if (!this.pausado) return; this.pausado = false; this.som.pausa(false); this.aoPausar(false); }
  /** Toque ou tecla durante abertura, comemoração e replay pula a cena. */
  pula() { if (this.t < 0.35) return false; if (this.estado === 'abertura') { this.camera.transita(0.7); this.muda('jogo'); return true; } if (this.estado === 'replay' || (this.estado === 'gol' && this.t > 1.2)) { this.volta(); return true; } return false; }
  trocaCamera() { this.prefs.camera = this.camera.modo = this.camera.modo === 'atras' ? 'tv' : 'atras'; this.camera.transita(0.5); this.camera.corta(); this.prefs.salva(); return this.camera.modo; }

  /** Passa o que o jogador quer para o carro dele. */
  comanda() {
    const c = this.eu, i = this.ctl.le(), cmd = c.cmd; let x = i.x, z = i.y; cmd.pedais = !!i.pedais;
    if (i.pedais) { cmd.dir = i.x; cmd.gas = i.gas; cmd.freio = i.freio; cmd.x = cmd.z = 0; cmd.turbo = i.turbo; cmd.chute = i.chute; cmd.mira = Math.abs(i.x) > 0.25 ? c.h - i.x * 0.45 : null; return; }
    if (this.camera.modo === 'atras') { const r = this.camera.rumo, s = Math.sin(r), k = Math.cos(r); x = -k * i.x - s * i.y; z = s * i.x - k * i.y; }
    cmd.x = x; cmd.z = z; cmd.turbo = i.turbo; cmd.chute = i.chute; cmd.mira = Math.hypot(x, z) > 0.2 ? Math.atan2(x, z) : null;
  }

  quadro(dt) {
    if (this.estado === 'nada' || this.pausado) return; this.t += dt; const { p, g, vista, camera } = this;
    if (this.estado === 'replay') { this.replay(dt); return; }
    let k = 1;
    if (this.estado !== 'abertura') {
      this.lento += ((this.estado === 'gol' && this.t < 0.7 ? 0.3 : 1) - this.lento) * Math.min(1, dt * 9); this.acum += Math.min(dt, 0.1) * this.lento;
      while (this.acum >= PASSO) { this.acum -= PASSO; if (this.eu) this.comanda(); pensa(p, PASSO); p.passo(); g.grava(); this.eventos(); if (this.estado === 'replay') return; }
      k = this.acum / PASSO;
    }
    vista.le(g.foto(g.k - 1), g.foto(g.k), k); this.clima(dt);
    const eu = this.eu, dono = p.bola.dono, carrega = eu && dono === eu && eu.carga >= 0; let mira = null;
    if (carrega) { const m = p.mira(eu, eu.carga); mira = this.m = Object.assign(this.m || {}, { rumo: m.rumo, noGol: m.noGol, carga: eu.carga }); }
    const c = this.eu ? vista.carros[this.meu].s : null;
    if (this.fundo) camera.voo(this.E.est, this.t + 3, dt, vista.b);
    else if (this.estado === 'abertura') this.abertura(dt, c);
    else if (this.estado === 'gol' && this.autorS) camera.gol(this.autorS, this.E.est, dt, this.t);
    else if (this.estado === 'fim') { camera.rumoGol = 2.6; camera.gol(c, this.E.est, dt, this.t); }
    else camera.jogo(c, vista.b, this.E.est, dt, p.fase === 'entrada');
    vista.quadro(dt, camera.cam, { mira, dono: dono ? dono.time : -1, ultimo: p.bola.ultimo ? p.bola.ultimo.time : 0, animo: this.animo, semAnel: this.estado !== 'jogo' });
    camera.aplica(dt, vista.tremor, c && c.turbo && this.estado === 'jogo' ? 1 : 0); this.sombra(dt);
    if (!this.fundo) {
      this.hud.quadro(p, vista, camera.cam, this.estado === 'jogo' ? this.meu : -1, this.estado !== 'jogo');
      const a = p.acaoDe(eu); this.ctl.mostra(a, eu.carga, eu.tanque, a === 'bote' && eu.esperaBote > 0); this.ensina(dt);
      this.E.placar(this.nomes, p.placar, p.ouro ? -1 : Math.ceil(p.tempo));
      if (this.estado === 'gol' && this.t > 2.3) this.comecaReplay();
      if (this.estado === 'fim' && this.t > 3.4) { this.muda('acabou'); this.aoFim(this.resultado()); }
    } else if (this.estado === 'gol' && this.t > 2.6) this.volta();
    this.som.quadro(dt, this);
  }

  /** Mapa de sombra em volta do que a câmera enxerga. */
  sombra() { const c = this.camera, d = this.fundo ? 46 : 27; const a = c.alvo, q = c.cam.position; const f = this.fundo ? 0 : 0.62; this.E.foca(q.x + (a.x - q.x) * f * 1.05, this.fundo ? 0 : q.z + (a.z - q.z) * f, d); }

  abertura(dt, c) {
    const { est } = this.E, cam = this.camera, k = Math.min(1, this.t / 2.6), s = k * k * (3 - 2 * k), a = Math.PI * (0.62 - 0.40 * s);
    cam.p2.set(Math.sin(a) * est.W * 0.80, 7.5 + 4 * s, Math.cos(a) * est.L * 0.62 * (1 - 0.2 * s)); cam.a2.set(-est.W * 0.25 * (1 - s), 6.5 - 2.5 * s, -est.L * 0.75 + 10 * s); cam.move(dt, 30, 30);
    if (this.t > 2.6) { cam.transita(1.3); cam.corta(); this.muda('jogo'); }
  }

  /** Torcida reage ao lance. */
  clima(dt) {
    const p = this.p, b = p.bola, A = this.animo; if (this.estado === 'gol') { A[this.golTime] = 1; A[1 - this.golTime] = 0.02; } else for (const i of [0, 1]) { const perto = Math.abs(b.z) > this.E.est.L * 0.55 && (b.z < 0 ? 0 : 1) === i ? 0.35 : 0; A[i] = 0.24 + perto + (p.tempo < 15 || p.ouro ? 0.2 : 0); }
    this.semGol += dt; if (this.semGol > 24 && this.ola < -4) { this.ola = -Math.PI; this.semGol = 0; } if (this.ola > -4) { this.ola += dt * 0.9; if (this.ola > Math.PI * 3) this.ola = -9; }
    if (this.E.torcida) this.E.torcida.material.uniforms.uOla.value = this.ola;
  }

  eventos() {
    const p = this.p, ev = p.eventos; if (!ev.length) return; const lista = ev.splice(0); this.vista.le(this.g.foto(this.g.k - 1), this.g.foto(this.g.k), 1);
    for (const e of lista) { this.g.evento(e); this.vista.evento(e); this.som.evento(e, this); if (!this.fundo) this.narra(e); else if (e.tipo === 'gol') { this.golTime = e.time; this.muda('gol'); this.autorS = null; } }
  }

  narra(e) {
    const h = this.hud, eu = this.eu;
    switch (e.tipo) {
      case 'contagem': h.aviso(String(e.n), 'num', 0.85); break;
      case 'vai': h.aviso('Valendo!', 'num', 0.8); break;
      case 'roubo': if (e.ladrao === eu) h.aviso('Roubou!', 'bom', 0.9); else if (e.vitima === eu) h.aviso('Roubaram sua bola', 'ruim', 1.0); break;
      case 'dividida': if (e.a === eu || e.b === eu) h.aviso('Dividida!', '', 0.8); break;
      case 'escapou': if (e.carro === eu && !e.autor) h.aviso('A bola escapou', 'ruim', 0.9); break;
      case 'defesa': if (e.goleiro) h.aviso('Defendeu!', e.goleiro.time === 0 ? 'bom' : 'ruim', 1.0); else if (e.carro === eu) h.aviso('Salvou!', 'bom', 1.0); break;
      case 'derrubou': if (e.carro === eu) h.aviso('Derrubou o goleiro!', 'bom', 1.0); break;
      case 'trave': h.aviso('Na trave!', '', 1.0); break;
      case 'ouro': h.aviso('Gol de ouro', 'gol', 1.9, 'Quem marcar primeiro vence'); break;
      case 'gol': {
        this.golTime = e.time; this.autorS = e.autor ? this.vista.carros[e.autor.i].s : null; this.camera.rumoGol = Math.atan2(-(e.x) * 0.4 + 3, e.z > 0 ? -8 : 8); this.muda('gol'); this.semGol = 0; this.lento = 0.3; this.kGol = this.g.k;
        const quem = e.contra ? 'Gol contra' : e.autor === eu ? (e.conduzindo ? 'Entrou com bola e tudo' : 'Seu gol!') : `${e.autor ? e.autor.modelo.nome : ''} marcou`;
        h.aviso('Gol!', 'gol t' + e.time, 2.2, quem); break; }
      case 'fim': this.ganhou = e.vencedor === 0; this.muda('fim'); h.aviso(this.ganhou ? 'Vitória!' : 'Fim de jogo', 'gol t' + (this.ganhou ? 0 : 1), 3.2, `${this.p.placar[0]} a ${this.p.placar[1]}`); if (this.ganhou) { const s = this.vista.carros[this.meu].s; for (const d of [-6, 0, 6]) this.vista.confete(s.x + d, 6, s.z, 50, [[0.02, 0.1, 0.8], [0.95, 0.95, 0.92], [1, 0.7, 0.1]], 12); } break;
    }
  }

  comecaReplay() {
    if (this.prefs.replay === false) { this.volta(); return; }
    this.muda('replay'); const g = this.g; this.rk = Math.max(g.k - g.max + 2, this.kGol - 165, 1); this.rIni = this.rk; this.rFim = Math.min(this.kGol + 26, g.k - 1); this.camera.corta(); this.camera.lr = 0; this.camera.dentro = false; this.camera.golX = this.g.evs.filter(q => q.e.tipo === 'gol').pop()?.e.x || 1;
    this.hud.limpa(); document.body.classList.add('replay'); this.vista.marcas.ult.clear();
  }

  replay(dt) {
    const { g, vista, camera } = this, k = (this.rk - this.rIni) / (this.kGol - this.rIni), v = k > 0.82 && k < 1.02 ? 0.32 : 0.8, antes = Math.floor(this.rk); this.rk += Math.min(dt, 0.1) * 60 * v; const agora = Math.floor(this.rk);
    if (agora >= this.rFim) { this.volta(); return; }
    vista.le(g.foto(agora - 1), g.foto(agora), this.rk - agora); for (const q of g.evs) if (q.k > antes && q.k <= agora) { vista.evento(q.e, true); this.som.evento(q.e, this, true); }
    camera.replay(vista.b.viva ? vista.b : this.ub || vista.b, this.E.est, this.golTime === 0 ? -1 : 1, k, dt); if (vista.b.viva) this.ub = { ...vista.b };
    vista.quadro(dt * v, camera.cam, { dono: -1, ultimo: this.golTime, animo: this.animo, semAnel: true }); camera.aplica(dt, 0, 0); this.sombra(); this.hud.quadro(this.p, vista, camera.cam, -1, true); this.som.quadro(dt, this);
  }

  volta() { document.body.classList.remove('replay'); this.hud.limpa(); this.vista.marcas.ult.clear(); this.p.segue(); this.g.grava(); this.g.grava(); this.eventos(); this.camera.corta(); this.acum = 0; if (this.estado !== 'fim') this.muda('jogo'); }

  /** Dicas só na primeira partida, uma de cada vez, quando fazem sentido. */
  ensina(dt) {
    const d = this.dicas; if (!d || d.passo > 3) { if (d && d.passo < 9) { d.passo = 9; this.hud.dica(null); } return; } if (this.estado !== 'jogo') { this.hud.dica(null); return; }
    const p = this.p, eu = this.eu, tq = this.ctl.tocou && this.ctl.meio !== 'teclado', b = p.bola; d.t += dt;
    if (d.passo === 0) { this.hud.dica(tq ? this.ctl.modo === 'pedais' ? 'Acelere no pedal e vire no volante. Encoste na bola!' : `Arraste o dedo na ${this.prefs.canhoto ? 'direita' : 'esquerda'} para dirigir. Encoste na bola!` : 'Setas ou WASD para dirigir. Encoste na bola!'); if (b.dono === eu) { d.passo = 1; d.t = 0; } }
    else if (d.passo === 1) { this.hud.dica('A bola gruda na frente do carro. Leve até o gol lá em cima!'); if (d.t > 4.5) { d.passo = 2; d.t = 0; } }
    else if (d.passo === 2) { this.hud.dica(b.dono === eu ? (tq ? 'Segure LANÇAR para carregar e solte para chutar' : 'Segure ESPAÇO para carregar e solte para chutar') : b.dono && b.dono.time === 1 ? (tq ? 'Encoste no rival ou use BOTE para roubar a bola' : 'Encoste no rival ou use ESPAÇO para dar o bote') : null); if (d.t > 14) { d.passo = 3; d.t = 0; } }
    else if (d.passo === 3) { this.hud.dica(tq ? 'TURBO deixa você mais rápido. Os raios no chão enchem o tanque' : 'SHIFT liga o turbo. Os raios no chão enchem o tanque'); if (d.t > 5) d.passo = 4; }
  }

  resultado() { const p = this.p, c = this.eu, t = p.posse[0] + p.posse[1] || 1, soma = (i, k) => p.times[i].reduce((s, q) => s + q[k], 0); return { ganhou: this.ganhou, placar: [...p.placar], ouro: p.ouro, nomes: this.nomes, cfg: this.cfg, estadio: this.E.est, eu: { gols: c.gols, chutes: c.chutes, roubos: c.roubos }, linhas: [['Posse de bola', Math.round(p.posse[0] / t * 100), Math.round(p.posse[1] / t * 100), '%'], ['Chutes ao gol', soma(0, 'chutes'), soma(1, 'chutes'), ''], ['Bolas roubadas', soma(0, 'roubos'), soma(1, 'roubos'), ''], ['Defesas', soma(0, 'defesas') + p.goleiros[0].defesas, soma(1, 'defesas') + p.goleiros[1].defesas, '']] }; }
}
