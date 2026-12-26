// Árvores, vinhas, girassóis, capim, pedras e postes. Árvore de perto é feita de tufos de folhas; de longe é um retrato em oito ângulos.
import * as THREE from '../lib/three.module.min.js';
import { AR, FIM, Pedacos, RECORTE } from './comum.js';
import { medida } from './pacote.js';

export const TIPOS = ['cipreste', 'pinheiro', 'oliveira', 'carvalho', 'choupo', 'palmeira', 'arbusto'];
/** Plantas com um segundo modelo, para o bosque não repetir. */
const OUTRO = { carvalho: 'carvalho2', arbusto: 'arbusto2' }, VEIO = { pinheiro: [0, 1, 0], oliveira: [0, 0, 1] };
/** Cartões deitados na folha de raminhos (arte/mundo/arvores.py): x, y, largura e altura de 0 a 1. */
const FAIXA = Object.fromEntries(Object.entries({ palma: [0, 2], vinha: [2, 2], girassol: [4, 2], trigo: [6, 2], capim: [0, 3], seco: [2, 3], ervas: [4, 3] }).map(([n, [c, l]]) => [n, [c / 8, l / 4, 0.25, 0.25]]));
const ALT = `precision highp sampler2D; uniform sampler2D uAlt;
  float altura(vec2 p) { vec2 q = clamp((p + 1600.0) / 3.125, 0.0, 1023.99); ivec2 i = ivec2(q); vec2 f = q - vec2(i); float b = texelFetch(uAlt, i + ivec2(1, 0), 0).r, c = texelFetch(uAlt, i + ivec2(0, 1), 0).r; if (f.x + f.y < 1.0) { float a = texelFetch(uAlt, i, 0).r; return a + (b - a) * f.x + (c - a) * f.y; } float d = texelFetch(uAlt, i + 1, 0).r; return d + (c - d) * (1.0 - f.x) + (b - d) * (1.0 - f.y); }`;
/** Altura do terreno como ele está desenhado naquela distância (vem depois de ALT). De longe a malha é grossa e corta as cristas: a árvore desce junto, em vez de flutuar. */
const DESENHADO = `
  uniform vec4 uCamT; float quina(ivec2 i) { return texelFetch(uAlt, min(i, ivec2(1024)), 0).r; }
  float malha(vec2 p, int s) { vec2 q = clamp((p + 1600.0) / (3.125 * float(s)), 0.0, 1023.99 / float(s)); ivec2 i = ivec2(q); vec2 f = q - vec2(i); i *= s; float b = quina(i + ivec2(s, 0)), c = quina(i + ivec2(0, s)); if (f.x + f.y < 1.0) { float a = quina(i); return a + (b - a) * f.x + (c - a) * f.y; } float d = quina(i + s); return d + (c - d) * (1.0 - f.x) + (b - d) * (1.0 - f.y); }
  float desenhado(vec3 p) { float d = length(vec3(p.x - uCamT.x, uCamT.y, p.z - uCamT.z)) / uCamT.w; if (d < 0.72) return p.y; int s = 1 << int(floor(log2(d / 0.72))); return mix(malha(p.xz, s), malha(p.xz, s * 2), clamp((d / float(s) - 0.72) / 0.24, 0.0, 1.0)); }`;
const RODA = 'vec3 roda(vec3 v, vec4 q) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }';
const BORDA = 'a = clamp((a - 0.42) / max(fwidth(a), 0.0001) + 0.5, 0.0, 1.0);';     // recorte nítido, sem serrilhado (alfa vira cobertura)

export class Verde {
  constructor({ extra, v }, chao, tex, u) {
    this.grupo = new THREE.Group(); this.grupo.matrixAutoUpdate = false; this.raioArvore = 58; this.raioFila = 165; this.raioPedra = 400; this.u = u; this.chao = chao; this.lista = []; this.ux = this.uz = 1e9; this.descartar = []; const uLimpa = this.uLimpa = { value: new THREE.Vector3(0, 0, 0) }, uni = ex => ({ ...u, uAlt: { value: tex.altura }, uLimpa, ...ex }), uPerto = this.uPerto = { value: this.raioArvore };
    // --- quem está plantado onde
    const nomes = Object.keys(extra.modelos), M = nomes.map(n => extra.modelos[n]), acaso = n => { const q = Math.sin(n * 12.9898 + 4.1) * 43758.5453; return q - Math.floor(q); }, casas = this.casas = new Map(), total = TIPOS.reduce((s, t) => s + v['a_' + t].q, 0), base = new Float32Array(total * 12), dado = new Uint8Array(total * 16), idx = new Uint32Array(total * 6), A = []; let n = 0;
    TIPOS.forEach((t, k) => { const a = v['a_' + t], s = v['s_' + t].a, m1 = nomes.indexOf(t), m2 = OUTRO[t] ? nomes.indexOf(OUTRO[t]) : m1; for (let i = 0; i < a.q; i++) { const h = acaso(i * 7 + k), x = a.a[i * 2] * a.e, z = a.a[i * 2 + 1] * a.e; A.push([x, z, s[i * 2] / 100, k, h < 0.55 ? m1 : m2, acaso(i * 13 + k + 5) < 0.5 ? 1 : 0]); } });
    const cel = q => (Math.floor((q[1] + 1600) / 100) * 40 + Math.floor((q[0] + 1600) / 100)); A.sort((p, q) => cel(p) - cel(q)); this.arvores = A; this.partes = []; let parte = null, atual = -1;
    for (const q of A) {
      const y = chao.terra(q[0], q[1]); q.push(y); const c = cel(q); if (c !== atual) { atual = c; parte = { ini: n * 6, n: 0, x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9, z0: 1e9, z1: -1e9 }; this.partes.push(parte); casas.set(c, [n, n]); }
      for (let j = 0; j < 4; j++) { base.set([q[0], y, q[1]], (n * 4 + j) * 3); dado.set([j, q[4] + q[5] * 32, Math.min(255, q[2] * 100), 0], (n * 4 + j) * 4); } idx.set([n * 4, n * 4 + 1, n * 4 + 2, n * 4, n * 4 + 2, n * 4 + 3], n * 6);
      parte.n += 6; parte.x0 = Math.min(parte.x0, q[0] - 6); parte.x1 = Math.max(parte.x1, q[0] + 6); parte.y0 = Math.min(parte.y0, y); parte.y1 = Math.max(parte.y1, y + 17); parte.z0 = Math.min(parte.z0, q[1] - 6); parte.z1 = Math.max(parte.z1, q[1] + 6); n++; casas.get(c)[1] = n;
    }
    // --- retratos
    const NM = nomes.length, v3 = a => new THREE.Vector3(...a);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(base, 3)); g.setAttribute('dado', new THREE.BufferAttribute(dado, 4)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    const mr = new THREE.ShaderMaterial({
      uniforms: uni({ uArv: { value: tex.arvores }, uLuzT: { value: tex.luzTerra }, uDim: { value: M.map(m => new THREE.Vector2(...m.d)) }, uQuadro: { value: M.map(m => new THREE.Vector4(m.q[0] / 2048, m.q[1] / 2048, m.q[2] / 2048, m.q[3] / 2048)) }, uFolha: { value: M.map(m => v3(m.f)) }, uPau: { value: M.map(m => v3(m.c)) }, uPerto, uCamT: tex.camera }), ...RECORTE,
      vertexShader: `attribute vec4 dado; uniform vec2 uDim[${NM}]; uniform vec4 uQuadro[${NM}]; uniform float uPerto; uniform vec3 uLimpa, uFolha[${NM}], uPau[${NM}]; varying vec3 vP, vF, vM; varying vec4 vQ; varying float vI, vLamp; uniform sampler2D uLuzT; flat varying vec4 vC; ${ALT}${DESENHADO}
        void main() { vLamp = textureLod(uLuzT, (position.xz + 1600.0) / 3200.0, 2.0).b; vLamp *= vLamp * 0.7; int t = int(dado.y + 0.5); bool esp = t > 31; t = t & 31; float e = dado.z / 100.0; vec2 d = uDim[t] * e; vec3 c = position - cameraPosition; float L = length(c.xz), k = smoothstep(uPerto - 9.0, uPerto - 5.0, length(c)); vec2 dir = -c.xz / max(L, 0.01), lado = vec2(dir.y, -dir.x);
          float j = dado.x, sx = j == 0.0 || j == 3.0 ? -0.5 : 0.5, sy = j < 1.5 ? 0.0 : 1.0; vec3 p = vec3(position.x, desenhado(position), position.z) + vec3(lado.x * sx * d.x, sy * d.y - 0.12 * e, lado.y * sx * d.x) * step(0.001, k) * step(uLimpa.z, distance(position.xz, uLimpa.xy));
          float a = atan(dir.x, dir.y) / 0.78539816; if (esp) a = -2.0 - a;                 // espelhada pelo plano do sol: outra árvore, com a mesma luz
          a = mod(a + 16.0, 8.0); vQ = vec4(esp ? 0.5 - sx : sx + 0.5, 1.0 - sy, floor(a), fract(a)); vI = k; vC = uQuadro[t]; vP = p; vec2 h = fract(sin(vec2(dot(position.xz, vec2(12.9898, 78.233)), dot(position.xz, vec2(39.346, 11.135)))) * 43758.5);
          vF = uFolha[t] * mix(vec3(0.84, 0.92, 0.90), vec3(1.18, 1.08, 0.86), h.x) * (0.86 + 0.28 * h.y); vM = uPau[t]; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
      fragmentShader: `varying vec3 vP, vF, vM; varying vec4 vQ; varying float vI, vLamp; flat varying vec4 vC; uniform sampler2D uArv; ${AR}
        void main() { vec2 q = clamp(vQ.xy, 0.01, 0.99), dx = dFdx(vQ.xy) * vC.zw, dy = dFdy(vQ.xy) * vC.zw; float w = smoothstep(0.35, 0.65, vQ.w), v0 = floor(vQ.z + 0.5);      // inteiro de novo: a interpolação devolve 6,9999 e a conta cairia fora da folha
          vec4 t0 = textureGrad(uArv, vC.xy + vec2(mod(v0, 8.0) + q.x, q.y) * vC.zw, dx, dy), t1 = textureGrad(uArv, vC.xy + vec2(mod(v0 + 1.0, 8.0) + q.x, q.y) * vC.zw, dx, dy), t = mix(t0, t1, w); float a = t.a, miudo = smoothstep(0.9, 2.6, max(length(dx), length(dy)) * 2048.0), m = min(1.0, a * 1.35); a = max(a, m); ${BORDA} a = mix(a, m, miudo) * vI; if (a < 0.02) discard;      // longe, a copa fica meio transparente em vez de virar chuvisco
          vec2 l = t.rg * t.rg * 1.5; vec3 c = mix(vF, vM, smoothstep(0.4, 0.8, t.b)) * (l.x * uSolC + l.y * (uCeuC + uLampC * vLamp)); gl_FragColor = vec4(comAr(c, vP), a);${FIM}}`,
    });
    this.retratos = new Pedacos(g, mr, this.partes.length); this.retratos.renderOrder = 0.6; this.grupo.add(this.retratos); this.descartar.push(g, mr);
    // --- árvores de perto
    this.perto = nomes.map((t, k) => {
      const q = new THREE.InstancedBufferGeometry(), m = p => v['m_' + t + '_' + p], baixo = t.startsWith('arbusto'), max = baixo ? 220 : 160, onde = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); onde.setUsage(THREE.DynamicDrawUsage);
      q.setAttribute('position', new THREE.BufferAttribute(medida(m('p')), 3)); q.setAttribute('uv', new THREE.BufferAttribute(medida(m('uv')), 2)); q.setAttribute('normal', new THREE.BufferAttribute(Int8Array.from(m('n').a), 3, true)); q.setAttribute('luz', new THREE.BufferAttribute(Uint8Array.from(m('l').a), 3, true)); q.setAttribute('onde', onde); q.setIndex(new THREE.BufferAttribute(Uint16Array.from(m('i').a), 1)); q.instanceCount = 0;
      const mat = new THREE.ShaderMaterial({
        uniforms: uni({ uFolhas: { value: tex.folhas }, uCasca: { value: tex.casca }, uPerto, uTinta: { value: new THREE.Vector2(...M[k].t) }, uPau: { value: v3(M[k].c) }, uVeio: { value: v3(VEIO[t] || [1, 0, 0]) } }), ...RECORTE,
        vertexShader: `attribute vec3 luz; attribute vec4 onde; uniform float uPerto, uT; uniform vec3 uLimpa, uSolD; varying vec3 vP, vN, vT; varying vec2 vU; varying vec4 vL;
          void main() { vec3 q = position, n = normal; vec2 s = normalize(uSolD.xz); if (onde.w < 0.0) { q.xz = 2.0 * dot(q.xz, s) * s - q.xz; n.xz = 2.0 * dot(n.xz, s) * s - n.xz; } float alto = q.y; q.xz += vec2(sin(uT * 1.7 + onde.x + q.y * 0.7 + q.z), cos(uT * 1.3 + onde.z + q.x)) * 0.010 * alto * (1.0 - luz.z);
            vec3 p = onde.xyz + q * abs(onde.w) * step(uLimpa.z, distance(onde.xz, uLimpa.xy)); vP = p; vN = n; vU = uv; vL = vec4(luz, 1.0 - smoothstep(uPerto - 5.0, uPerto - 1.0, length(onde.xyz - cameraPosition))); vec2 h = fract(sin(vec2(dot(onde.xz, vec2(12.9898, 78.233)), dot(onde.xz, vec2(39.346, 11.135)))) * 43758.5);
            vT = mix(vec3(0.84, 0.92, 0.90), vec3(1.18, 1.08, 0.86), h.x) * (0.86 + 0.28 * h.y); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
        fragmentShader: `varying vec3 vP, vN, vT; varying vec2 vU; varying vec4 vL; uniform sampler2D uFolhas, uCasca; uniform vec2 uTinta; uniform vec3 uPau, uVeio; ${AR}
          void main() { vec3 n = normalize(vN), c; float nl = dot(n, uSolD), a = 1.0;
            if (vL.z > 0.5) { vec2 w = (abs(n.x) > abs(n.z) ? vec2(vP.z, vP.y) : vec2(vP.x, vP.y)) * 0.9; float h = dot(texture2D(uCasca, w).rgb, uVeio), g = dot(texture2D(uCasca, w + vec2(0.012, 0.010)).rgb, uVeio), r = clamp(1.0 + (h - g) * 1.9, 0.35, 1.7); c = uPau * (0.35 + 1.3 * h) * (vL.x * max(nl, 0.0) * r * uSolC + vL.y * (0.72 + 0.28 * n.y) * uCeuC + farol(vP, n)); }
            else { vec4 t = texture2D(uFolhas, vU); vec3 v = vP - cameraPosition; a = t.a * smoothstep(0.08, 0.36, abs(dot(normalize(cross(dFdx(vP), dFdy(vP))), normalize(v)))); ${BORDA} float contra = pow(max(dot(normalize(v), uSolD), 0.0), 3.0) * vL.x * 0.5; c = t.rgb * vT * ((vL.x * max(nl * 0.62 + 0.38, 0.0) + contra) * uTinta.x * uSolC + vL.y * (0.72 + 0.28 * n.y) * uTinta.y * uCeuC + farol(vP, n) * 0.6); }
            a *= vL.w; if (a < 0.02) discard; gl_FragColor = vec4(comAr(c, vP), a);${FIM}}`,
      });
      const o = new THREE.Mesh(q, mat); o.frustumCulled = false; o.matrixAutoUpdate = false; o.renderOrder = 0.55; this.grupo.add(o); this.descartar.push(q, mat); return { o, q, onde, max, n: 0 };
    });
    // --- vinhas e girassóis: fileiras de cartões que nascem do chão quando chegam perto
    this.filas = [['vinha', 3, 1.70, 0.42], ['girassol', 2.6, 1.62, 0.34]].map(([nome, meio, alto, larg]) => {
      const f = v['f_' + nome], gi = v['g_' + nome], N = f.q, dados = new Float32Array(N * 3), partes = []; let at = null, cc = -1;
      for (let i = 0; i < N; i++) { const x = f.a[i * 2] * f.e, z = f.a[i * 2 + 1] * f.e, c = Math.floor((z + 1600) / 50) * 80 + Math.floor((x + 1600) / 50); dados[i * 3] = x; dados[i * 3 + 1] = z; dados[i * 3 + 2] = gi.a[i] * gi.e; if (c !== cc) { cc = c; at = { ini: i, n: 0, x, z, y: chao.terra(x, z) }; partes.push(at); } at.n++; }
      const [ax, ay, aw, ah] = FAIXA[nome], q = new THREE.InstancedBufferGeometry(), p = [], uvs = [], ix = []; for (let h = 0; h < 2; h++) for (const s of [-1, 1]) { const k = p.length / 3, x0 = -meio + h * meio, x1 = x0 + meio; p.push(x0, 0, s * larg, x1, 0, s * larg, x1, alto, s * 0.10, x0, alto, s * 0.10); const e = 1 / 2048, u0 = ax + e, u1 = ax + aw - e, w0 = ay + 2 * e, w1 = ay + ah - 2 * e; uvs.push(u0, w1, u1, w1, u1, w0, u0, w0); ix.push(k, k + 1, k + 2, k, k + 2, k + 3); }
      q.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); q.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uvs), 2)); q.setIndex(ix); const max = 3600, onde = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3); onde.setUsage(THREE.DynamicDrawUsage); q.setAttribute('onde', onde); q.instanceCount = 0;
      const mat = new THREE.ShaderMaterial({
        uniforms: uni({ uFolhas: { value: tex.folhas }, uLuzT: { value: tex.luzTerra }, uRaio: { value: this.raioFila } }), ...RECORTE,
        vertexShader: `attribute vec3 onde; uniform float uRaio, uT; uniform vec3 uLimpa; uniform sampler2D uLuzT; varying vec3 vP, vL; varying vec2 vU; varying float vA, vSome; ${ALT}
          void main() { float c = cos(onde.z), s = sin(onde.z), h = fract(sin(dot(onde.xy, vec2(12.9898, 78.233))) * 43758.5); vec2 q = onde.xy + vec2(c * position.x - s * position.z, s * position.x + c * position.z); float d = length(vec3(onde.x, cameraPosition.y, onde.y) - cameraPosition), k = (1.0 - smoothstep(uRaio * 0.72, uRaio, d)) * step(uLimpa.z, distance(onde.xy, uLimpa.xy));
            float y = altura(q); vP = vec3(q.x + sin(uT * 1.6 + q.x) * 0.03 * position.y, y - 0.05 + position.y * (0.86 + 0.28 * h), q.y); vSome = k; vL = texture2D(uLuzT, (q + 1600.0) / 3200.0).rgb; vL.r = mix(vL.r, 0.86, 0.75); vL.g = mix(vL.g, 1.0, 0.5); vA = position.y / ${alto.toFixed(2)}; vU = uv; if (h > 0.5) vU.x = ${(2 * ax + aw).toFixed(5)} - vU.x; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); if (k <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`,
        fragmentShader: `varying vec3 vP, vL; varying vec2 vU; varying float vA, vSome; uniform sampler2D uFolhas; ${AR}
          void main() { vec4 t = texture2D(uFolhas, vU); float a = t.a; ${BORDA} a *= vSome; if (a < 0.02) discard; vec3 l = vL; l.r *= 0.62 + 0.38 * vA; l.g *= 0.45 + 0.55 * vA; vec3 c = t.rgb * 0.72 * (luzDe(l, 1.0) + farol(vP, vec3(0.0, 1.0, 0.0))); gl_FragColor = vec4(comAr(c, vP), a);${FIM}}`,
      });
      const o = new THREE.Mesh(q, mat); o.frustumCulled = false; o.matrixAutoUpdate = false; o.renderOrder = 0.65; this.grupo.add(o); this.descartar.push(q, mat); return { nome, dados, partes, o, q, onde, max, uRaio: mat.uniforms.uRaio };
    });
    this.capim(tex, uni); this.pedras(v, tex, uni);
  }

  /** Capim e trigo em volta da câmera: a placa de vídeo planta tudo sozinha, lendo os mapas da ilha. */
  capim(tex, uni) {
    const q = new THREE.InstancedBufferGeometry(), p = [], uvs = [], ix = []; for (let k = 0; k < 2; k++) { const a = k * 1.5708, c = Math.cos(a) * 0.5, s = Math.sin(a) * 0.5, b = p.length / 3; for (let i = 0; i < 3; i++) { p.push(c * (i - 1), 0, s * (i - 1), c * (i - 1), 1, s * (i - 1)); uvs.push(i / 2, 1, i / 2, 0); } for (let i = 0; i < 4; i += 2) ix.push(b + i, b + i + 2, b + i + 3, b + i, b + i + 3, b + i + 1); }
    q.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); q.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uvs), 2)); q.setIndex(ix); this.nCapim = 0; q.instanceCount = 0;
    const c = a => `vec2(${a[0].toFixed(5)}, ${a[1].toFixed(5)})`;
    const mat = new THREE.ShaderMaterial({
      uniforms: uni({ uFolhas: { value: tex.folhas }, uLuzT: { value: tex.luzTerra }, uChao: { value: tex.chao }, uMist: { value: tex.mistura }, uVeto: { value: tex.veto }, uLadoC: { value: 1 }, uPassoC: { value: 0.8 } }), ...RECORTE,
      vertexShader: `uniform float uT, uLadoC, uPassoC; uniform vec3 uLimpa; uniform sampler2D uLuzT, uChao, uMist, uVeto; varying vec3 vP, vL, vC; varying vec2 vU, vB; varying float vA, vK; ${ALT}
        float h1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        void main() { float n = uLadoC; vec2 g = vec2(mod(float(gl_InstanceID), n), floor(float(gl_InstanceID) / n)), meio = floor(cameraPosition.xz / uPassoC), cel = meio + g - floor(n * 0.5); float a = h1(cel), b = h1(cel + 17.3), r = h1(cel + 41.7); vec2 q = (cel + vec2(a, b)) * uPassoC, uv2 = (q + 1600.0) / 3200.0;
          vec3 m = textureLod(uMist, uv2, 0.0).rgb, t = textureLod(uChao, uv2, 0.0).rgb; float R = n * 0.5 * uPassoC, d = length(q - cameraPosition.xz), some = smoothstep(0.0, 0.10, 1.0 - smoothstep(R * 0.45, R * 0.99, d) - 0.9 * h1(cel + 7.7)), veto = textureLod(uVeto, uv2, 0.0).r; float tq = t.r / max(t.g, 0.01), trigo = step(1.30, tq) * step(0.24, t.g), beira = 0.62 + 0.38 * smoothstep(1.30, 1.39, tq), nu = m.r * (1.0 - trigo) + m.g + m.b * 1.4;
          float y = altura(q), viva = step(nu * 1.25 + 0.05, r) * step(veto, 0.02) * step(0.8, y) * some, an = r * 6.283, ca = cos(an), sa = sin(an), mancha = sin(q.x * 0.21 + sin(q.y * 0.13) * 2.0) + sin(q.y * 0.19 + 1.7), seco = step(0.50 + 0.12 * mancha, clamp((t.r / max(t.g, 0.01) - 0.86) * 2.6 + (b - 0.5) * 0.5, 0.0, 1.0)), erva = (1.0 - trigo) * (1.0 - seco) * step(0.80, a + 0.10 * mancha);
          float larg = mix(0.95, 1.45, trigo) * (0.75 + 0.55 * a), alto = mix(mix(0.46 + 0.42 * b, 0.56 + 0.16 * b, erva), (0.94 + 0.26 * b) * beira, trigo) * viva * smoothstep(1.3, 3.6, d) * step(uLimpa.z, distance(q, uLimpa.xy)); float lado = position.x + position.z; vB = vec2(lado * 2.0, a * 31.0 + b * 17.0); float ponta = step(0.3, abs(lado)) * position.y; vec3 o = vec3(position.x * ca - position.z * sa, position.y, position.x * sa + position.z * ca);
          vP = vec3(q.x + o.x * larg + sin(uT * 2.0 + q.x * 0.8 + q.y * 0.5) * 0.06 * o.y * alto, y - 0.10 * alto + o.y * alto, q.y + o.z * larg); vL = textureLod(uLuzT, uv2, 0.0).rgb; vC = t; vA = position.y; vK = trigo > 0.5 ? 0.92 : erva > 0.5 ? 0.62 : 0.42; vec2 cel2 = trigo > 0.5 ? ${c(FAIXA.trigo)} : erva > 0.5 ? ${c(FAIXA.ervas)} : seco > 0.5 ? ${c(FAIXA.seco)} : ${c(FAIXA.capim)};
          float troca = step(0.5, fract(b * 7.3)); vU = cel2 + vec2(mix(uv.x, 1.0 - uv.x, troca) * 0.248 + 0.001, uv.y * 0.246 + 0.002); gl_Position = viva > 0.0 ? projectionMatrix * viewMatrix * vec4(vP, 1.0) : vec4(2.0, 2.0, 2.0, 1.0); }`,
      fragmentShader: `varying vec3 vP, vL, vC; varying vec2 vU, vB; varying float vA, vK; uniform sampler2D uFolhas; ${AR}
        void main() { vec4 t = texture2D(uFolhas, vU); float a = t.a; if (vK > 0.9) { float k = floor(vB.x * 13.0), s = fract(sin(k * 12.9898 + floor(vB.y) * 4.7) * 43758.5453), e = abs(vB.x); a *= step(e, 0.55 + 0.45 * s) * step(0.09 + 0.20 * s * s, vA) * step(vA, 1.0 - 0.34 * e * e * fract(s * 7.3)); } ${BORDA}      /* o trigo acaba em pés soltos, não numa parede */ if (a < 0.02) discard; float lum = dot(t.rgb, vec3(0.2126, 0.7152, 0.0722)), lc = dot(vC, vec3(0.2126, 0.7152, 0.0722)); vec3 al = mix(vC * lum, t.rgb * lc, vK) * 5.0 * (0.62 + 0.55 * vA); al = mix(vC * (vK > 0.9 ? 1.5 : 0.72), al, smoothstep(0.0, 0.34, vA)) * (vK > 0.9 ? 0.52 + 0.10 * vA : 1.0); vec3 c = al * (luzDe(vL, 1.0) + farol(vP, vec3(0.0, 1.0, 0.0))); gl_FragColor = vec4(comAr(c, vP), a);${FIM}}`,
    });
    this.cap = new THREE.Mesh(q, mat); this.cap.frustumCulled = false; this.cap.matrixAutoUpdate = false; this.cap.renderOrder = 0.62; this.cap.visible = false; this.grupo.add(this.cap); this.descartar.push(q, mat);
  }
  /** Quantidade de capim: lado do quadrado em tufos (0 = nenhum). */
  densidade(lado) { this.cap.visible = lado > 0; this.cap.geometry.instanceCount = lado * lado; this.cap.material.uniforms.uLadoC.value = lado; }

  /** Pedras escaneadas, em duas formas. Cada uma deita na inclinação do chão, e só as que estão por perto são desenhadas. */
  pedras(v, tex, uni) {
    const r = v.rocha, d = medida(r), l = this.rochas = [], T = (x, z) => this.chao.terra(x, z), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), n = new THREE.Vector3(), cima = new THREE.Vector3(0, 1, 0), uRaio = this.uRaioP = { value: 400 };
    const mat = new THREE.ShaderMaterial({ uniforms: uni({ uPedra: { value: tex.pedra }, uLuzT: { value: tex.luzTerra }, uCamT: tex.camera, uRaio }),
      vertexShader: `attribute vec4 onde, giro; varying vec3 vP, vL; varying vec2 vU; varying float vA; flat varying vec4 vG; uniform float uRaio; uniform vec3 uSolD; uniform sampler2D uLuzT; ${ALT}${DESENHADO} ${RODA}
        void main() { float e = onde.w * (1.0 - smoothstep(uRaio * 0.86, uRaio, distance(onde.xz, cameraPosition.xz))); vec3 p = roda(position * e, giro); vP = vec3(onde.x, desenhado(onde.xyz) - 0.07 * onde.w, onde.z) + p; vA = clamp(p.y / 0.5 + 0.25, 0.0, 1.0); vU = uv; vG = giro; vL = textureLod(uLuzT, (onde.xz + uSolD.xz * onde.w * 2.4 + 1600.0) / 3200.0, 0.5).rgb; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }`,
      fragmentShader: `varying vec3 vP, vL; varying vec2 vU; varying float vA; flat varying vec4 vG; uniform sampler2D uPedra; ${AR} ${RODA}
        void main() { vec3 c = texture2D(uPedra, vU).rgb, n = normalize(roda(texture2D(uPedra, vU + vec2(0.0, 0.5)).rgb * 2.0 - 1.0, vG)); c = c * (c * (c * 0.305306 + 0.682171) + 0.012523) * (0.45 + 0.55 * vA);
          c *= max(dot(n, uSolD), 0.0) * 1.12 * smoothstep(0.12, 0.45, vL.r) * uSolC + vL.g * vL.g * (0.62 + 0.38 * n.y) * uCeuC + vL.b * vL.b * uLampC * 0.6 + farol(vP, n); gl_FragColor = vec4(comAr(c, vP), 1.0);${FIM}}` });
    this.descartar.push(mat); this.soltas = [0, 1].map(k => {
      const p = 'r_' + k + '_', q = new THREE.InstancedBufferGeometry(), at = n => { const a = new THREE.InstancedBufferAttribute(new Float32Array(r.q * 4), 4); a.setUsage(THREE.DynamicDrawUsage); q.setAttribute(n, a); return a; }; q.setAttribute('position', new THREE.BufferAttribute(medida(v[p + 'p']), 3)); q.setAttribute('uv', new THREE.BufferAttribute(medida(v[p + 'uv']), 2)); q.setIndex(new THREE.BufferAttribute(Uint16Array.from(v[p + 'i'].a), 1)); q.instanceCount = 0;
      const o = new THREE.Mesh(q, mat); o.frustumCulled = false; o.matrixAutoUpdate = false; o.renderOrder = 0.35; this.grupo.add(o); this.descartar.push(q); return { o, q, onde: at('onde'), giro: at('giro'), L: [] };
    });
    for (let i = 0; i < r.q; i++) {
      const x = d[i * 4], z = d[i * 4 + 1], t = d[i * 4 + 2], e = t * 0.7, k = i % 5 < 3 ? 0 : 1; l.push([x, z, t, d[i * 4 + 3], k]); n.set(T(x - e, z) - T(x + e, z), 2 * e, T(x, z - e) - T(x, z + e)).normalize(); q1.setFromUnitVectors(cima, n).multiply(q2.setFromAxisAngle(cima, d[i * 4 + 3])); this.soltas[k].L.push([x, T(x, z), z, t, q1.x, q1.y, q1.z, q1.w]);
    }
  }

  escolhe(v) {
    const m = this.retratos; m.zera(); for (const p of this.partes) if (v.caixa(p.x0, p.y0, p.z0, p.x1, p.y1, p.z1)) m.poe(p.ini, p.n); m.pronto();
    if (Math.abs(v.x - this.ux) + Math.abs(v.z - this.uz) < 2.5) return; this.ux = v.x; this.uz = v.z; const R = this.raioArvore + 3, A = this.arvores; for (const p of this.perto) p.n = 0;
    for (let i = Math.floor((v.z - R + 1600) / 100); i <= Math.floor((v.z + R + 1600) / 100); i++) for (let j = Math.floor((v.x - R + 1600) / 100); j <= Math.floor((v.x + R + 1600) / 100); j++) {
      const c = this.casas.get(i * 40 + j); if (!c) continue; for (let n = c[0]; n < c[1]; n++) { const a = A[n], dx = a[0] - v.x, dz = a[1] - v.z; if (dx * dx + dz * dz > R * R) continue; const p = this.perto[a[4]]; if (p.n >= p.max) continue; const o = p.n++ * 4, b = p.onde.array; b[o] = a[0]; b[o + 1] = a[6]; b[o + 2] = a[1]; b[o + 3] = a[5] ? -a[2] : a[2]; }
    }
    for (const p of this.perto) { p.o.visible = p.n > 0; p.q.instanceCount = p.n; if (p.n) { p.onde.clearUpdateRanges(); p.onde.addUpdateRange(0, p.n * 4); p.onde.needsUpdate = true; } }
    const G = this.raioPedra; this.uRaioP.value = G; for (const s of this.soltas) { let n = 0; const a = s.onde.array, b = s.giro.array; for (const p of s.L) { const dx = p[0] - v.x, dz = p[2] - v.z; if (dx * dx + dz * dz > G * G) continue; for (let k = 0; k < 4; k++) { a[n * 4 + k] = p[k]; b[n * 4 + k] = p[k + 4]; } n++; } s.o.visible = n > 0; s.q.instanceCount = n; if (n) for (const k of [s.onde, s.giro]) { k.clearUpdateRanges(); k.addUpdateRange(0, n * 4); k.needsUpdate = true; } }
    const F = this.raioFila + 4; for (const f of this.filas) { let n = 0; const b = f.onde.array; f.uRaio.value = this.raioFila; for (const p of f.partes) { const dx = p.x - v.x, dz = p.z - v.z; if (dx * dx + dz * dz > (F + 60) * (F + 60)) continue; for (let i = p.ini; i < p.ini + p.n && n < f.max; i++) { const x = f.dados[i * 3], z = f.dados[i * 3 + 1], ax = x - v.x, az = z - v.z; if (ax * ax + az * az > F * F) continue; b[n * 3] = x; b[n * 3 + 1] = z; b[n * 3 + 2] = f.dados[i * 3 + 2]; n++; } } f.o.visible = n > 0; f.q.instanceCount = n; if (n) { f.onde.clearUpdateRanges(); f.onde.addUpdateRange(0, n * 3); f.onde.needsUpdate = true; } }
  }
  /** Refaz as listas na próxima vez (mudou a qualidade). */
  refaz() { this.ux = 1e9; this.uPerto.value = this.raioArvore; }
  descarta() { for (const d of this.descartar) d.dispose(); }
}
