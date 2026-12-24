'use strict';
/* Prólogo (GDD): a fuga pelo estacionamento subterrâneo de Bauru. Um trecho coberto no começo da 1ª fase — pilares, carros
   parados, lâmpadas piscando, zumbis e carrapatos entre as colunas — e uma cancela que o carro estoura para pegar a SP-300. */
const GARAGE = (() => {
  const LEN = 248, HALF = 8.6, CEIL = 5.2;
  const inside = (z) => !!G.garagem && z >= G.garagem.z0 && z < G.garagem.z1;
  function setup() {
    G.garagem = null;
    if (G.arena || S.stage !== 0 || S.mode === 'furia') return;
    const z = P.z;
    G.garagem = { z0: z - 30, z1: z + LEN, gate: z + LEN - 12, broke: false, out: false };
    G.banner = { a: 'ESTACIONAMENTO SUBTERRÂNEO — BAURU (SP)', b: 'Faróis baixos entre as pilastras: estourem a cancela e peguem a SP-300', t: 6 };
    for (const [dz, x] of [[30, -3.5], [38, 2], [48, 4.5], [54, -5], [62, 0.5], [74, -2], [82, 5], [94, -4.5], [106, 3], [118, -0.5], [130, 5.5], [140, -5.5], [152, 1.5], [164, -3], [176, 4], [188, -1.5], [204, 2.5], [214, -4]]) spawn('andarilho', x, z + dz);
    for (const [dz, x] of [[68, -6], [144, 6], [196, -6]]) spawn('carrapato', x, z + dz);
    G.spawnZ = z + LEN + 30;   // a horda da estrada só começa do lado de fora
  }
  // chamado no Piloto e nos Artilheiros: sem chuva lá dentro e a cancela que voa
  function update() {
    const g = G.garagem; if (!g || g.out) return;
    if (P.z < g.z1 + 8) G.clima = 'limpo';   // a câmera ainda está sob a laje
    if (!g.broke && P.z + 2 >= g.gate) {
      g.broke = true; SFX.crash(); SFX.glass(); SFX.vibrate(60); G.shake = 1.8; G.flash = 0.45;
      for (let i = 0; i < 28; i++) G.fx.push({ x: G.W / 2 + rnd(-260, 260), y: G.H * rnd(0.45, 0.72), vx: rnd(-280, 280), vy: rnd(-340, -40), g: 650, life: rnd(0.5, 1.1), cor: Math.random() < 0.5 ? '#e8c020' : '#d8d4c8', s: rnd(5, 12) });
      if (!G.netClient) say('A CANCELA FOI PELOS ARES! SP-300 — Rodovia Marechal Rondon, rumo ao Norte!', 'sys', 4);
    }
    if (P.z >= g.z1 + 6) { g.out = true; if (!G.netClient) say(G.st.intro, 'radio', 7); }
  }

  /* ---------- 3D ---------- */
  let segM = null, gateM = null, portalM = null;
  function meshes() {
    if (segM) return;
    const A = V3D.A, mk = (f) => { const b = new GL3.Builder(); b.mat = 0; f(b); return b.mesh(); };
    const box = (b, x0, x1, y0, y1, z0, z1, uv) => K3.box(b, Math.min(x0, x1), Math.max(x0, x1), y0, y1, z0, z1, uv);
    segM = mk((b) => {   // 8 m: paredes, teto com viga, pilares com pintura zebrada e a calha da lâmpada
      for (const s of [-1, 1]) {
        box(b, s * HALF, s * (HALF + 0.3), 0, CEIL, 0, 8, A.CONC);
        box(b, s * (HALF - 0.85), s * (HALF - 0.2), 0, CEIL, 0, 0.7, A.CONC);
        box(b, s * (HALF - 0.87), s * (HALF - 0.18), 0, 1.15, -0.02, 0.72, A.HAZ);
        box(b, s * (HALF - 0.12), s * HALF, 0.9, 1.15, 0.7, 8, A.HAZ);
      }
      const laje = { side: A.CONC, bottom: A.CONC, top: null };   // vista por baixo (a caixa só faz o fundo se pedido)
      box(b, -HALF, HALF, CEIL, CEIL + 0.3, 0, 8, laje);
      box(b, -HALF, HALF, CEIL - 0.4, CEIL, 0, 0.4, laje);
      box(b, -0.14, 0.14, CEIL - 0.08, CEIL, 2.6, 5.4, { side: A.METAL, bottom: A.WHITE, top: null });
    });
    gateM = mk((b) => {   // cancela: dois braços zebrados e os postes
      for (const s of [-1, 1]) { box(b, s * 6.7, s * 7.3, 0, 1.3, -0.3, 0.3, A.METAL); box(b, s * 0.06, s * 6.9, 0.98, 1.2, -0.07, 0.07, A.HAZ); }
    });
    portalM = mk((b) => {   // boca da garagem: pilares grossos e a verga
      for (const s of [-1, 1]) box(b, s * (HALF - 1.2), s * (HALF + 0.8), 0, CEIL + 1.4, 0, 1.2, A.CONC);
      box(b, -HALF - 0.8, HALF + 0.8, CEIL - 0.3, CEIL + 1.4, 0, 1.2, { side: A.CONC, front: A.CONC, back: A.CONC, bottom: A.CONC, top: null });
      box(b, -HALF + 1.2, HALF - 1.2, CEIL - 0.3, CEIL + 0.15, -0.03, 0, A.HAZ);
    });
  }
  const MT = GL3.M4.make();
  function draw3d(R, v, base, off, N, X, ctx) {
    const g = G.garagem; if (!g || typeof V3D === 'undefined' || v.camZ > g.z1 + 4) return;
    meshes();
    const T = V3D.tex(), fs = ctx.fs, dir = v.dir, y = ctx.y0;
    const at = (wz) => { const dz = dir * (wz - v.camZ); const n = Math.max(0, Math.min(N, dz / SEG + off)), n0 = n | 0, t = n - n0; return { dz, x: fs * (X[n0] + (X[n0 + 1] - X[n0]) * t - v.camX) }; };
    const place = (x, z) => GL3.M4.place(MT, x, y, z, 0, dir, 1, 1);
    for (let i = Math.floor(g.z0 / SEG); i * SEG < g.z1; i++) {
      const wz = i * SEG, a = at(wz); if (a.dz < -10 || a.dz > 190) continue;
      R.model(segM, T, place(a.x, a.dz), { spec: 0.05 });
      // lâmpada fluorescente (algumas piscando) e a poça de luz no chão
      const on = DRAW.hash(i * 7 + ((G.t * 8) | 0)) > (i % 3 === 0 ? 0.35 : 0.04), cz = a.dz + dir * 4;
      if (cz > 0.8) { R.glow(a.x, y + CEIL - 0.14, cz, on ? 1.5 : 0.6, 0.22, 0.85, 0.95, 1, on ? 0.8 : 0.12); if (on) R.glow(a.x, y + 0.12, cz, 3.2, 0.16, 0.6, 0.75, 0.85, 0.22); }
      // carros parados junto às paredes (ferro velho coberto de poeira)
      const h = DRAW.hash(i * 13.7);
      if (h > 0.42 && a.dz > -2) {
        const side = h > 0.72 ? 1 : -1, md = V3D.enemyModel('carcaca'), px = a.x + fs * side * (HALF - 1.45), pz = a.dz + dir * 4.2;
        const tint = [0.45 + h * 0.4, 0.42 + DRAW.hash(i) * 0.35, 0.4 + DRAW.hash(i * 3) * 0.4];
        const M = place(px, pz); for (const p of md.parts) R.model(p.mesh, p.tex, M, { t1: tint, spec: 0.1 });
      }
    }
    if (!g.broke) { const a = at(g.gate); if (a.dz > 0.5 && a.dz < 190) { R.model(gateM, T, place(a.x, a.dz), { glow: 0 }); for (const s of [-1, 1]) if (Math.sin(G.t * 6 + s) > 0) R.glow(a.x + s * 7, y + 1.55, a.dz, 0.5, 0.4, 1, 0.25, 0.1, 0.8); } }
    const e = at(g.z1); if (e.dz > 1 && e.dz < 200) { R.model(portalM, T, place(e.x, e.dz), { spec: 0.05 }); R.glow(e.x, y + CEIL - 0.55, e.dz - dir * 0.2, 2.6, 0.35, 0.4, 1, 0.5, 0.5); }
  }

  /* ---------- 2D (aparelhos sem WebGL) ---------- */
  function draw2d(c, v, W) {
    const g = G.garagem; if (!g || v.camZ >= g.z1 - 8) return;
    const hor = v.hor, F = v.F, camH = v.camH, cx = W / 2 + (v.pan || 0);
    // laje e paredes em perspectiva (do plano próximo até a boca da saída)
    const P2 = (x, yy, dz) => [cx + (x - v.camX) * (F / dz), hor - (yy - camH) * (F / dz)], near = 2.2, far = Math.max(near + 1, Math.min(150, g.z1 - v.camZ));
    const quad = (cor, a, b, d, e) => { c.fillStyle = cor; c.beginPath(); c.moveTo(a[0], a[1]); for (const q of [b, d, e]) c.lineTo(q[0], q[1]); c.fill(); };
    quad('#151619', P2(-HALF, CEIL, near), P2(-HALF, CEIL, far), P2(HALF, CEIL, far), P2(HALF, CEIL, near));
    quad('#101113', [0, 0], [W, 0], P2(HALF, CEIL, near), P2(-HALF, CEIL, near));
    for (const s of [-1, 1]) { quad('#2a2a28', P2(s * HALF, CEIL, near), P2(s * HALF, CEIL, far), P2(s * HALF, 0, far), P2(s * HALF, 0, near)); quad('#2a2a28', P2(s * HALF, CEIL, near), [s < 0 ? 0 : W, 0], [s < 0 ? 0 : W, P2(s * HALF, 0, near)[1]], P2(s * HALF, 0, near)); }
    for (let i = 14; i >= 1; i--) {
      const wz = (Math.floor(v.camZ / SEG) + i) * SEG, dz = wz - v.camZ; if (dz < 3 || wz > g.z1) continue;
      const k = F / dz, yT = hor - (CEIL - camH) * k, yB = hor + camH * k, x0 = cx + (-HALF - v.camX) * k, x1 = cx + (HALF - v.camX) * k, f = Math.max(0.15, 1 - dz / 110);
      c.fillStyle = `rgba(96,94,88,${f})`; c.fillRect(x0 - 0.8 * k, yT, 0.8 * k, yB - yT); c.fillRect(x1, yT, 0.8 * k, yB - yT); c.fillRect(x0, yT - 0.25 * k, x1 - x0, 0.25 * k);
      c.fillStyle = `rgba(232,192,32,${f})`; c.fillRect(x0 - 0.8 * k, yB - 1.1 * k, 0.8 * k, 0.3 * k); c.fillRect(x1, yB - 1.1 * k, 0.8 * k, 0.3 * k);
      if (DRAW.hash(wz + ((G.t * 8) | 0)) > 0.1) { c.fillStyle = `rgba(215,240,255,${f * 0.9})`; c.fillRect(cx + (-v.camX - 0.8) * k, yT, 1.6 * k, Math.max(1, 0.09 * k)); }
    }
    if (!g.broke) { const dz = g.gate - v.camZ; if (dz > 2 && dz < 120) { const k = F / dz, y = hor + (camH - 1.1) * k; for (let i = -7; i < 7; i++) { c.fillStyle = i & 1 ? '#1a1a1a' : '#e8c020'; c.fillRect(cx + (i - v.camX) * k, y, k + 1, 0.22 * k); } } }
  }

  return { setup, update, inside, draw3d, draw2d, CEIL, LEN };
})();
