/* Cabra Macho — corpos esculpidos: gente, cavalos, veados, bodes e bois montados com superfícies contínuas
   (anéis e tubos com normais suaves) no lugar de blocos. O esqueleto e a animação ficam em personagens.js. */
'use strict';
const gau = (x, s) => Math.exp(-(x * x) / (s * s));
const _lc = new THREE.Color();
const colOf = c => typeof c === 'number' ? lin(c) : c;

// grade de pontos (linhas × colunas) -> triângulos com normais suaves, cor e pesos por vértice
let BODY_LITE = false; // no celular, só o herói e o cavalo dele usam a malha completa
SkinGeo.prototype.grid = function (rows, col, w, o = {}) {
  if (BODY_LITE && o.wrap !== false && rows[0].length >= 12 && rows[0].length % 2 === 0) rows = rows.map(r => r.filter((_, j) => j % 2 === 0));
  const M = rows.length, N = rows[0].length, wrap = o.wrap !== false, NN = wrap ? N : N - 1, nr = [], uv = [], base = typeof col === 'function' ? null : colOf(col), us = o.uv || 1.6;
  let acc = new Float32Array(N); const jit = 1 + (Math.random() - .5) * .05, a = new V3(), b = new V3(), c = new V3();
  for (let i = 0; i < M; i++) {
    let u = 0; nr.push([]); uv.push([]);
    for (let j = 0; j < N; j++) {
      const L = wrap ? (j + N - 1) % N : Math.max(0, j - 1), R = wrap ? (j + 1) % N : Math.min(N - 1, j + 1);
      a.subVectors(rows[i][R], rows[i][L]); if (a.lengthSq() < 1e-9) a.subVectors(rows[Math.min(M - 1, i + 1)][R], rows[Math.min(M - 1, i + 1)][L]).add(c.subVectors(rows[Math.max(0, i - 1)][R], rows[Math.max(0, i - 1)][L]));
      b.subVectors(rows[Math.min(M - 1, i + 1)][j], rows[Math.max(0, i - 1)][j]); const n = new V3().crossVectors(a, b); if (n.lengthSq() < 1e-12) n.copy(b).negate(); n.normalize(); if (o.flip) n.negate(); nr[i].push(n);
      if (j) u += rows[i][j].distanceTo(rows[i][j - 1]); if (i) acc[j] += rows[i][j].distanceTo(rows[i - 1][j]); uv[i].push([u * us, acc[j] * us]);
    }
  }
  const put = (i, j, last) => {
    const p = rows[i][j], n = nr[i][j], q = uv[i][j]; this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.u.push(last ? uv[i][N - 1][0] + rows[i][N - 1].distanceTo(p) * us : q[0], q[1]);
    const k = base || colOf(col(p.x, p.y, p.z, n, i / (M - 1), j / N)); this.c.push(k.r * jit, k.g * jit, k.b * jit);
    const ws = typeof w === 'number' ? [[w, 1]] : w(p.x, p.y, p.z); let s = 0; for (const e of ws) s += e[1]; for (let e = 0; e < 4; e++) { const z = ws[e]; this.si.push(z ? z[0] : 0); this.sw.push(z ? z[1] / s : 0); }
  };
  for (let i = 0; i < M - 1; i++) for (let j = 0; j < NN; j++) { const k = (j + 1) % N, l = wrap && j === N - 1, t = o.flip ? [[i, j], [i + 1, k], [i, k], [i, j], [i + 1, j], [i + 1, k]] : [[i, j], [i, k], [i + 1, k], [i, j], [i + 1, k], [i + 1, j]]; for (const [r, q] of t) put(r, q, l && q === 0); }
  return this;
};
// anéis horizontais: [y, rx, rz, cx, cz, dobra, nº de dobras]; ângulo 0 = frente (+z), cresce para a esquerda do corpo (+x)
function rings(list, N, a0, a1, off = 0) {
  const part = a0 !== undefined;
  return list.map(([y, rx, rz, cx = 0, cz = 0, f = 0, fn = 9]) => { const r = []; for (let j = 0; j < N; j++) { const a = part ? a0 + (a1 - a0) * j / (N - 1) : j / N * TAU, k = 1 + f * (Math.sin(a * fn + y * 7) * .7 + Math.sin(a * (fn * 1.7 | 0) + 2 + y * 11) * .3); r.push(new V3(cx + Math.sin(a) * (rx + off) * k, y, cz + Math.cos(a) * (rz + off) * k)); } return r; });
}
// tubo ao longo de um caminho no plano yz (ou livre): cada nó { x, y, z, w, h } (meias-larguras); eixo lateral = x
function tube(path, N, o = {}) {
  const t = new V3(), s = new V3(1, 0, 0), u = new V3();
  return path.map(([x, y, z, w, h], i) => { const A = path[Math.max(0, i - 1)], C = path[Math.min(path.length - 1, i + 1)]; t.set(C[0] - A[0], C[1] - A[1], C[2] - A[2]).normalize(); if (o.side) s.copy(o.side); else s.set(1, 0, 0); s.addScaledVector(t, -s.dot(t)).normalize(); u.crossVectors(t, s).normalize(); const r = []; for (let j = 0; j < N; j++) { const a = j / N * TAU, ca = Math.cos(a), sa = Math.sin(a), e = o.sq || 1, k = e === 1 ? 1 : Math.pow(Math.pow(Math.abs(ca), 2 * e) + Math.pow(Math.abs(sa), 2 * e), -.5 / e); r.push(new V3(x, y, z).addScaledVector(s, ca * w * k).addScaledVector(u, sa * h * k)); } return r; });
}

/* ---------- cabeça ---------- */
function headPoint(a, t, out) { // a: -π..π (0 = nariz), t: 0 (queixo) .. 1 (topo)
  const y = 1.707 - .125 * Math.cos(Math.PI * t), s = Math.pow(Math.sin(Math.PI * t), .72), jaw = sstep(1.695, 1.6, y), fa = Math.abs(a), fr = Math.cos(a);
  let rx = .0785 * (1 - .20 * jaw) * s, rz = (fr > 0 ? .089 : .098 * (1 - .28 * jaw)) * s, z = Math.cos(a) * rz + .012 + .012 * jaw * Math.max(0, fr), x = Math.sin(a) * rx;
  if (fa < 1.3) {
    const nz = sstep(1.752, 1.70, y) * sstep(1.664, 1.678, y);
    z += gau(a, .13 + .05 * sstep(1.71, 1.68, y)) * (.006 + .026 * sstep(1.745, 1.682, y)) * nz; // nariz
    z += .0055 * gau(y - 1.744, .010) * gau(a, .55);                                                   // supercílio
    z -= .0105 * gau(fa - .40, .17) * gau(y - 1.724, .015);                                            // órbitas
    z += .004 * gau(fa - .62, .25) * gau(y - 1.695, .02);                                              // maçãs do rosto
    z += (.0055 * gau(y - 1.6545, .006) + .006 * gau(y - 1.6435, .006) - .003 * gau(y - 1.649, .003)) * gau(a, .24); // lábios
    z += .010 * gau(y - 1.606, .018) * gau(a, .30);                                                    // queixo
  }
  return out.set(x, y, z);
}
const headAng = j => { const u = j / 30 * 2 - 1; return Math.PI * u * (.5 + .5 * u * u); }; // mais pontos na frente
function headRows(off) { // off(a, y) desloca para fora: cabelo, barba, lenço
  const R = [], p = new V3(), M = 26; for (let i = 0; i <= M; i++) { const r = []; for (let j = 0; j < 30; j++) { const a = headAng(j); headPoint(a, i / M, p); if (off) { const d = off(a, p.y), l = Math.hypot(p.x, p.y - 1.70, p.z - .01) || 1; p.x += p.x / l * d; p.y += (p.y - 1.70) / l * d; p.z += (p.z - .01) / l * d; } r.push(p.clone()); } R.push(r); } return R;
}

/* ---------- chapéus ---------- */
function starPart(G, I, x, y, z, s, col) { for (const r of [0, .785]) G.add('box', col, mtx(x, y, z, 0, 0, r, s, s, .008), I, { jit: 0 }); }
function buildHat(G, L, I) {
  const T = L.hatType, c = lin(L.hat), dk = c.clone().multiplyScalar(.55), lt = c.clone().lerp(lin(0xe8d0a0), .35), band = lin(L.band);
  const crown = (y0, rx, rz, h, pinch = 0) => G.grid([[0, 1, 1], [.35, .99, .98], [.7, .95, .93], [.9, .80, .78], [1, .5, .48], [.985, .0, .0]].map(([k, a, b], i) => { const r = []; for (let j = 0; j < 20; j++) { const g = j / 20 * TAU; r.push(new V3(Math.sin(g) * rx * a, y0 + h * k - pinch * (i > 2 ? gau(Math.sin(g) * a, .4) * .5 : 0), .005 + Math.cos(g) * rz * b)); } return r; }), c, I);
  const brim = (y0, r0x, r0z, rad, curl, droop, col = c) => { const pr = [[1, 0], [1.02, -.001], [.5, .002], [0, .004], [0, -.008], [.5, -.012], [1, -.012]], rows = [[0, 0], [.35, .3], [.7, .72], [1, 1], [1, 1.01], [.7, .72], [.35, .3], [0, 0]].map(([k], i) => { const un = i > 3, r = []; for (let j = 0; j < 28; j++) { const g = j / 28 * TAU, sx = Math.sin(g), cz = Math.cos(g), rx = lerp(r0x, rad, k), rz = lerp(r0z, rad * .97, k); r.push(new V3(sx * rx * (1 - curl * .25 * k * Math.abs(sx)), y0 + curl * .30 * k * k * Math.pow(Math.abs(sx), 3) * rad - droop * k * k * (.6 + .4 * Math.abs(cz)) + Math.sin(g * 3 + 1) * .004 * k - (un ? .010 : 0), .005 + cz * rz)); } return r; }); G.grid(rows, col, I, { flip: true }); };
  const ribbon = (y, rx, rz, h, col) => G.grid(rings([[y, rx, rz, 0, .005], [y + h, rx, rz, 0, .005]], 20), col, I);
  if (T === 'couro' && L.bandolier) { // chapéu de cangaceiro: copa baixa e abas em meia-lua, com estrelas e moedas
    crown(1.77, .094, .110, .118);
    for (const s of [1, -1]) {
      const plate = off => [0, .25, .5, .75, 1].map(v => { const r = []; for (let j = 0; j <= 22; j++) { const u = j / 11 - 1, u2 = u * u, yb = 1.768 + .062 * u2, yt = 1.782 + (s > 0 ? .172 : .15) * Math.pow(Math.max(0, 1 - u2), .55) + .05 * u2; r.push(new V3(u * .262, lerp(yb, yt, v), s * ((.128 - .082 * u2) + v * .022 + off) + .005)); } return r; });
      const cf = (x, y, z, n, i) => i > .9 || i < .05 ? lt : c; G.grid(plate(.004), cf, I, { wrap: false, flip: s < 0 }); G.grid(plate(-.004), dk, I, { wrap: false, flip: s > 0 });
    }
    ribbon(1.777, .1, .117, .026, dk); const g = 0xe2bc48;
    for (let k = -4; k <= 4; k++) G.add('cyl:0.5:0.5:8', g, mtx(k * .026, 1.795 + k * k * .0009, .141 - k * k * .0014, HP, 0, 0, .020, .006, .020), I, { jit: 0 });
    starPart(G, I, 0, 1.875, .151, .036, g); starPart(G, I, .105, 1.862, .135, .026, 0xf0e6cc); starPart(G, I, -.105, 1.862, .135, .026, 0xf0e6cc); starPart(G, I, .178, 1.85, .108, .018, g); starPart(G, I, -.178, 1.85, .108, .018, g);
    for (const s of [-1, 1]) G.grid(tube([[s * .083, 1.76, .02, .004, .010], [s * .078, 1.66, .035, .004, .009], [s * .03, 1.588, .085, .004, .008], [0, 1.578, .095, .004, .008]], 5), dk, I); // barbicacho
    return;
  }
  if (T === 'couro') { crown(1.772, .095, .111, .105); brim(1.776, .092, .108, .19, .35, .01); ribbon(1.778, .098, .115, .018, dk); return; }
  if (T === 'palha') { crown(1.772, .096, .112, .112, .03); brim(1.776, .092, .108, .262, .30, .035); ribbon(1.779, .099, .116, .028, band); return; }
  if (T === 'cowboy') { crown(1.772, .098, .116, .135, .05); brim(1.776, .092, .108, .238, .95, .012); ribbon(1.779, .101, .12, .024, band); return; }
  if (T === 'flat') { crown(1.772, .098, .114, .1); brim(1.776, .092, .108, .215, 0, .004); ribbon(1.779, .101, .118, .026, band); return; }
  if (T === 'bowler') { crown(1.772, .098, .115, .125); brim(1.776, .092, .108, .148, .8, 0); ribbon(1.779, .101, .119, .024, band); return; }
  if (T === 'kepi') { G.grid(rings([[1.775, .093, .110, 0, .005], [1.80, .096, .113, 0, .005], [1.85, .099, .112, 0, .008], [1.868, .09, .10, 0, .012], [1.872, .0, .0, 0, .012]], 20), c, I); ribbon(1.777, .097, .114, .022, band); G.grid([0, .5, 1].map(v => { const r = []; for (let j = 0; j <= 12; j++) { const a = (j / 6 - 1) * 1.05; r.push(new V3(Math.sin(a) * (.095 + v * .012), 1.782 - v * .022, .005 + Math.cos(a) * (.112 + v * .052))); } return r; }), 0x1c1610, I, { wrap: false, flip: true }); G.add('cyl:0.5:0.5:8', 0xd8b440, mtx(0, 1.83, .118, HP, 0, 0, .024, .006, .024), I, { jit: 0 }); return; }
  if (T === 'bonnet') { const c2 = c.clone().multiplyScalar(.82); G.grid(headRows((a, y) => { const f = Math.abs(a), line = lerp(1.775, 1.62, sstep(.55, 1.5, f)); return lerp(-.02, .016, sstep(line - .012, line + .004, y)); }), (x, y, z) => vnoise(x * 60 + 50, y * 60) > .62 ? c2 : c, I); G.add('sph:8:6', c2, mtx(0, 1.60, -.095, .3, 0, 0, .06, .05, .05), I); for (const s of [-1, 1]) G.add('cone:5', c, mtx(s * .025, 1.545, -.105, Math.PI + .1, 0, s * .25, .05, .11, .02), I); }
}
function makeLooseHat(L) { // chapéu solto, quando voa da cabeça
  const G = new SkinGeo(); buildHat(G, L, 0); const g = G.geometry(); g.deleteAttribute('skinIndex'); g.deleteAttribute('skinWeight'); g.translate(0, -1.84, 0); const m = new THREE.Mesh(g, MAT.cloth); m.castShadow = true; return m;
}

/* ---------- gente ---------- */
const TORSO = [[.985, .150, .106, 0, .0], [1.06, .147, .102, 0, .002], [1.14, .150, .104, 0, .004], [1.22, .163, .112, 0, .006], [1.30, .178, .119, 0, .008], [1.37, .189, .119, 0, .004], [1.43, .186, .107, 0, -.004], [1.468, .160, .092, 0, -.010], [1.496, .110, .076, 0, -.012], [1.522, .066, .064, 0, -.006]];
function torsoAt(y, a, off, W) { let i = 0; while (i < TORSO.length - 2 && y > TORSO[i + 1][0]) i++; const A = TORSO[i], C = TORSO[i + 1], t = clamp((y - A[0]) / (C[0] - A[0]), 0, 1); return new V3(Math.sin(a) * (lerp(A[1], C[1], t) * W + off), y, lerp(A[4], C[4], t) + Math.cos(a) * (lerp(A[2], C[2], t) + off)); }
function buildHumanGeo(L, I) {
  BODY_LITE = VIS.lite && !L.hero;
  const G = new SkinGeo(), W = L.wide || 1, P = (key, col, x, y, z, sx, sy, sz, w, rx = 0, ry = 0, rz = 0, o) => G.add(key, col, mtx(x, y, z, rx, ry, rz, sx, sy, sz), w, o);
  const skin = lin(L.skin), hair = lin(L.hair), pants = lin(L.pants), boots = lin(L.boots), shirt = lin(L.shirt), sleeve = lin(L.sleeve || L.coat || L.shirt), worn = (c, k = .16) => (x, y, z, n) => _lc.copy(c).multiplyScalar(1 - k * (vnoise(x * 26 + 40, y * 22 + z * 20) - .3) - .10 * Math.max(0, -n.y));
  const torsoW = (x, y) => { const h = sstep(1.10, 1.0, y) * .7, c = sstep(1.14, 1.34, y); return [[I.spine, Math.max(0, 1 - h - c)], [I.hips, h], [I.chest, c]]; };
  // pernas
  for (const s of [-1, 1]) {
    const TH = I[s < 0 ? 'thighR' : 'thighL'], SH = I[s < 0 ? 'shinR' : 'shinL'], FT = I[s < 0 ? 'footR' : 'footL'], x = .1 * s;
    const lw = (px, y) => { const h = sstep(.86, 1.0, y) * .75, k = sstep(.57, .43, y), f = sstep(.13, .06, y); return [[TH, (1 - k) * (1 - h)], [I.hips, h], [SH, k * (1 - f)], [FT, k * f]]; };
    G.grid(rings([[.985, .072 * W, .098, x * .75, 0], [.93, .092 * W, .108, x * .88, -.004], [.84, .094 * W, .106, x, -.002, .02], [.72, .085 * W, .096, x, .002, .03], [.60, .073, .085, x, .006, .03], [.52, .067, .080, x, .010, .04], [.47, .066, .077, x, .006, .05], [.41, .068, .078, x, -.002, .06], [.36, .056, .064, x, -.004, .05], [.30, .05, .056, x, -.004]].reverse(), 14), worn(pants), lw);
    G.grid(rings([[.05, .036, .046, x, -.012], [.10, .039, .050, x, -.008], [.16, .040, .049, x, -.008], [.25, .050, .058, x, -.012], [.33, .058, .066, x, -.012], [.385, .061, .068, x, -.008], [.395, .058, .065, x, -.008], [.36, .05, .058, x, -.008]], 14), worn(boots, .3), lw);
    const foot = [[-.066, .012, .03], [-.058, .034, .062], [-.02, .040, .092], [.03, .041, .088], [.08, .045, .066], [.125, .046, .052], [.165, .036, .042], [.188, .012, .028]], fr = foot.map(([z, w, h]) => { const r = []; for (let j = 0; j < 12; j++) { const a = j / 12 * TAU; r.push(new V3(x + s * .006 * sstep(0, .15, z) + Math.cos(a) * w, Math.max(.014, .022 + Math.sin(a) * h), z)); } return r; });
    G.grid(fr, worn(boots, .3), FT, { flip: true }); G.grid(fr.map(r => r.map(p => new V3(x + (p.x - x) * 1.06, Math.min(p.y, .016) - .012 + (p.y > .016 ? .010 : 0), p.z * 1.02))), 0x140d08, FT, { flip: true }); P('box', 0x140d08, x, .012, -.032, .066, .026, .058, FT, 0, 0, 0, { jit: 0 });
    if (L.spurs) { P('tor:0.12:4:10', 0xb8a888, x, .075, -.03, .085, .085, .06, FT, HP); P('cyl:0.5:0.5:6', 0xb8a888, x, .075, -.095, .034, .006, .034, FT, 0, 0, HP); }
  }
  G.grid(rings([[.86, .10 * W, .07], [.90, .150 * W, .108, 0, -.004], [.96, .158 * W, .112, 0, -.002], [1.01, .153 * W, .108]], 18), worn(pants), I.hips);
  // tronco e gola
  G.grid(rings(TORSO.map(([y, rx, rz, cx, cz]) => [y, rx * W, rz, cx, cz, y < 1.42 ? .022 : 0, 7]), 24), worn(shirt), torsoW);
  G.grid(rings([[1.46, .056, .060, 0, -.008], [1.53, .051, .055, 0, -.002], [1.60, .050, .056, 0, .002], [1.635, .046, .05, 0, .004]], 14), skin, (x, y) => { const c = sstep(1.53, 1.47, y), h = sstep(1.56, 1.62, y); return [[I.neck, 1 - c - h], [I.chest, c], [I.head, h]]; });
  if (!L.female) for (const s of [-1, 1]) P('box', shirt, s * .034, 1.522, .052, .058, .010, .036, I.chest, .85, s * .35, s * .45);
  // cabeça: pele com rubor, lábios, sombra de barba
  const lip = lin(mixHex(L.skin, 0x8a2a20, L.female ? .55 : .3).getHex()), red = lin(mixHex(L.skin, 0xc04a30, .35).getHex()), shade = lin(mixHex(L.skin, L.hair, .42).getHex());
  G.grid(headRows(), (x, y, z) => { const a = Math.atan2(x, z - .01), f = Math.abs(a); _lc.copy(skin); _lc.lerp(red, .5 * gau(f - .6, .3) * gau(y - 1.69, .025) + .35 * gau(a, .14) * gau(y - 1.682, .014)); if (!L.female) _lc.lerp(shade, .5 * sstep(1.672, 1.655, y) * sstep(1.9, 1.3, f)); _lc.lerp(lip, gau(y - 1.649, .009) * sstep(.30, .22, f) * .85); return _lc.multiplyScalar(1 - .28 * gau(f - .40, .16) * gau(y - 1.722, .014)); }, I.head);
  for (const s of [-1, 1]) {
    P('sph:10:8', 0xe8e0d0, s * .0335, 1.7235, .0845, .024, .017, .018, I.head, 0, 0, 0, { jit: 0 }); P('sph:8:6', 0x1c0f08, s * .0335, 1.7235, .0915, .0105, .0115, .008, I.head, 0, 0, 0, { jit: 0 });
    P('box', mixHex(L.skin, 0x000000, .3), s * .034, 1.7325, .0905, .028, .004, .012, I.head, .25, s * .2, -s * .10, { jit: 0 });
    P('box', L.hair, s * .036, 1.7435, .0955, .036, L.female ? .004 : .007, .008, I.head, 0, s * .32, -s * .10);
    G.grid(tube([[s * .076, 1.678, .004, .006, .010], [s * .084, 1.70, .0, .008, .017], [s * .087, 1.722, -.004, .008, .019], [s * .080, 1.738, -.002, .005, .010]], 8, { side: new V3(1, 0, 0) }), skin, I.head);
  }
  if (!L.bald && L.hatType !== 'bonnet') G.grid(headRows((a, y) => { const f = Math.abs(a), line = f < .75 ? 1.782 : lerp(1.782, L.female ? 1.60 : 1.64, sstep(.75, 1.25, f)) + (f > 1.0 && f < 1.5 ? .02 : 0); return lerp(-.018, L.female ? .017 : .010, sstep(line - .010, line + .006, y)); }), (x, y, z) => _lc.copy(hair).multiplyScalar(.75 + .6 * vnoise(x * 140 + 60, y * 12 + z * 90)), I.head);
  if (L.female) { P('sph:10:8', L.hair, 0, 1.68, -.115, .095, .09, .075, I.head); for (const s of [-1, 1]) P('sph:6:5', 0xe2bc48, s * .088, 1.672, .004, .010, .014, .010, I.head, 0, 0, 0, { jit: 0 }); }
  if (L.must) for (const s of [-1, 1]) G.grid(tube([[0, 1.665, .1075, .004, .008], [s * .014, 1.6625, .1075, .006, .0095], [s * .030, 1.657, .099, .006, .008], [s * .043, 1.648, .087, .004, .005], [s * .048, 1.644, .082, .001, .001]], 7, { side: new V3(0, 0, 1) }), L.must, I.head);
  if (L.beard) G.grid(headRows((a, y) => { const f = Math.abs(a), top = lerp(1.660, 1.70, sstep(.5, 1.2, f)); return lerp(-.012, .014 + .012 * sstep(1.63, 1.59, y), sstep(top + .004, top - .012, y) * sstep(1.75, 1.45, f)) - .02 * gau(a, .2) * gau(y - 1.649, .008); }), (x, y, z) => _lc.copy(lin(L.beard)).multiplyScalar(.75 + .5 * vnoise(x * 160 + 40, y * 30)), I.head);
  if (L.mask) { G.grid(headRows((a, y) => lerp(-.012, .010, sstep(1.700, 1.690, y))), L.mask, I.head); P('cone:3', L.mask, 0, 1.56, .078, .15, .14, .05, I.head, Math.PI); }
  if (L.scarf) { const sc = lin(L.scarf), sd = sc.clone().multiplyScalar(.7); G.grid(rings([[1.488, .080, .084, 0, -.008, .05], [1.505, .092, .092, 0, -.006, .06], [1.530, .086, .084, 0, -.004, .06], [1.550, .062, .066, 0, -.002, .04]], 16), (x, y, z) => vnoise(x * 70 + 30, y * 70 + z * 60) > .6 ? sd : sc, (x, y) => [[I.chest, .6], [I.neck, .4]]); P('sph:8:6', sc, 0, 1.498, .092, .034, .028, .028, I.chest); for (const s of [-1, 1]) G.grid(tube([[s * .006, 1.495, .098, .010, .006], [s * .020, 1.46, .118, .020, .005], [s * .030, 1.425, .126, .022, .004], [s * .034, 1.395, .127, .004, .003]], 6), sc, I.chest); }
  // braços e mãos
  for (const s of [-1, 1]) {
    const AR = I[s < 0 ? 'armR' : 'armL'], FO = I[s < 0 ? 'foreR' : 'foreL'], HA = I[s < 0 ? 'handR' : 'handL'], x = .2 * s, k = .93 + W * .07;
    const aw = (px, y) => { const c = sstep(1.40, 1.485, y) * sstep(.23, .15, Math.abs(px)) * .9, f = sstep(1.205, 1.095, y), h = sstep(.915, .875, y); return [[AR, (1 - f) * (1 - c)], [I.chest, c], [FO, f * (1 - h)], [HA, f * h]]; };
    const roll = L.rolled, list = [[.876, .024, .032, x, .002], [.888, .030, .038, x, .002], [.935, .033, .040, x, .002, .05], [1.03, .043, .047, x, 0, .05], [1.12, .047, .051, x, -.004, .07], [1.17, .050, .053, x, -.004, .06], [1.26, .053, .057, x, 0, .04], [1.35, .056, .063, x, 0, .02], [1.42, .057, .068, x * .97, 0], [1.462, .048, .060, x * .90, -.004], [1.488, .034, .042, x * .82, -.008], [1.497, .004, .008, x * .75, -.008]].map(q => { q[1] *= k; q[2] *= k; return q; });
    G.grid(rings(list, 14), worn(sleeve), aw); P('cyl:0.5:0.5:12', sleeve.clone().multiplyScalar(.8), x, .897, .002, .072 * k, .026, .086 * k, FO);
    const hc = L.glove ? lin(L.glove) : skin; G.grid(rings([[.735, .004, .010, x - s * .010, .022], [.745, .010, .028, x - s * .008, .020], [.775, .013, .036, x - s * .004, .014], [.805, .015, .041, x, .008], [.84, .016, .040, x, .006], [.875, .019, .030, x, .003], [.90, .021, .029, x, .002]], 12), (px, y, z) => _lc.copy(hc).multiplyScalar(y < .80 ? .82 + .25 * Math.abs(Math.sin((z - .014) * 170)) : 1), HA);
    G.grid(tube([[x - s * .004, .862, .030, .010, .011], [x - s * .014, .835, .050, .010, .011], [x - s * .020, .803, .056, .008, .009], [x - s * .022, .786, .055, .002, .003]], 7), hc, HA);
  }
  // roupas
  const offR = (y0, y1, n, a0, a1, off, N = 22) => { const R = []; for (let i = 0; i <= n; i++) { const y = lerp(y0, y1, i / n), r = []; for (let j = 0; j < N; j++) r.push(torsoAt(y, lerp(a0, a1, j / (N - 1)), off, W)); R.push(r); } return R; };
  if (L.vest) { const v = lin(L.vest), e = v.clone().multiplyScalar(.6), o = L.coat ? .006 : .010; G.grid(offR(1.02, 1.485, 9, .24, TAU - .24, o), (x, y, z, n, i, j) => j < .03 || j > .93 || i < .06 ? e : worn(v, .22)(x, y, z, n), torsoW, { wrap: false }); for (let k = 0; k < 4; k++) P('sph:6:4', 0xc9a227, .036, 1.09 + k * .075, .118 + (k > 1 ? .010 : 0), .012, .012, .008, torsoW, 0, 0, 0, { jit: 0 }); }
  if (L.coat) {
    const c = lin(L.coat), e = c.clone().multiplyScalar(.7); G.grid(offR(.98, 1.49, 10, .10, TAU - .10, .016, 24), (x, y, z, n, i, j) => j < .03 || j > .93 ? e : worn(c)(x, y, z, n), torsoW, { wrap: false });
    G.grid(rings([[.70, .205 * W, .158, 0, -.006, .05, 8], [.80, .190 * W, .146, 0, -.004, .04, 8], [.92, .172 * W, .130, 0, 0, .02, 8], [1.03, .164 * W, .122, 0, .002]], 26, .10, TAU - .10), worn(c), (x, y) => { const k = sstep(1.0, .88, y); return [[I.coat, k], [I.hips, 1 - k]]; }, { wrap: false });
    for (const s of [-1, 1]) { P('box', e, s * .085, 1.33, .134, .062, .062, .008, I.chest, 0, s * .4); P('box', c, s * .085, 1.363, .137, .068, .018, .010, I.chest, 0, s * .4); P('sph:5:4', 0xc9a227, s * .085, 1.358, .145, .010, .010, .006, I.chest); }
  }
  if (L.dress) { const d = lin(L.dress), d2 = d.clone().lerp(lin(0xf4e8d0), .45); G.grid(rings([[.05, .272, .262, 0, -.01, .07, 11], [.08, .274, .264, 0, -.01, .07, 11], [.30, .240, .232, 0, -.006, .06, 11], [.60, .195, .182, 0, 0, .045, 11], [.85, .165, .135, 0, 0, .025, 11], [.97, .150 * W, .112], [1.03, .142 * W, .100]], 36), (x, y, z, n) => y < .12 ? d2 : L.print !== false && vnoise(x * 38 + 70, y * 38 + z * 38) > .74 ? d2 : worn(d)(x, y, z, n), (x, y) => { const k = sstep(.98, .72, y); return [[I.coat, k], [I.hips, 1 - k]]; }); }
  if (L.apron) { const c = lin(L.apron); G.grid(rings(L.dress ? [[.30, .252, .246, 0, -.006, .05, 11], [.60, .205, .194, 0, 0, .04, 11], [.85, .174, .146], [1.0, .156 * W, .114]] : [[.52, .165, .150, 0, 0, .04], [.72, .170, .142], [.90, .166 * W, .126], [1.0, .160 * W, .118]], 14, -.85, .85), worn(c, .2), (x, y) => { const k = sstep(.95, .75, y); return [[I.coat, k], [I.hips, 1 - k]]; }, { wrap: false }); if (!L.dress) G.grid(offR(1.0, 1.36, 5, -.62, .62, .014, 10), worn(c, .2), torsoW, { wrap: false }); G.grid(rings([[.985, .160 * W, .118], [1.012, .160 * W, .118]], 18), c.clone().multiplyScalar(.8), I.hips); }
  if (L.badge) starPart(G, I.chest, .085, 1.37, .137, .034, 0xe0c050);
  if (L.belt || L.bandolier) {
    G.grid(rings([[.948, .165 * W, .121], [.952, .171 * W, .127], [.996, .169 * W, .124], [1.0, .160 * W, .114]], 20), 0x3a2414, I.hips); P('box', 0xd0a83a, 0, .974, .129, .052, .044, .010, I.hips, 0, 0, 0, { jit: 0 });
    for (let k = 0; k < 9; k++) for (const s of [-1, 1]) { const a = s * (.42 + k * .13); P('cyl:0.35:0.5:5', 0xc9a040, Math.sin(a) * .175 * W, .975, Math.cos(a) * .131, .010, .040, .010, I.hips, 0, 0, 0, { jit: 0 }); }
    if (L.belt) G.grid(tube([[-.190 * W, .97, .02, .018, .040], [-.202 * W, .90, .025, .020, .045], [-.208 * W, .80, .032, .016, .032], [-.208 * W, .74, .036, .010, .018]], 8), 0x4a2a16, (x, y) => [[I.hips, .8], [I.thighR, .2]]);
  }
  if (L.bandolier) { // cartucheiras cruzadas, acompanhando o corpo, com balas de verdade
    const o = L.coat ? .026 : L.vest ? .020 : .013, bc = lin(L.bandolier);
    for (const s of [-1, 1]) {
      const R = [[], [], []], yc = a => 1.275 + .185 * Math.sin(a) * s; for (let j = 0; j < 40; j++) { const a = j / 40 * TAU, y = yc(a), k = .5 + .5 * Math.abs(Math.cos(a)); [[-.026, 0], [0, .005], [.026, 0]].forEach(([d, q], i) => { const yy = clamp(y + d * (.55 + k * .6), 1.0, 1.50); R[i].push(torsoAt(yy, a, o + q + (s > 0 ? .004 : 0), W)); }); }
      G.grid(R, bc, torsoW); for (let j = 0; j < 40; j++) { const a = j / 40 * TAU; if (Math.abs(Math.cos(a)) < .35) continue; const p = torsoAt(yc(a), a, o + .010 + (s > 0 ? .004 : 0), W); P('cyl:0.3:0.5:5', j % 9 ? 0xcaa040 : 0x8a5a3a, p.x, p.y, p.z, .0095, .044, .0095, torsoW, 0, 0, -s * .45 * Math.sign(Math.cos(a)), { jit: .1 }); }
    }
    if (L.bags !== false) for (const s of [-1, 1]) { // embornais bordados
      const bx = s * .215 * W, w = (x, y) => [[I.hips, .85], [I[s < 0 ? 'thighR' : 'thighL'], .15]]; P('sph:10:8', 0xb89a68, bx, .855, -.035, .085, .19, .19, w); P('box', 0xa8885a, bx, .855, -.035, .062, .165, .165, w); P('box', 0x8a6a44, bx + s * .008, .915, -.035, .070, .060, .172, w);
      const fl = [0xc8321e, 0xe8b830, 0x2f6fa8, 0xf4ead4, 0x3f8a4a]; for (let r = 0; r < 2; r++) for (let k = 0; k < 5; k++) P('box', fl[(k + r * 2) % 5], bx + s * (r ? .034 : .046), .912 - r * .075, -.095 + k * .030, .006, .018, .018, w, HP / 2, 0, 0, { jit: 0 });
    }
  }
  if (L.glasses) for (const s of [-1, 1]) { P('tor:0.10:4:12', 0xc9a040, s * .034, 1.723, .1, .036, .036, .02, I.head); P('cyl:0.5:0.5:12', 0x2a3038, s * .034, 1.723, .099, .030, .003, .030, I.head, HP, 0, 0, { jit: 0 }); P('box', 0xc9a040, s * .066, 1.726, .055, .003, .003, .085, I.head, 0, s * .25, 0, { jit: 0 }); }
  if (L.glasses) P('box', 0xc9a040, 0, 1.727, .104, .018, .003, .003, I.head, 0, 0, 0, { jit: 0 });
  if (L.hatType !== 'none') buildHat(G, L, I.hat);
  return G.geometry();
}

/* ---------- quadrúpedes ---------- */
const QK = { // proporções por espécie
  horse: { bw: 1, bh: 1, lw: 1, nw: 1, hw: 1 }, deer: { bw: .74, bh: .84, lw: .62, nw: .62, hw: .74 }, goat: { bw: .98, bh: .96, lw: .66, nw: .74, hw: .82 }, cow: { bw: 1.12, bh: 1.12, lw: .98, nw: .98, hw: 1.12 }, cat: { bw: .98, bh: .86, lw: 1.55, nw: 1.05, hw: 1.22 },
};
function buildQuadGeo(L, I) {
  BODY_LITE = VIS.lite && !L.hero;
  const G = new SkinGeo(), K = QK[L.kind] || QK.horse, horse = L.kind === 'horse' || !L.kind, deer = L.kind === 'deer', goat = L.kind === 'goat', cow = L.kind === 'cow', cat = L.kind === 'cat', C = lin(L.coat), pts = lin(L.points || L.coat), belly = lin(L.belly || L.coat), mz = lin(L.muzzle || mixHex(L.coat, 0x000000, .55).getHex()), mane = lin(L.mane || L.coat), spot = L.spot ? lin(L.spot) : null, sd = Math.random() * 50;
  const P = (key, col, x, y, z, sx, sy, sz, w, rx = 0, ry = 0, rz = 0, o) => G.add(key, col, mtx(x, y, z, rx, ry, rz, sx, sy, sz), w, o);
  const fur = (x, y, z, n) => { _lc.copy(C); if (spot && fbm(x * 3 + sd, y * 3 + z * 2.6, 2) > (cat ? .42 : .52)) _lc.copy(spot); if (cat && vnoise(x * 22 + sd, y * 20 + z * 21) > .66) _lc.multiplyScalar(.18); _lc.lerp(belly, sstep(1.18, 1.02, y) * sstep(.3, .75, y) * (L.belly ? .9 : 0)); return _lc.multiplyScalar(.86 + .26 * fbm(x * 9 + sd, y * 7 + z * 9, 2) + .10 * n.y); };
  // tronco: anéis ao longo do lombo
  const body = [[-1.0, .03, .05, 1.47], [-.96, .11, .13, 1.45], [-.86, .205, .225, 1.405], [-.70, .262, .285, 1.385], [-.52, .278, .300, 1.375], [-.30, .272, .292, 1.360], [-.05, .285, .312, 1.348], [.18, .280, .318, 1.350], [.40, .252, .322, 1.368], [.56, .225, .305, 1.365], [.70, .185, .262, 1.345], [.82, .115, .180, 1.325], [.88, .03, .06, 1.31]];
  const sec = (z, a, off = 0) => { let i = 0; while (i < body.length - 2 && z > body[i + 1][0]) i++; const A = body[i], D = body[i + 1], t = clamp((z - A[0]) / (D[0] - A[0]), 0, 1), w = lerp(A[1], D[1], t) * K.bw + off, h = lerp(A[2], D[2], t) * K.bh + off, s = Math.sin(a), c = Math.cos(a); return new V3(s * w * (1 + .06 * Math.max(0, -c)), lerp(A[3], D[3], t) + c * h + (cow ? .10 * gau(z - .38, .16) * Math.max(0, c) : 0), z); }; // a=0 em cima
  const bodyW = (x, y, z) => { const n = sstep(.62, .86, z) * .35; return [[I.body, 1 - n], [I.neck, n]]; };
  G.grid(body.map(([z]) => { const r = []; for (let j = 0; j < 20; j++) r.push(sec(z, j / 20 * TAU)); return r; }), fur, bodyW, { uv: 1.2, flip: true });
  // pescoço e cabeça
  const nk = K.nw, neckP = [[0, 1.36, .46, .175, .30], [0, 1.50, .62, .150, .26], [0, 1.68, .76, .118, .205], [0, 1.86, .88, .096, .165], [0, 2.02, .98, .084, .138], [0, 2.13, 1.06, .076, .110], [0, 2.17, 1.12, .05, .07]].map(q => { q[3] *= nk; q[4] *= nk; return q; });
  const neckW = (x, y, z) => { const t = clamp((y - 1.40) / .72, 0, 1), b = 1 - sstep(.0, .42, t), h = sstep(.78, 1, t); return [[I.neck, Math.max(0, 1 - b - h)], [I.body, b], [I.head, h]]; };
  G.grid(tube(neckP, 16), fur, neckW, { uv: 1.2 });
  const hw = K.hw, hl = cat ? .52 : goat || deer ? .84 : 1, H = (t, w, h, dy = 0) => [0, 2.13 - .42 * t * hl + dy, 1.05 + .50 * t * hl, w * hw, h * hw];
  G.grid(tube([H(-.10, .02, .03), H(-.06, .055, .07), H(.06, .080, .105), H(.24, .092, .132), H(.40, .082, .118), H(.58, .062, .088), H(.76, .053, .070), H(.90, .058, .068), H(.99, .054, .060), H(1.05, .034, .036), H(1.07, .004, .004)], 16, { sq: 1.15 }), (x, y, z, n, i) => { fur(x, y, z, n); _lc.lerp(mz, sstep(.70, .92, i) * .85); if (L.blaze && Math.abs(x) < .030 && n.z + n.y > .75 && i > .2 && i < .85) _lc.setRGB(.82, .78, .70); return _lc; }, I.head, { uv: 1.2 });
  for (const s of [-1, 1]) {
    P('sph:10:8', 0x0c0806, s * .080 * hw, 2.055, 1.165, .030, .036, .038, I.head, 0, 0, 0, { jit: 0 }); P('sph:6:5', fur(0, 1.5, 0, new V3(0, 1, 0)).clone().multiplyScalar(.8), s * .079 * hw, 2.074, 1.163, .036, .020, .050, I.head, -.6);
    if (!cat) P('sph:6:5', 0x0a0605, s * .036 * hw, 2.13 - .42 * hl * .95, 1.05 + .5 * hl * 1.0, .018, .026, .022, I.head, 0, 0, 0, { jit: 0 });
    const er = cow || goat ? [[s * .07, 2.12, 1.03], [s * .15, 2.12, 1.0], [s * .23, 2.06, .98]] : cat ? [[s * .05, 2.16, 1.06], [s * .065, 2.21, 1.05], [s * .07, 2.24, 1.05]] : [[s * .045, 2.16, 1.03], [s * .058, 2.25, 1.02], [s * .050, 2.335, 1.045]];
    G.grid(tube([[...er[0], .022, .016], [...er[1], .030 * (deer ? 1.4 : 1), .014], [...er[2], .003, .003]], 7, { side: new V3(0, .2, 1) }), (x, y, z, n) => fur(x, y, z, n).multiplyScalar(.85), I.head);
  }
  if (goat) { for (const s of [-1, 1]) G.grid(tube([[s * .035, 2.15, 1.07, .022, .030], [s * .06, 2.32, 1.0, .019, .025], [s * .10, 2.38, .86, .014, .018], [s * .14, 2.32, .74, .003, .004]], 7), 0x5a5044, I.head); G.grid(tube([[0, 1.77, 1.40, .022, .02], [0, 1.66, 1.40, .018, .016], [0, 1.56, 1.39, .003, .003]], 6), mane, I.head); }
  if (cow) for (const s of [-1, 1]) G.grid(tube([[s * .05, 2.18, 1.06, .030, .030], [s * .20, 2.24, 1.05, .026, .026], [s * .33, 2.36, 1.08, .018, .018], [s * .36, 2.50, 1.10, .003, .003]], 8, { side: new V3(0, 0, 1) }), (x, y) => y > 2.4 ? _lc.setRGB(.08, .06, .05) : _lc.setRGB(.62, .54, .42), I.head);
  if (L.antlers) for (const s of [-1, 1]) for (const p of [[[.05, 2.18, 1.03], [.12, 2.42, .95], [.22, 2.62, .97], [.24, 2.80, 1.06]], [[.11, 2.38, .96], [.10, 2.50, 1.08], [.09, 2.58, 1.14]], [[.21, 2.60, .97], [.30, 2.70, .92], [.33, 2.78, .92]]]) G.grid(tube(p.map(([x, y, z], i) => [s * x, y, z, .016 * (1 - i / p.length * .9), .016 * (1 - i / p.length * .9)]), 6, { side: new V3(0, 0, 1) }), 0xc8b48c, I.head);
  // crina e topete: mechas sobre a crista
  if (horse) {
    G.grid(tube([[0, 1.72, .50, .018, .05], [0, 1.90, .68, .022, .06], [0, 2.06, .82, .022, .06], [0, 2.20, .95, .022, .055], [0, 2.26, 1.05, .016, .035]], 7), mane, neckW);
    for (let k = 0; k < 20; k++) { const t = k / 19, y = lerp(1.74, 2.24, t), z = lerp(.52, 1.02, t), l = lerp(.20, .30, Math.sin(t * 3)) * rnd(.85, 1.15), s = k % 5 === 4 ? -1 : 1, bw = nk * lerp(.13, .08, t); G.grid(tube([[0, y + .03, z, .022, .034], [s * (bw * .62), y - .01, z + .012, .013, .054], [s * (bw + .022), y - l * .55, z + .02, .010, .046], [s * (bw + .030), y - l, z + rnd(.02, .05), .002, .006]], 6), (x, py) => _lc.copy(mane).multiplyScalar(.7 + .6 * vnoise(k * 7.3, py * 30)), neckW); }
    for (let k = 0; k < 3; k++) G.grid(tube([[(k - 1) * .015, 2.25, 1.06, .016, .016], [(k - 1) * .028, 2.20, 1.14, .017, .012], [(k - 1) * .034, 2.10, 1.215 + k * .006, .003, .004]], 5), mane, I.head);
  }
  // cauda
  if (horse || cow || cat) { const th = cow || cat ? .32 : 1, tl = cat ? .8 : 1; for (let k = 0; k < (horse ? 7 : 1); k++) { const a = k / 7 * TAU, dx = horse ? Math.cos(a) * .030 : 0, dz = horse ? Math.sin(a) * .03 : 0; G.grid(tube([[0, 1.53, -.93, .030, .030], [dx * .6, 1.50, -1.03 + dz * .4, .034 * th, .034 * th], [dx, 1.32, -1.10 + dz, .038 * th, .040 * th], [dx * 1.6, 1.02, -1.10 + dz * 1.4, .040 * th, .042 * th], [dx * 1.4, 1.32 - .62 * tl, -1.06 + dz, cow ? .035 : .028 * th, cow ? .035 : .030 * th], [dx, 1.32 - .74 * tl, -1.04, .003, .003]], 6), cat ? fur : (x, y) => _lc.copy(mane).multiplyScalar(.75 + .5 * vnoise(k * 5 + 3, y * 24)), I.tail); } }
  else G.grid(tube([[0, 1.50, -.95, .030, .030], [0, 1.47, -1.05, .036, .026], [0, 1.38, -1.09, .004, .004]], 7), deer ? 0xe8e0d0 : fur, I.tail);
  // pernas
  for (const k of LEGS) {
    const fr = k[0] === 'F', s = k[1] === 'L' ? 1 : -1, up = I['up' + k], lo = I['lo' + k], hf = I['hf' + k], lw = K.lw, X = s * (fr ? .165 : .172), kw = K.bw;
    const path = fr ? [[X * .72 * kw, 1.44, .52, .075, .15], [X * .9 * kw, 1.28, .57, .098, .165], [X, 1.10, .625, .086, .128], [X, .94, .645, .064, .088], [X, .80, .655, .050, .066], [X, .725, .662, .049, .060], [X, .64, .660, .036, .046], [X, .46, .660, .031, .042], [X, .31, .660, .032, .043], [X, .235, .664, .042, .051], [X, .18, .680, .035, .040], [X, .125, .700, .040, .046], [X, .09, .706, .046, .052]]
      : [[X * .72 * kw, 1.48, -.62, .10, .23], [X * .9 * kw, 1.30, -.64, .135, .255], [X, 1.12, -.645, .122, .215], [X, .96, -.675, .086, .145], [X, .84, -.725, .058, .092], [X, .745, -.775, .046, .074], [X, .67, -.775, .042, .060], [X, .50, -.750, .034, .046], [X, .32, -.725, .034, .045], [X, .235, -.712, .043, .053], [X, .18, -.692, .036, .041], [X, .125, -.672, .040, .046], [X, .09, -.665, .046, .052]];
    path.forEach((q, i) => { const e = lerp(kw, lw, sstep(1, 5, i)); q[3] *= e; q[4] *= e; }); path.reverse();
    const w = (x, y) => { const b = sstep(1.08, 1.36, y) * .85, l = sstep(fr ? .80 : .82, fr ? .66 : .68, y), f = sstep(.27, .17, y); return [[up, (1 - l) * (1 - b)], [I.body, b], [lo, l * (1 - f)], [hf, l * f]]; }, sock = L.sock && L.sock.includes(k);
    G.grid(tube(path, 12), (x, y, z, n) => { fur(x, y, z, n); if (sock && y < .46) _lc.setRGB(.78, .74, .66); else _lc.lerp(pts, sstep(.92, .55, y) * .9); return _lc; }, w, { uv: 1.2 });
    const hz = path[0][2]; if (cat) P('sph:8:6', C, X, .055, hz + .03, .12 * lw, .10, .17 * lw, hf); else G.grid(tube([[X, .005, hz + .022, .005, .005], [X, .004, hz + .022, .062 * lw, .072 * lw], [X, .055, hz + .012, .055 * lw, .064 * lw], [X, .11, hz - .002, .046 * lw, .052 * lw]], 12), 0x1c1613, hf);
  }
  if (L.saddle) {
    const top = (z0, z1, n, a, off, N = 17) => { const R = []; for (let i = 0; i <= n; i++) { const r = []; for (let j = 0; j < N; j++) r.push(sec(lerp(z0, z1, i / n), lerp(-a, a, j / (N - 1)), off)); R.push(r); } return R; }, bl = lin(L.blanket), b2 = bl.clone().lerp(lin(0xf0e0c0), .6), le = lin(0x6a3c20), ld = lin(0x3c2212);
    G.grid(top(-.46, .40, 10, 1.30, .012), (x, y, z) => Math.abs(Math.abs(z + .03) - .36) < .035 || (Math.abs(z + .03) > .22 && Math.abs(z + .03) < .25) ? b2 : bl, I.body, { wrap: false, flip: true });
    G.grid(top(-.34, .27, 8, .95, .030), (x, y, z, n) => _lc.copy(le).multiplyScalar(.8 + .4 * vnoise(x * 20 + 30, z * 20 + 30)), I.body, { wrap: false, flip: true });
    G.grid(tube([[0, 1.80, -.36, .10, .02], [0, 1.83, -.335, .17, .075], [0, 1.775, -.25, .185, .060], [0, 1.735, -.08, .150, .050], [0, 1.745, .08, .120, .050], [0, 1.79, .19, .095, .075], [0, 1.83, .235, .060, .060], [0, 1.84, .26, .02, .02]], 14), (x, y, z, n) => _lc.copy(le).multiplyScalar(.75 + .35 * n.y + .2 * vnoise(x * 24 + 9, z * 24 + 9)), I.body, { uv: 2 });
    P('cyl:0.6:0.4:8', ld, 0, 1.915, .225, .045, .09, .045, I.body, .2); G.grid(rings([[0, 1, 1], [1, 1, 1]], 4).map((r, i) => { const o = []; for (let j = 0; j < 24; j++) o.push(sec(.06 + i * .07, j / 24 * TAU, .008)); return o; }), ld, I.body, { flip: true });
    for (const s of [-1, 1]) {
      G.grid(tube([[s * .20, 1.68, .02, .010, .075], [s * .305, 1.50, .035, .010, .085], [s * .325, 1.32, .045, .010, .060], [s * .325, 1.19, .05, .008, .022]], 8), le, I.body); P('tor:0.12:5:12', 0x9a8a68, s * .325, 1.12, .05, .13, .14, .3, I.body, 0, HP);
      P('sph:10:8', ld, s * .27, 1.50, -.52, .15, .32, .30, I.body, 0, 0, s * .12); P('box', le, s * .315, 1.57, -.52, .06, .14, .24, I.body, 0, 0, s * .12); P('box', 0xc9a040, s * .345, 1.52, -.52, .012, .03, .025, I.body, 0, 0, 0, { jit: 0 }); // alforjes
      G.grid(tube([[s * .062, 1.80, 1.42, .005, .008], [s * .10, 1.80, 1.12, .005, .008], [s * .135, 1.84, .80, .005, .008], [s * .09, 1.90, .46, .005, .008], [0, 1.905, .30, .005, .008]], 5), ld, (x, y, z) => { const h = sstep(1.05, 1.35, z), b = sstep(.7, .35, z); return [[I.head, h], [I.body, b], [I.neck, Math.max(0, 1 - h - b)]]; });
      G.grid(tube([[s * .072, 2.17, 1.06, .004, .009], [s * .095, 2.02, 1.12, .004, .009], [s * .068, 1.80, 1.41, .004, .009]], 5), ld, I.head);
    }
    P('cyl:0.5:0.5:4', 0x9a8a68, 0, 1.80, 1.42, .008, .14, .008, I.head, 0, 0, HP); for (const t of [.62, .16]) G.grid(tube([H(t, .070 + (t < .3 ? .03 : 0), .092 + (t < .3 ? .045 : 0)), H(t + .04, .069 + (t < .3 ? .03 : 0), .090 + (t < .3 ? .045 : 0))], 14, { sq: 1.15 }), ld, I.head);
  }
  return G.geometry();
}
