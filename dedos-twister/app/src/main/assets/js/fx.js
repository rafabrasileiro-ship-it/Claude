/* Som (sintetizado, sem arquivos), voz do juiz, vibração e partículas. */
window.FX = (function () {
  "use strict";
  var cfg = { sound: true, voice: true, vibrate: true };
  var AC = null, out = null;

  function unlock() {
    try {
      if (!AC) {
        AC = new (window.AudioContext || window.webkitAudioContext)();
        out = AC.createDynamicsCompressor();
        out.connect(AC.destination);
      }
      if (AC.state === "suspended") AC.resume();
    } catch (e) { AC = null; }
    return AC;
  }

  function tone(freq, dur, type, vol, delay, slideTo) {
    if (!cfg.sound || !unlock()) return;
    var t = AC.currentTime + (delay || 0), o = AC.createOscillator(), g = AC.createGain();
    o.type = type || "sine";
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.15, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(out);
    o.start(t); o.stop(t + dur + 0.03);
  }

  var sfx = {
    tick: function () { tone(1500, 0.03, "square", 0.05); },
    pop: function () { tone(320, 0.09, "sine", 0.3, 0, 720); },
    lift: function () { tone(620, 0.08, "sine", 0.16, 0, 300); },
    ok: function () { tone(784, 0.11, "triangle", 0.22); tone(1175, 0.16, "triangle", 0.22, 0.08); },
    card: function () { [392, 523, 659, 880].forEach(function (f, i) { tone(f, 0.14, "square", 0.1, i * 0.07); }); },
    count: function () { tone(440, 0.14, "triangle", 0.25); },
    go: function () { tone(880, 0.3, "triangle", 0.28); tone(1320, 0.3, "triangle", 0.16, 0.02); },
    urgent: function () { tone(988, 0.06, "square", 0.08); },
    warn: function () { tone(220, 0.16, "square", 0.14, 0, 170); },
    foul: function () { tone(180, 0.4, "sawtooth", 0.25, 0, 90); tone(120, 0.5, "sawtooth", 0.25, 0.14, 60); },
    win: function () {
      [523, 659, 784, 1047, 784, 1047].forEach(function (f, i) { tone(f, 0.22, "triangle", 0.25, i * 0.11); });
    },
    badge: function () { [1047, 1319, 1568].forEach(function (f, i) { tone(f, 0.18, "sine", 0.2, i * 0.08); }); }
  };

  /* Voz: no celular usa o Android (ver MainActivity); no navegador, a voz do sistema. */
  var said = [];
  function say(text) {
    said.push(text);
    if (said.length > 60) said.shift();
    if (!cfg.voice) return;
    try {
      if (window.AndroidVoice) { window.AndroidVoice.speak(text); return; }
      if (window.speechSynthesis) {
        window.speechSynthesis.cancel();
        var u = new SpeechSynthesisUtterance(text);
        u.lang = "pt-BR"; u.rate = 1.15;
        window.speechSynthesis.speak(u);
      }
    } catch (e) { /* sem voz: o texto na tela basta */ }
  }
  function hush() {
    try {
      if (window.AndroidVoice) window.AndroidVoice.stop();
      else if (window.speechSynthesis) window.speechSynthesis.cancel();
    } catch (e) { /* nada */ }
  }
  function hasVoice() {
    try {
      if (window.AndroidVoice) return !!window.AndroidVoice.isReady();
      return !!window.speechSynthesis;
    } catch (e) { return false; }
  }

  function vib(p) {
    if (!cfg.vibrate) return;
    try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) { /* nada */ }
  }

  /* ---------- partículas ---------- */
  var cv = null, ctx = null, parts = [], raf = 0, dpr = 1, last = 0;
  var PARTY = ["#ea3b35", "#ffd21f", "#1f86f0", "#2fb457", "#ff5fa8", "#29d3ff", "#ffffff"];

  function canvas(el) { cv = el; ctx = el.getContext("2d"); size(); window.addEventListener("resize", size); }
  function size() {
    if (!cv) return;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(window.innerWidth * dpr);
    cv.height = Math.round(window.innerHeight * dpr);
  }
  function run() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(step); } }
  function step(now) {
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    for (var i = parts.length - 1; i >= 0; i--) {
      var p = parts[i];
      p.life -= dt;
      if (p.life <= 0 || p.y > window.innerHeight + 40) { parts.splice(i, 1); continue; }
      p.vy += p.g * dt; p.vx *= p.drag; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
      ctx.save();
      ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      ctx.globalAlpha = Math.min(1, p.life * 2.5);
      ctx.fillStyle = p.color;
      if (p.round) { ctx.beginPath(); ctx.arc(0, 0, p.s / 2, 0, 6.283); ctx.fill(); }
      else ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
      ctx.restore();
    }
    if (parts.length) raf = requestAnimationFrame(step);
    else { raf = 0; ctx.clearRect(0, 0, cv.width, cv.height); }
  }
  function burst(x, y, color, n, radius) {
    if (!ctx) return;
    for (var i = 0; i < (n || 18); i++) {
      var a = Math.random() * 6.283, v = 90 + Math.random() * 190, r0 = (radius || 0) * 0.8;
      parts.push({
        x: x + Math.cos(a) * r0, y: y + Math.sin(a) * r0, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
        g: 120, drag: 0.95, life: 0.35 + Math.random() * 0.35, s: 5 + Math.random() * 7,
        color: Math.random() < 0.3 ? "#ffffff" : color, round: true, rot: 0, vr: 0
      });
    }
    run();
  }
  function confetti(n) {
    if (!ctx) return;
    for (var i = 0; i < (n || 170); i++) {
      parts.push({
        x: Math.random() * window.innerWidth, y: -20 - Math.random() * window.innerHeight * 0.6,
        vx: -60 + Math.random() * 120, vy: 80 + Math.random() * 180, g: 110, drag: 0.995,
        life: 3 + Math.random() * 2, s: 8 + Math.random() * 9,
        color: PARTY[i % PARTY.length], round: i % 5 === 0,
        rot: Math.random() * 6, vr: -8 + Math.random() * 16
      });
    }
    run();
  }
  function clear() { parts.length = 0; }

  return {
    cfg: cfg, unlock: unlock, sfx: sfx, say: say, hush: hush, hasVoice: hasVoice, said: said,
    vib: vib, canvas: canvas, burst: burst, confetti: confetti, clear: clear
  };
})();
