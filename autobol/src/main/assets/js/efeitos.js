// Efeitos: partículas (poeira, faísca, fumaça, fogo, confete), marcas de pneu, sombras de contato, rastro da bola, setas e discos no chão.
import * as THREE from './lib/three.module.min.js';

const FIM = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
const cor = c => { const k = new THREE.Color(c); return [k.r, k.g, k.b]; };

/** Desenhos das partículas, feitos uma vez num canvas: 0 fumaça, 1 faísca, 2 confete, 3 estrela, 4 chama, 5 floco, 6 bolinha, 7 aro. */
let unico = null;
function atlas() {
  if (unico) return unico;
  const T = 128, cv = document.createElement('canvas'); cv.width = T * 4; cv.height = T * 2;
  const g = cv.getContext('2d'), em = (i, f) => { g.save(); g.beginPath(); g.rect(i % 4 * T, (i >> 2) * T, T, T); g.clip(); g.translate((i % 4 + 0.5) * T, ((i >> 2) + 0.5) * T); f(); g.restore(); };
  const rad = (x, y, r, a, b = 0) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(255,255,255,${a})`); q.addColorStop(0.45, `rgba(255,255,255,${a * 0.62})`); q.addColorStop(1, `rgba(255,255,255,${b})`); g.fillStyle = q; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  em(0, () => { let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 22; i++) { const a = r() * 6.28, d = r() * 30; rad(Math.cos(a) * d, Math.sin(a) * d, 14 + r() * 18, 0.20); } });
  em(1, () => { g.scale(1, 0.16); rad(0, 0, 60, 1); rad(0, 0, 34, 1); });
  em(2, () => { g.fillStyle = '#fff'; g.fillRect(-34, -22, 68, 44); });
  em(3, () => { rad(0, 0, 40, 0.9); g.fillStyle = '#fff'; for (const a of [0, Math.PI / 2]) { g.save(); g.rotate(a); g.beginPath(); g.moveTo(0, -60); g.lineTo(6, 0); g.lineTo(0, 60); g.lineTo(-6, 0); g.fill(); g.restore(); } });
  em(4, () => { rad(0, 6, 46, 0.9); rad(0, -12, 32, 0.7); rad(0, 14, 28, 1); });
  em(5, () => { g.strokeStyle = '#fff'; g.lineWidth = 7; g.lineCap = 'round'; for (let i = 0; i < 6; i++) { g.save(); g.rotate(i * Math.PI / 3); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -46); g.moveTo(-11, -38); g.lineTo(0, -26); g.lineTo(11, -38); g.stroke(); g.restore(); } });
  em(6, () => rad(0, 0, 56, 1));
  em(7, () => { g.strokeStyle = '#fff'; g.lineWidth = 9; g.beginPath(); g.arc(0, 0, 50, 0, 7); g.stroke(); });
  const t = new THREE.CanvasTexture(cv); t.generateMipmaps = true; return unico = t;
}

/** Partículas: um único desenho para todas. `soma` = 1 brilha (fogo, faísca), 0 cobre (poeira, confete). */
export class Particulas {
  constructor(max = 700) {
    this.max = max; this.n = 0;
    const F = k => new Float32Array(max * k);
    Object.assign(this, { p: F(3), v: F(3), c: F(4), d: F(4), vida: F(1), dura: F(1), t0: F(1), t1: F(1), alfa: F(1), arr: F(1), peso: F(1), gira: F(1) });
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.ap = new THREE.InstancedBufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage); this.ac = new THREE.InstancedBufferAttribute(this.c, 4).setUsage(THREE.DynamicDrawUsage); this.ad = new THREE.InstancedBufferAttribute(this.d, 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('ip', this.ap); g.setAttribute('ic', this.ac); g.setAttribute('idd', this.ad);
    const m = new THREE.ShaderMaterial({
      uniforms: { uTex: { value: atlas() } }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `attribute vec3 ip; attribute vec4 ic, idd; varying vec2 vU; varying vec4 vC; varying float vS;
        void main() { float a = idd.y, s = sin(a), c = cos(a); vec2 q = position.xy * idd.x; q = vec2(q.x * c - q.y * s, q.x * s + q.y * c); vec4 p = viewMatrix * vec4(ip, 1.0); p.xy += q; gl_Position = projectionMatrix * p;
          float k = idd.z; vU = (vec2(mod(k, 4.0), 1.0 - floor(k / 4.0)) + position.xy * 0.49 + 0.5) / vec2(4.0, 2.0); vC = ic; vS = idd.w; }`,
      fragmentShader: `varying vec2 vU; varying vec4 vC; varying float vS; uniform sampler2D uTex;
        void main() { float a = texture2D(uTex, vU).a * vC.a; if (a < 0.004) discard; gl_FragColor = vec4(vC.rgb, 1.0);${FIM} gl_FragColor = vec4(gl_FragColor.rgb * a, a * (1.0 - vS)); }`,
    });
    this.obj = new THREE.Mesh(g, m); this.obj.frustumCulled = false; this.obj.renderOrder = 8; g.instanceCount = 0;
  }

  /** o: { x, y, z, vx, vy, vz, cor:[r,g,b], tipo, de, ate (tamanho), dura, alfa, soma, arrasto, peso, giro, rot } */
  nova(o) {
    let i = this.n;
    if (i >= this.max) { i = (this.velha = ((this.velha || 0) + 1) % this.max); } else this.n++;
    this.p.set([o.x, o.y, o.z], i * 3); this.v.set([o.vx || 0, o.vy || 0, o.vz || 0], i * 3); this.c.set(o.cor, i * 4);
    this.vida[i] = 0; this.dura[i] = o.dura || 0.6; this.t0[i] = o.de || 0.3; this.t1[i] = o.ate ?? o.de; this.alfa[i] = o.alfa ?? 0.8; this.arr[i] = o.arrasto || 0; this.peso[i] = o.peso || 0; this.gira[i] = o.giro || 0;
    this.d[i * 4 + 1] = o.rot ?? Math.random() * 6.28; this.d[i * 4 + 2] = o.tipo || 0; this.d[i * 4 + 3] = o.soma || 0;
  }

  atualiza(dt) {
    const { p, v, c, d } = this;
    for (let i = 0; i < this.n; i++) {
      this.vida[i] += dt; const t = this.vida[i] / this.dura[i];
      if (t >= 1) {                                              // a última ocupa o lugar da que morreu
        const u = --this.n; if (u !== i) { p.copyWithin(i * 3, u * 3, u * 3 + 3); v.copyWithin(i * 3, u * 3, u * 3 + 3); c.copyWithin(i * 4, u * 4, u * 4 + 4); d.copyWithin(i * 4, u * 4, u * 4 + 4); for (const k of ['vida', 'dura', 't0', 't1', 'alfa', 'arr', 'peso', 'gira']) this[k][i] = this[k][u]; }
        i--; continue;
      }
      const k = Math.exp(-this.arr[i] * dt), a = i * 3;
      v[a] *= k; v[a + 1] = v[a + 1] * k - this.peso[i] * dt; v[a + 2] *= k;
      p[a] += v[a] * dt; p[a + 1] += v[a + 1] * dt; p[a + 2] += v[a + 2] * dt;
      if (p[a + 1] < 0.05 && this.peso[i] > 0) { p[a + 1] = 0.05; v[a + 1] *= -0.3; v[a] *= 0.6; v[a + 2] *= 0.6; this.gira[i] *= 0.5; }
      d[i * 4] = this.t0[i] + (this.t1[i] - this.t0[i]) * (1 - (1 - t) * (1 - t)); d[i * 4 + 1] += this.gira[i] * dt;
      c[i * 4 + 3] = this.alfa[i] * (t < 0.12 ? t / 0.12 : 1 - (t - 0.12) / 0.88);
    }
    this.obj.geometry.instanceCount = this.n; this.obj.visible = this.n > 0;
    for (const at of [this.ap, this.ac, this.ad]) { at.clearUpdateRanges(); at.addUpdateRange(0, this.n * at.itemSize); at.needsUpdate = true; }
  }
}

/** Marcas de pneu: faixas curtas que vão sumindo. */
export class Marcas {
  constructor(corMarca, max = 900) {
    this.max = max; this.i = 0; this.ult = new Map();
    this.pos = new Float32Array(max * 12); this.a = new Float32Array(max * 4); this.t = new Float32Array(max * 4).fill(-99);
    const g = new THREE.BufferGeometry(), idx = [];
    for (let i = 0; i < max; i++) idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    this.ap = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage); this.aa = new THREE.BufferAttribute(this.a, 1).setUsage(THREE.DynamicDrawUsage); this.at = new THREE.BufferAttribute(this.t, 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.ap); g.setAttribute('forca', this.aa); g.setAttribute('quando', this.at); g.setIndex(idx);
    this.u = { uCor: { value: new THREE.Color(corMarca) }, uT: { value: 0 } };
    this.obj = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
      vertexShader: 'attribute float forca, quando; varying float vA; uniform float uT; void main() { vA = forca * clamp(1.0 - (uT - quando) / 14.0, 0.0, 1.0); gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying float vA; uniform vec3 uCor; void main() { if (vA < 0.01) discard; gl_FragColor = vec4(uCor, vA);${FIM}}`,
    }));
    this.obj.frustumCulled = false; this.obj.renderOrder = 1;
  }

  /** Pneu `id` passando por (x, z) com meia largura l; forca 0 interrompe a faixa. y: altura do chão (o campo é plano, a ilha não). */
  risca(id, x, z, dx, dz, l, forca, t, y = 0.022) {
    const u = this.ult.get(id);
    if (forca < 0.05) { if (u) this.ult.delete(id); return; }
    const nx = -dz * l, nz = dx * l;
    if (!u) { this.ult.set(id, { x, y, z, nx, nz, f: 0 }); return; }
    const d = Math.hypot(x - u.x, z - u.z);
    if (d < 0.45) return;
    if (d < 4) {
      const i = this.i++ % this.max;
      this.pos.set([u.x - u.nx, u.y, u.z - u.nz, u.x + u.nx, u.y, u.z + u.nz, x + nx, y, z + nz, x - nx, y, z - nz], i * 12);
      this.a.set([u.f, u.f, forca, forca], i * 4); this.t.fill(t, i * 4, i * 4 + 4);
      this.ap.needsUpdate = this.aa.needsUpdate = this.at.needsUpdate = true;
    }
    this.ult.set(id, { x, y, z, nx, nz, f: forca });
  }

  limpa() { this.t.fill(-99); this.at.needsUpdate = true; this.ult.clear(); }
}

/** Desenhos deitados no chão, todos num desenho só: sombra de contato, anel do jogador, pastilha de turbo, alvo da bola. */
export class Decalques {
  constructor(max = 40) {
    this.max = max; this.n = 0;
    this.a = new Float32Array(max * 4); this.b = new Float32Array(max * 4); this.c = new Float32Array(max * 4);
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 1, 1, 0, 1, 1, 0, -1, -1, 0, -1]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.at = ['a', 'b', 'c'].map(k => { const at = new THREE.InstancedBufferAttribute(this[k], 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('i' + k, at); return at; });
    this.u = { uT: { value: 0 } };
    this.obj = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `attribute vec4 ia, ib, ic; varying vec2 vP; varying vec4 vC; varying vec4 vB;
        void main() { float s = sin(ia.w), c = cos(ia.w); vec2 q = position.xz * ib.xy; vP = position.xz; vC = ic; vB = ib; gl_Position = projectionMatrix * viewMatrix * vec4(ia.x + q.x * c + q.y * s, ia.y, ia.z - q.x * s + q.y * c, 1.0); }`,
      fragmentShader: `varying vec2 vP; varying vec4 vC; varying vec4 vB; uniform float uT;
        float aro(float r, float a, float b) { float w = fwidth(r); return smoothstep(a - w, a + w, r) * (1.0 - smoothstep(b - w, b + w, r)); }
        void main() { float r = length(vP), a = 0.0, soma = 0.0; vec3 c = vC.rgb; int k = int(vB.z + 0.5);
          if (k == 0) { vec2 q = max(abs(vP) - vec2(0.42, 0.62), 0.0) / vec2(0.58, 0.38); a = pow(clamp(1.0 - length(q), 0.0, 1.0), 1.6) * vC.a; }
          else if (k == 1) { float g = atan(vP.x, vP.y); a = aro(r, 0.80, 0.90) * (0.75 + 0.25 * step(0.0, sin(g * 12.0 + uT * 3.0))) * vC.a; vec2 q = vec2(abs(vP.x), vP.y - 0.94); a = max(a, step(q.x * 1.1 + max(-q.y, 0.0) * 0.0, 0.11 - max(q.y, 0.0) * 1.9) * step(-0.02, q.y) * vC.a); soma = 0.35; }
          else if (k == 2) { float cheio = vB.w, g = atan(vP.x, vP.y) / 6.2831853 + 0.5, on = step(0.999, cheio); vec2 q = vP * 1.75;
            float raio = min(1.0, step(abs(q.x - 0.16 + q.y * 0.42), 0.20) * step(0.0, q.y) * step(q.y, 0.95) + step(abs(q.x + 0.16 + q.y * 0.42), 0.20) * step(q.y, 0.0) * step(-0.95, q.y) + step(abs(q.y), 0.13) * step(abs(q.x), 0.42));
            float luz = max(aro(r, 0.80, 0.93) * (g < cheio ? 1.0 : 0.25), raio * mix(0.3, 1.0, on)), base = 1.0 - smoothstep(0.97, 1.0, r);
            a = max(luz, base * 0.62) * vC.a; c = mix(vec3(0.012, 0.03, 0.028) + c * 0.16 * on * (0.75 + 0.25 * sin(uT * 5.0)) * (1.0 - r * 0.6), c * mix(1.0, 1.7, on), luz); }
          else if (k == 3) { a = (aro(r, 0.86, 0.97) + aro(r, 0.0, 0.10)) * vC.a; }
          else if (k == 4) { a = aro(r, vB.w * 0.72, vB.w) * vC.a; soma = 0.8; }
          else { float q = max(0.0, 1.0 - r); a = q * q * vC.a; soma = 1.0; }
          if (a < 0.004) discard; gl_FragColor = vec4(c, 1.0);${FIM} gl_FragColor = vec4(gl_FragColor.rgb * a, a * (1.0 - soma)); }`,
    }));
    this.obj.frustumCulled = false; this.obj.renderOrder = 2;
  }

  comeca() { this.n = 0; }
  /** tipo 0 sombra, 1 anel com seta, 2 pastilha (extra = carga), 3 alvo, 4 onda (extra = raio), 5 clarão */
  poe(tipo, x, z, rumo, lx, lz, c, alfa, extra = 0, y = 0.03) {
    if (this.n >= this.max) return;
    const i = this.n++ * 4; this.a.set([x, y, z, rumo], i); this.b.set([lx, lz, tipo, extra], i); this.c.set([c[0], c[1], c[2], alfa], i);
  }
  fecha(t) { this.u.uT.value = t; this.obj.geometry.instanceCount = this.n; for (const a of this.at) a.needsUpdate = true; }
}

/** Fita que acompanha pontos: rastro da bola e linha de mira. */
export class Fita {
  constructor(n, opcoes = {}) {
    this.n = n; this.pos = new Float32Array(n * 6); this.k = new Float32Array(n * 4);
    const g = new THREE.BufferGeometry(), idx = []; for (let i = 0; i < n - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2);
    for (let i = 0; i < n; i++) this.k.set([i / (n - 1), -1, i / (n - 1), 1], i * 4);
    this.ap = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', this.ap); g.setAttribute('k', new THREE.BufferAttribute(this.k, 2)); g.setIndex(idx);
    this.u = { uCor: { value: new THREE.Color('#fff') }, uAlfa: { value: 0 }, uT: { value: 0 }, uComp: { value: 1 } };
    this.obj = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'attribute vec2 k; varying vec2 vK; void main() { vK = k; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec2 vK; uniform vec3 uCor; uniform float uAlfa, uT, uComp; void main() { ${opcoes.mira
        ? 'float s = vK.x * uComp, a = smoothstep(0.42, 0.5, abs(fract(s * 0.42 - uT * 2.2) - 0.5) + 0.22) * (1.0 - smoothstep(0.7, 1.0, abs(vK.y))) * (1.0 - vK.x * 0.65);'
        : 'float a = (1.0 - vK.x) * (1.0 - vK.x) * (1.0 - vK.y * vK.y);'} a *= uAlfa; if (a < 0.004) discard; gl_FragColor = vec4(uCor, 1.0);${FIM} gl_FragColor = vec4(gl_FragColor.rgb * a, a * ${opcoes.mira ? '0.75' : '0.25'}); }`,
    }));
    this.obj.frustumCulled = false; this.obj.renderOrder = 6; this.obj.visible = false;
  }
  /** pts: [x,y,z,...] do começo ao fim; largura por ponto; cam = posição da câmera (fita de pé) ou null (deitada). */
  molda(pts, larg, cam) {
    const P = this.pos, n = this.n;
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1) * 3, b = Math.min(n - 1, i + 1) * 3, j = i * 3;
      const dx = pts[b] - pts[a], dy = pts[b + 1] - pts[a + 1], dz = pts[b + 2] - pts[a + 2]; let nx, ny, nz;
      if (cam) { const vx = cam.x - pts[j], vy = cam.y - pts[j + 1], vz = cam.z - pts[j + 2]; nx = dy * vz - dz * vy; ny = dz * vx - dx * vz; nz = dx * vy - dy * vx; } else { nx = -dz; ny = 0; nz = dx; }
      const l = larg(i / (n - 1)) / (Math.hypot(nx, ny, nz) || 1); nx *= l; ny *= l; nz *= l;
      P.set([pts[j] - nx, pts[j + 1] - ny, pts[j + 2] - nz, pts[j] + nx, pts[j + 1] + ny, pts[j + 2] + nz], i * 6);
    }
    this.ap.needsUpdate = true;
  }
}

export const rgb = cor;

/** Cores do jato em cada nível do nitro, prontas para a tela: [miolo, corpo, luz no chão]. */
export const JATOS = [[[1, 0.95, 0.72], [1, 0.42, 0.05], [1.0, 0.30, 0.03]], [[1, 0.99, 0.84], [1, 0.72, 0.06], [1.0, 0.50, 0.04]], [[0.90, 1, 0.82], [0.14, 0.88, 0.24], [0.06, 0.80, 0.12]], [[0.97, 0.88, 1], [0.60, 0.20, 1], [0.40, 0.08, 1.0]], [[0.90, 0.99, 1], [0.05, 0.64, 1], [0.03, 0.45, 1.0]]];

/** Jatos de fogo dos escapes: um cone macio e um clarão na boca de cada cano, todos num desenho só. */
export class Jatos {
  constructor(max = 40) {
    this.max = max; this.n = 0; const N = 14, H = 10, q = [], idx = [];
    for (let j = 0; j <= H; j++) for (let i = 0; i <= N; i++) { q.push(i / N * 6.2831853, j / H, 0); if (i < N && j < H) { const k = j * (N + 1) + i; idx.push(k, k + 1, k + N + 2, k, k + N + 2, k + N + 1); } }
    const b = q.length / 3; q.push(-1, -1, 1, 1, -1, 1, 1, 1, 1, -1, 1, 1); idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(q), 3)); g.setIndex(idx);
    this.at = ['a', 'b', 'c', 'd'].map(k => { this[k] = new Float32Array(max * 4); const at = new THREE.InstancedBufferAttribute(this[k], 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('i' + k, at); return at; }); this.u = { uT: { value: 0 } };
    this.obj = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `attribute vec4 ia, ib, ic, id; varying vec3 vN, vV, vC, vM; varying vec4 vU; uniform float uT;
        void main() { vec3 d = ib.xyz, a = normalize(abs(d.y) < 0.9 ? cross(d, vec3(0.0, 1.0, 0.0)) : cross(d, vec3(1.0, 0.0, 0.0))), b = cross(d, a), p; float f = ia.w, r = ib.w, s = id.w, u = position.y;
          if (position.z < 0.5) { float an = position.x, vivo = 0.90 + 0.10 * sin(uT * 61.0 + s * 9.0) * sin(uT * 37.0 + s), perfil = mix(1.0, 1.18, smoothstep(0.0, 0.18, u)) * pow(1.0 - u, 0.75) * (1.0 + u * 0.22 * sin(an * 2.0 + uT * 41.0 - u * 9.0 + s));
            vN = a * cos(an) + b * sin(an); p = ia.xyz + d * u * ic.w * vivo * (0.35 + 0.65 * f) + (vN * perfil + (a * sin(uT * 29.0 - u * 7.0 + s) + b * sin(uT * 33.0 - u * 6.0 + s * 2.0)) * 0.10 * u) * r * (0.7 + 0.3 * f); vec3 v = normalize(cameraPosition - p); vV = v - d * dot(v, d) + vec3(1e-4); }
          else { vec3 v = normalize(cameraPosition - ia.xyz), x = normalize(cross(vec3(0.0, 1.0, 0.0), v)); p = ia.xyz + d * r * 0.5 + (x * position.x + cross(v, x) * position.y) * r * (1.9 + 0.2 * sin(uT * 47.0 + s)); vN = vec3(position.xy, 0.0); vV = vec3(1.0); }
          vU = vec4(position.x, u, position.z, f); vC = ic.rgb; vM = id.rgb; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
      fragmentShader: `varying vec3 vN, vV, vC, vM; varying vec4 vU; uniform float uT;
        void main() { float a, m;
          if (vU.z > 0.5) { float q = max(0.0, 1.0 - length(vN.xy)); a = q * q * 0.85; m = smoothstep(0.45, 1.0, q); }
          else { float u = vU.y, k = abs(dot(normalize(vN), normalize(vV))), nos = 0.80 + 0.20 * sin(u * 24.0 - uT * 52.0 + vU.x * 2.0); a = pow(k, 1.25) * pow(1.0 - u, 1.1) * nos; m = smoothstep(0.42, 1.0, k * (1.10 - u * 1.6) + 0.16 * pow(0.5 + 0.5 * cos(u * 30.0), 3.0) * (1.0 - u)); }
          a *= smoothstep(0.0, 0.25, vU.w); if (a < 0.004) discard; gl_FragColor = vec4(mix(vC, vM, m) * a, a * 0.72); }`,
    }));
    this.obj.frustumCulled = false; this.obj.renderOrder = 7;
  }
  comeca() { this.n = 0; }
  /** Boca em (x, y, z), sopro na direção (dx, dy, dz), raio da boca, comprimento, força 0 a 1, nível do nitro 1 a 5. */
  poe(x, y, z, dx, dy, dz, raio, comp, forca, nitro) {
    if (this.n >= this.max) return; const i = this.n * 4, [m, c] = JATOS[nitro - 1], { a, b, d } = this, e = this.c; a[i] = x; a[i + 1] = y; a[i + 2] = z; a[i + 3] = forca; b[i] = dx; b[i + 1] = dy; b[i + 2] = dz; b[i + 3] = raio; e[i] = c[0]; e[i + 1] = c[1]; e[i + 2] = c[2]; e[i + 3] = comp; d[i] = m[0]; d[i + 1] = m[1]; d[i + 2] = m[2]; d[i + 3] = this.n++ * 2.4;
  }
  fecha(t) { this.u.uT.value = t % 1000; this.obj.geometry.instanceCount = this.n; this.obj.visible = this.n > 0; if (this.n) for (const at of this.at) at.needsUpdate = true; }
}

/** Para onde o cano sopra, no eixo do carro: [lado, alto, frente]. Escape lateral abre para fora; chaminé, para cima. */
export const sopro = (info, q) => info.fumaca_cima ? [0, 1, 0] : Math.abs(q[0]) > 1 ? [Math.sign(q[0]) * 0.5, 0.05, -0.8645] : [0, 0, -1];
/** Tamanho do jato de cada carro: [raio da boca, comprimento]. A turbina do Foguete tem a boca dela. */
export const medidaJato = info => info.bocal_r ? [info.bocal_r * 0.86, 3.4] : info.fumaca_cima ? [0.11, 1.25] : [0.12, 1.55];

/** Muro invisível: onde a bola bate, uma malha de hexágonos acende e some. */
export class Campo {
  constructor(max = 5) {
    this.i = 0; this.grupo = new THREE.Group(); this.q = [];
    const g = new THREE.PlaneGeometry(9, 9);
    for (let i = 0; i < max; i++) {
      const u = { uT: { value: 9 }, uCor: { value: new THREE.Color('#9fe8ff') } }, m = new THREE.Mesh(g, new THREE.ShaderMaterial({
        uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
        vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `varying vec2 vP; uniform float uT; uniform vec3 uCor;
          float hex(vec2 p) { p = abs(p); return max(dot(p, vec2(0.5, 0.8660254)), p.x); }
          void main() { float r = length(vP), k = uT / 0.55; if (k >= 1.0) discard; vec2 q = vP * 1.25, s = vec2(1.0, 1.7320508), a = mod(q, s) - s * 0.5, b = mod(q - s * 0.5, s) - s * 0.5, c = dot(a, a) < dot(b, b) ? a : b;
            float borda = smoothstep(0.40, 0.48, hex(c)), onda = exp(-pow((r - k * 4.6) * 1.1, 2.0)), al = (borda * 0.9 + 0.12) * (onda + (1.0 - k) * exp(-r * 0.9)) * (1.0 - k) * (1.0 - smoothstep(3.4, 4.4, r));
            if (al < 0.004) discard; gl_FragColor = vec4(uCor * 1.4, 1.0);${FIM} gl_FragColor = vec4(gl_FragColor.rgb * al, al * 0.35); }`,
      }));
      m.visible = false; m.renderOrder = 7; this.q.push({ m, u }); this.grupo.add(m);
    }
  }
  bate(e) { const { m, u } = this.q[this.i++ % this.q.length]; m.position.set(e.x + e.nx * 0.1, e.y, e.z + e.nz * 0.1); m.rotation.y = Math.atan2(e.nx, e.nz); u.uT.value = 0; m.visible = true; }
  atualiza(dt) { for (const { m, u } of this.q) if (m.visible && (u.uT.value += dt) > 0.6) m.visible = false; }
}
