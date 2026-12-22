/* Cabra Macho — a caatinga: juazeiros, catingueiras secas, carnaúbas, mandacarus, xique-xiques, macambiras, palma,
   capim que acompanha o jogador (posicionado na GPU), matacões e os monólitos de granito do sertão. */
'use strict';
const WIND = VIS.time;
const IMAT = litMat({ specular: 0x10140c }, 'cloth', .5);
const BARK = wettable(litMat({}, 'rock', .9));

/* ---------- folhagem: atlas 2×2 (juazeiro, galhos secos, leque de carnaúba, marmeleiro) ---------- */
function alphaTex(w, h, draw, avg) { // cor média nos pixels vazios: sem halo escuro nos mipmaps
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); draw(x, w, h);
  const im = x.getImageData(0, 0, w, h), d = new Uint8Array(w * h * 4);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const s = (j * w + i) * 4, k = ((h - 1 - j) * w + i) * 4, a = im.data[s + 3], m = avg(i / w, j / h); for (let q = 0; q < 3; q++) d[k + q] = a > 60 ? im.data[s + q] : m[q]; d[k + 3] = a; }
  const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat); t.encoding = THREE.sRGBEncoding; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
const LEAF_TEX = alphaTex(1024, 1024, c => {
  const leaf = (x, y, a, l, w, col) => { c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = col; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(l * .45, -w, l, 0); c.quadraticCurveTo(l * .45, w, 0, 0); c.fill(); c.strokeStyle = 'rgba(255,255,200,.18)'; c.lineWidth = 1; c.beginPath(); c.moveTo(0, 0); c.lineTo(l * .9, 0); c.stroke(); c.restore(); };
  const twig = (x, y, a, l, w, dep, col, end) => { const x2 = x + Math.cos(a) * l, y2 = y + Math.sin(a) * l; c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo((x + x2) / 2 + wrnd(-l, l) * .12, (y + y2) / 2 + wrnd(-l, l) * .12, x2, y2); c.stroke(); if (end) end(x2, y2, a, dep); if (dep > 0) for (let k = 0; k < 2 + (wr() < .5 ? 1 : 0); k++) twig(x2, y2, a + wrnd(-.75, .75), l * wrnd(.62, .85), Math.max(1.2, w * .66), dep - 1, col, end); };
  const cell = (cx, cy, fn) => { c.save(); c.beginPath(); c.rect(cx + 2, cy + 2, 508, 508); c.clip(); c.translate(cx, cy); fn(); c.restore(); };
  const green = (h, s, l) => `hsl(${h + wrnd(-9, 9)},${s + wrnd(-8, 8)}%,${l + wrnd(-9, 10)}%)`;
  cell(0, 0, () => { for (let k = 0; k < 7; k++) twig(256, 300, k / 7 * TAU, 80, 6, 2, '#5a4a34'); for (let i = 0; i < 560; i++) { const r = Math.sqrt(wr()) * 225, a = wr() * TAU; leaf(256 + Math.cos(a) * r, 256 + Math.sin(a) * r, wr() * TAU, wrnd(26, 44), wrnd(9, 15), green(82, 38, 30 + (1 - r / 225) * -6)); } });
  cell(512, 0, () => { for (let k = 0; k < 4; k++) twig(256 + wrnd(-40, 40), 505, -Math.PI / 2 + wrnd(-.5, .5), 115, 8, 5, k % 2 ? '#8d8070' : '#a39684', (x, y, a, d) => { if (d < 2 && wr() < .3) leaf(x, y, wr() * TAU, 14, 5, green(58, 34, 42)); }); });
  cell(0, 512, () => { for (let k = 0; k < 34; k++) { const a = -Math.PI / 2 + (k / 33 - .5) * 3.9, L = 235 * (1 - Math.abs(k / 33 - .5) * .25) * wrnd(.93, 1.02); c.save(); c.translate(256, 268); c.rotate(a); c.fillStyle = green(76, 30, k % 2 ? 40 : 33); c.beginPath(); c.moveTo(0, -4); c.lineTo(L * .55, -13); c.lineTo(L, 0); c.lineTo(L * .55, 13); c.lineTo(0, 4); c.fill(); c.restore(); } c.strokeStyle = '#6a7040'; c.lineWidth = 12; c.beginPath(); c.moveTo(256, 268); c.lineTo(256, 510); c.stroke(); });
  cell(512, 512, () => { for (let k = 0; k < 9; k++) twig(256 + wrnd(-60, 60), 508, -Math.PI / 2 + wrnd(-.8, .8), 105, 5, 3, '#7a6a50', (x, y) => { for (let q = 0; q < 6; q++) leaf(x + wrnd(-24, 24), y + wrnd(-24, 24), wr() * TAU, wrnd(20, 34), wrnd(7, 11), green(64, 30, 40)); }); });
}, (u, v) => v < .5 ? (u < .5 ? [72, 84, 42] : [140, 128, 110]) : (u < .5 ? [92, 104, 58] : [112, 106, 62]));
const SWAY = `float swp = clamp(position.y * .18, 0., 1.5); vec3 wo = (instanceMatrix * vec4(0.,0.,0.,1.)).xyz; float wt = uTime * 1.3 + wo.x*.13 + wo.z*.09; transformed.x += (sin(wt) + sin(wt*2.7+position.z*2.)*.35) * .045 * swp * uWind; transformed.z += cos(wt*.8+position.x*2.) * .03 * swp * uWind;`;
const LEAFMAT = new THREE.MeshPhongMaterial({ map: LEAF_TEX, vertexColors: true, alphaTest: .42, side: THREE.DoubleSide, specular: 0x14160c, shininess: 20 });
LEAFMAT.onBeforeCompile = sh => {
  Object.assign(sh.uniforms, { uTime: VIS.time, uWind: VIS.wind });
  sh.vertexShader = 'uniform float uTime, uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\n' + SWAY + '\n#endif');
  // normal da copa (não da carta) e luz atravessando as folhas contra o sol
  sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize(vNormal); vec3 geometryNormal = normal;')
    .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n#if NUM_DIR_LIGHTS > 0\n reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * (.10 + .55*pow(max(dot(normalize(-vViewPosition), directionalLights[0].direction), 0.), 3.)) * vec3(1.,1.05,.55);\n#endif');
};
const LEAFDEPTH = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: LEAF_TEX, alphaTest: .42, side: THREE.DoubleSide });

class Cards { // cartas de folhagem com normal arredondada
  constructor() { this.b = new Batch(); }
  card(p, dir, up, w, h, cell, n, shade, col = [1, 1, 1], base = false) {
    const r = _ca1.crossVectors(up, dir).normalize().multiplyScalar(w / 2), u = _ca2.crossVectors(dir, r).normalize().multiplyScalar(base ? h : h / 2), o = p, u0 = (cell % 2) * .5, v1 = 1 - (cell / 2 | 0) * .5, v0 = v1 - .5, e = .004;
    const lo = base ? 0 : -1, q = [[-1, lo], [1, lo], [1, 1], [-1, 1]].map(([a, k]) => new V3(o.x + r.x * a + u.x * k, o.y + r.y * a + u.y * k, o.z + r.z * a + u.z * k)), uv = [[u0 + e, v0 + e], [u0 + .5 - e, v0 + e], [u0 + .5 - e, v1 - e], [u0 + e, v1 - e]];
    for (const i of [0, 1, 2, 0, 2, 3]) { this.b.p.push(q[i].x, q[i].y, q[i].z); this.b.n.push(n.x, n.y, n.z); const s = shade * (i > 1 ? 1.06 : .92); this.b.c.push(s * col[0], s * col[1], s * col[2]); this.b.u.push(uv[i][0], uv[i][1]); }
  }
  geometry() { return this.b.geometry(); }
}
const _ca1 = new V3(), _ca2 = new V3(), YUP = new V3(0, 1, 0);
const rdir = (yk = 1) => { const a = wrnd(0, TAU), y = wrnd(-1, 1) * yk, q = Math.sqrt(Math.max(0, 1 - y * y)); return new V3(Math.cos(a) * q, y, Math.sin(a) * q); };
// galhada recursiva; end(p, dir) recebe as pontas
function branch(b, p, d, len, r, dep, col, spread, end) {
  const e = p.clone().addScaledVector(d, len); b.limb(p, e, r, r * .66, col, dep > 1 ? 6 : 4); if (dep === 0) { end(e, d); return; }
  const n = 2 + (wr() < .45 ? 1 : 0); for (let k = 0; k < n; k++) { const nd = d.clone().addScaledVector(rdir(.6), spread).normalize(); if (nd.y < -.05) nd.y = .1; branch(b, e, nd.normalize(), len * wrnd(.66, .88), r * .62, dep - 1, col, spread, end); }
}
function juazeiro() { // copa densa e baixa, verde mesmo na seca
  const b = new Batch(), C = new Cards(), bark = lin(0x9a8470), ctr = new V3(0, 3.7, 0), top = [];
  for (let k = 0; k < 3; k++) { const a = k * 2.1 + wrnd(-.4, .4); branch(b, new V3(0, k ? 1.0 : -.3, 0), new V3(Math.cos(a) * .42, 1, Math.sin(a) * .42).normalize(), k ? 1.35 : 1.6, k ? .2 : .34, 2, bark, .6, e => top.push(e)); }
  const N = 92, lump = [...Array(5)].map(() => rdir(.7));
  for (let i = 0; i < N; i++) {
    const y = 1 - (i + .5) / N * 1.55, a = i * 2.39996, q = Math.sqrt(Math.max(0, 1 - y * y)), d = new V3(Math.cos(a) * q, y, Math.sin(a) * q); let L = .82; for (const l of lump) L += .24 * Math.max(0, d.dot(l)) ** 3;
    const deep = i % 4 === 0 ? .62 : 1, p = new V3(d.x * 2.75 * L * deep, ctr.y + d.y * 1.65 * L * deep, d.z * 2.75 * L * deep), f = d.clone().addScaledVector(rdir(), .75).normalize(), n = d.clone(); n.y += .35; n.normalize();
    C.card(p, f, Math.abs(f.y) > .9 ? new V3(1, 0, 0) : YUP, wrnd(1.5, 2.2), wrnd(1.4, 2.0), 0, n, (.50 + .5 * sstep(-.6, .8, d.y)) * deep * wrnd(.88, 1.1), [1.0, 1.02, .9]);
  }
  return [b.geometry(), C.geometry()];
}
function catingueira(leafy) { // mata branca: galhos cinzentos retorcidos, quase sem folha
  const b = new Batch(), C = new Cards(), bark = lin(0xc2b4a2);
  for (let k = 0; k < 3; k++) { const a = k * 2.1 + wrnd(0, 1); branch(b, new V3(Math.cos(a) * .12, -.2, Math.sin(a) * .12), new V3(Math.cos(a) * .5, 1, Math.sin(a) * .5).normalize(), 1.0, .085, 2, bark, .7, (e, d) => {
    for (let q = 0; q < 2; q++) { const f = rdir(.3); C.card(e.clone().addScaledVector(d, -.2), f, d, wrnd(1.1, 1.6), wrnd(1.1, 1.6), leafy && q ? 3 : 1, new V3(d.x, .8, d.z).normalize(), wrnd(.8, 1.05), [1, 1, 1], true); } }); }
  return [b.geometry(), C.geometry()];
}
function moita(cell, n, w, h, col) { const C = new Cards(); for (let i = 0; i < n; i++) { const a = i / n * Math.PI + wrnd(-.2, .2), o = wrnd(-.25, .25) * w, f = new V3(Math.sin(a), .0, Math.cos(a)); C.card(new V3(Math.cos(a) * o, -.08, -Math.sin(a) * o), f, YUP, w * wrnd(.85, 1.15), h * wrnd(.8, 1.15), cell, new V3(f.x * .3, 1, f.z * .3).normalize(), wrnd(.82, 1.08), col, true); } return C.geometry(); }
function carnauba() { // a palmeira do Ceará
  const b = new Batch(), C = new Cards(), H = 9; let p = new V3(0, -.3, 0); const bx = wrnd(-.05, .05);
  for (let k = 0; k < 6; k++) { const q = new V3(bx * k * k * .4, (k + 1) * H / 6 - .3, 0); b.limb(p, q, .19 - k * .012, .18 - k * .012, lin(k < 3 ? 0x8a7a66 : 0x9c8c74), 8); p = q; }
  for (let i = 0; i < 34; i++) { const y = 1 - (i + .5) / 34 * 1.5, a = i * 2.39996, q = Math.sqrt(Math.max(0, 1 - y * y)), d = new V3(Math.cos(a) * q, y, Math.sin(a) * q), side = rdir(.4).cross(d).normalize(), dead = y < -.25; C.card(p.clone().addScaledVector(d, .25), side, d, 1.7, dead ? 1.4 : 1.9, 2, d.clone().add(new V3(0, .4, 0)).normalize(), dead ? .7 : wrnd(.85, 1.1), dead ? [1.1, .85, .55] : [.72, .74, .80], true); }
  return [b.geometry(), C.geometry()];
}
// coluna de cacto com gomos: tubo em estrela seguindo um caminho
function column(b, path, r, ribs, cr, cv) {
  const N = ribs * 2, rows = [], A = new V3(), Bv = new V3();
  path.forEach((p, i) => { const t = new V3().subVectors(path[Math.min(path.length - 1, i + 1)], path[Math.max(0, i - 1)]).normalize(); A.set(1, 0, 0); if (Math.abs(t.x) > .9) A.set(0, 0, 1); Bv.crossVectors(t, A).normalize(); A.crossVectors(Bv, t).normalize(); const row = [], rr = r * (i === path.length - 1 ? .12 : i === path.length - 2 ? .78 : 1); for (let k = 0; k < N; k++) { const a = k / N * TAU, q = rr * (k % 2 ? .72 : 1); row.push(new V3().copy(p).addScaledVector(A, Math.cos(a) * q).addScaledVector(Bv, Math.sin(a) * q)); } rows.push(row); });
  for (let i = 0; i < rows.length - 1; i++) for (let k = 0; k < N; k++) { const k2 = (k + 1) % N, q = [rows[i][k], rows[i][k2], rows[i + 1][k2], rows[i + 1][k]], c0 = k % 2 ? cv : cr, c1 = k2 % 2 ? cv : cr, s = b.c.length; b.quad(q[0], q[1], q[2], q[3], [0, 0, .1, 0, .1, .3, 0, .3], cr); [c0, c1, c1, c0, c1, c0].forEach((c, j) => { b.c[s + j * 3] = c.r; b.c[s + j * 3 + 1] = c.g; b.c[s + j * 3 + 2] = c.b; }); }
}
function mandacaru() {
  const b = new Batch(), cr = lin(0x7a8c62), cv = lin(0x3a4c36), H = wrnd(3.6, 4.6), P = (a, r0, y0, h) => { const c = Math.cos(a), s = Math.sin(a); return [[0, y0], [r0 * .55, y0 + .03], [r0 * .92, y0 + .22], [r0, y0 + .6], [r0 * 1.02, y0 + h * .6], [r0, y0 + h * .93], [r0, y0 + h]].map(([r, y]) => new V3(c * r, y, s * r)); };
  column(b, [-.2, .8, 1.8, H * .7, H * .95, H].map(y => new V3(Math.sin(y * .7) * .05, y, 0)), .24, 7, cr, cv);
  for (let k = 0; k < 6; k++) column(b, P(k * 1.18 + wrnd(-.25, .25), wrnd(.55, .95), wrnd(1.1, 2.3), wrnd(1.1, 2.1)), wrnd(.14, .18), 6, cr, cv); return b.geometry();
}
function xique() { const b = new Batch(), cr = lin(0x8a9c68), cv = lin(0x3f5636); for (let k = 0; k < 11; k++) { const a = k * 2.4, r = .25 + (k % 4) * .16, h = wrnd(.55, 1.25), c = Math.cos(a), s = Math.sin(a); column(b, [[.1, -.1], [r, .12], [r * 1.35, h * .5], [r * 1.4, h * .92], [r * 1.4, h]].map(([q, y]) => new V3(c * q, y, s * q)), .075, 5, cr, cv); } return b.geometry(); }
function macambira() { const b = new Batch(); for (let k = 0; k < 26; k++) { const a = k * 2.4, l = wrnd(.5, .85), e = .35 + (k / 26) * .9, c = Math.cos(a), s = Math.sin(a), w = .05, o = new V3(c * .05, 0, s * .05), m = new V3(c * l * .55 * Math.cos(e), l * .62 * Math.sin(e) + .06, s * l * .55 * Math.cos(e)), t = new V3(c * l, l * .7 * Math.sin(e), s * l), x = new V3(-s * w, 0, c * w), col = lin(k % 3 ? 0x7d8a58 : 0x9a6248);
  const A = o.clone().add(x), B2 = o.clone().sub(x), C = m.clone().sub(x), D = m.clone().add(x); b.quad(A, B2, C, D, [0, 0, .1, 0, .1, .2, 0, .2], col); b.tri(D, C, t, [0, .2, .1, .2, .05, .4], col); } return b.geometry(); }
function palma() { const b = new Batch(); const pad = (p, a, tl, s, dep) => { const m = mtx(p.x, p.y, p.z, 0, a, 0).multiply(mtx(0, 0, 0, tl, 0, 0)).multiply(mtx(0, s * .5, 0, 0, 0, 0, s * .72, s, s * .16)); b.add(unitGeo('sph:9:7'), m, lin(pick([0x7f9a5c, 0x6f8d52, 0x8aa268])), { ao: false, uv: .8 }); if (dep) for (let k = 0; k < 2; k++) pad(new V3(wrnd(-.25, .25) * s, s * .92, 0).applyMatrix4(mtx(p.x, p.y, p.z, 0, a, 0).multiply(mtx(0, 0, 0, tl, 0, 0))), a + wrnd(-.9, .9), tl + wrnd(-.5, .5), s * .85, dep - 1); }; for (let k = 0; k < 3; k++) pad(new V3(wrnd(-.2, .2), -.05, wrnd(-.2, .2)), k * 2.1, wrnd(-.3, .3), .55, 2); return b.geometry(); }

const FLORA = [];
function cullFlora(P, l) { // plantas miúdas somem antes das árvores
  for (const m of FLORA) { const u = m.userData, far = (u.small ? [38, 58, 130] : [110, 160, 300])[l]; m.visible = Math.hypot(u.c.x - P.x, u.c.z - P.z) - u.r < far; }
}
/* ---------- instâncias por célula (descartadas fora da câmera) ---------- */
function instanced(geo, mat, list, cast, cell = 110, depth) {
  if (!geo.boundingSphere) geo.computeBoundingSphere();
  const groups = new Map(), o = new THREE.Object3D(), c = new THREE.Color(), out = [];
  for (const it of list) { const k = Math.floor(it[0] / cell) + ',' + Math.floor(it[2] / cell); (groups.get(k) || groups.set(k, []).get(k)).push(it); }
  for (const g of groups.values()) {
    const gg = new THREE.BufferGeometry(); for (const n in geo.attributes) gg.setAttribute(n, geo.attributes[n]); if (geo.index) gg.setIndex(geo.index);
    const ctr = new V3(); let sMax = 0; for (const it of g) { ctr.x += it[0]; ctr.y += it[1]; ctr.z += it[2]; sMax = Math.max(sMax, it[4]); } ctr.divideScalar(g.length);
    let r = 0; for (const it of g) r = Math.max(r, Math.hypot(it[0] - ctr.x, it[1] - ctr.y, it[2] - ctr.z));
    gg.boundingSphere = new THREE.Sphere(ctr.clone().add(geo.boundingSphere.center), r + geo.boundingSphere.radius * sMax);
    const m = new THREE.InstancedMesh(gg, mat, g.length);
    g.forEach(([x, y, z, ry, s, t], i) => { o.position.set(x, y, z); o.rotation.set(0, ry, 0); o.scale.setScalar(s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, c.setScalar(t === undefined ? 1 : t)); });
    m.castShadow = cast; m.receiveShadow = true; m.userData.r = r; m.userData.c = ctr; FLORA.push(m); if (depth) m.customDepthMaterial = depth; scene.add(m); out.push(m);
  }
  return out;
}
const protoGeo = build => { const b = new Batch(); build(new Frame(() => b, 0, 0, 0, 0)); return b.geometry(); };
const inForest = (x, z, pad = 0) => REGIONS.forest.some(([a, b]) => Math.hypot(x - a, z - b) < 36 + pad);
const inSnow = () => false;
function freeSpot(x, z, m = 6) {
  if (Math.abs(x) > 250 || Math.abs(z) > 250) return false;
  if (flatMask(x, z) < .5 || roadDist(x, z) < m || seaMask(x, z) > .02) return false;
  if (groundY(x, z) > 30) return false;
  nearWalls(x, z, 2, _nw); return _nw.length === 0;
}

/* ---------- capim: dois anéis de tufos em volta da câmera, com altura, densidade e vento calculados no vértice ---------- */
let GRASS = null;
const GRASS_TEX = alphaTex(256, 128, (c, w, h) => {
  for (let i = 0; i < 74; i++) { const x = 26 + wr() * 204, top = 3 + wr() * 74 * (.25 + Math.abs(x - 128) / 128), bend = (wr() - .5) * 62 + (x - 128) * .22, q = wr(), g = c.createLinearGradient(0, h, 0, top), hu = 38 + q * 18, sa = 30 + q * 16; g.addColorStop(0, `hsl(${hu},${sa}%,24%)`); g.addColorStop(.6, `hsl(${hu},${sa}%,${50 + q * 10}%)`); g.addColorStop(1, `hsl(${hu - 4},${sa + 6}%,${66 + q * 8}%)`);
    c.fillStyle = g; const ww = 1.6 + wr() * 1.8; c.beginPath(); c.moveTo(x - ww, h); c.quadraticCurveTo(x + bend * .15 - ww * .6, (h + top) / 2, x + bend, top); c.quadraticCurveTo(x + bend * .15 + ww * .8, (h + top) / 2, x + ww, h); c.fill(); }
}, (u, v) => { const k = 1 - v * .6; return [172 * k, 150 * k, 96 * k]; });
GRASS_TEX.wrapS = GRASS_TEX.wrapT = THREE.ClampToEdgeWrapping;
function grassRing(R, count, size, hgt) {
  const g = new THREE.InstancedBufferGeometry(), p = [], u = [], n = [], idx = [];
  for (let k = 0; k < 3; k++) { const a = k * Math.PI / 3, cx = Math.cos(a) * .5, cz = Math.sin(a) * .5, b = p.length / 3; p.push(-cx, 0, -cz, cx, 0, cz, cx, 1, cz, -cx, 1, -cz); u.push(0, 0, 1, 0, 1, 1, 0, 1); for (let i = 0; i < 4; i++) n.push(0, 1, 0); idx.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setIndex(idx);
  const o = new Float32Array(count * 4); for (let i = 0; i < count; i++) { o[i * 4] = wr(); o[i * 4 + 1] = wr(); o[i * 4 + 2] = wr() * TAU; o[i * 4 + 3] = wr(); }
  g.setAttribute('aO', new THREE.InstancedBufferAttribute(o, 4)); g.instanceCount = count;
  const m = new THREE.MeshPhongMaterial({ map: GRASS_TEX, alphaTest: .4, side: THREE.DoubleSide, specular: 0x0a0a06 });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uTime: VIS.time, uWind: VIS.wind, uH: TERU.uH, uSplat: TERU.uSplat, uNoise: TERU.uNoise, uR: { value: R } });
    sh.vertexShader = `attribute vec4 aO; varying vec3 vTint; uniform float uTime, uWind, uR; uniform highp sampler2D uH; uniform sampler2D uSplat, uNoise;
      float ht(vec2 c){ return texture2D(uH, (c+.5)/${T_W}.).r; }
      float gy(vec2 w){ vec2 f = (w+${T_HALF}.)/${T_STEP.toFixed(4)}, i = floor(f), t = f-i; float b = ht(i+vec2(1,0)), c = ht(i+vec2(0,1)); if (t.x+t.y <= 1.) { float a = ht(i); return a+(b-a)*t.x+(c-a)*t.y; } float d = ht(i+1.); return d+(c-d)*(1.-t.x)+(b-d)*(1.-t.y); }\n` + sh.vertexShader.replace('#include <begin_vertex>', `
      vec2 cc = cameraPosition.xz, gw = cc + (fract(aO.xy - cc/uR) - .5)*uR; vec4 sp = texture2D(uSplat, gw/512.+.5), nz = texture2D(uNoise, gw/61.);
      float d2 = length(gw-cc)/uR, den = sp.a*smoothstep(.30,.72,nz.g*.7+nz.r*.4), on = smoothstep(aO.w*.98, aO.w*.98+.12, den) * smoothstep(.5,.40,d2);
      float sc = on*${size.toFixed(2)}*(.65+.6*fract(aO.w*7.3)), cs = cos(aO.z), sn = sin(aO.z); vec3 lp = vec3(position.x*cs-position.z*sn, position.y*${hgt.toFixed(2)}*(.7+.6*nz.r), position.x*sn+position.z*cs)*sc;
      float gu = sin(uTime*1.7 + gw.x*.21 + gw.y*.16)*.6 + sin(uTime*3.9 + gw.x*.9)*.25 + .35; lp.x += gu*.16*position.y*position.y*uWind*sc; lp.z += gu*.07*position.y*position.y*uWind*sc;
      vec3 transformed = vec3(gw.x, on > .001 ? gy(gw)-.03 : -50., gw.y) + lp; vTint = mix(vec3(.95,.78,.58), vec3(.56,.58,.34), smoothstep(.42,.7,nz.b+(sp.a-.6)*.4))*(.72+.5*nz.r);`);
    sh.fragmentShader = 'varying vec3 vTint;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb *= vTint*(.55+.55*vUv.y);')
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize(vNormal); vec3 geometryNormal = normal;')
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n#if NUM_DIR_LIGHTS > 0\n reflectedLight.directDiffuse += diffuseColor.rgb*directionalLights[0].color*pow(max(dot(normalize(-vViewPosition), directionalLights[0].direction),0.),4.)*.4*vUv.y;\n#endif');
  };
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.count = count; mesh.userData.ring = true; scene.add(mesh); return mesh;
}

/* ---------- plantio ---------- */
const LITTLE = []; // moitas cuja quantidade acompanha a qualidade gráfica
function vegetation() {
  const V = { juz: [[], []], cat: [[], [], []], carn: [[], []], man: [[], []], xiq: [], mac: [], pal: [], moi: [[], [], []] }, put = (l, x, z, s0, s1, sink = .05) => l.push([x, groundY(x, z) - sink, z, wrnd(0, TAU), wrnd(s0, s1), wrnd(.84, 1.12)]);
  const town = (x, z, k = 1) => TOWNS.some(t => Math.hypot(x - t.x, z - t.z) < t.r * k);
  let nJ = 0;
  for (const [cx, cz] of REGIONS.forest) for (let i = 0; i < 62; i++) {
    const a = wrnd(0, TAU), q = Math.sqrt(wr()) * 34, x = cx + Math.cos(a) * q, z = cz + Math.sin(a) * q; if (roadDist(x, z) < 4 || Math.abs(x) > 240 || Math.abs(z) > 240 || seaMask(x, z) > .01) continue;
    nearWalls(x, z, 1.6, _nw); if (_nw.length) continue; put(V.juz[nJ++ % 2], x, z, .8, 1.4, .1); addWallC(x, z, .4, 6);
  }
  for (let i = 0; i < 1700 && nJ < 330; i++) { const x = wrnd(-235, 235), z = wrnd(-235, 235); if (!freeSpot(x, z, 6)) continue; if (!(inCariri(x, z) && wr() < .8) && !(riverDist(x, z) < 14 && wr() < .7) && wr() > .06) continue; put(V.juz[nJ++ % 2], x, z, .75, 1.45, .1); addWallC(x, z, .4, 6); }
  for (let i = 0, n = 0; i < 3000 && n < 110; i++) { // carnaubais: várzea do rio e beira do açude
    const x = wrnd(-200, 200), z = wrnd(-150, 200), rv = riverDist(x, z), nearR = rv > 7 && rv < 17 && z > -120 && z < 150, nearA = z < -78 && z > -104 && x > -190 && x < 30 && seaMask(x, z) < .01; if (!(nearR || nearA) || roadDist(x, z) < 4 || town(x, z, .8) || groundY(x, z) > 14) continue; nearWalls(x, z, 1.5, _nw); if (_nw.length) continue; put(V.carn[n++ % 2], x, z, .8, 1.3, .15); addWallC(x, z, .24, 9); }
  for (let i = 0, n = 0; i < 9000 && n < 620; i++) { // mata branca
    const x = wrnd(-245, 245), z = wrnd(-245, 245); if (!freeSpot(x, z, 4.5) || inForest(x, z, -6) || town(x, z)) continue; if (fbm(x * .018 + 31, z * .018 - 12, 3) < .47 && wr() < .85) continue; const t = n++ % 3, th = z > 40 && wr() < .16; put(V.cat[t], x, z, .75, 1.45); addWallC(x, z, .16, 3); if (th) THORNS.push({ x, z, r: 1.5 }); }
  for (let i = 0, n = 0; i < 3600 && n < 190; i++) { const x = wrnd(-235, 235), z = wrnd(-235, 235); if (!freeSpot(x, z, 6) || inForest(x, z, 4)) continue; put(V.man[n++ % 2], x, z, .75, 1.35); addWallC(x, z, .35, 4); }
  const scatter = (l, N, tries, m, s0, s1, ok) => { for (let i = 0; i < tries && l.length < N; i++) { const x = wrnd(-245, 245), z = wrnd(-245, 245); if (!freeSpot(x, z, m) || ok && !ok(x, z)) continue; put(l, x, z, s0, s1); } };
  scatter(V.xiq, 240, 2400, 4, .8, 1.5); scatter(V.mac, 420, 3600, 3, .7, 1.4); scatter(V.pal, 130, 1700, 4, .8, 1.4, (x, z) => !inForest(x, z));
  scatter(V.moi[0], 620, 4600, 3, .7, 1.5); scatter(V.moi[1], 520, 4000, 3, .7, 1.4); scatter(V.moi[2], 420, 4200, 3, .7, 1.5, (x, z) => inCariri(x, z) || riverDist(x, z) < 22 || wr() < .25);
  const tree = (make, l) => { if (!l.length) return; const [tr, lf] = make(); instanced(tr, BARK, l, true); instanced(lf, LEAFMAT, l, true, 110, LEAFDEPTH); };
  V.juz.forEach(l => tree(juazeiro, l)); V.cat.forEach((l, i) => tree(() => catingueira(i === 1), l)); V.carn.forEach(l => tree(carnauba, l)); V.man.forEach(l => instanced(mandacaru(), IMAT, l, true));
  LITTLE.push(...instanced(xique(), IMAT, V.xiq, true), ...instanced(macambira(), IMAT, V.mac, false), ...instanced(palma(), IMAT, V.pal, true), ...instanced(moita(1, 4, 1.7, 1.2, [1, .95, .85]), LEAFMAT, V.moi[0], false), ...instanced(moita(3, 4, 1.6, 1.1, [.66, .64, .62]), LEAFMAT, V.moi[1], false), ...instanced(moita(3, 5, 1.8, 1.4, [.52, .66, .48]), LEAFMAT, V.moi[2], false));
  LITTLE.forEach(m => { m.userData.small = true; });
  // matacões de granito e pedras soltas
  for (let i = 0, n = 0; i < 4000 && n < 260; i++) {
    const x = wrnd(-245, 245), z = wrnd(-245, 245); if (!freeSpot(x, z, 4)) continue; n++;
    const big = wr() < .2, s = big ? wrnd(2.6, 6) : wrnd(.4, 1.7), F = new Frame(B, x, groundY(x, z), z, wrnd(0, TAU)), c = pick([0xc8b49a, 0xb8a48c, 0xa8988a, 0xc0a282]);
    F.put('rock', 'rock:' + (i % 8), c, 0, s * .2, 0, s, s * wrnd(.65, 1), s * wrnd(.8, 1.2), 0, 0, 0, { uv: 4 });
    if (big) { addWallC(x, z, s * .42, s * .62); for (let q = 0; q < 3; q++) { const a = wrnd(0, TAU), k = s * wrnd(.12, .34); F.put('rock', 'rock:' + ((i + q) % 8), c, Math.cos(a) * s * .6, k * .2, Math.sin(a) * s * .6, k, k * .8, k, 0, a, 0, { uv: 3 }); } }
  }
  for (let i = 0, n = 0; i < 400 && n < 14; i++) { const x = wrnd(-200, 200), z = wrnd(-200, 200); if (!freeSpot(x, z, 3)) continue; n++; ossada(x, z); }
  GRASS = [grassRing(34, 7000, .95, .50), grassRing(120, 11000, 1.7, .40)];
  GRASS.forEach(m => { m.userData.full = m.geometry.instanceCount; });
}
function ossada(x, z) { // carcaça de boi que a seca levou
  const F = new Frame(B, x, groundY(x, z), z, wrnd(0, TAU)), c = 0xf0e8d6; F.put('cloth', 'cyl:0.3:0.5:7', c, 0, .16, .95, .3, .5, .22, HP, 0, 0); for (const s of [-1, 1]) F.put('cloth', 'cone:6', c, s * .3, .26, .78, .09, .5, .09, 0, 0, -s * 1.25);
  for (let k = 0; k < 7; k++) for (const s of [-1, 1]) F.put('cloth', 'tor:0.045:4:9', c, s * .02, .05, .35 - k * .17, .62 - k * .03, .7 - k * .05, .6, 0, 0, 0); F.put('cloth', 'cyl:0.5:0.5:6', c, 0, .38, -.15, .07, 1.3, .07, HP, 0, 0);
}
function floraQuality(l) { // 0 leve, 1 médio, 2 alto
  if (!GRASS) return; for (const m of GRASS) m.geometry.instanceCount = Math.floor(m.userData.full * [.22, .5, 1][l]);
  for (const m of LITTLE) { if (m.userData.full === undefined) m.userData.full = m.count; m.count = Math.ceil(m.userData.full * [.4, .75, 1][l]); }
}

/* ---------- monólitos (inselbergs) de Quixadá e serras de pedra ---------- */
function inselberg(x, z, H, R, seed = 0, o = {}) {
  const rg = makeRng(seed * 7919 + 13), N = 56, M = 22, P = [], C = [], U = [], idx = [], a0 = rg() * TAU, el = .75 + rg() * .3, lx = (rg() - .5) * .5, lz = (rg() - .5) * .5, y0 = Math.min(...[...Array(12)].map((_, i) => groundY(clamp(x + Math.cos(i * .524) * R * 1.3, -790, 790), clamp(z + Math.sin(i * .524) * R * 1.3, -790, 790)))) - 5, sk = .32 + rg() * .3, c = new THREE.Color();
  const g1 = lin(0xb9aa98), g2 = lin(0x8a7d70), dk = lin(0x3c3833), oc = lin(0xb88a62), veg = lin(0x6d6a44);
  for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) {
    const v = j / M, a = i / N * TAU, ca = Math.cos(a), sa = Math.sin(a), pr = Math.pow(Math.max(0, 1 - Math.pow(v, 2.6)), sk) * (1 + .22 * (1 - v) ** 3), n = fbm(ca * 1.6 + seed * 3.1 + 9, sa * 1.6 + v * 1.4, 4) - .5, fl = fbm(ca * 5 + seed + 40, sa * 5 + 20, 3) - .5;
    const rr = R * pr * (1 + n * .55 + fl * .16 * (1 - v)), px = ca * rr + lx * R * v, pz = sa * rr * el + lz * R * v, py = v * H * (1 + (vnoise(ca * 2 + 7, sa * 2 + seed) - .5) * .55 * v * (1 - v));
    P.push(x + px * Math.cos(a0) - pz * Math.sin(a0), y0 + py, z + px * Math.sin(a0) + pz * Math.cos(a0)); U.push(i / N * Math.round(R * 6 / 14), py / 14);
    const st = sstep(.52, .72, vnoise(ca * 13 + seed, sa * 13 + v * .8)) * sstep(.12, .5, v), hz = fbm(ca * 3, v * 4 + seed, 3); c.copy(g2).lerp(g1, hz * 1.3).lerp(oc, sstep(.5, .75, fbm(ca * 4 + 3, sa * 4 + v * 3, 3)) * .55).lerp(dk, st * .62).lerp(veg, sstep(.16, .02, v) * .75 + sstep(.93, 1, v) * .4); C.push(c.r, c.g, c.b);
    if (i < N && j < M) { const k = j * (N + 1) + i; idx.push(k, k + N + 1, k + 1, k + 1, k + N + 1, k + N + 2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(idx); g.computeVertexNormals();
  const nn = g.attributes.normal; for (let j = 0; j <= M; j++) { const a = j * (N + 1), b = a + N, v = new V3(nn.getX(a) + nn.getX(b), nn.getY(a) + nn.getY(b), nn.getZ(a) + nn.getZ(b)).normalize(); for (const k of [a, b]) nn.setXYZ(k, v.x, v.y, v.z); }
  const m = new THREE.Mesh(g, MAT.rock); m.receiveShadow = true; m.castShadow = Math.hypot(x, z) < 260; m.matrixAutoUpdate = false; if (m.castShadow) STATIC_CASTERS.push(m); scene.add(m); return m;
}
function serras() {
  const far = [[-205, -205, 95, 58], [-262, -120, 120, 66], [-290, -30, 88, 60], [-300, 70, 130, 72], [-215, -280, 140, 80], [-120, -300, 85, 55], [-30, -285, 105, 62], [60, -310, 78, 60], [170, -285, 110, 64], [285, -190, 96, 58], [300, -60, 124, 70], [290, 60, 74, 56], [282, 190, 118, 66], [170, 292, 92, 60], [60, 300, 128, 70], [-20, 290, 84, 54], [-190, 285, 112, 66], [-285, 190, 98, 60], [-370, -190, 170, 95], [-400, 120, 150, 100], [400, -160, 165, 96], [380, 150, 150, 100], [130, 420, 170, 100], [-60, -430, 160, 100]];
  far.forEach(([x, z, h, r], i) => { inselberg(x, z, h * .82, r * .8, i + 11); if (i < 18 && i % 2) inselberg(x * 1.07 + r * .7, z * 1.05 - r * .5, h * .5, r * .55, i + 60); });
}
