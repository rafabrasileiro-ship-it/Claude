// Lugares da ilha e os trabalhos da família: entregas, passageiros, corridas, contra o relógio, fugas e derrapagem. Só regras; quem desenha é passeio.js e painel.js.
const lim = (v, a, b) => v < a ? a : v > b ? b : v, R = Math.random, giro = a => Math.atan2(Math.sin(a), Math.cos(a));

/** Lugares com nome: ao entrar, a placa aparece na tela; na primeira vez rende moedas. */
export const LUGARES = [
  { id: 'lucera', nome: 'Lucera', sub: 'A cidade da praça grande', x: 90, z: 60, r: 165, cidade: 1 }, { id: 'castelletto', nome: 'Castelletto', sub: 'O castelo no alto do morro', x: -560, z: -335, r: 105, cidade: 1 },
  { id: 'fastello', nome: 'Fastello', sub: 'A vila da família', x: -430, z: 575, r: 125, cidade: 1 }, { id: 'villapace', nome: 'Villapace', sub: 'Ciprestes e silêncio', x: 615, z: -400, r: 120, cidade: 1 },
  { id: 'portino', nome: 'Portino', sub: 'O porto dos pescadores', x: -895, z: 430, r: 135, cidade: 1 }, { id: 'conca', nome: 'Conca Azzurra', sub: 'A praia da enseada', x: 66, z: 860, r: 185, cidade: 1 },
  { id: 'vecchia', nome: 'Città Vecchia', sub: 'A cidade murada', x: 1222, z: 392, r: 120, cidade: 1 }, { id: 'farol', nome: 'Faro di Ponente', sub: 'O farol da ponta oeste', x: -1384, z: 128, r: 70 },
  { id: 'radio', nome: 'Monte Radio', sub: 'O ponto mais alto da ilha', x: 118, z: -948, r: 70 }, { id: 'pedreira', nome: 'Cava Bianca', sub: 'A pedreira de mármore', x: 905, z: -190, r: 85 }, { id: 'abadia', nome: 'Abbazia Vecchia', sub: 'Ruínas entre as vinhas', x: 482, z: -105, r: 55 }, { id: 'pier', nome: 'Il Molo', sub: 'O píer de madeira', x: 44, z: 960, r: 30 },
];
export const lugarDe = id => LUGARES.find(l => l.id === id);

/** de, para: lugar no mapa (vale a estrada mais perto). paga: moedas no Fácil com serviço perfeito. */
export const TRABALHOS = [
  { id: 'vinho', tipo: 'carga', nome: 'Vinho da Conca', de: [62, 770], para: [88, 92], paga: 160, carga: 'Garrafas', texto: 'Leve as caixas de vinho de Conca Azzurra até a praça de Lucera. Cada batida quebra garrafa.', chefe: 'Zio Beppe' },
  { id: 'azeite', tipo: 'carga', nome: 'Azeite do castelo', de: [-520, -284], para: [-879, 352], paga: 220, carga: 'Potes', texto: 'O azeite do Castelletto embarca hoje em Portino. Desça a serra sem quebrar os potes.', chefe: 'Donna Rosa' },
  { id: 'peixe', tipo: 'carga', nome: 'Peixe fresco', de: [-892, 521], para: [604, -352], paga: 300, carga: 'Peixe', pressa: 1.08, texto: 'Do porto para a cozinha da villa em Villapace, antes que o gelo derreta. É longe: pé no fundo.', chefe: 'Capitano Nino' },
  { id: 'nonna', tipo: 'pessoa', nome: 'A avó do Don', de: [612, -470], para: [1160, 392], paga: 240, carga: 'Humor da Nonna', pressa: 0.86, texto: 'A Nonna quer ir à missa em Città Vecchia. Ela detesta freada, curva brusca e buraco.', chefe: 'O Don' },
  { id: 'noivo', tipo: 'pessoa', nome: 'O noivo atrasado', de: [-392, 579], para: [-560, -286], paga: 280, carga: 'Terno do noivo', pressa: 1.06, texto: 'O casamento no Castelletto já começou e o noivo ainda está em Fastello. Corra, mas não amasse o terno.', chefe: 'Primo Enzo' },
  { id: 'giro', tipo: 'corrida', nome: 'Giro di Lucera', rota: [[190, 73], [416, 248], [483, 672], [50, 825], [117, 553], [139, 280], [121, 86], [190, 73]], volta: 1, de: [180, 72], paga: 280, texto: 'Uma volta inteira contra três famílias: vinhas, colinas de cascalho, a praia de Conca Azzurra e chegada em Lucera.', chefe: 'Il Conte' },
  { id: 'costa', tipo: 'corrida', nome: 'Costa a costa', rota: [[-940, 556], [-90, 886], [222, 908], [1126, 552]], de: [-957, 567], paga: 340, texto: 'De Portino até as muralhas de Città Vecchia, sempre com o mar do lado direito.', chefe: 'Il Conte' },
  { id: 'subida', tipo: 'tempo', nome: 'Subida do Monte Radio', rota: [[-189, -692], [115, -951]], de: [-200, -688], paga: 260, texto: 'Oito cotovelos de cascalho até a torre. Só você e o relógio.', chefe: 'Radio Libera' },
  { id: 'correio', tipo: 'tempo', nome: 'Correio das fazendas', rota: [[-62, 78], [-300, -90], [-482, -262], [-652, -296], [-664, -296], [-936, 322]], de: [-40, 74], paga: 240, texto: 'De Lucera a Portino pela serra, passando na porta das fazendas. As cartas não esperam.', chefe: 'Donna Rosa' },
  { id: 'fuga', tipo: 'fuga', nome: 'Os Corvo na cola', de: [70, -80], para: [-505, 592], rivais: 2, paga: 300, texto: 'A família Corvo quer a sua mala. Despiste os dois carros pretos ou chegue ao esconderijo em Fastello.', chefe: 'O Don' },
  { id: 'fuga2', tipo: 'fuga', nome: 'A mala trocada', de: [1150, 392], para: [-1330, 120], rivais: 3, paga: 460, texto: 'Pegaram a mala errada em Città Vecchia. São três atrás de você até o farol, do outro lado da ilha.', chefe: 'O Don' },
  { id: 'deriva', tipo: 'deriva', nome: 'Pó de mármore', de: [866, -196], centro: [905, -190, 62], paga: 220, texto: 'Um minuto na Cava Bianca. Freio de mão, volante virado e muita poeira branca.', chefe: 'I Fratelli' },
];
export const trabalhoDe = id => TRABALHOS.find(t => t.id === id);
export const NOME_TIPO = { carga: 'Entrega', pessoa: 'Passageiro', corrida: 'Corrida', tempo: 'Contra o relógio', fuga: 'Fuga', deriva: 'Derrapagem' };
export const COR_TIPO = { carga: '#ffc81a', pessoa: '#b865ff', corrida: '#e5281c', tempo: '#ff8a1f', fuga: '#4d7dff', deriva: '#39c08a', oficina: '#2cc4d4' };
export const MEDALHAS = [null, 'bronze', 'prata', 'ouro'], VEZES = [1, 1.5, 2];
const FOLGA = [[2.3, 18], [1.75, 11], [1.36, 6]];          // entregas: quantas vezes o tempo de um bom motorista, mais alguns segundos, por dificuldade
/** Fuga por dificuldade: vel (m/s a mais que o jogador) e puxa (por metro de distância), pega (s parado para ser pego), some (m) por quanto (s) para despistar, nunca antes de cedo (s). */
const CORVOS = [{ vel: -2.2, puxa: 0.09, pega: 6, some: 110, quanto: 5, cedo: 20 }, { vel: -1.8, puxa: 0.10, pega: 6.5, some: 112, quanto: 5, cedo: 22 }, { vel: -0.4, puxa: 0.14, pega: 5, some: 130, quanto: 6, cedo: 30 }];
/** Perseguidor sem carro: encosta e fica. */
const aPe = (dt, v) => { const c = v.carro, m = c.com, anda = c.vf > 0.8; m.gas = 0; m.dir *= 0.96; m.freio = anda ? 0.6 : 0; m.mao = anda ? 0 : 1; };
const FAMILIAS = [['Moretti', 'capo', '#5f9a90'], ['Bianchi', 'bandito', '#b8913a'], ['Falcone', 'diva', '#4d86b0'], ['Greco', 'padrino', '#3a0c12'], ['Rinaldi', 'capo', '#b04a3e']];

/** Um trabalho em andamento. P é o passeio: { carro, chao, rotas, transito, dif, marca(alvo), avisa(texto, tipo, segundos, sub), toca(nome, vol, op), acaba(resultado) }. */
export class Trabalho {
  constructor(P, def) {
    this.P = P; this.d = def; this.t = 0; this.fase = 'corre'; this.inteiro = 100; this.rivais = []; this.espera = 0; this.info = { nome: def.nome, tipo: def.tipo, tempo: null, linha: '', barra: null }; const { rotas, chao } = P, p = (x, z) => { const q = rotas.perto(x, z), k = q.t.pts[q.k]; return { x: chao.P[k * 2], z: chao.P[k * 2 + 1], y: chao.Y[k * 4 + 1], k }; }; this.no = p;
    if (def.para) { const a = this.alvo = p(...def.para); this.caminho = rotas.caminho(def.de[0], def.de[1], a.x, a.z); this.dist = rotas.mede(this.caminho); }
    if (def.rota) { let l = []; for (let i = 0; i + 1 < def.rota.length; i++) { const c = rotas.caminho(...def.rota[i], ...def.rota[i + 1]); l = l.length ? l.concat(c.slice(1)) : c; } this.pontos = l.filter((k, i) => !i || k !== l[i - 1]); }
    this[def.tipo === 'pessoa' ? 'carga' : def.tipo](true);
  }
  passo(dt) { if (this.fase === 'fim') return; this.t += dt; this[this.d.tipo === 'pessoa' ? 'carga' : this.d.tipo](false, dt); }
  /** Encerrou: medalha 0 (falhou) a 3. */
  fim(medalha, motivo) {
    if (this.fase === 'fim') return; this.fase = 'fim'; const { d, P } = this, v = VEZES[P.dif], base = d.paga * v * [0, 0.55, 0.8, 1][medalha]; P.acaba({ d, medalha, motivo, moedas: Math.round(base / 5) * 5, tempo: this.t, lugar: this.lugar || 0, inteiro: this.inteiro, pontos: Math.round(this.pontosD || 0) });
  }
  larga() { for (const v of this.rivais) this.P.transito.tira(v); this.rivais = []; this.P.transito.quantos = this.P.quantos; }
  /** Conta as batidas do jogador (evento da física). */
  bateu(f) { if (this.fase !== 'corre') return; if (this.d.tipo === 'carga' && f > 1.6) this.inteiro = Math.max(0, this.inteiro - (f - 1.1) * 4.2); if (this.d.tipo === 'pessoa' && f > 1.2) this.inteiro = Math.max(0, this.inteiro - (f - 0.6) * 5.5); }

  /* ---------------------------------------------------------------- entrega e passageiro */
  carga(comeca, dt) {
    const { P, d, info } = this, c = P.carro; if (comeca) { this.pontos = this.caminho; const [k, mais] = FOLGA[P.dif]; this.limite = this.prepara(c.f.vmax / 3.6 * 0.94, 5.1 * c.f.mu) * k / (d.pressa || 1) + mais; P.marca({ ...this.alvo, nome: 'Entrega', cor: COR_TIPO[d.tipo] }); info.barra = { nome: d.carga, v: 100 }; return; }
    const resta = this.limite - this.t; info.tempo = Math.max(0, resta); info.linha = `${Math.round(Math.hypot(c.x - this.alvo.x, c.z - this.alvo.z))} m em linha reta`; info.barra.v = this.inteiro;
    if (d.tipo === 'pessoa') { const ax = (c.vx - (this.vx ?? c.vx)) / dt, az = (c.vz - (this.vz ?? c.vz)) / dt, ay = (c.vy - (this.vy ?? c.vy)) / dt; this.vx = c.vx; this.vy = c.vy; this.vz = c.vz; const k = Math.min(1, dt * 5); this.ah = (this.ah || 0) + (Math.min(20, Math.hypot(ax, az)) - (this.ah || 0)) * k; this.av = (this.av || 0) + (Math.min(20, Math.abs(ay)) - (this.av || 0)) * k; const lh = [6.4, 5.7, 5.0][P.dif], ruim = Math.max(0, this.ah - lh) * 1.9 + Math.max(0, this.av - 5) * 1.5; if (ruim > 0) { this.inteiro = Math.max(0, this.inteiro - ruim * dt * 2.2); if (ruim > 3 && this.t - (this.queixa || -9) > 6) { this.queixa = this.t; P.avisa(['Mais devagar!', 'Olha a curva!', 'Mamma mia!', 'Meu coração!'][R() * 4 | 0], 'fala', 1.8, d.id === 'nonna' ? 'Nonna' : 'Noivo'); } } }
    if (this.inteiro <= 0) return this.fim(0, d.tipo === 'carga' ? 'A carga virou caco' : 'O passageiro desceu no meio do caminho'); if (resta <= 0) return this.fim(0, 'O tempo acabou');
    if (Math.hypot(c.x - this.alvo.x, c.z - this.alvo.z) < 7.5) { info.linha = 'Pare aqui'; if (Math.abs(c.vf) < 1.6) this.fim(this.inteiro > 84 && resta > this.limite * 0.10 ? 3 : this.inteiro > 55 ? 2 : 1, d.tipo === 'carga' ? 'Entregue!' : 'Chegou!'); }
  }

  /* ---------------------------------------------------------------- corrida e contra o relógio */
  prepara(teto, aperto) { const { rotas } = this.P, l = rotas.linha(this.pontos, { faixa: 0, aperto, teto, freia: 4.6, fecha: false }), S = [0]; for (let i = 1; i < l.length; i++) S.push(S[i - 1] + Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1])); this.linha = l; this.S = S; this.total = S[S.length - 1]; let t = 0; for (let i = 1; i < l.length; i++) t += (S[i] - S[i - 1]) / Math.max(3, (l[i][3] + l[i - 1][3]) / 2); return t; }
  /** Quanto já andou na rota (m), olhando só perto de onde estava. */
  avanca(x, z, q) { const l = this.linha; let m = 1e9, r = q.i || 0; for (let i = Math.max(0, r - 6); i < Math.min(l.length, r + 14); i++) { const d = Math.hypot(l[i][0] - x, l[i][1] - z); if (d < m) { m = d; r = i; } } q.i = r; q.fora = m; return this.S[r]; }
  grade(n) { const l = this.linha, i = 4 + (n >> 1) * 2, a = l[i], b = l[i + 1], h = Math.atan2(b[0] - a[0], b[1] - a[1]), s = n & 1 ? 1.75 : -1.75; return [a[0] - Math.cos(h) * s, a[1] + Math.sin(h) * s, h, a[2] + 1]; }
  corrida(comeca, dt) {
    const { P, d, info } = this, c = P.carro, n = d.voltas || 1; if (comeca) {
      if (d.volta) { const um = this.pontos; this.pontos = [...um]; for (let i = 1; i < n; i++) this.pontos.push(...um.slice(1)); this.pontos.push(...um.slice(1, 14)); } const vt = c.f.vmax / 3.6; this.prepara(vt * 0.98, 5.4); this.meta = d.volta ? this.S[this.S.length - 14] : this.total - 12; this.umaVolta = this.meta / n; P.transito.quantos = 2; P.transito.esvazia(this.linha[8][0], this.linha[8][1], 70); P.poe(...this.grade(3)); P.trava(3.4); this.espera = 3.4;
      const usados = FAMILIAS.filter(f => f[1] !== P.idCarro || R() < 2).sort(() => R() - 0.5).slice(0, 3); usados.forEach(([nome, id, cor], i) => { const v = P.transito.rival(id, cor, ...this.grade(i)); v.nome = nome; v.q = { i: 0 }; const f = v.f.pronta; v.linha = P.rotas.linha(this.pontos, { faixa: [-0.9, 0.9, 0][i] * 0.9, aperto: 5.3 * f.mu, teto: Math.min(f.vmax, c.f.vmax * 1.04) / 3.6 * 0.97, freia: 4.2 }); v.piloto.poe(v.linha); v.jeito = [0.03, 0, -0.03][i]; v.manda = (h, w) => this.corre(h, w); this.rivais.push(v); }); this.q = { i: 0 }; return;
    }
    if (this.espera > 0) { this.t = 0; const a = Math.ceil(this.espera - 0.4); this.espera -= dt; const b = Math.ceil(this.espera - 0.4); if (b !== a && b > 0) { P.avisa(String(b), 'num', 0.9); P.toca('conta', 0.7); } if (b <= 0 && a > 0) { P.avisa('Via!', 'num', 0.9); P.toca('vai', 0.7); this.espera = 0; } info.tempo = 0; info.linha = 'Prepare-se'; return; }
    const s = this.eu = this.avanca(c.x, c.z, this.q); let pos = 1; for (const v of this.rivais) { v.s2 = this.avanca(v.x, v.z, v.q); if (v.chegou || (v.s2 > s && !this.chegou)) pos++; if (!v.chegou && v.s2 >= this.meta) { v.chegou = true; } } this.lugar = pos; info.tempo = this.t; info.linha = `${pos}º de ${this.rivais.length + 1}${n > 1 ? ` · volta ${Math.min(n, 1 + Math.floor(s / this.umaVolta))} de ${n}` : ''} · ${Math.max(0, Math.round((this.meta - s) / 10) * 10)} m`; this.guia(); info.barra = { nome: 'Percurso', v: s / this.meta * 100, neutra: 1 };
    if (this.q.fora > 45) { this.perdido = (this.perdido || 0) + dt; if (this.perdido > 1 && this.t - (this.lembra || -9) > 8) { this.lembra = this.t; P.avisa('Volte para a rota', 'ruim', 1.6); } } else this.perdido = 0; if (s >= this.meta) { this.chegou = true; this.fim([0, 3, 2, 1, 0][pos] || 0, pos === 1 ? 'Primeiro lugar!' : `${pos}º lugar`); }
  }
  /** Rival de corrida: segue a linha dele; o passo acompanha um pouco o do jogador para a disputa não morrer. */
  corre(dt, v) { const dif = this.P.dif, k = v.piloto; if (this.espera > 0) { v.carro.com.freio = 1; v.carro.com.gas = 0; return; } const longe = (v.s2 || 0) - (this.eu || 0); k.garra = [0.80, 0.90, 1.0][dif] + v.jeito - lim(longe / 260, -[0.06, 0.09, 0.12][dif], [0.20, 0.13, 0.07][dif]); if (v.chegou || k.fim) { v.carro.com.gas = 0; v.carro.com.freio = v.carro.vf > 0.6 ? 0.7 : 0; v.carro.com.mao = v.carro.vf > 0.6 ? 0 : 1; return; } k.passo(dt); this.socorro(dt, v); }
  /** Rival capotado, preso ou perdido volta para a pista. */
  socorro(dt, v) { const c = v.carro, k = v.piloto; v.mal = c.R[4] < 0.4 || k.fora > 16 || Math.abs(c.vf) < 0.8 ? (v.mal || 0) + dt : 0; if (v.mal < 3.5) return; v.mal = 0; k.acha(true); const l = k.l, i = Math.min(l.length - 2, k.i), a = l[i], b = l[i + 1]; if (Math.hypot(this.P.carro.x - a[0], this.P.carro.z - a[1]) < 12) return; c.guincho(); c.poe(a[0], a[1], Math.atan2(b[0] - a[0], b[1] - a[1]), a[2] + 1, 4); }
  /** O GPS mostra a rota da prova à frente do jogador. */
  guia() { const i = this.q.i, l = this.linha, k = Math.min(l.length - 1, i + 60), fim = l[k]; this.P.alvo = { x: fim[0], z: fim[1], y: fim[2], nome: k > l.length - 16 ? 'Chegada' : '', cor: COR_TIPO[this.d.tipo], rota: l, de: i, ate: Math.min(l.length, i + 90) }; }
  tempo(comeca, dt) {
    const { P, d, info } = this, c = P.carro; if (comeca) { const vt = c.f.vmax / 3.6; this.ref = this.prepara(vt * 0.94, 5.1 * c.f.mu); this.meta = this.total - 10; P.transito.quantos = 3; P.transito.esvazia(this.linha[8][0], this.linha[8][1], 60); P.poe(...this.grade(0)); { const l = this.linha, a = l[4]; P.poe(a[0], a[1], Math.atan2(l[5][0] - a[0], l[5][1] - a[1]), a[2] + 1); } P.trava(3.4); this.espera = 3.4; this.q = { i: 0 }; const k = [1.24, 1.12, 1.02][P.dif]; this.cortes = [1, 1.16, 1.42].map(f => this.ref * k * f + 4); return; }
    if (this.espera > 0) { this.t = 0; const a = Math.ceil(this.espera - 0.4); this.espera -= dt; const b = Math.ceil(this.espera - 0.4); if (b !== a && b > 0) { P.avisa(String(b), 'num', 0.9); P.toca('conta', 0.7); } if (b <= 0 && a > 0) { P.avisa('Via!', 'num', 0.9); P.toca('vai', 0.7); this.espera = 0; } info.tempo = 0; info.linha = 'Prepare-se'; return; }
    const s = this.avanca(c.x, c.z, this.q), i = this.cortes.findIndex(q => this.t < q); info.tempo = this.t; info.linha = i < 0 ? 'Sem medalha' : `${['Ouro', 'Prata', 'Bronze'][i]} até ${relogio(this.cortes[i])} · ${Math.max(0, Math.round((this.meta - s) / 10) * 10)} m`; info.barra = { nome: 'Percurso', v: s / this.meta * 100, neutra: 1 }; this.guia(); if (s >= this.meta) this.fim(i < 0 ? 0 : 3 - i, i < 0 ? 'Passou do tempo' : `Chegou em ${relogio(this.t)}`); else if (this.t > this.cortes[2] * 1.5) this.fim(0, 'O tempo acabou');
  }

  /* ---------------------------------------------------------------- fuga */
  fuga(comeca, dt) {
    const { P, d, info } = this, c = P.carro; if (comeca) { P.marca({ ...this.alvo, nome: 'Esconderijo', cor: COR_TIPO.fuga }); P.transito.quantos = [2, 3, 4][P.dif]; this.longe = 0; this.pego = 0; const l = P.rotas.caminho(c.x, c.z, this.alvo.x, this.alvo.z), at = P.rotas.linha(l, { faixa: 0 }), h0 = at.length > 3 ? Math.atan2(at[2][0] - at[0][0], at[2][1] - at[0][1]) : c.h; P.transito.esvazia(c.x, c.z, 60); P.poe(c.x, c.z, h0, c.y + 1); this.nasce = 1.2; info.barra = { nome: 'Distância', v: 0 }; P.avisa('Fuja!', 'ruim', 1.6, 'Os Corvo te viram'); return; }
    if (this.nasce > 0) { this.nasce -= dt; if (this.nasce <= 0) for (let i = 0; i < d.rivais; i++) { const p = this.atras(30 + i * 11); if (!p) { this.nasce = 0.5; break; } if (this.rivais.length > i) continue; const v = P.transito.rival(i === 2 ? 'padrino' : i ? 'bandito' : 'capo', '#0a0b0d', ...p); v.carro.poe(p[0], p[1], p[2], p[3], Math.min(12, Math.hypot(c.vx, c.vz))); v.nome = 'Corvo'; v.tr = R(); v.manda = (h, w) => this.persegue(h, w); this.rivais.push(v); } info.tempo = 0; info.linha = 'Acelere!'; return; }
    let perto = 1e9, sobram = 0; for (const v of this.rivais) {        // quem perdeu as rodas ou o motor na batida sai da caçada
      const w = v.carro; if (!v.fora) { v.manco = w.semRoda && Math.abs(w.vf) < 2.5 ? (v.manco || 0) + dt : 0; if (w.semRoda > 1 || w.saude < 0.35 || v.manco > 4) { v.fora = true; v.manda = aPe; if (this.rivais.some(q => !q.fora)) P.avisa('Um a menos!', 'bom', 1.6, 'Esse Corvo ficou a pé'); } }
      if (!v.fora) { sobram++; perto = Math.min(perto, Math.hypot(v.x - c.x, v.z - c.z)); }
    } if (!sobram) return this.fim(3, 'Ficaram todos a pé!'); const D = CORVOS[P.dif]; this.longe = perto > D.some && this.t > D.cedo ? this.longe + dt : Math.max(0, this.longe - dt * 2); info.tempo = this.t; info.barra.v = lim(perto / D.some * 100, 0, 100); info.linha = this.longe > 0.3 ? `Despistando… ${Math.ceil(D.quanto - this.longe)}` : `Corvo a ${Math.round(perto)} m`;
    const parado = Math.abs(c.vf) < 2.2 && perto < 10; this.pego = parado ? this.pego + dt : Math.max(0, this.pego - dt * 1.5); if (this.pego > 0.6) info.linha = `Saia daí! ${Math.ceil(D.pega - this.pego)}`; if (this.pego > D.pega) return this.fim(0, 'Pegaram você'); if (this.longe > D.quanto) return this.fim(3, 'Despistou todos!'); if (Math.hypot(c.x - this.alvo.x, c.z - this.alvo.z) < 9) return this.fim(perto > 45 ? 3 : 2, 'Chegou ao esconderijo!'); if (this.t > 600) this.fim(1, 'Eles desistiram');
  }
  /** Ponto da estrada atrás do jogador, a d metros: [x, z, rumo, y]. */
  atras(d) { const { P } = this, c = P.carro, { P: E, Y } = P.chao, q = P.rotas.perto(c.x, c.z), t = q.t.pts, a = t[Math.min(t.length - 1, q.k + 1)], b = t[Math.max(0, q.k - 1)], fx = E[a * 2] - E[b * 2], fz = E[a * 2 + 1] - E[b * 2 + 1], frente = fx * Math.sin(c.h) + fz * Math.cos(c.h) > 0; let k = q.k, L = 0, tr = q.t, l = tr.pts, s = frente ? -1 : 1, volta = 0; while (L < d) { let n = k + s; if (n < 0 || n >= l.length) { const no = n < 0 ? tr.a : tr.b, op = no.l.filter(([w]) => w !== tr && w.e.hw > 2.2); if (!op.length || volta++ > 5) return null; const [w, sg] = op[R() * op.length | 0]; tr = w; l = w.pts; k = sg > 0 ? 0 : l.length - 1; s = sg; continue; } L += Math.hypot(E[l[n] * 2] - E[l[k] * 2], E[l[n] * 2 + 1] - E[l[k] * 2 + 1]); k = n; } const p = l[k], o = l[lim(k - s, 0, l.length - 1)]; return [E[p * 2], E[p * 2 + 1], Math.atan2(E[o * 2] - E[p * 2], E[o * 2 + 1] - E[p * 2 + 1]), Y[p * 4 + 1] + 1]; }
  /** Perseguidor: pela estrada quando está longe, direto na placa quando está perto e sem parede no meio. */
  persegue(dt, v) {
    const { P } = this, c = P.carro, w = v.carro, dx = c.x - w.x, dz = c.z - w.z, d = Math.hypot(dx, dz), dif = P.dif, k = v.piloto; v.tr -= dt; const vp = Math.hypot(c.vx, c.vz), D = CORVOS[dif], lento = Math.abs(c.vf) < 2.6, teto = lim(vp + D.vel + d * D.puxa, d > 30 ? 8 : [2, 3.4, 4.8][dif], w.f.vmax / 3.6); w.forca = 1 + lim(d / 200, 0, 0.5);
    if (v.tr <= 0) { v.tr = 0.9 + R() * 0.5; v.reto = d < 42 && Math.abs(c.y - w.y) < 4 && P.livre(w.x, w.y + 0.6, w.z, c.x, c.y + 0.6, c.z) > 0.96; if (!v.reto) { const l = P.rotas.caminho(w.x, w.z, c.x, c.z); if (l.length > 2) { v.linha = P.rotas.linha(l, { faixa: 0, aperto: 5.2 * w.f.mu, teto: w.f.vmax / 3.6, freia: 4.4 }); k.poe(v.linha); k.acha(true); } } }
    // encostou com o jogador parado: recua para tomar distância e volta. É nessa brecha que dá para escapar
    if (v.recua > 0) { v.recua -= dt; const h = Math.sin(w.h) * dx + Math.cos(w.h) * dz > 0; w.com.dir = 0; w.com.mao = 0; w.com.gas = h ? 0 : 1; w.com.freio = h ? 1 : 0; k.travado = 0; return; } v.cerca = d < 9 && lento ? (v.cerca || 0) + dt : Math.max(0, (v.cerca || 0) - dt); if (v.cerca > [0.4, 0.7, 1.0][dif]) { v.cerca = 0; v.recua = [2.4, 2, 1.7][dif]; }
    if (v.reto) { const a = Math.min(1.1, d / 26), tx = c.x + c.vx * a - w.x, tz = c.z + c.vz * a - w.z, e = giro(Math.atan2(tx, tz) - w.h); if (k.re > 0) { k.re -= dt; w.com.dir = lim(e * 2, -1, 1); w.com.gas = 0; w.com.freio = 0.9; if (k.re <= 0) k.travado = 0; return; } const vq = Math.abs(e) > 0.9 ? Math.min(7, Math.max(teto, 3.5)) : teto; w.com.dir = lim(-e * 2.1, -1, 1); w.com.gas = w.vf < vq ? 1 : 0; w.com.freio = w.vf > vq + 3 ? 0.6 : 0; w.com.mao = 0; if (Math.abs(w.vf) < 1 && d > 6) { k.travado += dt; if (k.travado > 1.5) k.re = 1.4; } else k.travado = 0; }
    else k.passo(dt, teto);
    // ficou para trás ou capotou: reaparece na estrada, longe da vista
    v.mal = w.R[4] < 0.4 || d > [330, 280, 230][dif] ? (v.mal || 0) + dt : 0; if (v.mal > [7, 4.5, 3][dif] && this.longe < 1) { v.mal = 0; const p = this.atras(75 + R() * 30); if (p && !(P.vendo && P.vendo(p[0], p[3], p[1]))) { w.conserta(); w.poe(p[0], p[1], p[2], p[3], Math.min(vp, 14)); v.tr = 0; } }
  }

  /* ---------------------------------------------------------------- derrapagem */
  deriva(comeca, dt) {
    const { P, d, info } = this, c = P.carro, [x, z, r] = d.centro; if (comeca) { this.pontosD = 0; this.combo = 1; this.solta = 0; this.metas = [1200, 2200, 3600].map(m => m * [0.7, 1, 1.35][P.dif]); P.alvo = null; P.transito.quantos = 0; P.avisa('Derrape!', 'bom', 1.4, 'Freio de mão ajuda'); info.barra = { nome: 'Bronze', v: 0 }; return; }
    const resta = 60 - this.t, va = Math.hypot(c.vx, c.vz), ang = va > 3 ? Math.abs(giro(Math.atan2(c.vx, c.vz) - c.h)) : 0, dentro = Math.hypot(c.x - x, c.z - z) < r; if (dentro && ang > 0.18 && ang < 2.2 && va > 4 && c.noChao > 2) { this.pontosD += Math.min(1.1, ang) * va * dt * 9 * this.combo; this.combo = Math.min(4, this.combo + dt * 0.45); this.solta = 0; } else { this.solta += dt; if (this.solta > 0.9) this.combo = Math.max(1, this.combo - dt * 2.5); }
    const m = this.metas, i = m.findIndex(q => this.pontosD < q), de = i > 0 ? m[i - 1] : 0; info.tempo = Math.max(0, resta); info.linha = dentro ? `${Math.round(this.pontosD)} pontos${this.combo > 1.2 ? ` · x${this.combo.toFixed(1).replace('.', ',')}` : ''}` : 'Volte para a pedreira'; info.barra = i < 0 ? { nome: 'Ouro garantido', v: 100 } : { nome: ['Bronze', 'Prata', 'Ouro'][i], v: (this.pontosD - de) / (m[i] - de) * 100, neutra: 1 }; if (resta <= 0) this.fim(i < 0 ? 3 : i, `${Math.round(this.pontosD)} pontos`);
  }
}
export const relogio = s => { s = Math.max(0, s); const m = s / 60 | 0, q = s - m * 60; return `${m}:${q < 10 ? '0' : ''}${s < 600 ? q.toFixed(1).replace('.', ',') : Math.floor(q)}`; };
