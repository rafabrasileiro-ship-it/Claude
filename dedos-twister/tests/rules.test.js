"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const R = require("../app/src/main/assets/js/rules.js");

/* gerador com semente, para as partidas aleatórias serem repetíveis */
function seeded(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
let nextId = 1;
const freeTargetCell = (g, p) => g.cells.find((c) => g.targetAt(p, c.i) >= 0);

/* joga a vez corretamente, como um jogador honesto faria */
function playCorrectly(g, p) {
  const task = g.tasks[p];
  if (task.card === "rival") {
    const t = task.targets[0];
    assert.ok(g.choose(g.freeCells(p, t.color)[0].i), "rival consegue escolher");
  }
  // primeiro levanta os dedos pedidos que já estão no tapete
  for (const t of task.targets) {
    const fg = g.fingers[p][t.f];
    if (fg.cell >= 0) assert.equal(g.release(fg.id).type, "lift");
  }
  for (let n = 0; n < 2 && !g.isDone(p); n++) {
    const cell = freeTargetCell(g, p);
    assert.ok(cell, "existe círculo livre para " + JSON.stringify(task));
    assert.ok(g.place(p, cell.i, nextId++));
  }
  assert.ok(g.isDone(p), "jogada completa: " + JSON.stringify(task));
}

function checkBoard(g) {
  const used = new Set();
  g.fingers.forEach((list, p) => list.forEach((fg) => {
    if (fg.cell < 0) return;
    assert.ok(!used.has(fg.cell), "dois dedos no mesmo círculo");
    used.add(fg.cell);
    assert.ok(g.allowed(p, fg.cell), "dedo na metade do outro jogador");
  }));
}

test("tapete tem 24 círculos, 6 de cada cor, nas duas disposições", () => {
  for (const layout of ["colunas", "mistas"]) {
    const g = R.createGame({ layout, rng: seeded(1) });
    assert.equal(g.cells.length, 24);
    for (let c = 0; c < 4; c++) assert.equal(g.cells.filter((k) => k.color === c).length, 6);
  }
});

test("tapete separado dá metade para cada um, com as 4 cores", () => {
  for (const layout of ["colunas", "mistas"]) {
    const g = R.createGame({ split: true, layout, rng: seeded(2) });
    for (const z of [0, 1]) {
      const mine = g.cells.filter((k) => k.zone === z);
      assert.equal(mine.length, 12);
      for (let c = 0; c < 4; c++) assert.equal(mine.filter((k) => k.color === c).length, 3);
    }
    assert.equal(g.cells[0].zone, 1, "jogador 2 fica em cima");
    assert.equal(g.cells[23].zone, 0, "jogador 1 fica embaixo");
  }
});

test("colocar no círculo certo completa a jogada; no errado não conta", () => {
  const g = R.createGame({ rng: seeded(3) });
  const task = g.nextTask();
  const t = task.targets[0];
  const wrong = g.cells.find((c) => c.color !== t.color);
  assert.equal(g.place(0, wrong.i, 900), null);
  const right = g.cells.find((c) => c.color === t.color);
  assert.deepEqual(g.place(0, right.i, 901), { f: t.f, done: true });
});

test("levantar o dedo pedido é permitido; levantar outro é falta", () => {
  const g = R.createGame({ nf: 3, rng: seeded(4) });
  const cellOf = (color) => g.freeCells(0, color)[0].i;
  g.fingers[0][0] = { cell: cellOf(0), id: 10, ghost: false };
  g.fingers[0][1] = { cell: cellOf(1), id: 11, ghost: false };
  g.tasks = [{ card: null, targets: [{ f: 0, color: 2, cell: null, air: false, done: false }] }, null];
  assert.equal(g.release(11).type, "foul");
  assert.equal(g.release(10).type, "lift");
});

test("não dá para pôr o mesmo dedo em dois lugares: tem que levantar antes", () => {
  const g = R.createGame({ rng: seeded(5) });
  g.fingers[0][0] = { cell: g.freeCells(0, 0)[0].i, id: 20, ghost: false };
  g.tasks = [{ card: null, targets: [{ f: 0, color: 2, cell: null, air: false, done: false }] }, null];
  const dest = g.freeCells(0, 2)[0].i;
  assert.equal(g.targetAt(0, dest), -1);
  g.release(20);
  assert.equal(g.targetAt(0, dest), 0);
});

test("levantou o dedo: não vale pôr de volta no mesmo círculo", () => {
  const g = R.createGame({ mode: "corrida", rng: seeded(11) });
  const home = g.freeCells(0, 2)[0].i;
  g.fingers[0][0] = { cell: home, id: 25, ghost: false };
  g.tasks = [{ card: null, targets: [{ f: 0, color: 2, cell: null, air: false, done: false }] }, null];
  g.release(25);
  assert.equal(g.targetAt(0, home), -1);
  assert.equal(g.targetAt(0, g.freeCells(0, 2).find((c) => c.i !== home).i), 0);
});

test("carta NO AR termina quando o dedo sai da tela", () => {
  const g = R.createGame({ rng: seeded(6) });
  g.fingers[0][1] = { cell: 0, id: 30, ghost: false };
  g.tasks = [{ card: "air", targets: [{ f: 1, color: 0, cell: null, air: true, done: false }] }, null];
  const r = g.release(30);
  assert.equal(r.type, "lift");
  assert.equal(r.done, true);
});

test("TROCA-TROCA: cada dedo vai para o círculo do outro", () => {
  const g = R.createGame({ rng: seeded(7) });
  g.fingers[0][0] = { cell: 0, id: 40, ghost: false };
  g.fingers[0][1] = { cell: 1, id: 41, ghost: false };
  g.tasks = [{ card: "swap", targets: [
    { f: 0, color: 1, cell: 1, air: false, done: false },
    { f: 1, color: 0, cell: 0, air: false, done: false }
  ] }, null];
  assert.equal(g.release(40).type, "lift");
  assert.equal(g.release(41).type, "lift");
  assert.equal(g.place(0, 1, 42).done, false);
  assert.equal(g.place(0, 0, 43).done, true);
  assert.equal(g.fingers[0][0].cell, 1);
  assert.equal(g.fingers[0][1].cell, 0);
});

test("pausa: o dedo vira fantasma e é retomado no mesmo círculo", () => {
  const g = R.createGame({ rng: seeded(8) });
  g.fingers[1][2] = { cell: 9, id: 50, ghost: false };
  assert.deepEqual(g.ghost(50), { p: 1, f: 2 });
  assert.equal(g.ghosts().length, 1);
  assert.equal(g.reclaim(10, 51), null);
  assert.deepEqual(g.reclaim(9, 51), { p: 1, f: 2 });
  assert.equal(g.ghosts().length, 0);
});

test("placar: melhor de 3 no tapete, pontos na corrida", () => {
  const m = R.createMatch("tapete", 3);
  assert.equal(m.point(0), -1);
  assert.equal(m.point(1), -1);
  assert.equal(m.point(0), 0);
  const c = R.createMatch("corrida", 5);
  c.penalty(0);
  assert.equal(c.score[0], 0);
  for (let i = 0; i < 4; i++) assert.equal(c.point(1), -1);
  assert.equal(c.point(1), 1);
});

test("o tempo diminui a cada jogada e respeita o mínimo", () => {
  const g = R.createGame({ level: "normal", rng: seeded(9) });
  g.nextTask();
  assert.equal(g.seconds(), 10);
  g.moves = 100;
  assert.equal(g.seconds(), 4.5);
  g.tasks[0].card = "lightning";
  assert.ok(g.seconds() >= 2.2 && g.seconds() < 4.5);
});

test("milhares de partidas aleatórias: toda ordem sorteada é possível de cumprir", () => {
  const seenCards = new Set();
  let turns = 0;
  for (let seed = 1; seed <= 1500; seed++) {
    const rng = seeded(seed);
    const mode = ["tapete", "tapete", "solo"][seed % 3];
    const g = R.createGame({
      mode, rng, cards: true, split: seed % 2 === 0,
      layout: seed % 5 === 0 ? "mistas" : "colunas", nf: 2 + (seed % 4)
    });
    for (let i = 0; i < 60; i++) {
      const p = g.turn;
      const task = g.nextTask();
      assert.ok(task, "sempre há jogada (seed " + seed + ")");
      if (task.card) seenCards.add(task.card);
      if (task.card === "rival") assert.equal(g.mode, "tapete");
      playCorrectly(g, p);
      checkBoard(g);
      g.endTurn();
      turns++;
    }
  }
  assert.ok(turns >= 90000);
  assert.deepEqual([...seenCards].sort(), ["air", "double", "lightning", "rival", "swap"]);
});

test("milhares de corridas: a mesma ordem serve para os dois", () => {
  let doubles = 0;
  for (let seed = 1; seed <= 1000; seed++) {
    const g = R.createGame({ mode: "corrida", rng: seeded(seed), cards: true, nf: 2 + (seed % 4), layout: seed % 2 ? "mistas" : "colunas" });
    for (let i = 0; i < 40; i++) {
      assert.ok(g.raceTask(), "sempre há jogada");
      if (g.tasks[0].card === "double") doubles++;
      const brief = (p) => g.tasks[p].targets.map((t) => [t.f, t.color]);
      assert.deepEqual(brief(0), brief(1));
      playCorrectly(g, i % 2);
      playCorrectly(g, 1 - (i % 2));
      checkBoard(g);
      g.endTurn();
    }
  }
  assert.ok(doubles > 100);
});
