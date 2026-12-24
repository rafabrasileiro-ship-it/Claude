// Máquina do Combate. Nunca olha a patente de peça oculta: monta uma crença sobre
// cada peça a partir do que um humano veria (posição inicial, se andou, como reagiu),
// sorteia mundos possíveis e busca o melhor lance médio neles.
(function (root, make) {
  const m = make(typeof require === 'function' && typeof module === 'object' ? require('./rules.js') : root.Rules);
  if (typeof module === 'object' && module.exports) module.exports = m; else root.AI = m;
})(typeof self !== 'undefined' ? self : this, function (R) {
  'use strict';
  const LEVELS = [
    { name: 'Recruta', desc: 'Para aprender', depth: 1, samples: 3, noise: 26, blunder: 0.22, evidence: false },
    { name: 'Sargento', desc: 'Casual', depth: 2, samples: 5, noise: 9, blunder: 0.04, evidence: false },
    { name: 'General', desc: 'Desafiador', depth: 2, samples: 24, noise: 1.2, blunder: 0, evidence: true },
    { name: 'Marechal', desc: 'Implacável', depth: 4, samples: 40, noise: 0.2, blunder: 0, evidence: true },
  ];
  const NB = []; // vizinhos de cada casa
  const LAKE = new Uint8Array(100);
  for (let s = 0; s < 100; s++) {
    const r = Math.floor(s / 10), c = s % 10; LAKE[s] = R.lake(r, c) ? 1 : 0; NB.push([]);
    for (const [dr, dc] of R.DIRS) if (R.inb(r + dr, c + dc) && !R.lake(r + dr, c + dc)) NB[s].push((r + dr) * 10 + c + dc);
  }
  const REVEAL = [0, 4, 0.3, 1.5, 0.4, 0.6, 1.2, 3, 6, 9, 12, 2];

  // ---------- indícios (comportamento das peças inimigas ocultas) ----------
  const cache = new WeakMap();
  function evidence(game, me) {
    let ev = cache.get(game);
    if (!ev || ev.me !== me || ev.n > game.moves.length) {
      const g = new R.Game(game.first); g.setups = game.setups; g.start();
      ev = { me, n: 0, g, w: new Map() }; cache.set(game, ev);
    }
    const g = ev.g, foe = 1 - me;
    const W = (id) => { if (!ev.w.has(id)) ev.w.set(id, Array(12).fill(1)); return ev.w.get(id); };
    const adj = (r, c, owner) => R.DIRS.map(([a, b]) => R.inb(r + a, c + b) && g.board[r + a][c + b]).filter((x) => x && x.owner === owner);
    while (ev.n < game.moves.length) {
      const [a, b, c, d] = game.moves[ev.n++], mover = g.turn;
      if (mover === foe) {
        const pc = g.board[a][b], target = g.board[c][d];
        // peças inimigas ocultas que podiam capturar uma peça minha revelada e não o fizeram
        for (let r = 0; r < 10; r++) for (let q = 0; q < 10; q++) {
          const u = g.board[r][q];
          if (!u || u.owner !== foe || u.known || (u === pc && target)) continue;
          for (const t of adj(r, q, me)) if (t.known && t.rank !== 11) {
            const w = W(u.id);
            for (let k = 1; k <= 10; k++) if (R.fight(k, t.rank) === 'att') w[k] = Math.max(0.05, w[k] * 0.55);
          }
        }
        if (!pc.known && !target) {
          const w = W(pc.id), before = adj(a, b, me);
          if (Math.abs(a - c) + Math.abs(b - d) === 1) w[2] *= 0.9;
          for (const t of adj(c, d, me)) if (t.known && t.rank !== 11 && !before.includes(t)) { // foi para cima: deve ganhar dela
            for (let k = 1; k <= 10; k++) w[k] = Math.min(20, Math.max(0.05, w[k] * (R.fight(k, t.rank) === 'att' ? 1.8 : 0.5)));
          }
        }
      }
      g.move(mover, [a, b], [c, d]);
    }
    return ev.w;
  }

  // ---------- visão do que a máquina sabe ----------
  function observe(game, me, useEvidence) {
    const foe = 1 - me, pool = R.COUNTS.slice(), foes = [], mine = [];
    for (const k of game.lost[foe]) pool[k]--;
    for (let s = 0; s < 100; s++) {
      const pc = game.board[Math.floor(s / 10)][s % 10];
      if (!pc) continue;
      if (pc.owner === me) mine.push({ s, rank: pc.rank, known: pc.known, moved: pc.moved, id: pc.id });
      else { foes.push({ s, rank: pc.known ? pc.rank : -1, moved: pc.moved, id: pc.id }); if (pc.known) pool[pc.rank]--; }
    }
    const ev = useEvidence ? evidence(game, me) : null;
    const hidden = foes.filter((f) => f.rank < 0), turns = game.moves.length / 2;
    for (const f of hidden) {
      const w = Array(12).fill(1), e = ev && ev.get(f.id);
      if (f.moved) { w[0] = 0; w[11] = 0; } else {
        const r = Math.floor(f.s / 10), back = foe === 1 ? r : 9 - r; // não andou: está na casa inicial
        w[0] = [1, 0.1, 0.02, 0.01][back] || 0.01;
        w[11] = ([1.5, 1.25, 0.8, 0.3][back] || 0.3) * (1 + Math.min(3, turns / 45));
      }
      if (e) for (let k = 1; k <= 10; k++) w[k] *= e[k];
      f.w = w;
    }
    // ajusta para bater com as peças que faltam (linhas somam 1, colunas somam o que resta)
    const P = hidden.map((f) => f.w.slice());
    for (let it = 0; it < 25; it++) {
      for (let k = 0; k < 12; k++) {
        let t = 0; for (const p of P) t += p[k];
        const m = t > 0 ? pool[k] / t : 0; for (const p of P) p[k] *= m;
      }
      for (const p of P) { let t = 0; for (const x of p) t += x; if (t > 0) for (let k = 0; k < 12; k++) p[k] /= t; }
    }
    hidden.forEach((f, i) => { f.p = P[i]; });
    return { me, foe, pool, foes, mine, hidden };
  }

  function values(o) {
    const left = (list, k) => list.filter((x) => x.rank === k).length;
    const myMiners = left(o.mine, 3), foeBombs = o.pool[11] + left(o.foes, 11);
    const foeMar = o.pool[10] + left(o.foes, 10), foeSpy = o.pool[1] + left(o.foes, 1), myMar = left(o.mine, 10);
    const base = [1000, 15, 5, 12, 8, 12, 20, 34, 55, 80, 100, 14];
    const mv = base.slice(), fv = base.slice();
    mv[1] = foeMar ? 25 : 3; fv[1] = myMar ? 25 : 3;
    mv[3] = !foeBombs ? 5 : myMiners <= 1 ? 45 : myMiners === 2 ? 26 : 13;
    if (!foeMar) mv[9] = 95;
    if (!foeSpy) mv[10] = 108;
    return { mv, fv };
  }

  function sampleWorld(o, rnd) {
    const out = new Map(), left = o.pool.slice(), rest = o.hidden.slice();
    const pickBy = (wf) => {
      let t = 0; const w = rest.map((f) => { const x = wf(f); t += x; return x; });
      if (t <= 0) return Math.floor(rnd() * rest.length);
      let x = rnd() * t, i = 0; while (i < w.length - 1 && (x -= w[i]) > 0) i++;
      return i;
    };
    let fs = -1;
    if (left[0]) { const i = pickBy((f) => f.p[0]); fs = rest[i].s; out.set(rest[i].s, 0); rest.splice(i, 1); }
    for (; left[11] > 0 && rest.length; left[11]--) {
      const i = pickBy((f) => (f.moved ? 0 : f.p[11] * (fs >= 0 && NB[fs].includes(f.s) ? 4 : 1)));
      out.set(rest[i].s, 11); rest.splice(i, 1);
    }
    for (const f of R.shuffle(rest, rnd)) {
      let t = 0; const w = []; for (let k = 1; k <= 10; k++) { const x = left[k] * (f.w[k] || 0.01); w.push(x); t += x; }
      if (t <= 0) { out.set(f.s, 2); continue; }
      let x = rnd() * t, i = 0; while (i < 9 && ((x -= w[i]) > 0 || !w[i])) i++;
      out.set(f.s, i + 1); left[i + 1]--;
    }
    return out;
  }

  // ---------- motor de busca ----------
  function* think(game, me, level, opt) {
    opt = opt || {};
    const L = LEVELS[level], rnd = opt.rnd || Math.random, budget = opt.budget || 900, t0 = Date.now();
    const legal = game.allMoves(me).map((m) => [m[0] * 10 + m[1], m[2] * 10 + m[3]]);
    if (!legal.length) return null;
    const dec = (m) => [Math.floor(m[0] / 10), m[0] % 10, Math.floor(m[1] / 10), m[1] % 10];
    if (legal.length === 1 || rnd() < L.blunder) return dec(legal[Math.floor(rnd() * legal.length)]);

    const o = observe(game, me, L.evidence), { mv, fv } = values(o);
    const impatience = Math.max(0, game.quiet - 24) * 0.22;
    const gain = (k, r) => { const f = R.fight(k, r); return f === 'att' ? fv[r] : f === 'both' ? fv[r] - mv[k] : -mv[k]; };
    // valor esperado de cada patente minha atacar cada peça inimiga
    const EV = new Map();
    for (const f of o.foes) {
      const a = new Float64Array(12);
      for (let k = 1; k <= 10; k++) {
        let e;
        if (f.rank >= 0) e = gain(k, f.rank);
        else {
          e = 0; for (let r = 0; r < 12; r++) if (f.p[r] > 0) e += f.p[r] * Math.min(gain(k, r), 260);
          e += 2.5 + impatience; // descobrir uma peça tem valor
        }
        a[k] = e;
      }
      EV.set(f.s, a);
    }
    // campo de atração: leva cada patente na direção dos alvos que valem a pena
    const pot = Array.from({ length: 12 }, () => new Float32Array(100));
    const foeAt = new Uint8Array(100); for (const f of o.foes) foeAt[f.s] = 1;
    const dist = new Int16Array(100), queue = new Int16Array(100);
    const bfs = (src, block) => {
      dist.fill(99); dist[src] = 0; let h = 0, t = 0; queue[t++] = src;
      while (h < t) { const s = queue[h++]; for (const n of NB[s]) if (dist[n] === 99) { dist[n] = dist[s] + 1; if (!block || !foeAt[n]) queue[t++] = n; } }
    };
    for (const f of o.foes) {
      bfs(f.s, true); const ev = EV.get(f.s);
      for (let k = 1; k <= 10; k++) {
        const v = Math.min(70, ev[k]) * 0.3; if (v <= 0) continue;
        const p = pot[k]; for (let s = 0; s < 100; s++) if (dist[s] < 99) { const x = v / (1 + dist[s] * 0.28); if (x > p[s]) p[s] = x; }
      }
    }
    // inimigos perto da minha bandeira incomodam
    const guard = new Float32Array(100), flag = o.mine.find((x) => x.rank === 0);
    if (flag) { bfs(flag.s, false); for (let s = 0; s < 100; s++) guard[s] = dist[s] < 6 ? 16 / (1 + dist[s]) : 0; }

    const rk = new Int8Array(100), ow = new Int8Array(100), kn = new Uint8Array(100);
    const last = game.hist[me][game.hist[me].length - 1];
    const setup = (world) => {
      ow.fill(-1); kn.fill(0);
      for (const x of o.mine) { ow[x.s] = 0; rk[x.s] = x.rank; kn[x.s] = x.known ? 1 : 0; }
      for (const x of o.foes) { ow[x.s] = 1; rk[x.s] = x.rank >= 0 ? x.rank : world.get(x.s); kn[x.s] = x.rank >= 0 ? 1 : 0; }
    };
    const gen = (side, caps, quiets) => {
      for (let s = 0; s < 100; s++) {
        if (ow[s] !== side) continue; const k = rk[s]; if (k === 0 || k === 11) continue;
        const nb = NB[s];
        for (let i = 0; i < nb.length; i++) {
          const t = nb[i];
          if (ow[t] === side) continue;
          if (ow[t] < 0) { if (quiets) quiets.push(s * 100 + t); } else caps.push(s * 100 + t);
          if (k === 2 && ow[t] < 0) { // soldado: só o alcance de ataque em linha
            const d = t - s; let u = t + d;
            while (u >= 0 && u < 100 && !LAKE[u] && (d === 10 || d === -10 || Math.floor(u / 10) === Math.floor(s / 10))) {
              if (ow[u] >= 0) { if (ow[u] !== side) caps.push(s * 100 + u); break; } u += d;
            }
          }
        }
      }
    };
    /** ganho imediato (do meu ponto de vista) de um lance meu; `sure` usa o mundo sorteado */
    const mineDelta = (s, t, sure) => {
      const k = rk[s];
      if (ow[t] < 0) return pot[k][t] - pot[k][s];
      if (!sure && !kn[t]) return (EV.has(t) ? EV.get(t)[k] : gain(k, rk[t])) - (kn[s] ? 0 : REVEAL[k]);
      return gain(k, rk[t]) - (kn[s] ? 0 : REVEAL[k]);
    };
    const foeDelta = (s, t) => {
      const e = rk[s];
      if (ow[t] < 0) return guard[s] - guard[t];
      const k = rk[t], f = R.fight(e, k), hid = kn[t] ? 1 : 0.72; // oculta: o adversário pode não arriscar
      if (f === 'att') return k === 0 ? -1000 : -mv[k] * hid;
      if (f === 'both') return (fv[e] - mv[k]) * hid;
      return k === 11 ? 1 : 2; // ataque ruim: ele não faria de propósito
    };
    const apply = (s, t) => {
      const a = rk[s], ao = ow[s], ak = kn[s], d = rk[t], dow = ow[t], dk = kn[t];
      ow[s] = -1;
      if (dow < 0) { ow[t] = ao; rk[t] = a; kn[t] = ak; } else {
        const f = R.fight(a, d);
        if (f === 'att') { ow[t] = ao; rk[t] = a; kn[t] = 1; } else if (f === 'both') ow[t] = -1; else kn[t] = 1;
      }
      return [s, t, a, ao, ak, d, dow, dk];
    };
    const undo = (u) => { const [s, t, a, ao, ak, d, dow, dk] = u; ow[s] = ao; rk[s] = a; kn[s] = ak; ow[t] = dow; rk[t] = d; kn[t] = dk; };
    function search(side, depth, alpha, beta) { // valor adicional a partir daqui (meu ponto de vista)
      const caps = [], quiets = depth > 0 ? [] : null; gen(side, caps, quiets);
      if (side === 0) {
        let best = depth > 0 ? -1e9 : 0;
        if (depth <= 0) return 0;
        const all = caps.concat(quiets).map((m) => [mineDelta(Math.floor(m / 100), m % 100, false), m]).sort((a, b) => b[0] - a[0]);
        const cut = Math.min(all.length, 14);
        for (let i = 0; i < cut; i++) {
          const m = all[i][1], s = Math.floor(m / 100), t = m % 100, d = all[i][0];
          let v = d;
          if (!(ow[t] === 1 && !kn[t]) && depth > 1 && !(ow[t] === 1 && rk[t] === 0)) { const u = apply(s, t); v += 0.96 * search(1, depth - 1, (alpha - d) / 0.96, (beta - d) / 0.96); undo(u); }
          if (v > best) best = v; if (best > alpha) alpha = best; if (alpha >= beta) break;
        }
        return all.length ? best : -900;
      }
      let best = 1e9;
      const all = caps.concat(quiets || []).map((m) => [foeDelta(Math.floor(m / 100), m % 100), m]).sort((a, b) => a[0] - b[0]);
      if (!all.length) return depth > 0 ? 900 : 0;
      const cut = depth > 1 ? Math.min(all.length, 12) : all.length;
      if (depth <= 1) return Math.min(all[0][0], quiets ? 1e9 : 0);
      for (let i = 0; i < cut; i++) {
        const m = all[i][1], s = Math.floor(m / 100), t = m % 100, d = all[i][0];
        let v = d;
        if (!(ow[t] === 0 && rk[t] === 0)) { const u = apply(s, t); v += 0.96 * search(0, depth - 1, (alpha - d) / 0.96, (beta - d) / 0.96); undo(u); }
        if (v < best) best = v; if (best < beta) beta = best; if (alpha >= beta) break;
      }
      return best;
    }

    const cand = legal.map((m) => ({ m, sum: 0, n: 0, bias: (rnd() - 0.5) * L.noise }));
    for (const x of cand) {
      const [s, t] = x.m, k = o.mine.find((q) => q.s === s).rank;
      if (last && last.to[0] * 10 + last.to[1] === s && last.from[0] * 10 + last.from[1] === t) x.bias -= 1.6 + impatience; // vai e volta
      if (foeAt[t] && EV.has(t) && !o.foes.find((q) => q.s === t && q.rank >= 0)) x.bias += 2.5 + impatience;
      if (k === 2 && !foeAt[t] && Math.abs(s - t) !== 1 && Math.abs(s - t) !== 10) x.bias -= 1.2; // corrida entrega que é soldado
    }
    const evalWith = (list, depth) => {
      const world = sampleWorld(o, rnd); setup(world);
      for (const x of list) {
        const [s, t] = x.m; setup(world);
        let v = Math.min(300, mineDelta(s, t, true));
        const win = ow[t] === 1 && rk[t] === 0;
        if (depth > 1 && !win) { apply(s, t); v += search(1, depth - 1, -1e9, 1e9); }
        x.sum += v; x.n++;
      }
    };
    const score = (x) => x.sum / x.n + x.bias;
    const samples = opt.samples || L.samples;
    for (let i = 0; i < Math.min(samples, 24); i++) {
      evalWith(cand, Math.min(2, L.depth)); yield;
      if (Date.now() - t0 > budget * 0.4 && i >= 3) break;
    }
    let top = cand.sort((a, b) => score(b) - score(a));
    if (L.depth > 2) {
      top = cand.slice(0, 9);
      for (const x of top) { x.sum = 0; x.n = 0; }
      for (let i = 0; i < samples; i++) {
        evalWith(top, L.depth); yield;
        if (Date.now() - t0 > budget && i >= 4) break;
      }
      top.sort((a, b) => score(b) - score(a));
    }
    if (opt.debug) opt.debug(top.slice(0, 5).map((x) => [dec(x.m), +score(x).toFixed(1)]), o);
    return dec(top[0].m);
  }

  function chooseSync(game, me, level, opt) {
    const it = think(game, me, level, opt); let s = it.next(); while (!s.done) s = it.next(); return s.value;
  }
  /** em fatias, para não travar as animações */
  function choose(game, me, level, opt) {
    return new Promise((ok, fail) => {
      const it = think(game, me, level, opt);
      (function step() {
        try {
          const t = Date.now(); let s;
          do { s = it.next(); } while (!s.done && Date.now() - t < 10);
          if (s.done) ok(s.value); else setTimeout(step, 4);
        } catch (e) { fail(e); }
      })();
    });
  }
  return { LEVELS, choose, chooseSync, observe };
});
