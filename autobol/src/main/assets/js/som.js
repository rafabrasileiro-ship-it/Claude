// Som: motores com marchas, torcida que acompanha o lance, golpes no lugar certo da tela e buzina de gol de cada estádio.
import { VOLTAS } from './voltas.js';

const MENU = ['clique', 'troca', 'confirma', 'multidao'];
/** Sons da oficina, buscados quando ela abre. */
export const OFICINA = ['capo', 'chave', 'guincho', 'encaixe', 'arranque', 'moedas', 'turbo', 'turbo_v', 'derrapa', 'chutao', 'canhao', 'pastilha', 'batidao'];
const LANCES = ['chute1', 'chute2', 'chute3', 'chutao', 'canhao', 'quique1', 'quique2', 'trave', 'defesa', 'batida1', 'batida2', 'batida3', 'batidao', 'parede', 'bote', 'mergulho', 'roubo', 'domina', 'turbo', 'turbo_v', 'pastilha', 'pede',
  'apito1', 'apito2', 'apito3', 'conta', 'vai', 'fogos', 'taca', 'festa', 'viva', 'uuh'];
// cama: [som, volume, velocidade]; chao: som dos pneus escorregando; tom: velocidade das vozes; abafa: corte dos agudos (Hz)
const CASA = {
  coliseu: { cama: [['multidao', 1], ['tambores', 0.42]], chao: 'terra', gol: 'trombeta' },
  maracana: { cama: [['multidao', 0.85], ['batucada', 0.80]], chao: 'terra', gol: 'buzina' },
  toquio: { cama: [['multidao', 0.75], ['neon', 0.62]], chao: 'derrapa', gol: 'gongo' },
  antartida: { cama: [['pinguins', 0.95], ['vento', 0.55]], chao: 'gelo', gol: 'buzina', festa: 'pinguins_festa' },
  lua: { cama: [['multidao', 0.9, 1.5]], chao: 'terra', gol: 'buzina', tom: 1.5, abafa: 2600 },
};
// altura do som (Hz) da gravação em marcha lenta (b) e em giro alto (a), e a faixa que o motor percorre
const MOTORES = {
  flecha: { b: 22, a: 77, min: 25, max: 205, vol: 0.9, marchas: 5 },
  canhao: { b: 21, a: 50, min: 21, max: 112, vol: 1.1, marchas: 3 },
  besouro: { b: 48, a: 66, min: 42, max: 138, vol: 0.9, marchas: 4 },
  gatuno: { b: 24, a: 130, min: 29, max: 225, vol: 0.85, marchas: 4 },
  brutus: { b: 27, a: 88, min: 25, max: 108, vol: 1.2, marchas: 4 },
  foguete: { b: 100, a: 100, min: 72, max: 150, vol: 0.9, marchas: 1 },
};
const R = Math.random, lim = (v, a, b) => v < a ? a : v > b ? b : v, suave = (a, b, x) => { const t = lim((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export class Som {
  constructor(prefs) { this.p = prefs; this.ctx = null; this.buf = {}; this.pedidos = {}; this.ult = {}; this.carros = []; this.camas = []; this.casa = null; this.noMenu = true; this.calado = false; this.ouve = { x: 0, y: 0, z: 0, rx: 1, rz: 0 }; this.zona = 0.3; }

  /** Só funciona a partir de um toque ou tecla: os navegadores exigem. */
  liga() {
    if (!this.p.som || this.dormindo) return;
    if (!this.ctx) {
      const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
      let c; try { c = new C({ latencyHint: 'interactive' }); } catch { return; }
      this.ctx = c; const g = (v, para) => { const n = c.createGain(); n.gain.value = v; n.connect(para); return n; };
      const comp = c.createDynamicsCompressor(); comp.threshold.value = -13; comp.knee.value = 12; comp.ratio.value = 5; comp.attack.value = 0.003; comp.release.value = 0.22;
      const teto = c.createDynamicsCompressor(); teto.threshold.value = -4; teto.knee.value = 2; teto.ratio.value = 20; teto.attack.value = 0.001; teto.release.value = 0.09; comp.connect(teto); teto.connect(c.destination); this.teto = teto;
      this.geral = g(0.85, comp); this.cena = g(1, this.geral); this.surdo = c.createBiquadFilter(); this.surdo.type = 'lowpass'; this.surdo.frequency.value = 20000; this.surdo.connect(this.cena);
      this.efeitos = g(1, this.surdo); this.motores = g(0.5, this.surdo); this.tela = g(0.8, this.geral); this.publico = g(1, this.geral); this.fundo = g(0, this.geral);
      this.abertura = c.createBiquadFilter(); this.abertura.type = 'lowpass'; this.abertura.frequency.value = 20000; this.abertura.connect(this.publico);
      this.carrega(MENU).then(() => { if (this.noMenu) this.trocaCama(null); }); this.toca_musica();
    }
    if (this.ctx.state !== 'running' && !this.calado) this.ctx.resume().catch(() => {});
  }

  /** Busca e decodifica os sons que faltam; o jogo não espera por eles. */
  carrega(nomes) {
    if (!this.ctx) return Promise.resolve();
    return Promise.all(nomes.map(n => this.pedidos[n] ||= fetch(`sons/${n}.mp3`).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(b => new Promise((ok, no) => this.ctx.decodeAudioData(b, ok, no))).then(b => { this.buf[n] = b; }).catch(e => { delete this.pedidos[n]; console.warn('som', n, e); })));
  }
  esquece(n) { delete this.buf[n]; delete this.pedidos[n]; }

  volta(nome, bus, vol = 0, taxa = 1, filtro = null) {
    const b = this.buf[nome]; if (!b) return null; const c = this.ctx, s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.loop = true; s.loopStart = 0.06; s.loopEnd = 0.06 + (VOLTAS[nome] || b.duration - 0.06); s.playbackRate.value = taxa; g.gain.value = vol;
    s.connect(g); g.connect(bus); s.start(0, 0.06 + R() * (VOLTAS[nome] || 0.1) * 0.9); return { s, g, nome, taxa };
  }
  para(v, em = 0.3) { if (!v) return; const t = this.ctx.currentTime; v.g.gain.setTargetAtTime(0, t, em / 3); try { v.s.stop(t + em * 1.6); } catch {} }

  /** Um golpe: vol 0 a 1; op = { taxa, x, y, z, longe, varia, bus, atraso, junto } */
  toca(nome, vol = 1, op = {}) {
    const c = this.ctx, b = this.buf[nome]; if (!c || !b || c.state !== 'running' || vol < 0.012) return; const t = c.currentTime + (op.atraso || 0), chave = op.junto || nome; if (t - (this.ult[chave] ?? -9) < (op.min || 0.05)) return;
    let pan = 0; if (op.x !== undefined) { const o = this.ouve, dx = op.x - o.x, dy = (op.y || 0) - o.y, dz = op.z - o.z, d = Math.hypot(dx, dy, dz) || 1, q = op.longe || 30; vol *= 1 / (1 + (d / q) ** 2) * 1.35; pan = lim((dx * o.rx + dz * o.rz) / d * 1.1, -0.85, 0.85); if (vol < 0.012) return; }
    this.ult[chave] = t; const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.playbackRate.value = (op.taxa || 1) * (1 + (R() - 0.5) * (op.varia ?? 0.1)); g.gain.value = Math.min(vol, 1.4); s.connect(g);
    const bus = op.bus || this.efeitos; if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(bus); } else g.connect(bus); s.start(t);
  }

  /* ---------------------------------------------------------------- música e torcida de fundo */
  async toca_musica() {
    if (this.musica || !this.ctx || !this.noMenu || this.p.musica === false) return; await this.carrega(['musica']); if (this.musica || !this.noMenu || !this.buf.musica) return;
    this.musica = this.volta('musica', this.fundo, 1); this.fundo.gain.setTargetAtTime(0.42, this.ctx.currentTime, 0.5);
  }
  tira_musica() { if (!this.musica) return; this.fundo.gain.setTargetAtTime(0, this.ctx.currentTime, 0.25); const m = this.musica; this.musica = null; this.para(m, 1); setTimeout(() => { if (!this.musica) this.esquece('musica'); }, 2500); }

  trocaCama(id) {
    if (!this.ctx) return; for (const v of this.camas) this.para(v, 0.8); this.camas = []; const casa = CASA[id] || null; this.casa = casa; const lista = casa ? casa.cama : [['multidao', 1]];
    for (const [n, vol, taxa] of lista) { const v = this.volta(n, n === 'multidao' || n === 'pinguins' ? this.abertura : this.publico, 0, taxa || 1); if (v) { v.vol = vol; v.gente = n === 'multidao' || n === 'pinguins'; this.camas.push(v); } }
    this.surdo.frequency.setTargetAtTime(casa && casa.abafa ? casa.abafa : 20000, this.ctx.currentTime, 0.1);
  }

  /* ---------------------------------------------------------------- oficina */
  /** Põe um motor na bancada (mudo até giraProva) ou tira (null). A música abaixa enquanto ele está ligado. */
  prova(id) {
    const c = this.ctx, q = this.pv; if (!c || (q && q.id === id) || (!q && !id)) return; if (q) { this.pv = null; for (const k of ['b', 'a']) this.para(q[k], 0.25); setTimeout(() => q.g.disconnect(), 700); }
    if (this.musica) this.fundo.gain.setTargetAtTime(id ? 0.12 : 0.42, c.currentTime, 0.35); if (!id) return; const g = c.createGain(), v = this.pv = { id, g, m: MOTORES[id] }; g.gain.value = 0; g.connect(this.tela);
    this.carrega([`m_${id}_b`, `m_${id}_a`]).then(() => { if (this.pv === v) { v.b = this.volta(`m_${id}_b`, g); v.a = this.volta(`m_${id}_a`, g); } });
  }
  /** Giro do motor da bancada (0 a 1) e volume. */
  giraProva(giro, vol) {
    const v = this.pv; if (!v || !v.b || !v.a) return; const t = this.ctx.currentTime, m = v.m, hz = m.min + (m.max - m.min) * giro, x = suave(0.10, 0.52, giro) * Math.PI / 2;
    v.b.g.gain.setTargetAtTime(Math.cos(x) * 0.85, t, 0.03); v.a.g.gain.setTargetAtTime(Math.sin(x), t, 0.03); v.b.s.playbackRate.setTargetAtTime(hz / m.b, t, 0.03); v.a.s.playbackRate.setTargetAtTime(hz / m.a, t, 0.03); v.g.gain.setTargetAtTime(vol * m.vol * (0.30 + 0.55 * giro), t, 0.04);
  }

  /** b = true quando está nos menus (toca música); false quando a partida começa. */
  menu(b) { this.noMenu = b; if (!this.ctx) return; if (b) { this.soltaCarros(); this.trocaCama(null); this.toca_musica(); } else this.tira_musica(); }

  /** Prepara a partida: carrega o que falta e liga os motores e a torcida da casa. */
  async partida(jogo) {
    this.noMenu = false; if (!this.ctx) return; this.tira_musica(); this.soltaCarros(); const id = jogo.E.id, casa = CASA[id], modelos = [...new Set(jogo.p.carros.map(c => c.modelo.id))], vez = this.vez = {};
    for (const n of ['tambores', 'batucada', 'neon', 'pinguins', 'vento', 'pinguins_festa', 'gelo', 'derrapa', 'terra', 'trombeta', 'gongo', 'buzina']) if (this.buf[n] && ![...casa.cama.map(q => q[0]), casa.festa, casa.chao, casa.gol].includes(n)) this.esquece(n);
    await this.carrega([...casa.cama.map(q => q[0]), casa.chao, casa.gol, ...(casa.festa ? [casa.festa] : []), ...modelos.flatMap(m => [`m_${m}_b`, `m_${m}_a`]), ...LANCES]); if (vez !== this.vez || this.noMenu) return;
    this.trocaCama(id); this.soltaCarros();
    for (const c of jogo.p.carros) { const m = c.modelo.id, eu = c === jogo.eu, saida = this.ctx.createGain(), pan = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null; saida.gain.value = 0; if (pan) { saida.connect(pan); pan.connect(this.motores); } else saida.connect(this.motores);
      const v = { b: this.volta(`m_${m}_b`, saida), a: this.volta(`m_${m}_a`, saida), t: eu || jogo.p.carros.length < 5 ? this.volta('turbo_v', saida) : null, d: eu ? this.volta(casa.chao, saida) : null, saida, pan, m: MOTORES[m], eu, giro: 0.1, carga: 0, vel: 0, i: c.i }; this.carros.push(v); }
  }
  soltaCarros() { for (const v of this.carros) { for (const k of ['b', 'a', 't', 'd']) this.para(v[k], 0.2); const { saida, pan } = v; setTimeout(() => { saida.disconnect(); if (pan) pan.disconnect(); }, 600); } this.carros = []; }

  /* ---------------------------------------------------------------- a cada quadro */
  quadro(dt, jogo) {
    const c = this.ctx; if (!c || c.state !== 'running') return; const t = c.currentTime, joga = jogo && !jogo.fundo, animo = jogo ? jogo.animo : null;
    if (jogo) { const e = jogo.camera.cam.matrixWorld.elements, o = this.ouve; o.x = e[12]; o.y = e[13]; o.z = e[14]; const q = Math.hypot(e[0], e[2]) || 1; o.rx = e[0] / q; o.rz = e[2] / q; }
    // torcida: mais alta e mais aberta quando o lance esquenta
    const gol = joga && jogo.estado === 'gol', rep = joga && jogo.estado === 'replay', alvo = !jogo ? 0.10 : jogo.fundo ? 0.16 : rep ? 0.16 : gol ? 0.75 : 0.22 + 0.62 * Math.max(animo[0], animo[1]); this.zona += (alvo - this.zona) * Math.min(1, dt * (alvo > this.zona ? 3.5 : 0.9));
    for (const v of this.camas) v.g.gain.setTargetAtTime(v.vol * (v.gente ? this.zona : joga ? (rep ? 0.12 : 0.30 + 0.35 * this.zona) : 0.0), t, 0.12);
    this.abertura.frequency.setTargetAtTime(this.casa && this.casa.abafa ? 1500 + 1500 * this.zona : 1400 + 9000 * this.zona, t, 0.15);
    if (!joga || !this.carros.length) return;
    const corre = jogo.estado === 'jogo' || gol || jogo.estado === 'fim', taxa = rep ? 0.62 : 1, baixo = jogo.estado === 'abertura' ? 0.45 : gol ? 0.4 : jogo.estado === 'fim' ? 0.5 : rep ? 0.7 : 1;
    for (const v of this.carros) {
      const carro = jogo.vista.carros[v.i], s = carro.s, m = v.m, vmax = jogo.p.carros[v.i].f.vmax, vel = Math.abs(s.vf), ac = lim((vel - v.vel) / Math.max(dt, 0.004) / 14, -1, 1); v.vel += (vel - v.vel) * Math.min(1, dt * 10);
      // marchas: em cada uma o giro sobe do meio até o corte
      const r = lim(vel / vmax, 0, 1.45), n = m.marchas, q = r * n * 0.86, g = Math.min(n - 1, Math.floor(q)), frac = Math.min(1.15, q - g), giro = n === 1 ? 0.12 + 0.70 * r : g === 0 ? 0.06 + 0.86 * frac : 0.44 + 0.5 * frac + 0.04 * g;
      v.giro += (Math.min(1.08, giro + (s.turbo ? 0.14 : 0) + (s.tonto ? 0.15 : 0)) - v.giro) * Math.min(1, dt * (giro > v.giro ? 9 : 13)); v.carga += ((s.turbo ? 1 : 0.55 + 0.45 * ac) - v.carga) * Math.min(1, dt * 7);
      const hz = m.min + (m.max - m.min) * v.giro, x = suave(0.10, 0.52, v.giro) * Math.PI / 2, dx = s.x - this.ouve.x, dy = s.y - this.ouve.y, dz = s.z - this.ouve.z, d = Math.hypot(dx, dy, dz) || 1, perto = v.eu ? 1 / (1 + (d / 46) ** 2) : 0.62 / (1 + (d / 24) ** 2);
      const aplica = (w, ganho, tx) => { if (!w) return; w.g.gain.setTargetAtTime(ganho, t, 0.03); if (tx) w.s.playbackRate.setTargetAtTime(tx * taxa, t, 0.03); };
      aplica(v.b, Math.cos(x) * 0.85, hz / m.b); aplica(v.a, Math.sin(x) * (0.55 + 0.45 * v.carga), hz / m.a); aplica(v.t, s.turbo ? 0.55 : 0, 0.8 + 0.5 * r);
      const chao = s.y < 0.15 && corre; if (v.d) aplica(v.d, chao ? Math.max(suave(2.5, 9, s.derrapa) * 0.7, s.freando && vel > 5 ? 0.35 : 0) * suave(2, 9, vel) : 0, 0.85 + 0.3 * r);
      v.saida.gain.setTargetAtTime(perto * m.vol * baixo * (0.62 + 0.38 * v.carga), t, 0.05); if (v.pan) v.pan.pan.setTargetAtTime(v.eu ? lim((dx * this.ouve.rx + dz * this.ouve.rz) / 40, -0.4, 0.4) : lim((dx * this.ouve.rx + dz * this.ouve.rz) / d * 1.2, -0.85, 0.85), t, 0.05);
    }
  }

  /* ---------------------------------------------------------------- lances */
  torce(nome, vol, op = {}) { const k = this.casa || {}, pinguim = k.festa && nome !== 'uuh'; this.toca(pinguim ? k.festa : nome, vol, { varia: 0.06, bus: this.abertura && k.abafa ? this.abertura : this.publico, ...op, taxa: (op.taxa || 1) * (pinguim ? (nome === 'viva' ? 1.25 : 1) : k.tom || (k.festa ? 1.35 : 1)) }); }

  evento(e, jogo, replay = false) {
    if (!this.ctx || jogo.fundo) return; const eu = jogo.eu, k = replay ? 0.55 : 1, tx = replay ? 0.72 : 1, nc = c => { const v = c && jogo.vista.carros[c.i]; return v ? { x: v.s.x, y: v.s.y, z: v.s.z } : {}; }, em = (c, op) => ({ ...nc(c), taxa: tx, ...op }), ali = op => ({ x: e.x, y: e.y || 0.5, z: e.z, taxa: tx, ...op });
    switch (e.tipo) {
      case 'turbo': this.toca('turbo', (e.carro === eu ? 0.62 : 0.5) * k, em(e.carro, { longe: e.carro === eu ? 60 : 24, junto: 'turbo' + e.carro.i, min: 0.9 })); break;
      case 'pastilha': this.toca('pastilha', (e.carro === eu ? 0.5 : 0.28) * k, em(e.carro, { longe: e.carro === eu ? 70 : 20 })); break;
      case 'parede': { const f = lim(e.forca / 22, 0, 1); if (e.bola) this.toca(R() < 0.5 ? 'quique1' : 'quique2', (0.25 + 0.75 * f) * k, ali({ taxa: 0.8 * tx, junto: 'quique' })); else if (e.forca > 3) this.toca('parede', (0.2 + 0.8 * f) * (e.carro === eu ? 1 : 0.7) * k, ali({ taxa: (1.12 - 0.25 * f) * tx })); break; }
      case 'trombada': { const f = lim(e.forca / 24, 0, 1), meu = e.a === eu || e.b === eu; if (e.forca < 2) break; this.toca(f > 0.55 ? 'batidao' : 'batida' + (1 + (R() * 3 | 0)), (0.3 + 0.8 * f) * (meu ? 1 : 0.75) * k, ali({ taxa: (1.12 - 0.22 * f) * tx, junto: 'batida', longe: 40 })); break; }
      case 'dividida': this.toca('chutao', 0.8 * k, ali({ junto: 'chute', longe: 50 })); this.toca('batidao', 0.7 * k, ali({ junto: 'batida', longe: 50 })); if (!replay) this.torce('viva', 0.4); break;
      case 'mergulho': this.toca('mergulho', 0.6 * k, { x: e.goleiro.x, y: 1, z: e.goleiro.z, longe: 45, taxa: tx }); break;
      case 'derrubou': this.toca('batidao', 0.8 * k, ali({ longe: 45 })); if (!replay) this.torce('uuh', 0.7); break;
      case 'defesa': { const p = e.goleiro ? ali({ longe: 60 }) : em(e.carro, { longe: 60 }); this.toca('defesa', 1.0 * k, p); if (!replay) { const casa = (e.goleiro ? e.goleiro.time : e.carro.time) === 0; this.torce(casa ? 'viva' : 'uuh', 0.7); } break; }
      case 'pediu': this.toca('pede', 0.4 * k, em(e.carro, { longe: 60 })); break;
      case 'bote': this.toca('bote', (e.carro === eu ? 0.8 : 0.6) * k, em(e.carro, { longe: 36 })); break;
      case 'quique': { const f = lim(e.forca / 16, 0, 1); if (e.forca > 1.2) this.toca(R() < 0.5 ? 'quique1' : 'quique2', (0.12 + 0.8 * f) * k, ali({ y: 0, taxa: (1.05 - 0.15 * f) * tx, junto: 'quique' })); break; }
      case 'trave': this.toca('trave', (0.5 + 0.5 * lim(e.forca / 26, 0, 1)) * k, ali({ longe: 80 })); if (!replay) this.torce('uuh', 1.0); break;
      case 'toque': { const f = lim(e.forca / 26, 0, 1); if (e.forca > 1.5) this.toca('chute' + (1 + (R() * 3 | 0)), (0.18 + 0.7 * f) * k, ali({ taxa: (1.1 - 0.15 * f) * tx, junto: 'chute', longe: 36 })); break; }
      case 'dominou': this.toca('domina', (e.carro === eu ? 0.65 : 0.3) * k, em(e.carro, { longe: 40 })); break;
      case 'escapou': this.toca('quique1', 0.4 * k, em(e.carro, { taxa: 1.2 * tx, junto: 'quique' })); break;
      case 'roubo': { const meu = e.ladrao === eu || e.vitima === eu; this.toca('roubo', (meu ? 0.9 : 0.5) * k, ali({ longe: 45 })); if (!replay && e.ladrao === eu) this.torce('viva', 0.35); break; }
      case 'lancou': { const f = lim(e.carga ?? 0.5, 0, 1), id = e.carro.modelo.id, meu = e.carro === eu, op = em(e.carro, { longe: meu ? 60 : 40, junto: 'chute' }); if (id === 'canhao') this.toca('canhao', (0.45 + 0.5 * f) * k, { ...op, taxa: (1.2 - 0.25 * f) * tx }); else if (f > 0.35) this.toca('chutao', (0.45 + 0.5 * f) * k, { ...op, taxa: (1.15 - 0.2 * f) * tx }); else this.toca('chute' + (1 + (R() * 3 | 0)), 0.8 * k, op); if (!replay && e.noGol && f > 0.5 && Math.abs(jogo.vista.b.z) > jogo.E.est.L * 0.4) this.torce('uuh', 0.28, { taxa: 1.1 }); break; }
      case 'contagem': this.toca('conta', 0.7, { varia: 0, bus: this.tela }); break;
      case 'vai': this.toca('vai', 0.7, { varia: 0, bus: this.tela }); this.toca('apito2', 0.42, { varia: 0.02 }); break;
      case 'relogio': if (e.n <= 10 && e.n > 0) this.toca('conta', e.n <= 3 ? 0.6 : 0.3, { taxa: 1.35, varia: 0, bus: this.tela }); break;
      case 'ouro': this.toca('apito1', 0.5); this.toca('vai', 0.6, { atraso: 0.3, bus: this.tela }); this.torce('viva', 0.9); break;
      case 'gol': if (replay) break; this.toca(this.casa ? this.casa.gol : 'buzina', 0.62, { varia: 0, bus: this.cena }); this.torce('festa', e.time === 0 ? 1.0 : 0.72); this.toca('fogos', 0.42, { atraso: 0.55, bus: this.cena }); this.toca('apito1', 0.34, { atraso: 1.5 }); if (e.time === 1) this.torce('uuh', 0.5, { atraso: 0.1, taxa: 0.82 }); break;
      case 'fim': this.toca('apito3', 0.55, { varia: 0 }); if (e.vencedor === 0) { this.torce('festa', 1.0, { atraso: 0.9 }); this.toca('taca', 0.5, { atraso: 0.5, varia: 0, bus: this.cena }); } else this.torce('uuh', 0.8, { atraso: 0.8, taxa: 0.75 }); break;
    }
  }

  get volumeTorcida() { return this.p.torcida === false ? 0 : this.parado ? 0.08 : 1; }
  pausa(b) { this.parado = b; if (!this.ctx) return; const t = this.ctx.currentTime; this.cena.gain.setTargetAtTime(b ? 0 : 1, t, 0.05); this.publico.gain.setTargetAtTime(this.volumeTorcida, t, 0.08); }
  /** As opções mudaram. */
  ajusta() {
    if (!this.p.som) { if (this.ctx) { this.calado = true; this.ctx.suspend().catch(() => {}); } return; }
    this.calado = false; this.liga(); if (!this.ctx) return; this.publico.gain.setTargetAtTime(this.volumeTorcida, this.ctx.currentTime, 0.1); if (this.p.musica === false) this.tira_musica(); else if (this.noMenu) this.toca_musica();
  }
  dorme(b) { this.dormindo = b; if (!this.ctx) return; if (b) this.ctx.suspend().catch(() => {}); else if (this.p.som) this.ctx.resume().catch(() => {}); }
}
