// Carros, peças da oficina, estádios, dificuldades e modos. Só números e textos: nada aqui depende da tela.

/* Cada carro soma 33 pontos e tem uma nota 10: a especialidade dele.
   dim = meias medidas em metros (hl comprimento, hw largura, hh altura). */
export const CARROS = [
  { id: 'flecha', nome: 'Flecha', esp: 'vel', titulo: 'Mais rápido',
    frase: 'Ninguém alcança na reta. Em compensação, perde nas trombadas.',
    vel: 10, chute: 5, controle: 5, roubo: 4, forca: 3, turbo: 6, dim: { hl: 2.35, hw: 1.0, hh: 0.55 } },
  { id: 'canhao', nome: 'Canhão', esp: 'chute', titulo: 'Lança mais longe',
    frase: 'Faz gol do meio-campo. Segure o botão e solte a bomba.',
    vel: 5, chute: 10, controle: 5, roubo: 4, forca: 6, turbo: 3, dim: { hl: 2.35, hw: 1.08, hh: 0.8 } },
  { id: 'besouro', nome: 'Besouro', esp: 'controle', titulo: 'Bola colada',
    frase: 'Faz curva fechada com a bola grudada e quase não perde velocidade.',
    vel: 6, chute: 4, controle: 10, roubo: 5, forca: 3, turbo: 5, dim: { hl: 1.95, hw: 0.98, hh: 0.85 } },
  { id: 'gatuno', nome: 'Gatuno', esp: 'roubo', titulo: 'Rouba a bola',
    frase: 'O ímã da frente puxa a bola do rival de mais longe e mais rápido.',
    vel: 7, chute: 4, controle: 6, roubo: 10, forca: 3, turbo: 3, dim: { hl: 2.25, hw: 1.05, hh: 0.6 } },
  { id: 'brutus', nome: 'Brutus', esp: 'forca', titulo: 'Mais forte',
    frase: 'Pesado: difícil de desarmar e derruba quem fica no caminho.',
    vel: 4, chute: 6, controle: 4, roubo: 4, forca: 10, turbo: 5, dim: { hl: 2.2, hw: 1.25, hh: 1.15 } },
  { id: 'foguete', nome: 'Foguete', esp: 'turbo', titulo: 'Turbo gigante',
    frase: 'A turbina dura mais, empurra mais e recarrega em metade do tempo.',
    vel: 6, chute: 5, controle: 5, roubo: 4, forca: 3, turbo: 10, dim: { hl: 2.4, hw: 1.02, hh: 0.75 } },
];

export const ATRIBUTOS = [
  ['vel', 'Velocidade'], ['chute', 'Lançamento'], ['controle', 'Controle'],
  ['roubo', 'Roubo'], ['forca', 'Força'], ['turbo', 'Turbo'],
];

/* ---------------------------------------------------------------- oficina
   Seis peças, cinco níveis cada. Cada nível soma um ponto na nota da peça. O motor é próprio de cada carro. */
export const PECAS = [
  { id: 'motor', nota: 'vel', nome: 'Motor' },
  { id: 'turbo', nota: 'turbo', nome: 'Nitro', niveis: ['Garrafa pequena', 'Garrafa grande', 'Garrafa dupla', 'Garrafa tripla', 'Nitro de plasma'] },
  { id: 'pneus', nota: 'controle', nome: 'Pneus', niveis: ['Pneu de rua', 'Pneu esportivo', 'Semi-slick', 'Slick de corrida', 'Slick de neon'] },
  { id: 'lancador', nota: 'chute', nome: 'Lançador', niveis: ['Mola', 'Mola dupla', 'Pistão a ar', 'Morteiro', 'Canhão magnético'] },
  { id: 'ima', nota: 'roubo', nome: 'Ímã', niveis: ['Ferradura', 'Ferradura com bobina', 'Ímã duplo', 'Eletroímã', 'Supercondutor'] },
  { id: 'blindagem', nota: 'forca', nome: 'Blindagem', niveis: ['Quebra-mato', 'Chapa de aço', 'Chapa dupla', 'Aríete', 'Escudo de titânio'] },
];
export const MOTORES = {
  flecha: ['V6 aspirado', 'V6 biturbo', 'V8 de corrida', 'V10 de cornetas', 'V12 dourado'],
  canhao: ['V8 de rua', 'V8 quadrijet', 'V8 túnel duplo', 'V8 com compressor', 'V8 Dinamite'],
  besouro: ['Boxer 1300', 'Boxer 1600', 'Boxer de cornetas', 'Boxer turbo', 'Boxer 6 cilindros'],
  gatuno: ['Bobina simples', 'Bobina dupla', 'Quatro bobinas', 'Supercapacitor', 'Reator de plasma'],
  brutus: ['Diesel 6 em linha', 'Diesel turbo', 'Diesel biturbo', 'V8 diesel', 'V12 quatro turbos'],
  foguete: ['Turbina simples', 'Turbina múltipla', 'Turbofan', 'Pós-combustor', 'Reator azul'],
};
export const NIVEL_MAX = 5;
export const PRECOS = [0, 200, 400, 700, 1100];                                  // quanto custa chegar em cada nível
export const nomeDaPeca = (carro, i, nivel) => (PECAS[i].niveis || MOTORES[carro])[nivel - 1];
export const fotoDaPeca = (carro, i, nivel) => i ? `tex/peca_${PECAS[i].id}_${nivel}.webp` : `tex/motor_${carro}_${nivel}.webp`;
/** Moedas para levar uma peça do nível `de` até `ate` (compra os do meio junto). */
export const precoAte = (de, ate) => PRECOS.slice(de, ate).reduce((s, v) => s + v, 0);
/** Níveis guardados de um carro, sempre seis números de 1 a 5. */
export const niveisDe = (oficina, id) => PECAS.map((_, i) => Math.max(1, Math.min(NIVEL_MAX, Math.round(+(oficina && oficina[id] && oficina[id][i])) || 1)));
/** O carro com as peças da oficina: mesmas medidas, notas maiores. */
export function carroCom(id, niveis) { const b = carroDe(id), r = { ...b, niveis }; PECAS.forEach((p, i) => { r[p.nota] = b[p.nota] + niveis[i] - 1; }); return r; }
/** Quanto o carro melhorou, em média por nota (0 a 4). */
export const melhora = niveis => niveis.reduce((s, n) => s + n - 1, 0) / PECAS.length;
/** Pontos que rivais e companheiros ganham em cada nota: um pedaço pequeno do que o jogador investiu (nada no Fácil, um quinto no Difícil). Mais que isso, melhorar o carro não adiantaria. */
export const reforcoDos = (niveis, dif) => niveis ? melhora(niveis) * Math.min(2, dif) / 10 : 0;
/** O mesmo carro com `b` pontos a mais em cada nota. */
export function reforca(modelo, b) { if (!(b > 0)) return modelo; const r = { ...modelo, niveis: PECAS.map(() => 1 + Math.min(4, Math.round(b))) }; for (const [k] of ATRIBUTOS) r[k] = modelo[k] + b; return r; }

/** Moedas de uma partida: { total, itens: [[texto, moedas]], vezes }. r = resultado do jogo. */
export function premio(r) {
  const eu = r.eu, itens = [[r.ganhou ? 'Vitória' : 'Partida', r.ganhou ? 150 : 60]], poe = (n, um, varios, v, max) => { if (n) itens.push([`${n} ${n > 1 ? varios : um}`, Math.min(n, max) * v]); };
  poe(eu.gols, 'gol', 'gols', 30, 8); poe(eu.roubos, 'roubo', 'roubos', 8, 12);
  const vezes = [1, 1.5, 2][r.nivel ?? 0], tempo = { 60: 0.7, 240: 1.6 }[r.cfg.tempo] || 1, base = itens.reduce((s, [, v]) => s + v, 0);
  return { itens, vezes, total: Math.round(base * vezes * tempo / 5) * 5 };
}

/* Transforma as notas nos números que a física usa. Acima de 10 (só com peças da oficina) cada ponto rende um pouco menos. */
export function fisicaDo(m) {
  const c = {}; for (const [k] of ATRIBUTOS) c[k] = m[k] > 10 ? 10 + (m[k] - 10) * 0.6 : m[k];
  return {
    vmax: 23.1 + 0.6 * c.vel,                  // m/s sem turbo
    acel: 20 + 0.9 * c.vel + 0.4 * c.turbo,    // m/s²
    giro: 3.2 + 0.12 * c.controle,             // rad/s
    chute: 34 + 2 * c.chute,                   // m/s com carga cheia
    peso: 0.84 + 0.08 * c.forca,
    freioBola: Math.max(0.008, 0.15 - 0.013 * c.controle),      // quanto a bola atrapalha a corrida
    molaBola: 10 + 1.3 * c.controle,           // rapidez com que a bola segue a frente do carro
    folgaBola: 0.53 + 0.034 * c.controle,      // rad: além disso a bola escapa na curva
    ima: 0.45 + 0.05 * c.controle,             // m a mais para dominar a bola solta
    dominio: 23 + 1.4 * c.controle,            // m/s: bola mais rápida que isso rebate
    alcance: 0.05 + 0.2 * c.roubo,             // m a mais para roubar
    roubo: 0.3 + 0.8 * c.roubo,                // pressão por segundo
    bote: 1 + 1.7 * c.roubo,                   // pressão a mais durante o bote
    fuga: 0.2 + 0.1 * c.roubo,                 // s de proteção logo depois de roubar
    guarda: 0.76 + 0.045 * c.forca + 0.025 * c.controle,
    recargaBote: 2.1 - 0.11 * c.roubo,         // s
    turboVel: 1.2 + 0.042 * Math.min(10, c.turbo) + 0.02 * Math.max(0, c.turbo - 10),   // multiplica a velocidade máxima
    turboDura: 1.4 + 0.2 * c.turbo,            // s de tanque cheio
    turboVolta: 12 - 0.75 * c.turbo,           // s para encher sozinho
  };
}

/* time = nome do time da casa, o adversário. Medidas do campo em metros (meias medidas): W largura, L comprimento, rc raio dos cantos.
   piso: ader = aderência dos pneus, atrito = quanto o chão segura a bola, quique = 0 a 1, g = gravidade. */
export const ESTADIOS = [
  { id: 'coliseu', time: 'ROMA', nome: 'Coliseu', lugar: 'Roma', dica: 'Areia fofa: a bola freia antes.',
    W: 35, L: 50, rc: 23, g: 24, ader: 8, atrito: 0.74, quique: 0.5 },
  { id: 'maracana', time: 'CARIOCA', nome: 'Maracanã', lugar: 'Rio de Janeiro', dica: 'Gramado perfeito: tudo na medida.',
    W: 34, L: 50, rc: 11, g: 24, ader: 10, atrito: 0.6, quique: 0.62 },
  { id: 'toquio', time: 'NEON', nome: 'Arena Neon', lugar: 'Tóquio', dica: 'Piso liso: a bola corre mais.',
    W: 34, L: 50, rc: 14, g: 24, ader: 11, atrito: 0.47, quique: 0.7 },
  { id: 'antartida', time: 'PINGUIM', nome: 'Arena Gelada', lugar: 'Antártida', dica: 'Gelo: o carro derrapa e a bola não para.',
    W: 34, L: 50, rc: 17, g: 24, ader: 3.4, atrito: 0.3, quique: 0.55 },
  { id: 'lua', time: 'LUNAR', nome: 'Base Lunar', lugar: 'Lua', dica: 'Gravidade baixa: a bola flutua.',
    W: 35, L: 51, rc: 20, g: 9, ader: 7, atrito: 0.55, quique: 0.66 },
];

/* Gol: gw = meia largura, gh = altura, gd = profundidade, rp = raio da trave. Bola: r. */
export const GOL = { gw: 7.4, gh: 5.6, gd: 6, rp: 0.26 };
export const BOLA_R = 1.25;

/* Pastilhas de turbo no chão, em fração de W e L. */
export const PASTILHAS = [[-0.72, 0], [0.72, 0], [-0.56, -0.6], [0.56, -0.6], [-0.56, 0.6], [0.56, 0.6]];

export const DIFICULDADES = [
  { id: 'facil', nome: 'Fácil', vel: 0.74, reacao: 0.55, erro: 0.24, bote: 0.12, turbo: 0.1, roubo: 0.4, visao: 0.35, goleiro: -0.3, saida: 0, meuGoleiro: 0.9, elastico: 1 },
  { id: 'medio', nome: 'Médio', vel: 0.86, reacao: 0.34, erro: 0.15, bote: 0.4, turbo: 0.4, roubo: 0.65, visao: 0.7, goleiro: 0.25, saida: 0.2, meuGoleiro: 0.8, elastico: 0.7 },
  { id: 'dificil', nome: 'Difícil', vel: 0.94, reacao: 0.21, erro: 0.1, bote: 0.62, turbo: 0.7, roubo: 0.85, visao: 0.86, goleiro: 0.5, saida: 0.6, meuGoleiro: 0.8, elastico: 0.8 },
];

export const MODOS = [
  { id: 1, nome: '1 x 1' }, { id: 2, nome: '2 x 2' }, { id: 3, nome: '3 x 3' },
];

/* Copa: um jogo em cada estádio, final no Coliseu. dif: quanto os rivais apertam em cada jogo na copa Fácil, Média e Difícil. */
export const COPA = [
  { estadio: 'maracana', rival: 'besouro', fase: 'Estreia', dif: [0, 0.3, 1], taca: 100 },
  { estadio: 'antartida', rival: 'gatuno', fase: 'Oitavas', dif: [0, 0.65, 1.25], taca: 150 },
  { estadio: 'lua', rival: 'foguete', fase: 'Quartas', dif: [0.2, 0.85, 1.4], taca: 200 },
  { estadio: 'toquio', rival: 'flecha', fase: 'Semifinal', dif: [0.4, 1.15, 1.65], taca: 300 },
  { estadio: 'coliseu', rival: 'brutus', fase: 'Final', dif: [0.6, 1.5, 1.9], taca: 800 },
];

/** Dificuldade de um número: 0 Fácil, 1 Médio, 2 Difícil; quebrados ficam no meio (a copa sobe aos poucos). */
export function difDe(x) {
  const i = Math.max(0, Math.min(2, Math.floor(x))), a = DIFICULDADES[i], b = DIFICULDADES[Math.min(2, i + 1)], k = x - i; if (!(k > 0) || a === b) return a;
  const r = { ...(k < 0.5 ? a : b) }; for (const q in a) if (typeof a[q] === 'number') r[q] = a[q] + (b[q] - a[q]) * k; return r;
}

export const carroDe = id => CARROS.find(c => c.id === id) || CARROS[0];
export const estadioDe = id => ESTADIOS.find(e => e.id === id) || ESTADIOS[0];
