/* Cabra Macho — núcleo do mundo: renderizador, terreno do sertão, céu, dia/noite, colisões e placas. */
'use strict';

/* ---------- Renderizador ---------- */
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.domElement.className = 'gl';
$('game').prepend(renderer.domElement);
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.18, 2400);
scene.add(camera);

/* ---------- Texturas e materiais ---------- */
const TEX = {
  grain: grainTex(256, 200, 255, 1400),
  plank: plankTex(),
  strata: canvasTex(64, 256, (c, w, h) => {
    const cols = ['#d98f5a', '#b8643a', '#e8b07a', '#a4502e', '#c97a48', '#f0c690', '#9a4a2c', '#cf8452'];
    let y = 0; while (y < h) { const bh = 6 + Math.random() * 26; c.fillStyle = pick(cols); c.fillRect(0, y, w, bh); y += bh; }
    for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(${Math.random() < .5 ? '60,25,10' : '255,230,200'},.12)`; c.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 6, 1 + Math.random() * 2); }
  }),
  sand: canvasTex(256, 256, (c, w, h) => {
    const img = c.createImageData(w, h), d = img.data;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4, rip = Math.sin((y + 8 * fbm(x * .03, y * .03, 2)) * .45) * 6;
      const v = 222 + rip + (Math.random() - .5) * 34 + (fbm(x * .05, y * .05, 3) - .5) * 40;
      d[i] = v; d[i + 1] = v * .97; d[i + 2] = v * .93; d[i + 3] = 255;
    }
    c.putImageData(img, 0, 0);
    for (let i = 0; i < 260; i++) { const v = 110 + Math.random() * 70 | 0; c.fillStyle = `rgba(${v},${v * .8 | 0},${v * .6 | 0},.6)`; const s = 1 + Math.random() * 3; c.beginPath(); c.arc(Math.random() * w, Math.random() * h, s, 0, TAU); c.fill(); }
  })
};
const MAT = {
  plain: new THREE.MeshLambertMaterial({ vertexColors: true, map: TEX.grain }),
  wood: new THREE.MeshLambertMaterial({ vertexColors: true, map: TEX.plank }),
  strata: new THREE.MeshLambertMaterial({ vertexColors: true, map: TEX.strata }),
  glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
  roof: new THREE.MeshLambertMaterial({ vertexColors: true, map: TEX.grain, transparent: true }),
};
MAT.far = MAT.strata;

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
  if (e > 0) h += terrace((14 + 80 * fbm(x * .0055 + 9, z * .0055 + 4, 3)) * e, 10) * rm;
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
const T_SIZE = 1600, T_SEG = 160, T_STEP = T_SIZE / T_SEG, T_HALF = T_SIZE / 2, T_W = T_SEG + 1;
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
  out.multiplyScalar(.93 + n3 * .14);
  out.lerp(TC.dirt, (1 - fm) * .6);
  if (h > 8) { const band = .5 + .5 * Math.sin(h * .55 + n1 * 3); out.lerp(band > .5 ? TC.cliff1 : TC.cliff2, sstep(8, 18, h) * .85); }
  out.lerp(TC.rock, sstep(.35, .7, slope) * .7);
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
const TC = { red: lin(0xa9683e), sand: lin(0xc68b59), pale: lin(0xe6d2b5), grass: lin(0x6b705c), dirt: lin(0xa77a52), rock: lin(0x7a3a24),
  cliff1: lin(0xb4693c), cliff2: lin(0xd9a066), chapada: lin(0x6d8a45), forest: lin(0x55703a), adobe: lin(0xd9ab72), cinder: lin(0x6a5a50), shore: lin(0xd3b48a), deep: lin(0x4f5f55) };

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
  const idx = new Uint32Array(T_SEG * T_SEG * 6); let n = 0;
  for (let j = 0; j < T_SEG; j++) for (let i = 0; i < T_SEG; i++) {
    const a = j * T_W + i, b = a + 1, cc = a + T_W, d = cc + 1;
    idx[n++] = a; idx[n++] = cc; idx[n++] = b; idx[n++] = b; idx[n++] = cc; idx[n++] = d;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, map: TEX.sand }));
  m.receiveShadow = true; m.matrixAutoUpdate = false; scene.add(m);
  return m;
}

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
const sky = new THREE.Mesh(new THREE.SphereGeometry(2000, 32, 16), new THREE.ShaderMaterial({
  uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: false,
  vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }`,
  fragmentShader: `uniform vec3 top,hor,bot,sunC,sunD,moonD; uniform float glow,night; varying vec3 vD;
  void main(){ vec3 d = normalize(vD); float y = d.y;
    vec3 c = mix(hor, top, pow(smoothstep(-.02, .65, y), .6));
    c = mix(c, bot, smoothstep(.0, -.2, y));
    float s = max(dot(d, sunD), 0.);
    float up = smoothstep(-.12, .05, sunD.y);
    c += sunC * (pow(s, 5.) * .30 * glow + pow(s, 48.) * .55) * up;
    c = mix(c, sunC * 1.6 + vec3(.4), smoothstep(.9993, .9996, s) * smoothstep(-.03, .0, y) * up);
    float m = max(dot(d, moonD), 0.);
    c = mix(c, vec3(.92,.94,1.), smoothstep(.9994, .9996, m) * night);
    c += vec3(.45,.55,.8) * pow(m, 60.) * .25 * night;
    gl_FragColor = vec4(c, 1.); }`
}));
sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);

const stars = (() => {
  const n = 700, p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const a = Math.random() * TAU, y = Math.random() ** .7; const r = Math.sqrt(1 - y * y); p[i * 3] = Math.cos(a) * r * 1800; p[i * 3 + 1] = y * 1800 + 40; p[i * 3 + 2] = Math.sin(a) * r * 1800; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const s = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, depthWrite: false, fog: false }));
  s.frustumCulled = false; s.renderOrder = -9; scene.add(s); return s;
})();

const clouds = (() => {
  const tex = canvasTex(512, 256, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    for (let q = 0; q < 4; q++) {
      const ox = (q % 2) * 256, oy = (q / 2 | 0) * 128;
      for (let i = 0; i < 26; i++) {
        const x = ox + 40 + Math.random() * 176, y = oy + 50 + Math.random() * 40 - Math.abs(x - ox - 128) * .12, r = 14 + Math.random() * 26;
        const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
      }
    }
  });
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  const pos = [], uv = [], idx = [];
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * TAU + Math.random() * .3, r = 900 + Math.random() * 500, y = 160 + Math.random() * 220, w = 260 + Math.random() * 300, h = w * .4;
    const cx = Math.cos(a) * r, cz = Math.sin(a) * r, tx = -Math.sin(a), tz = Math.cos(a), q = i % 4, u0 = (q % 2) * .5, v0 = (q / 2 | 0) * .5, b = pos.length / 3;
    pos.push(cx - tx * w / 2, y - h / 2, cz - tz * w / 2, cx + tx * w / 2, y - h / 2, cz + tz * w / 2, cx + tx * w / 2, y + h / 2, cz + tz * w / 2, cx - tx * w / 2, y + h / 2, cz - tz * w / 2);
    uv.push(u0, 1 - v0 - .5, u0 + .5, 1 - v0 - .5, u0 + .5, 1 - v0, u0, 1 - v0);
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, toneMapped: false }));
  m.frustumCulled = false; m.renderOrder = -8; scene.add(m); return m;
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
  [-1.0, 0x0a1230, 0x2a3a6e, 0x10142a, 0xb4c8ff, 1.35, 0x6a82c8, 0x2a2e48, 1.25],
  [-.12, 0x142040, 0x34457c, 0x14182c, 0xb4c8ff, 1.25, 0x6a82c8, 0x2a2e48, 1.2],
  [-.035, 0x22306a, 0x7a4a62, 0x24202e, 0xff8a50, .55, 0x7a6a98, 0x3a2a2a, .95],
  [.035, 0x2b3a73, 0xe8743e, 0x5a2c1e, 0xff8a40, 1.0, 0xd09a8a, 0x5a3020, .7],
  [.13, 0x3a5288, 0xf2a866, 0x7a4428, 0xffaa60, 1.7, 0xf2c8a0, 0x6b3a22, .78],
  [.32, 0x4a7c9b, 0xeccf9e, 0x8a5a38, 0xffd8a8, 2.0, 0xcfdcf0, 0x7a4a2a, .82],
  [.75, 0x3f7aa0, 0xe6d6b8, 0x9a6a48, 0xfff2e2, 2.25, 0xdde8f4, 0x8a5a3a, .88],
];
const ENV = { storm: 0, tod: 17.3, e: 0, night: 0, sunDir: new V3(), lightDir: new V3(), fogCol: new THREE.Color(), horizon: new THREE.Color() };
const _ca = new THREE.Color(), _cb = new THREE.Color();
function keyLerp(col, e) {
  let i = 0; while (i < SKYK.length - 2 && e > SKYK[i + 1][0]) i++;
  const a = SKYK[i], b = SKYK[i + 1], t = clamp((e - a[0]) / (b[0] - a[0]), 0, 1);
  return [_ca.set(a[col]).lerp(_cb.set(b[col]), t).clone(), lerp(a[5], b[5], t), lerp(a[8], b[8], t)];
}
const glowSprites = []; // brilhos de lampiões (atualizados à noite)
function updateEnv(tod, focus) {
  ENV.tod = tod;
  const th = (tod - 6) / 12 * Math.PI;
  const sd = ENV.sunDir.set(-Math.cos(th), Math.sin(th), -.42).normalize();
  const e = ENV.e = sd.y, night = ENV.night = sstep(.06, -.1, e);
  const [top] = keyLerp(1, e), [hor] = keyLerp(2, e), [bot] = keyLerp(3, e), [sc, si, hi] = keyLerp(4, e);
  skyU.top.value.copy(top); skyU.bot.value.copy(bot);
  skyU.sunC.value.copy(sc); skyU.sunD.value.copy(sd); skyU.moonD.value.copy(sd).negate(); skyU.night.value = night;
  skyU.glow.value = 1 + sstep(.3, .02, Math.abs(e)) * 1.2;
  ENV.horizon.copy(hor);
  // neblina = horizonte um pouco mais poeirento
  ENV.fogCol.copy(hor).lerp(_ca.set(0xc9a27a), .18 * (1 - night));
  scene.fog.color.copy(ENV.fogCol); skyU.hor.value.copy(ENV.fogCol);
  scene.fog.near = lerp(70, 60, night) - sstep(.25, .03, e) * 15; scene.fog.far = lerp(640, 560, night) - sstep(.3, .05, e) * 90 * (1 - night);
  if (ENV.storm > 0.001) { scene.fog.near = lerp(scene.fog.near, 4, ENV.storm); scene.fog.far = lerp(scene.fog.far, 46, ENV.storm); scene.fog.color.lerp(_ca.set(0xb88a5a), ENV.storm * .85); skyU.hor.value.copy(scene.fog.color); }
  // luz direcional: sol de dia, lua de noite (mínimo de 11° para sombras estáveis)
  const useSun = e > -.035;
  ENV.lightDir.copy(useSun ? sd : _p.copy(sd).negate());
  if (ENV.lightDir.y < .19) { ENV.lightDir.y = .19; ENV.lightDir.normalize(); }
  sun.color.copy(sc).convertSRGBToLinear(); sun.intensity = si;
  const [hs] = keyLerp(6, e), [hg] = keyLerp(7, e);
  hemi.color.copy(hs).convertSRGBToLinear(); hemi.groundColor.copy(hg).convertSRGBToLinear(); hemi.intensity = hi;
  stars.material.opacity = night * .9; stars.visible = night > .02;
  clouds.material.color.copy(top).lerp(sc, .55 * (1 - night)).lerp(_ca.set(0xffffff), .35 * sstep(.05, .4, e)).multiplyScalar(lerp(1, .35, night));
  MAT.glow.color.setRGB(lerp(.09, 1.25, night), lerp(.1, 1.05, night), lerp(.12, .85, night));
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
  sky.position.copy(camera.position); stars.position.copy(camera.position); clouds.position.set(camera.position.x, 0, camera.position.z);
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
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide })); m.receiveShadow = true; scene.add(m);
}
