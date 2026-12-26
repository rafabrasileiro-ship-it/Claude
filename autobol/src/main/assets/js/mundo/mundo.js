// O mundo aberto montado: ilha, estradas, cidades, plantas, mar, céu e a hora do dia. Devolve um cenário que o motor desenha igual a um estádio.
import * as THREE from '../lib/three.module.min.js';
import { Sombra } from '../sombra.js';
import { pacote } from './pacote.js';
import { Chao, LADO, MEIO } from './chao.js';
import { AR, FIM, Visao, imagem, pontos, textura } from './comum.js';
import { Terreno } from './terreno.js';
import { Pistas } from './pistas.js';
import { Cidades, camadas } from './cidades.js';
import { Verde } from './verde.js';
import { Objetos } from './objetos.js';
import { Espelho } from './espelho.js';

export const CIDADES = ['lucera', 'vecchia', 'portino', 'castelletto', 'fastello', 'villapace', 'conca', 'campo'];
const V3 = (x, y, z) => new THREE.Vector3(x, y, z), SOL = V3(-0.55, 0.62, 0.56).normalize();
/** sol, céu e lampiões: cor vezes força. ar: névoa longe do sol e perto dele. */
export const HORAS = {
  dia: { nome: 'Dia', foto: 'dia', ganho: 1.15, sol: [2.30, 1.98, 1.52], ceu: [0.42, 0.53, 0.72], lamp: [0, 0, 0], arA: [0.50, 0.66, 0.88], arB: [0.95, 0.90, 0.80], ar: 0.00023, noite: 0, exposicao: 0.86, ambiente: 1.0, agua: [0.020, 0.150, 0.215], disco: 1 },
  tarde: { nome: 'Fim de tarde', foto: 'tarde', ganho: 0.95, sol: [2.85, 1.48, 0.64], ceu: [0.42, 0.41, 0.56], lamp: [1.3, 0.72, 0.30], arA: [0.50, 0.50, 0.62], arB: [1.45, 0.80, 0.36], ar: 0.00030, noite: 0.42, exposicao: 0.92, ambiente: 0.95, agua: [0.030, 0.095, 0.140], disco: 0 },
  noite: { nome: 'Noite', foto: 'noite', ganho: 0.75, sol: [0.155, 0.205, 0.33], ceu: [0.040, 0.058, 0.112], lamp: [4.6, 2.5, 0.95], arA: [0.018, 0.027, 0.056], arB: [0.045, 0.060, 0.100], ar: 0.00026, noite: 1, exposicao: 1.35, ambiente: 2.4, agua: [0.004, 0.012, 0.026], disco: 2 },
};
/** Raio do tronco de cada árvore de TIPOS (verde.js); arbusto deixa passar. */
const TRONCO = [0.26, 0.28, 0.27, 0.36, 0.24, 0.21, 0];
/** A praça de Lucera: de lá sai a foto que dá a luz geral dos carros. */
const PRACA = [96, 62];
/** Pouca memória: metade do lado nas texturas grandes. */
export const modesto = () => (navigator.deviceMemory || 8) <= 3;

const CEU = `uniform sampler2D uCeu; uniform float uGira, uGanho, uDisco;
vec3 ceu(vec3 d) { float v = acos(clamp(d.y, -1.0, 1.0)) / 3.14159265 / 0.55, a = atan(d.z, d.x) / 6.2831853 + uGira; vec3 c = textureLod(uCeu, vec2(a, clamp(v, 0.003, 0.985)), 0.0).rgb; return (c * c * 0.75 + c * 0.55) * uGanho; }`;

function criaCeu(u, tex) {
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthFunc: THREE.LessEqualDepth, uniforms: { ...u, uCeu: tex },
    vertexShader: 'varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 vD; ${AR} ${CEU} void main() { vec3 d = normalize(vD), c = ceu(d); float s = max(dot(d, uSolD), 0.0), q = s * s * s; c = mix(c, mix(uNevA, uNevB, q), smoothstep(0.10, -0.004, d.y) * 0.92);
      if (uDisco > 0.5 && uDisco < 1.5) c += vec3(1.0, 0.93, 0.80) * (smoothstep(0.99955, 0.99985, s) * 14.0 + pow(s, 900.0) * 1.6 + pow(s, 60.0) * 0.16); else if (uDisco > 1.5) c += vec3(0.75, 0.84, 1.0) * (smoothstep(0.99982, 0.99990, s) * 1.6 + pow(s, 1400.0) * 0.35 + pow(s, 70.0) * 0.035); gl_FragColor = vec4(c, 1.0);${FIM}}` });
  const s = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 24), m); s.frustumCulled = false; s.matrixAutoUpdate = false; s.renderOrder = 2; return s;
}

function criaAgua(u, tex, rio, chao) {
  const mat = eRio => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...u, uAguaT: { value: tex.agua }, uFundo: { value: tex.fundo }, uAlt: { value: tex.altura } }, defines: eRio ? { RIO: 1 } : {},
    vertexShader: 'varying vec3 vP; attribute vec2 fluxo; varying vec2 vF; void main() { vP = position; vF = fluxo; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: `precision highp sampler2D; varying vec3 vP; varying vec2 vF; uniform sampler2D uAguaT, uFundo, uAlt; uniform samplerCube uAmb; uniform float uAmbF, uT; uniform vec3 uAguaC; ${AR}
      void main() { vec3 v = vP - cameraPosition; float L = length(v); v /= L; vec2 uv = (vP.xz + 1600.0) / 3200.0; float dentro = step(abs(vP.x), 1598.0) * step(abs(vP.z), 1598.0);
        #ifdef RIO
          vec2 g = clamp((vP.xz + 1600.0) / 3.125, 0.0, 1023.9); ivec2 i = ivec2(g); vec2 f = fract(g); float h = mix(mix(texelFetch(uAlt, i, 0).r, texelFetch(uAlt, i + ivec2(1, 0), 0).r, f.x), mix(texelFetch(uAlt, i + ivec2(0, 1), 0).r, texelFetch(uAlt, i + 1, 0).r, f.x), f.y), prof = vP.y - h; vec2 corre = vF * uT * 0.05;
        #else
          float prof = mix(12.0, texture2D(uFundo, uv).r * 13.0 - 1.0, dentro); vec2 corre = vec2(0.0);
        #endif
        if (prof < -0.4) discard; vec4 a = texture2D(uAguaT, vP.xz * 0.083 + uT * vec2(0.016, 0.011) - corre), b = texture2D(uAguaT, vP.zx * 0.021 + uT * vec2(-0.006, 0.008) - corre * 0.25); vec2 s = (a.rg - 0.5) * 0.9 + (b.rg - 0.5) * 1.1; s *= 0.30 / (1.0 + L * 0.0022);
        vec3 n = normalize(vec3(s.x, 1.0, s.y)), r = reflect(v, n); r.y = abs(r.y) + 0.02; float fr = 0.025 + 0.975 * pow(1.0 - max(dot(-v, n), 0.0), 5.0); fr = min(fr, 0.80);
        vec3 raso = vec3(0.10, 0.52, 0.50), luz = uSolC * 0.62 + uCeuC * 0.8, fundo = mix(raso * luz * 0.36, uAguaC * luz * 0.55, smoothstep(0.0, 7.0, prof)), c = mix(fundo, textureCube(uAmb, normalize(r)).rgb * uAmbF, fr);
        vec3 hv = normalize(uSolD - v); c += uSolC * pow(max(dot(n, hv), 0.0), 380.0) * 2.4; float al = mix(smoothstep(-0.05, 2.6, prof) * 0.86 + 0.10, 1.0, fr);
        #ifndef RIO
          float onda = sin(uT * 0.9 + prof * 5.0 + b.b * 6.0) * 0.5 + 0.5, esp = smoothstep(1.0, 0.05, prof) * smoothstep(0.35, 0.75, a.b * 0.6 + b.b * 0.5 + onda * 0.35); c = mix(c, vec3(0.86, 0.92, 0.94) * (uSolC * 0.42 + uCeuC * 0.9), esp * 0.85); al = max(al, esp * 0.9);
        #endif
        al *= smoothstep(-0.12, 0.10, prof); gl_FragColor = vec4(comAr(c, vP), al);${FIM}}` });
  const g = new THREE.Group(); g.matrixAutoUpdate = false; const R = 9000, c = [-R, -3200], mar = new THREE.BufferGeometry(), mp = [], mi = [];
  for (let q = -1600; q <= 1600; q += 160) c.push(q); c.push(3200, R); const nc = c.length;      // em ladrilhos: num triângulo de quilômetros a profundidade perde precisão e a água cobre os barcos
  for (let i = 0; i < nc; i++) for (let j = 0; j < nc; j++) { mp.push(c[j], 0, c[i]); if (i && j) { const k = i * nc + j; mi.push(k - nc - 1, k - 1, k - nc, k - nc, k - 1, k); } }
  mar.setAttribute('position', new THREE.BufferAttribute(new Float32Array(mp), 3)); mar.setAttribute('fluxo', new THREE.BufferAttribute(new Float32Array(nc * nc * 2), 2)); mar.setIndex(mi);
  const a = new THREE.Mesh(mar, mat(false)); a.frustumCulled = false; a.matrixAutoUpdate = false; a.renderOrder = -1; g.add(a);      // antes das pistas: nas pontes o asfalto cobre a água
  if (rio && rio.length > 1) {
    const p = [], f = [], ix = []; rio.forEach(([x, z, y, l], i) => { const q = rio[Math.max(0, i - 1)], w = rio[Math.min(rio.length - 1, i + 1)], tx = w[0] - q[0], tz = w[1] - q[1], d = Math.hypot(tx, tz) || 1, m = l * 0.8 + 3.5; for (const s of [-1, 1]) { p.push(x - tz / d * m * s, Math.max(y, 0.02), z + tx / d * m * s); f.push(tx / d, tz / d); } if (i) { const k = i * 2; ix.push(k - 2, k, k - 1, k - 1, k, k + 1); } });
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); geo.setAttribute('fluxo', new THREE.BufferAttribute(new Float32Array(f), 2)); geo.setIndex(ix); const m = mat(true); m.side = THREE.DoubleSide; const o = new THREE.Mesh(geo, m); o.matrixAutoUpdate = false; o.renderOrder = -0.9; g.add(o);
  }
  return g;
}

/** Onde o capim não nasce: pistas, ruas, calçadas e praças. */
function criaVeto(chao) {
  const n = 2048, k = n / LADO, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d', { willReadFrequently: true }); g.fillRect(0, 0, n, n); g.strokeStyle = g.fillStyle = '#fff'; g.lineJoin = g.lineCap = 'round';
  for (const e of chao.E) { g.lineWidth = (e.hw * 2 + (e.cidade ? 3.4 : 1.4)) * k; g.beginPath(); for (let i = 0; i < e.q; i++) g.lineTo((chao.P[(e.o + i) * 2] + MEIO) * k, (chao.P[(e.o + i) * 2 + 1] + MEIO) * k); if (e.fecha) g.closePath(); g.stroke(); }
  for (const q of chao.C) for (let i = 0; i < q.h; i += 3) for (let j = 0; j < q.w; j += 3) if (q.piso[i * q.w + j]) g.fillRect((q.x0 + j * q.d + MEIO) * k - 0.6, (q.z0 + i * q.d + MEIO) * k - 0.6, 2.2, 2.2);
  for (const s of chao.S) { if (s[4] < 1.5 || s[5] < 1.5) continue; g.setTransform(s[2] * k, s[3] * k, -s[3] * k, s[2] * k, (s[0] + MEIO) * k, (s[1] + MEIO) * k); g.fillRect(-s[4] - 0.4, -s[5] - 0.4, s[4] * 2 + 0.8, s[5] * 2 + 0.8); } g.setTransform(1, 0, 0, 1, 0, 0);
  const d = g.getImageData(0, 0, n, n).data, r = new Uint8Array(n * n); for (let i = 0; i < r.length; i++) r[i] = d[i * 4]; return r;
}
const mapaR = (d, n, linear = true) => { const t = new THREE.DataTexture(d, n, n, THREE.RedFormat, THREE.UnsignedByteType); t.unpackAlignment = 1; t.magFilter = t.minFilter = linear ? THREE.LinearFilter : THREE.NearestFilter; t.needsUpdate = true; return t; };

export async function carregaMundo(renderer, { hora = 'dia', avanca = () => {}, aniso = 4 } = {}) {
  const pouco = modesto(), T = 'tex/', M = 'mundo/'; let feitos = 0; const total = 28, conta = p => p.then(r => { avanca(Math.min(1, ++feitos / total)); return r; }), tx = (n, o) => conta(textura(n, o));
  const [relevo, estradas, verdeP, lugares, chaoT, luzTerra, luzChao, luzParede, mistura, murosI, detalhe, pistasT, agua, fachadas, folhas, arvores, casca, aereo, pedra, imgLuz, ...cids] = await Promise.all([
    conta(pacote(M + 'relevo.json')), conta(pacote(M + 'estradas.json')), conta(pacote(M + 'verde.json')), conta(fetch(M + 'lugares.json').then(r => r.json())),
    tx(M + 'chao.webp', { aniso, reduz: pouco }), tx(M + 'luz_terra.webp', { dados: true, reduz: pouco }), tx(M + 'luz_chao.webp', { dados: true, mips: false }), tx(M + 'luz_parede.webp', { dados: true, mips: false }), tx(M + 'mistura.webp', { dados: true }), conta(Promise.all([imagem(T + 'muros.webp'), imagem(T + 'muros_alt.webp')])),
    tx(T + 'chao_det.webp', { dados: true, repete: true, aniso }), tx(T + 'pistas.webp', { repete: true, aniso: 8, reduz: pouco }), tx(T + 'agua.webp', { dados: true, repete: true }), tx(T + 'fachadas.webp', { aniso }), tx(T + 'folhas.webp', {}), tx(T + 'arvores.webp', { dados: true, reduz: pouco }), tx(T + 'casca.webp', { dados: true, repete: true }), tx(T + 'aereo.webp', { repete: true, aniso }), tx(T + 'pedras.webp', { dados: true, reduz: pouco }), conta(imagem(M + 'luz_terra.webp')), ...CIDADES.map(n => conta(pacote(`${M}cidade_${n}.json`)))]);
  const pac = {}; CIDADES.forEach((n, i) => { pac[n] = cids[i]; }); const chao = new Chao({ relevo, estradas, cidades: pac, lugares });
  { const d = pontos(mistura.image, 512, 512), a = new Uint8Array(512 * 512 * 3); for (let i = 0; i < 512 * 512; i++) { a[i * 3] = d[i * 4]; a[i * 3 + 1] = d[i * 4 + 1]; a[i * 3 + 2] = d[i * 4 + 2]; } chao.mistura = { a, lado: 512, c: 3 }; }
  const NL = 1024, luzCpu = new Uint8Array(NL * NL * 3); { const d = pontos(imgLuz, NL, NL); for (let i = 0; i < NL * NL; i++) { luzCpu[i * 3] = d[i * 4]; luzCpu[i * 3 + 1] = d[i * 4 + 1]; luzCpu[i * 3 + 2] = d[i * 4 + 2]; } }
  await new Promise(ok => setTimeout(ok, 0));

  const sombra = new Sombra(SOL), cena = new THREE.Scene(), vis = { exposicao: 1, ambiente: 1 }, cubos = {}, uCeu = { value: null };
  const u = {
    uT: { value: 0 }, uSolD: { value: SOL.clone() }, uSolC: { value: V3() }, uCeuC: { value: V3() }, uLampC: { value: V3() }, uNevA: { value: V3() }, uNevB: { value: V3() }, uNev: { value: 0 }, uNoite: { value: 0 }, uAguaC: { value: V3() },
    uFarP: { value: new THREE.Vector4(0, 0, 0, 0) }, uFarD: { value: V3(0, 0, 1) }, uFarC: { value: V3(4.2, 3.4, 2.2) }, uAmb: { value: null }, uAmbV: { value: null }, uAmbP: { value: V3() }, uAmbF: { value: 1 }, uGira: { value: 0.5 - Math.atan2(SOL.z, SOL.x) / (2 * Math.PI) }, uGanho: { value: 1 }, uDisco: { value: 1 }, uRelevo: { value: 1 }, ...sombra.u,
    uCampo: { value: new THREE.Vector4(1, 1, 1, 1) }, mundo: true,
  };
  const uShader = { ...u }; for (const k of ['mundo', 'uCampo', 'uAmbV', 'uAmbP']) delete uShader[k];
  const terreno = new Terreno(chao, { ...uShader, uChao: { value: chaoT }, uLuzT: { value: luzTerra }, uMist: { value: mistura }, uDet: { value: detalhe }, uAereo: { value: aereo } }, relevo.v);
  const fundo = new Uint8Array(1025 * 1025); for (let i = 0; i < fundo.length; i++) fundo[i] = Math.max(0, Math.min(255, (1 - chao.H[i]) / 13 * 255)); const fundoT = mapaR(fundo, 1025), veto = mapaR(criaVeto(chao), 2048);
  const muros = camadas(murosI[0], murosI[1], pouco ? 256 : 512, aniso);
  await new Promise(ok => setTimeout(ok, 0)); avanca(0.97);
  const tex = { altura: terreno.tex, camera: terreno.uCam, luzTerra, luzChao, luzParede, muros, fachadas, folhas, arvores, mistura, chao: chaoT, detalhe, veto, agua, fundo: fundoT, casca, pedra };
  const pistas = new Pistas(chao, pistasT, { ...uShader, uChao: { value: chaoT }, uLuzT: { value: luzTerra }, uDet: { value: detalhe }, uMuros: { value: muros } }), cidades = new Cidades(pac, tex, uShader), verde = new Verde(verdeP, chao, tex, uShader);
  for (const [x, z, t, g, k] of verde.rochas) chao.S.push([x, z, Math.cos(g), -Math.sin(g), t * (k ? 0.98 : 0.74), t * (k ? 0.52 : 0.70), chao.terra(x, z) - 1, chao.terra(x, z) + t * (k ? 0.44 : 0.72)]);
  for (const [x, z, e, tipo, , , y] of verde.arvores) if (TRONCO[tipo]) chao.redondo(x, z, TRONCO[tipo] * e, y - 1, y + 5);
  const mar = criaAgua(uShader, tex, lugares.rio, chao), abobada = criaCeu(uShader, uCeu); cena.add(terreno.malha, pistas.malha, cidades.grupo, verde.grupo, mar, abobada);
  const sol = new THREE.DirectionalLight(0xffffff, 1); cena.add(sol, sol.target); cena.matrixWorldAutoUpdate = false;

  // reflexos: o céu com uma faixa de morros no horizonte, fotografado uma vez para cada hora
  const cenaR = new THREE.Scene(), chaoR = new THREE.Mesh(new THREE.SphereGeometry(9, 32, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { ...uShader }, vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vD; ${AR} void main() { vec3 d = normalize(vD); float a = atan(d.z, d.x), h = 0.05 + 0.035 * sin(a * 3.0 + 1.0) + 0.022 * sin(a * 7.0) + 0.012 * sin(a * 17.0 + 2.0); if (d.y > h) discard; vec3 t = mix(vec3(0.16, 0.17, 0.07), vec3(0.27, 0.23, 0.12), 0.5 + 0.5 * sin(a * 5.0 + d.y * 20.0)), c = t * (uSolC * 0.55 + uCeuC); c = mix(c, mix(uNevA, uNevB, 0.2), smoothstep(-0.25, h, d.y) * 0.45); gl_FragColor = vec4(c, 1.0); }` })), ceuR = criaCeu(uShader, uCeu); ceuR.renderOrder = 0; chaoR.renderOrder = 1; ceuR.material.fragmentShader = ceuR.material.fragmentShader.replace(FIM, ''); chaoR.material.depthTest = false; cenaR.add(ceuR, chaoR);
  const cubo = () => new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), espelho = new Espelho({ terreno, pistas, cidades, verde, mar, abobada, chao, u }, renderer);
  const fotografa = h => { const c = cubo(), q = cubo(), tm = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping; new THREE.CubeCamera(0.1, 50, c).update(renderer, cenaR); u.uAmb.value = c.texture; espelho.inteiro(q, PRACA[0], chao.altura(PRACA[0], PRACA[1]) + 1.4, PRACA[1]); const p = new THREE.PMREMGenerator(renderer), e = p.fromCubemap(q.texture); p.dispose(); q.dispose(); renderer.toneMapping = tm; return { cubo: c, env: e }; };

  const visao = new Visao(), R = { sol: 1, luz: 1, lamp: 0 }; let ceus = {};
  const E = {
    id: 'italia', mundo: true, espelho, foco: V3(), est: { id: 'italia', nome: 'Itália' }, vis, cena, u, sombra, sol, solD: SOL, chao, terreno, pistas, cidades, verde, lugares, tex, texTorcida: null, hora: null, camera: visao, get noite() { return u.uNoite.value; },
    /** Muda a hora do dia. */
    async muda(h) {
      const q = HORAS[h] || HORAS.dia; if (!ceus[h]) { const t = await textura(`${T}ceu_mundo_${q.foto}.webp`, { mips: false }); t.wrapS = THREE.RepeatWrapping; ceus[h] = t; } uCeu.value = ceus[h]; E.hora = h;
      u.uSolC.value.set(...q.sol); u.uCeuC.value.set(...q.ceu); u.uLampC.value.set(...q.lamp).multiplyScalar(1.8); u.uNevA.value.set(...q.arA); u.uNevB.value.set(...q.arB); u.uNev.value = q.ar; u.uNoite.value = q.noite; u.uGanho.value = q.ganho; u.uDisco.value = q.disco; u.uAguaC.value.set(...q.agua); vis.exposicao = q.exposicao;
      const m = Math.max(...q.sol); sol.color.setRGB(q.sol[0] / m, q.sol[1] / m, q.sol[2] / m); sol.intensity = m * Math.PI; if (!cubos[h]) cubos[h] = fotografa(h); u.uAmb.value = cubos[h].cubo.texture; cena.environment = cubos[h].env.texture; cena.environmentIntensity = q.ambiente; espelho.outra();
    },
    /** Sol (0 a 1), claridade do céu e luz dos lampiões num ponto do chão, para iluminar os carros. */
    luzEm(x, z, r = R) { const i = Math.max(0, Math.min(NL - 1, ((z + MEIO) / LADO * NL) | 0)), j = Math.max(0, Math.min(NL - 1, ((x + MEIO) / LADO * NL) | 0)), k = (i * NL + j) * 3, a = luzCpu[k] / 255, b = luzCpu[k + 1] / 255, c = luzCpu[k + 2] / 255; r.sol = Math.min(1, a * a * 1.45); r.luz = b * b; r.lamp = c * c; return r; },
    /** Sombra dos carros em volta de um ponto no espaço. */
    foca(x, y, z, raio) { E.foco.set(x, y, z); sombra.foca(x - SOL.x / SOL.y * y, z - SOL.z / SOL.y * y, raio); },
    /** Escolhe o que desenhar para a câmera de agora. */
    prepara(cam) { espelho.passo(E.foco.x, E.foco.y, E.foco.z); cam.updateMatrixWorld(); visao.olha(cam); terreno.escolhe(visao, Math.max(0, visao.y - Math.max(0, chao.terra(visao.x, visao.z)) - 12)); pistas.escolhe(visao); cidades.escolhe(visao); verde.escolhe(visao); },
    /** nivel 0 (caprichado) a 6 (leve). */
    qualidade(nivel, sombraLado) {
      const l = nivel; u.uRelevo.value = l < 4 ? 1 : 0; terreno.alcance = [190, 175, 160, 145, 130, 115, 100][l]; cidades.perto = [[2800, 700, 170], [2600, 620, 150], [2300, 540, 125], [2000, 460, 100], [1700, 380, 80], [1500, 320, 62], [1200, 260, 50]][l]; verde.raioArvore = [38, 34, 31, 28, 25, 22, 19][l]; verde.raioFila = [170, 160, 145, 125, 105, 85, 68][l]; verde.raioPedra = [480, 440, 390, 340, 290, 240, 200][l]; verde.densidade([68, 58, 48, 36, 24, 0, 0][l]); verde.refaz(); pistas.longe = [470, 450, 420, 390, 360, 320, 290][l]; pistas.mat.uniforms.uLonge.value = pistas.longe; E.objetos.alcance = [105, 95, 85, 75, 65, 55, 45][l]; espelho.ritmo = [1, 1, 2, 3, 4, 6, 8][l]; E.objetos.ux = 1e9; sombra.tamanho(sombraLado);
    },
    atualiza(dt) { u.uT.value += dt; },
    descarta() { E.objetos.descarta(); espelho.descarta(); terreno.descarta(); pistas.descarta(); cidades.descarta(); verde.descarta(); for (const t of [chaoT, luzTerra, luzChao, luzParede, mistura, detalhe, pistasT, agua, fachadas, folhas, arvores, casca, aereo, pedra, muros, fundoT, veto, ...Object.values(ceus)]) t.dispose(); for (const h in cubos) { cubos[h].cubo.dispose(); cubos[h].env.dispose(); } for (const o of [mar, abobada, ceuR, chaoR]) o.traverse(q => { if (q.geometry) { q.geometry.dispose(); q.material.dispose(); } }); sombra.descarta(); },
  };
  E.objetos = new Objetos(E); chao.arruma(); await E.muda(hora); return E;
}
