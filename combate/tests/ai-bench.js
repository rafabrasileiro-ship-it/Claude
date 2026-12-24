// Mede a força da máquina: node tests/ai-bench.js [partidas] [nível] [adversário: old0..2 | nível] [orçamento ms]
const R = require('../public/js/rules.js'), AI = require('../public/js/ai.js');
const [n = 40, A = 3, B = 'old2', budget = 150] = process.argv.slice(2);
const { oldMove } = require('./old-ai.js');
const pick = (who, g, p) => (String(who).startsWith('old') ? oldMove(g, p, +who.slice(3)) : AI.chooseSync(g, p, +who, { budget: +budget }));
let w = 0, l = 0, d = 0, plies = 0; const why = {}, t0 = Date.now(); let tA = 0, nA = 0, worst = 0;
for (let i = 0; i < +n; i++) {
  const g = new R.Game(i % 2), a = (i >> 1) % 2;
  g.setSetup(0, R.aiSetup()); g.setSetup(1, R.aiSetup()); g.start();
  while (g.phase === 'play') {
    const p = g.turn, t = Date.now(), m = pick(p === a ? A : B, g, p);
    if (p === a) { const x = Date.now() - t; tA += x; nA++; worst = Math.max(worst, x); }
    g.move(p, m.slice(0, 2), m.slice(2));
  }
  plies += g.moves.length; why[g.reason] = (why[g.reason] || 0) + 1;
  if (g.winner === a) w++; else if (g.winner == null) d++; else l++;
}
console.log(`${A} x ${B}: ${w}V ${l}D ${d}E em ${n} | jogadas médias ${(plies / n) | 0} | ${JSON.stringify(why)} | lance ${(tA / nA).toFixed(0)}ms (máx ${worst}) | ${((Date.now() - t0) / 1000).toFixed(0)}s`);
