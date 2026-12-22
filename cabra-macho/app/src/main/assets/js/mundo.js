/* Cabra Macho — núcleo do mundo: renderizador, terreno do sertão, céu, dia/noite, colisões e placas. */
'use strict';

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.18, 2400);
scene.add(camera);

/* ---------- Materiais (texturas em visual.js) ---------- */
const MAT = {
  plain: wettable(litMat({}, 'plaster', .7)),
  wood: wettable(litMat({}, 'wood', .8)),
  rock: wettable(litMat({}, 'rock', 1)),
  tile: wettable(litMat({ side: THREE.DoubleSide }, 'tile', 1)),
  cloth: litMat({}, 'cloth', .5),
  metal: litMat({ specular: 0x8a8578, shininess: 46 }, 'cloth', .15),
  glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
};
MAT.roof = MAT.tile; MAT.far = MAT.rock;

/* ---------- Lotes estáticos por região (frustum culling + poucas chamadas de desenho) ---------- */
const CHUNK = 150, chunks = new Map(), STATIC_CASTERS = [];
function B(kind, x, z) {
  const key = kind + ':' + Math.floor(x / CHUNK) + ':' + Math.floor(z / CHUNK);
  let b = chunks.get(key); if (!b) chunks.set(key, b = new Batch()); return b;
}
function finalizeBatches() {
  for (const [key, b] of chunks) {
    if (!b.size) continue; const kind = key.split(':')[0];
    const m = b.mesh(MAT[kind], kind !== 'glow' && kind !== 'far', kind !== 'glow' && kind !== 'far');
    if (m.castShadow) STATIC_CASTERS.push(m);
    scene.add(m);
  }
  chunks.clear();
}

/* ---------- Estradas (curvas) ---------- */
const ROADS = [
  { w: 6, pts: [[0, -30], [-6, -42], [-20, -52], [-30, -57.5]] },                      // Cococi → Quixadá
  { w: 6, pts: [[0, 42], [6, 56], [30, 62], [58, 66], [78, 76]] },                       // Cococi → Serra do Pereiro
  { w: 6, pts: [[0, -30], [14, -44], [40, -58], [66, -76], [82, -88]] },                 // Cococi → Crato
  { w: 6, pts: [[0, 42], [-12, 58], [-40, 70], [-70, 80], [-88, 84]] },                  // Cococi → Missão Velha
  { w: 9, pts: [[0, -32], [0, 6], [0, 44]] },                                             // rua de Cococi
  { w: 12, pts: [[-24, -57.5], [-70, -57.5], [-122, -57.5]] },                             // rua de Quixadá
  { w: 10, rail: true, pts: [[-98, -76], [-98, 20], [-98, 120], [-98, 244]] },            // Rede de Viação Cearense (norte–sul)
];
const RAIL_X = -98, RAIL_Z0 = -76, RAIL_Z1 = 244;
const ROADSEG = []; const RGRID = new Map(), RCELL = 20;
for (const r of ROADS) {
  r.curve = new THREE.CatmullRomCurve3(r.pts.map(([x, z]) => new V3(x, 0, z)), false, 'centripetal');
  const n = Math.max(4, Math.round(r.curve.getLength() / 3)); r.samples = r.curve.getSpacedPoints(n);
  for (let i = 0; i < r.samples.length - 1; i++) {
    const a = r.samples[i], b = r.samples[i + 1], s = { ax: a.x, az: a.z, bx: b.x, bz: b.z, w: r.w };
    const cx0 = Math.floor((Math.min(a.x, b.x) - 30) / RCELL), cx1 = Math.floor((Math.max(a.x, b.x) + 30) / RCELL);
    const cz0 = Math.floor((Math.min(a.z, b.z) - 30) / RCELL), cz1 = Math.floor((Math.max(a.z, b.z) + 30) / RCELL);
    for (let cx = cx0; cx <= cx1; cx++) for (let cz = cz0; cz <= cz1; cz++) { const k = cx + ',' + cz; (RGRID.get(k) || RGRID.set(k, []).get(k)).push(s); }
    ROADSEG.push(s);
  }
}
function roadDist(x, z) {
  const list = RGRID.get(Math.floor(x / RCELL) + ',' + Math.floor(z / RCELL)); if (!list) return 99;
  let best = 99;
  for (const s of list) {
    const dx = s.bx - s.ax, dz = s.bz - s.az, l2 = dx * dx + dz * dz || 1;
    const t = clamp(((x - s.ax) * dx + (z - s.az) * dz) / l2, 0, 1);
    const d = Math.hypot(x - s.ax - dx * t, z - s.az - dz * t) - s.w * .5; if (d < best) best = d;
  }
  return Math.max(0, best);
}

/* ---------- Terreno ---------- */
// áreas planas das cidades (retângulos) e "caída" suave para o relevo
const FLATS = [
  { x0: -30, x1: 30, z0: -34, z1: 64, f: 22 },        // Cococi
  { x0: -132, x1: -24, z0: -82, z1: -34, f: 20 },     // Quixadá
  { x0: 64, x1: 126, z0: 62, z1: 126, f: 14 },        // Serra do Pereiro (fazenda)
  { x0: 64, x1: 126, z0: -120, z1: -64, f: 16 },      // Crato
  { x0: -124, x1: -66, z0: 68, z1: 112, f: 14 },      // Missão Velha
  { x0: -106, x1: -90, z0: -84, z1: 244, f: 12 },     // leito da ferrovia
  { x0: 36, x1: 80, z0: -44, z1: 6, f: 12 },          // Grota Seca (chão da grota)
];
const railMask = (x, z) => sstep(6, 18, Math.abs(x - RAIL_X)) + (1 - sstep(-84, -78, z) * sstep(246, 240, z));
// leito seco do Rio Jaguaribe: faixa de areia que serpenteia de norte a sul a leste de Cococi
const riverX = z => 44 + 7 * Math.sin(z * .045) + 3 * Math.sin(z * .13);
const riverDist = (x, z) => Math.abs(x - riverX(z));
function flatMask(x, z) {
  let m = 1;
  for (const t of FLATS) {
    const dx = Math.max(t.x0 - x, 0, x - t.x1), dz = Math.max(t.z0 - z, 0, z - t.z1);
    m = Math.min(m, sstep(0, t.f, Math.hypot(dx, dz)));
  }
  return Math.min(m, sstep(2, 24, roadDist(x, z)));
}
const terrace = (h, s) => { const k = Math.floor(h / s), f = h / s - k; return (k + sstep(.55, 1, f)) * s; };
const SEA_Y = -0.35;
function seaMask(x, z) {
  const shore = -84 + 2.2 * Math.sin(x * .07) + 1.5 * Math.sin(x * .19);
  return sstep(shore, shore - 11, z) * sstep(-168, -150, x) * sstep(14, 0, x);
}
function heightFn(x, z) {
  let h = (fbm(x * .0062 + 3.1, z * .0062 - 1.7, 4) - .5) * 15 + (vnoise(x * .05, z * .05) - .5) * 1.2;
  h *= flatMask(x, z);
  // borda do mapa: colinas e mesas em terraços (a ferrovia corta a serra por um desfiladeiro)
  const m = Math.max(Math.abs(x), Math.abs(z)) + (fbm(x * .011, z * .011, 3) - .5) * 70, rm = clamp(railMask(x, z), 0, 1);
  const e = sstep(188, 300, m);
  if (e > 0) { // serras cearenses: cristas longas e arredondadas, com chapada no alto
    const rg = 1 - Math.abs(2 * fbm(x * .0052 + 9, z * .0052 + 4, 4) - 1), hh = 8 + 105 * rg ** 2.4 + 22 * fbm(x * .02, z * .02, 3);
    h += Math.min(hh, 74 + (hh - 74) * .25) * e * rm;
  }
  // Serra do Pereiro: anel de serras aberto para o lado de Cococi
  const ds = Math.hypot(x - 95, z - 95), ring = sstep(1.0, 1.45, Math.abs(angDiff(Math.atan2(z - 95, x - 95), -2.36)));
  h += (Math.exp(-((ds - 60) ** 2) / 260) * 15 + sstep(68, 120, ds) * sstep(160, 125, ds) * 9) * ring;
  // serrote atrás de Missão Velha, cortado pelo leito da ferrovia
  h += sstep(120, 138, z) * sstep(62, 22, Math.abs(x + 95)) * 24 * sstep(7, 17, Math.abs(x - RAIL_X));
  // leito seco do rio
  h -= 1.3 * sstep(11, 3, riverDist(x, z)) * sstep(-130, -100, z) * sstep(150, 120, z);
  // açude ao sul de Quixadá (em volta dele o chão nunca fica abaixo do nível da água)
  if (z < -70 && x > -215 && x < 50) h = Math.max(h, .15 * sstep(-70, -78, z));
  return lerp(h, -4.5, seaMask(x, z));
}
const T_SIZE = 1600, T_SEG = 320, T_STEP = T_SIZE / T_SEG, T_HALF = T_SIZE / 2, T_W = T_SEG + 1;
const TH = new Float32Array(T_W * T_W);
function groundY(x, z) {
  const fx = (x + T_HALF) / T_STEP, fz = (z + T_HALF) / T_STEP;
  let i = Math.floor(fx), j = Math.floor(fz);
  if (i < 0 || j < 0 || i >= T_SEG || j >= T_SEG) return 0;
  const u = fx - i, v = fz - j, k = j * T_W + i;
  const ha = TH[k], hb = TH[k + 1], hc = TH[k + T_W], hd = TH[k + T_W + 1];
  return u + v <= 1 ? ha + (hb - ha) * u + (hc - ha) * v : hd + (hc - hd) * (1 - u) + (hb - hd) * (1 - v);
}
function groundNormal(x, z, out) {
  const e = 1.2; return out.set(groundY(x - e, z) - groundY(x + e, z), 2 * e, groundY(x, z - e) - groundY(x, z + e)).normalize();
}
// regiões de cor especiais
const REGIONS = { forest: [[118, -138], [150, -62], [60, -150], [-5, 130]] }; // matas de juazeiro (Cariri e grotas)
const inCariri = (x, z) => Math.hypot(x - 100, z + 112) < 105;
function terrainColor(x, z, h, slope, out) {
  const n1 = fbm(x * .012, z * .012, 3), n2 = fbm(x * .04 + 5, z * .04, 2), n3 = vnoise(x * .2, z * .2);
  out.copy(TC.red).lerp(TC.sand, sstep(.35, .7, n1)).lerp(TC.pale, sstep(.6, .85, n2) * .55);
  const fm = flatMask(x, z);
  out.lerp(TC.grass, sstep(.5, .72, fbm(x * .02 - 7, z * .02 + 3, 3)) * .62 * fm); // caatinga seca em manchas
  out.multiplyScalar(.95 + n3 * .1);
  out.lerp(TC.dirt, (1 - fm) * .6);
  if (h > 6) out.lerp(TC.scrub, sstep(6, 22, h + (n2 - .5) * 14) * (.45 + n1 * .6)); // encosta coberta de mata branca
  // leito do rio: areia clara e seixos
  const rd = riverDist(x, z); if (z > -130 && z < 150) out.lerp(TC.pale, sstep(11, 4, rd) * .8 * (.8 + n3 * .3));
  // Cariri: verde de chapada, mais úmido
  const ca = Math.hypot(x - 100, z + 112); out.lerp(TC.chapada, sstep(105, 40, ca + (n2 - .5) * 26) * .72);
  for (const [fx, fz] of REGIONS.forest) out.lerp(TC.forest, sstep(34, 20, Math.hypot(x - fx, z - fz) + (n2 - .5) * 12) * .8);
  out.lerp(TC.adobe, sstep(38, 26, Math.hypot(x - 95, z + 95)) * .35);
  out.lerp(TC.cinder, sstep(34, 20, Math.hypot(x + 95, z - 95)) * .5);
  const sea = seaMask(x, z); if (sea > 0) out.lerp(h < -1 ? TC.deep : TC.shore, sstep(0, .5, sea));
  return out;
}
const TC = { red: lin(0xbd8259), sand: lin(0xd2a478), pale: lin(0xe9d8bd), grass: lin(0x8f8c68), dirt: lin(0xcba27a), rock: lin(0x7a3a24),
  scrub: lin(0x77704e), chapada: lin(0x6d8a45), forest: lin(0x55703a), adobe: lin(0xd9ab72), cinder: lin(0x6a5a50), shore: lin(0xd3b48a), deep: lin(0x4f5f55) };

function buildTerrain() {
  for (let j = 0; j < T_W; j++) for (let i = 0; i < T_W; i++) TH[j * T_W + i] = heightFn(-T_HALF + i * T_STEP, -T_HALF + j * T_STEP);
  groundFn = groundY;
  const pos = new Float32Array(T_W * T_W * 3), col = new Float32Array(T_W * T_W * 3), uv = new Float32Array(T_W * T_W * 2), c = new THREE.Color();
  for (let j = 0; j < T_W; j++) for (let i = 0; i < T_W; i++) {
    const k = j * T_W + i, x = -T_HALF + i * T_STEP, z = -T_HALF + j * T_STEP, h = TH[k];
    pos[k * 3] = x; pos[k * 3 + 1] = h; pos[k * 3 + 2] = z;
    const hx = TH[k + (i < T_SEG ? 1 : 0)] - TH[k - (i > 0 ? 1 : 0)], hz = TH[k + (j < T_SEG ? T_W : 0)] - TH[k - (j > 0 ? T_W : 0)];
    terrainColor(x, z, h, Math.hypot(hx, hz) / (2 * T_STEP), c);
    col[k * 3] = c.r; col[k * 3 + 1] = c.g; col[k * 3 + 2] = c.b;
    uv[k * 2] = x / 7; uv[k * 2 + 1] = z / 7;
  }
  const g0 = new THREE.BufferGeometry(), N = 10, C = T_SEG / N;
  g0.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g0.setAttribute('color', new THREE.BufferAttribute(col, 3)); g0.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const all = new Uint32Array(T_SEG * T_SEG * 6); let n = 0;
  const quad = (o, m, i, j) => { const a = j * T_W + i, b = a + 1, cc = a + T_W, d = cc + 1; o[m++] = a; o[m++] = cc; o[m++] = b; o[m++] = b; o[m++] = cc; o[m++] = d; return m; };
  for (let j = 0; j < T_SEG; j++) for (let i = 0; i < T_SEG; i++) n = quad(all, n, i, j);
  g0.setIndex(new THREE.BufferAttribute(all, 1)); g0.computeVertexNormals();
  // em blocos: só desenha o que a câmera vê
  for (let cj = 0; cj < N; cj++) for (let ci = 0; ci < N; ci++) {
    const idx = new Uint32Array(C * C * 6); let k = 0, lo = 1e9, hi = -1e9;
    for (let j = cj * C; j < (cj + 1) * C; j++) for (let i = ci * C; i < (ci + 1) * C; i++) { k = quad(idx, k, i, j); const h = TH[j * T_W + i]; lo = Math.min(lo, h); hi = Math.max(hi, h); }
    const g = new THREE.BufferGeometry(); for (const a in g0.attributes) g.setAttribute(a, g0.attributes[a]); g.setIndex(new THREE.BufferAttribute(idx, 1));
    const sz = C * T_STEP; g.boundingSphere = new THREE.Sphere(new V3(-T_HALF + (ci + .5) * sz, (lo + hi) / 2, -T_HALF + (cj + .5) * sz), Math.hypot(sz * .71, (hi - lo) / 2) + 4);
    const m = new THREE.Mesh(g, TERRAIN_MAT); m.receiveShadow = true; m.matrixAutoUpdate = false; scene.add(m);
  }
  TERU.uH.value = new THREE.DataTexture(TH, T_W, T_W, THREE.RedFormat, THREE.FloatType); TERU.uH.value.internalFormat = 'R32F'; TERU.uH.value.needsUpdate = true;
}

/* ---------- mapa de mistura do chão: R estrada, G sulcos de roda, B barro rachado, A capim ---------- */
const SPL = { n: 1024, size: 512, d: null };
const TERU = { uSplat: { value: null }, uH: { value: null }, uSand: { value: GTEX.sand.map }, uSandN: { value: GTEX.sand.nrm }, uCrack: { value: GTEX.crack.map }, uCrackN: { value: GTEX.crack.nrm }, uRock: { value: GTEX.rock.map }, uRockN: { value: GTEX.rock.nrm }, uNoise: { value: GTEX.noise.map }, uWet: VIS.wet };
const TERRAIN_MAT = new THREE.MeshPhongMaterial({ vertexColors: true, specular: 0x100c08, shininess: 9 });
TERRAIN_MAT.onBeforeCompile = sh => {
  Object.assign(sh.uniforms, TERU);
  sh.vertexShader = 'varying vec3 vWP, vWN;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vWP = position; vWN = normal;');
  sh.fragmentShader = `varying vec3 vWP, vWN; uniform sampler2D uSplat, uSand, uSandN, uCrack, uCrackN, uRock, uRockN, uNoise; uniform float uWet; vec3 gWN; float gWet;
    vec3 tx(sampler2D t, vec2 u){ vec3 c = texture2D(t,u).rgb; return c*c; } vec2 nx(sampler2D t, vec2 u){ return texture2D(t,u).xy*2.-1.; }
  ` + sh.fragmentShader.replace('#include <map_fragment>', `
    vec2 w = vWP.xz; vec4 sp = texture2D(uSplat, w/512. + .5); float dist = length(vViewPosition); vec4 nz = texture2D(uNoise, w/43.), nf = texture2D(uNoise, w/7.3), nm = texture2D(uNoise, w/310.);
    vec3 wn = normalize(vWN); float slope = 1. - wn.y, far = smoothstep(16., 75., dist);
    float rk = smoothstep(.09, .24, slope + (nz.r-.5)*.17 + (nf.r-.5)*.07);
    vec2 u1 = w/2.9, u2 = mat2(.8,-.6,.6,.8)*w/8.3; float mk = clamp(smoothstep(.42,.6,nz.g)*.6 + far*.7, 0., 1.);
    vec3 det = mix(tx(uSand,u1), tx(uSand,u2), mk); vec2 dn = mix(nx(uSandN,u1), nx(uSandN,u2), mk);
    float rd = smoothstep(.3, .72, sp.r + (nf.r-.5)*.55), rut = sp.g*smoothstep(.25,.6,nz.b+.2);
    det = mix(det, vec3(.80,.76,.70)*(.82+.36*nf.g), rd*.62); dn *= 1. - rd*.55; det *= 1. - rut*.24*(.6+nf.r);
    float ck = smoothstep(.35, .65, sp.b + (nz.r-.5)*.5); vec2 uc = w/4.1; det = mix(det, tx(uCrack,uc)*1.12, ck); dn = mix(dn, nx(uCrackN,uc)*1.3, ck);
    float gr = smoothstep(.2,.8, sp.a + (nf.r-.5)*.6)*(1.-rd)*(1.-ck); det *= mix(vec3(1.), vec3(.80,.78,.55)*(.72+.55*nf.g), gr*.62);
    diffuseColor.rgb *= det*(.74 + .52*nm.r)*(.84 + .32*nz.r);
    // encostas: copas da mata branca vistas de longe
    float hl = smoothstep(7., 20., vWP.y + (nz.r-.5)*14.)*smoothstep(28., 60., dist); if (hl > .01) { float tr = texture2D(uNoise, w/34.).a*.6 + texture2D(uNoise, w/57.+.4).a*.5, tk = smoothstep(.40,.20, tr); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.135,.145,.075), vec3(.33,.30,.23), nz.b)*(.6+.8*nf.r), tk*hl*(1.-rk*.75)*.9); }
    vec3 bw = pow(abs(wn), vec3(4.)); bw /= bw.x+bw.y+bw.z; vec2 ra = vWP.zy/9., rb = vWP.xy/9., rc = w/9.;
    vec3 rt = tx(uRock,ra)*bw.x + tx(uRock,rb)*bw.z + tx(uRock,rc)*bw.y; vec2 na = nx(uRockN,ra), nb = nx(uRockN,rb), nc = nx(uRockN,rc);
    vec3 rcol = mix(vec3(.30,.235,.185), vec3(.40,.30,.21), nm.g) * (.7+.5*nz.r); rcol = mix(rcol, diffuseColor.rgb*.9, .28);
    diffuseColor.rgb = mix(diffuseColor.rgb, rcol*rt*1.35, rk);
    vec3 sn = vec3(dn.x, 0., dn.y)*(1.-far*.6)*.85, rn = vec3(nb.x*bw.z+nc.x*bw.y, na.y*bw.x+nb.y*bw.z, na.x*bw.x+nc.y*bw.y)*1.1; gWN = normalize(wn + mix(sn, rn, rk));
    gWet = uWet*(.35 + .65*smoothstep(.55,.35,nf.r)*(1.-rk)); diffuseColor.rgb *= 1. - .45*uWet*(.6+.4*gWet);`)
   .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(mix(gWN, normalize(vWN), gWet*.8), 0.)).xyz);')
   .replace('#include <specularmap_fragment>', 'float specularStrength = 1. + gWet*26.;');
};
function buildSplat() { // depois das construções: conhece estradas, casas e margens
  const n = SPL.n, d = SPL.d = new Uint8Array(n * n * 4), st = SPL.size / n, H = SPL.size / 2;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = -H + (i + .5) * st, z = -H + (j + .5) * st, k = (j * n + i) * 4; let road = 0, rut = 0;
    const list = RGRID.get(Math.floor(x / RCELL) + ',' + Math.floor(z / RCELL));
    if (list) { let bd = 99, bw = 6; for (const s of list) { const dx = s.bx - s.ax, dz = s.bz - s.az, l2 = dx * dx + dz * dz || 1, t = clamp(((x - s.ax) * dx + (z - s.az) * dz) / l2, 0, 1), q = Math.hypot(x - s.ax - dx * t, z - s.az - dz * t); if (q - s.w / 2 < bd - bw / 2) { bd = q; bw = s.w; } }
      road = sstep(bw * .5 + 1.6, bw * .5 - 1, bd); rut = Math.max(sstep(.42, .1, Math.abs(bd - .85)), bw > 8 ? sstep(.4, .1, Math.abs(bd - 2.6)) * .7 : 0) * road; }
    const rv = z > -130 && z < 150 ? sstep(7.5, 3, riverDist(x, z)) * sstep(-125, -100, z) * sstep(148, 125, z) : 0, sh = z < -74 && x < 30 && x > -200 ? sstep(-76, -82, z) : 0;
    const fm = flatMask(x, z), g = sstep(.40, .62, fbm(x * .02 - 7, z * .02 + 3, 3) + (inCariri(x, z) ? .14 : 0)) * sstep(.25, .75, fm) * (1 - road) * (1 - rv) * (1 - sh) * sstep(24, 12, groundY(x, z));
    d[k] = road * 255; d[k + 1] = rut * 255; d[k + 2] = Math.max(rv * .9, sh) * 255; d[k + 3] = (.10 * sstep(.2, .6, fm) * (1 - road) * (1 - sh) + .9 * g) * 255;
  }
  for (const [x0, x1, z0, z1] of MAPRECTS) for (let j = Math.max(0, Math.floor((z0 - 1 + H) / st)); j <= Math.min(n - 1, (z1 + 1 + H) / st); j++) for (let i = Math.max(0, Math.floor((x0 - 1 + H) / st)); i <= Math.min(n - 1, (x1 + 1 + H) / st); i++) d[(j * n + i) * 4 + 3] = 0;
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; TERU.uSplat.value = t;
}
const splatA = (x, z) => { const i = (x + SPL.size / 2) / SPL.size * SPL.n | 0, j = (z + SPL.size / 2) / SPL.size * SPL.n | 0; return i < 0 || j < 0 || i >= SPL.n || j >= SPL.n ? 0 : SPL.d[(j * SPL.n + i) * 4 + 3] / 255; };

/* ---------- Colisões: caixas alinhadas aos eixos numa grade espacial ---------- */
const WALLS = [], WGRID = new Map(), WCELL = 8, FLOORS = [], FGRID = new Map();
function gridAdd(grid, o) {
  for (let cx = Math.floor(o.x0 / WCELL); cx <= Math.floor(o.x1 / WCELL); cx++)
    for (let cz = Math.floor(o.z0 / WCELL); cz <= Math.floor(o.z1 / WCELL); cz++) { const k = cx + ',' + cz; (grid.get(k) || grid.set(k, []).get(k)).push(o); }
}
function addWall(x0, x1, z0, z1, h = 4, y0 = null, tag) {
  if (y0 === null) y0 = Math.min(groundY(x0, z0), groundY(x1, z1), groundY((x0 + x1) / 2, (z0 + z1) / 2)) - .5;
  const w = { x0, x1, z0, z1, y0, y1: y0 + h + .5, tag }; WALLS.push(w); gridAdd(WGRID, w); return w;
}
function addWallC(x, z, r, h, tag) { return addWall(x - r, x + r, z - r, z + r, h, null, tag); }
function addFloor(x0, x1, z0, z1, top) { const f = { x0, x1, z0, z1, top }; FLOORS.push(f); gridAdd(FGRID, f); }
let _stamp = 0;
function nearWalls(x, z, r, out) {
  out.length = 0; _stamp++;
  for (let cx = Math.floor((x - r) / WCELL); cx <= Math.floor((x + r) / WCELL); cx++)
    for (let cz = Math.floor((z - r) / WCELL); cz <= Math.floor((z + r) / WCELL); cz++) {
      const l = WGRID.get(cx + ',' + cz); if (!l) continue;
      for (const w of l) if (w._s !== _stamp) { w._s = _stamp; out.push(w); }
    }
  return out;
}
const _nw = [];
// empurra um círculo (pos.x,pos.z, raio r) para fora das paredes; y = altura dos pés
function collideCircle(p, r, y = null) {
  let hit = false;
  for (let it = 0; it < 2; it++) {
    nearWalls(p.x, p.z, r + .5, _nw);
    for (const w of _nw) {
      if (y !== null && (y > w.y1 - .35 || y + 1.6 < w.y0)) continue;
      const cx = clamp(p.x, w.x0, w.x1), cz = clamp(p.z, w.z0, w.z1), dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      hit = true;
      if (d2 > 1e-8) { const d = Math.sqrt(d2), k = (r - d) / d; p.x += dx * k; p.z += dz * k; }
      else { // centro dentro da caixa: sai pelo lado mais próximo
        const l = p.x - w.x0, rr = w.x1 - p.x, b = p.z - w.z0, f = w.z1 - p.z, m = Math.min(l, rr, b, f);
        if (m === l) p.x = w.x0 - r; else if (m === rr) p.x = w.x1 + r; else if (m === b) p.z = w.z0 - r; else p.z = w.z1 + r;
      }
    }
  }
  return hit;
}
function pointBlocked(x, y, z) {
  nearWalls(x, z, .1, _nw);
  for (const w of _nw) if (x > w.x0 && x < w.x1 && z > w.z0 && z < w.z1 && y > w.y0 && y < w.y1) return true;
  return false;
}
// altura do chão considerando pisos (varandas, assoalhos)
function floorY(x, z) {
  let y = groundY(x, z); const l = FGRID.get(Math.floor(x / WCELL) + ',' + Math.floor(z / WCELL));
  if (l) for (const f of l) if (x >= f.x0 && x <= f.x1 && z >= f.z0 && z <= f.z1 && f.top > y) y = f.top;
  return y;
}
// raio contra paredes e terreno: devolve distância do primeiro impacto (ou maxT) e normal
const RAYHIT = { t: 0, n: new V3(), wall: null, ground: false };
function rayWorld(o, d, maxT, ignoreTag) {
  let best = maxT, bw = null, bn = 0;
  const ex = o.x + d.x * maxT, ez = o.z + d.z * maxT;
  const sx0 = Math.min(o.x, ex), sx1 = Math.max(o.x, ex), sz0 = Math.min(o.z, ez), sz1 = Math.max(o.z, ez);
  for (const w of WALLS) {
    if (w.x1 < sx0 || w.x0 > sx1 || w.z1 < sz0 || w.z0 > sz1 || (ignoreTag && w.tag === ignoreTag)) continue;
    let t0 = 0, t1 = best, ax = -1;
    for (let a = 0; a < 3; a++) {
      const oo = a === 0 ? o.x : a === 1 ? o.y : o.z, dd = a === 0 ? d.x : a === 1 ? d.y : d.z;
      const lo = a === 0 ? w.x0 : a === 1 ? w.y0 : w.z0, hi = a === 0 ? w.x1 : a === 1 ? w.y1 : w.z1;
      if (Math.abs(dd) < 1e-9) { if (oo < lo || oo > hi) { t0 = 1; t1 = 0; break; } continue; }
      let ta = (lo - oo) / dd, tb = (hi - oo) / dd; if (ta > tb) { const s = ta; ta = tb; tb = s; }
      if (ta > t0) { t0 = ta; ax = a; } if (tb < t1) t1 = tb; if (t0 > t1) break;
    }
    if (t0 <= t1 && t0 > 0 && t0 < best) { best = t0; bw = w; bn = ax; }
  }
  // terreno: marcha ao longo do raio
  let gt = -1; const step = .5;
  for (let t = step; t < best; t += step) {
    const y = o.y + d.y * t, g = groundY(o.x + d.x * t, o.z + d.z * t);
    if (y < g) { let a = t - step, b = t; for (let k = 0; k < 6; k++) { const m = (a + b) / 2; if (o.y + d.y * m < groundY(o.x + d.x * m, o.z + d.z * m)) b = m; else a = m; } gt = (a + b) / 2; break; }
  }
  RAYHIT.ground = false; RAYHIT.wall = null;
  if (gt > 0 && gt < best) { RAYHIT.t = gt; RAYHIT.ground = true; groundNormal(o.x + d.x * gt, o.z + d.z * gt, RAYHIT.n); return RAYHIT; }
  RAYHIT.t = best; RAYHIT.wall = bw;
  if (bw) RAYHIT.n.set(bn === 0 ? -Math.sign(d.x) : 0, bn === 1 ? -Math.sign(d.y) : 0, bn === 2 ? -Math.sign(d.z) : 0);
  return RAYHIT;
}
function lineOfSight(a, b, ignoreTag) {
  const d = _los.subVectors(b, a), L = d.length(); d.divideScalar(L);
  return rayWorld(a, d, L, ignoreTag).t >= L - .3;
}
const _los = new V3();

/* ---------- Céu, sol, lua, estrelas, nuvens ---------- */
const skyU = {
  top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, bot: { value: new THREE.Color() },
  sunC: { value: new THREE.Color() }, sunD: { value: new V3() }, moonD: { value: new V3() }, glow: { value: 1 }, night: { value: 0 }
};
skyU.uNoise = { value: GTEX.noise.map }; skyU.time = VIS.time; skyU.cover = { value: .4 }; skyU.storm = { value: 0 };
const sky = new THREE.Mesh(new THREE.SphereGeometry(2000, 48, 24), new THREE.ShaderMaterial({
  uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: false,
  vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }`,
  fragmentShader: `uniform vec3 top,hor,bot,sunC,sunD,moonD; uniform float glow,night,time,cover,storm; uniform sampler2D uNoise; varying vec3 vD;
  float cl(vec2 u){ vec4 a = texture2D(uNoise, u), b = texture2D(uNoise, u*3.7+.31); return a.r*.72 + b.g*.20 + b.r*.08; }
  void main(){ vec3 d = normalize(vD); float y = d.y;
    vec3 c = mix(hor, top, pow(smoothstep(-.015, .62, y), .58)); c = mix(c, bot, smoothstep(.0, -.25, y)*.6);
    float s = max(dot(d, sunD), 0.), up = smoothstep(-.12, .05, sunD.y), m = max(dot(d, moonD), 0.);
    c += sunC * (pow(s, 4.)*.16*glow + pow(s, 28.)*.34 + pow(s, 420.)*1.6) * up;
    c += sunC * smoothstep(.99955, .99975, s) * 16. * smoothstep(-.03, .0, y) * up;
    if (night > .01) { float mw = pow(max(0., 1.-abs(dot(d, normalize(vec3(.55,.35,-.76))))*2.6), 2.); vec4 w = texture2D(uNoise, d.xz*1.3+d.y*.7); c += vec3(.16,.19,.30)*mw*(.25+w.r*w.g*1.7)*night*.34;
      float md = smoothstep(.99935, .9995, m); vec4 cr = texture2D(uNoise, d.xy*7.); c = mix(c, vec3(1.9,1.95,2.1)*(.55+.6*cr.r), md*night); c += vec3(.30,.38,.60)*(pow(m, 90.)*.42 + pow(m, 9.)*.07)*night; }
    if (y > .005) { vec2 p = d.xz/(y+.13); vec2 u = p*.055 + time*vec2(.0011,.0004); float cv = mix(.60, .30, cover); vec3 L = up > .5 ? sunD : moonD;
      float n = cl(u), dn = smoothstep(cv, cv+.26, n), n2 = cl(u + L.xz/(L.y+.35)*.012), lit = clamp(.62 + (n-n2)*5.5, 0., 1.);
      float ci = smoothstep(.40, .80, texture2D(uNoise, p*vec2(.03,.011)+time*.0006).g)*.42*(1.-dn);
      vec3 sc = mix(vec3(.10,.13,.22), sunC, up); vec3 dark = mix(hor*.62 + top*.30, hor*.34, storm), lite = sc*(1.25 + pow(s,6.)*1.3*up) + hor*.25; lite = mix(lite, hor*.75, storm*.8);
      vec3 cc = mix(dark, lite, lit*lit*(1.-dn*.35)); float fade = smoothstep(.01, .16, y);
      c = mix(c, lite, ci*fade); c = mix(c, cc, dn*fade*(.94 - .34*(1.-cover))); }
    gl_FragColor = vec4(max(c,vec3(0.)), 1.);
    #include <tonemapping_fragment>
    #include <encodings_fragment>
  }`
}));
sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);

// serras distantes em camadas azuladas (só silhueta e neblina)
const ridges = (() => {
  const pos = [], lay = [], idx = [];
  [[760, 60, 95, .0], [1080, 95, 150, .4], [1500, 150, 230, .8]].forEach(([R, h0, h1, k], q) => {
    const n = 260, b = pos.length / 3;
    for (let i = 0; i <= n; i++) { const a = i / n * TAU, cx = Math.cos(a) * 3.1 + q * 9, cz = Math.sin(a) * 3.1; let r = 1 - Math.abs(2 * fbm(cx * 1.4, cz * 1.4, 5) - 1); r = r * r; const pl = Math.min(r, .62 + (r - .62) * .3), h = h0 * .3 + (h1 + h0) * pl * (.55 + .7 * vnoise(cx * .7 + 5, cz * .7));
      for (const y of [-60, h]) { pos.push(Math.cos(a) * R, y, Math.sin(a) * R); lay.push(k, y < 0 ? 0 : 1); } if (i < n) { const c = b + i * 2; idx.push(c, c + 1, c + 2, c + 1, c + 3, c + 2); } }
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('lay', new THREE.Float32BufferAttribute(lay, 2)); g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: skyU, side: THREE.DoubleSide, fog: false,
    vertexShader: 'attribute vec2 lay; varying vec2 vL; varying vec3 vP; void main(){ vL = lay; vec4 w = modelMatrix*vec4(position,1.); vP = w.xyz - cameraPosition; gl_Position = projectionMatrix*viewMatrix*w; }',
    fragmentShader: `uniform vec3 top,hor,sunC,sunD; uniform float night,storm; varying vec2 vL; varying vec3 vP; void main(){ vec3 d = normalize(vP); float s = pow(max(dot(d,sunD),0.),6.); vec3 base = mix(vec3(.13,.115,.075), vec3(.10,.12,.15), vL.x)*(.25 + .75*(1.-night)) * (.4+dot(sunC,vec3(.33)));
      vec3 hz = hor + sunC*s*.10; float k = mix(.60, .84, vL.x) + (1.-vL.y)*.22; gl_FragColor = vec4(mix(mix(base, top*.7, .35), hz, min(1., k + storm)), 1.);
      #include <tonemapping_fragment>
      #include <encodings_fragment>
    }` }));
  m.frustumCulled = false; m.renderOrder = -7; scene.add(m); return m;
})();

const stars = (() => {
  const n = 700, p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const a = Math.random() * TAU, y = Math.random() ** .7; const r = Math.sqrt(1 - y * y); p[i * 3] = Math.cos(a) * r * 1800; p[i * 3 + 1] = y * 1800 + 40; p[i * 3 + 2] = Math.sin(a) * r * 1800; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const s = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, depthWrite: false, fog: false }));
  s.frustumCulled = false; s.renderOrder = -9; scene.add(s); return s;
})();

/* ---------- Luzes ---------- */
const hemi = new THREE.HemisphereLight(0xffffff, 0x000000, .7); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 1.6);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 1, far: 300 });
sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.035;
scene.add(sun, sun.target);
const flash = new THREE.PointLight(0xffb060, 0, 14, 2); scene.add(flash); // clarão dos tiros (sempre existe: evita recompilar shaders)
scene.fog = new THREE.Fog(0xe8965a, 60, 600);

// tabela de cores por elevação do sol (sRGB): e, zênite, horizonte, abaixo, luz do sol, int. sol, hemi céu, hemi chão, int. hemi
const SKYK = [
  [-1.0, 0x070d22, 0x1c2a4e, 0x0c1020, 0xb4c8ff, 2.1, 0x7088cc, 0x3a3e58, 1.75],
  [-.12, 0x101a38, 0x2c3c6c, 0x101426, 0xb4c8ff, 2.0, 0x748ccc, 0x3c3e58, 1.7],
  [-.035, 0x27356a, 0xa0604e, 0x2c2430, 0xff8450, .5, 0x8a7aa8, 0x4a3a36, 1.35],
  [.035, 0x3a5490, 0xf0a060, 0x6a4a36, 0xff9450, 2.6, 0xc4a8b4, 0x7a5a48, 1.0],
  [.13, 0x4270ac, 0xf4c890, 0x8a6a48, 0xffb878, 3.1, 0xccc0c8, 0x8a6a50, 1.05],
  [.32, 0x3f7cb8, 0xe8dcc0, 0x9a7c58, 0xffdcb4, 3.3, 0xc8d4e8, 0x9a7a5a, 1.1],
  [.75, 0x3074bc, 0xd4dce0, 0xa8906c, 0xfff2e2, 3.4, 0xd0dcf0, 0xa08466, 1.15],
];
const ENV = { storm: 0, cover: .42, rain: 0, tod: 17.3, e: 0, night: 0, sunDir: new V3(), lightDir: new V3(), fogCol: new THREE.Color(), horizon: new THREE.Color() };
const _ca = new THREE.Color(), _cb = new THREE.Color();
function keyLerp(col, e) {
  let i = 0; while (i < SKYK.length - 2 && e > SKYK[i + 1][0]) i++;
  const a = SKYK[i], b = SKYK[i + 1], t = clamp((e - a[0]) / (b[0] - a[0]), 0, 1);
  return [_ca.set(a[col]).lerp(_cb.set(b[col]), t).clone(), lerp(a[5], b[5], t), lerp(a[8], b[8], t)];
}
const glowSprites = []; // brilhos de lampiões (atualizados à noite)
function updateEnv(tod, focus) {
  ENV.tod = tod; if (typeof cullFlora === 'function' && typeof QUAL !== 'undefined') cullFlora(camera.position, QUAL.level);
  const th = (tod - 6) / 12 * Math.PI;
  const sd = ENV.sunDir.set(-Math.cos(th), Math.sin(th), -.42).normalize();
  const e = ENV.e = sd.y, night = ENV.night = sstep(.06, -.1, e);
  const [top] = keyLerp(1, e), [hor] = keyLerp(2, e), [bot] = keyLerp(3, e), [sc, si, hi] = keyLerp(4, e);
  const dull = Math.max(ENV.cover - .55, 0) * 1.6 + ENV.rain * .3; // nublado: céu e luz acinzentados
  for (const c of [top, hor]) { const g = (c.r + c.g + c.b) / 3 * lerp(1, .8, dull); c.lerp(_cb.setRGB(g, g * 1.01, g * 1.05), Math.min(.85, dull)); }
  skyU.top.value.copy(top).convertSRGBToLinear().multiplyScalar(1.15); skyU.bot.value.copy(bot).convertSRGBToLinear(); skyU.cover.value = ENV.cover; skyU.storm.value = Math.min(1, ENV.rain + ENV.storm);
  skyU.sunC.value.copy(sc).convertSRGBToLinear().multiplyScalar(lerp(1.25, .5, Math.min(1, dull))); skyU.sunD.value.copy(sd); skyU.moonD.value.copy(sd).negate(); skyU.night.value = night;
  skyU.glow.value = 1 + sstep(.3, .02, Math.abs(e)) * 1.2;
  ENV.horizon.copy(hor);
  // neblina = horizonte um pouco mais poeirento
  ENV.fogCol.copy(hor).lerp(_ca.set(0xc9a27a), .12 * (1 - night)).convertSRGBToLinear().multiplyScalar(1.08);
  scene.fog.color.copy(ENV.fogCol); skyU.hor.value.copy(ENV.fogCol);
  scene.fog.near = lerp(70, 60, night) - sstep(.25, .03, e) * 15; scene.fog.far = lerp(640, 560, night) - sstep(.3, .05, e) * 90 * (1 - night);
  if (ENV.storm > 0.001) { scene.fog.near = lerp(scene.fog.near, 4, ENV.storm); scene.fog.far = lerp(scene.fog.far, 46, ENV.storm); scene.fog.color.lerp(_ca.set(0xb88a5a).convertSRGBToLinear(), ENV.storm * .85); skyU.hor.value.copy(scene.fog.color); }
  // luz direcional: sol de dia, lua de noite (mínimo de 11° para sombras estáveis)
  const useSun = e > -.035;
  ENV.lightDir.copy(useSun ? sd : _p.copy(sd).negate());
  if (ENV.lightDir.y < .19) { ENV.lightDir.y = .19; ENV.lightDir.normalize(); }
  sun.color.copy(sc).convertSRGBToLinear(); sun.intensity = si * lerp(1, .05, Math.min(1, dull)) * (1 - ENV.storm * .5); if (useSun === false) sun.intensity *= sstep(-.035, -.09, e) * .8 + .2;
  const [hs] = keyLerp(6, e), [hg] = keyLerp(7, e);
  hemi.color.copy(hs).convertSRGBToLinear(); hemi.groundColor.copy(hg).convertSRGBToLinear(); hemi.intensity = hi * lerp(1, 1.35, Math.min(1, dull));
  stars.material.opacity = night * .9; stars.visible = night > .02;
  MAT.glow.color.setRGB(lerp(.10, 2.6, night), lerp(.10, 1.9, night), lerp(.11, 1.15, night));
  for (const g of glowSprites) { g.material.opacity = night * .85; g.visible = night > .02; }
}
// a sombra segue o jogador, presa à grade de texels (sem "tremedeira")
const _lx = new V3(), _ly = new V3(), _up = new V3(0, 1, 0);
function followShadow(p) {
  const d = ENV.lightDir, texel = (sun.shadow.camera.right - sun.shadow.camera.left) / sun.shadow.mapSize.x;
  _lx.crossVectors(_up, d).normalize(); _ly.crossVectors(d, _lx);
  const px = p.dot(_lx), py = p.dot(_ly), sx = Math.round(px / texel) * texel - px, sy = Math.round(py / texel) * texel - py;
  sun.target.position.copy(p).addScaledVector(_lx, sx).addScaledVector(_ly, sy);
  sun.position.copy(sun.target.position).addScaledVector(d, 140);
  sky.position.copy(camera.position); stars.position.copy(camera.position);
}

/* ---------- Atlas de placas (todas as placas numa textura só) ---------- */
const SIGN = { cv: document.createElement('canvas'), n: 0, p: [], n3: [], uv: [] };
SIGN.cv.width = 1024; SIGN.cv.height = 1024;
const SIGN_STYLES = { cream: ['#ead6ad', '#2a160e', '#4a2a16'], dark: ['#2a1a10', '#f0c060', '#6a4a2a'], red: ['#7a1d12', '#f3dfb8', '#3a0d07'],
  blue: ['#2f4a6b', '#f3dfb8', '#1a2a3a'], white: ['#f0e8d4', '#8a2416', '#a08060'], green: ['#2f5a3a', '#f3dfb8', '#1a3020'], paper: ['#efe2c0', '#3a2012', '#cdb488'] };
const SIGN_CACHE = new Map();
function signCell(text, style = 'cream', sub) {
  const key = text + '|' + style + '|' + (sub || ''); if (SIGN_CACHE.has(key)) return SIGN_CACHE.get(key);
  if (SIGN.n >= 32) { console.warn('atlas de placas cheio'); return SIGN_CACHE.values().next().value; }
  const i = SIGN.n++, col = i % 2, row = i / 2 | 0, x = col * 512, y = row * 64, c = SIGN.cv.getContext('2d'), [bg, fg, br] = SIGN_STYLES[style];
  c.fillStyle = br; c.fillRect(x, y, 512, 64); c.fillStyle = bg; c.fillRect(x + 5, y + 5, 502, 54);
  for (let k = 0; k < 60; k++) { c.fillStyle = `rgba(${Math.random() < .5 ? '0,0,0' : '255,255,255'},.06)`; c.fillRect(x + 5 + Math.random() * 500, y + 5 + Math.random() * 52, 30 + Math.random() * 80, 1 + Math.random() * 2); }
  c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle';
  let fs = 40; c.font = `bold ${fs}px Georgia, serif`; while (c.measureText(text).width > 470 && fs > 16) { fs -= 2; c.font = `bold ${fs}px Georgia, serif`; }
  c.fillText(text, x + 256, y + (sub ? 26 : 34));
  if (sub) { c.font = 'italic 15px Georgia, serif'; c.fillText(sub, x + 256, y + 51); }
  const uv = [x / 1024, 1 - (y + 64) / 1024, (x + 512) / 1024, 1 - y / 1024]; SIGN_CACHE.set(key, uv); return uv;
}
// placa: quadrado texturizado num referencial (Frame) — face voltada para +z local
function addSign(F, text, x, y, z, w, h, style, sub, ry = 0) {
  const [u0, v0, u1, v1] = signCell(text, style, sub);
  const m = F.m.clone().multiply(mtx(x, y, z, 0, ry, 0)), corners = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], uvs = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
  const nrm = new V3(0, 0, 1).transformDirection(m), v = [];
  for (const [cx, cy] of corners) v.push(new V3(cx, cy, 0).applyMatrix4(m));
  for (const k of [0, 1, 2, 0, 2, 3]) { SIGN.p.push(v[k].x, v[k].y, v[k].z); SIGN.n3.push(nrm.x, nrm.y, nrm.z); SIGN.uv.push(uvs[k][0], uvs[k][1]); }
}
function finalizeSigns() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(SIGN.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(SIGN.n3, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(SIGN.uv, 2));
  const t = new THREE.CanvasTexture(SIGN.cv); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
  const m = new THREE.Mesh(g, new THREE.MeshPhongMaterial({ map: t, side: THREE.DoubleSide, specular: 0x080808 })); m.receiveShadow = true; scene.add(m);
}
