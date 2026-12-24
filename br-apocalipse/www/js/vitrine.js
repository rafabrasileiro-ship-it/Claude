'use strict';
/* Vitrine 3D das telas: no menu, a estrada do jogo com o seu carro rodando ao fundo;
   na oficina, o carro girando no estaleiro com os estragos à mostra (furos de bala, sangue, pintura raspada e fumaça). */
const VITRINE = (() => {
  const h = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const usa3D = () => typeof W3D !== 'undefined' && W3D.ok && RENDER.is3D;

  /* ---------- menu: passeio de atração ---------- */
  let demo = null, demoT = 0, quadro = 0;
  const CARRO_DEMO = { veh: 3, up: { frente: 2, serra: 2, lateral: 1, janela: 1, pneu: 2, turbo: 0, susp: 0, tanque: 0, blind: 0, capo: 3 } };
  // o carro do seu salvamento (ou uma picape equipada) e um trecho sorteado da estrada
  function preparaDemo() {
    const salvo = S && S.veh ? S : null, i = salvo && salvo.stage < 10 ? salvo.stage : (Math.random() * 9) | 0;
    demo = { s: salvo || Object.assign({ cls: 'trovao', mode: 'normal', stage: i, armorFrac: 1 }, CARRO_DEMO), st: STAGES[i] };
    G.st = demo.st; G.clima = 'limpo'; G.night = false; G.phase = 'road'; G.boss = null; G.haz = []; G.fx = []; G.tracers = []; G.pontos = null; G.garagem = null; G.event = null;
    G.shake = 0; G.lightning = 0; G.prog = 0.1; G.t = 0; G.skyX = 0; G.ents = []; G.hits = [];
    Object.assign(P, { x: 0, z: 200, speed: 17, steer: 0, rpm: 0.4, lights: 1, lamp: 2, jump: 0, brakeT: 0, gfire: 0, gheat: 0, saws: false, armor: 1 });
    demoT = 0;
  }
  function povoa() {
    G.ents = G.ents.filter(e => e.z > P.z - 4);
    while (G.ents.length < 16) {
      const n = EID++, z = G.ents.length ? Math.max(...G.ents.map(e => e.z)) + 6 + h(n) * 16 : P.z + 22, lado = h(n * 3) < 0.5 ? -1 : 1;
      const type = h(n * 5) < 0.18 ? 'corredor' : h(n * 7) < 0.1 ? 'encouracado' : 'andarilho';
      G.ents.push({ id: n, type, x: lado * (3.6 + h(n * 11) * 6), z, hp: 100, st: 'idle', t: h(n * 13) * 9, side: 0, flash: 0, vf: -1 });
    }
  }
  function menuFrame(dt) {
    if (!usa3D()) return false;
    if (!demo || G.st !== demo.st) preparaDemo();
    if ((quadro++ & 1) === 1) { demoT += dt; return true; }   // metade dos quadros: poupa bateria no menu
    const passo = Math.min(0.06, dt * 2); demoT += dt;
    G.t = demoT; G.frame++; P.z += P.speed * passo; P.steer = Math.sin(demoT * 0.45) * 0.12; P.x = Math.sin(demoT * 0.3) * 1.6;
    if (P.z > demo.st.len - 500) P.z = 200;
    povoa(); for (const e of G.ents) { e.t += passo; e.x -= Math.sign(e.x) * passo * (e.type === 'corredor' ? 0.7 : 0.15) * (Math.abs(e.x) > 3 ? 1 : 0); }
    const salvo = S; S = demo.s;
    try {
      const W = RENDER.W, H = RENDER.H, a = Math.sin(demoT * 0.11);
      // o carro aparece na metade direita (a esquerda é dos botões): a projeção é deslocada para lá
      const v = { W, H, hor: H * 0.22, F: H * 0.95, dir: 1, flip: false, camX: P.x * 0.7 - 2.1 - a * 1.1, camZ: P.z - 6.4, camH: 2.55 + a * 0.45 + S.veh * 0.22, N: 90, main: false, pan: W * 0.21, dist: 6.4 };
      W3D.render(v, { player: { jumpH: 0 } });
    } finally { S = salvo; }
    RENDER.limpa();
    return true;
  }

  /* ---------- oficina: estaleiro giratório ---------- */
  let palco = null, ang = -2.35, solda = 0, furosCache = {};
  function cenario() {
    if (palco) return palco;
    const b = new GL3.Builder(), A = V3D.A, T = V3D.tex(); b.mat = 0;
    for (let x = -16; x < 16; x += 2) for (let z = -8; z < 8; z += 2) K3.box(b, x, x + 1.97, -0.3, -0.09, z, z + 1.97, { side: A.CONC, top: A.CONC });   // placas do piso
    for (let x = -16; x < 16; x += 2.6) K3.box(b, x, x + 2.56, -0.1, 4.6, 7.6, 7.9, { side: A.CONC, front: A.CONC, back: A.CONC, top: A.CONC });   // parede do fundo
    for (let x = -15.6; x < 16; x += 5.2) { K3.box(b, x, x + 0.5, -0.1, 4.6, 7.2, 7.6, A.CONC); K3.box(b, x - 0.02, x + 0.52, -0.1, 1.0, 7.16, 7.62, A.HAZ); }
    K3.box(b, -16, 16, 4.3, 4.7, 3.0, 3.4, A.METAL);   // viga da talha
    for (const x of [-6.6, 6.6]) { for (let k = 0; k < 3; k++) K3.cyl(b, [x, k * 0.34 - 0.09, 3.2], 0.55, 0.55, 0.3, 12, 'y', A.TIRE, A.DARK, true); K3.cyl(b, [x + (x < 0 ? -1.3 : 1.3), -0.09, 4.4], 0.42, 0.42, 1.15, 12, 'y', A.BARREL, A.METAL, true); }
    for (const x of [-9.5, 9.5]) { K3.box(b, x - 1.1, x + 1.1, 0.75, 0.9, 5.4, 6.4, A.WOOD); for (const s of [-1, 1]) K3.box(b, x + s * 1.0 - 0.05, x + s * 1.0 + 0.05, -0.09, 0.75, 5.5, 5.6, A.METAL); K3.box(b, x - 0.5, x + 0.3, 0.9, 1.2, 5.6, 6.0, A.RED); }
    return (palco = K3.model([{ b, tex: T }]));
  }
  // superfícies de cada veículo onde os estragos aparecem: lados [x, y0, y1, z0, z1], frente [z, y0, y1, meia largura], capô [y, z0, z1]
  const SURF = [null,
    { lados: [[0.8, 0.42, 0.86, -1.7, 1.45]], frente: [1.85, 0.38, 0.78, 0.66], capo: [0.93, 0.6, 1.4] },
    { lados: [[0.9, 0.42, 0.86, -2.25, 1.9]], frente: [2.45, 0.4, 0.8, 0.74], capo: [0.93, 0.95, 1.85] },
    { lados: [[0.93, 0.5, 0.96, -2.45, 2.25]], frente: [2.65, 0.5, 0.9, 0.76], capo: [1.02, 1.45, 2.3] },
    { lados: [[1.0, 0.55, 2.05, -2.6, 1.3]], frente: [2.8, 0.5, 1.1, 0.82], capo: [1.45, 2.3, 2.3] },
    { lados: [[1.22, 1.1, 2.6, -1.35, 0.2], [1.0, 1.05, 1.75, 0.8, 2.8]], frente: [3.35, 1.0, 1.5, 0.86], capo: [1.93, 0.9, 2.7] },
  ];
  function estragos(veh, furos, sangue) {
    const key = veh + ':' + furos + ':' + sangue; if (furosCache[key]) return furosCache[key];
    const b = new GL3.Builder(), A = V3D.A, T = V3D.tex(), S0 = SURF[veh] || SURF[1], pts = [];
    for (let i = 0; i < furos; i++) {
      const s = (i & 1) ? 1 : -1, q = S0.lados[(i >> 1) % S0.lados.length], [x, y0, y1, z0, z1] = q;
      const y = y0 + h(i * 7.1 + 2) * (y1 - y0), z = z0 + h(i * 3.7 + 1) * (z1 - z0), r = 0.03 + h(i * 1.9) * 0.022;
      b.mat = 0;
      K3.cyl(b, [s > 0 ? x + 0.002 : -x - 0.01, y, z], r * 1.75, r * 1.75, 0.008, 8, 'x', A.METAL, A.METAL, true);   // aro de lata arrancada
      K3.cyl(b, [s > 0 ? x + 0.008 : -x - 0.018, y, z], r, r, 0.01, 8, 'x', A.DARK, A.DARK, true);
      pts.push([s * (x + 0.06), y, z]);
      if (i % 4 === 1) K3.box(b, s * (x + 0.012) - 0.004, s * (x + 0.012) + 0.004, y - 0.01, y + 0.008, z - 0.2 - h(i) * 0.25, z + 0.1, A.METAL);   // risco
    }
    const [fz, fy0, fy1, fw] = S0.frente, [cy, cz0, cz1] = S0.capo;
    b.mat = 1;   // sangue: pintura tingida de vermelho-escuro
    for (let i = 0; i < sangue; i++) {
      const x = (h(i * 5.3) - 0.5) * 2 * fw, y = fy0 + h(i * 9.7) * (fy1 - fy0), r = 0.04 + h(i * 2.2) * 0.1;
      K3.cyl(b, [x, y, fz + 0.012 + h(i) * 0.006], r, r, 0.006, 7, 'z', A.PAINT, A.PAINT, true);
      if (i % 3 === 0) K3.box(b, x - 0.012, x + 0.012, y - 0.12 - h(i * 3) * 0.14, y, fz + 0.016, fz + 0.022, A.PAINT);   // escorrido
      if (i % 4 === 2 && cz1 > cz0) K3.cyl(b, [x * 0.8, cy + 0.006, cz0 + h(i * 8) * (cz1 - cz0)], r * 0.8, r * 0.8, 0.006, 7, 'y', A.PAINT, A.PAINT, true);
    }
    const m = { parts: K3.model([{ b, tex: T }]), pts };
    return (furosCache[key] = m);
  }
  const MT = GL3.M4.make(), MW = GL3.M4.make(), MW2 = GL3.M4.make(), WM = GL3.M4.make(), TINT = new Float32Array(3), SANGUE = new Float32Array([0.55, 0.035, 0.02]);
  function desenhaCarro(R, D, hc, dt) {
    const veh = S.veh, md = V3D.playerModel(veh, S.up), col = TEX3.hexRGB(VEHICLES[veh].cor); TINT[0] = col[0] / 255 * 1.2; TINT[1] = col[1] / 255 * 1.2; TINT[2] = col[2] / 255 * 1.2;
    const fx = Math.sin(ang), fz = Math.cos(ang), M = R.place(MT, -fx * md.mid, -hc, D - fz * md.mid, fx, fz, 1);
    for (const p of md.parts) R.model(p.mesh, p.tex, M, { t1: TINT, spec: 0.6 });
    V3D.drawCapo(R, M, md);
    const wm = V3D.wheelMesh()[0];
    for (const w of md.wheels) {
      GL3.M4.ident(WM); WM[0] = w[4]; WM[5] = w[3]; WM[10] = w[3]; WM[12] = w[0]; WM[13] = w[1]; WM[14] = w[2];
      R.model(wm.mesh, wm.tex, GL3.M4.mul(MW2, M, WM), {});
    }
    const dano = Math.max(0, 1 - S.armorFrac), furos = Math.round(dano * 34), sangue = Math.round((S.sangue || 0) * 26);
    const e = estragos(veh, furos, sangue);
    for (const p of e.parts) R.model(p.mesh, p.tex, M, { t1: SANGUE, spec: 0.2 });
    const wp = (q) => [M[0] * q[0] + M[4] * q[1] + M[8] * q[2] + M[12], M[1] * q[0] + M[5] * q[1] + M[9] * q[2] + M[13], M[2] * q[0] + M[6] * q[1] + M[10] * q[2] + M[14]];
    if (dano > 0.4) {   // radiador furado: fumaça subindo do capô (mais preta quanto pior)
      const [cy, cz0, cz1] = (SURF[veh] || SURF[1]).capo, base = wp([0, cy + 0.05, (cz0 + cz1) / 2]), n = dano > 0.65 ? 26 : 15, g = dano > 0.65 ? 0.09 : 0.34;
      for (let i = 0; i < n; i++) { const k = (G.t * 0.42 + i / n) % 1, a = Math.min(1, k * 6) * (1 - k); R.particle(base[0] + Math.sin(i * 2.4 + G.t) * 0.35 * k, base[1] + 0.1 + k * 1.8, base[2] + Math.cos(i * 1.7) * 0.3 * k - 0.15, 0.22 + k * 0.55, g, g, g, a * 0.95); }
    }
    if (solda > 0) {   // soldando: faíscas e clarão no lado virado para a câmera
      solda -= dt; const lx = veh === 5 ? 1.26 : [0, 0.83, 0.93, 0.96, 1.03][veh] + 0.03, lz = Math.sin(G.t * 4.3) * md.len * 0.25, ly = 0.75 + Math.sin(G.t * 7) * 0.15;
      const a0 = wp([lx, ly, lz]), a1 = wp([-lx, ly, lz]), p = a0[2] < a1[2] ? a0 : a1;
      R.glow(p[0], p[1], p[2] - 0.05, 0.3 + h(G.frame) * 0.45, 0.3 + h(G.frame + 1) * 0.45, 0.75, 0.88, 1, 0.95);
      for (let i = 0; i < 22; i++) { const k = (G.t * 1.9 + h(i)) % 1, a = h(i * 3) * 6.28, r = k * (0.6 + h(i * 5) * 0.7); R.glow(p[0] + Math.cos(a) * r, p[1] + Math.sin(a) * r * 0.6 - k * k * 0.9, p[2] - 0.1, 0.055, 0.055, 1, 0.72, 0.28, 1 - k); }
    }
    R.blob(0, -hc, D, md.len * 0.42, md.len * 0.42, 0.55);
    return md;
  }
  const soldar = () => { solda = 1.8; };
  // desenha o estaleiro no canvas 2D da oficina (cw × ch em px do dispositivo); devolve false se não houver 3D
  function oficinaFrame(g, dt) {
    if (!usa3D() || !g || !g.width || !S) return false;
    const glcv = W3D.canvas, esc = Math.min(1, glcv.width / g.width, glcv.height / g.height), W = Math.max(2, Math.round(g.width * esc)), Hh = Math.max(2, Math.round(g.height * esc));
    ang += dt * 0.32; G.t += dt; G.frame++;
    const veh = S.veh, len = V3D.playerModel(veh, S.up).len, alt = [0, 1.65, 1.7, 2.0, 2.45, 3.7][veh];
    const D = Math.max(len * 1.12, alt * 2.5) + 1.8, hc = alt * 0.5 + D * 0.2, F = Math.min(Hh * D * 0.98 / (alt + len * 0.13), W * 0.42 * D / len), cy = Hh * 0.5 - F * (hc - alt * 0.46) / D;
    const cen = cenario();
    W3D.studio({ W, H: Hh, F, cx: W * 0.6, cy, vp: [0, 0, W, Hh], light: [0, 3.6 - hc, D - 2.2, 1.7] }, (R) => {
      for (const p of cen) R.model(p.mesh, p.tex, R.place(MW, 0, -hc, D, 0, 1, 1), {});
      for (const x of [-4.2, 4.2]) { R.glow(x, 4.0 - hc, D + 3.1, 0.5, 0.18, 1, 0.9, 0.65, 0.95); R.glow(x, 3.7 - hc, D + 3.1, 2.4, 1.5, 1, 0.82, 0.5, 0.2); }
      desenhaCarro(R, D, hc, dt);
    });
    const x = g.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, g.width, g.height);
    x.drawImage(glcv, 0, glcv.height - Hh, W, Hh, 0, 0, g.width, g.height);
    return true;
  }

  const reinicia = () => { demo = null; };   // voltando de uma partida, o menu monta a cena de novo
  return { menuFrame, oficinaFrame, soldar, reinicia };
})();
