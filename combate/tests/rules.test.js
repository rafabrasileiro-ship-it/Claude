// node --test tests/rules.test.js
const test = require('node:test'), assert = require('node:assert');
const R = require('../public/js/rules.js'), AI = require('../public/js/ai.js');
const lcg = (s) => () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const start = (rnd, first = 0) => { const g = new R.Game(first); g.setSetup(0, R.aiSetup(rnd)); g.setSetup(1, R.aiSetup(rnd)); g.start(); return g; };
const play = (g, rnd, n) => { while (g.phase === 'play' && n-- > 0) { const m = g.allMoves(g.turn), x = m[Math.floor(rnd() * m.length)]; g.move(g.turn, x.slice(0, 2), x.slice(2)); } return g; };

test('formações têm as 40 peças certas', () => {
  for (const f of R.FORMATIONS) for (const mir of [false, true]) assert.ok(R.validSetup(R.toPlacement(R.formation(f.id, mir))), f.id);
});
test('combates especiais', () => {
  assert.equal(R.fight(1, 10), 'att'); assert.equal(R.fight(10, 1), 'att'); assert.equal(R.fight(3, 11), 'att');
  assert.equal(R.fight(10, 11), 'def'); assert.equal(R.fight(5, 5), 'both'); assert.equal(R.fight(2, 0), 'att'); assert.equal(R.fight(1, 9), 'def');
});
test('a visão nunca entrega patente oculta do adversário', () => {
  for (let s = 1; s < 30; s++) {
    const g = play(start(lcg(s)), lcg(s + 99), 120); if (g.phase !== 'play') continue;
    for (const p of [0, 1]) for (const row of g.view(p).board) for (const v of row) {
      if (!v || v.o) continue;
      const pc = g.board.flat().find((x) => x && x.id === v.i);
      if (!pc.known) assert.ok(!('r' in v));
    }
  }
});
test('desfazer reconstrói exatamente a posição anterior', () => {
  const rnd = lcg(5), g = play(start(rnd), rnd, 60), before = JSON.stringify(g.view(0)), n = g.moves.length;
  play(g, rnd, 2);
  assert.equal(JSON.stringify(R.Game.load(g.save(), n).view(0)), before);
});
test('a máquina só enxerga o que é público: trocar patentes ocultas não muda o que ela observa', () => {
  let checked = 0;
  for (let s = 1; s <= 24; s++) {
    const g = play(start(lcg(s)), lcg(s * 7), 40 + s * 6); if (g.phase !== 'play') continue;
    const me = g.turn, foe = 1 - me, clone = R.Game.load(g.save());
    // troca, entre si, peças inimigas ocultas (movidas com movidas, paradas com paradas)
    for (const moved of [false, true]) {
      const list = clone.board.flat().filter((x) => x && x.owner === foe && !x.known && x.moved === moved);
      const rk = R.shuffle(list.map((x) => x.rank), lcg(s)); list.forEach((x, i) => { x.rank = rk[i]; });
      const st = clone.setups[foe]; list.forEach((x) => { st[x.id - foe * 40 - 1].rank = x.rank; });
    }
    // sem histórico de indícios (as trocas podem tornar a partida anterior impossível)
    const a = AI.observe(g, me, false), b = AI.observe(clone, me, false);
    assert.deepEqual(a.foes, b.foes); assert.deepEqual(a.pool, b.pool); checked++;
  }
  assert.ok(checked > 8);
});
test('a máquina sempre faz lance legal e a partida termina', () => {
  for (let i = 0; i < 3; i++) {
    const g = start(Math.random);
    while (g.phase === 'play') { const m = AI.chooseSync(g, g.turn, i, { budget: 30 }); g.move(g.turn, m.slice(0, 2), m.slice(2)); }
    assert.ok(['flag', 'nomoves', 'draw'].includes(g.reason));
  }
});
