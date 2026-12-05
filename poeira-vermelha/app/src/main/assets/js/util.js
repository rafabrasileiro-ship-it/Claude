/* Poeira Vermelha — utilidades: matemática, ruído, cores, texturas de canvas e geometria mesclada.
   Todos os scripts são clássicos (sem módulos) para funcionar via file:// dentro do WebView. */
'use strict';
const V3 = THREE.Vector3, TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.random() * a.length | 0];
const angDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const dampAng = (a, b, k, dt) => a + angDiff(a, b) * (1 - Math.exp(-k * dt));
const $ = id => document.getElementById(id);

// RNG determinístico: o mundo é sempre igual
function makeRng(seed) {
  return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const wr = makeRng(1899);
const wrnd = (a, b) => a + wr() * (b - a);

function hash2(x, y) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return lerp(lerp(hash2(xi, yi), hash2(xi + 1, yi), u), lerp(hash2(xi, yi + 1), hash2(xi + 1, yi + 1), u), v);
}
function fbm(x, y, oct = 4) {
  let s = 0, a = .5, f = 1, n = 0;
  for (let i = 0; i < oct; i++) { s += a * vnoise(x * f + i * 17.3, y * f - i * 9.1); n += a; a *= .5; f *= 2.03; }
  return s / n;
}

// Cores: o renderizador usa saída sRGB, então cores de material precisam estar em espaço linear
const lin = hex => new THREE.Color(hex).convertSRGBToLinear();
function mixHex(a, b, t) { return new THREE.Color(a).lerp(new THREE.Color(b), t); }

// Texturas de canvas
function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.encoding = THREE.sRGBEncoding;
  t.anisotropy = 4;
  return t;
}
// ruído granulado claro (multiplica as cores de vértice)
function grainTex(size, lo, hi, specks) {
  return canvasTex(size, size, (c, w, h) => {
    const img = c.createImageData(w, h), d = img.data;
    for (let i = 0; i < w * h; i++) {
      const x = i % w, y = i / w | 0;
      let v = lo + (hi - lo) * (0.55 * Math.random() + 0.45 * fbm(x * 0.06, y * 0.06, 3));
      d[i * 4] = v; d[i * 4 + 1] = v * 0.985; d[i * 4 + 2] = v * 0.96; d[i * 4 + 3] = 255;
    }
    c.putImageData(img, 0, 0);
    for (let i = 0; i < specks; i++) { const v = 120 + Math.random() * 90 | 0; c.fillStyle = `rgba(${v},${v - 12},${v - 25},.5)`; c.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2); }
  });
}
// tábuas horizontais (madeira das construções)
function plankTex() {
  return canvasTex(256, 256, (c, w, h) => {
    const rows = 8, rh = h / rows;
    for (let r = 0; r < rows; r++) {
      const base = 200 + Math.random() * 45;
      c.fillStyle = `rgb(${base},${base - 6},${base - 14})`; c.fillRect(0, r * rh, w, rh);
      for (let k = 0; k < 40; k++) { // veios
        const v = base - 20 - Math.random() * 40; c.strokeStyle = `rgba(${v},${v - 10},${v - 22},.35)`; c.lineWidth = 1;
        const y = r * rh + Math.random() * rh; c.beginPath(); c.moveTo(0, y); c.bezierCurveTo(w * .3, y + rnd(-3, 3), w * .6, y + rnd(-3, 3), w, y + rnd(-2, 2)); c.stroke();
      }
      c.fillStyle = 'rgba(40,24,14,.55)'; c.fillRect(0, r * rh, w, 2); // fresta
      for (let n = 0; n < 2; n++) { c.fillStyle = 'rgba(50,30,20,.6)'; const x = Math.random() * w; c.fillRect(x, r * rh + rh * .35, 3, 3); c.fillRect(x, r * rh + rh * .65, 3, 3); }
      const j = Math.random() * w; c.fillStyle = 'rgba(40,24,14,.4)'; c.fillRect(j, r * rh, 2, rh); // emenda
    }
  });
}

/* ---------- Geometria mesclada ----------
   Tudo que é estático vira poucas malhas grandes com cores por vértice: centenas de objetos
   custam poucas chamadas de desenho (o original criava uma malha e um material por peça). */
const UNIT = {};
// chaves: 'box', 'cyl:rTopo:rBase:lados', 'cone:lados', 'sph:w:h', 'ico:det', 'dod', 'tor:tubo:r:t', 'rock:semente'.
// prefixo 'f' (ex.: 'fcyl:..') = versão facetada (normais por face).
function unitGeo(key) {
  if (UNIT[key]) return UNIT[key];
  let flat = key[0] === 'f' && key[1] !== 'r';
  const [t0, a, b, c] = (flat ? key.slice(1) : key).split(':'); const t = t0; let g;
  if (t === 'box') g = new THREE.BoxGeometry(1, 1, 1);
  else if (t === 'cyl') g = new THREE.CylinderGeometry(+a, +b, 1, +c || 8);
  else if (t === 'cone') g = new THREE.ConeGeometry(.5, 1, +a || 8);
  else if (t === 'sph') g = new THREE.SphereGeometry(.5, +a || 8, +b || 6);
  else if (t === 'ico') { g = new THREE.IcosahedronGeometry(.5, +a || 0); flat = true; }
  else if (t === 'dod') { g = new THREE.DodecahedronGeometry(.5, 0); flat = true; }
  else if (t === 'tor') g = new THREE.TorusGeometry(.5, +a, +b || 4, +c || 12);
  else if (t === 'rock') { // rocha facetada: mesma posição = mesmo deslocamento (sem rachaduras)
    g = new THREE.IcosahedronGeometry(.5, 1); flat = true; const p = g.attributes.position, s = +a;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = Math.round(x * 1e3) * 7 + Math.round(y * 1e3) * 13 + Math.round(z * 1e3) * 17;
      const f = .78 + .44 * hash2(k, s); p.setXYZ(i, x * f, y * f * (y > 0 ? .8 : 1), z * f);
    }
  }
  if (g.index) g = g.toNonIndexed();
  if (flat) g.computeVertexNormals();
  return UNIT[key] = g;
}

const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new V3(), _s = new V3(), _nm = new THREE.Matrix3();
function mtx(x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  _e.set(rx, ry, rz); _q.setFromEuler(_e);
  return new THREE.Matrix4().compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
}

let groundFn = () => 0; // trocado pelo terreno quando ele existir (para a oclusão de contato)

class Batch {
  constructor() { this.p = []; this.n = []; this.c = []; this.u = []; }
  get size() { return this.p.length; }
  // geo: geometria não indexada; m: Matrix4; col: THREE.Color linear
  add(geo, m, col, o = {}) {
    const P = geo.attributes.position.array, N = geo.attributes.normal.array, e = m.elements;
    _nm.getNormalMatrix(m); const ne = _nm.elements;
    const j = 1 + (Math.random() * 2 - 1) * (o.jit === undefined ? .06 : o.jit);
    const cr = col.r * j, cg = col.g * j, cb = col.b * j, us = 1 / (o.uv || 2), aoH = o.aoH || 1.3, ao = o.ao !== false;
    const p = this.p, n = this.n, c = this.c, u = this.u;
    for (let i = 0; i < P.length; i += 9) {
      let fx = 0, fy = 0, fz = 0; const base = p.length;
      for (let k = 0; k < 3; k++) {
        const ii = i + k * 3, x = P[ii], y = P[ii + 1], z = P[ii + 2];
        const wx = e[0] * x + e[4] * y + e[8] * z + e[12], wy = e[1] * x + e[5] * y + e[9] * z + e[13], wz = e[2] * x + e[6] * y + e[10] * z + e[14];
        const a = N[ii], b = N[ii + 1], d = N[ii + 2];
        let nx = ne[0] * a + ne[3] * b + ne[6] * d, ny = ne[1] * a + ne[4] * b + ne[7] * d, nz = ne[2] * a + ne[5] * b + ne[8] * d;
        const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
        p.push(wx, wy, wz); n.push(nx, ny, nz); fx += nx; fy += ny; fz += nz;
        const s = ao ? .52 + .48 * sstep(0, aoH, wy - groundFn(wx, wz)) : 1;
        c.push(cr * s, cg * s, cb * s);
      }
      // projeção de UV pela face dominante (densidade de textura constante em qualquer escala)
      const ax = Math.abs(fx), ay = Math.abs(fy), az = Math.abs(fz);
      for (let k = 0; k < 3; k++) {
        const wx = p[base + k * 3], wy = p[base + k * 3 + 1], wz = p[base + k * 3 + 2];
        if (ax >= ay && ax >= az) u.push(wz * us, wy * us); else if (ay >= az) u.push(wx * us, wz * us); else u.push(wx * us, wy * us);
      }
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.computeBoundingSphere();
    return g;
  }
  mesh(mat, cast = true, recv = true) {
    const m = new THREE.Mesh(this.geometry(), mat); m.castShadow = cast; m.receiveShadow = recv; m.matrixAutoUpdate = false; m.updateMatrix(); return m;
  }
}

// "Pincel" de construção: transforma peças locais por um referencial (posição + giro)
class Frame {
  constructor(batches, x, y, z, ry = 0) { this.B = batches; this.m = mtx(x, y, z, 0, ry, 0); this.ry = ry; this.x = x; this.y = y; this.z = z; }
  put(kind, geoKey, col, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0, o) {
    const g = typeof geoKey === 'string' ? unitGeo(geoKey) : geoKey;
    const m = this.m.clone().multiply(mtx(x, y, z, rx, ry, rz, sx, sy, sz));
    this.B(kind, m.elements[12], m.elements[14]).add(g, m, typeof col === 'number' ? lin(col) : col, o);
    return m;
  }
  box(col, x, y, z, w, h, d, o) { return this.put('plain', 'box', col, x, y, z, w, h, d, 0, 0, 0, o); }
  wood(col, x, y, z, w, h, d, o) { return this.put('wood', 'box', col, x, y, z, w, h, d, 0, 0, 0, o); }
  glow(col, x, y, z, w, h, d) { return this.put('glow', 'box', col, x, y, z, w, h, d, 0, 0, 0, { ao: false, jit: .15 }); }
  // ponto local -> mundo
  world(x, y, z) { return new V3(x, y, z).applyMatrix4(this.m); }
  // caixa local -> AABB no mundo (giros de 90°)
  aabb(x, z, w, d) {
    const a = this.world(x - w / 2, 0, z - d / 2), b = this.world(x + w / 2, 0, z + d / 2);
    return [Math.min(a.x, b.x), Math.max(a.x, b.x), Math.min(a.z, b.z), Math.max(a.z, b.z)];
  }
}
