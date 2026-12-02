import test from 'node:test';
import assert from 'node:assert/strict';
import { TipEngine, MemoryStore, localTipStore, targetsText, coverageOf, frameStats, TIP_LIMITS } from '../src/core/tips.js';
import { quoteMessage, surfacePhrase } from '../src/config.js';

const S = 1000;
const base = (over = {}) => ({
  active: true, busy: false, wallLuma: 0.4, lumaOk: true, frame: { luma: 0.3, clipped: 0.01 }, shake: 0.05, coverage: 0.4,
  surfaces: { wall: true, ceiling: false, floor: false }, picks: 0, usedFavorites: false, usedAll: false, usedPick: false, ...over,
});
/** Roda o motor a cada 0,5 s com os mesmos sinais e devolve [instante, id] de cada dica mostrada. */
function run(engine, signals, from, to, step = 500) {
  const out = [];
  for (let t = from; t <= to; t += step) { const tip = engine.update(t, typeof signals === 'function' ? signals(t) : signals); if (tip) out.push([t, tip.id, tip]); }
  return out;
}

test('sem problema medido, nenhuma dica aparece', () => {
  assert.deepEqual(run(new TipEngine(), base(), 0, 120 * S), []);
});

test('pouca luz: só depois da espera inicial e de alguns segundos seguidos, e só uma vez por vez', () => {
  const e = new TipEngine();
  const escuro = base({ wallLuma: 0.05, frame: { luma: 0.04, clipped: 0 } });
  const r = run(e, escuro, 0, 30 * S);
  assert.equal(r[0][1], 'dark');
  assert.ok(r[0][0] >= 8 * S, 'respeita os 8 s iniciais');
  assert.match(r[0][2].text, /Pouca luz/);
  assert.equal(r.filter((x) => x[1] === 'dark').length, 1);                     // não repete dentro do período de rearme (60 s)
  assert.equal(run(e, escuro, 31 * S, 60 * S).length, 0);
  assert.equal(run(e, escuro, 61 * S, 120 * S).filter((x) => x[1] === 'dark').length, 1);   // volta uma vez (máximo 2 por sessão)
  assert.equal(run(e, escuro, 121 * S, 300 * S).length, 0);
});

test('parede escura numa sala clara NÃO dispara "pouca luz" (o quadro inteiro precisa estar escuro)', () => {
  const r = run(new TipEngine(), base({ wallLuma: 0.05, frame: { luma: 0.35, clipped: 0 } }), 0, 60 * S);
  assert.equal(r.length, 0);
});

test('luz demais: parede muito clara ou muitos pixels estourados', () => {
  assert.equal(run(new TipEngine(), base({ wallLuma: 0.9 }), 0, 30 * S)[0][1], 'bright');
  assert.equal(run(new TipEngine(), base({ frame: { luma: 0.6, clipped: 0.4 } }), 0, 30 * S)[0][1], 'bright');
  assert.equal(run(new TipEngine(), base({ frame: { luma: 0.6, clipped: 0.1 } }), 0, 30 * S).length, 0);
});

test('tremor: exige tremor seguido (um solavanco rápido não avisa)', () => {
  const e = new TipEngine({ firstDelayMs: 0 });
  assert.equal(run(e, (t) => base({ shake: t < 2 * S ? 0.9 : 0.1 }), 0, 20 * S).length, 0);           // só 2 s
  const e2 = new TipEngine({ firstDelayMs: 0 });
  const r = run(e2, base({ shake: 0.9 }), 0, 20 * S);
  assert.equal(r[0][1], 'shake');
  assert.match(r[0][2].text, /Segure o celular firme/);
});

test('sem parede: avisa o que apontar, de acordo com o que está marcado em "Pintar"', () => {
  const r = run(new TipEngine({ firstDelayMs: 0 }), base({ coverage: 0 }), 0, 30 * S);
  assert.equal(r[0][1], 'noWall');
  assert.match(r[0][2].text, /Não achei uma parede/);
  assert.match(r[0][2].text, /Aponte para uma parede/);
  const teto = run(new TipEngine({ firstDelayMs: 0 }), base({ coverage: 0, surfaces: { wall: false, ceiling: true, floor: false } }), 0, 30 * S);
  assert.match(teto[0][2].text, /Aponte para o teto/);
  const tudo = run(new TipEngine({ firstDelayMs: 0 }), base({ coverage: 0, surfaces: { wall: true, ceiling: true, floor: true } }), 0, 30 * S);
  assert.match(tudo[0][2].text, /uma parede, o teto ou o piso/);
});

test('sem parede: antes de o modelo rodar (coverage nulo) não avisa', () => {
  assert.equal(run(new TipEngine({ firstDelayMs: 0 }), base({ coverage: null }), 0, 60 * S).length, 0);
});

test('uma dica por vez: com vários problemas ao mesmo tempo, vale a ordem de importância e o intervalo entre dicas', () => {
  const e = new TipEngine({ firstDelayMs: 0, sustainScale: 0 });             // sem esperar "segundos seguidos": todas já valem
  const tudo = base({ coverage: 0, shake: 0.9, wallLuma: 0.05, frame: { luma: 0.04, clipped: 0 } });
  const r = run(e, tudo, 0, 120 * S);
  assert.deepEqual(r.slice(0, 3).map((x) => x[1]), ['noWall', 'dark', 'shake']);
  for (let i = 1; i < r.length; i++) assert.ok(r[i][0] - r[i - 1][0] >= 15 * S, 'intervalo mínimo de 15 s');
});

test('o tempo "seguido" é por dica: a que se confirma primeiro aparece primeiro', () => {
  const e = new TipEngine({ firstDelayMs: 0 });
  const r = run(e, base({ coverage: 0, shake: 0.9 }), 0, 60 * S);            // tremor confirma em 3 s; "sem parede" em 5 s
  assert.deepEqual(r.slice(0, 2).map((x) => x[1]), ['shake', 'noWall']);
});

test('não cobre outro aviso: com a barra de aviso ocupada a dica espera e aparece depois', () => {
  const e = new TipEngine({ firstDelayMs: 0 });
  const r = run(e, (t) => base({ shake: 0.9, busy: t < 20 * S }), 0, 40 * S);
  assert.equal(r[0][1], 'shake');
  assert.ok(r[0][0] >= 20 * S);
});

test('fora da câmera ao vivo (diálogo aberto, calibrando…) zera os relógios', () => {
  const e = new TipEngine({ firstDelayMs: 0 });
  const r = run(e, (t) => base({ shake: 0.9, active: Math.floor(t / (2 * S)) % 2 === 0 }), 0, 60 * S);   // 2 s ativo, 2 s inativo
  assert.equal(r.length, 0);                                                    // nunca chega a 3 s seguidos
});

test('noteShown: depois de outra mensagem (ex.: brilho da tela) a dica espera o intervalo', () => {
  const e = new TipEngine({ firstDelayMs: 0 });
  e.noteShown(0);
  const r = run(e, base({ shake: 0.9 }), 0, 30 * S);
  assert.ok(r[0][0] >= 15 * S);
});

test('descoberta: só depois de trocar várias cores e uma única vez na vida do app', () => {
  const store = new MemoryStore();
  const e = new TipEngine({ firstDelayMs: 0, store });
  assert.equal(run(e, base({ picks: 3 }), 0, 30 * S).length, 0);
  const r = run(e, base({ picks: 4 }), 31 * S, 60 * S);
  assert.equal(r[0][1], 'descobrir-cores');
  assert.match(r[0][2].text, /grade/);
  assert.equal(store.has('descobrir-cores'), true);
  assert.equal(run(new TipEngine({ firstDelayMs: 0, store }), base({ picks: 10 }), 0, 120 * S).filter((x) => x[1] === 'descobrir-cores').length, 0);   // outra sessão: não repete
  assert.equal(run(new TipEngine({ firstDelayMs: 0 }), base({ picks: 10, usedAll: true, usedFavorites: true }), 0, 60 * S).filter((x) => x[1] === 'descobrir-cores').length, 0);
});

test('descoberta do conta-gotas: só depois de 8 trocas e se ainda não usou', () => {
  const e = new TipEngine({ firstDelayMs: 0 });
  const r = run(e, base({ picks: 8, usedAll: true }), 0, 30 * S);
  assert.equal(r[0][1], 'descobrir-gota');
  assert.equal(run(new TipEngine({ firstDelayMs: 0 }), base({ picks: 8, usedAll: true, usedPick: true }), 0, 60 * S).length, 0);
});

test('localTipStore: guarda no localStorage e sobrevive a erros', () => {
  const m = new Map();
  const st = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v) };
  const a = localTipStore(st);
  a.add('x');
  assert.equal(localTipStore(st).has('x'), true);
  const sem = localTipStore(null);                                              // sem armazenamento: vale só na memória
  assert.doesNotThrow(() => sem.add('y'));
  assert.equal(sem.has('y'), true);
  const lixo = localTipStore({ getItem: () => '{lixo', setItem() { throw new Error('cheio'); } });
  assert.equal(lixo.has('x'), false);
  assert.doesNotThrow(() => lixo.add('z'));
});

// ---------- sinais ----------
test('targetsText: lista só o que está marcado, com artigo', () => {
  assert.equal(targetsText({ wall: true }), 'uma parede');
  assert.equal(targetsText({ floor: true }), 'o piso');
  assert.equal(targetsText({ wall: true, floor: true }), 'uma parede ou o piso');
  assert.equal(targetsText({ wall: true, ceiling: true, floor: true }), 'uma parede, o teto ou o piso');
  assert.equal(targetsText({}), 'uma parede');
});

test('coverageOf: fração do quadro pintável', () => {
  assert.equal(coverageOf(new Float32Array(100)), 0);
  assert.equal(coverageOf(new Float32Array(100).fill(0.9)), 1);
  const m = new Float32Array(100); m.fill(0.9, 0, 25);
  assert.equal(coverageOf(m), 0.25);
  assert.equal(coverageOf(new Float32Array(0)), 0);
  assert.ok(coverageOf(new Float32Array(100).fill(0.02)) < TIP_LIMITS.noWall + 1e-9);
});

test('frameStats: quadro escuro, claro e estourado', () => {
  const quadro = (v, n = 64 * 64) => { const a = new Uint8ClampedArray(n * 4); for (let i = 0; i < n; i++) { a[i * 4] = a[i * 4 + 1] = a[i * 4 + 2] = v; a[i * 4 + 3] = 255; } return a; };
  const escuro = frameStats(quadro(20));
  const medio = frameStats(quadro(128));
  const claro = frameStats(quadro(255));
  assert.ok(escuro.luma < 0.01 && medio.luma > 0.2 && medio.luma < 0.3 && claro.luma > 0.99);
  assert.equal(escuro.clipped, 0); assert.equal(medio.clipped, 0); assert.equal(claro.clipped, 1);
  assert.deepEqual(frameStats(new Uint8ClampedArray(0)), { luma: 0.3, clipped: 0 });
});

// ---------- texto do orçamento ----------
test('orçamento: mantém a frase de abertura e acrescenta superfície, área e link da linha', () => {
  const t = quoteMessage({ color: 'Branco Pérola', line: 'Arenatto Perolizado', surfaces: { wall: true, ceiling: false, floor: true }, url: 'https://tintasvivacril.com/textura-arenato-perolizado/' });
  const linhas = t.split('\n');
  assert.equal(linhas[0], 'Olá Vivacril! Testei a cor Branco Pérola da linha Arenatto Perolizado pelo app Vivacril Teste de Cor e gostaria de um orçamento.');
  assert.equal(linhas[1], '');
  assert.deepEqual(linhas.slice(2), ['• Superfície: parede e piso', '• Área aproximada: ____ m²', '• Produto: https://tintasvivacril.com/textura-arenato-perolizado/']);
});

test('orçamento: sem superfície ou sem link, só omite essas linhas (a área sempre vai, em branco)', () => {
  const t = quoteMessage({ color: 'X', line: 'Y' });
  assert.equal(t, 'Olá Vivacril! Testei a cor X da linha Y pelo app Vivacril Teste de Cor e gostaria de um orçamento.\n\n• Área aproximada: ____ m²');
  assert.doesNotThrow(() => quoteMessage());
});

test('orçamento: frases de superfície', () => {
  assert.equal(surfacePhrase({ wall: true }), 'parede');
  assert.equal(surfacePhrase({ wall: true, ceiling: true }), 'parede e teto');
  assert.equal(surfacePhrase({ wall: true, ceiling: true, floor: true }), 'parede, teto e piso');
  assert.equal(surfacePhrase({}), '');
  assert.equal(surfacePhrase(undefined), '');
});
