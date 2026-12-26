// Bola: esfera lisa com os 32 gomos feitos no material (12 pentágonos e 20 hexágonos): cada gomo é estufado, com costura funda, couro com grão e sujeira do campo.
import * as THREE from './lib/three.module.min.js';
import { BOLA_R } from './dados.js';
import { solida } from './modelo.js';
import { alivia } from './sombra.js';
import { CHAPA } from './mundo/chapa.js';

function centros() {
  const f = (1 + Math.sqrt(5)) / 2, pent = [], hex = [];
  for (const a of [-1, 1]) for (const b of [-f, f]) pent.push([0, a, b], [a, b, 0], [b, 0, a]);
  for (const a of [-1, 1]) for (const b of [-1, 1]) for (const c of [-1, 1]) hex.push([a, b, c]);
  for (const a of [-1 / f, 1 / f]) for (const b of [-f, f]) hex.push([0, a, b], [a, b, 0], [b, 0, a]);
  const n = v => new THREE.Vector3(...v).normalize();
  return [...pent.map(v => n(v).divideScalar(0.9393)), ...hex.map(v => n(v).divideScalar(0.9149))];
}

export function criaBola(opcoes = {}) {
  const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.42, metalness: 0, envMapIntensity: opcoes.reflexo ?? 1 });
  const u = mat.userData.u = { uGomos: { value: centros() }, uTinta: { value: new THREE.Color('#15171c') }, uBrilho: { value: 0 }, uCorBrilho: { value: new THREE.Color('#ffffff') }, uSol: { value: 1 }, uPo: { value: new THREE.Vector4(0, 0, 0, 0) }, uChapa: CHAPA };
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLoc;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLoc = position;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vLoc; uniform vec3 uGomos[32]; uniform vec3 uTinta, uCorBrilho; uniform vec4 uPo; uniform sampler2D uChapa; uniform mat3 normalMatrix; uniform float uBrilho, uSol; float gPent, gCost, gTom; vec3 gBojo;
        void gomo() {
          vec3 n = normalize(vLoc); float a = -1.0, b = -1.0, c = -1.0; int k = 0, j = 0, l = 0; for (int i = 0; i < 32; i++) { float d = dot(n, uGomos[i]); if (d > a) { c = b; l = j; b = a; j = k; a = d; k = i; } else if (d > b) { c = b; l = j; b = d; j = i; } else if (d > c) { c = d; l = i; } }
          gPent = k < 12 ? 1.0 : 0.0; gCost = a - b; gTom = fract(float(k) * 0.618); vec3 q = n * 150.0; float grao = 1.0 - smoothstep(0.5, 1.7, length(fwidth(q)));
          float o = a - c; gBojo = normalize(uGomos[j] - uGomos[k]) * (exp(-gCost * 13.0) * 0.32 + exp(-gCost * 60.0) * 0.55) + normalize(uGomos[l] - uGomos[k]) * (exp(-o * 13.0) * 0.32 + exp(-o * 60.0) * 0.55) + vec3(cos(q.x) * sin(q.y), cos(q.y) * sin(q.z), cos(q.z) * sin(q.x)) * 0.09 * grao;      // o gomo cai para a costura; grão do couro só de perto
        }`)
      .replace('#include <color_fragment>', `gomo(); float w = fwidth(gCost), costura = 1.0 - smoothstep(0.005, 0.011 + w, gCost); vec2 suja = texture2D(uChapa, vLoc.xz * 0.21 + vLoc.y * 0.13).gb;
        diffuseColor.rgb = mix(vec3(0.90, 0.895, 0.87) * (0.94 + 0.06 * gTom), uTinta, gPent); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.03), costura * 0.9);
        float po = clamp(smoothstep(0.42, 0.85, suja.x) * 0.55 + smoothstep(0.72, 0.97, suja.y) * 0.35 + exp(-gCost * 30.0) * 0.45, 0.0, 1.0) * uPo.a; diffuseColor.rgb = mix(diffuseColor.rgb, uPo.rgb, po);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness + costura * 0.4 + po * 0.4;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + normalMatrix * gBojo);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += mix(uCorBrilho * 0.25, uCorBrilho * 1.6, gPent) * uBrilho;')
      .replace('#include <lights_fragment_begin>', '#include <lights_fragment_begin>\nreflectedLight.directDiffuse *= uSol; reflectedLight.directSpecular *= uSol;')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= 0.72 + 0.28 * smoothstep(-1.0, 0.6, (vec4(normal, 0.0) * viewMatrix).y);');
  };
  mat.customProgramCacheKey = () => 'bola';
  const m = solida(new THREE.Mesh(new THREE.SphereGeometry(BOLA_R, 48, 32), mat)); alivia(m.geometry, 1, 0.24);
  return m;
}
