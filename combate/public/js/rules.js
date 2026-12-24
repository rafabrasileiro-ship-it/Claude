// Regras do Combate: fonte única para o navegador, o app e o servidor Node.
// (GameServer.java é o porte destas regras; tests/ compara os dois.)
(function (root, make) {
  const m = make();
  if (typeof module === 'object' && module.exports) module.exports = m; else root.Rules = m;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const N = 10;
  // índice = patente: 0 bandeira, 1 espião, 2 soldado ... 10 marechal, 11 bomba
  const COUNTS = [1, 1, 8, 5, 4, 4, 4, 3, 2, 1, 1, 6];
  const NAMES = ['Bandeira', 'Espião', 'Soldado', 'Cabo', 'Sargento', 'Tenente', 'Capitão', 'Major', 'Coronel', 'General', 'Marechal', 'Bomba'];
  const ORDER = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 11, 0];
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const QUIET_LIMIT = 200; // jogadas seguidas (dos dois lados) sem combate = empate

  const inb = (r, c) => r >= 0 && r < N && c >= 0 && c < N;
  const lake = (r, c) => (r === 4 || r === 5) && (c === 2 || c === 3 || c === 6 || c === 7);
  // cada jogador vê o próprio exército embaixo
  const flip = (p, r, c) => (p === 0 ? [r, c] : [N - 1 - r, N - 1 - c]);
  const same = (a, b) => a[0] === b[0] && a[1] === b[1];
  const grid = () => Array.from({ length: N }, () => Array(N).fill(null));

  /** 'att' | 'def' | 'both' */
  function fight(a, d) {
    if (d === 0) return 'att';
    if (d === 11) return a === 3 ? 'att' : 'def';
    if (a === 1 && d === 10) return 'att';
    return a > d ? 'att' : a === d ? 'both' : 'def';
  }

  function validSetup(pl) {
    if (!Array.isArray(pl) || pl.length !== 40) return false;
    const seen = new Set(), cnt = Array(12).fill(0);
    for (const x of pl) {
      if (!x || !Number.isInteger(x.r) || !Number.isInteger(x.c) || !Number.isInteger(x.rank)) return false;
      if (x.r < 6 || x.r > 9 || x.c < 0 || x.c > 9 || x.rank < 0 || x.rank > 11) return false;
      const k = x.r * 10 + x.c;
      if (seen.has(k)) return false;
      seen.add(k); cnt[x.rank]++;
    }
    return cnt.every((n, i) => n === COUNTS[i]);
  }

  class Game {
    constructor(first) { this.first = first || 0; this.seq = 0; this.reset(); }
    reset() {
      this.phase = 'setup'; this.board = null; this.setups = [null, null]; this.turn = this.first;
      this.lost = [[], []]; this.hist = [[], []]; this.moves = []; this.log = []; this.quiet = 0;
      this.lastBattle = null; this.lastMove = null; this.winner = null; this.reason = null;
    }
    /** placement em coordenadas da visão do jogador (linhas 6 a 9) */
    setSetup(p, placement) {
      if (this.phase !== 'setup') throw new Error('Fase inválida');
      if (!validSetup(placement)) throw new Error('Posicionamento inválido');
      // ordenado por casa: o id da peça não pode revelar a patente
      const s = placement.slice().sort((a, b) => a.r - b.r || a.c - b.c);
      this.setups[p] = s.map((x) => { const f = flip(p, x.r, x.c); return { r: f[0], c: f[1], rank: x.rank }; });
    }
    start() {
      this.board = grid();
      for (const p of [0, 1]) this.setups[p].forEach((x, i) => {
        this.board[x.r][x.c] = { id: p * 40 + i + 1, owner: p, rank: x.rank, known: false, moved: false };
      });
      this.phase = 'play'; this.turn = this.first;
    }
    pieceMoves(r, c) {
      const pc = this.board[r][c], out = [];
      if (!pc || pc.rank === 0 || pc.rank === 11) return out;
      for (const [dr, dc] of DIRS) {
        let rr = r + dr, cc = c + dc;
        while (inb(rr, cc) && !lake(rr, cc)) {
          const t = this.board[rr][cc];
          if (t) { if (t.owner !== pc.owner) out.push([rr, cc]); break; }
          out.push([rr, cc]);
          if (pc.rank !== 2) break; // só o soldado anda várias casas
          rr += dr; cc += dc;
        }
      }
      return out.filter((m) => !this.repeats(pc, [r, c], m));
    }
    /** ninguém pode ficar indo e voltando com a mesma peça mais de 3 vezes */
    repeats(pc, from, to) {
      const h = this.hist[pc.owner];
      if (h.length < 3) return false;
      const a = h[h.length - 3], b = h[h.length - 2], c = h[h.length - 1];
      if (a.id !== pc.id || b.id !== pc.id || c.id !== pc.id) return false;
      return same(c.to, from) && same(c.from, to) && same(b.to, c.from) && same(b.from, c.to) &&
        same(a.to, b.from) && same(a.from, b.to);
    }
    hasMoves(p) {
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
        const pc = this.board[r][c];
        if (pc && pc.owner === p && this.pieceMoves(r, c).length) return true;
      }
      return false;
    }
    allMoves(p) {
      const out = [];
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
        const pc = this.board[r][c];
        if (pc && pc.owner === p) for (const m of this.pieceMoves(r, c)) out.push([r, c, m[0], m[1]]);
      }
      return out;
    }
    finish(winner, reason) { this.phase = 'over'; this.winner = winner; this.reason = reason; }
    resign(p) {
      if (this.phase !== 'play') throw new Error('Nada para desistir');
      this.finish(1 - p, 'resign');
    }
    move(p, from, to) {
      if (this.phase !== 'play') throw new Error('A partida não está em andamento');
      if (this.turn !== p) throw new Error('Não é a sua vez');
      if (!Array.isArray(from) || !Array.isArray(to)) throw new Error('Movimento inválido');
      const fr = from[0], fc = from[1], tr = to[0], tc = to[1];
      if (![fr, fc, tr, tc].every(Number.isInteger) || !inb(fr, fc) || !inb(tr, tc)) throw new Error('Movimento inválido');
      const att = this.board[fr][fc];
      if (!att || att.owner !== p) throw new Error('Peça inválida');
      if (!this.pieceMoves(fr, fc).some((m) => m[0] === tr && m[1] === tc)) throw new Error('Movimento não permitido');
      const def = this.board[tr][tc];
      this.moves.push([fr, fc, tr, tc]);
      this.lastMove = { from: [fr, fc], to: [tr, tc], id: att.id };
      this.lastBattle = null;
      att.moved = true;
      this.board[fr][fc] = null;
      if (!def) {
        this.quiet++;
        this.board[tr][tc] = att;
        const h = this.hist[p];
        h.push({ id: att.id, from: [fr, fc], to: [tr, tc] });
        if (h.length > 6) h.shift();
        if (Math.abs(fr - tr) + Math.abs(fc - tc) > 1) att.known = true; // só soldado corre: se revela
      } else {
        this.quiet = 0;
        this.hist = [[], []];
        const res = fight(att.rank, def.rank);
        if (res === 'att') { this.board[tr][tc] = att; att.known = true; } else if (res === 'def') def.known = true;
        else this.board[tr][tc] = null;
        if (res !== 'def') this.lost[def.owner].push(def.rank);
        if (res !== 'att') this.lost[p].push(att.rank);
        this.lastBattle = { seq: ++this.seq, attacker: p, att: att.rank, def: def.rank, attId: att.id, defId: def.id, from: [fr, fc], to: [tr, tc], result: res };
        this.log.push([this.moves.length, p, att.rank, def.rank, res]);
        if (def.rank === 0) { this.finish(p, 'flag'); return; }
      }
      this.turn = 1 - p;
      if (!this.hasMoves(this.turn)) { if (this.hasMoves(p)) this.finish(p, 'nomoves'); else this.finish(null, 'draw'); }
      else if (this.quiet >= QUIET_LIMIT) this.finish(null, 'draw');
    }
    /** só o que o jogador p pode saber */
    view(p) {
      const over = this.phase === 'over', board = grid();
      const put = (r, c, v) => { const f = flip(p, r, c); board[f[0]][f[1]] = v; };
      if (this.board) {
        for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
          const pc = this.board[r][c];
          if (!pc) continue;
          const v = { i: pc.id, o: pc.owner === p ? 1 : 0, m: pc.moved ? 1 : 0 };
          if (v.o || pc.known || over) { v.r = pc.rank; v.k = pc.known ? 1 : 0; }
          put(r, c, v);
        }
      } else if (this.setups[p]) this.setups[p].forEach((x, i) => put(x.r, x.c, { i: p * 40 + i + 1, o: 1, m: 0, r: x.rank, k: 0 }));
      let moves = null;
      if (this.phase === 'play' && this.turn === p) {
        moves = {};
        for (const [a, b, c, d] of this.allMoves(p)) {
          const k = flip(p, a, b).join(',');
          (moves[k] = moves[k] || []).push(flip(p, c, d));
        }
      }
      const lm = this.lastMove, lb = this.lastBattle;
      const out = {
        you: p, phase: this.phase, turn: this.turn, n: this.moves.length, quiet: this.quiet,
        board, moves, lost: this.lost, winner: this.winner, reason: this.reason, log: this.log,
        lastMove: lm && { from: flip(p, lm.from[0], lm.from[1]), to: flip(p, lm.to[0], lm.to[1]), id: lm.id },
        lastBattle: lb && {
          seq: lb.seq, mine: lb.attacker === p, att: lb.att, def: lb.def, attId: lb.attId, defId: lb.defId, result: lb.result,
          from: flip(p, lb.from[0], lb.from[1]), to: flip(p, lb.to[0], lb.to[1]),
        },
      };
      if (over) { // para o replay: tudo revelado, na visão do jogador
        const conv = (s) => s.map((x) => flip(p, x.r, x.c).concat(x.rank));
        out.replay = {
          first: this.first, setups: this.setups.map(conv),
          moves: this.moves.map((m) => flip(p, m[0], m[1]).concat(flip(p, m[2], m[3]))),
        };
      }
      return out;
    }
    save() { return { first: this.first, setups: this.setups, moves: this.moves, over: this.phase === 'over' ? [this.winner, this.reason] : null }; }
    /** reconstrói jogando de novo; `upTo` limita as jogadas (desfazer) */
    static load(s, upTo) {
      const g = new Game(s.first);
      g.setups = s.setups; g.start();
      const n = upTo == null ? s.moves.length : upTo;
      for (let i = 0; i < n; i++) g.move(g.turn, s.moves[i].slice(0, 2), s.moves[i].slice(2));
      if (s.over && upTo == null && g.phase === 'play') g.finish(s.over[0], s.over[1]);
      return g;
    }
  }

  // ---------- formações (linha da frente primeiro) ----------
  const FORMATIONS = [
    { id: 'fortaleza', name: 'Fortaleza', desc: 'Bandeira no canto, com muralha dupla de bombas', rows: ['26252X7256', '5814639824', 'B72363B452', 'FB3B2734BB'] },
    { id: 'blitz', name: 'Blitz', desc: 'Oficiais na frente para atacar cedo', rows: ['692782X276', '5281562452', '43B372B364', '3BFB253B4B'] },
    { id: 'isca', name: 'Isca', desc: 'Bombas nos cantos fingem guardar a bandeira', rows: ['25X2672625', '6382941852', 'B4732653B7', '4B32BFB34B'] },
    { id: 'equilibrio', name: 'Equilíbrio', desc: 'Defesa sólida e força nos dois lados', rows: ['526292725X', '7483615826', '23B54B3264', '3743BFB2BB'] },
  ];
  const CH = { F: 0, B: 11, X: 10 };
  function formation(id, mirror) {
    const f = FORMATIONS.find((x) => x.id === id), g = Array.from({ length: 4 }, () => Array(N).fill(null));
    f.rows.forEach((row, i) => [...row].forEach((ch, c) => { g[i][mirror ? 9 - c : c] = ch in CH ? CH[ch] : +ch; }));
    return g; // [4][10], linha 0 = linha 6 da visão
  }
  const shuffle = (a, rnd) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  /** completa as casas vazias de um jeito sensato (bandeira atrás, cercada de bombas) */
  function autoFill(g, rnd) {
    rnd = rnd || Math.random;
    g = g.map((r) => r.slice());
    const left = COUNTS.slice();
    for (const r of g) for (const v of r) if (v != null) left[v]--;
    const free = () => { const o = []; g.forEach((row, r) => row.forEach((v, c) => { if (v == null) o.push([r, c]); })); return o; };
    const take = (rank, weight) => {
      while (left[rank] > 0) {
        const cells = free(); if (!cells.length) return;
        const w = cells.map((x) => Math.max(1e-6, weight(x[0], x[1])));
        let t = rnd() * w.reduce((a, b) => a + b, 0), i = 0;
        while (i < w.length - 1 && (t -= w[i]) > 0) i++;
        g[cells[i][0]][cells[i][1]] = rank; left[rank]--;
      }
    };
    take(0, (r) => (r === 3 ? 1 : 0));
    let fr = -9, fc = -9;
    g.forEach((row, r) => row.forEach((v, c) => { if (v === 0) { fr = r; fc = c; } }));
    const near = (r, c) => Math.abs(r - fr) + Math.abs(c - fc) === 1;
    const lane = (c) => c < 2 || c > 7 || c === 4 || c === 5; // colunas que não dão no lago
    take(11, (r, c) => (near(r, c) ? 60 : [0.02, 0.35, 1.2, 1.5][r]));
    take(10, (r) => [1, 2, 0.5, 0][r]); take(9, (r) => [1, 2, 0.6, 0][r]);
    take(1, (r) => [0, 1, 2, 0.4][r]); take(8, (r) => [1.3, 1.6, 0.7, 0.1][r]);
    take(3, (r) => [0.1, 0.6, 1.5, 2][r]);
    take(7, (r) => [1.3, 1.5, 1, 0.3][r]); take(6, (r) => [1.5, 1.2, 0.8, 0.4][r]);
    take(2, (r, c) => [2.2, 1, 0.8, 0.7][r] * (r === 0 && lane(c) ? 1.6 : 1));
    for (const k of [5, 4]) take(k, () => 1);
    return g;
  }
  /** formação inimiga da máquina */
  function aiSetup(rnd) {
    rnd = rnd || Math.random;
    let g;
    if (rnd() < 0.45) g = autoFill(Array.from({ length: 4 }, () => Array(N).fill(null)), rnd);
    else {
      g = formation(FORMATIONS[Math.floor(rnd() * FORMATIONS.length)].id, rnd() < 0.5);
      for (let i = 0; i < 9; i++) { // embaralha um pouco para não ser decorável
        const a = [Math.floor(rnd() * 3), Math.floor(rnd() * 10)], b = [Math.floor(rnd() * 3), Math.floor(rnd() * 10)];
        const x = g[a[0]][a[1]], y = g[b[0]][b[1]];
        if (x !== 11 && y !== 11 && x && y && Math.abs(a[0] - b[0]) < 2) { g[a[0]][a[1]] = y; g[b[0]][b[1]] = x; }
      }
    }
    return toPlacement(g);
  }
  function toPlacement(g) {
    const out = [];
    g.forEach((row, r) => row.forEach((rank, c) => { if (rank != null) out.push({ r: r + 6, c, rank }); }));
    return out;
  }

  return { N, COUNTS, NAMES, ORDER, DIRS, QUIET_LIMIT, FORMATIONS, inb, lake, flip, fight, validSetup, Game, formation, autoFill, aiSetup, toPlacement, shuffle };
});
