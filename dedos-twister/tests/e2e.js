/* Teste de ponta a ponta no Chromium, com vários dedos ao mesmo tempo.
   Uso: node tests/e2e.js [pasta-para-capturas]   (precisa do Playwright instalado) */
"use strict";
const path = require("path");
const assert = require("node:assert/strict");
const { chromium } = require("playwright");

const PAGE = "file://" + path.resolve(__dirname, "../app/src/main/assets/index.html");
const SHOTS = process.argv[2] || null;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function phone(browser, width, height, scale) {
  const context = await browser.newContext({
    viewport: { width, height }, deviceScaleFactor: scale || 1, hasTouch: true, isMobile: true
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e.stack || e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(PAGE);
  const cdp = await context.newCDPSession(page);

  const active = new Map(); // dedos na tela
  const byCell = new Map(); // círculo -> dedo apoiado nele
  let serial = 1;
  const send = (type, points) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points });
  const t = {
    page, errors, context, active, byCell,
    async down(x, y) {
      const id = serial++;
      active.set(id, { id, x, y });
      await send("touchStart", [...active.values()]);
      return id;
    },
    async move(id, x, y) {
      active.set(id, { id, x, y });
      await send("touchMove", [...active.values()]);
    },
    async up(id) {
      const p = active.get(id);
      active.delete(id);
      for (const [c, f] of byCell) if (f === id) byCell.delete(c);
      await send("touchEnd", [p]);
    },
    async upAll() { for (const id of [...active.keys()]) await t.up(id); },
    async cancelAll() { active.clear(); byCell.clear(); await send("touchCancel", []); },
    async tap(selector) {
      const box = await page.locator(selector).first().boundingBox();
      assert.ok(box, "botão visível: " + selector);
      const id = await t.down(box.x + box.width / 2, box.y + box.height / 2);
      await sleep(30);
      await t.up(id);
      await sleep(60);
    },
    act: (name, arg) => t.tap('[data-act="' + name + '"]' + (arg !== undefined ? '[data-arg="' + arg + '"]' : "") + ":visible"),
    state: () => page.evaluate(() => window.DT.game.debug()),
    phase: () => page.evaluate(() => window.DT.game.phase),
    async until(phase, timeout) {
      const end = Date.now() + (timeout || 9000);
      for (;;) {
        const s = await t.phase();
        if ([].concat(phase).includes(s)) return s;
        if (Date.now() > end) throw new Error("esperava " + phase + ", parou em " + s);
        await sleep(40);
      }
    },
    async shot(name, opts) {
      if (SHOTS) await page.screenshot(Object.assign({ path: path.join(SHOTS, name + ".png") }, opts));
    },
    async prefs(patch) {
      await page.evaluate((p) => Object.assign(window.DT.prefs, p), patch);
    },
    /* põe um dedo num círculo e espera confirmar */
    async put(cell) {
      const s = await t.state();
      const id = await t.down(s.pos[cell].x, s.pos[cell].y);
      byCell.set(cell, id);
      await sleep(260);
      return id;
    },
    /* círculo livre que cumpre o alvo pedido */
    cellFor(s, p, target) {
      const used = new Set(s.fingers.flat().map((f) => f.cell));
      const k = s.cells.find((c) => !used.has(c.i) && (c.zone === null || c.zone === p) &&
        (target.cell !== null ? c.i === target.cell : c.color === target.color));
      assert.ok(k, "círculo livre para o alvo");
      return k.i;
    },
    /* cumpre a ordem do jogador p como um jogador honesto */
    async obey(p) {
      let s = await t.state();
      const task = s.tasks[p];
      for (const target of task.targets) {
        const fg = s.fingers[p][target.f];
        if (fg.cell >= 0) { await t.up(byCell.get(fg.cell)); await sleep(60); }
      }
      for (let n = 0; n < 2; n++) {
        s = await t.state();
        if (!s.tasks[p]) return; // jogada já encerrada
        const target = s.tasks[p].targets.find((x) => !x.done && !x.air);
        if (!target) return;
        await t.put(t.cellFor(s, p, target));
      }
    },
    /* uma jogada completa no tapete ou solo */
    async turn() {
      await t.until(["play", "choose"]);
      let s = await t.state();
      const p = s.turn;
      if (s.phase === "choose") {
        const target = s.tasks[p].targets[0];
        const cell = t.cellFor(s, p, target);
        const id = await t.down(s.pos[cell].x, s.pos[cell].y); // o rival escolhe
        await sleep(60);
        await t.up(id);
        await t.until("play");
      }
      await t.obey(p);
      await t.until(["between", "spin", "play", "choose"]);
      return p;
    }
  };
  return t;
}

const tests = [];
const test = (name, fn) => tests.push({ name, fn });

test("menu e preparação aparecem, com a versão pequena cabendo na tela", async (b) => {
  for (const [w, h] of [[360, 640], [412, 915]]) {
    const t = await phone(b, w, h, 2);
    await sleep(300);
    await t.shot("menu-" + w);
    const overflow = await t.page.evaluate(() => { const m = document.querySelector("#menu"); return m.scrollHeight - m.clientHeight; });
    assert.ok(overflow <= 0, "menu cabe sem rolar em " + w + "x" + h + " (sobrou " + overflow + ")");
    await t.act("mode", "tapete");
    await sleep(150);
    await t.shot("preparo-" + w);
    assert.equal(await t.page.locator("#setup input").count(), 2);
    assert.deepEqual(t.errors, []);
    await t.context.close();
  }
});

test("tapete embolado: 14 jogadas alternadas, falta, placar e campeão", async (b) => {
  const t = await phone(b, 412, 915, 2);
  await t.prefs({ cards: false, bestOf: 3, names: ["Ana", "Bia"] });
  await t.act("mode", "tapete");
  await t.act("go");
  await t.shot("contagem");
  await t.until("spin");
  await sleep(1100);
  await t.shot("roleta");
  await t.until("play");
  await sleep(450);
  await t.shot("jogada-1");
  let last = -1;
  for (let i = 0; i < 14; i++) {
    const p = await t.turn();
    assert.notEqual(p, last, "a vez alterna");
    last = p;
  }
  let s = await t.state();
  assert.deepEqual(s.score, [0, 0]);
  assert.ok(t.active.size >= 4, "vários dedos no tapete: " + t.active.size);
  await t.until("play");
  await sleep(500);
  await t.shot("tapete-cheio");

  // levantar um dedo que não foi pedido é falta de quem é o dono
  s = await t.state();
  const called = s.tasks[s.turn].targets[0].f;
  let victim = null;
  s.fingers.forEach((list, p) => list.forEach((f, i) => {
    if (f.cell >= 0 && !(p === s.turn && i === called) && !victim) victim = { p, cell: f.cell };
  }));
  await t.up(t.byCell.get(victim.cell));
  await t.until("roundover", 1500);
  await sleep(200);
  await t.shot("falta");
  await sleep(1700);
  await t.shot("resultado-rodada");
  s = await t.state();
  assert.equal(s.score[1 - victim.p], 1);

  // com dedos na tela o botão fica travado
  await t.act("next");
  assert.equal(await t.phase(), "roundover", "não avança com dedos na tela");
  await t.upAll();
  await sleep(900);
  await t.act("next");
  await t.until("countdown", 1500);

  // segunda rodada: o mesmo vencedor fecha a melhor de 3 (estouro de tempo do outro)
  await t.until("play");
  s = await t.state();
  const winner = 1 - victim.p;
  if (s.turn === winner) await t.turn();
  await t.until("play");
  await t.page.evaluate(() => window.DT.game.force((g) => { g.moves = 0; }));
  await t.until("roundover", 13000);
  await sleep(2100);
  await t.shot("campeao");
  s = await t.state();
  assert.equal(s.score[winner], 2);
  assert.ok(await t.page.locator('[data-act="rematch"]').isVisible());
  await t.upAll();
  await sleep(900);
  await t.act("prenda");
  await sleep(1700);
  await t.shot("prenda");
  assert.ok((await t.page.locator(".prenda.final").count()) === 1);
  await t.act("menu");
  assert.equal(await t.phase(), "idle");
  const said = await t.page.evaluate(() => window.DT.fx.said);
  assert.ok(said.some((x) => /venceu a partida/.test(x)), "o juiz anuncia o campeão");
  assert.ok(said.some((x) => / no (vermelho|azul|verde|amarelo)/.test(x)), "o juiz canta as jogadas");
  assert.deepEqual(t.errors, []);
  await t.context.close();
});

test("cartas surpresa: relâmpago, dobradinha, rival, troca e no ar", async (b) => {
  const t = await phone(b, 412, 915, 2);
  await t.prefs({ cards: false, level: "facil" });
  await t.act("mode", "tapete");
  await t.act("go");
  for (let i = 0; i < 6; i++) await t.turn();
  for (const card of ["lightning", "double", "rival", "swap", "air"]) {
    await t.until("between");
    await t.page.evaluate((c) => window.DT.game.force((g) => { g.forceCard = c; }), card);
    await t.until(["play", "choose"]);
    let s = await t.state();
    assert.equal(s.tasks[s.turn].card, card);
    await sleep(280);
    await t.shot("carta-" + card);
    await sleep(1000);
    await t.shot("carta-" + card + "-depois");
    await t.turn();
    s = await t.state();
    assert.notEqual(s.phase, "roundover", "carta " + card + " cumprida sem falta");
  }
  assert.deepEqual(t.errors, []);
  await t.context.close();
});

test("toque errado: esbarrão é perdoado, dedo apoiado vira falta", async (b) => {
  const t = await phone(b, 412, 915);
  await t.prefs({ cards: false });
  await t.act("mode", "tapete");
  await t.act("go");
  await t.until("play");
  const s = await t.state();
  const want = s.tasks[0].targets[0].color;
  const wrong = s.cells.find((c) => c.color !== want).i;
  let id = await t.down(s.pos[wrong].x, s.pos[wrong].y);
  await sleep(120);
  await t.up(id);
  await sleep(500);
  assert.equal(await t.phase(), "play", "esbarrão não é falta");
  id = await t.down(s.pos[wrong].x, s.pos[wrong].y);
  await t.until("roundover", 1500);
  assert.deepEqual((await t.state()).score, [0, 0]);
  await sleep(1600);
  assert.deepEqual((await t.state()).score, [0, 1]);
  assert.deepEqual(t.errors, []);
  await t.context.close();
});

test("pôr um dedo antes de levantar o pedido não vale, nem depois", async (b) => {
  const t = await phone(b, 412, 915);
  await t.prefs({ cards: false });
  await t.act("mode", "solo");
  await t.act("go");
  for (let i = 0; i < 8; i++) {
    await t.until("play");
    let s = await t.state();
    const want = s.tasks[0].targets[0];
    const held = s.fingers[0][want.f].cell;
    if (held < 0) { await t.turn(); continue; }
    const cell = t.cellFor(s, 0, want);
    const early = await t.down(s.pos[cell].x, s.pos[cell].y); // sem levantar antes
    await sleep(250);
    await t.up(t.byCell.get(held));
    await t.move(early, s.pos[cell].x + 2, s.pos[cell].y + 1);
    await sleep(300);
    s = await t.state();
    assert.equal(s.phase, "play");
    assert.equal(s.fingers[0][want.f].cell, -1, "o toque antecipado não conta");
    await t.up(early);
    await t.put(t.cellFor(await t.state(), 0, want));
    assert.equal((await t.state()).fingers[0][want.f].cell >= 0, true);
    assert.deepEqual(t.errors, []);
    await t.context.close();
    return;
  }
  throw new Error("nenhuma jogada pediu um dedo já apoiado");
});

test("toque que começa no painel e é arrastado continua sendo acompanhado", async (b) => {
  const t = await phone(b, 412, 915);
  await t.prefs({ cards: false });
  await t.act("mode", "solo");
  await t.act("go");
  await t.until("play");
  let s = await t.state();
  const goal = t.cellFor(s, 0, s.tasks[0].targets[0]);
  const box = await t.page.locator("#side0 .main").boundingBox();
  const id = await t.down(box.x + box.width / 2, box.y + box.height / 2); // em cima do texto
  await t.move(id, s.pos[goal].x, s.pos[goal].y);
  await sleep(300);
  assert.equal((await t.state()).moves, 1, "o dedo arrastado valeu");
  await t.until("play"); // o texto do painel já foi redesenhado
  s = await t.state();
  const f = s.tasks[0].targets[0].f;
  const held = s.fingers[0].findIndex((x) => x.cell === goal);
  await t.up(id);
  await sleep(150);
  s = await t.state();
  assert.equal(s.fingers[0][held].cell, -1, "o jogo percebeu que o dedo saiu");
  if (held !== f) assert.equal(s.phase, "roundover");
  assert.deepEqual(t.errors, []);
  await t.context.close();
});

test("insano: tocar fora de hora é falta na hora", async (b) => {
  const t = await phone(b, 412, 915);
  await t.prefs({ level: "insano" });
  await t.act("mode", "tapete");
  await t.act("go");
  await t.until("countdown");
  const s = await t.state();
  await t.down(s.pos[0].x, s.pos[0].y);
  await t.until("roundover", 1500);
  assert.deepEqual(t.errors, []);
  await t.context.close();
});

test("escorregar o dedo para fora do círculo é falta; o dedo pedido pode ser arrastado", async (b) => {
  const t = await phone(b, 412, 915);
  await t.prefs({ cards: false });
  await t.act("mode", "solo");
  await t.act("go");
  // começar fora de um círculo e arrastar até o certo conta
  await t.until("play");
  let s = await t.state();
  const goal = t.cellFor(s, 0, s.tasks[0].targets[0]);
  const id = await t.down(8, 4);
  await t.move(id, s.pos[goal].x, s.pos[goal].y);
  t.byCell.set(goal, id);
  await sleep(300);
  s = await t.state();
  assert.equal(s.moves, 1);
  // agora escorrega um dedo que deveria ficar parado
  let still = -1;
  for (let i = 0; i < 6 && still < 0; i++) {
    await t.until("play");
    s = await t.state();
    const called = s.tasks[0].targets[0].f;
    still = s.fingers[0].findIndex((x, f) => x.cell >= 0 && f !== called);
    if (still < 0) await t.turn();
  }
  assert.ok(still >= 0, "há um dedo parado para escorregar");
  const cell = s.fingers[0][still].cell;
  await t.move(t.byCell.get(cell), s.pos[cell].x + s.pos[cell].r * 2.4, s.pos[cell].y);
  await t.until("roundover", 1500);
  assert.deepEqual(t.errors, []);
  await t.context.close();
});

test("pausa com dedos na tela, recolocação e retomada; interrupção do sistema não é falta", async (b) => {
  const t = await phone(b, 412, 915, 2);
  await t.prefs({ cards: false });
  await t.act("mode", "tapete");
  await t.act("go");
  for (let i = 0; i < 5; i++) await t.turn();
  await t.until("play");
  const placed = (await t.state()).fingers.flat().filter((f) => f.cell >= 0).length;
  assert.ok(placed >= 3);

  await t.act("pause"); // um toque no botão enquanto os outros dedos seguram
  await t.until("paused", 1000);
  await t.shot("pausa");
  await t.upAll();
  assert.equal(await t.phase(), "paused", "soltar na pausa não é falta");
  await t.act("resume");
  await t.until("resume", 1000);
  await sleep(250);
  await t.shot("recolocar");
  let s = await t.state();
  const ghosts = s.fingers.flat().filter((f) => f.ghost).map((f) => f.cell);
  assert.equal(ghosts.length, placed);
  for (const cell of ghosts) await t.put(cell);
  await t.until("play", 5000);
  s = await t.state();
  assert.equal(s.fingers.flat().filter((f) => f.ghost).length, 0);
  assert.deepEqual(s.score, [0, 0]);

  // o sistema cancela os toques (notificação, gesto...)
  await t.cancelAll();
  await t.until("paused", 1000);
  assert.deepEqual((await t.state()).score, [0, 0]);
  await t.act("resume");
  s = await t.state();
  for (const cell of s.fingers.flat().filter((f) => f.ghost).map((f) => f.cell)) await t.put(cell);
  await t.until("play", 5000);
  await t.turn();

  // botão voltar do Android: pausa, depois continua
  await t.until("play");
  assert.equal(await t.page.evaluate(() => window.handleBack()), true);
  assert.equal(await t.phase(), "paused");
  assert.equal(await t.page.evaluate(() => window.handleBack()), true);
  assert.equal(await t.phase(), "resume");
  assert.deepEqual(t.errors, []);
  await t.context.close();
});

test("tapete separado: cada um só na sua metade", async (b) => {
  const t = await phone(b, 412, 915, 2);
  await t.prefs({ cards: false, split: true, layout: "mistas" });
  await t.act("mode", "tapete");
  await t.act("go");
  for (let i = 0; i < 6; i++) await t.turn();
  const s = await t.state();
  s.fingers.forEach((list, p) => list.forEach((f) => { if (f.cell >= 0) assert.equal(s.cells[f.cell].zone, p); }));
  await t.until("play");
  await sleep(500);
  await t.shot("separado");
  assert.deepEqual(t.errors, []);
  await t.context.close();
});

test("corrida: o mais rápido marca, falta tira ponto e há um campeão", async (b) => {
  const t = await phone(b, 412, 915, 2);
  await t.prefs({ cards: false, goal: 5 });
  await t.act("mode", "corrida");
  await t.act("go");
  await t.until("play");
  await sleep(450);
  await t.shot("corrida");
  await t.obey(0);
  let s = await t.state();
  assert.deepEqual(s.score, [1, 0]);
  await sleep(150);
  await t.shot("corrida-ponto");
  await t.obey(1);
  await t.until("between", 2000);
  // falta: levantar um dedo já cumprido
  await t.until("play");
  await t.obey(1);
  s = await t.state();
  assert.deepEqual(s.score, [1, 1]);
  const mine = s.tasks[1].targets[0].f;
  await t.up(t.byCell.get(s.fingers[1][mine].cell));
  await sleep(150);
  s = await t.state();
  assert.deepEqual(s.score, [1, 0]);
  assert.notEqual(s.phase, "roundover", "na corrida a falta não encerra");
  await t.obey(0);
  for (let i = 0; i < 6 && (await t.phase()) !== "roundover"; i++) {
    await t.until(["play", "roundover"]);
    if ((await t.phase()) === "roundover") break;
    await t.obey(0);
    if ((await t.phase()) === "play") await t.obey(1);
    await sleep(100);
  }
  await t.until("roundover", 3000);
  s = await t.state();
  assert.equal(s.score[0], 5);
  await sleep(600);
  await t.shot("corrida-fim");
  assert.deepEqual(t.errors, []);
  await t.context.close();
});

test("solo: recorde é salvo", async (b) => {
  const t = await phone(b, 360, 640, 2);
  await t.prefs({ cards: true, level: "facil", nf: 5 });
  await t.act("mode", "solo");
  await t.act("go");
  for (let i = 0; i < 12; i++) await t.turn();
  await t.until("play");
  await sleep(450);
  await t.shot("solo-360");
  await t.page.evaluate(() => window.DT.game.force((g) => { g.moves = 60; }));
  await t.turn();
  await t.until("roundover", 20000);
  await sleep(1800);
  await t.shot("solo-fim");
  const saved = await t.page.evaluate(() => JSON.parse(localStorage.getItem("dt2")));
  assert.equal(saved.best.facil, 13);
  assert.ok(saved.badges.primeiro);
  await t.upAll();
  await sleep(900);
  await t.act("rematch");
  await t.until("countdown", 1500);
  await t.act("pause");
  await t.until("paused", 1000);
  await t.act("menu");
  await t.act("records");
  await sleep(150);
  await t.shot("conquistas");
  assert.deepEqual(t.errors, []);
  await t.context.close();
});

test("no celular, o juiz fala pela voz do Android e o app pausado pausa o jogo", async (b) => {
  const t = await phone(b, 412, 915);
  await t.page.evaluate(() => {
    window.spoken = [];
    window.AndroidVoice = { speak: (x) => window.spoken.push(x), stop() {}, isReady: () => true };
  });
  await t.prefs({ cards: false });
  await t.act("mode", "tapete");
  await t.act("go");
  await t.until("play");
  const spoken = await t.page.evaluate(() => window.spoken);
  assert.ok(spoken.some((x) => /^Jogador 1: (polegar|indicador|médio) no (vermelho|azul|verde|amarelo)\.$/.test(x)), spoken.join(" | "));
  await t.page.evaluate(() => window.DT_pause()); // MainActivity.onPause
  assert.equal(await t.phase(), "paused");
  assert.deepEqual(t.errors, []);
  await t.context.close();
});

test("teste de toques conta os dedos e a preparação avisa", async (b) => {
  const t = await phone(b, 412, 915, 2);
  await t.act("touchtest");
  for (let i = 0; i < 5; i++) await t.down(60 + i * 70, 500 + (i % 2) * 90);
  await sleep(100);
  await t.shot("teste-toques");
  assert.equal(await t.page.locator("#tcount").textContent(), "5");
  await t.upAll();
  await t.act("menu");
  await t.act("mode", "tapete");
  assert.ok(await t.page.locator(".warnbox").isVisible(), "3 dedos x 2 jogadores > 5 toques");
  await t.act("menu");
  await t.act("rules");
  await sleep(150);
  await t.shot("regras");
  await t.act("menu");
  await t.act("settings");
  await sleep(150);
  await t.shot("ajustes");
  await t.act("toggle", "sound");
  assert.equal(await t.page.evaluate(() => window.DT.prefs.sound), false);
  assert.equal(await t.page.evaluate(() => window.handleBack()), true);
  assert.equal(await t.page.evaluate(() => window.handleBack()), false, "no menu, Voltar fecha o app");
  assert.deepEqual(t.errors, []);
  await t.context.close();
});

module.exports = { phone, sleep };

if (require.main === module) (async () => {
  const browser = await chromium.launch();
  let failed = 0;
  for (const { name, fn } of tests.filter((x) => !process.env.ONLY || x.name.includes(process.env.ONLY))) {
    const started = Date.now();
    try {
      await fn(browser);
      console.log("ok   " + name + "  (" + Math.round((Date.now() - started) / 1000) + "s)");
    } catch (e) {
      failed++;
      console.log("FAIL " + name + "\n     " + String(e.stack || e).split("\n").slice(0, 6).join("\n     "));
      for (const c of browser.contexts()) {
        for (const p of c.pages()) console.log("     estado:", await p.evaluate(() => window.DT.game.phase).catch(() => "?"));
        await c.close();
      }
    }
  }
  await browser.close();
  process.exit(failed ? 1 : 0);
})();
