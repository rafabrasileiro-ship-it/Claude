// Máquina da versão 1 (heurística de um lance), guardada só para comparação de força.
const R = require('../public/js/rules.js');
const VAL = [1000, 30, 6, 20, 12, 18, 25, 35, 50, 80, 100, 15];
const outcome = (a, d) => (d === 0 ? 1000 : d === 11 ? (a === 3 ? 25 : -VAL[a]) : a === 1 && d === 10 ? VAL[10] : a > d ? VAL[d] : a === d ? VAL[d] - VAL[a] : -VAL[a]);
exports.oldMove = function (g, me, lv) {
  const foe = 1 - me, B = g.board, noise = [28, 9, 3][lv], safety = [0, 0.5, 1][lv], pool = R.COUNTS.slice(), hum = [];
  for (const k of g.lost[foe]) pool[k]--;
  for (let r = 0; r < 10; r++) for (let c = 0; c < 10; c++) { const p = B[r][c]; if (p && p.owner === foe) { hum.push([r, c]); if (p.known) pool[p.rank]--; } }
  const minDist = (r, c) => Math.min(...hum.map(([a, b]) => Math.abs(a - r) + Math.abs(b - c)));
  const threat = (h, a) => { if (h.known) return h.rank >= 1 && h.rank <= 10 && outcome(h.rank, a) > 0 ? 1 : 0; let t = 0, w = 0; for (let d = 1; d <= 10; d++) { t += pool[d]; if (outcome(d, a) > 0) w += pool[d]; } return t ? w / t : 0; };
  let best = null, bs = -1e9; const all = g.allMoves(me);
  for (const [r, c, tr, tc] of all) {
    const pc = B[r][c], t = B[tr][tc]; let sc = 0;
    if (t) {
      if (t.known) sc = outcome(pc.rank, t.rank);
      else { let tot = 0, e = 0; for (let d = t.moved ? 1 : 0; d <= (t.moved ? 10 : 11); d++) { tot += pool[d]; e += pool[d] * outcome(pc.rank, d); } sc = tot ? e / tot : 0; if (pc.rank === 2) sc += 4; }
    } else {
      sc += (minDist(r, c) - minDist(tr, tc)) * 0.8; let dg = 0;
      for (const [a, b] of R.DIRS) { const h = R.inb(tr + a, tc + b) && B[tr + a][tc + b]; if (h && h.owner === foe) dg += threat(h, pc.rank) * (h.known ? 1 : 0.5); }
      sc -= VAL[pc.rank] * Math.min(1, dg) * safety;
    }
    sc += (Math.random() - 0.5) * noise; if (sc > bs) { bs = sc; best = [r, c, tr, tc]; }
  }
  return lv === 0 && Math.random() < 0.25 ? all[Math.floor(Math.random() * all.length)] : best;
};
