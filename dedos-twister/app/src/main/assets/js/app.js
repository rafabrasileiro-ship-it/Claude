/* Telas, opções, recordes, conquistas, prendas e botões. */
(function () {
  "use strict";
  var R = window.Rules, FX = window.FX, Game = window.Game, W = window.Widgets;

  var AVATARS = ["🐙", "🦊", "🐸", "🦄", "🐵", "🐯", "🐼", "🐧", "🦖", "👽", "🤖", "😎"];
  var BADGES = [
    { id: "primeiro", icon: "🐣", name: "Primeiro nó", desc: "Terminar uma partida" },
    { id: "embolados", icon: "🥨", name: "Embolados", desc: "12 jogadas numa rodada no tapete compartilhado" },
    { id: "polvo", icon: "🐙", name: "Polvo", desc: "5 dedos seus no tapete ao mesmo tempo" },
    { id: "raio", icon: "⚡", name: "Mais rápido que raio", desc: "Cumprir uma jogada em menos de 0,8 s" },
    { id: "mandado", icon: "🎯", name: "Obediente", desc: "Ir aonde o rival mandou" },
    { id: "troca", icon: "🔁", name: "Troca-troca", desc: "Completar uma troca de dedos" },
    { id: "equilibrista", icon: "🤹", name: "Equilibrista", desc: "25 jogadas no solo" },
    { id: "mestre", icon: "🧙", name: "Mestre do nó", desc: "40 jogadas no solo" },
    { id: "varrida", icon: "🧹", name: "Varrida", desc: "Vencer a melhor de 3 ou 5 sem perder rodada" }
  ];
  var PRENDAS = [
    "Imite um animal até alguém adivinhar qual é",
    "Cante o refrão de uma música",
    "Faça a sua melhor careta por 10 segundos",
    "Elogie quem venceu por 15 segundos sem rir",
    "Dance por 10 segundos sem música",
    "Fale como robô até a próxima partida",
    "Conte uma piada (ruim vale em dobro)",
    "Faça 5 polichinelos",
    "Diga 3 vezes rápido: três pratos de trigo para três tigres",
    "Busque um copo d'água para quem venceu",
    "Imite alguém da sala até adivinharem",
    "Narre os próximos 20 segundos como locutor de futebol"
  ];
  var TITLES = { tapete: "TAPETE", corrida: "CORRIDA", solo: "SOLO" };

  var $ = function (s) { return document.querySelector(s); };
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; });
  }
  function num(n) { return n.toFixed(1).replace(".", ","); }

  /* ============ preferências ============ */
  var KEY = "dt2";
  var P = load();
  function load() {
    var def = {
      names: ["Jogador 1", "Jogador 2"], avatars: ["🐙", "🦊"], lefty: [false, false],
      nf: 3, level: "normal", split: false, layout: "colunas", cards: true, bestOf: 3, goal: 10,
      sound: true, voice: true, vibrate: true, hints: true, prendas: true, touchMax: 0,
      best: { facil: 0, normal: 0, insano: 0 }, longest: 0, fastest: 0, badges: {}
    };
    try {
      var saved = JSON.parse(localStorage.getItem(KEY));
      if (saved) for (var k in def) if (saved[k] !== undefined) def[k] = saved[k];
      if (!saved) { // opções da versão 1
        var nf = parseInt(localStorage.getItem("dt_nf"), 10);
        if (nf >= 2 && nf <= 5) def.nf = nf;
        if (localStorage.getItem("dt_snd") === "0") def.sound = false;
        def.best.normal = parseInt(localStorage.getItem("dt_best"), 10) || 0;
      }
    } catch (e) { /* sem armazenamento: segue com o padrão */ }
    return def;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(P)); } catch (e) { /* idem */ } }
  function applyFx() { FX.cfg.sound = P.sound; FX.cfg.voice = P.voice; FX.cfg.vibrate = P.vibrate; }

  /* ============ telas ============ */
  var SCREENS = ["menu", "setup", "rules", "records", "settings", "touchtest", "game"];
  var current = "menu", mode = "tapete", cfg = null, prendaTimer = 0, lockTimer = 0, touching = 0;

  function show(name) {
    current = name;
    SCREENS.forEach(function (s) { $("#" + s).classList.toggle("hidden", s !== name); });
    var el = $("#" + name);
    el.scrollTop = 0;
  }
  function hideOverlays() {
    clearInterval(prendaTimer); clearInterval(lockTimer);
    $("#result").classList.add("hidden");
    $("#pause").classList.add("hidden");
  }
  function toMenu() {
    hideOverlays();
    Game.stop();
    var done = BADGES.filter(function (b) { return P.badges[b.id]; }).length;
    $("#badgecount").textContent = done + "/" + BADGES.length;
    show("menu");
    announce();
  }

  function header(title) {
    return '<header class="top"><button class="back" data-act="menu" aria-label="Voltar">‹</button><h2>' + title + "</h2></header>";
  }

  /* ---------- preparação ---------- */
  function seg(label, key, list) {
    return '<div class="opt"><span>' + label + '</span><div class="seg">' + list.map(function (o) {
      return '<button data-act="opt" data-key="' + key + '" data-arg="' + o[0] + '" class="' +
        (String(P[key]) === String(o[0]) ? "on" : "") + '">' + o[1] + "</button>";
    }).join("") + "</div></div>";
  }

  function renderSetup() {
    var two = mode !== "solo", n = two ? 2 : 1, p;
    var intro = {
      tapete: "Um tapete só, um de cada lado do celular. Revezem as jogadas e não caiam!",
      corrida: "Cada um na sua metade. Os dois recebem a mesma ordem: o mais rápido marca.",
      solo: "Sozinho contra a roleta. Até onde a sua mão aguenta?"
    }[mode];
    var h = header(TITLES[mode]) + '<p class="intro">' + intro + "</p>";
    for (p = 0; p < n; p++) {
      h += '<div class="player p' + p + '">' +
        '<button class="avbtn" data-act="avatar" data-arg="' + p + '" aria-label="Trocar bicho">' + P.avatars[p] + "</button>" +
        '<label><small>' + (two ? (p === 0 ? "EMBAIXO" : "EM CIMA") : "SEU NOME") + "</small>" +
        '<input type="text" maxlength="12" data-name="' + p + '" value="' + esc(P.names[p]) + '" autocomplete="off" spellcheck="false"></label>' +
        '<button class="handbtn' + (P.lefty[p] ? " lefty" : "") + '" data-act="lefty" data-arg="' + p + '">' +
        W.handSVG() + "<small>" + (P.lefty[p] ? "CANHOTO" : "DESTRO") + "</small></button></div>";
    }
    h += seg("Dedos por jogador", "nf", [[2, "2"], [3, "3"], [4, "4"], [5, "5"]]);
    h += seg("Dificuldade", "level", [["facil", "FÁCIL"], ["normal", "NORMAL"], ["insano", "INSANO"]]);
    if (mode === "tapete") h += seg("Tapete", "split", [[false, "EMBOLADOS"], [true, "SEPARADOS"]]);
    h += seg("Cores", "layout", [["colunas", "EM FILAS"], ["mistas", "MISTURADAS"]]);
    if (mode === "tapete") h += seg("Partida", "bestOf", [[1, "1 RODADA"], [3, "MELHOR DE 3"], [5, "DE 5"]]);
    if (mode === "corrida") h += seg("Vence quem fizer", "goal", [[5, "5 PONTOS"], [10, "10"], [15, "15"]]);
    h += seg("Cartas surpresa", "cards", [[true, "SIM"], [false, "NÃO"]]);
    var need = P.nf * n;
    if (P.touchMax && need > P.touchMax) {
      h += '<p class="warnbox">São ' + need + " dedos, e no teste de toques o máximo registrado foi <b>" + P.touchMax + "</b>. " +
        "Se o celular não passar disso, use " + Math.max(1, Math.floor(P.touchMax / n)) + " dedos por jogador.</p>";
    } else if (!P.touchMax && need > 5) {
      h += '<p class="hintbox">São ' + need + " dedos na tela. Se o celular falhar, faça o <b>teste de toques</b> no menu.</p>";
    }
    h += '<div class="gobar"><button class="btn go" data-act="go">COMEÇAR!</button></div>';
    $("#setup").innerHTML = h;
  }

  function openSetup(m) {
    mode = m;
    renderSetup();
    show("setup");
  }

  function startMatch() {
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    hideOverlays();
    var names = [0, 1].map(function (p) { return String(P.names[p]).trim() || "Jogador " + (p + 1); });
    cfg = {
      mode: mode, nf: P.nf, split: P.split, layout: P.layout, level: P.level, cards: P.cards,
      goal: mode === "corrida" ? P.goal : P.bestOf,
      names: names, avatars: P.avatars.slice(), lefty: P.lefty.slice(), hints: P.hints,
      best: P.best[P.level] || 0
    };
    show("game");
    Game.start(cfg, hooks);
  }

  /* ---------- recordes e conquistas ---------- */
  function openRecords() {
    var h = header("CONQUISTAS") + '<div class="stats">' +
      "<div><b>" + P.best.facil + "</b><small>solo fácil</small></div>" +
      "<div><b>" + P.best.normal + "</b><small>solo normal</small></div>" +
      "<div><b>" + P.best.insano + "</b><small>solo insano</small></div>" +
      "<div><b>" + P.longest + "</b><small>rodada mais longa</small></div>" +
      "<div><b>" + (P.fastest ? num(P.fastest / 1000) + "s" : "–") + "</b><small>jogada mais rápida</small></div></div>";
    h += '<ul class="badges">' + BADGES.map(function (b) {
      var on = !!P.badges[b.id];
      return '<li class="' + (on ? "on" : "") + '"><span>' + (on ? b.icon : "🔒") + "</span><div><b>" + b.name + "</b><small>" + b.desc + "</small></div></li>";
    }).join("") + "</ul>";
    $("#records").innerHTML = h;
    show("records");
  }

  function badge(id) {
    if (P.badges[id]) return;
    var b = BADGES.filter(function (x) { return x.id === id; })[0];
    if (!b) return;
    P.badges[id] = 1;
    save();
    unseen.push(b);
  }
  /* as conquistas só aparecem no fim da rodada (ou no menu), sem tapar a jogada */
  var unseen = [];
  /* na tela de resultado elas entram no próprio quadro */
  function badgeChips() {
    var list = unseen.splice(0);
    if (!list.length) return "";
    setTimeout(function () { FX.sfx.badge(); }, 700);
    return '<div class="chips"><small>NOVA CONQUISTA</small>' + list.map(function (b) {
      return "<span>" + b.icon + " " + b.name + "</span>";
    }).join("") + "</div>";
  }
  function announce() {
    unseen.splice(0).forEach(function (b, i) {
      setTimeout(function () {
        var t = document.createElement("div");
        t.className = "toast";
        t.innerHTML = "<span>" + b.icon + "</span><div><small>CONQUISTA</small><b>" + b.name + "</b></div>";
        $("#toasts").appendChild(t);
        FX.sfx.badge();
        setTimeout(function () { t.remove(); }, 2600);
      }, 300 + i * 2700);
    });
  }

  /* ---------- ajustes ---------- */
  function openSettings() {
    var rows = [["sound", "Sons"], ["voice", "Voz do juiz"], ["vibrate", "Vibração"], ["hints", "Destacar círculos válidos"], ["prendas", "Prenda para quem perder"]];
    var h = header("AJUSTES") + rows.map(function (r) {
      return '<button class="toggle' + (P[r[0]] ? " on" : "") + '" data-act="toggle" data-arg="' + r[0] + '"><span>' + r[1] + "</span><i></i></button>";
    }).join("");
    h += '<button class="btn sec" data-act="voicetest">TESTAR VOZ</button>' +
      '<p class="intro">Sem voz? Nas configurações do Android, procure "Texto para fala" e instale a voz em português.</p>';
    $("#settings").innerHTML = h;
    show("settings");
  }

  /* ---------- teste de toques ---------- */
  var probe = new Map(), probeMax = 0;
  function openTouchTest() {
    probe.clear(); probeMax = 0;
    drawProbe();
    show("touchtest");
  }
  function drawProbe() {
    $("#tcount").textContent = probe.size;
    var best = Math.max(probeMax, 0);
    $("#tmax").innerHTML = best
      ? "Máximo agora: <b>" + best + "</b><br>2 jogadores: até <b>" + Math.min(5, Math.floor(best / 2)) + " dedos</b> cada"
      : "Coloquem o máximo de dedos juntos e segurem";
    var i = 0, html = "";
    probe.forEach(function (pt) {
      html += '<i style="left:' + pt.x + "px;top:" + pt.y + 'px">' + ++i + "</i>";
    });
    $("#tdots").innerHTML = html;
  }
  function probeEvent(e) {
    if (e.target.closest("[data-act]")) return;
    e.preventDefault();
    for (var i = 0; i < e.changedTouches.length; i++) {
      var t = e.changedTouches[i];
      if (e.type === "touchend" || e.type === "touchcancel") probe.delete(t.identifier);
      else probe.set(t.identifier, { x: t.clientX, y: t.clientY });
    }
    if (probe.size > probeMax) {
      probeMax = probe.size;
      FX.sfx.pop();
      // guarda o melhor resultado já visto: é o limite do aparelho
      if (probeMax >= 2 && probeMax > P.touchMax) { P.touchMax = probeMax; save(); }
    }
    drawProbe();
  }

  /* ============ resultado, pausa e ganchos da partida ============ */
  function lock() {
    var box = $("#result"), since = performance.now();
    box.classList.add("wait");
    clearInterval(lockTimer);
    lockTimer = setInterval(function () {
      var t = performance.now() - since;
      if ((t > 700 && touching === 0) || t > 6000) { box.classList.remove("wait"); clearInterval(lockTimer); }
    }, 100);
  }

  function statsLine(r) {
    var s = r.moves + (r.moves === 1 ? " jogada" : " jogadas");
    if (r.fastest) s += " · mais rápida " + num(r.fastest / 1000) + " s";
    return s;
  }

  function showResult(r) {
    var el = $("#result"), match = r.type === "match", names = cfg.names, av = cfg.avatars;
    var race = cfg.mode === "corrida";
    var reason = r.why ? names[1 - r.winner] + " " + r.why : race ? names[r.winner] + " chegou a " + r.score[r.winner] + " pontos" : "";
    function half(p) {
      var won = p === r.winner;
      var title = won ? (match ? "CAMPEÃO!" : "PONTO SEU!") : match ? "NÃO FOI DESTA VEZ" : "CAIU!";
      return '<div class="half ' + (p === 1 ? "flip " : "") + (won ? "win" : "lose") + '">' +
        '<div class="face">' + av[p] + (won && match ? '<span class="crown">👑</span>' : "") + "</div>" +
        '<div class="hd">' + title + '</div><div class="why">' + esc(reason) + "</div></div>";
    }
    var buttons = match
      ? '<button class="btn go" data-act="rematch">REVANCHE</button>' +
        (P.prendas ? '<button class="btn warm" data-act="prenda">SORTEAR PRENDA</button>' : "") +
        '<button class="btn sec" data-act="menu">MENU</button>'
      : '<button class="btn go" data-act="next">PRÓXIMA RODADA</button><button class="btn sec" data-act="menu">MENU</button>';
    el.innerHTML = half(1) +
      '<div class="mid"><div class="score"><span>' + av[0] + " " + esc(names[0]) + "</span><b>" + r.score[0] + " × " + r.score[1] + "</b><span>" + esc(names[1]) + " " + av[1] + "</span></div>" +
      '<div class="line">' + statsLine(r) + "</div>" + badgeChips() + '<div id="prendabox" data-loser="' + (1 - r.winner) + '"></div>' +
      '<div class="btns">' + buttons + '</div><div class="lift">Tirem os dedos da tela…</div></div>' +
      half(0);
    el.className = "overlay duo";
    lock();
  }

  function showSolo(r) {
    var record = r.moves > (P.best[cfg.level] || 0);
    if (record) { P.best[cfg.level] = r.moves; save(); }
    var el = $("#result");
    el.innerHTML = '<div class="half ' + (record ? "win" : "lose") + '"><div class="face">' + cfg.avatars[0] + (record ? '<span class="crown">👑</span>' : "") + "</div>" +
      '<div class="hd">' + (record ? "NOVO RECORDE!" : "FIM DE JOGO") + '</div><div class="why">Você ' + esc(r.why) + "</div>" +
      '<div class="count"><b>' + r.moves + "</b><small>" + (r.moves === 1 ? "jogada" : "jogadas") + " · recorde " + P.best[cfg.level] + "</small></div>" +
      '<div class="mid">' + badgeChips() + '<div class="btns"><button class="btn go" data-act="rematch">JOGAR DE NOVO</button><button class="btn sec" data-act="menu">MENU</button></div>' +
      '<div class="lift">Tire os dedos da tela…</div></div></div>';
    el.className = "overlay solo";
    if (record) { FX.sfx.win(); FX.confetti(120); FX.say("Novo recorde! " + r.moves + " jogadas."); }
    else FX.say("Fim de jogo. " + r.moves + " jogadas.");
    lock();
  }

  function drawPrenda() {
    var box = $("#prendabox");
    if (!box) return;
    var loser = +box.getAttribute("data-loser"), i = 0;
    var pick = PRENDAS[Math.floor(Math.random() * PRENDAS.length)];
    clearInterval(prendaTimer);
    prendaTimer = setInterval(function () {
      i++;
      var text = i < 14 ? PRENDAS[(i * 5) % PRENDAS.length] : pick;
      box.innerHTML = '<div class="prenda' + (i >= 14 ? " final" : "") + '"><small>PRENDA DE ' + esc(cfg.names[loser]) + "</small>" + text + "</div>";
      FX.sfx.tick();
      if (i >= 14) { clearInterval(prendaTimer); FX.sfx.card(); FX.say("Prenda para " + cfg.names[loser] + ": " + pick); }
    }, 90);
  }

  var hooks = {
    onMove: function (m) {
      if (m.card !== "air") {
        if (m.took < 800) badge("raio");
        if (!m.card && (!P.fastest || m.took < P.fastest)) P.fastest = Math.round(m.took);
      }
      if (m.placed >= 5) badge("polvo");
      if (m.card === "rival") badge("mandado");
      if (m.card === "swap") badge("troca");
      if (m.mode === "tapete" && !cfg.split && m.moves >= 12) badge("embolados");
      if (m.mode === "solo" && m.moves >= 25) badge("equilibrista");
      if (m.mode === "solo" && m.moves >= 40) badge("mestre");
      if (m.mode !== "corrida" && m.moves > P.longest) P.longest = m.moves;
      save();
    },
    onSoloEnd: function (r) { badge("primeiro"); showSolo(r); },
    onResult: function (r) {
      if (r.type === "match") {
        badge("primeiro");
        if (cfg.mode === "tapete" && cfg.goal > 1 && r.score[1 - r.winner] === 0) badge("varrida");
      }
      showResult(r);
    },
    onPause: function (reason) {
      var el = $("#pause");
      $("#preason").textContent = reason;
      el.classList.remove("hidden");
    }
  };

  /* ============ botões ============ */
  var ACT = {
    mode: function (b) { openSetup(b.dataset.arg); },
    menu: toMenu,
    rules: function () { show("rules"); },
    records: openRecords,
    settings: openSettings,
    touchtest: openTouchTest,
    avatar: function (b) {
      var p = +b.dataset.arg, i = AVATARS.indexOf(P.avatars[p]);
      do { i = (i + 1) % AVATARS.length; } while (AVATARS[i] === P.avatars[1 - p]);
      P.avatars[p] = AVATARS[i]; save(); renderSetup();
    },
    lefty: function (b) { var p = +b.dataset.arg; P.lefty[p] = !P.lefty[p]; save(); renderSetup(); },
    opt: function (b) {
      var k = b.dataset.key, v = b.dataset.arg;
      P[k] = v === "true" ? true : v === "false" ? false : /^\d+$/.test(v) ? +v : v;
      save();
      var y = $("#setup").scrollTop;
      renderSetup();
      $("#setup").scrollTop = y;
    },
    toggle: function (b) {
      var k = b.dataset.arg;
      P[k] = !P[k]; save(); applyFx();
      b.classList.toggle("on", P[k]);
      if (k === "sound" && P[k]) FX.sfx.ok();
    },
    voicetest: function () {
      FX.cfg.voice = true;
      FX.say("Jogador um, indicador no azul!");
      FX.cfg.voice = P.voice;
    },
    go: startMatch,
    rematch: startMatch,
    next: function () { hideOverlays(); Game.next(); },
    prenda: drawPrenda,
    pause: function () { Game.pause(""); },
    resume: function () { $("#pause").classList.add("hidden"); Game.resume(); },
    restart: function () { $("#pause").classList.add("hidden"); Game.restartRound(); }
  };

  function fire(b) {
    if (b.closest(".wait .btns")) return;
    var fn = ACT[b.dataset.act];
    if (!fn) return;
    FX.unlock();
    fn(b);
  }

  /* Toque próprio: o "click" do navegador não dispara quando já há dedos na tela. */
  var taps = new Map(), lastTap = 0;
  function count(e) { touching = e.touches.length; }
  document.addEventListener("touchstart", function (e) {
    count(e);
    for (var i = 0; i < e.changedTouches.length; i++) {
      var t = e.changedTouches[i], b = t.target.closest && t.target.closest("[data-act]");
      if (b) taps.set(t.identifier, { b: b, x: t.clientX, y: t.clientY });
    }
  }, { passive: true, capture: true });
  document.addEventListener("touchend", function (e) {
    count(e);
    for (var i = 0; i < e.changedTouches.length; i++) {
      var t = e.changedTouches[i], rec = taps.get(t.identifier);
      if (!rec) continue;
      taps.delete(t.identifier);
      if (e.cancelable) e.preventDefault();
      lastTap = performance.now();
      if (Math.hypot(t.clientX - rec.x, t.clientY - rec.y) < 22 && document.contains(rec.b)) fire(rec.b);
    }
  }, { passive: false, capture: true });
  document.addEventListener("touchcancel", function (e) {
    count(e);
    for (var i = 0; i < e.changedTouches.length; i++) taps.delete(e.changedTouches[i].identifier);
  }, { passive: true, capture: true });
  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-act]");
    if (b && performance.now() - lastTap > 700) fire(b);
  });
  document.addEventListener("input", function (e) {
    var p = e.target.getAttribute && e.target.getAttribute("data-name");
    if (p !== null && p !== undefined) { P.names[+p] = e.target.value; save(); }
  });
  document.addEventListener("contextmenu", function (e) { e.preventDefault(); });

  /* ============ Android ============ */
  window.handleBack = function () {
    if (!$("#pause").classList.contains("hidden")) { ACT.resume(); return true; }
    if (!$("#result").classList.contains("hidden")) { toMenu(); return true; }
    if (current === "game") { Game.pause(""); return true; }
    if (current !== "menu") { toMenu(); return true; }
    return false;
  };
  window.DT_pause = function () {
    probe.clear();
    if (current === "game") Game.pause("Jogo pausado.");
  };
  document.addEventListener("visibilitychange", function () { if (document.hidden) window.DT_pause(); });

  /* ============ início ============ */
  applyFx();
  FX.canvas($("#fx"));
  Game.init();
  ["touchstart", "touchmove", "touchend", "touchcancel"].forEach(function (n) {
    $("#touchtest").addEventListener(n, probeEvent, { passive: false });
  });
  toMenu();
  window.DT = { prefs: P, game: Game, rules: R, fx: FX };
})();
