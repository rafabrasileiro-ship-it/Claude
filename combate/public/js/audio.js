// Sons e música originais, sintetizados na hora (Web Audio): nenhum arquivo.
window.Sound = (function () {
  'use strict';
  let ctx = null, out, mus, noiseBuf, on = true, music = false, timer = null, beat = 0, nextT = 0;
  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return ctx; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return null;
    ctx = new C(); const comp = ctx.createDynamicsCompressor(); comp.connect(ctx.destination);
    out = ctx.createGain(); out.gain.value = 0.8; out.connect(comp); mus = ctx.createGain(); mus.gain.value = 0.22; mus.connect(comp);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    if (music) startMusic(); return ctx;
  }
  function env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  function tone(f, t, d, o) { o = o || {}; const s = ctx.createOscillator(), g = ctx.createGain(); s.type = o.type || 'sine'; s.frequency.setValueAtTime(f, t); if (o.to) s.frequency.exponentialRampToValueAtTime(o.to, t + d); env(g, t, o.a || 0.005, o.v || 0.3, d);
    let n = s; if (o.lp) { const q = ctx.createBiquadFilter(); q.type = 'lowpass'; q.frequency.value = o.lp; s.connect(q); n = q; } n.connect(g); g.connect(o.dest || out); s.start(t); s.stop(t + d + 0.1); }
  function noise(t, d, o) { const s = ctx.createBufferSource(), g = ctx.createGain(), q = ctx.createBiquadFilter(); s.buffer = noiseBuf; s.loop = true; q.type = o.type || 'bandpass'; q.frequency.setValueAtTime(o.f, t); if (o.to) q.frequency.exponentialRampToValueAtTime(o.to, t + d); q.Q.value = o.q || 0.8; env(g, t, o.a || 0.002, o.v || 0.3, d); s.connect(q); q.connect(g); g.connect(o.dest || out); s.start(t, Math.random()); s.stop(t + d + 0.1); }
  const brass = (f, t, d, v, dest) => { for (const k of [1, 1.004]) tone(f * k, t, d, { type: 'sawtooth', v: v || 0.12, a: 0.03, lp: 1500 + f, dest }); };
  const hz = (n) => 440 * Math.pow(2, (n - 69) / 12);
  const FX = {
    tap: (t) => tone(620, t, 0.05, { type: 'triangle', v: 0.12 }),
    pick: (t) => { tone(300, t, 0.07, { type: 'triangle', v: 0.25, to: 520 }); },
    move: (t) => { noise(t, 0.05, { f: 900, v: 0.35 }); tone(170, t, 0.11, { v: 0.5, to: 90 }); },
    drop: (t) => { noise(t, 0.04, { f: 700, v: 0.25 }); tone(150, t, 0.09, { v: 0.4, to: 85 }); },
    run: (t) => { noise(t, 0.3, { f: 500, to: 1800, v: 0.18, a: 0.08 }); FX.move(t + 0.28); },
    reveal: (t) => { noise(t, 0.35, { f: 400, to: 2600, v: 0.14, a: 0.2 }); tone(220, t, 0.4, { type: 'triangle', v: 0.12, to: 440 }); },
    clash: (t) => { noise(t, 0.12, { f: 4200, v: 0.4, q: 2 }); for (const f of [1830, 2470, 3120, 4410]) tone(f, t, 0.35, { type: 'square', v: 0.035 }); tone(120, t, 0.16, { v: 0.5, to: 60 }); },
    boom: (t) => { noise(t, 1.1, { type: 'lowpass', f: 2600, to: 90, v: 1 }); tone(95, t, 0.8, { v: 0.9, to: 32 }); noise(t + 0.05, 0.5, { f: 1500, to: 300, v: 0.3 }); },
    defuse: (t) => { tone(2300, t, 0.03, { type: 'square', v: 0.1 }); noise(t + 0.06, 0.45, { type: 'highpass', f: 5000, v: 0.16 }); tone(660, t + 0.22, 0.1, { type: 'triangle', v: 0.2 }); tone(990, t + 0.32, 0.18, { type: 'triangle', v: 0.2 }); },
    turn: (t) => { brass(392, t, 0.12, 0.05); brass(523, t + 0.12, 0.2, 0.06); },
    emote: (t) => { tone(500, t, 0.09, { type: 'triangle', v: 0.25, to: 900 }); },
    error: (t) => tone(170, t, 0.14, { type: 'square', v: 0.07 }),
    win: (t) => { [[67, 0, 0.15], [67, 0.17, 0.15], [67, 0.34, 0.15], [72, 0.51, 0.45], [76, 0.98, 0.2], [74, 1.2, 0.2], [79, 1.42, 1.1]].forEach(([n, a, d]) => { brass(hz(n), t + a, d, 0.1); brass(hz(n - 12), t + a, d, 0.07); }); brass(hz(64), t + 1.42, 1.1, 0.06); for (let i = 0; i < 9; i++) drum(t + i * 0.16, i > 5 ? 0.3 : 0.18); },
    lose: (t) => [[60, 0, 0.4], [59, 0.45, 0.4], [55, 0.9, 0.4], [51, 1.35, 1.3]].forEach(([n, a, d]) => { brass(hz(n), t + a, d, 0.09); brass(hz(n - 12), t + a, d, 0.08); }),
    firework: (t) => { noise(t, 0.4, { f: 1200, to: 300, v: 0.12 }); },
    start: (t) => { for (let i = 0; i < 12; i++) drum(t + i * 0.055, 0.08 + i * 0.015); tone(75, t + 0.68, 0.4, { v: 0.6, to: 45 }); brass(hz(60), t + 0.7, 0.5, 0.07); brass(hz(67), t + 0.7, 0.5, 0.07); },
  };
  function drum(t, v, dest) { noise(t, 0.09, { f: 2600, v, q: 0.5, dest }); tone(190, t, 0.06, { v: v * 0.8, to: 120, dest }); }
  // marcha original em laço (menu)
  const MEL = [67, 0, 67, 69, 71, 0, 67, 0, 74, 0, 72, 71, 69, 0, 0, 0, 72, 0, 71, 69, 67, 0, 64, 0, 66, 0, 69, 0, 67, 0, 0, 0], BASS = [43, 50, 43, 50, 45, 50, 38, 50, 48, 43, 48, 40, 38, 45, 43, 43];
  function tick() { while (nextT < ctx.currentTime + 0.3) { const s = beat % 32, d = 0.27; if (MEL[s]) brass(hz(MEL[s]), nextT, d * 1.4, 0.16, mus); if (s % 2 === 0) tone(hz(BASS[s / 2]), nextT, d * 1.3, { type: 'triangle', v: 0.6, dest: mus }); drum(nextT, s % 4 === 0 ? 0.3 : 0.1, mus); if (s % 8 === 7) drum(nextT + d / 2, 0.16, mus); beat++; nextT += d; } }
  function startMusic() { if (timer || !ctx) return; nextT = ctx.currentTime + 0.1; beat = 0; timer = setInterval(tick, 100); }
  function stopMusic() { clearInterval(timer); timer = null; }
  for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => init(), { passive: true });
  document.addEventListener('visibilitychange', () => { if (ctx) { if (document.hidden) ctx.suspend(); else ctx.resume(); } });
  return {
    play(n, delay) { if (!on || !ctx || ctx.state !== 'running') return; try { FX[n](ctx.currentTime + (delay || 0) + 0.005); } catch (e) { /* som nunca derruba o jogo */ } },
    set(sfx) { on = sfx; }, setMusic(m) { music = m; if (m) startMusic(); else stopMusic(); },
  };
})();
