// Árvores, vinhas, girassóis, capim, pedras e postes. Árvore de perto é feita de tufos de folhas; de longe é um retrato em oito ângulos.
import * as THREE from '../lib/three.module.min.js';
import { AR, FIM, Pedacos, RECORTE } from './comum.js';
import { medida } from './pacote.js';

export const TIPOS = ['cipreste', 'pinheiro', 'oliveira', 'carvalho', 'choupo', 'palmeira', 'arbusto'];
const ATLAS = { vinha: [0, 512, 512, 256], girassol: [512, 512, 512, 256], capim: [512, 256, 256, 256], trigo: [512, 768, 512, 256] }, CELULA = { cipreste: [768, 0], pinheiro: [256, 0], oliveira: [512, 0], carvalho: [0, 0], choupo: [0, 0], palmeira: [0, 256], arbusto: [768, 256] };
const TINTA = { cipreste: [0.29, 0.40, 0.30], pinheiro: [0.37, 0.45, 0.30], oliveira: [0.36, 0.40, 0.35], carvalho: [0.34, 0.43, 0.26], choupo: [0.42, 0.54, 0.26], palmeira: [0.34, 0.42, 0.26], arbusto: [0.36, 0.45, 0.30] };       // a folha de verdade é bem mais escura que a da foto
const ALT = `precision highp sampler2D; uniform sampler2D uAlt;
  float altura(vec2 p) { vec2 q = clamp((p + 1600.0) / 3.125, 0.0, 1023.99); ivec2 i = ivec2(q); vec2 f = q - vec2(i); float b = texelFetch(uAlt, i + ivec2(1, 0), 0).r, c = texelFetch(uAlt, i + ivec2(0, 1), 0).r; if (f.x + f.y < 1.0) { float a = texelFetch(uAlt, i, 0).r; return a + (b - a) * f.x + (c - a) * f.y; } float d = texelFetch(uAlt, i + 1, 0).r; return d + (c - d) * (1.0 - f.x) + (b - d) * (1.0 - f.y); }`;
const BORDA = 'a = clamp((a - 0.42) / max(fwidth(a), 0.0001) + 0.5, 0.0, 1.0);';     // recorte nítido, sem serrilhado (alfa vira cobertura)

export class Verde {
  constructor({ extra, v }, chao, tex, u) {
    this.grupo = new THREE.Group(); this.grupo.matrixAutoUpdate = false; this.raioArvore = 58; this.raioFila = 165; this.u = u; this.chao = chao; this.lista = []; this.ux = this.uz = 1e9; this.descartar = []; const uLimpa = this.uLimpa = { value: new THREE.Vector3(0, 0, 0) }, uni = ex => ({ ...u, uAlt: { value: tex.altura }, uLimpa, ...ex }), uPerto = this.uPerto = { value: this.raioArvore };
    // --- quem está plantado onde
    const casas = this.casas = new Map(), total = TIPOS.reduce((s, t) => s + v['a_' + t].q, 0), base = new Float32Array(total * 12), dado = new Uint8Array(total * 16), idx = new Uint32Array(total * 6), A = []; let n = 0;
    TIPOS.forEach((t, k) => { const a = v['a_' + t], s = v['s_' + t].a, dim = extra.tipos[t]; for (let i = 0; i < a.q; i++) A.push([a.a[i * 2] * a.e, a.a[i * 2 + 1] * a.e, s[i * 2] / 100, k, dim[0], s[i * 2 + 1]]); });
    const cel = q => (Math.floor((q[1] + 1600) / 100) * 40 + Math.floor((q[0] + 1600) / 100)); A.sort((p, q) => cel(p) - cel(q)); this.arvores = A; this.partes = []; let parte = null, atual = -1;
    for (const q of A) {
      const y = chao.terra(q[0], q[1]); q.push(y); const c = cel(q); if (c !== atual) { atual = c; parte = { ini: n * 6, n: 0, x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9, z0: 1e9, z1: -1e9 }; this.partes.push(parte); casas.set(c, [n, n]); }
      for (let j = 0; j < 4; j++) { base.set([q[0], y, q[1]], (n * 4 + j) * 3); dado.set([j, q[3], Math.min(255, q[2] * 100), q[5]], (n * 4 + j) * 4); } idx.set([n * 4, n * 4 + 1, n * 4 + 2, n * 4, n * 4 + 2, n * 4 + 3], n * 6);
      parte.n += 6; parte.x0 = Math.min(parte.x0, q[0] - 6); parte.x1 = Math.max(parte.x1, q[0] + 6); parte.y0 = Math.min(parte.y0, y); parte.y1 = Math.max(parte.y1, y + 17); parte.z0 = Math.min(parte.z0, q[1] - 6); parte.z1 = Math.max(parte.z1, q[1] + 6); n++; casas.get(c)[1] = n;
    }
    // --- retratos
    const dim = TIPOS.map(t => new THREE.Vector2(extra.tipos[t][2], extra.tipos[t][3])), cor = TIPOS.map(t => { const [x, y] = CELULA[t], c = tex.mediaFolha(x, y, t === 'palmeira' ? 512 : 256, 256); return new THREE.Vector3(c[0] * TINTA[t][0], c[1] * TINTA[t][1], c[2] * TINTA[t][2]); });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(base, 3)); g.setAttribute('dado', new THREE.BufferAttribute(dado, 4)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    const mr = new THREE.ShaderMaterial({
      uniforms: uni({ uArv: { value: tex.arvores }, uDim: { value: dim }, uFolha: { value: cor }, uPerto }), ...RECORTE,
      vertexShader: `attribute vec4 dado; uniform vec2 uDim[7]; uniform float uPerto; uniform vec3 uLimpa; varying vec3 vP; varying vec4 vQ; varying vec4 vI; flat varying int vT;
        void main() { int t = int(dado.y + 0.5); float e = dado.z / 100.0; vec2 d = uDim[t] * e; vec3 c = position - cameraPosition; float L = length(c.xz), k = smoothstep(uPerto - 9.0, uPerto - 5.0, length(c)); vec2 dir = -c.xz / max(L, 0.01), lado = vec2(dir.y, -dir.x);
          float j = dado.x, sx = j == 0.0 || j == 3.0 ? -0.5 : 0.5, sy = j < 1.5 ? 0.0 : 1.0; vec3 p = position + vec3(lado.x * sx * d.x, sy * d.y - 0.12 * e, lado.y * sx * d.x) * step(0.001, k) * step(uLimpa.z, distance(position.xz, uLimpa.xy));
          float a = atan(dir.x, dir.y) / 0.78539816; a = a < 0.0 ? a + 8.0 : a; vQ = vec4(sx + 0.5, 1.0 - sy, floor(a), fract(a)); vI = vec4(fract(sin(dot(position.xz, vec2(12.9898, 78.233))) * 43758.5), k, sy, 0.0); vT = t; vP = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
      fragmentShader: `varying vec3 vP; varying vec4 vQ, vI; flat varying int vT; uniform sampler2D uArv; uniform vec3 uFolha[7]; ${AR}
        void main() { vec2 q = clamp(vQ.xy, 0.01, 0.99), dx = dFdx(vQ.xy) / vec2(8.0, 7.0), dy = dFdy(vQ.xy) / vec2(8.0, 7.0); float w = smoothstep(0.3, 0.7, vQ.w);
          vec4 t0 = textureGrad(uArv, vec2((mod(vQ.z, 8.0) + q.x) / 8.0, (float(vT) + q.y) / 7.0), dx, dy), t1 = textureGrad(uArv, vec2((mod(vQ.z + 1.0, 8.0) + q.x) / 8.0, (float(vT) + q.y) / 7.0), dx, dy), t = mix(t0, t1, w); float a = max(t.a, min(1.0, t.a * 1.25)); ${BORDA} a *= vI.y; if (a < 0.02) discard;
          vec3 f = uFolha[vT] * (1.7 + 0.7 * vI.x), c = mix(f, vec3(0.16, 0.115, 0.075), smoothstep(0.4, 0.8, t.b)); vec2 l = t.rg * t.rg; c *= l.x * uSolC * 1.1 + l.y * uCeuC + uLampC * 0.02; gl_FragColor = vec4(comAr(c, vP), a);${FIM}}`,
    });
    this.retratos = new Pedacos(g, mr, this.partes.length); this.retratos.renderOrder = 0.6; this.grupo.add(this.retratos); this.descartar.push(g, mr);
    // --- árvores de perto
    const mp = this.matPerto = new THREE.ShaderMaterial({
      uniforms: uni({ uFolhas: { value: tex.folhas }, uPerto, uTinta: { value: new THREE.Vector3(1, 1, 1) }, uCel: { value: new THREE.Vector2() }, uNucleo: { value: 1 } }), ...RECORTE,
      vertexShader: `attribute vec3 luz; attribute vec4 onde; uniform float uPerto, uT, uNucleo; uniform vec3 uLimpa; varying vec3 vP, vN; varying vec2 vU; varying vec4 vL;
        void main() { vec3 q = position; if (luz.z > 0.25 && luz.z < 0.75) q.xz *= uNucleo; float alto = q.y; q.xz += vec2(sin(uT * 1.7 + onde.x + q.y * 0.7), cos(uT * 1.3 + onde.z + q.x)) * 0.014 * alto * (1.0 - luz.z); vec3 p = onde.xyz + q * onde.w * step(uLimpa.z, distance(onde.xz, uLimpa.xy)); vP = p; vN = normal; vU = uv; vL = vec4(luz, 1.0 - smoothstep(uPerto - 5.0, uPerto - 1.0, length(onde.xyz - cameraPosition))); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
      fragmentShader: `varying vec3 vP, vN; varying vec2 vU; varying vec4 vL; uniform sampler2D uFolhas; uniform vec3 uTinta; uniform vec2 uCel; ${AR}
        void main() { float tr = step(0.75, vL.z), mi = step(0.25, vL.z); vec2 w = vec2(abs(vN.x) > abs(vN.z) ? vP.z : vP.x, vP.y) * 0.62; vec4 t = texture2D(uFolhas, mix(vU, (uCel + 56.0 + 144.0 * abs(fract(w) * 2.0 - 1.0)) / 1024.0, mi - tr)); float a = mix(t.a, 1.0, mi); ${BORDA} a *= vL.w; if (a < 0.02) discard; vec3 n = normalize(vN); float nl = dot(n, uSolD), s = vL.x * (1.0 - 0.42 * (mi - tr)) * mix(max(nl * 0.62 + 0.38, 0.0), max(nl, 0.0), tr), contra = pow(max(dot(normalize(vP - cameraPosition), uSolD), 0.0), 3.0) * vL.x * 0.55 * (1.0 - mi);
          vec3 c = mix(t.rgb * uTinta * (1.0 - 0.36 * mi), vec3(0.30, 0.225, 0.155), tr); c *= (s + contra) * uSolC + vL.y * (0.72 + 0.28 * n.y) * uCeuC + farol(vP, n); gl_FragColor = vec4(comAr(c, vP), a);${FIM}}`,
    });
    this.perto = TIPOS.map((t, k) => {
      const q = new THREE.InstancedBufferGeometry(), m = p => v['m_' + t + '_' + p], max = t === 'arbusto' ? 220 : 160, onde = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); onde.setUsage(THREE.DynamicDrawUsage);
      q.setAttribute('position', new THREE.BufferAttribute(medida(m('p')), 3)); q.setAttribute('uv', new THREE.BufferAttribute(medida(m('uv')), 2)); q.setAttribute('normal', new THREE.BufferAttribute(Int8Array.from(m('n').a), 3, true)); q.setAttribute('luz', new THREE.BufferAttribute(Uint8Array.from(m('l').a), 3, true)); q.setAttribute('onde', onde); q.setIndex(new THREE.BufferAttribute(Uint16Array.from(m('i').a), 1)); q.instanceCount = 0;
      const mat = new THREE.ShaderMaterial({ vertexShader: mp.vertexShader, fragmentShader: mp.fragmentShader, uniforms: { ...mp.uniforms, uTinta: { value: new THREE.Vector3(...TINTA[t]) }, uCel: { value: new THREE.Vector2(...CELULA[t]) }, uNucleo: { value: t === 'cipreste' ? 0.8 : 1 } }, ...RECORTE }); const o = new THREE.Mesh(q, mat); o.frustumCulled = false; o.matrixAutoUpdate = false; o.renderOrder = 0.7; this.grupo.add(o); this.descartar.push(q, mat); return { o, q, onde, max, n: 0 };
    }); mp.dispose();
    // --- vinhas e girassóis: fileiras de cartões que nascem do chão quando chegam perto
    this.filas = [['vinha', 3, 1.75, 0.55], ['girassol', 2.5, 1.55, 0.30]].map(([nome, meio, alto, larg]) => {
      const f = v['f_' + nome], gi = v['g_' + nome], N = f.q, dados = new Float32Array(N * 3), partes = []; let at = null, cc = -1;
      for (let i = 0; i < N; i++) { const x = f.a[i * 2] * f.e, z = f.a[i * 2 + 1] * f.e, c = Math.floor((z + 1600) / 50) * 80 + Math.floor((x + 1600) / 50); dados[i * 3] = x; dados[i * 3 + 1] = z; dados[i * 3 + 2] = gi.a[i] * gi.e; if (c !== cc) { cc = c; at = { ini: i, n: 0, x, z, y: chao.terra(x, z) }; partes.push(at); } at.n++; }
      const [ax, ay, aw, ah] = ATLAS[nome], q = new THREE.InstancedBufferGeometry(), p = [], uvs = [], ix = []; for (let h = 0; h < 2; h++) for (const s of [-1, 1]) { const k = p.length / 3, x0 = -meio + h * meio, x1 = x0 + meio; p.push(x0, 0, s * larg, x1, 0, s * larg, x1, alto, s * 0.10, x0, alto, s * 0.10); const e = 0.5 / 1024, u0 = ax / 1024 + e, u1 = (ax + aw) / 1024 - e; uvs.push(u0, (ay + ah) / 1024 - e, u1, (ay + ah) / 1024 - e, u1, ay / 1024 + e, u0, ay / 1024 + e); ix.push(k, k + 1, k + 2, k, k + 2, k + 3); }
      q.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); q.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uvs), 2)); q.setIndex(ix); const max = 3600, onde = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3); onde.setUsage(THREE.DynamicDrawUsage); q.setAttribute('onde', onde); q.instanceCount = 0;
      const mat = new THREE.ShaderMaterial({
        uniforms: uni({ uFolhas: { value: tex.folhas }, uLuzT: { value: tex.luzTerra }, uRaio: { value: this.raioFila } }), ...RECORTE,
        vertexShader: `attribute vec3 onde; uniform float uRaio, uT; uniform vec3 uLimpa; uniform sampler2D uLuzT; varying vec3 vP, vL; varying vec2 vU; varying float vA; ${ALT}
          void main() { float c = cos(onde.z), s = sin(onde.z), h = fract(sin(dot(onde.xy, vec2(12.9898, 78.233))) * 43758.5); vec2 q = onde.xy + vec2(c * position.x - s * position.z, s * position.x + c * position.z); float d = length(vec3(onde.x, cameraPosition.y, onde.y) - cameraPosition), k = (1.0 - smoothstep(uRaio * 0.72, uRaio, d)) * step(uLimpa.z, distance(onde.xy, uLimpa.xy));
            float y = altura(q); vP = vec3(q.x + sin(uT * 1.6 + q.x) * 0.03 * position.y, y - 0.05 + position.y * k * (0.86 + 0.28 * h), q.y); vL = texture2D(uLuzT, (q + 1600.0) / 3200.0).rgb; vL.r = mix(vL.r, 0.86, 0.75); vL.g = mix(vL.g, 1.0, 0.5); vA = position.y / ${alto.toFixed(2)}; vU = uv; if (h > 0.5) vU.x = ${((2 * ax + aw) / 1024).toFixed(5)} - vU.x; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); if (k <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`,
        fragmentShader: `varying vec3 vP, vL; varying vec2 vU; varying float vA; uniform sampler2D uFolhas; ${AR}
          void main() { vec4 t = texture2D(uFolhas, vU); float a = t.a; ${BORDA} if (a < 0.02) discard; vec3 l = vL; l.r *= 0.62 + 0.38 * vA; l.g *= 0.45 + 0.55 * vA; vec3 c = t.rgb * (luzDe(l, 1.0) + farol(vP, vec3(0.0, 1.0, 0.0))); gl_FragColor = vec4(comAr(c, vP), a);${FIM}}`,
      });
      const o = new THREE.Mesh(q, mat); o.frustumCulled = false; o.matrixAutoUpdate = false; o.renderOrder = 0.65; this.grupo.add(o); this.descartar.push(q, mat); return { nome, dados, partes, o, q, onde, max, uRaio: mat.uniforms.uRaio };
    });
    this.capim(tex, uni); this.pedras(v.rocha, tex, uni);
  }

  /** Capim e trigo em volta da câmera: a placa de vídeo planta tudo sozinha, lendo os mapas da ilha. */
  capim(tex, uni) {
    const q = new THREE.InstancedBufferGeometry(), p = [], uvs = [], ix = []; for (let k = 0; k < 2; k++) { const a = k * 1.5708, c = Math.cos(a) * 0.5, s = Math.sin(a) * 0.5, b = p.length / 3; for (let i = 0; i < 3; i++) { p.push(c * (i - 1), 0, s * (i - 1), c * (i - 1), 1, s * (i - 1)); uvs.push(i / 2, 1, i / 2, 0); } for (let i = 0; i < 4; i += 2) ix.push(b + i, b + i + 2, b + i + 3, b + i, b + i + 3, b + i + 1); }
    q.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); q.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uvs), 2)); q.setIndex(ix); this.nCapim = 0; q.instanceCount = 0;
    const c = a => `vec4(${a.map(n => (n / 1024).toFixed(5)).join(', ')})`;
    const mat = new THREE.ShaderMaterial({
      uniforms: uni({ uFolhas: { value: tex.folhas }, uLuzT: { value: tex.luzTerra }, uChao: { value: tex.chao }, uMist: { value: tex.mistura }, uVeto: { value: tex.veto }, uLadoC: { value: 1 }, uPassoC: { value: 1.15 } }), ...RECORTE,
      vertexShader: `uniform float uT, uLadoC, uPassoC; uniform vec3 uLimpa; uniform sampler2D uLuzT, uChao, uMist, uVeto; varying vec3 vP, vL, vC; varying vec2 vU; varying float vA; ${ALT}
        float h1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        void main() { float n = uLadoC; vec2 g = vec2(mod(float(gl_InstanceID), n), floor(float(gl_InstanceID) / n)), meio = floor(cameraPosition.xz / uPassoC), cel = meio + g - floor(n * 0.5); float a = h1(cel), b = h1(cel + 17.3), r = h1(cel + 41.7); vec2 q = (cel + vec2(a, b)) * uPassoC, uv2 = (q + 1600.0) / 3200.0;
          vec3 m = textureLod(uMist, uv2, 0.0).rgb, t = textureLod(uChao, uv2, 0.0).rgb; float R = n * 0.5 * uPassoC, d = length(q - cameraPosition.xz), some = 1.0 - smoothstep(R * 0.62, R * 0.98, d), veto = textureLod(uVeto, uv2, 0.0).r; float trigo = step(1.30, t.r / max(t.g, 0.01)) * step(0.24, t.g), nu = m.r * (1.0 - trigo) + m.g + m.b * 1.4;
          float y = altura(q), viva = step(nu * 1.25 + 0.05, r) * step(veto, 0.02) * step(0.8, y) * some; float an = r * 6.283, ca = cos(an), sa = sin(an), larg = mix(0.95, 1.25, trigo) * (0.7 + 0.6 * a), alto = mix(0.34 + 0.34 * b, 0.86 + 0.18 * b, trigo) * viva * smoothstep(1.3, 3.6, d) * step(uLimpa.z, distance(q, uLimpa.xy)); float lado = position.x + position.z, ponta = step(0.3, abs(lado)) * position.y; vec3 o = vec3(position.x * ca - position.z * sa, position.y, position.x * sa + position.z * ca); o.xz *= 1.0 + ponta * trigo * 0.22; o.y -= ponta * trigo * (0.26 + 0.34 * fract((lado > 0.0 ? a : b) * 7.31));
          vP = vec3(q.x + o.x * larg + sin(uT * 2.0 + q.x * 0.8 + q.y * 0.5) * 0.07 * o.y * alto, y - 0.03 + o.y * alto, q.y + o.z * larg); vL = textureLod(uLuzT, uv2, 0.0).rgb; vC = t; vA = position.y; vec4 cel4 = trigo > 0.5 ? ${c(ATLAS.trigo)} : ${c(ATLAS.capim)}; vU = cel4.xy + (uv * 0.98 + 0.01) * vec2(trigo > 0.5 ? cel4.z * 0.5 : cel4.z, cel4.w); if (trigo > 0.5 && a > 0.5) vU.x += cel4.z * 0.5;
          gl_Position = viva > 0.0 ? projectionMatrix * viewMatrix * vec4(vP, 1.0) : vec4(2.0, 2.0, 2.0, 1.0); }`,
      fragmentShader: `varying vec3 vP, vL, vC; varying vec2 vU; varying float vA; uniform sampler2D uFolhas; ${AR}
        void main() { vec4 t = texture2D(uFolhas, vU); float a = t.a; ${BORDA} if (a < 0.02) discard; float lum = dot(t.rgb, vec3(0.35, 0.55, 0.1)); vec3 al = mix(vC, vC * (0.20 + lum * 2.7), 0.25 + 0.75 * vA) * (0.62 + 0.46 * vA); al = mix(vec3(dot(al, vec3(0.3, 0.6, 0.1))), al, 1.22); vec3 c = al * (luzDe(vL, 1.0) + farol(vP, vec3(0.0, 1.0, 0.0))); gl_FragColor = vec4(comAr(c, vP), a);${FIM}}`,
    });
    this.cap = new THREE.Mesh(q, mat); this.cap.frustumCulled = false; this.cap.matrixAutoUpdate = false; this.cap.renderOrder = 0.62; this.cap.visible = false; this.grupo.add(this.cap); this.descartar.push(q, mat);
  }
  /** Quantidade de capim: lado do quadrado em tufos (0 = nenhum). */
  densidade(lado) { this.cap.visible = lado > 0; this.cap.geometry.instanceCount = lado * lado; this.cap.material.uniforms.uLadoC.value = lado; }

  pedras(r, tex, uni) {
    const b = new THREE.IcosahedronGeometry(1, 1), p = b.attributes.position, h = (x, y, z) => { const s = Math.sin(x * 12.9 + y * 78.2 + z * 37.7) * 43758.5; return s - Math.floor(s); };
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.72 + 0.5 * h(Math.round(x * 50), Math.round(y * 50), Math.round(z * 50)); p.setXYZ(i, x * k, y * k * 0.72 + 0.2, z * k); } b.computeVertexNormals(); b.deleteAttribute('uv');
    const q = new THREE.InstancedBufferGeometry(); q.setAttribute('position', b.attributes.position); q.setAttribute('normal', b.attributes.normal); const d = medida(r), o = new Float32Array(r.q * 4), l = this.rochas = []; for (let i = 0; i < r.q; i++) { const x = d[i * 4], z = d[i * 4 + 1], t = d[i * 4 + 2]; o.set([x, z, t, d[i * 4 + 3]], i * 4); l.push([x, z, t]); }
    q.setAttribute('onde', new THREE.InstancedBufferAttribute(o, 4)); q.instanceCount = r.q;
    const mat = new THREE.ShaderMaterial({ uniforms: uni({ uDet: { value: tex.detalhe }, uLuzT: { value: tex.luzTerra } }),
      vertexShader: `attribute vec4 onde; varying vec3 vP, vN, vL; uniform sampler2D uLuzT; ${ALT} void main() { float c = cos(onde.w), s = sin(onde.w); vec3 q = position * onde.z; q.xz = vec2(c * q.x - s * q.z, s * q.x + c * q.z); vN = normal; vN.xz = vec2(c * normal.x - s * normal.z, s * normal.x + c * normal.z); vP = vec3(q.x + onde.x, altura(onde.xy) + q.y - 0.1 * onde.z, q.z + onde.y); vL = textureLod(uLuzT, (onde.xy + 1600.0) / 3200.0, 1.0).rgb; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }`,
      fragmentShader: `varying vec3 vP, vN, vL; uniform sampler2D uDet; ${AR} void main() { vec3 n = normalize(vN), a = vec3(0.36, 0.33, 0.27) * (0.3 + 1.4 * texture2D(uDet, (abs(n.y) > 0.6 ? vP.xz : abs(n.x) > abs(n.z) ? vP.zy : vP.xy) * 0.4).b), l = vec3(max(dot(n, uSolD), 0.0) * 1.1, 0.0, 0.0); vec3 c = a * (l.r * uSolC + vL.g * vL.g * (0.65 + 0.35 * n.y) * uCeuC + farol(vP, n)); gl_FragColor = vec4(comAr(c, vP), 1.0);${FIM}}` });
    const m = new THREE.Mesh(q, mat); m.frustumCulled = false; m.matrixAutoUpdate = false; m.renderOrder = 0.35; this.grupo.add(m); this.descartar.push(q, mat, b);
  }

  escolhe(v) {
    const m = this.retratos; m.zera(); for (const p of this.partes) if (v.caixa(p.x0, p.y0, p.z0, p.x1, p.y1, p.z1)) m.poe(p.ini, p.n); m.pronto();
    if (Math.abs(v.x - this.ux) + Math.abs(v.z - this.uz) < 2.5) return; this.ux = v.x; this.uz = v.z; const R = this.raioArvore + 3, A = this.arvores; for (const p of this.perto) p.n = 0;
    for (let i = Math.floor((v.z - R + 1600) / 100); i <= Math.floor((v.z + R + 1600) / 100); i++) for (let j = Math.floor((v.x - R + 1600) / 100); j <= Math.floor((v.x + R + 1600) / 100); j++) {
      const c = this.casas.get(i * 40 + j); if (!c) continue; for (let n = c[0]; n < c[1]; n++) { const a = A[n], dx = a[0] - v.x, dz = a[1] - v.z; if (dx * dx + dz * dz > R * R) continue; const p = this.perto[a[3]]; if (p.n >= p.max) continue; const o = p.n++ * 4, b = p.onde.array; b[o] = a[0]; b[o + 1] = a[6]; b[o + 2] = a[1]; b[o + 3] = a[2]; }
    }
    for (const p of this.perto) { p.o.visible = p.n > 0; p.q.instanceCount = p.n; if (p.n) { p.onde.clearUpdateRanges(); p.onde.addUpdateRange(0, p.n * 4); p.onde.needsUpdate = true; } }
    const F = this.raioFila + 4; for (const f of this.filas) { let n = 0; const b = f.onde.array; f.uRaio.value = this.raioFila; for (const p of f.partes) { const dx = p.x - v.x, dz = p.z - v.z; if (dx * dx + dz * dz > (F + 60) * (F + 60)) continue; for (let i = p.ini; i < p.ini + p.n && n < f.max; i++) { const x = f.dados[i * 3], z = f.dados[i * 3 + 1], ax = x - v.x, az = z - v.z; if (ax * ax + az * az > F * F) continue; b[n * 3] = x; b[n * 3 + 1] = z; b[n * 3 + 2] = f.dados[i * 3 + 2]; n++; } } f.o.visible = n > 0; f.q.instanceCount = n; if (n) { f.onde.clearUpdateRanges(); f.onde.addUpdateRange(0, n * 3); f.onde.needsUpdate = true; } }
  }
  /** Refaz as listas na próxima vez (mudou a qualidade). */
  refaz() { this.ux = 1e9; this.uPerto.value = this.raioArvore; }
  descarta() { for (const d of this.descartar) d.dispose(); }
}
