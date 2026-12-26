// O terreno da ilha: uma árvore de quadrados, finos perto da câmera e grossos longe, todos desenhados numa chamada só.
// A altura vem de uma textura; perto da troca de nível os pontos deslizam até a malha mais grossa, então não há degrau nem pulo.
import * as THREE from '../lib/three.module.min.js';
import { AR, FIM, RELEVO } from './comum.js';
import { LE_SOMBRA } from '../sombra.js';

const N = 1025, Q = 8, NIVEIS = 8, PASSO = 3.125, MEIO = 1600, DOBRA = 0.1;    // cada quadrado tem 8 x 8 casas; o maior cobre a ilha toda

export const ALBEDO = `uniform sampler2D uChao, uLuzT, uMist, uDet, uAereo; varying vec2 vD;      // vD: quanto a foto se desdobra ali, para não esticar no barranco
vec3 corDoChao(vec3 p, vec3 n, out float sol, out float vao) {
  vec2 uv = (p.xz + 1600.0) / 3200.0, P = p.xz + vD, S = uSolD.xz; float ing = 1.0 - n.y;
  if (ing > 0.08) { float q = length(n.xz); vec2 h = n.xz / q; S += h * (dot(uSolD, vec3(h.x * n.y, -q, h.y * n.y)) - dot(S, h)); }      // o sol visto na folha desdobrada
  vec3 a = texture2D(uChao, uv, 3.5 * smoothstep(0.30, 0.55, ing)).rgb, m = texture2D(uMist, uv).rgb; float g = max(0.0, 1.0 - m.r - m.g - m.b), L = distance(p, cameraPosition); vec3 k = vec3(g, m.r + m.b * 0.6, m.g + m.b * 0.4);
  vec3 d = mix(vec3(0.5), texture2D(uDet, P * 0.19).rgb, 0.72), foto; vec2 fw = vec2(P.x * 0.8 - P.y * 0.6, P.x * 0.6 + P.y * 0.8) * 0.0213; vec4 ft = texture2D(uAereo, fw); foto = ft.rgb * 4.0; sol = 1.0; vao = 1.0;      // foto: campo visto do alto, com moitas, falhas e pedras
  if (m.g > 0.04) d.b = mix(d.b, d.b * 0.6 + texture2D(uDet, P * 0.034).b * 0.4, smoothstep(0.20, 0.42, ing));
  float q = dot(d, k), laje = 0.0; vec3 pedra = vec3(1.0);
  if (m.g > 0.04) {                                           // montanha: lajes claras, frestas e tufos de mato, em dois tamanhos
    vec2 g = vec2(P.y * 0.94 - P.x * 0.34, P.x * 0.94 + P.y * 0.34) * 0.0061; float b = texture2D(uAereo, g).a, a = ft.a * 0.45 + b * 0.55; laje = m.g; pedra = mix(vec3(0.40, 0.46, 0.26), vec3(1.42, 1.34, 1.22), smoothstep(0.26, 0.70, a));
    if (uRelevo > 0.5) { vec2 l = S / length(S); float al = texture2D(uAereo, fw + vec2(l.x * 0.8 - l.y * 0.6, l.x * 0.6 + l.y * 0.8) * 0.022).a * 0.45 + texture2D(uAereo, g + vec2(l.y * 0.94 - l.x * 0.34, l.x * 0.94 + l.y * 0.34) * 0.016).a * 0.55; sol = mix(1.0, pegaSol(al, a, 2.2, max(dot(n, uSolD), 0.0)), laje); }
  }
  if (L < 46.0) {                                             // de perto: fio de capim, torrão e pedrinha, com o sol pegando de lado
    vec2 w = vec2(P.x * 0.6 + P.y * 0.8, P.y * 0.6 - P.x * 0.8) * 0.47; float f = smoothstep(46.0, 12.0, L), h = dot(texture2D(uDet, w).rgb, k); q += (h - 0.5) * 0.85 * f;
    if (uRelevo > 0.5) { vec2 l = vec2(S.x * 0.6 + S.y * 0.8, S.y * 0.6 - S.x * 0.8) * 0.47 * 0.022; sol *= pegaSol(dot(texture2D(uDet, w + l).rgb, k), h, 1.25 * f, max(dot(n, uSolD), 0.0)); vao = 1.0 + (h - 0.5) * 0.7 * f; }
  }
  a = mix(vec3(dot(a, vec3(0.3, 0.6, 0.1))), a, 0.94) * mix(vec3(0.76), vec3(0.46, 0.43, 0.38) * pedra, m.g); a *= mix(vec3(1.0), foto, (0.72 * g + 0.34) * (1.0 - 0.62 * smoothstep(120.0, 700.0, L))); a *= mix(vec3(1.0), mix(vec3(0.86, 1.03, 0.94), vec3(1.13, 0.99, 0.84), clamp(q * 1.6 - 0.3, 0.0, 1.0)), 0.35 + 0.5 * g); return a * (0.12 + 1.76 * max(q, 0.0)); }`;

export class Terreno {
  constructor(chao, u, { u: du, v: dv }) {
    const D = new Int16Array(N * N * 2); for (let i = 0; i < N * N; i++) { D[i * 2] = du.a[i]; D[i * 2 + 1] = dv.a[i]; } this.dobra = new THREE.DataTexture(D, N, N, THREE.RGIntegerFormat, THREE.ShortType); this.dobra.internalFormat = 'RG16I'; this.dobra.needsUpdate = true;
    const H = chao.H, tex = this.tex = new THREE.DataTexture(H, N, N, THREE.RedFormat, THREE.FloatType); tex.needsUpdate = true; this.H = H; this.alcance = 170; this.max = 1400;
    // altura mínima e máxima de cada quadrado, em todos os níveis
    this.mm = []; let n = (N - 1) / Q, a = new Float32Array(n * n * 2);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { let lo = 1e9, hi = -1e9; for (let y = 0; y <= Q; y++) for (let x = 0; x <= Q; x++) { const h = H[(i * Q + y) * N + j * Q + x]; if (h < lo) lo = h; if (h > hi) hi = h; } a[(i * n + j) * 2] = lo; a[(i * n + j) * 2 + 1] = hi; }
    this.mm.push(a); while (n > 1) { const m = n >> 1, b = new Float32Array(m * m * 2); for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) { const k = (i * 2 * n + j * 2) * 2, l = k + n * 2; b[(i * m + j) * 2] = Math.min(a[k], a[k + 2], a[l], a[l + 2]); b[(i * m + j) * 2 + 1] = Math.max(a[k + 1], a[k + 3], a[l + 1], a[l + 3]); } this.mm.push(b); a = b; n = m; }
    const geo = new THREE.InstancedBufferGeometry(), p = [], idx = []; for (let z = 0; z <= Q; z++) for (let x = 0; x <= Q; x++) p.push(x, 0, z);
    for (let z = 0; z < Q; z++) for (let x = 0; x < Q; x++) { const k = z * (Q + 1) + x; idx.push(k, k + Q + 1, k + 1, k + 1, k + Q + 1, k + Q + 2); }
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); geo.setIndex(idx); this.nos = new Float32Array(this.max * 4); this.at = new THREE.InstancedBufferAttribute(this.nos, 4); this.at.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('no', this.at); geo.instanceCount = 0; this.geo = geo;
    this.uCam = { value: new THREE.Vector4(0, 0, 0, 170) };      // câmera no chão, altura dela e alcance do nível mais fino: as árvores de longe também usam
    this.mat = new THREE.ShaderMaterial({
      uniforms: { ...u, uAlt: { value: tex }, uDobra: { value: this.dobra }, uCamT: this.uCam },
      vertexShader: `precision highp sampler2D; attribute vec4 no; varying vec3 vP, vN; varying vec2 vD; uniform sampler2D uAlt; uniform highp isampler2D uDobra; uniform vec4 uCamT;
        float alt(ivec2 g) { return texelFetch(uAlt, clamp(g, ivec2(0), ivec2(${N - 1})), 0).r; }
        vec3 ponto(ivec2 g) { return vec3(float(g.x) * ${PASSO} - ${MEIO}.0, alt(g), float(g.y) * ${PASSO} - ${MEIO}.0); }
        vec2 dobra(ivec2 g) { return vec2(texelFetch(uDobra, clamp(g, ivec2(0), ivec2(${N - 1})), 0).rg) * ${DOBRA}; }
        void main() { int s = int(no.z + 0.5); ivec2 g = ivec2(no.xy + 0.5) + ivec2(position.xz + 0.5) * s; vec3 a = ponto(g); vD = dobra(g); float d = length(vec3(a.x - uCamT.x, uCamT.y, a.z - uCamT.z)), k = clamp((d / no.w - 0.72) / 0.24, 0.0, 1.0);
          if (k > 0.0) { ivec2 m = g - (ivec2(position.xz + 0.5) & 1) * s; a = mix(a, ponto(m), k); vD = mix(vD, dobra(m), k); }
          int e = max(s, 1); float w = float(e) * ${2 * PASSO}; vN = normalize(vec3(alt(g - ivec2(e, 0)) - alt(g + ivec2(e, 0)), w, alt(g - ivec2(0, e)) - alt(g + ivec2(0, e))));
          vP = a; gl_Position = projectionMatrix * viewMatrix * vec4(a, 1.0); }`,
      fragmentShader: `varying vec3 vP, vN; ${AR} ${LE_SOMBRA} ${RELEVO} ${ALBEDO}
        void main() { float rs, rv; vec3 n = normalize(vN), a = corDoChao(vP, n, rs, rv), l = texture2D(uLuzT, (vP.xz + 1600.0) / 3200.0, 2.0 * smoothstep(0.35, 0.60, 1.0 - n.y)).rgb;
          float s = passaSol(vP.xz - uSolD.xz / uSolD.y * vP.y); vec3 c = a * (luzRel(l, s * rs, rv) + farol(vP, n)); gl_FragColor = vec4(comAr(c, vP), 1.0);${FIM}}`,
    });
    this.malha = new THREE.Mesh(geo, this.mat); this.malha.frustumCulled = false; this.malha.matrixAutoUpdate = false; this.malha.renderOrder = 0.5;
  }

  /** Escolhe os quadrados para a câmera de agora. v: Visao já apontada; chao: altura do terreno embaixo dela. */
  escolhe(v, alturaCam) { this.v = v; this.n = 0; this.hc = Math.max(0, alturaCam); this.uCam.value.set(v.x, this.hc, v.z, this.alcance); this.desce(NIVEIS - 1, 0, 0); this.geo.instanceCount = this.n; this.at.clearUpdateRanges(); this.at.addUpdateRange(0, this.n * 4); this.at.needsUpdate = true; }
  desce(l, i, j) {
    const n = (N - 1) / Q >> l, t = Q * PASSO * (1 << l), x = j * t - MEIO, z = i * t - MEIO, m = this.mm[l], k = (i * n + j) * 2, v = this.v; if (m[k + 1] < -9 || !v.caixa(x, m[k], z, x + t, m[k + 1], z + t)) return;
    const dx = Math.max(x - v.x, v.x - x - t, 0), dz = Math.max(z - v.z, v.z - z - t, 0), d = Math.sqrt(dx * dx + dz * dz + this.hc * this.hc);
    if (l === 0 || d > this.alcance * (1 << l - 1)) { if (this.n >= this.max) return; const q = this.n++ * 4, a = this.nos; a[q] = j * Q << l; a[q + 1] = i * Q << l; a[q + 2] = 1 << l; a[q + 3] = l === NIVEIS - 1 ? 1e9 : this.alcance * (1 << l); return; }
    const a = v.z > z + t / 2 ? 1 : 0, b = v.x > x + t / 2 ? 1 : 0; this.desce(l - 1, i * 2 + a, j * 2 + b); this.desce(l - 1, i * 2 + a, j * 2 + 1 - b); this.desce(l - 1, i * 2 + 1 - a, j * 2 + b); this.desce(l - 1, i * 2 + 1 - a, j * 2 + 1 - b);
  }
  descarta() { this.tex.dispose(); this.dobra.dispose(); this.geo.dispose(); this.mat.dispose(); }
}
