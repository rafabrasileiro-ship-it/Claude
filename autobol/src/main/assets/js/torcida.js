// Torcida: milhares de recortes desenhados de uma vez. Cada um tem roupa, pele, altura e ritmo próprios, sorteados pela posição.
import * as THREE from './lib/three.module.min.js';

const L = c => { const k = new THREE.Color(c); return new THREE.Vector3(k.r, k.g, k.b); };
// roupa muda de cor, pele também; calca = o resto do corpo, cabelo = o resto acima de alto (fração do recorte)
const BRANCO = ['#ffffff', '#ffffff', '#ffffff', '#ffffff'];
const PALETAS = {
  romanos: { roupa: ['#f4eee0', '#f4eee0', '#efe2c2', '#e9d9b0', '#b5522f', '#9c1c22', '#5d2a5e', '#d99a2b'], pele: ['#8d5a3c', '#c58c62', '#e0ac84', '#6b4128'], calca: ['#efe6d2', '#e9dcc0', '#d8b98a', '#efe6d2'], cabelo: ['#1a120c', '#3a2414', '#6a4a2c', '#8d8880'], alto: 0.675, time: 0.22, tam: 1.16 },
  brasil: { roupa: ['#ffd21f', '#ffd21f', '#0aa04a', '#1d4fc4', '#ffffff', '#d3202a', '#20242c', '#ff7a1a'], pele: ['#8d5a3c', '#c58c62', '#e0ac84', '#5a3622'], calca: ['#2b3f63', '#1b1c22', '#8a7a5c', '#5d6673'], cabelo: ['#120d0a', '#241610', '#4a2f1a', '#17120f'], time: 0.35, tam: 1.16 },
  toquio: { roupa: ['#20263a', '#3a2f55', '#5a2a66', '#1b4a5a', '#8d8fa8', '#6a1a3c', '#20242c', '#7a6020'], pele: ['#c58c62', '#e0ac84', '#ecc09a', '#a87450'], calca: ['#14161d', '#2a2d38', '#3b3444', '#4a4d58'], cabelo: ['#0c0b0c', '#171213', '#4a2618', '#a88494'], time: 0.22, tam: 1.16 },
  pinguins: { roupa: ['#ff5a3a', '#ffd21f', '#2bb673', '#2f7de0', '#ff8fc0', '#8a5cff', '#ffffff', '#ff9a1f'], pele: ['#f2a020', '#f0ac30', '#ee9420', '#f2a020'], calca: BRANCO, cabelo: BRANCO, time: 0.45, tam: 1.12 },
  lua: { roupa: ['#ff6a2a', '#2bb8b0', '#ffcf3f', '#e9e9ef', '#8a5cff', '#ff5a8a', '#4a90ff', '#7ae04a'], pele: ['#e0a030', '#f0b848', '#d08a28', '#b8c6d8'], calca: BRANCO, cabelo: BRANCO, time: 0.40, tam: 1.12, ganho: 0.7 },
};

export function criaTorcida(peca, tex, tipo, u) {
  const pal = PALETAS[tipo], g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.7, 0, 0, 0.7, 0, 0, 0.7, 2.1, 0, -0.7, 2.1, 0]), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const p = peca.geo.attributes.position, d = peca.geo.attributes.cor;
  g.setAttribute('lugar', new THREE.InstancedBufferAttribute(p.array, p.itemSize, true)); g.setAttribute('dado', new THREE.InstancedBufferAttribute(d.array, 4, true));
  g.instanceCount = p.count;
  const uni = {
    uT: u.uT, uLuzMax: u.uLuzMax, uNevoa: u.uNevoa, uNevoaD: u.uNevoaD, uTime0: u.uTime0, uTime1: u.uTime1, uTex: { value: tex },
    uMeio: { value: peca.pos }, uEsc: { value: peca.esc }, uRoupa: { value: pal.roupa.map(L) }, uPele: { value: pal.pele.map(L) }, uCalca: { value: pal.calca.map(L) }, uCabelo: { value: pal.cabelo.map(L) }, uAlto: { value: pal.alto || 0.5 }, uSolD: u.uSolD, uTimeF: { value: pal.time }, uTam: { value: pal.tam },
    uAnimo: { value: new THREE.Vector2(0.25, 0.25) }, uOla: { value: -9 }, uFoco: { value: new THREE.Vector3(0, 0, 0) }, uVao: { value: 9 }, uGanhoT: { value: 1.15 * (pal.ganho || 1) },
  };
  const m = new THREE.ShaderMaterial({
    uniforms: uni, side: THREE.DoubleSide, alphaToCoverage: true,
    vertexShader: `attribute vec4 lugar, dado; varying vec2 vU; varying float vV; varying vec3 vRoupa, vPele, vCalca, vCabelo, vLuz, vP; uniform vec3 uMeio, uRoupa[8], uPele[4], uCalca[4], uCabelo[4], uTime0, uTime1, uSolD; uniform float uEsc, uT, uLuzMax, uTimeF, uTam, uOla, uVao; uniform vec2 uAnimo;
      float h(float n) { return fract(sin(n) * 43758.5453); }
      void main() {
        vec3 c = lugar.xyz * uEsc + uMeio; float s = dot(floor(c * 7.0), vec3(1.31, 2.17, 0.73)), h1 = h(s), h2 = h(s + 1.7), h3 = h(s + 3.1), h4 = h(s + 5.3);
        // cada metade do estádio torce para quem defende aquele gol
        float lado = smoothstep(-14.0, 14.0, c.z + (h4 - 0.5) * 26.0), an = mix(uAnimo.y, uAnimo.x, step(0.5, lado));
        float ola = 1.0 - smoothstep(0.0, 0.32, abs(mod(atan(c.x, -c.z) - uOla + 3.14159, 6.28318) - 3.14159)); if (uOla < -4.0) ola = 0.0;
        float ritmo = uT * (2.4 + h2 * 2.2) + h1 * 20.0, pose = an > h3 ? (fract(ritmo) < 0.5 ? 1.0 : (h2 < 0.35 ? 3.0 : 2.0)) : (an > h3 * 0.5 && fract(ritmo * 0.35) < 0.3 ? 1.0 : 0.0);
        if (ola > 0.5) pose = 2.0;
        float pulo = (an > h3 ? abs(sin(ritmo * 3.14159)) * 0.30 * an : 0.0) + ola * 0.30 + sin(uT * 1.4 + h1 * 40.0) * 0.012, fig = floor(h1 * 5.999);
        vec3 dir = cameraPosition - c; dir.y = 0.0; float dist = length(dir); dir /= dist; vec3 lat = vec3(dir.z, 0.0, -dir.x);
        float t = uTam * (0.92 + h4 * 0.18) * (dist < uVao ? 0.0 : 1.0), vira = abs(dot(lat, uSolD)) > 0.15 ? sign(dot(lat, uSolD)) : h2 < 0.5 ? -1.0 : 1.0;      // o lado claro do recorte fica do lado do sol
        vec3 q = c + lat * position.x * t + vec3(0.0, position.y * t + pulo - 0.04, 0.0);
        vU = vec2((pose + 0.5 + (uv.x - 0.5) * vira) / 4.0, 1.0 - (fig + 1.0 - uv.y) / 6.0); vV = uv.y;
        int k = int(h2 * 7.999); vec3 r = uRoupa[k]; vRoupa = h3 * 0.999 + h1 * 0.001 < uTimeF ? mix(uTime1, uTime0, step(0.5, lado)) : r; vPele = uPele[int(h4 * 3.999)]; vCalca = uCalca[int(fract(h4 * 7.0) * 3.999)]; vCabelo = uCabelo[int(fract(h3 * 5.0) * 3.999)];
        vLuz = dado.rgb * dado.rgb * uLuzMax * (0.9 + 0.2 * h1); vP = q; gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.0); }`,
    fragmentShader: `varying vec2 vU; varying float vV; varying vec3 vRoupa, vPele, vCalca, vCabelo, vLuz, vP; uniform sampler2D uTex; uniform vec3 uNevoa; uniform vec2 uNevoaD; uniform float uGanhoT, uAlto;
      void main() { vec4 t = texture2D(uTex, vU); float a = clamp((t.a - 0.5) / max(fwidth(t.a), 0.0001) + 0.5, 0.0, 1.0); if (a < 0.1) discard;
        vec3 c = t.r * t.r * uGanhoT * (vRoupa * t.g + vPele * t.b + mix(vec3(0.72), mix(vCalca, vCabelo, smoothstep(uAlto, uAlto + 0.02, vV)), step(0.052, vV)) * max(0.0, 1.0 - t.g - t.b)) * vLuz; float d = length(vP - cameraPosition);
        gl_FragColor = vec4(mix(c, uNevoa, uNevoaD.x * (1.0 - exp(-d * uNevoaD.y))), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 1;
  o.userData.total = p.count;
  if (tipo === 'toquio') { o.userData.luzes = bastoes(g, uni); o.add(o.userData.luzes); }
  return o;
}

/** Bastões de luz da torcida de Tóquio: balançam juntos, na cor do time de cada lado. */
function bastoes(base, uni) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('lugar', base.attributes.lugar); g.instanceCount = base.instanceCount;
  const o = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: uni, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    vertexShader: `attribute vec4 lugar; varying vec2 vQ; varying vec3 vC; uniform vec3 uMeio, uTime0, uTime1; uniform float uEsc, uT, uOla, uVao; uniform vec2 uAnimo;
      float h(float n) { return fract(sin(n) * 43758.5453); }
      void main() { vec3 c = lugar.xyz * uEsc + uMeio; float s = dot(floor(c * 7.0), vec3(1.31, 2.17, 0.73)), h1 = h(s + 9.1), h2 = h(s + 1.7), h3 = h(s + 3.1);
        float lado = smoothstep(-14.0, 14.0, c.z + (h1 - 0.5) * 26.0), an = mix(uAnimo.y, uAnimo.x, step(0.5, lado)), ola = uOla < -4.0 ? 0.0 : 1.0 - smoothstep(0.0, 0.32, abs(mod(atan(c.x, -c.z) - uOla + 3.14159, 6.28318) - 3.14159));
        vec3 dir = cameraPosition - c; dir.y = 0.0; float dist = length(dir); dir /= dist; vec3 lat = vec3(dir.z, 0.0, -dir.x);
        float a = sin(uT * (2.6 + 2.0 * an) + c.x * 0.10 + c.z * 0.10 + h2 * 0.9) * (0.45 + 0.35 * an), k = h3 < 0.62 && dist > uVao ? 1.0 : 0.0, l = 0.075 + dist * 0.0011;
        vec2 q = vec2(position.x * l, position.y * 0.85); q = vec2(q.x * cos(a) + q.y * sin(a), q.y * cos(a) - q.x * sin(a)); vec3 p = c + lat * (q.x + (h2 - 0.5) * 0.7) * k + vec3(0.0, 1.55 + ola * 0.35 + an * 0.15 + q.y * k, 0.0) + dir * 0.12;
        vQ = position.xy; vC = (h1 < 0.72 ? mix(vec3(1.0, 0.06, 0.32), vec3(0.03, 0.42, 1.0), step(0.5, lado)) : h1 < 0.82 ? vec3(0.2, 1.0, 0.5) : h1 < 0.91 ? vec3(1.0, 0.72, 0.12) : vec3(0.75, 0.8, 1.0)) * (0.85 + 0.9 * an + ola); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `varying vec2 vQ; varying vec3 vC; void main() { float a = (1.0 - vQ.x * vQ.x) * smoothstep(0.0, 0.12, vQ.y) * (1.0 - smoothstep(0.88, 1.0, vQ.y)); gl_FragColor = vec4(vC * a * 1.5, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  }));
  o.frustumCulled = false; o.renderOrder = 3; return o;
}
