/* A partida: fases, toques, cronômetro e desenho do tapete.
   As regras ficam em rules.js; as telas de menu, em app.js. */
window.Game = (function () {
  "use strict";
  var R = window.Rules, FX = window.FX, W = window.Widgets;
  var HOLD = 180;   // ms apoiado para a jogada valer
  var WRONG = 380;  // ms num lugar errado para virar falta (nível normal)

  var S = null, E = null, wheel = null;
  var now = function () { return performance.now(); };

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; });
  }
  function init() {
    E = {
      root: document.getElementById("game"), mat: document.getElementById("mat"),
      cells: document.getElementById("cells"), midline: document.getElementById("midline"),
      wheel: document.getElementById("wheel"), banner: document.getElementById("banner"),
      sides: [document.getElementById("side0"), document.getElementById("side1")]
    };
    wheel = W.createWheel(E.wheel);
    var opt = { passive: false };
    E.root.addEventListener("touchstart", onTouch(down), opt);
    E.root.addEventListener("touchmove", onTouch(move), opt);
    E.root.addEventListener("touchend", onTouch(up), opt);
    E.root.addEventListener("touchcancel", onTouch(cancel), opt);
    window.addEventListener("resize", function () { setTimeout(layout, 60); });
  }

  /* ============ início ============ */
  function start(cfg, hooks) {
    stop();
    var g = R.createGame({
      mode: cfg.mode, nf: cfg.nf, split: cfg.split, layout: cfg.layout,
      level: cfg.level, cards: cfg.cards
    });
    S = {
      cfg: cfg, hooks: hooks, g: g,
      match: cfg.mode === "solo" ? null : R.createMatch(cfg.mode, cfg.goal),
      phase: "idle", from: null, timers: [], raf: 0, touches: new Map(),
      deadline: 0, total: 1, left: 0, shownAt: 0, lastSec: 0,
      starter: 0, loser: 0, moves: 0, fastest: 0,
      raceDone: [false, false], raceWinner: -1, okPlayer: 0, foulPlayer: -1,
      msg: ["", ""], msgId: [0, 0], cellEls: [], pos: [], panels: []
    };
    build();
    wheel.build(g.nf);
    E.root.className = "mode-" + g.mode + (g.split ? " split" : "");
    newRound(0);
  }

  function build() {
    var g = S.g;
    E.cells.innerHTML = "";
    S.cellEls = g.cells.map(function (c) {
      var d = document.createElement("div"), col = R.COLORS[c.color];
      d.className = "cell";
      d.style.setProperty("--c", col.c);
      d.style.setProperty("--cd", col.d);
      d.innerHTML = '<span class="sym">' + col.s + '</span><span class="pad"><b></b><i></i></span>';
      E.cells.appendChild(d);
      return d;
    });
    E.sides.forEach(function (side, p) {
      side.innerHTML = "";
      side.classList.toggle("hidden", p >= g.nPlayers);
      if (p >= g.nPlayers) return;
      side.style.setProperty("--pc", p === 0 ? "var(--p1)" : "var(--p2)");
      side.innerHTML =
        '<div class="panel">' +
        '<div class="phead"><span class="av"></span><span class="nm"></span><span class="pips"></span>' +
        '<button class="pbtn" data-act="pause" aria-label="Pausar"><i></i><i></i></button></div>' +
        '<div class="pbody"><div class="handbox' + (S.cfg.lefty[p] ? " lefty" : "") + '">' + W.handSVG() + "</div>" +
        '<div class="instr"></div></div>' +
        '<div class="bar"><i></i></div></div>';
      S.panels[p] = {
        side: side, av: side.querySelector(".av"), nm: side.querySelector(".nm"),
        pips: side.querySelector(".pips"), hand: side.querySelector(".hand"),
        instr: side.querySelector(".instr"), bar: side.querySelector(".bar i")
      };
      S.panels[p].av.textContent = S.cfg.avatars[p];
      S.panels[p].nm.textContent = S.cfg.names[p];
    });
  }

  function layout() {
    if (!S) return;
    var w = E.mat.clientWidth, h = E.mat.clientHeight;
    if (!w || !h) return;
    var gap = S.g.split ? 16 : 0;
    var cw = w / R.COLS, ch = (h - gap) / R.ROWS;
    var d = Math.floor(Math.min(cw, ch) * 0.88);
    var box = E.mat.getBoundingClientRect();
    S.g.cells.forEach(function (c, i) {
      var x = c.col * cw + cw / 2, y = c.row * ch + ch / 2 + (gap && c.row >= R.ROWS / 2 ? gap : 0);
      var el = S.cellEls[i];
      el.style.left = (x - d / 2) + "px";
      el.style.top = (y - d / 2) + "px";
      el.style.width = el.style.height = d + "px";
      S.pos[i] = { x: box.left + x, y: box.top + y, r: d / 2 };
    });
    E.mat.style.setProperty("--d", d + "px");
    E.midline.style.top = (ch * R.ROWS / 2 + gap / 2) + "px";
  }

  /* ============ fluxo ============ */
  function later(fn, ms) { var id = setTimeout(fn, ms); S.timers.push(id); return id; }
  function clearTimers() {
    if (!S) return;
    S.timers.forEach(clearTimeout);
    S.timers = [];
    cancelAnimationFrame(S.raf);
    wheel.stop();
  }

  function newRound(starter) {
    clearTimers();
    ignoreTouches();
    FX.hush(); FX.clear();
    S.g.reset(starter);
    S.starter = starter; S.moves = 0; S.fastest = 0; S.foulPlayer = -1;
    S.msg = ["", ""]; S.from = null;
    S.raceDone = [false, false]; S.raceWinner = -1;
    S.cellEls.forEach(function (el) { el.classList.remove("bad", "pop", "shake", "pending"); });
    hideWheel(); hideBanner();
    S.phase = "countdown";
    layout();
    render();
    FX.say("Preparar!");
    countdown(nextTurn);
  }

  function countdown(done) {
    var seq = ["3", "2", "1", "JÁ!"], i = 0;
    (function step() {
      if (i === seq.length) { hideBanner(); done(); return; }
      var two = S.g.nPlayers === 2;
      banner((two ? '<em class="up">' + seq[i] + "</em>" : "") + "<em>" + seq[i] + "</em>", "count", false);
      if (i === 3) FX.sfx.go(); else FX.sfx.count();
      i++;
      later(step, i === 4 ? 450 : 650);
    })();
  }

  function nextTurn() {
    var g = S.g, race = g.mode === "corrida";
    clearTimers();
    cancelPending();
    var task = race ? g.raceTask() : g.nextTask();
    if (!task) { newRound(S.starter); return; }
    S.phase = "spin";
    S.raceDone = [false, false]; S.raceWinner = -1; S.msg = ["", ""];
    hideBanner();
    render();
    drawBars(1, false);
    var flip = !race && g.turn === 1;
    showWheel(flip);
    var t = task.targets[0];
    wheel.spin(t.f, t.color, Math.max(600, 1150 - g.moves * 40), FX.sfx.tick, function () { reveal(task, flip); });
  }

  function reveal(task, flip) {
    var card = task.card;
    S.shownAt = now();
    S.lastSec = 0;
    if (card) {
      var info = R.CARDS[card];
      var turnedToReader = card === "rival" ? S.g.turn === 0 : flip;
      banner('<span class="ic">' + info.icon + "</span><b>" + info.name + "</b><small>" + info.hint + "</small>", "card", turnedToReader);
      FX.sfx.card(); FX.vib(40);
    } else FX.sfx.go();
    later(hideWheel, card ? 650 : 380);
    if (card) later(hideBanner, 1100);
    if (card === "rival") { startChoose(); FX.say(voiceLine()); return; }
    S.phase = "play";
    startClock(S.g.seconds() * 1000, card ? 900 : 150);
    FX.say(voiceLine());
    render();
  }

  function startClock(ms, grace) {
    S.total = ms;
    S.deadline = now() + ms + (grace || 0);
    cancelAnimationFrame(S.raf);
    S.raf = requestAnimationFrame(loop);
  }

  function loop() {
    if (!S || (S.phase !== "play" && S.phase !== "choose")) return;
    var left = S.deadline - now();
    drawBars(Math.max(0, Math.min(1, left / S.total)), true);
    if (left <= 0) {
      if (S.phase === "choose") { afterChoose(-1); return; }
      // um toque certo que chegou antes do fim ainda está sendo confirmado: espera
      if (!pendingBefore(S.deadline)) { timeUp(); return; }
    } else if (left < 3000 && S.phase === "play") {
      var sec = Math.ceil(left / 1000);
      if (sec !== S.lastSec) { S.lastSec = sec; FX.sfx.urgent(); FX.vib(15); }
    }
    S.raf = requestAnimationFrame(loop);
  }

  function timeUp() {
    if (S.g.mode === "corrida") {
      if (S.raceWinner < 0) { FX.sfx.warn(); S.msg = ["TEMPO!", "TEMPO!"]; }
      endRace();
    } else doFoul(S.g.turn, "estourou o tempo");
  }

  function startChoose() {
    S.phase = "choose";
    startClock(5000, 700);
    render();
  }
  function afterChoose(cell) {
    var g = S.g;
    cancelAnimationFrame(S.raf);
    hideBanner(); hideWheel();
    S.phase = "play";
    startClock(g.seconds() * 1000, 0);
    if (cell >= 0) {
      FX.sfx.card();
      var p = S.pos[cell];
      FX.burst(p.x, p.y, "#ffffff", 20, p.r);
    }
    FX.say(voiceLine());
    render();
  }

  function success() {
    var g = S.g, p = g.turn, task = g.tasks[p];
    cancelAnimationFrame(S.raf);
    cancelPending();
    var took = now() - S.shownAt;
    S.moves++;
    if (task.card !== "air" && task.card !== "rival" && (!S.fastest || took < S.fastest)) S.fastest = took;
    FX.sfx.ok(); FX.vib(25);
    S.hooks.onMove({ p: p, mode: g.mode, took: took, card: task.card, moves: S.moves, placed: g.placed(p).length });
    g.endTurn();
    S.okPlayer = p;
    S.phase = "between";
    render();
    later(nextTurn, 620);
  }

  function raceProgress(p) {
    var g = S.g, took = now() - S.shownAt;
    S.raceDone[p] = true;
    if (!S.fastest || took < S.fastest) S.fastest = took;
    S.hooks.onMove({ p: p, mode: g.mode, took: took, card: g.tasks[p].card, moves: S.moves + 1, placed: g.placed(p).length });
    if (S.raceWinner < 0) {
      S.raceWinner = p;
      FX.sfx.ok(); FX.vib(25);
      S.msg[p] = "PONTO!";
      if (S.match.point(p) >= 0) { matchEnd(p, ""); return; }
      S.deadline = Math.min(S.deadline, now() + 3000); // o outro tem um tempinho
    } else {
      FX.sfx.pop();
      S.msg[p] = "FEITO!";
    }
    render();
    if (S.raceDone[0] && S.raceDone[1]) endRace();
  }
  function endRace() {
    cancelAnimationFrame(S.raf);
    cancelPending();
    S.phase = "between";
    S.g.endTurn();
    S.moves++;
    render();
    later(nextTurn, 850);
  }

  /* ============ faltas e fim ============ */
  function flash(p, text, ms) {
    var id = ++S.msgId[p];
    S.msg[p] = text;
    renderPanel(p);
    setTimeout(function () {
      if (S && S.msgId[p] === id && S.msg[p] === text) { S.msg[p] = ""; renderPanel(p); }
    }, ms);
  }
  function shake(el) {
    el.classList.remove("shake");
    void el.offsetWidth;
    el.classList.add("shake");
  }

  function doFoul(p, why, cell) {
    if (!S || S.phase === "roundover" || S.phase === "paused" || S.phase === "resume" || S.phase === "idle") return;
    if (cell !== undefined && cell >= 0) S.cellEls[cell].classList.add("bad");
    if (S.g.mode === "corrida") {
      S.match.penalty(p);
      FX.sfx.foul(); FX.vib([80, 40, 80]);
      shake(S.panels[p].side);
      flash(p, why + " (−1)", 1600);
      var el = cell >= 0 ? S.cellEls[cell] : null;
      if (el) setTimeout(function () { el.classList.remove("bad"); }, 900);
      render();
      return;
    }
    clearTimers();
    cancelPending();
    hideWheel(); hideBanner();
    S.phase = "roundover";
    S.foulPlayer = p;
    S.loser = p;
    S.msg = ["", ""];
    FX.hush(); FX.sfx.foul(); FX.vib([120, 60, 220]);
    shake(S.panels[p].side);
    render();
    drawBars(0, false);
    banner("<b>FALTA!</b><small>" + esc(S.cfg.names[p] + " " + why) + "</small>", "foul", p === 1);
    later(function () { roundEnd(p, why); }, 1400);
  }

  function roundEnd(loser, why) {
    hideBanner();
    if (S.g.mode === "solo") {
      S.hooks.onSoloEnd({ moves: S.moves, why: why, fastest: S.fastest });
      return;
    }
    var winner = 1 - loser;
    if (S.match.point(winner) >= 0) { matchEnd(winner, why); return; }
    FX.sfx.win();
    FX.say(S.cfg.names[loser] + " " + why + ". Ponto para " + S.cfg.names[winner] + "!");
    S.hooks.onResult({
      type: "round", winner: winner, why: why, score: S.match.score.slice(),
      moves: S.moves, fastest: S.fastest
    });
  }

  function matchEnd(winner, why) {
    clearTimers();
    cancelPending();
    hideWheel(); hideBanner();
    S.phase = "roundover";
    S.foulPlayer = 1 - winner;
    S.loser = 1 - winner;
    render();
    FX.sfx.win(); FX.vib([40, 40, 40, 40, 140]); FX.confetti();
    FX.say(S.cfg.names[winner] + " venceu a partida!");
    S.hooks.onResult({
      type: "match", winner: winner, why: why, score: S.match.score.slice(),
      moves: S.moves, fastest: S.fastest
    });
  }

  /* próxima rodada: quem perdeu começa */
  function next() {
    if (S && S.phase === "roundover") newRound(S.loser);
  }

  /* ============ pausa ============ */
  function pause(reason) {
    if (!S || S.phase === "idle" || S.phase === "paused" || S.phase === "roundover") return false;
    if (S.phase !== "resume") {
      S.from = S.phase;
      S.left = Math.max(0, S.deadline - now());
    }
    clearTimers();
    cancelPending();
    hideWheel(); hideBanner();
    FX.hush();
    S.phase = "paused";
    render();
    S.hooks.onPause(reason || "");
    return true;
  }

  function resume() {
    if (!S || S.phase !== "paused") return;
    S.phase = "resume";
    layout();
    render();
    if (S.g.ghosts().length) askFingers(); else countdown(continueTurn);
  }
  function askFingers() {
    banner("<b>RECOLOQUEM<br>OS DEDOS</b>", "msg", false);
    later(hideBanner, 1100);
  }
  function continueTurn() {
    var from = S.from;
    S.from = null;
    if (from === "play") {
      S.phase = "play";
      var left = Math.max(S.left, 4000);
      S.total = Math.max(S.total, left);
      S.deadline = now() + left;
      S.shownAt = now() - (S.total - left);
      S.raf = requestAnimationFrame(loop);
      FX.say(voiceLine());
      render();
    } else if (from === "choose") {
      startChoose();
      FX.say(voiceLine());
    } else nextTurn();
  }

  function restartRound() {
    if (S) newRound(S.starter);
  }

  function stop() {
    if (!S) return;
    clearTimers();
    ignoreTouches();
    hideWheel(); hideBanner();
    FX.hush(); FX.clear();
    S = null;
  }

  /* ============ toques ============ */
  function onTouch(fn) {
    return function (e) {
      if (!S) return;
      if (e.target.closest && e.target.closest("[data-act]")) return; // botões: app.js
      if (e.cancelable) e.preventDefault();
      for (var i = 0; i < e.changedTouches.length; i++) if (S) fn(e.changedTouches[i]);
    };
  }
  function cellAt(x, y) {
    var best = -1, bd = 1e9;
    for (var i = 0; i < S.pos.length; i++) {
      var p = S.pos[i], d = Math.hypot(x - p.x, y - p.y);
      if (d <= p.r * 1.18 && d < bd) { bd = d; best = i; }
    }
    return best;
  }
  function playerOf(cell) {
    var g = S.g;
    return g.split ? g.cells[cell].zone : g.turn;
  }
  function pendingOn(cell) {
    var yes = false;
    S.touches.forEach(function (r) { if (r.state === "pending" && r.cell === cell) yes = true; });
    return yes;
  }
  function pendingBefore(t) {
    var yes = false;
    S.touches.forEach(function (r) { if (r.state === "pending" && r.t0 <= t) yes = true; });
    return yes;
  }
  function drop(rec) {
    clearTimeout(rec.timer);
    if (rec.state === "pending") S.cellEls[rec.cell].classList.remove("pending");
    rec.state = "loose";
  }
  function cancelPending() {
    S.touches.forEach(function (r) { if (r.state === "pending" || r.state === "wrong") drop(r); });
  }
  function ignoreTouches() {
    if (!S) return;
    S.touches.forEach(function (r) { drop(r); r.state = "ignored"; });
  }

  function down(t) {
    var rec = { id: t.identifier, x: t.clientX, y: t.clientY, state: "loose", cell: -1, p: 0, t0: now(), timer: 0 };
    S.touches.set(rec.id, rec);
    var hit = cellAt(rec.x, rec.y);
    if (hit < 0) return;
    if (S.phase === "resume") claim(rec, hit);
    else if (S.phase === "choose") choose(rec, hit);
    else if (S.phase === "play") tryPlace(rec, hit);
    else if ((S.phase === "countdown" || S.phase === "spin" || S.phase === "between") &&
             R.LEVELS[S.g.level].wrong === "foul" && !S.g.owner(hit)) {
      doFoul(playerOf(hit), S.phase === "countdown" ? "queimou a largada" : "tocou antes da hora", hit);
    }
  }

  function claim(rec, hit) {
    var o = S.g.reclaim(hit, rec.id);
    if (!o) return;
    rec.state = "held"; rec.cell = hit; rec.p = o.p;
    FX.sfx.pop(); FX.vib(20);
    render();
    if (!S.g.ghosts().length) { clearTimers(); countdown(continueTurn); }
  }

  function choose(rec, hit) {
    if (!S.g.choose(hit)) return;
    rec.state = "ignored";
    afterChoose(hit);
  }

  function tryPlace(rec, hit) {
    var g = S.g, p = playerOf(hit);
    if (pendingOn(hit)) return;
    var own = g.owner(hit);
    if (own) {
      if (!own.ghost) wrong(rec, hit, p, "tocou num círculo ocupado");
      return;
    }
    if (g.mode === "tapete" && g.split && p !== g.turn) { wrong(rec, hit, p, "tocou fora da vez"); return; }
    if (g.targetAt(p, hit) >= 0) {
      rec.state = "pending"; rec.cell = hit; rec.p = p; rec.t0 = now();
      S.cellEls[hit].classList.add("pending");
      rec.timer = setTimeout(function () { commit(rec); }, HOLD);
      return;
    }
    var task = g.tasks[p];
    if (!task) return;
    if (g.isDone(p)) { wrong(rec, hit, p, "pôs um dedo a mais"); return; }
    var blocked = task.targets.filter(function (x) {
      return !x.done && !x.air && g.fingers[p][x.f].cell !== -1 &&
        (x.cell !== null ? x.cell === hit : g.cells[hit].color === x.color);
    })[0];
    if (blocked) { // esse toque não vale nem depois: o dedo certo ainda está preso em outro círculo
      rec.state = "ignored";
      flash(p, "levante o " + R.FINGERS[blocked.f].toLowerCase() + " primeiro", 1300);
      return;
    }
    if (task.targets.every(function (x) { return x.done || x.air; })) { wrong(rec, hit, p, "pôs um dedo a mais"); return; }
    var right = task.targets.some(function (x) { return !x.done && x.color === g.cells[hit].color; });
    wrong(rec, hit, p, right ? "errou o círculo" : "errou a cor");
  }

  function wrong(rec, hit, p, why) {
    var rule = R.LEVELS[S.g.level].wrong;
    rec.state = "wrong"; rec.cell = hit; rec.p = p;
    if (rule === "foul") { doFoul(p, why, hit); return; }
    FX.sfx.warn(); FX.vib(30);
    shake(S.cellEls[hit]);
    flash(p, why + "!", 900);
    if (rule === "hold") rec.timer = setTimeout(function () {
      if (S && S.phase === "play" && rec.state === "wrong" && S.touches.get(rec.id) === rec) doFoul(p, why, hit);
    }, WRONG);
  }

  function commit(rec) {
    if (!S || rec.state !== "pending" || S.touches.get(rec.id) !== rec) return;
    var el = S.cellEls[rec.cell];
    el.classList.remove("pending");
    if (S.phase !== "play") { rec.state = "loose"; return; }
    var res = S.g.place(rec.p, rec.cell, rec.id);
    if (!res) { rec.state = "loose"; return; }
    rec.state = "held";
    var pos = S.pos[rec.cell];
    FX.burst(pos.x, pos.y, R.COLORS[S.g.cells[rec.cell].color].c, 14, pos.r);
    FX.sfx.pop(); FX.vib(20);
    el.classList.remove("pop");
    void el.offsetWidth;
    el.classList.add("pop");
    render();
    if (res.done) { if (S.g.mode === "corrida") raceProgress(rec.p); else success(); }
  }

  function move(t) {
    var rec = S.touches.get(t.identifier);
    if (!rec) return;
    rec.x = t.clientX; rec.y = t.clientY;
    var pos = rec.cell >= 0 ? S.pos[rec.cell] : null;
    var far = pos ? Math.hypot(rec.x - pos.x, rec.y - pos.y) / pos.r : 0;
    if (rec.state === "pending" || rec.state === "wrong") {
      if (far > 1.35) drop(rec);
    } else if (rec.state === "held") {
      if (far > 1.75) { rec.state = "loose"; releaseFinger(rec.id, "deixou escorregar", rec.cell); }
    } else if (rec.state === "loose" && S.phase === "play") {
      // arrastou o dedo pedido até o círculo certo
      var hit = cellAt(rec.x, rec.y);
      if (hit >= 0 && !pendingOn(hit)) {
        var p = playerOf(hit);
        if (S.g.targetAt(p, hit) >= 0 && (S.g.mode !== "tapete" || p === S.g.turn)) tryPlace(rec, hit);
      }
    }
  }

  function up(t) {
    var rec = S.touches.get(t.identifier);
    if (!rec) return;
    S.touches.delete(t.identifier);
    var state = rec.state;
    drop(rec);
    if (state === "held") releaseFinger(rec.id, "levantou", rec.cell);
  }

  /* o sistema cancelou o toque (notificação, gesto...): não é falta, pausa */
  function cancel(t) {
    var rec = S.touches.get(t.identifier);
    if (!rec) return;
    S.touches.delete(t.identifier);
    var state = rec.state;
    drop(rec);
    if (state !== "held" || !S.g.byId(rec.id)) return;
    S.g.ghost(rec.id);
    if (S.phase === "resume") { clearTimers(); askFingers(); render(); }
    else if (!pause("O celular interrompeu um toque, sem falta. Se repetir, use menos dedos.")) render();
  }

  function releaseFinger(id, how, cell) {
    var g = S.g, o = g.byId(id);
    if (!o) return;
    var ph = S.phase;
    if (ph === "paused" || ph === "resume") {
      g.ghost(id);
      if (ph === "resume") { clearTimers(); askFingers(); }
      render();
      return;
    }
    if (ph === "roundover") return;
    if (ph === "play" || ph === "choose") {
      var res = g.release(id);
      if (res.type === "lift") {
        FX.sfx.lift();
        render();
        if (res.done) { if (g.mode === "corrida") raceProgress(res.p); else success(); }
        return;
      }
    } else g.clearFinger(o.p, o.f);
    render();
    doFoul(o.p, how + " o " + R.FINGERS[o.f].toLowerCase(), cell);
  }

  /* ============ desenho ============ */
  function showWheel(flip) {
    E.wheel.className = "on" + (flip ? " flip" : "");
  }
  function hideWheel() { E.wheel.className = E.wheel.className.replace(/\bon\b/, "").trim(); }
  function banner(html, cls, flip) {
    E.banner.className = "";
    E.banner.innerHTML = "<div>" + html + "</div>";
    void E.banner.offsetWidth;
    E.banner.className = "on " + cls + (flip ? " flip" : "");
  }
  function hideBanner() { E.banner.className = ""; }

  function drawBars(frac, running) {
    var g = S.g;
    for (var p = 0; p < g.nPlayers; p++) {
      var mine = g.mode !== "tapete" || g.turn === p || S.phase === "choose";
      var bar = S.panels[p].bar;
      var show = mine && (running || frac > 0);
      bar.style.width = (show ? frac * 100 : 0) + "%";
      bar.style.background = S.phase === "choose" ? "#b98cff" : frac > 0.5 ? "#3ddc84" : frac > 0.25 ? "#ffb300" : "#ff4d4d";
    }
  }

  function render() {
    if (!S) return;
    renderCells();
    for (var p = 0; p < S.g.nPlayers; p++) renderPanel(p);
  }

  function renderCells() {
    var g = S.g, ph = S.phase, showing = ph === "play" || ph === "choose";
    g.cells.forEach(function (c, i) {
      var el = S.cellEls[i], own = g.owner(i);
      el.classList.toggle("occ", !!own && !own.ghost);
      el.classList.toggle("ghost", !!own && own.ghost);
      el.classList.toggle("p1", !!own && own.p === 1);
      if (own) {
        el.querySelector(".pad b").textContent = S.cfg.avatars[own.p];
        el.querySelector(".pad i").textContent = R.ABBR[own.f];
      }
      var hint = false, chosen = false;
      if (showing && !own) {
        for (var p = 0; p < g.nPlayers; p++) {
          var task = g.tasks[p];
          if (!task || !g.allowed(p, i)) continue;
          task.targets.forEach(function (t) {
            if (t.done || t.air) return;
            if (t.cell === i) chosen = true;
            else if (t.cell === null && c.color === t.color && S.cfg.hints) hint = true;
          });
        }
      } else if (showing && own) {
        // troca-troca: o destino ainda está ocupado pelo outro dedo
        var tk = g.tasks[own.p];
        if (tk && tk.card === "swap") tk.targets.forEach(function (t) { if (!t.done && t.cell === i) chosen = true; });
      }
      el.classList.toggle("hint", hint);
      el.classList.toggle("chosen", chosen);
      el.classList.toggle("dim", g.mode === "tapete" && g.split && (showing || ph === "spin") && c.zone !== g.turn);
    });
  }

  function word(c) {
    var col = R.COLORS[c];
    return '<span class="cword' + (col.n === "AMARELO" ? " dark" : "") + '" style="--c:' + col.c + '"><u>' + col.s + "</u>" + col.n + "</span>";
  }
  function view(verb, main, sub, cls) { return { verb: verb, main: main, sub: sub || "", cls: cls || "" }; }

  function instrFor(p) {
    var g = S.g, ph = S.phase, race = g.mode === "corrida", other = esc(S.cfg.names[1 - p] || "");
    var mine = race || g.nPlayers === 1 || g.turn === p;
    if (S.msg[p]) return view("", esc(S.msg[p]), "", "msg" + (/PONTO|FEITO/.test(S.msg[p]) ? " good" : ""));
    if (ph === "countdown") return view("PREPARE-SE", "ATENÇÃO", "", "calm");
    if (ph === "paused") return view("", "PAUSA", "", "calm");
    if (ph === "resume") {
      var missing = g.ghosts().filter(function (x) { return x.p === p; }).length;
      return missing ? view("RECOLOQUE", "SEUS DEDOS", "faltam " + missing, "calm")
                     : view("", "PRONTO!", "segure", "calm");
    }
    if (ph === "roundover") return view("", S.foulPlayer === p ? "OPS!" : "PONTO SEU!", "", S.foulPlayer === p ? "msg" : "msg good");
    if (ph === "between") {
      if (race) return view("", "SEGURE!", "", "calm");
      if (p === S.okPlayer) return view("", "BOA!", "", "msg good");
      return view("", "SUA VEZ!", "", "calm");
    }
    if (ph === "spin") return mine ? view("GIRANDO A ROLETA", "• • •", "", "calm")
                                   : view("VEZ DE " + other, "SEGURE!", "", "calm");
    var task = g.tasks[p];
    if (!mine) {
      var theirs = g.tasks[g.turn];
      if (ph === "choose" && theirs)
        return view("VOCÊ ESCOLHE! TOQUE NUM", "CÍRCULO", word(theirs.targets[0].color), "pick");
      return view("VEZ DE " + other, "SEGURE!", "", "calm");
    }
    if (!task) return view("", "SEGURE!", "", "calm");
    var t = task.targets, a = t[0], F = R.FINGERS;
    var placed = g.fingers[p][a.f].cell >= 0;
    if (task.card === "double") {
      var rows = t.map(function (x) {
        return '<span class="row' + (x.done ? " done" : "") + '">' + F[x.f] + " " + word(x.color) + "</span>";
      }).join("");
      return view("DOIS DEDOS!", rows, "", "double");
    }
    if (task.card === "swap")
      return view("TROQUE OS DEDOS DE LUGAR", R.ABBR[a.f] + " ⇄ " + R.ABBR[t[1].f], F[a.f].toLowerCase() + " e " + F[t[1].f].toLowerCase());
    if (task.card === "air") return view("TIRE DO TAPETE", F[a.f], "✈ NO AR");
    if (a.done) return view("FEITO, SEGURE", F[a.f], word(a.color));
    if (task.card === "rival") {
      if (ph === "choose") return view(other + " ESCOLHE O CÍRCULO…", F[a.f], word(a.color), "calm");
      return view(placed ? "LEVANTE E VÁ AO MARCADO" : "APOIE NO MARCADO", F[a.f], word(a.color));
    }
    var same = placed && g.colorOf(p, a.f) === a.color;
    return view(same ? "MUDE DE CÍRCULO" : placed ? "LEVANTE E MOVA" : "APOIE O DEDO", F[a.f], word(a.color));
  }

  function renderPanel(p) {
    var g = S.g, ui = S.panels[p], ph = S.phase, i;
    var v = instrFor(p);
    var html = '<div class="verb">' + v.verb + '</div><div class="main">' + v.main + '</div><div class="sub">' + v.sub + "</div>";
    if (ui.instr._html !== html) { ui.instr.innerHTML = html; ui.instr._html = html; }
    ui.instr.className = "instr " + v.cls;

    var active = (ph === "play" || ph === "spin" || ph === "choose") && (g.mode !== "tapete" || g.turn === p);
    if (ph === "choose" && g.mode === "tapete") active = g.turn !== p;
    ui.side.classList.toggle("active", active);

    var pips = "";
    if (g.mode === "tapete") for (i = 0; i < S.match.need; i++) pips += '<i class="' + (i < S.match.score[p] ? "on" : "") + '"></i>';
    else if (g.mode === "corrida") pips = "<b>" + S.match.score[p] + "</b><small>/" + S.match.need + "</small>";
    else pips = "<b>" + S.moves + "</b><small>recorde " + Math.max(S.cfg.best, S.moves) + "</small>";
    if (ui.pips._html !== pips) { ui.pips.innerHTML = pips; ui.pips._html = pips; }

    var reveal = ph === "play" || ph === "choose" || ph === "resume" || ph === "paused";
    var states = [], task = g.tasks[p];
    for (var f = 0; f < 5; f++) {
      if (f >= g.nf) { states.push({ kind: "off" }); continue; }
      var cell = g.fingers[p][f].cell, tg = null;
      if (reveal && task) task.targets.forEach(function (x) { if (x.f === f && !x.done) tg = x; });
      if (tg) states.push({ kind: "target", color: tg.air ? "#ffffff" : R.COLORS[tg.color].c });
      else if (cell >= 0) states.push({ kind: "placed", color: R.COLORS[g.cells[cell].color].c });
      else states.push({ kind: "idle" });
    }
    W.paintHand(ui.hand, states);
  }

  /* ============ voz ============ */
  function voiceLine() {
    var g = S.g, race = g.mode === "corrida", p = race ? 0 : g.turn, task = g.tasks[p];
    if (!task) return "";
    var who = race || g.nPlayers === 1 ? "" : S.cfg.names[p] + ": ";
    var t = task.targets;
    var fg = function (x) { return R.FINGERS[x.f].toLowerCase(); };
    var cl = function (x) { return R.COLORS[x.color].n.toLowerCase(); };
    var pre = task.card ? R.CARDS[task.card].name.toLowerCase() + "! " : "";
    if (task.card === "rival" && S.phase === "choose")
      return "Rival escolhe! " + S.cfg.names[1 - p] + ", toque num círculo " + cl(t[0]) + ".";
    if (task.card === "rival") return who + fg(t[0]) + " no " + cl(t[0]) + " marcado.";
    if (task.card === "double") return pre + who + t.map(function (x) { return fg(x) + " no " + cl(x); }).join(" e ") + ".";
    if (task.card === "swap") return pre + who + "troque " + fg(t[0]) + " e " + fg(t[1]) + ".";
    if (task.card === "air") return pre + who + fg(t[0]) + " no ar!";
    return pre + who + fg(t[0]) + " no " + cl(t[0]) + ".";
  }

  /* para os testes automáticos */
  function debug() {
    if (!S) return null;
    var g = S.g;
    return {
      phase: S.phase, turn: g.turn, moves: S.moves, mode: g.mode, split: g.split,
      tasks: g.tasks, fingers: g.fingers, cells: g.cells, pos: S.pos,
      score: S.match ? S.match.score.slice() : null, total: S.total,
      left: S.deadline - now()
    };
  }
  function force(fn) { if (S) fn(S.g); if (S) render(); }

  return {
    init: init, start: start, stop: stop, next: next, pause: pause, resume: resume,
    restartRound: restartRound, layout: layout, debug: debug, force: force,
    get phase() { return S ? S.phase : "idle"; }
  };
})();
