/* Regras do DEDOS TWISTER. Não usa DOM nem relógio: dá para testar no Node. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.Rules = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var COLORS = [
    { n: "VERMELHO", c: "#ea3b35", d: "#a81f1b", s: "●", ink: "#ff6b66" },
    { n: "AMARELO",  c: "#ffd21f", d: "#c99a00", s: "★", ink: "#ffd21f" },
    { n: "AZUL",     c: "#1f86f0", d: "#0e57a6", s: "▲", ink: "#62b0ff" },
    { n: "VERDE",    c: "#2fb457", d: "#197a37", s: "■", ink: "#4fd878" }
  ];
  var FINGERS = ["POLEGAR", "INDICADOR", "MÉDIO", "ANELAR", "MINDINHO"];
  var ABBR = ["POL", "IND", "MED", "ANE", "MIN"];
  var COLS = 4, ROWS = 6;

  /* wrong = o que acontece ao tocar onde não devia:
     warn = só avisa; hold = falta se o dedo ficar apoiado; foul = falta na hora */
  var LEVELS = {
    facil:  { label: "FÁCIL",  start: 14,  min: 8,   step: 0.2, race: 10, wrong: "warn" },
    normal: { label: "NORMAL", start: 10,  min: 4.5, step: 0.2, race: 7,  wrong: "hold" },
    insano: { label: "INSANO", start: 6.5, min: 2.8, step: 0.2, race: 5,  wrong: "foul" }
  };

  var CARDS = {
    lightning: { name: "RELÂMPAGO",     icon: "⚡", time: 0.55, hint: "Metade do tempo!" },
    "double":  { name: "DOBRADINHA",    icon: "✌️", time: 1.6,  hint: "Dois dedos de uma vez!" },
    rival:     { name: "RIVAL ESCOLHE", icon: "👉", time: 1.2,  hint: "O rival escolhe o círculo!" },
    swap:      { name: "TROCA-TROCA",   icon: "🔁", time: 1.7,  hint: "Dois dedos trocam de lugar!" },
    air:       { name: "NO AR",         icon: "🕊️", time: 0.8,  hint: "Tire o dedo e deixe no ar!" }
  };

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  function shuffle(a, rng) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1)), t = a[i];
      a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  /* Tapete 4 x 6. "colunas" = uma cor por coluna (como o Twister); "mistas" = embaralhado.
     split = cada jogador só usa a sua metade (zona 1 = em cima, zona 0 = embaixo). */
  function makeCells(split, layout, rng) {
    var cells = [], i, zones = split ? 2 : 1, per = (COLS * ROWS) / zones, z;
    for (i = 0; i < COLS * ROWS; i++) {
      var row = Math.floor(i / COLS), col = i % COLS;
      cells.push({ i: i, row: row, col: col, color: col, zone: split ? (row < ROWS / 2 ? 1 : 0) : null });
    }
    if (layout === "mistas") {
      for (z = 0; z < zones; z++) {
        var bag = [];
        for (i = 0; i < per; i++) bag.push(i % 4);
        shuffle(bag, rng);
        for (i = 0; i < per; i++) cells[z * per + i].color = bag[i];
      }
    }
    return cells;
  }

  function createGame(opt) {
    opt = opt || {};
    var mode = opt.mode || "tapete";
    var nf = clamp((opt.nf | 0) || 3, 2, 5);
    var split = mode === "corrida" ? true : mode === "solo" ? false : !!opt.split;
    var level = LEVELS[opt.level] ? opt.level : "normal";
    var useCards = !!opt.cards;
    var rng = opt.rng || Math.random;
    var nPlayers = mode === "solo" ? 1 : 2;

    var g = {
      mode: mode, nf: nf, split: split, level: level, cards: useCards, nPlayers: nPlayers,
      cells: makeCells(split, opt.layout, rng),
      fingers: null, tasks: null, turn: 0, moves: 0
    };
    var lastFinger, lastCard;

    g.reset = function (starter) {
      g.fingers = [];
      for (var p = 0; p < nPlayers; p++) {
        var list = [];
        for (var f = 0; f < nf; f++) list.push({ cell: -1, id: null, ghost: false });
        g.fingers.push(list);
      }
      g.tasks = [null, null];
      g.turn = nPlayers > 1 ? (starter || 0) : 0;
      g.moves = 0;
      lastFinger = [-1, -1];
      lastCard = false;
    };

    /* ---------- consultas ---------- */
    g.allowed = function (p, c) { return g.cells[c].zone === null || g.cells[c].zone === p; };
    g.owner = function (c) {
      for (var p = 0; p < nPlayers; p++)
        for (var f = 0; f < nf; f++)
          if (g.fingers[p][f].cell === c) return { p: p, f: f, ghost: g.fingers[p][f].ghost };
      return null;
    };
    g.byId = function (id) {
      for (var p = 0; p < nPlayers; p++)
        for (var f = 0; f < nf; f++)
          if (g.fingers[p][f].id === id && id !== null) return { p: p, f: f };
      return null;
    };
    g.colorOf = function (p, f) {
      var c = g.fingers[p][f].cell;
      return c < 0 ? -1 : g.cells[c].color;
    };
    g.freeCells = function (p, color) {
      return g.cells.filter(function (k) {
        return k.color === color && g.allowed(p, k.i) && !g.owner(k.i);
      });
    };
    g.placed = function (p) {
      var out = [];
      for (var f = 0; f < nf; f++) if (g.fingers[p][f].cell >= 0) out.push(f);
      return out;
    };

    /* ---------- sorteio ---------- */
    function target(f, color, cell, air) {
      return { f: f, color: color, cell: cell === undefined ? null : cell, air: !!air, done: false };
    }
    function fingerOrder(p) {
      var order = [], f;
      for (f = 0; f < nf; f++) order.push(f);
      shuffle(order, rng);
      // dedos ainda fora do tapete entram antes (o nó aperta mais cedo)
      if (rng() < 0.5) order.sort(function (a, b) {
        return (g.fingers[p][a].cell < 0 ? 0 : 1) - (g.fingers[p][b].cell < 0 ? 0 : 1);
      });
      // evita pedir o mesmo dedo duas vezes seguidas
      var i = order.indexOf(lastFinger[p]);
      if (i >= 0) order.push(order.splice(i, 1)[0]);
      return order;
    }
    function pickMove(p, o) {
      o = o || {};
      var order = fingerOrder(p);
      for (var i = 0; i < order.length; i++) {
        var f = order[i];
        if (f === o.exclude) continue;
        var cur = g.colorOf(p, f), colors = [];
        for (var c = 0; c < 4; c++) {
          if (c === cur) continue;
          var need = (o.minFree || 1) + (o.reserved === c ? 1 : 0);
          if (g.freeCells(p, c).length >= need) colors.push(c);
        }
        if (colors.length) return target(f, colors[Math.floor(rng() * colors.length)]);
      }
      return null;
    }

    function buildTargets(p, kind) {
      var a, b, placed;
      if (kind === "move" || kind === "lightning") { a = pickMove(p); return a ? [a] : null; }
      if (kind === "rival") { a = pickMove(p, { minFree: 2 }); return a ? [a] : null; }
      if (kind === "double") {
        a = pickMove(p);
        if (!a) return null;
        b = pickMove(p, { exclude: a.f, reserved: a.color });
        return b ? [a, b] : null;
      }
      placed = shuffle(g.placed(p), rng);
      if (kind === "air") return placed.length >= 2 ? [target(placed[0], g.colorOf(p, placed[0]), null, true)] : null;
      if (kind === "swap") {
        for (var i = 0; i < placed.length; i++)
          for (var j = i + 1; j < placed.length; j++) {
            a = placed[i]; b = placed[j];
            var ca = g.fingers[p][a].cell, cb = g.fingers[p][b].cell;
            if (g.cells[ca].color === g.cells[cb].color) continue;
            return [target(a, g.cells[cb].color, cb), target(b, g.cells[ca].color, ca)];
          }
        return null;
      }
      return null;
    }

    function pickCard(p) {
      if (g.forceCard) { // usado pelos testes
        var forced = g.forceCard, ft = buildTargets(p, forced);
        g.forceCard = null;
        if (ft) return { card: forced, targets: ft };
      }
      if (!useCards || lastCard || g.moves < 3 || rng() >= 0.25) return null;
      var opts = ["lightning", "double"];
      if (mode === "tapete") opts.push("rival");
      if (g.placed(p).length >= 2) opts.push("swap", "air");
      shuffle(opts, rng);
      for (var i = 0; i < opts.length; i++) {
        var t = buildTargets(p, opts[i]);
        if (t) return { card: opts[i], targets: t };
      }
      return null;
    }

    /* Jogada de quem está na vez (tapete e solo). */
    g.nextTask = function () {
      var p = g.turn;
      var task = pickCard(p);
      if (!task) {
        var t = buildTargets(p, "move");
        if (!t) return null;
        task = { card: null, targets: t };
      }
      g.tasks = [null, null];
      g.tasks[p] = task;
      lastCard = !!task.card;
      lastFinger[p] = task.targets[0].f;
      return task;
    };

    /* Corrida: os dois recebem a mesma ordem ao mesmo tempo. */
    function raceMove(exclude, reserved) {
      var order = fingerOrder(0);
      for (var strict = 1; strict >= 0; strict--) {
        for (var i = 0; i < order.length; i++) {
          var f = order[i];
          if (f === exclude) continue;
          var colors = [];
          for (var c = 0; c < 4; c++) {
            if (strict && (c === g.colorOf(0, f) || c === g.colorOf(1, f))) continue;
            var need = 1 + (reserved === c ? 1 : 0);
            if (g.freeCells(0, c).length >= need && g.freeCells(1, c).length >= need) colors.push(c);
          }
          if (colors.length) return { f: f, color: colors[Math.floor(rng() * colors.length)] };
        }
      }
      return null;
    }
    g.raceTask = function () {
      var a = raceMove(), b = null;
      if (!a) return null;
      if (useCards && !lastCard && g.moves >= 3 && rng() < 0.18) b = raceMove(a.f, a.color);
      var card = b ? "double" : null;
      var list = b ? [a, b] : [a];
      g.tasks = [0, 1].map(function () {
        return { card: card, targets: list.map(function (m) { return target(m.f, m.color); }) };
      });
      lastCard = !!card;
      lastFinger[0] = lastFinger[1] = a.f;
      return g.tasks[0];
    };

    /* ---------- toques ---------- */
    g.targetAt = function (p, c) {
      var task = g.tasks[p];
      if (!task || g.owner(c) || !g.allowed(p, c)) return -1;
      for (var i = 0; i < task.targets.length; i++) {
        var t = task.targets[i];
        if (t.done || t.air || g.fingers[p][t.f].cell !== -1 || t.from === c) continue;
        if (t.cell !== null ? t.cell === c : g.cells[c].color === t.color) return i;
      }
      return -1;
    };
    g.isDone = function (p) {
      var task = g.tasks[p];
      return !!task && task.targets.every(function (t) { return t.done; });
    };
    g.place = function (p, c, id) {
      var i = g.targetAt(p, c);
      if (i < 0) return null;
      var t = g.tasks[p].targets[i];
      g.fingers[p][t.f] = { cell: c, id: id, ghost: false };
      t.done = true;
      return { f: t.f, done: g.isDone(p) };
    };
    /* Dedo saiu da tela (ou escorregou). "lift" = podia sair; "foul" = falta. */
    g.release = function (id) {
      var o = g.byId(id);
      if (!o) return null;
      var task = g.tasks[o.p], t = null;
      if (task) t = task.targets.filter(function (x) { return x.f === o.f && !x.done; })[0] || null;
      if (t) t.from = g.fingers[o.p][o.f].cell; // tem que sair daqui para outro círculo
      g.clearFinger(o.p, o.f);
      if (!t) return { type: "foul", p: o.p, f: o.f };
      if (t.air) t.done = true;
      return { type: "lift", p: o.p, f: o.f, air: t.air, done: g.isDone(o.p) };
    };
    g.clearFinger = function (p, f) { g.fingers[p][f] = { cell: -1, id: null, ghost: false }; };

    /* Carta "rival escolhe": fixa o círculo de destino. */
    g.choose = function (c) {
      var task = g.tasks[g.turn];
      if (!task) return false;
      var t = task.targets[0];
      if (g.owner(c) || !g.allowed(g.turn, c) || g.cells[c].color !== t.color) return false;
      t.cell = c;
      return true;
    };

    g.endTurn = function () {
      g.moves++;
      g.tasks = [null, null];
      if (mode === "tapete") g.turn = 1 - g.turn;
    };

    /* Pausa / interrupção: o dedo fica "guardado" no círculo até voltar. */
    g.ghost = function (id) {
      var o = g.byId(id);
      if (!o) return null;
      var fg = g.fingers[o.p][o.f];
      fg.ghost = true; fg.id = null;
      return o;
    };
    g.reclaim = function (c, id) {
      var o = g.owner(c);
      if (!o || !o.ghost) return null;
      var fg = g.fingers[o.p][o.f];
      fg.ghost = false; fg.id = id;
      return { p: o.p, f: o.f };
    };
    g.ghosts = function () {
      var out = [];
      for (var p = 0; p < nPlayers; p++)
        for (var f = 0; f < nf; f++)
          if (g.fingers[p][f].ghost) out.push({ p: p, f: f, cell: g.fingers[p][f].cell });
      return out;
    };

    g.seconds = function () {
      var L = LEVELS[level], p = g.turn, task = g.tasks[p] || g.tasks[0];
      var k = task && task.card ? CARDS[task.card].time : 1;
      if (mode === "corrida") return L.race * k;
      return Math.max(2.2, Math.max(L.min, L.start - g.moves * L.step) * k);
    };

    g.reset(opt.starter);
    return g;
  }

  /* Placar: no tapete é "melhor de N" rodadas; na corrida, quem chega aos pontos. */
  function createMatch(mode, goal) {
    var need = mode === "corrida" ? (goal || 10) : Math.ceil((goal || 3) / 2);
    var m = {
      score: [0, 0], need: need,
      point: function (p) { m.score[p]++; return m.winner(); },
      penalty: function (p) { m.score[p] = Math.max(0, m.score[p] - 1); },
      winner: function () { return m.score[0] >= need ? 0 : m.score[1] >= need ? 1 : -1; }
    };
    return m;
  }

  return {
    COLORS: COLORS, FINGERS: FINGERS, ABBR: ABBR, COLS: COLS, ROWS: ROWS,
    LEVELS: LEVELS, CARDS: CARDS, createGame: createGame, createMatch: createMatch
  };
});
