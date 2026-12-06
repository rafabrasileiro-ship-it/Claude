/* Cabra Macho — pessoas e animais: esqueleto, malha com pele (uma chamada de desenho por personagem)
   e animação procedural: passada com impulso, corrida, inclinação nas curvas, mira com IK nos braços,
   recuo, recarga, reação a tiro, queda com física simples, montaria e as quatro marchas do cavalo. */
'use strict';

/* ---------- malha com pele montada a partir de peças ---------- */
class SkinGeo {
  constructor() { this.p = []; this.n = []; this.c = []; this.u = []; this.si = []; this.sw = []; }
  add(key, col, m, w, o = {}) {
    const g = unitGeo(key), P = g.attributes.position.array, N = g.attributes.normal.array, e = m.elements;
    _nm.getNormalMatrix(m); const ne = _nm.elements, c = typeof col === 'number' ? lin(col) : col;
    const j = 1 + (Math.random() * 2 - 1) * (o.jit === undefined ? .035 : o.jit);
    for (let i = 0; i < P.length; i += 3) {
      const x = P[i], y = P[i + 1], z = P[i + 2];
      const wx = e[0] * x + e[4] * y + e[8] * z + e[12], wy = e[1] * x + e[5] * y + e[9] * z + e[13], wz = e[2] * x + e[6] * y + e[10] * z + e[14];
      let nx = ne[0] * N[i] + ne[3] * N[i + 1] + ne[6] * N[i + 2], ny = ne[1] * N[i] + ne[4] * N[i + 1] + ne[7] * N[i + 2], nz = ne[2] * N[i] + ne[5] * N[i + 1] + ne[8] * N[i + 2];
      const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      this.p.push(wx, wy, wz); this.n.push(nx, ny, nz);
      const sh = o.dark ? 1 - o.dark * sstep(o.y0, o.y1, wy) : 1;
      this.c.push(c.r * j * sh, c.g * j * sh, c.b * j * sh);
      const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
      if (ax >= ay && ax >= az) this.u.push(wz * 2.5, wy * 2.5); else if (ay >= az) this.u.push(wx * 2.5, wz * 2.5); else this.u.push(wx * 2.5, wy * 2.5);
      const ws = typeof w === 'number' ? [[w, 1]] : w(wx, wy, wz);
      let s = 0; for (const q of ws) s += q[1];
      for (let k = 0; k < 4; k++) { const q = ws[k]; this.si.push(q ? q[0] : 0); this.sw.push(q ? q[1] / s : 0); }
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4));
    g.computeBoundingSphere(); g.boundingSphere.radius += 1;
    return g;
  }
}
// peso suave ao longo de um segmento: metade do peso vai para o osso pai perto da junta de cima
// e para o osso filho perto da junta de baixo (cotovelos e joelhos sem quebra)
function seg(b, pb, cb, ax, ay, az, bx, by, bz, r0 = .22, r1 = .8) {
  const dx = bx - ax, dy = by - ay, dz = bz - az, l2 = dx * dx + dy * dy + dz * dz;
  return (x, y, z) => {
    const t = clamp(((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / l2, 0, 1);
    const wp = pb === null ? 0 : .5 * (1 - sstep(0, r0, t)), wc = cb === null ? 0 : .5 * sstep(r1, 1, t), out = [[b, 1 - wp - wc]];
    if (wp > 0) out.push([pb, wp]); if (wc > 0) out.push([cb, wc]); return out;
  };
}
// esqueleto a partir de posições absolutas (pose de ligação)
function makeBones(def) {
  const names = Object.keys(def), bones = [], map = {}, idx = {};
  names.forEach((n, i) => { const b = new THREE.Bone(); b.name = n; bones.push(b); map[n] = b; idx[n] = i; });
  for (const n of names) {
    const [par, x, y, z] = def[n];
    if (par) { const q = def[par]; map[n].position.set(x - q[1], y - q[2], z - q[3]); map[par].add(map[n]); } else map[n].position.set(x, y, z);
  }
  return { bones, map, idx };
}
// cilindro unitário (eixo y) alinhado de A (baixo) até B (cima)
function alignRx(a, b) { return Math.atan2(b[3] - a[3], b[2] - a[2]); }

/* ---------- IK de dois ossos (braços) ---------- */
const _ia = new V3(), _ib = new V3(), _ic = new V3(), _it = new V3(), _ip = new V3(), _ie = new V3(), _iu = new V3(), _iv = new V3();
const _iq = new THREE.Quaternion(), _iw = new THREE.Quaternion(), _ipq = new THREE.Quaternion();
function rotateBoneTo(bone, from, to) {
  _iq.setFromUnitVectors(from, to); bone.getWorldQuaternion(_iw); _iq.multiply(_iw);
  bone.parent.getWorldQuaternion(_ipq).invert(); bone.quaternion.copy(_ipq.multiply(_iq));
  bone.updateMatrixWorld(true);
}
function ik2(A, Bn, C, target, pole) {
  _ia.setFromMatrixPosition(A.matrixWorld); _ib.setFromMatrixPosition(Bn.matrixWorld); _ic.setFromMatrixPosition(C.matrixWorld);
  const la = _ia.distanceTo(_ib), lb = _ib.distanceTo(_ic);
  _it.copy(target).sub(_ia); const d = clamp(_it.length(), Math.abs(la - lb) + 1e-3, la + lb - 1e-3); _it.normalize();
  const cosA = clamp((la * la + d * d - lb * lb) / (2 * la * d), -1, 1), sinA = Math.sqrt(1 - cosA * cosA);
  _ip.copy(pole).sub(_ia); _ip.addScaledVector(_it, -_ip.dot(_it)); if (_ip.lengthSq() < 1e-8) _ip.set(0, -1, 0); _ip.normalize();
  _ie.copy(_ia).addScaledVector(_it, la * cosA).addScaledVector(_ip, la * sinA);
  rotateBoneTo(A, _iu.subVectors(_ib, _ia).normalize(), _iv.subVectors(_ie, _ia).normalize());
  _ib.setFromMatrixPosition(Bn.matrixWorld); _ic.setFromMatrixPosition(C.matrixWorld);
  rotateBoneTo(Bn, _iu.subVectors(_ic, _ib).normalize(), _iv.copy(_ia).addScaledVector(_it, d).sub(_ib).normalize());
}

/* ---------- gente ---------- */
const HUM_DEF = {
  hips: [null, 0, .95, 0], spine: ['hips', 0, 1.07, 0], chest: ['spine', 0, 1.28, 0], neck: ['chest', 0, 1.5, 0], head: ['neck', 0, 1.6, 0], hat: ['head', 0, 1.8, 0],
  armR: ['chest', -.2, 1.44, 0], foreR: ['armR', -.2, 1.15, 0], handR: ['foreR', -.2, .89, 0],
  armL: ['chest', .2, 1.44, 0], foreL: ['armL', .2, 1.15, 0], handL: ['foreL', .2, .89, 0],
  thighR: ['hips', -.1, .92, 0], shinR: ['thighR', -.1, .5, 0], footR: ['shinR', -.1, .085, 0],
  thighL: ['hips', .1, .92, 0], shinL: ['thighL', .1, .5, 0], footL: ['shinL', .1, .085, 0],
  coat: ['hips', 0, 1.0, -.05],
};
const LOOK_DEF = { skin: 0xc68a62, hair: 0x2a1a10, shirt: 0xd8cbb0, pants: 0x4a3a2c, boots: 0x3a2416, hat: 0x6b4a2c, hatType: 'cowboy', band: 0x2a1a10, belt: true, wide: 1 };
// peças do chapéu: [geo, cor, x, y, z, sx, sy, sz, rx, ry, rz]
function hatParts(L) {
  const c = L.hat, dk = mixHex(c, 0x000000, .35), b = L.band, T = L.hatType;
  if (T === 'cowboy') return [['cyl:0.5:0.5:16', c, 0, 1.815, -.005, .47, .024, .43], ['box', c, .205, 1.833, -.005, .09, .02, .3, 0, 0, .45], ['box', c, -.205, 1.833, -.005, .09, .02, .3, 0, 0, -.45],
    ['cyl:0.42:0.5:10', c, 0, 1.895, -.005, .25, .15, .235], ['box', dk, 0, 1.968, -.005, .035, .03, .16], ['cyl:0.5:0.5:10', b, 0, 1.842, -.005, .255, .032, .24]];
  if (T === 'couro') return [['cyl:0.5:0.5:16', c, 0, 1.815, -.005, .46, .022, .4], ['box', c, .22, 1.87, -.005, .1, .02, .3, 0, 0, .95], ['box', c, -.22, 1.87, -.005, .1, .02, .3, 0, 0, -.95],
    ['cyl:0.45:0.5:12', c, 0, 1.885, -.005, .26, .13, .22], ['cyl:0.5:0.5:12', dk, 0, 1.835, -.005, .265, .03, .23], ['sph:5:3', 0xe0c050, 0, 1.925, .125, .05, .05, .02], ['sph:5:3', 0xe0c050, .17, 1.86, .1, .035, .035, .02], ['sph:5:3', 0xe0c050, -.17, 1.86, .1, .035, .035, .02]];
  if (T === 'palha') return [['cyl:0.5:0.5:16', c, 0, 1.81, 0, .52, .02, .5], ['cyl:0.42:0.5:10', c, 0, 1.87, 0, .24, .1, .24], ['cyl:0.5:0.5:10', b, 0, 1.84, 0, .25, .025, .25]];
  if (T === 'kepi') return [['cyl:0.5:0.5:14', c, 0, 1.85, 0, .24, .1, .25], ['box', dk, 0, 1.805, .15, .22, .02, .1], ['cyl:0.5:0.5:12', b, 0, 1.835, 0, .245, .025, .255]];
  if (T === 'flat') return [['cyl:0.5:0.5:16', c, 0, 1.815, 0, .45, .022, .43], ['cyl:0.48:0.5:12', c, 0, 1.88, 0, .23, .12, .23], ['cyl:0.5:0.5:12', b, 0, 1.835, 0, .235, .03, .235]];
  if (T === 'bowler') return [['sph:10:6', c, 0, 1.85, 0, .22, .19, .235], ['cyl:0.5:0.5:14', c, 0, 1.812, 0, .3, .022, .31], ['cyl:0.5:0.5:12', b, 0, 1.83, 0, .225, .03, .24]];
  if (T === 'sombrero') return [['cyl:0.5:0.5:18', c, 0, 1.82, 0, .8, .03, .8], ['tor:0.12:4:18', c, 0, 1.835, 0, .8, .8, .5, HP], ['cyl:0.3:0.5:10', c, 0, 1.96, 0, .27, .29, .27], ['cyl:0.5:0.5:10', b, 0, 1.85, 0, .27, .04, .27]];
  if (T === 'bonnet') return [['sph:10:6', c, 0, 1.76, -.025, .25, .22, .26], ['cyl:0.5:0.5:12', c, 0, 1.79, .1, .3, .02, .18, -.55], ['box', b, 0, 1.78, -.13, .2, .05, .05]];
  return [];
}
function buildHumanGeo(L, I) {
  const G = new SkinGeo(), W = L.wide || 1;
  const P = (key, col, x, y, z, sx, sy, sz, w, rx = 0, ry = 0, rz = 0, o) => G.add(key, col, mtx(x, y, z, rx, ry, rz, sx, sy, sz), w, o);
  const sleeve = L.sleeve || L.coat || L.shirt, torso = L.shirt;
  // pernas e botas
  for (const s of [-1, 1]) {
    const x = .1 * s, TH = I[s < 0 ? 'thighR' : 'thighL'], SH = I[s < 0 ? 'shinR' : 'shinL'], FT = I[s < 0 ? 'footR' : 'footL'];
    P('cyl:0.5:0.42:8', L.pants, x, .715, 0, .155 * W, .46, .16, seg(TH, I.hips, SH, x, .93, 0, x, .5, 0));
    P('cyl:0.5:0.38:8', L.pants, x, .31, 0, .12, .43, .125, seg(SH, TH, FT, x, .5, 0, x, .085, 0));
    P('cyl:0.5:0.47:8', L.boots, x, .205, .005, .13, .27, .14, seg(SH, null, FT, x, .5, 0, x, .085, 0, .2, .86));
    P('box', L.boots, x, .052, .05, .105, .1, .26, FT); P('box', 0x1a100a, x, .012, .055, .11, .026, .27, FT, 0, 0, 0, { jit: 0 });
    if (L.spurs) P('tor:0.2:4:8', 0xb8a888, x, .07, -.095, .07, .07, .07, FT, 0, HP);
  }
  // tronco
  P('cyl:0.5:0.5:8', L.pants, 0, .965, 0, .35 * W, .2, .23, I.hips);
  P('cyl:0.5:0.5:8', torso, 0, 1.15, 0, .33 * W, .27, .21, seg(I.spine, I.hips, I.chest, 0, 1.0, 0, 0, 1.32, 0));
  P('cyl:0.5:0.44:8', torso, 0, 1.37, 0, .4 * W, .28, .24, I.chest);
  for (const s of [-1, 1]) P('sph:8:6', sleeve, s * .185, 1.44, 0, .15, .14, .15, () => [[I[s < 0 ? 'armR' : 'armL'], .55], [I.chest, .45]]);
  P('cyl:0.5:0.5:8', L.skin, 0, 1.545, .005, .1, .14, .1, seg(I.neck, I.chest, I.head, 0, 1.48, 0, 0, 1.62, 0));
  // cabeça
  P('sph:12:9', L.skin, 0, 1.7, .012, .205, .25, .225, I.head);
  P('box', L.skin, 0, 1.617, .035, .14, .07, .13, I.head);
  P('box', mixHex(L.skin, 0x000000, .12), 0, 1.69, .124, .035, .055, .045, I.head);
  for (const s of [-1, 1]) {
    P('box', 0x1a1410, s * .046, 1.715, .118, .032, .018, .008, I.head, 0, 0, 0, { jit: 0 });
    P('box', L.hair, s * .046, 1.737, .117, .05, .012, .01, I.head);
    P('sph:6:4', L.skin, s * .105, 1.7, 0, .03, .065, .045, I.head);
  }
  if (!L.bald) P('sph:10:6', L.hair, 0, 1.745, -.018, .218, .2, .228, I.head);
  if (L.female) P('box', L.hair, 0, 1.58, -.085, .2, .3, .07, I.head);
  if (L.must) { P('box', L.must, 0, 1.651, .116, .13, .026, .03, I.head); for (const s of [-1, 1]) P('box', L.must, s * .064, 1.632, .113, .028, .05, .022, I.head); }
  if (L.beard) P('box', L.beard, 0, 1.6, .075, .155, .1, .1, I.head);
  if (L.mask) { P('box', L.mask, 0, 1.63, .03, .224, .118, .21, I.head); P('cone:3', L.mask, 0, 1.555, .1, .15, .1, .04, I.head, Math.PI); }
  if (L.scarf && !L.poncho) { P('cyl:0.5:0.5:8', L.scarf, 0, 1.52, 0, .15, .05, .15, I.neck); P('cone:3', L.scarf, 0, 1.47, .075, .11, .1, .03, I.chest, Math.PI); }
  if (L.bandolier) { // cartucheiras cruzadas no peito
    for (const sd of [-1, 1]) { P('box', L.bandolier, 0, 1.3, .105, .075, .62, .035, I.chest, 0, 0, sd * .62); for (let k = -2; k <= 2; k++) P('box', 0xc9a227, k * .062 * sd, 1.3 + k * .075, .13, .03, .045, .02, I.chest, 0, 0, sd * .62, { jit: 0 }); }
  }
  if (L.glasses) for (const sd of [-1, 1]) P('cyl:0.5:0.5:10', 0x1a1a1a, sd * .06, 1.715, .126, .06, .01, .06, I.head, HP);
  // braços
  for (const s of [-1, 1]) {
    const x = .2 * s, AR = I[s < 0 ? 'armR' : 'armL'], FO = I[s < 0 ? 'foreR' : 'foreL'], HA = I[s < 0 ? 'handR' : 'handL'];
    P('cyl:0.5:0.42:8', sleeve, x, 1.295, 0, .12, .32, .125, seg(AR, I.chest, FO, x, 1.44, 0, x, 1.15, 0));
    P('cyl:0.46:0.38:8', sleeve, x, 1.025, 0, .105, .285, .105, seg(FO, AR, HA, x, 1.15, 0, x, .89, 0));
    P('box', L.glove || L.skin, x, .826, .008, .07, .14, .09, HA); P('box', L.glove || L.skin, x - s * .012, .86, .052, .03, .07, .035, HA);
  }
  // roupas
  if (L.vest) {
    const w = seg(I.chest, I.spine, null, 0, 1.2, 0, 0, 1.42, 0, .6), vz = L.coat ? .143 : .118, vs = L.coat ? .07 : .098;
    for (const s of [-1, 1]) { P('box', L.vest, s * vs, 1.3, vz, L.coat ? .13 : .18, .33, .026, w); P('box', mixHex(L.vest, 0x000000, .3), s * .05, 1.4, vz + .012, .03, .14, .01, I.chest, 0, 0, s * .4); }
    if (!L.coat) P('box', L.vest, 0, 1.3, -.118, .37, .33, .026, w);
    for (let k = 0; k < 3; k++) P('box', 0xc9a227, .02, 1.22 + k * .07, vz + .015, .015, .015, .01, w, 0, 0, 0, { jit: 0 });
  }
  if (L.apron) P('box', L.apron, 0, 1.08, .128, .3, .5, .02, seg(I.spine, I.hips, I.chest, 0, .85, 0, 0, 1.35, 0));
  if (L.badge) for (const r of [0, .785]) P('box', 0xd8b440, .1, 1.39, L.vest ? .137 : .126, .05, .05, .01, I.chest, 0, 0, r, { jit: 0 });
  if (L.coat) {
    P('cyl:0.5:0.44:8', L.coat, 0, 1.37, 0, .425 * W, .3, .262, I.chest);
    P('cyl:0.5:0.5:8', L.coat, 0, 1.14, 0, .36 * W, .27, .235, seg(I.spine, I.hips, I.chest, 0, 1.0, 0, 0, 1.32, 0));
    P('cyl:0.72:1:10', L.coat, 0, .73, -.012, .32 * W, .64, .255, I.coat);
    P('box', mixHex(L.coat, 0x000000, .2), 0, 1.5, -.06, .32, .1, .15, I.chest, -.3);
  }
  if (L.poncho) {
    const top = .184, bot = .46, y0 = 1.515, H = .52, r = y => top + (bot - top) * (y0 - y) / H;
    P('cyl:0.4:1:10', L.poncho, 0, y0 - H / 2, 0, bot * W, H, bot * .72, I.chest);
    const band = (ya, yb, col) => { const ra = r(ya) * 1.012, rb = r(yb) * 1.012; P(`cyl:${(ra / rb).toFixed(3)}:1:10`, col, 0, (ya + yb) / 2, 0, rb * W, ya - yb, rb * .72, I.chest, 0, 0, 0, { jit: 0 }); };
    if (L.stripe) { band(1.105, 1.06, L.stripe); band(1.04, 1.025, L.stripe2 || L.stripe); }
    P('cyl:0.5:0.5:10', L.poncho, 0, 1.52, 0, .2, .05, .16, I.chest);
    if (L.scarf) P('cone:3', L.scarf, 0, 1.47, .1, .12, .1, .03, I.chest, Math.PI);
  }
  if (L.dress) { P('cyl:0.42:1:12', L.dress, 0, .6, 0, .44, 1.0, .4, I.coat); P('cyl:0.5:0.5:10', mixHex(L.dress, 0xffffff, .25), 0, .11, 0, .44, .05, .4, I.coat); }
  if (L.belt) {
    P('cyl:0.5:0.5:10', 0x3a2414, 0, .915, 0, .372 * W, .055, .245, I.hips); P('box', 0xc9a227, 0, .915, .125, .05, .04, .01, I.hips, 0, 0, 0, { jit: 0 });
    P('box', 0x4a2a16, -.218, .82, .02, .05, .2, .1, I.hips);
    for (let k = 0; k < 6; k++) P('box', 0xc9a227, .05 + k * .028, .915, .122 - k * .008, .012, .03, .01, I.hips, 0, -.1 * k, 0, { jit: 0 });
  }
  for (const h of hatParts(L)) P(h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], I.hat, h[8] || 0, h[9] || 0, h[10] || 0);
  return G.geometry();
}
// chapéu solto (quando voa da cabeça)
function makeLooseHat(L) {
  const b = new Batch();
  for (const h of hatParts(L)) b.add(unitGeo(h[0]), mtx(h[2], h[3] - 1.84, h[4], h[8] || 0, h[9] || 0, h[10] || 0, h[5], h[6], h[7]), lin(h[1]), { ao: false });
  const m = b.mesh(MAT.plain, true, false); m.matrixAutoUpdate = true; return m;
}

const HUM_MAT = new THREE.MeshLambertMaterial({ vertexColors: true, skinning: true, map: TEX.grain });
const QUAD_MAT = new THREE.MeshLambertMaterial({ vertexColors: true, skinning: true, map: TEX.grain });

// pega das armas no referencial do peito: [x, y, z, rx, ry, rz]; esquerda = mão de apoio no referencial da arma
const GRIP = {
  revolver: { aim: [-.13, .2, .5, 0, .04, 0], low: [-.21, -.42, .12, 1.15, 0, 0], rel: [-.04, -.05, .3, -.65, .3, .7], left: null, hip: [-.24, .14, .2, -.1, .05, 0] },
  // armas longas: o peito gira -0,55 rad (ombro esquerdo à frente) e a arma compensa no referencial do peito
  rifle: { aim: [.06, .19, .29, 0, .57, 0], low: [-.15, -.2, .26, .6, .45, 0], rel: [-.06, -.08, .3, -.35, .35, .55], left: [0, -.03, .26], hip: [-.1, -.02, .32, .1, .3, 0] },
  mauser: { aim: [.06, .19, .29, 0, .57, 0], low: [-.15, -.2, .26, .6, .45, 0], rel: [-.06, -.08, .3, -.35, .35, .55], left: [0, -.03, .3], hip: [-.1, -.02, .32, .1, .3, 0] },
  peixeira: { aim: [-.13, .2, .5, 0, .04, 0], low: [-.21, -.42, .12, 1.15, 0, 0], rel: [-.04, -.05, .3, -.65, .3, .7], left: null, hip: [-.24, .14, .2, -.1, .05, 0] },
  shotgun: { aim: [.06, .19, .28, 0, .57, 0], low: [-.15, -.2, .26, .6, .45, 0], rel: [-.04, -.1, .3, -.3, .3, .5], left: [0, -.03, .24], hip: [-.1, -.02, .3, .1, .3, 0] },
};
const _gm = new THREE.Matrix4(), _gm2 = new THREE.Matrix4(), _gq = new THREE.Quaternion(), _gq2 = new THREE.Quaternion(), _ge = new THREE.Euler(), _gp = new V3(), _gs = new V3(1, 1, 1), _gp2 = new V3(), _gpole = new V3();
const GUN_IN_HAND = new THREE.Matrix4().compose(new V3(0, -.075, .025), new THREE.Quaternion().setFromEuler(new THREE.Euler(HP, 0, 0)), new V3(1, 1, 1));
const HAND_FROM_GUN = GUN_IN_HAND.clone().invert();

class Human {
  constructor(look = {}) {
    this.look = Object.assign({}, LOOK_DEF, look);
    const R = makeBones(HUM_DEF); this.B = R.map; this.bones = R.bones;
    this.mesh = new THREE.SkinnedMesh(buildHumanGeo(this.look, R.idx), HUM_MAT);
    this.mesh.add(R.bones[0]); this.mesh.bind(new THREE.Skeleton(R.bones));
    this.mesh.castShadow = true; this.mesh.receiveShadow = true;
    this.body = new THREE.Group(); this.body.add(this.mesh);
    this.root = new THREE.Group(); this.root.add(this.body); scene.add(this.root);
    this.rest = {}; this.E = {}; for (const b of R.bones) { this.rest[b.name] = b.position.clone(); this.E[b.name] = new THREE.Euler(); }
    this.scale = this.look.scale || 1; this.root.scale.setScalar(this.scale);
    this.speed = 0; this.moveAng = 0; this.turn = 0; this.phase = Math.random() * TAU; this.t = Math.random() * 20; this.lean = 0; this.accel = 0;
    this.aim = 0; this.aimPitch = 0; this.aimYaw = 0; this.weapon = null; this.drawn = 0; this.recoil = 0; this.reload = 0; this.hipFire = 0;
    this.ride = 0; this.rideBounce = 0; this.dead = false; this.fall = 0; this.fallV = 0; this.fallAxis = new V3(1, 0, 0); this.limp = 0;
    this.hit = 0; this.hitX = 0; this.hitZ = 0; this.lookYaw = 0; this.lookPitch = 0; this.gesture = null; this.gw = 0; this.hatOn = this.look.hatType !== 'none';
    this.guns = {}; this.gunHand = null; this.gunHolster = null; this.gunBack = null; this.lod = 0;
  }
  setPos(x, y, z, yaw) { this.root.position.set(x, y, z); if (yaw !== undefined) this.root.rotation.y = yaw; }
  get pos() { return this.root.position; }
  get yaw() { return this.root.rotation.y; }
  // armas: objeto na mão, outro no coldre (revólver) e outro nas costas (arma longa)
  equip(kind, models) {
    for (const o of [this.gunHand, this.gunHolster, this.gunBack]) if (o && o.parent) o.parent.remove(o);
    this.weapon = kind; this.gunHand = this.gunHolster = this.gunBack = null; if (!kind) return;
    this.gunHand = models.make(kind); this.gunHand.matrixAutoUpdate = false; this.gunHand.matrix.copy(GUN_IN_HAND); this.B.handR.add(this.gunHand);
    if (kind === 'revolver' || kind === 'peixeira') { this.gunHolster = models.make(kind); this.gunHolster.position.set(-.215, -.075, .03); this.gunHolster.rotation.set(HP + .12, 0, 0); this.B.hips.add(this.gunHolster); }
    else { this.gunBack = models.make(kind); this.gunBack.position.set(.12, -.02, -.17); this.gunBack.rotation.set(-HP + .25, 0, .65, 'ZYX'); this.B.chest.add(this.gunBack); }
    this.updateGunVis();
  }
  updateGunVis() { const d = this.drawn > .5; if (this.gunHand) this.gunHand.visible = d; if (this.gunHolster) this.gunHolster.visible = !d; if (this.gunBack) this.gunBack.visible = !d; }
  muzzleWorld(out) {
    if (!this.gunHand || !this.gunHand.visible) { out.copy(this.root.position); out.y += 1.4 * this.scale; return out; }
    this.root.updateMatrixWorld(true); return out.copy(this.gunHand.userData.muzzle).applyMatrix4(this.gunHand.matrixWorld);
  }
  knockHat() {
    if (!this.hatOn) return null; this.hatOn = false;
    this.B.hat.updateMatrixWorld(true); const m = this.B.hat.matrixWorld.clone(); this.B.hat.scale.setScalar(1e-4);
    const h = makeLooseHat(this.look); m.decompose(h.position, h.quaternion, _gp); h.position.y += .04 * this.scale; h.scale.setScalar(this.scale); scene.add(h); return h;
  }
  die(dx, dz, power = 1) { // direção do impacto no mundo
    if (this.dead) return; this.dead = true; this.fall = 0; this.fallV = 1.1 * power + Math.random() * .6; this.drawn = 0; this.updateGunVis();
    const c = Math.cos(-this.root.rotation.y), s = Math.sin(-this.root.rotation.y), lx = dx * c + dz * s, lz = -dx * s + dz * c, L = Math.hypot(lx, lz) || 1;
    let fx = lx / L, fz = lz / L; const side = (Math.random() - .5) * .8; const a = Math.atan2(fx, fz) + side; fx = Math.sin(a); fz = Math.cos(a);
    this.fallAxis.set(fz, 0, -fx); this.fallDirZ = fz;
  }
  revive() { this.dead = false; this.fall = 0; this.fallV = 0; this.body.quaternion.identity(); this.body.position.set(0, 0, 0); this.limp = 0; if (!this.hatOn) { this.hatOn = this.look.hatType !== 'none'; this.B.hat.scale.setScalar(1); } }
  flinch(dx, dz, k = 1) { const c = Math.cos(-this.root.rotation.y), s = Math.sin(-this.root.rotation.y); this.hitX = dx * c + dz * s; this.hitZ = -dx * s + dz * c; this.hit = Math.min(1, this.hit + .8 * k); }

  update(dt) {
    this.t += dt; const E = this.E, B = this.B, R = this.rest;
    for (const k in E) E[k].set(0, 0, 0);
    let hx = 0, hy = 0, hz = 0;
    const v = this.speed / this.scale, mv = sstep(.05, .5, v), run = sstep(2.3, 4.8, v), ride = this.ride, foot = 1 - ride;
    // ---- passada ----
    let dir = 1, hipYaw = 0; const ma = this.moveAng;
    if (mv > 0 && foot > 0) { if (Math.abs(ma) > 1.95) { dir = -1; hipYaw = clamp(angDiff(Math.PI, ma), -.9, .9); } else hipYaw = clamp(ma, -1.15, 1.15); }
    hipYaw *= mv;
    const S = lerp(1.5, 3.35, run); this.phase += dir * TAU * v / S * dt * foot;
    if (mv < .02) this.phase = damp(this.phase, Math.round(this.phase / Math.PI) * Math.PI, 3, dt);
    const p = this.phase, sp = Math.sin(p), cp = Math.cos(p), A = lerp(.42, .74, run) * mv * foot, K = lerp(.6, 1.55, run);
    E.thighL.x = -A * sp; E.thighR.x = A * sp;
    E.shinL.x = mv * foot * (K * Math.pow(Math.max(0, cp), 1.3) + .08 + .22 * run);
    E.shinR.x = mv * foot * (K * Math.pow(Math.max(0, -cp), 1.3) + .08 + .22 * run);
    E.footL.x = -.55 * (E.thighL.x + E.shinL.x) + .35 * Math.max(0, E.thighL.x) * (1 - Math.max(0, cp));
    E.footR.x = -.55 * (E.thighR.x + E.shinR.x) + .35 * Math.max(0, E.thighR.x) * (1 - Math.max(0, -cp));
    const c2 = Math.cos(2 * p);
    hy += mv * foot * (lerp(.022, -.05, run) * c2 - .045 * run);
    hx += -.025 * cp * mv * foot * (1 - run * .6);
    E.hips.y = (-.12 * sp * mv + hipYaw) * foot; E.hips.z = .05 * cp * mv * foot;
    // inclinação: para a frente com a velocidade e o impulso, para o lado nas curvas
    this.lean = damp(this.lean, clamp(-this.turn * v * .05, -.38, .38) * foot, 6, dt);
    const fwd = (lerp(.03, .2, run) * mv + clamp(this.accel * .03, -.12, .15)) * foot;
    E.spine.x = fwd * .5; E.chest.x = fwd * .5; E.hips.z += this.lean * .55; E.spine.z = this.lean * .45;
    E.spine.y = (.08 * sp * mv - hipYaw * .45) * foot; E.chest.y = (.1 * sp * mv - hipYaw * .55) * foot;
    // braços balançando ao contrário das pernas
    const AA = A * .85;
    E.armL.x = AA * sp; E.armR.x = -AA * sp; E.armL.z = .07 + run * .12; E.armR.z = -(.07 + run * .12);
    E.foreL.x = -(lerp(.12, 1.4, run) * mv + .1 + .2 * Math.max(0, -sp) * mv); E.foreR.x = -(lerp(.12, 1.4, run) * mv + .1 + .2 * Math.max(0, sp) * mv);
    // respiração e troca de apoio parado
    const idle = 1 - mv, br = Math.sin(this.t * 1.7) * .022 * idle;
    E.chest.x += br; E.armL.z += br * .5; E.armR.z -= br * .5; hx += Math.sin(this.t * .37) * .018 * idle * foot; E.hips.z += Math.sin(this.t * .37) * .03 * idle * foot;
    // casaco e saia balançando
    E.coat.x = .32 * sstep(0, 6, v) * foot + .05 * Math.sin(2 * p) * mv - .3 * ride;
    // ---- montado ----
    if (ride > 0) {
      const r = ride, b = this.rideBounce;
      E.thighL.x = lerp(E.thighL.x, -1.3, r); E.thighR.x = lerp(E.thighR.x, -1.3, r); E.thighL.z = .42 * r; E.thighR.z = -.42 * r;
      E.shinL.x = lerp(E.shinL.x, 1.45, r); E.shinR.x = lerp(E.shinR.x, 1.45, r); E.footL.x = lerp(E.footL.x, -.25, r); E.footR.x = lerp(E.footR.x, -.25, r);
      E.spine.x += (.08 + b * .5) * r; E.chest.x += -b * .25 * r; E.spine.z += this.lean * r;
      E.armL.x = lerp(E.armL.x, -.5 + b * .3, r); E.armR.x = lerp(E.armR.x, -.5 + b * .3, r); E.foreL.x = lerp(E.foreL.x, -1.05, r); E.foreR.x = lerp(E.foreR.x, -1.05, r);
      E.armL.z = lerp(E.armL.z, .05, r); E.armR.z = lerp(E.armR.z, -.05, r); hy += -.06 * r;
    }
    // ---- gestos ----
    const gw = this.gw = damp(this.gw, this.gesture ? 1 : 0, 6, dt), g = this.gesture || this._lastG;
    if (this.gesture) this._lastG = this.gesture;
    if (gw > .001 && g) {
      const T = this.t;
      if (g === 'handsUp') { E.armL.z = lerp(E.armL.z, 2.55, gw); E.armR.z = lerp(E.armR.z, -2.55, gw); E.foreL.z = .9 * gw; E.foreR.z = -.9 * gw; E.armL.x *= 1 - gw; E.armR.x *= 1 - gw; E.foreL.x *= 1 - gw; E.foreR.x *= 1 - gw; E.head.x += .15 * gw; }
      else if (g === 'cower') { hy -= .42 * gw; E.thighL.x = lerp(E.thighL.x, -1.5, gw); E.thighR.x = lerp(E.thighR.x, -1.5, gw); E.shinL.x = lerp(E.shinL.x, 2.3, gw); E.shinR.x = lerp(E.shinR.x, 2.3, gw); E.footL.x = lerp(E.footL.x, -.6, gw); E.footR.x = lerp(E.footR.x, -.6, gw);
        E.spine.x += .55 * gw; E.chest.x += .35 * gw; E.head.x += .3 * gw; E.armL.x = lerp(E.armL.x, -2.5, gw); E.armR.x = lerp(E.armR.x, -2.5, gw); E.foreL.x = lerp(E.foreL.x, -2.0, gw); E.foreR.x = lerp(E.foreR.x, -2.0, gw); E.armL.z = lerp(E.armL.z, -.25, gw); E.armR.z = lerp(E.armR.z, .25, gw); hz -= .12 * gw; }
      else if (g === 'talk') { E.armR.x = lerp(E.armR.x, -.45 + .25 * Math.sin(T * 2.6), gw); E.foreR.x = lerp(E.foreR.x, -1.1 + .2 * Math.sin(T * 3.1), gw); E.armR.z = lerp(E.armR.z, -.25, gw); E.head.y += .12 * Math.sin(T * .9) * gw; E.head.x += .05 * Math.sin(T * 2.2) * gw; }
      else if (g === 'wipe') { E.armR.x = lerp(E.armR.x, -.95 + .12 * Math.sin(T * 4), gw); E.foreR.x = lerp(E.foreR.x, -.55, gw); E.armR.y = .25 * Math.cos(T * 4) * gw; E.spine.x += .18 * gw; E.head.x += .2 * gw; }
      else if (g === 'drink') { const c = sstep(.2, .5, Math.sin(T * .8)); E.armR.x = lerp(E.armR.x, -.6 - c * .6, gw); E.foreR.x = lerp(E.foreR.x, -1.9 - c * .3, gw); E.armR.z = lerp(E.armR.z, -.3, gw); E.head.x -= .25 * c * gw; }
      else if (g === 'crouch') { hy -= .38 * gw; E.thighL.x = lerp(E.thighL.x, -1.35, gw); E.thighR.x = lerp(E.thighR.x, -1.0, gw); E.shinL.x = lerp(E.shinL.x, 2.1, gw); E.shinR.x = lerp(E.shinR.x, 1.9, gw); E.footL.x = lerp(E.footL.x, -.7, gw); E.footR.x = lerp(E.footR.x, -.8, gw); E.spine.x += .35 * gw; E.head.x -= .2 * gw; hz -= .08 * gw; }
      else if (g === 'skin') { hy -= .45 * gw; E.thighL.x = lerp(E.thighL.x, -1.6, gw); E.thighR.x = lerp(E.thighR.x, -.5, gw); E.shinL.x = lerp(E.shinL.x, 2.2, gw); E.shinR.x = lerp(E.shinR.x, 2.0, gw); E.spine.x += .7 * gw; E.head.x += .3 * gw;
        E.armR.x = lerp(E.armR.x, -1.0 + .25 * Math.sin(T * 7), gw); E.foreR.x = lerp(E.foreR.x, -.6, gw); E.armL.x = lerp(E.armL.x, -.9, gw); E.foreL.x = lerp(E.foreL.x, -.5, gw); }
      else if (g === 'sit') { hy -= .45 * gw; hz -= .1 * gw; E.thighL.x = lerp(E.thighL.x, -1.5, gw); E.thighR.x = lerp(E.thighR.x, -1.5, gw); E.shinL.x = lerp(E.shinL.x, 1.5, gw); E.shinR.x = lerp(E.shinR.x, 1.5, gw); E.spine.x -= .05 * gw; }
    }
    // ---- reação a tiro ----
    this.hit = Math.max(0, this.hit - dt * 3.2);
    if (this.hit > 0) { const h = this.hit * this.hit; E.spine.x += -this.hitZ * .45 * h; E.chest.x += -this.hitZ * .3 * h; E.spine.z += this.hitX * .35 * h; E.head.x += -this.hitZ * .3 * h; E.armL.z += .4 * h; E.armR.z -= .4 * h; }
    // ---- olhar e mira (tronco) ----
    const aim = this.aim, ay = clamp(this.aimYaw, -2.1, 2.1), lg = this.weapon && this.weapon !== 'revolver' && this.weapon !== 'peixeira' && this.drawn > .5 ? aim : 0;
    E.spine.x += -this.aimPitch * .4 * aim; E.chest.x += -this.aimPitch * .45 * aim; E.spine.y += ay * .4 * aim - .1 * lg; E.chest.y += ay * .5 * aim - .45 * lg;
    E.neck.y = (this.lookYaw * .4 - (E.chest.y + E.spine.y) * .25) * (1 - aim) + ay * .1 * aim; E.head.y += this.lookYaw * .6 * (1 - aim) - (E.chest.y + E.spine.y) * .35 * (1 - aim);
    E.head.x += (this.lookPitch * .7 - fwd * .5) * (1 - aim) - this.aimPitch * .15 * aim + .12 * lg; E.head.y += .4 * lg; E.neck.y += .15 * lg; E.head.z += -.12 * lg;
    // ---- morte: cai como tábua girando nos pés, membros moles ----
    if (this.dead) {
      this.fallV += 7.5 * Math.sin(Math.max(.15, this.fall)) * dt; this.fall += this.fallV * dt;
      if (this.fall > 1.52) { this.fall = 1.52; this.fallV = -this.fallV * .22; if (Math.abs(this.fallV) < .25) this.fallV = 0; }
      this.body.quaternion.setFromAxisAngle(this.fallAxis, this.fall);
      const l = this.limp = Math.min(1, this.limp + dt * 3), down = sstep(.8, 1.5, this.fall), back = this.fallDirZ < 0 ? 1 : -1;
      for (const k in E) E[k].x *= 1 - l * .8, E[k].y *= 1 - l * .8, E[k].z *= 1 - l * .8;
      hx *= 1 - l; hy = -.15 * l * (1 - down); hz = 0;
      E.shinL.x = .9 * l * (1 - down * .7); E.shinR.x = .6 * l * (1 - down * .7); E.thighL.x = -.5 * l * (1 - down * .6); E.thighR.x = -.2 * l * (1 - down * .6);
      E.armL.z = .5 * l + 1.0 * down; E.armR.z = -.5 * l - 1.0 * down; E.armL.x = back * .6 * down; E.armR.x = back * .4 * down; E.foreL.x = -.5 * l; E.foreR.x = -.3 * l;
      E.spine.x = -back * .2 * l * (1 - down); E.head.x = -back * .4 * down; E.head.y = .5 * down; this.aim = 0;
    }
    // ---- aplica ----
    for (const k in E) B[k].quaternion.setFromEuler(E[k]);
    B.hips.position.set(R.hips.x + hx, R.hips.y + hy, R.hips.z + hz);
    // ---- arma na mão com IK ----
    if (this.weapon && this.drawn > .5 && !this.dead) this.solveArms(dt);
  }
  solveArms(dt) {
    const G = GRIP[this.weapon], B = this.B; this.root.updateMatrixWorld(true);
    // alvo da pega: baixa -> mira -> recarga, mais o recuo
    const a = this.aim, r = this.reload, k = this.recoil, hf = this.hipFire * (1 - a), src = G.low;
    const t = [0, 0, 0, 0, 0, 0]; for (let i = 0; i < 6; i++) t[i] = lerp(lerp(lerp(src[i], G.hip[i], hf), G.aim[i], a), G.rel[i], r);
    if (this.ride > .5 && a < .5) { t[1] += .3; t[2] += .1; t[3] = -.2; }
    t[3] -= k * .35; t[2] -= k * .07; t[1] += k * .03;
    if (r > 0) t[4] += Math.sin(this.t * 9) * .05 * r;
    _ge.set(t[3], t[4], t[5]); _gq.setFromEuler(_ge);
    _gm.compose(_gp.set(t[0], t[1], t[2]), _gq, _gs);
    _gm2.multiplyMatrices(B.chest.matrixWorld, _gm).multiply(HAND_FROM_GUN); // mão no mundo
    _gp2.setFromMatrixPosition(_gm2);
    _gpole.set(-.7, -.6, -.15).applyMatrix4(B.chest.matrixWorld);
    ik2(B.armR, B.foreR, B.handR, _gp2, _gpole);
    _gm2.decompose(_gp, _gq2, _gp2); B.handR.parent.getWorldQuaternion(_ipq).invert(); B.handR.quaternion.copy(_ipq.multiply(_gq2)); B.handR.updateMatrixWorld(true);
    if (G.left && !(r > .1)) {
      _gp.set(G.left[0], G.left[1], G.left[2]).applyMatrix4(this.gunHand.matrixWorld);
      _gpole.set(.7, -.7, -.1).applyMatrix4(B.chest.matrixWorld);
      ik2(B.armL, B.foreL, B.handL, _gp, _gpole);
    } else if (r > .1) {
      _gp.set(.02, .06 + Math.sin(this.t * 7) * .03, .02).applyMatrix4(this.gunHand.matrixWorld);
      _gpole.set(.7, -.7, -.1).applyMatrix4(B.chest.matrixWorld);
      ik2(B.armL, B.foreL, B.handL, _gp, _gpole);
    }
  }
}

/* ---------- quadrúpedes: cavalo e veado (mesmo esqueleto) ---------- */
const QUAD_DEF = {
  body: [null, 0, 1.38, 0], neck: ['body', 0, 1.6, .72], head: ['neck', 0, 2.1, 1.08], tail: ['body', 0, 1.52, -.88],
  upFL: ['body', .19, 1.2, .64], loFL: ['upFL', .19, .74, .66], hfFL: ['loFL', .19, .2, .66],
  upFR: ['body', -.19, 1.2, .64], loFR: ['upFR', -.19, .74, .66], hfFR: ['loFR', -.19, .2, .66],
  upBL: ['body', .2, 1.24, -.66], loBL: ['upBL', .2, .72, -.76], hfBL: ['loBL', .2, .2, -.7],
  upBR: ['body', -.2, 1.24, -.66], loBR: ['upBR', -.2, .72, -.76], hfBR: ['loBR', -.2, .2, -.7],
};
const LEGS = ['FL', 'FR', 'BL', 'BR'];
function buildQuadGeo(L, I) {
  const G = new SkinGeo(), D = QUAD_DEF, deer = L.kind === 'deer', C = L.coat, pts = L.points || C;
  const P = (key, col, x, y, z, sx, sy, sz, w, rx = 0, ry = 0, rz = 0, o) => G.add(key, col, mtx(x, y, z, rx, ry, rz, sx, sy, sz), w, o);
  const belly = L.belly || C;
  // corpo
  P('sph:12:8', C, 0, 1.36, -.02, deer ? .5 : .64, deer ? .56 : .66, deer ? 1.45 : 1.55, I.body, 0, 0, 0, { dark: -.12, y0: 1.2, y1: 1.7 });
  P('sph:10:8', C, 0, 1.33, .58, deer ? .44 : .56, deer ? .56 : .64, deer ? .5 : .6, I.body);
  P('sph:10:8', C, 0, 1.42, -.6, deer ? .48 : .62, deer ? .54 : .62, deer ? .56 : .66, I.body);
  if (deer) P('sph:10:6', belly, 0, 1.2, 0, .4, .3, 1.2, I.body);
  // pescoço
  const n0 = [0, 0, 1.42, .6], n1 = [0, 0, 2.06, 1.05], na = alignRx(n0, n1), nl = Math.hypot(n1[2] - n0[2], n1[3] - n0[3]);
  P('cyl:0.55:1:8', C, 0, (n0[2] + n1[2]) / 2, (n0[3] + n1[3]) / 2, deer ? .2 : .3, nl + .12, deer ? .28 : .42, seg(I.neck, I.body, I.head, 0, n0[2], n0[3], 0, n1[2], n1[3], .3, .75), na);
  if (!deer) P('box', L.mane, 0, 1.84, .7, .07, nl + .1, .1, seg(I.neck, I.body, I.head, 0, n0[2], n0[3], 0, n1[2], n1[3], .3, .75), na);
  else P('box', belly, 0, 1.64, .92, .12, .45, .1, I.neck, na);
  // cabeça
  const hc = deer ? [0, 1.98, 1.27] : [0, 1.94, 1.29];
  P('cyl:0.62:1:8', C, hc[0], hc[1], hc[2], deer ? .17 : .22, deer ? .5 : .6, deer ? .22 : .3, I.head, 2.214);
  P('sph:8:6', L.muzzle || mixHex(C, 0x000000, .4), 0, deer ? 1.8 : 1.76, deer ? 1.48 : 1.5, deer ? .12 : .19, deer ? .12 : .17, deer ? .16 : .22, I.head);
  for (const s of [-1, 1]) {
    P('cone:4', C, s * (deer ? .1 : .07), 2.22, 1.06, deer ? .1 : .07, deer ? .2 : .16, .05, I.head, 0, 0, -s * (deer ? .7 : .15));
    P('sph:6:4', 0x111111, s * (deer ? .09 : .105), 2.0, 1.22, .04, .05, .05, I.head, 0, 0, 0, { jit: 0 });
  }
  if (L.blaze) P('box', 0xf0ece0, 0, 1.97, 1.36, .07, .03, .42, I.head, 2.214 - HP);
  if (!deer) P('box', L.mane, 0, 2.17, 1.12, .08, .12, .1, I.head);
  if (L.antlers) for (const s of [-1, 1]) {
    P('cyl:0.6:1:5', 0xd8c8a0, s * .1, 2.36, 1.02, .04, .34, .04, I.head, -.3, 0, -s * .5);
    P('cyl:0.6:1:5', 0xd8c8a0, s * .2, 2.56, .92, .035, .3, .035, I.head, -.6, 0, -s * .2);
    P('cyl:0.5:1:5', 0xd8c8a0, s * .18, 2.5, 1.1, .03, .2, .03, I.head, .5, 0, -s * .3);
  }
  // cauda
  if (deer) P('box', 0xf4f0e8, 0, 1.42, -.98, .12, .18, .06, I.tail, .4);
  else P('cyl:0.3:1:6', L.mane, 0, 1.1, -.96, .2, .9, .13, I.tail, .2);
  // pernas
  for (const k of LEGS) {
    const front = k[0] === 'F', a = D['up' + k], b = D['lo' + k], c = D['hf' + k], up = I['up' + k], lo = I['lo' + k], hf = I['hf' + k];
    const ul = Math.hypot(a[2] - b[2], a[3] - b[3]), ll = Math.hypot(b[2] - c[2], b[3] - c[3]);
    const uw = deer ? (front ? .1 : .14) : (front ? .2 : .27), ud = deer ? (front ? .13 : .2) : (front ? .26 : .36), lw = deer ? .05 : .1;
    P(front ? 'cyl:0.5:0.36:8' : 'cyl:0.5:0.3:8', C, a[1], (a[2] + b[2]) / 2 + .04, (a[3] + b[3]) / 2, uw, ul + .12, ud, seg(up, I.body, lo, a[1], a[2], a[3], b[1], b[2], b[3], .25, .82), alignRx(b, a));
    P('cyl:0.5:0.42:8', L.sock && L.sock.includes(k) ? 0xf0ece0 : pts, b[1], (b[2] + c[2]) / 2, (b[3] + c[3]) / 2, lw, ll + .05, lw * 1.1, seg(lo, up, hf, b[1], b[2], b[3], c[1], c[2], c[3], .2, .8), alignRx(c, b));
    P('sph:6:4', pts, c[1], c[2] + .03, c[3], lw * 1.25, lw * 1.2, lw * 1.3, () => [[hf, .5], [lo, .5]]);
    P('cyl:0.42:0.52:8', deer ? 0x2a2420 : 0x2a2420, c[1], .1, c[3] + .01, deer ? .07 : .15, .2, deer ? .08 : .16, hf);
  }
  // arreios
  if (L.saddle) {
    P('box', L.blanket, 0, 1.74, .02, .72, .04, .82, I.body); P('box', mixHex(L.blanket, 0xffffff, .35), 0, 1.745, .02, .74, .02, .2, I.body, 0, 0, 0, { jit: 0 });
    P('box', 0x5a3420, 0, 1.79, .02, .52, .1, .62, I.body); P('box', 0x4a2a18, 0, 1.87, -.24, .44, .13, .1, I.body); P('cyl:0.5:0.5:6', 0x4a2a18, 0, 1.9, .28, .06, .15, .06, I.body);
    for (const s of [-1, 1]) { P('box', 0x3a2414, s * .33, 1.46, .05, .025, .55, .05, I.body); P('box', 0x9a968c, s * .33, 1.17, .05, .06, .04, .13, I.body, 0, 0, 0, { jit: 0 }); }
    P('box', 0x2a1a10, 0, 1.97, .68, .3, .02, .02, I.neck); // rédeas
    for (const s of [-1, 1]) P('box', 0x2a1a10, s * .12, 1.88, .5, .02, .02, .75, I.neck, .55);
  }
  return G.geometry();
}
// marchas: offsets de fase por perna [FL, FR, BL, BR], fração de apoio, ciclo (m), amplitudes
const GAITS = [
  { name: 'passo', ofs: [.25, .75, 0, .5], duty: .62, S: 1.65, amp: .3, flex: .6, bob: .018, pitch: .012, nod: .07, beats: 2 },
  { name: 'trote', ofs: [0, .5, .5, 0], duty: .44, S: 2.75, amp: .42, flex: 1.0, bob: .045, pitch: .015, nod: .035, beats: 2 },
  { name: 'meio-galope', ofs: [.32, .58, 0, .32], duty: .36, S: 4.6, amp: .52, flex: 1.25, bob: .07, pitch: .07, nod: .1, beats: 1 },
  { name: 'galope', ofs: [.46, .58, 0, .1], duty: .28, S: 6.3, amp: .62, flex: 1.45, bob: .085, pitch: .09, nod: .13, beats: 1 },
];
const GAIT_V = [2.7, 6.2, 10.3]; // trocas de marcha (m/s)
const _lp = [0, 0], _lq = [0, 0];
function legPose(g, ph, out) {
  if (ph < g.duty) { const u = ph / g.duty; out[0] = lerp(-g.amp, g.amp, u); out[1] = .06 * Math.sin(u * Math.PI); }
  else { const u = (ph - g.duty) / (1 - g.duty), e = u * u * (3 - 2 * u); out[0] = lerp(g.amp, -g.amp * 1.05, e); out[1] = g.flex * Math.pow(Math.sin(u * Math.PI), .8); }
  return out;
}
class Quad {
  constructor(look = {}) {
    this.look = Object.assign({ kind: 'horse', coat: 0x6b3a1e, mane: 0x1a120c, points: 0x2a1810, blanket: 0x8a2a1c, saddle: true }, look);
    const R = makeBones(QUAD_DEF); this.B = R.map;
    this.mesh = new THREE.SkinnedMesh(buildQuadGeo(this.look, R.idx), QUAD_MAT);
    this.mesh.add(R.bones[0]); this.mesh.bind(new THREE.Skeleton(R.bones)); this.mesh.castShadow = true; this.mesh.receiveShadow = true;
    this.body = new THREE.Group(); this.body.add(this.mesh); this.root = new THREE.Group(); this.root.add(this.body); scene.add(this.root);
    this.rest = {}; this.E = {}; for (const b of R.bones) { this.rest[b.name] = b.position.clone(); this.E[b.name] = new THREE.Euler(); }
    this.scale = this.look.scale || 1; this.root.scale.setScalar(this.scale);
    this.speed = 0; this.turn = 0; this.cycle = Math.random(); this.gait = 0; this.prevGait = 0; this.gBlend = 1; this.t = Math.random() * 30;
    this.lean = 0; this.brake = 0; this.graze = 0; this.grazeT = 3 + Math.random() * 6; this.dead = false; this.fall = 0; this.fallV = 0; this.fallSide = 1; this.bounce = 0; this.alert = 0;
  }
  get pos() { return this.root.position; }
  get yaw() { return this.root.rotation.y; }
  // ponto da sela no mundo (onde vai o quadril do cavaleiro)
  saddle(out) { this.root.updateMatrixWorld(true); return out.set(0, .55, .02).applyMatrix4(this.B.body.matrixWorld); }
  die(dx, dz) {
    if (this.dead) return; this.dead = true; this.fallV = .8;
    const c = Math.cos(-this.root.rotation.y), s = Math.sin(-this.root.rotation.y), lx = dx * c + dz * s; this.fallSide = lx >= 0 ? 1 : -1;
  }
  revive() { this.dead = false; this.fall = 0; this.fallV = 0; this.body.rotation.set(0, 0, 0); this.body.position.set(0, 0, 0); }
  update(dt) {
    this.t += dt; const E = this.E, B = this.B, R = this.rest, v = this.speed / this.scale;
    for (const k in E) E[k].set(0, 0, 0);
    // escolha da marcha com histerese e transição suave
    let g = this.gait; while (g < 3 && v > GAIT_V[g] + .3) g++; while (g > 0 && v < GAIT_V[g - 1] - .3) g--;
    if (g !== this.gait) { this.prevGait = this.gait; this.gait = g; this.gBlend = 0; }
    this.gBlend = Math.min(1, this.gBlend + dt / .35);
    const G1 = GAITS[this.gait], G0 = GAITS[this.prevGait], w = this.gBlend * this.gBlend * (3 - 2 * this.gBlend), mv = sstep(.05, .6, v);
    const S = lerp(G0.S, G1.S, w); this.cycle = (this.cycle + v / S * dt) % 1;
    for (let i = 0; i < 4; i++) {
      const k = LEGS[i]; legPose(G1, (this.cycle + G1.ofs[i]) % 1, _lp); legPose(G0, (this.cycle + G0.ofs[i]) % 1, _lq);
      const up = lerp(_lq[0], _lp[0], w) * mv, fl = lerp(_lq[1], _lp[1], w) * mv, front = i < 2;
      E['up' + k].x = up - (front ? 0 : .05); E['lo' + k].x = fl * (front ? 1 : .8) + (front ? 0 : .08); E['hf' + k].x = lerp(-(up + E['lo' + k].x) * .7, fl * .5, sstep(.05, .4, fl));
    }
    const ph = this.cycle * TAU, beats = lerp(G0.beats, G1.beats, w);
    const bob = lerp(G0.bob, G1.bob, w) * mv, pitch = lerp(G0.pitch, G1.pitch, w) * mv, nod = lerp(G0.nod, G1.nod, w) * mv;
    const by = bob * Math.cos(ph * beats); this.bounce = by / (bob || 1) * mv;
    E.body.x = pitch * Math.sin(ph + .6);
    this.lean = damp(this.lean, clamp(-this.turn * v * .035, -.28, .28), 5, dt); E.body.z = this.lean;
    E.neck.x = nod * Math.sin(ph * beats + 1.2) - pitch * Math.sin(ph + .6) * 1.2 + v * .012; E.head.x = -nod * .5 * Math.sin(ph * beats + 1.6) - v * .01;
    E.neck.y = clamp(this.turn * .3, -.45, .45); E.head.y = clamp(this.turn * .15, -.3, .3);
    E.tail.x = -.25 - sstep(3, 12, v) * .7 + .08 * Math.sin(ph * 2); E.tail.z = .25 * Math.sin(this.t * 1.3) * (1 - mv) + .1 * Math.sin(ph) * mv;
    // freada: o corpo joga para trás e as patas de trás entram
    this.brake = Math.max(0, this.brake - dt * 1.5); const bk = this.brake;
    E.body.x -= bk * .22; E.upBL.x -= bk * .35; E.upBR.x -= bk * .35; E.upFL.x += bk * .3; E.upFR.x += bk * .3; E.neck.x -= bk * .3;
    // parado: pasta, olha em volta, respira
    const idle = 1 - mv;
    if (idle > .5 && !this.alert) { this.grazeT -= dt; if (this.grazeT < 0) { this.graze = this.graze ? 0 : 1; this.grazeT = this.graze ? 4 + Math.random() * 6 : 3 + Math.random() * 8; } } else this.graze = 0;
    this.gz = damp(this.gz || 0, this.graze * idle, 2, dt);
    E.neck.x += this.gz * 1.05 + Math.sin(this.t * .7) * .04 * idle; E.head.x += this.gz * .35; E.neck.y += Math.sin(this.t * .23) * .25 * idle * (1 - this.gz);
    if (this.alert) { E.neck.x -= .25 * idle; E.head.y += Math.sin(this.t * 1.7) * .3 * idle; }
    let py = by;
    // morte: tomba de lado
    if (this.dead) {
      this.fallV += 6 * dt; this.fall = Math.min(1.45, this.fall + this.fallV * dt); const f = this.fall / 1.45;
      this.body.rotation.z = this.fallSide * this.fall; this.body.position.x = this.fallSide * .55 * f; this.body.position.y = -.25 * f;
      for (const k of LEGS) { E['up' + k].x = (k[0] === 'F' ? -.5 : .5) * f; E['lo' + k].x = (k[0] === 'F' ? .8 : .3) * f; }
      E.neck.x = -.3 * f; E.neck.z = this.fallSide * .3 * f; py = -.05 * f;
    }
    for (const k in E) B[k].quaternion.setFromEuler(E[k]);
    B.body.position.set(R.body.x, R.body.y + py, R.body.z);
  }
}

/* ---------- figurinos ---------- */
const PAL = {
  skin: [0xe0ac85, 0xc68a62, 0xa8704a, 0x8a5634, 0x6a3e24], hair: [0x1a120c, 0x3a2414, 0x5a3a20, 0x8a6a40, 0x9a9590, 0x2a1a10],
  shirt: [0xd8cbb0, 0xe8e0d0, 0x8a2a1c, 0x2f4a6b, 0x6a7a4a, 0xb8a888, 0x7a5a8a, 0xc9b070], pants: [0x4a3a2c, 0x3a3a40, 0x5a4a3a, 0x2a2a30, 0x6b5a40],
  hat: [0x6b4a2c, 0x3a2a1c, 0x8a7a60, 0x2a2420, 0xb09a70, 0x4a4a48], vest: [0x2a2420, 0x5a3a24, 0x3a3a48, 0x6b2a20, 0x4a5a3a],
  dress: [0x7a2a3a, 0x2f4a6b, 0x6a7a4a, 0x8a6a40, 0x5a3a5a, 0xa85a3a],
};
const LOOKS = {
  hero: { skin: 0xc98a64, hair: 0x1a120c, must: 0x14100c, shirt: 0xe0d2b0, vest: 0x4a3220, pants: 0x6a5538, boots: 0x3a2416, hat: 0x7a5230, band: 0x2a1a10, hatType: 'couro',
    scarf: 0xa8241a, spurs: true, bandolier: 0x3a2414 },
  bandit(r) { // cangaceiro do bando
    const R = r || Math.random;
    return { skin: PAL.skin[R() * 5 | 0], hair: PAL.hair[R() * 6 | 0], shirt: [0xb8a888, 0x9a8a68, 0xa8946a, 0x7a6a4a][R() * 4 | 0], pants: [0x6a5a3a, 0x5a4a30, 0x7a6a48][R() * 3 | 0], hat: [0x6a4424, 0x5a3a1e, 0x7a5430][R() * 3 | 0],
      hatType: 'couro', coat: R() < .4 ? [0xa8946a, 0x8a7a54][R() * 2 | 0] : null, vest: R() < .35 ? 0x5a3a24 : null, bandolier: 0x3a2414, wide: .95 + R() * .15, spurs: true, scarf: R() < .7 ? [0x8a1d12, 0x2f4a6b, 0xc9b070][R() * 3 | 0] : null, must: R() < .4 ? 0x1a120c : null };
  },
  boss: { skin: 0xb07a52, hair: 0x101010, must: 0x101010, shirt: 0x8a7a54, vest: 0x5a3a24, coat: 0x9a8a60, pants: 0x6a5a3a, hat: 0x5a3a1e, hatType: 'couro', band: 0xc9a227, scarf: 0x2f4a6b, bandolier: 0x2a1a10, glasses: true, wide: 1.1, scale: 1.06, spurs: true },
  deputy(r) { // soldado da volante (caqui)
    const R = r || Math.random; return { skin: PAL.skin[R() * 5 | 0], hair: PAL.hair[R() * 6 | 0], shirt: 0xa89c70, pants: 0x8a8058, boots: 0x3a2a1c, hat: 0xa89c70, hatType: 'kepi', band: 0x4a3a2a, belt: true, bandolier: 0x4a3a2a, wide: 1 };
  },
  townsman(r) { // sertanejo
    const R = r || Math.random, h = R();
    return { skin: PAL.skin[R() * 5 | 0], hair: PAL.hair[R() * 6 | 0], shirt: [0xe8e0d0, 0xd8cbb0, 0xc9b890, 0xb8a888][R() * 4 | 0], pants: [0x6a5a40, 0x5a4a3a, 0xc9b890][R() * 3 | 0], hat: [0xc9a86a, 0xd8c08a, 0x6a4424][R() * 3 | 0],
      hatType: h < .4 ? 'palha' : h < .75 ? 'couro' : 'none', vest: R() < .3 ? 0x5a3a24 : null, must: R() < .5 ? PAL.hair[R() * 6 | 0] : null,
      beard: R() < .12 ? PAL.hair[R() * 6 | 0] : null, belt: R() < .4, wide: .92 + R() * .25, scale: .94 + R() * .1 };
  },
  townswoman(r) {
    const R = r || Math.random, d = PAL.dress[R() * 6 | 0];
    return { skin: PAL.skin[R() * 5 | 0], hair: PAL.hair[R() * 6 | 0], shirt: d, sleeve: d, dress: d, pants: d, boots: 0x2a1a10, hat: [0xe8dcc0, 0xd8c8a0, d][R() * 3 | 0], hatType: R() < .5 ? 'bonnet' : 'none',
      band: 0x8a2a3a, female: true, belt: false, wide: .86, scale: .93 + R() * .06, apron: R() < .3 ? 0xe8e0d0 : null, scarf: R() < .5 ? 0xe8e0d0 : null };
  },
  romeiro(r) { const R = r || Math.random; return Object.assign(LOOKS.townsman(R), { hatType: 'palha', hat: 0xd8c08a, shirt: 0xe8e0d0, pants: 0xe0d6bc, vest: null, scarf: 0x2f4a6b }); },
  mexican(r) { return LOOKS.romeiro(r); },
  disfarce(r) { const R = r || Math.random; return Object.assign(LOOKS.romeiro(R), { disguise: true, bandolier: null }); }, // cangaceiro disfarçado de romeiro
  maria: { skin: 0xc68a62, hair: 0x1a120c, female: true, shirt: 0x8a7a54, sleeve: 0x8a7a54, dress: 0x6a5a3a, pants: 0x6a5a3a, boots: 0x3a2416, hat: 0x5a3a1e, hatType: 'couro', band: 0xc9a227, bandolier: 0x2a1a10, wide: .88, scale: .96, scarf: 0x8a1d12 },
  keeper(type) {
    const base = { skin: PAL.skin[Math.random() * 5 | 0], hair: PAL.hair[Math.random() * 5 | 0], pants: 0x2a2a30, belt: false, must: Math.random() < .7 ? 0x2a1a10 : null };
    if (type === 'BAR') return Object.assign(base, { shirt: 0xe8e0d0, vest: 0x2a2420, hatType: 'none', apron: 0xece6da });
    if (type === 'BANCO') return Object.assign(base, { shirt: 0xe8e0d0, vest: 0x3a3a48, hatType: 'bowler', hat: 0x2a2420 });
    if (type === 'XERIFE') return Object.assign(base, { shirt: 0xc9b070, vest: 0x5a3a24, hatType: 'kepi', hat: 0xa89c70, badge: true, belt: true, must: 0x3a2a1a });
    if (type === 'HOTEL') return Object.assign(base, { shirt: 0xe8e0d0, vest: 0x6b2a20, hatType: 'none' });
    if (type === 'BARBEARIA') return Object.assign(base, { shirt: 0xf0ece4, apron: 0xf4f0ea, hatType: 'none', must: 0x1a120c });
    return Object.assign(base, { shirt: 0xb8a888, apron: 0xd8c8a0, hatType: 'palha', hat: 0xc9a86a });
  },
};
const HORSE_COATS = [
  { coat: 0x6b3a1e, mane: 0x1a120c, points: 0x2a1810, blanket: 0x8a2a1c },              // baio
  { coat: 0x9a5a2a, mane: 0x6a3a18, points: 0x8a4a22, blanket: 0x2f4a6b, blaze: true },  // alazão
  { coat: 0xd8d4cc, mane: 0x8a8680, points: 0xb8b4ac, blanket: 0x6b2a20 },              // tordilho
  { coat: 0x2a2220, mane: 0x101010, points: 0x1a1614, blanket: 0xb08a30, sock: ['FL', 'BR'] }, // murzelo
  { coat: 0xc9a46a, mane: 0xe8dcc0, points: 0xb08a50, blanket: 0x3f6a3a, blaze: true },  // palomino
];
const DEER_LOOK = { kind: 'deer', coat: 0xa0703f, belly: 0xe8dcc8, points: 0x6a4a2a, muzzle: 0x2a1a10, saddle: false, scale: .62 };
