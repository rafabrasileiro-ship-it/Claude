// Carros, estádios, dificuldades e modos. Só números e textos: nada aqui depende da tela.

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

/* Transforma as notas de 1 a 10 nos números que a física usa. */
export function fisicaDo(c) {
  return {
    vmax: 23.1 + 0.6 * c.vel,                  // m/s sem turbo
    acel: 20 + 0.9 * c.vel + 0.4 * c.turbo,    // m/s²
    giro: 3.2 + 0.12 * c.controle,             // rad/s
    chute: 34 + 2 * c.chute,                   // m/s com carga cheia
    peso: 0.84 + 0.08 * c.forca,
    freioBola: 0.15 - 0.013 * c.controle,      // quanto a bola atrapalha a corrida
    molaBola: 10 + 1.3 * c.controle,           // rapidez com que a bola segue a frente do carro
    folgaBola: 0.95 + 0.06 * c.controle,       // rad: além disso a bola escapa na curva
    ima: 0.45 + 0.05 * c.controle,             // m a mais para dominar a bola solta
    dominio: 23 + 1.4 * c.controle,            // m/s: bola mais rápida que isso rebate
    alcance: 0.05 + 0.2 * c.roubo,             // m a mais para roubar
    roubo: 0.3 + 0.8 * c.roubo,                // pressão por segundo
    bote: 1 + 1.7 * c.roubo,                   // pressão a mais durante o bote
    fuga: 0.2 + 0.1 * c.roubo,                 // s de proteção logo depois de roubar
    guarda: 0.76 + 0.045 * c.forca + 0.025 * c.controle,
    recargaBote: 2.1 - 0.11 * c.roubo,         // s
    turboVel: 1.2 + 0.042 * c.turbo,            // multiplica a velocidade máxima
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
  { id: 'facil', nome: 'Fácil', vel: 0.84, reacao: 0.42, erro: 0.2, bote: 0.25, turbo: 0.25, roubo: 0.55, visao: 0.6, goleiro: 0.45, saida: 0 },
  { id: 'normal', nome: 'Normal', vel: 0.93, reacao: 0.24, erro: 0.11, bote: 0.6, turbo: 0.6, roubo: 0.8, visao: 0.85, goleiro: 0.7, saida: 0.3 },
  { id: 'dificil', nome: 'Difícil', vel: 1, reacao: 0.12, erro: 0.05, bote: 0.95, turbo: 1, roubo: 1, visao: 1, goleiro: 0.95, saida: 0.9 },
];

export const MODOS = [
  { id: 1, nome: '1 x 1' }, { id: 2, nome: '2 x 2' }, { id: 3, nome: '3 x 3' },
];

/* Copa: um jogo em cada estádio, final no Coliseu. */
export const COPA = [
  { estadio: 'maracana', rival: 'besouro', fase: 'Estreia', dif: 0 },
  { estadio: 'antartida', rival: 'gatuno', fase: 'Oitavas', dif: 1 },
  { estadio: 'lua', rival: 'foguete', fase: 'Quartas', dif: 1 },
  { estadio: 'toquio', rival: 'flecha', fase: 'Semifinal', dif: 2 },
  { estadio: 'coliseu', rival: 'brutus', fase: 'Final', dif: 2 },
];

export const carroDe = id => CARROS.find(c => c.id === id) || CARROS[0];
export const estadioDe = id => ESTADIOS.find(e => e.id === id) || ESTADIOS[0];
