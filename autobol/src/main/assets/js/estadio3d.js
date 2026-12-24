// Estádio em 3D: construção com luz pronta, chão com linhas e sombra dos carros, céu, placas, redes, placar e reflexos.
import * as THREE from './lib/three.module.min.js';
import { carregaGlb } from './glb.js';
import { GOL } from './dados.js';
import { VISUAL } from './visual.js';

const V3 = THREE.Vector3, C = c => new THREE.Color(c);
const carregador = new THREE.TextureLoader();

function textura(url, { repete = false, dados = false, aniso = 4 } = {}) {
  return new Promise((ok, erro) => carregador.load(url, t => {
    t.colorSpace = dados ? THREE.NoColorSpace : THREE.SRGBColorSpace;
    if (repete) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = aniso;
    ok(t);
  }, undefined, () => erro(new Error(url))));
}

const NEVOA = `
uniform vec3 uNevoa; uniform vec2 uNevoaD;
vec3 comNevoa(vec3 c, vec3 p) { float d = length(p - cameraPosition); return mix(c, uNevoa, uNevoaD.x * (1.0 - exp(-d * uNevoaD.y))); }`;
const FIM = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';

/* ------------------------------------------------------------------ construção parada */

function materialFixo(u) {
  return new THREE.ShaderMaterial({
    uniforms: u,
    vertexShader: `attribute vec4 cor, mat, det; varying vec3 vLuz, vP, vN; varying vec4 vMat, vDet; varying vec2 vU; uniform float uLuzMax, uUv;
      void main() { vLuz = cor.rgb * cor.rgb * uLuzMax; vMat = vec4(pow(mat.rgb, vec3(2.2)), mat.a); vDet = det; vU = uv * uUv; vN = normal;
        vec4 p = modelMatrix * vec4(position, 1.0); vP = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`,
    fragmentShader: `varying vec3 vLuz, vP, vN; varying vec4 vMat, vDet; varying vec2 vU; uniform sampler2D uDet; uniform float uDetEsc, uEmi; uniform samplerCube uAmb; uniform float uAmbF;
      ${NEVOA}
      void main() {
        vec3 g = texture2D(uDet, vU * uDetEsc).rgb - 0.5;
        float k = max(0.0, 1.0 + dot(g, vDet.rgb) * 2.6);
        vec3 c = vMat.rgb * (vLuz * k + vMat.a * uEmi);
        if (vDet.a > 0.01) {
          vec3 v = normalize(vP - cameraPosition), n = normalize(vN); float f = pow(1.0 - max(0.0, -dot(v, n)), 4.0);
          c += textureCube(uAmb, reflect(v, n)).rgb * (0.06 + 0.94 * f) * vDet.a * uAmbF;
        }
        gl_FragColor = vec4(comNevoa(c, vP), 1.0);${FIM}}`,
  });
}

function materialPlacas(u, brilho) {
  return new THREE.ShaderMaterial({
    uniforms: { ...u, uBri: { value: brilho } },
    vertexShader: `attribute vec4 cor; varying vec3 vLuz, vP; varying vec2 vU; uniform float uLuzMax;
      void main() { vLuz = cor.rgb * cor.rgb * uLuzMax; vU = vec2(uv.x, 1.0 - uv.y); vec4 p = modelMatrix * vec4(position, 1.0); vP = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`,
    fragmentShader: `varying vec3 vLuz, vP; varying vec2 vU; uniform sampler2D uPlacas; uniform float uBri;
      ${NEVOA}
      void main() { vec3 t = texture2D(uPlacas, vU).rgb; gl_FragColor = vec4(comNevoa(t * (vLuz + uBri), vP), 1.0);${FIM}}`,
  });
}

/* ------------------------------------------------------------------ céu */

const CEUS = {
  foto: `uniform sampler2D uFoto; uniform float uGira, uGanho; uniform vec3 uHor;
    vec3 ceu(vec3 d) { float t = (1.5707963 - asin(clamp(d.y, -1.0, 1.0))) / 3.1415927 / 0.56; float a = atan(d.z, d.x) / 6.2831853 + uGira;
      vec3 c = textureGrad(uFoto, vec2(a, 1.0 - clamp(t, 0.002, 0.985)), vec2(0.0006, 0.0), vec2(0.0, 0.001)).rgb;
      return mix(c * c * 0.6 + c * 0.75, uHor, smoothstep(0.02, -0.06, d.y)) * uGanho; }`,
  noite: `
    float estrela(vec3 d, float n, float corte) { vec3 p = d * n, g = floor(p); float h = fract(sin(dot(g, vec3(12.9, 78.2, 37.7))) * 43758.5), r = length(p - g - 0.5); return step(corte, h) * smoothstep(0.52, 0.12, r) * (0.35 + 0.65 * fract(h * 7919.0)); }
    float h1(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    float ruido(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + 1.0), f.x), f.y); }
    vec3 ceu(vec3 d) { float y = max(d.y, 0.0); vec2 q = d.xz / (y + 0.18) * 1.6 + uT * 0.006;
      float n = ruido(q) * 0.55 + ruido(q * 2.1 + 3.0) * 0.3 + ruido(q * 4.3) * 0.15;
      vec3 c = mix(vec3(0.20, 0.05, 0.20), vec3(0.008, 0.010, 0.042), pow(y, 0.42));
      c += vec3(0.30, 0.09, 0.27) * smoothstep(0.45, 0.85, n) * exp(-y * 3.0) * 0.5;
      c += estrela(d, 210.0, 0.9975) * smoothstep(0.15, 0.5, d.y) * 0.8;
      return c; }`,
  aurora: `
    float estrela(vec3 d, float n, float corte) { vec3 p = d * n, g = floor(p); float h = fract(sin(dot(g, vec3(12.9, 78.2, 37.7))) * 43758.5), r = length(p - g - 0.5); return step(corte, h) * smoothstep(0.52, 0.12, r) * (0.35 + 0.65 * fract(h * 7919.0)); }
    float h1(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    float ruido(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + 1.0), f.x), f.y); }
    vec3 ceu(vec3 d) { float y = max(d.y, 0.0);
      vec3 c = mix(vec3(0.17, 0.25, 0.38), vec3(0.030, 0.075, 0.19), smoothstep(0.0, 0.20, y)); c = mix(c, vec3(0.006, 0.014, 0.055), smoothstep(0.10, 0.70, y));
      c += vec3(0.62, 0.24, 0.22) * exp(-abs(d.y) * 15.0) * (0.22 + 0.65 * max(0.0, d.x * 0.8 - d.z * 0.6));
      c += estrela(d, 230.0, 0.9965) * smoothstep(0.14, 0.5, y) * 1.3;
      float a = atan(d.x, -d.z), s = 0.0; vec3 au = vec3(0.0);
      for (int i = 0; i < 3; i++) { float k = float(i), b = 0.15 + 0.12 * k + 0.07 * sin(a * (1.6 + k) + uT * 0.10 + k * 2.0) + 0.05 * ruido(vec2(a * 3.0 + k * 7.0, uT * 0.08));
        float h = (d.y - b) / (0.24 + 0.05 * k), r = ruido(vec2(a * 34.0 + k * 11.0 + uT * 0.25, k)) * 0.6 + ruido(vec2(a * 9.0 - uT * 0.12, k + 5.0)) * 0.7;
        float v = smoothstep(-0.05, 0.06, h) * exp(-max(h, 0.0) * 2.6) * r * step(h, 3.0); au += v * mix(vec3(0.10, 1.0, 0.55), vec3(0.62, 0.22, 0.95), clamp(h * 1.1, 0.0, 1.0)); }
      return c + au * 0.95; }`,
  lua: `uniform vec3 uSolD; uniform sampler2D uFoto;
    float estrela(vec3 d, float n, float corte) { vec3 p = d * n, g = floor(p); float h = fract(sin(dot(g, vec3(12.9, 78.2, 37.7))) * 43758.5), r = length(p - g - 0.5); return step(corte, h) * smoothstep(0.52, 0.12, r) * (0.35 + 0.65 * fract(h * 7919.0)); }
    vec3 ceu(vec3 d) { vec3 c = vec3(0.80, 0.88, 1.0) * (estrela(d, 260.0, 0.9930) * 1.1 + estrela(d.zxy, 120.0, 0.9975) * 2.6) + vec3(1.0, 0.82, 0.6) * estrela(d.yzx, 170.0, 0.9965) * 1.6;
      float v = dot(d, normalize(vec3(0.35, 0.55, -0.5))); c += vec3(0.10, 0.08, 0.13) * exp(-v * v * 14.0) * 0.6;
      float s = dot(d, uSolD); c += vec3(1.0, 0.95, 0.85) * (smoothstep(0.9990, 0.9994, s) * 12.0 + pow(max(s, 0.0), 600.0) * 1.5);
      // a Terra nascendo atrás do gol do fundo
      const vec3 E = vec3(-0.2045, 0.1880, -0.9606), DX = vec3(0.9781, 0.0, -0.2082), DY = vec3(0.0391, 0.9822, 0.1839); const float raio = 0.098;
      if (dot(d, E) > 0.95) { vec2 q = vec2(dot(d, DX), dot(d, DY)) / raio; float r = length(q), z = sqrt(max(0.0, 1.0 - r * r)); vec3 L = normalize(vec3(0.62, 0.34, 0.66)); float nl = dot(vec3(q, z), L);
        float w = fwidth(r), disco = 1.0 - smoothstep(1.0 - w, 1.0 + w, r); vec3 t = textureGrad(uFoto, q * 0.5 + 0.5, dFdx(q) * 0.5, dFdy(q) * 0.5).rgb; t = t * t * 1.5 * smoothstep(-0.08, 0.55, nl) + vec3(0.12, 0.30, 0.85) * pow(1.0 - z, 3.0) * smoothstep(-0.1, 0.5, nl) * 0.9;
        float aro = exp(-max(r - 1.0, 0.0) * 13.0) * (0.12 + 0.88 * smoothstep(-0.3, 0.7, dot(q / max(r, 0.001), L.xy))); c = mix(c * (1.0 - aro) + vec3(0.10, 0.32, 1.0) * aro * 0.75, t, disco); }
      return c; }`,
};

function criaCeu(vis, u, foto) {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false,
    uniforms: { uT: u.uT, uFoto: { value: foto }, uGira: { value: vis.ceu.gira || 0 }, uGanho: { value: vis.ceu.ganho || 1 }, uHor: { value: C(vis.ceu.horizonte || '#888') }, uSolD: u.uSolD },
    vertexShader: 'varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 vD; uniform float uT; ${CEUS[vis.ceu.tipo]} void main() { gl_FragColor = vec4(ceu(normalize(vD)), 1.0);${FIM}}`,
  });
  const s = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), m);
  s.frustumCulled = false; s.renderOrder = -10;
  return s;
}

/* ------------------------------------------------------------------ chão */

function materialChao(est, vis, u, mapa) {
  const v = vis.chao, luz = new THREE.DataTexture(mapa.dados, mapa.w, mapa.h, THREE.RGBAFormat);
  luz.magFilter = luz.minFilter = THREE.LinearFilter; luz.needsUpdate = true;
  const uni = THREE.UniformsUtils.merge([THREE.UniformsLib.lights, {}]);
  Object.assign(uni, u, {
    uLuz: { value: luz }, uMapa: { value: new THREE.Vector4(mapa.x0, mapa.z0, 1 / (-2 * mapa.x0), 1 / (-2 * mapa.z0)) },
    uCorA: { value: C(v.a) }, uCorB: { value: C(v.b) }, uEsc: { value: 1 / v.escala }, uRel: { value: v.relevo },
    uLinha: { value: C(v.linha) }, uLinhaF: { value: v.forca }, uCampo: { value: new THREE.Vector4(est.W, est.L, est.rc, GOL.gw) },
    uTime0: u.uTime0, uTime1: u.uTime1, uRefl: { value: v.reflexo || 0 },
  });
  return new THREE.ShaderMaterial({
    uniforms: uni, lights: true, defines: { ['PISO_' + vis.id.toUpperCase()]: 1, ...(v.reflexo ? { REFLEXO: 1 } : {}) },
    vertexShader: `varying vec3 vP;
      #include <common>
      #include <shadowmap_pars_vertex>
      void main() { vec3 objectNormal = vec3(0.0, 1.0, 0.0), transformedNormal = normalMatrix * objectNormal; vec4 worldPosition = modelMatrix * vec4(position, 1.0); vP = worldPosition.xyz;
        #include <shadowmap_vertex>
        gl_Position = projectionMatrix * viewMatrix * worldPosition; }`,
    fragmentShader: `varying vec3 vP;
      #include <common>
      #include <packing>
      #include <lights_pars_begin>
      #include <shadowmap_pars_fragment>
      uniform sampler2D uPiso, uLuz; uniform vec4 uMapa, uCampo; uniform vec3 uCorA, uCorB, uLinha, uSolC, uSolD, uTime0, uTime1; uniform float uEsc, uRel, uLinhaF, uLuzMax, uT, uRefl; uniform samplerCube uAmb;
      ${NEVOA}
      float traco(float d, float l) { float w = max(fwidth(d), 0.004); return 1.0 - smoothstep(l - w, l + w, abs(d)); }
      float caixaA(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
      // distância até a linha mais próxima do campo
      float linhas(vec2 p) {
        vec2 a = abs(p); float L = uCampo.y - 0.35, d = abs(caixaA(p, vec2(uCampo.x - 1.5, uCampo.y - 0.35), max(uCampo.z - 1.5, 1.0)));
        d = min(d, max(a.y, caixaA(p, uCampo.xy - 1.5, uCampo.z - 1.5)));
        d = min(d, abs(length(p) - 9.0)); d = min(d, max(0.0, length(p) - 0.42));
        d = min(d, max(abs(caixaA(vec2(p.x, a.y - L), vec2(16.5, 14.0), 0.0)), a.y - L)); d = min(d, max(abs(caixaA(vec2(p.x, a.y - L), vec2(10.4, 5.6), 0.0)), a.y - L));
        vec2 m = vec2(p.x, a.y - (L - 10.6)); d = min(d, max(0.0, length(m) - 0.3)); d = min(d, max(abs(length(m) - 7.6), a.y - (L - 14.0)));
        return d; }
      vec3 reflete(vec3 p, vec3 r) { vec3 mx = vec3(uCampo.x + 9.0, 24.0, uCampo.y + 9.0), t = (sign(r) * mx - p) / r; float k = min(min(t.x, t.y), t.z); return p + r * k - vec3(0.0, 2.2, 0.0); }
      void main() {
        vec2 p = vP.xz; vec3 v = normalize(vP - cameraPosition); float dist = length(vP - cameraPosition);
        vec3 a = texture2D(uPiso, p * uEsc).rgb, b = texture2D(uPiso, vec2(p.y, -p.x) * uEsc * 0.23 + 0.37).rgb;
        vec2 r = (a.rg - 0.5) + (b.rg - 0.5) * 0.6; float lum = a.b * 0.62 + b.b * 0.38;
        vec4 lz = texture2D(uLuz, (p - uMapa.xy) * uMapa.zw); vec3 ind = lz.rgb * lz.rgb * uLuzMax;
        float ld = linhas(p), li = 1.0 - smoothstep(0.16 - fwidth(ld), 0.16 + fwidth(ld), ld), bri = 0.0, gloss = 0.0; vec3 cor, emi = vec3(0.0);
        float dentro = smoothstep(uCampo.y, uCampo.y + 0.3, abs(p.y));
        vec3 meta = p.y < 0.0 ? uTime1 : uTime0;
        #include <piso>
        vec3 n = normalize(vec3(r.x * uRel, 1.0, r.y * uRel));
        float sombra = 1.0;
        #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
          sombra = getShadow(directionalShadowMap[0], directionalLightShadows[0].shadowMapSize, directionalLightShadows[0].shadowIntensity, directionalLightShadows[0].shadowBias, directionalLightShadows[0].shadowRadius, vDirectionalShadowCoord[0]);
        #endif
        float sol = max(dot(n, uSolD), 0.0) * lz.a * sombra;
        vec3 c = cor * (ind * (0.82 + 0.18 * sombra) + uSolC * sol) + emi;
        if (bri > 0.0) { vec3 h = normalize(uSolD - v); c += uSolC * lz.a * sombra * pow(max(dot(n, h), 0.0), 60.0) * bri; }
        #ifdef REFLEXO
          vec3 rr = reflect(v, normalize(vec3(r.x * uRel * gloss, 1.0, r.y * uRel * gloss))); float f = 0.05 + 0.95 * pow(1.0 - max(0.0, -v.y), 5.0);
          c += textureCube(uAmb, reflete(vP, rr)).rgb * f * uRefl * (1.0 - li * 0.5);
        #endif
        c *= mix(1.0, 0.55, dentro); c += meta * meta * dentro * 0.25;
        gl_FragColor = vec4(comNevoa(c, vP), 1.0);${FIM}}`.replace('#include <piso>', vis.chao.glsl),
  });
}

/* ------------------------------------------------------------------ gols */

/** Rede do gol: malha com fios desenhados no fragmento; balança quando a bola bate. */
function criaRede(est, u, lado, corFio) {
  const { gw, gh, gd } = GOL, geos = [], P = (nx, ny, f) => {
    const g = new THREE.PlaneGeometry(1, 1, nx, ny), p = g.attributes.position, q = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { const r = f(q.getX(i), q.getY(i)); p.setXYZ(i, r[0], r[1], r[2]); q.setXY(i, r[3], r[4]); }
    return g;
  };
  const folga = 0.0, fundo = gd - folga;
  geos.push(P(26, 10, (a, b) => [-gw + 2 * gw * a, gh * b, -fundo, 2 * gw * a, gh * b]));          // fundo
  geos.push(P(26, 8, (a, b) => [-gw + 2 * gw * a, gh, -fundo * b, 2 * gw * a, gh + fundo * b]));      // teto
  for (const s of [-1, 1]) geos.push(P(8, 10, (a, b) => [s * gw, gh * b, -fundo * a, fundo * a, gh * b])); // lados
  const n = geos.reduce((k, g) => k + g.attributes.position.count, 0), pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), solto = new Float32Array(n), idx = [];
  let o = 0;
  for (const g of geos) {
    pos.set(g.attributes.position.array, o * 3); uv.set(g.attributes.uv.array, o * 2);
    for (const i of g.index.array) idx.push(i + o);
    o += g.attributes.position.count;
  }
  for (let i = 0; i < n; i++) { const x = pos[i * 3], y = pos[i * 3 + 1], z = -pos[i * 3 + 2]; solto[i] = Math.min(1, z / 1.2) * Math.min(1, (gw + 0.001 - Math.abs(x)) / 1.6 + Math.min(1, (gd - z) / 1.6)) * Math.min(1, y / 1.0); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setAttribute('solto', new THREE.BufferAttribute(solto, 1)); geo.setIndex(idx);
  const uni = { ...u, uFio: { value: C(corFio) }, uBate: { value: new THREE.Vector4(0, 2, -3, 0) }, uTempo: { value: 9 } };
  const m = new THREE.ShaderMaterial({
    uniforms: uni, transparent: true, side: THREE.DoubleSide, depthWrite: false,
    vertexShader: `attribute float solto; varying vec2 vU; varying vec3 vP; uniform vec4 uBate; uniform float uTempo, uT;
      void main() { vU = uv; vec3 p = position; float d = length(p - uBate.xyz), f = exp(-d * d * 0.10) * uBate.w * exp(-uTempo * 2.2) * cos(uTempo * 9.0 - d * 0.7);
        p += normalize(p - vec3(0.0, 1.6, 1.0)) * f * solto; p += vec3(0.0, 0.0, 0.05) * sin(uT * 1.3 + p.x * 0.8 + p.y) * solto; p.y -= solto * 0.10;
        vec4 w = modelMatrix * vec4(p, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying vec2 vU; varying vec3 vP; uniform vec3 uFio;
      ${NEVOA}
      float fio(float x) { float w = fwidth(x) * 0.75, d = abs(fract(x) - 0.5); float t = 0.075; return clamp(smoothstep(0.5 - t - w, 0.5 - t + w, d), 0.0, 1.0) * min(1.0, 0.35 / max(w, 0.35) * 1.6); }
      void main() { vec2 q = vec2(vU.x + vU.y, vU.x - vU.y) * 1.35; float a = max(fio(q.x), fio(q.y)); gl_FragColor = vec4(comNevoa(uFio, vP), a * 0.62);${FIM}}`,
  });
  const r = new THREE.Mesh(geo, m);
  r.position.z = lado * est.L; if (lado > 0) r.rotation.y = Math.PI;
  r.renderOrder = 4; r.frustumCulled = false;
  return r;
}

/** Traves: tubos redondos com o travessão, na cor do time que defende. */
function criaTraves(est, cor) {
  const { gw, gh, gd, rp } = GOL, g = new THREE.Group(), geos = [];
  const tubo = (a, b, r) => {
    const v = new V3().subVectors(b, a), c = new THREE.CylinderGeometry(r, r, v.length() , 16, 1);
    c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), v.clone().normalize())); c.translate(...a.clone().add(b).multiplyScalar(0.5).toArray());
    return c;
  };
  for (const lado of [-1, 1]) {
    const z = lado * est.L, X = gw + rp, Y = gh + rp;
    geos.push([lado, tubo(new V3(-X, 0, z), new V3(-X, Y, z), rp)], [lado, tubo(new V3(X, 0, z), new V3(X, Y, z), rp)], [lado, tubo(new V3(-X - rp, Y, z), new V3(X + rp, Y, z), rp)]);
    for (const s of [-1, 1]) geos.push([lado, tubo(new V3(s * X, Y, z), new V3(s * X, Y - 0.1, z + lado * gd), 0.09)], [lado, tubo(new V3(s * X, Y - 0.1, z + lado * gd), new V3(s * X, 0, z + lado * gd), 0.09)]);
    geos.push([lado, tubo(new V3(-X, Y - 0.1, z + lado * gd), new V3(X, Y - 0.1, z + lado * gd), 0.09)]);
  }
  const mats = [-1, 1].map(l => new THREE.MeshStandardMaterial({ color: '#f4f4f2', roughness: 0.28, metalness: 0, emissive: C(cor[l < 0 ? 1 : 0]), emissiveIntensity: 0.22 }));
  for (const l of [-1, 1]) {
    const ms = geos.filter(q => q[0] === l).map(q => q[1]), n = ms.reduce((k, q) => k + q.attributes.position.count, 0), p = new Float32Array(n * 3), nn = new Float32Array(n * 3), idx = [];
    let o = 0;
    for (const q of ms) { p.set(q.attributes.position.array, o * 3); nn.set(q.attributes.normal.array, o * 3); for (const i of q.index.array) idx.push(i + o); o += q.attributes.position.count; }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(p, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nn, 3)); geo.setIndex(idx);
    const m = new THREE.Mesh(geo, mats[l < 0 ? 0 : 1]); m.castShadow = true; g.add(m);
  }
  g.userData.mats = mats;
  return g;
}

/* ------------------------------------------------------------------ placar */

function criaPlacar(vis, lugares) {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 204;
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: true, color: new THREE.Color().setScalar(vis.placar.luz || 1) }), g = new THREE.Group();
  for (const l of lugares) { const m = new THREE.Mesh(new THREE.PlaneGeometry(l.larg, l.alt), mat); m.position.set(l.x, l.y, l.z); m.rotation.y = l.giro; g.add(m); }
  let antes = '';
  g.userData.mostra = dados => { const k = JSON.stringify(dados); if (k === antes) return; antes = k; vis.placar.desenha(cv.getContext('2d'), cv.width, cv.height, dados); tex.needsUpdate = true; };
  return g;
}

/* ------------------------------------------------------------------ montagem */

export async function carregaEstadio(est, renderer, { cores = ['#1559e8', '#e5281c'], avanca = () => {} } = {}) {
  const vis = VISUAL[est.id], id = est.id, cena = new THREE.Scene();
  let feitos = 0; const conta = p => p.then(r => { avanca(++feitos / 5); return r; });
  const [glb, det, piso, placas, foto] = await Promise.all([
    conta(carregaGlb(`modelos/estadio_${id}.glb`)), conta(textura(`tex/det_${id}.jpg`, { repete: true, dados: true })),
    conta(textura(`tex/piso_${id}.jpg`, { repete: true, dados: true, aniso: 8 })), conta(textura(`tex/placas_${id}.jpg`, { aniso: 8 })),
    conta(vis.ceu.tipo === 'foto' || vis.ceu.tipo === 'lua' ? textura(`tex/ceu_${id}.jpg`) : Promise.resolve(null))]);
  if (foto) foto.wrapS = THREE.RepeatWrapping;
  const ex = glb.extras, solD = new V3(...(ex.sol ? ex.sol.dir : [0.2, 1, 0.3])).normalize(), solC = ex.sol ? new THREE.Color(...ex.sol.cor) : new THREE.Color(0, 0, 0);
  const cubo = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const preto = new THREE.CubeTexture(Array(6).fill(Object.assign(document.createElement('canvas'), { width: 1, height: 1 }))); preto.needsUpdate = true;
  const u = {
    uT: { value: 0 }, uLuzMax: { value: ex.luz_max }, uUv: { value: ex.uv }, uDet: { value: det }, uDetEsc: { value: vis.detEscala || 0.25 }, uEmi: { value: vis.emissao || 2 },
    uAmb: { value: preto }, uAmbF: { value: 1 }, uNevoa: { value: C(vis.nevoa.cor) }, uNevoaD: { value: new THREE.Vector2(vis.nevoa.max, vis.nevoa.dens) },
    uPlacas: { value: placas }, uPiso: { value: piso }, uSolD: { value: solD }, uSolC: { value: new V3(solC.r, solC.g, solC.b) },
    uTime0: { value: C(cores[0]) }, uTime1: { value: C(cores[1]) },
  };
  const poe = (nome, mat) => { const p = glb.pecas[nome]; if (!p) return null; const m = new THREE.Mesh(p.geo, mat); m.position.copy(p.pos); m.scale.setScalar(p.esc); m.matrixAutoUpdate = false; m.updateMatrix(); cena.add(m); return m; };
  const mf = materialFixo(u); poe('fixo', mf); poe('longe', mf); poe('placas', materialPlacas(u, vis.placasLuz || 0));
  const ceu = criaCeu(vis, u, foto); cena.add(ceu);
  const lc = glb.pecas.luz_chao, a = lc.geo.attributes.cor, mapa = { dados: a.array, ...lc.extras };
  const chao = new THREE.Mesh(new THREE.PlaneGeometry(-2 * mapa.x0, -2 * mapa.z0).rotateX(-Math.PI / 2), materialChao(est, vis, u, mapa));
  chao.receiveShadow = true; cena.add(chao);
  // sol dos carros, com sombra só em volta do lance
  const sol = new THREE.DirectionalLight(0xffffff, 1);
  sol.color.copy(solC).multiplyScalar(1 / Math.max(solC.r, solC.g, solC.b, 1e-3)); sol.intensity = Math.max(solC.r, solC.g, solC.b) * Math.PI;
  sol.castShadow = true; sol.shadow.mapSize.set(1536, 1536); sol.shadow.bias = -0.0006; sol.shadow.normalBias = 0.03; sol.shadow.radius = 2.2;
  Object.assign(sol.shadow.camera, { near: 1, far: 160 }); cena.add(sol, sol.target);
  // reflexos: fotografa o estádio pronto uma vez
  renderer.shadowMap.needsUpdate = true;
  const cc = new THREE.CubeCamera(0.3, 900, cubo); cc.position.set(0, 2.2, 0); cc.update(renderer, cena);
  const pm = new THREE.PMREMGenerator(renderer), env = pm.fromCubemap(cubo.texture); pm.dispose();
  u.uAmb.value = cubo.texture;
  cena.environment = env.texture; cena.environmentIntensity = vis.ambiente || 1;
  const traves = criaTraves(est, cores), redes = [-1, 1].map(l => criaRede(est, u, l, vis.rede || '#ffffff'));
  cena.add(traves, ...redes);
  const placar = criaPlacar(vis, ex.placar || []); cena.add(placar);

  const eixoX = new V3(), eixoY = new V3(), alvo = new V3(); let meia = 0;
  return {
    id, est, vis, cena, u, glb, sol, solD, chao, ceu, redes, traves, placar: placar.userData.mostra, tochas: ex.tochas || [],
    /** Quanto de sol chega num ponto do chão (0 a 1) e a luz do ambiente ali. */
    luzEm(x, z, r) {
      const i = Math.min(mapa.w - 1, Math.max(0, Math.round((x - mapa.x0) / (-2 * mapa.x0) * (mapa.w - 1)))), j = Math.min(mapa.h - 1, Math.max(0, Math.round((z - mapa.z0) / (-2 * mapa.z0) * (mapa.h - 1))));
      const k = (j * mapa.w + i) * 4, d = mapa.dados; r.sol = d[k + 3] / 255; r.luz = (d[k] + d[k + 1] + d[k + 2]) / 765; return r;
    },
    /** Sombra em volta do ponto (x, z), presa na grade do mapa para não tremer. */
    foca(x, z, raio) {
      const c = sol.shadow.camera; if (raio !== meia) { meia = raio; Object.assign(c, { left: -raio, right: raio, top: raio, bottom: -raio }); c.updateProjectionMatrix(); }
      const passo = 2 * raio / sol.shadow.mapSize.x; eixoX.set(solD.z, 0, -solD.x).normalize(); eixoY.crossVectors(solD, eixoX);
      alvo.set(x, 0, z); const px = Math.round(alvo.dot(eixoX) / passo) * passo, py = Math.round(alvo.dot(eixoY) / passo) * passo, pz = alvo.dot(solD);
      alvo.copy(eixoX).multiplyScalar(px).addScaledVector(eixoY, py).addScaledVector(solD, pz); sol.target.position.copy(alvo); sol.position.copy(alvo).addScaledVector(solD, 80);
    },
    bateRede(lado, x, y, z, f) { const r = redes[lado < 0 ? 0 : 1], q = r.material.uniforms; q.uBate.value.set(lado < 0 ? x : -x, y, -(Math.abs(z) - est.L), f); q.uTempo.value = 0; },
    atualiza(dt) { u.uT.value += dt; for (const r of redes) r.material.uniforms.uTempo.value += dt; },
    descarta() { cena.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.dispose()); }); [det, piso, placas, foto, cubo, env].forEach(t => t && t.dispose()); sol.shadow.map && sol.shadow.map.dispose(); },
  };
}
