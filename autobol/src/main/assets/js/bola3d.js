// Bola: esfera lisa com os 32 gomos desenhados no material (12 pentágonos e 20 hexágonos), costura e brilho.
import * as THREE from './lib/three.module.min.js';
import { BOLA_R } from './dados.js';
import { solida } from './modelo.js';
import { alivia } from './sombra.js';

function centros() {
  const f = (1 + Math.sqrt(5)) / 2, pent = [], hex = [];
  for (const a of [-1, 1]) for (const b of [-f, f]) pent.push([0, a, b], [a, b, 0], [b, 0, a]);
  for (const a of [-1, 1]) for (const b of [-1, 1]) for (const c of [-1, 1]) hex.push([a, b, c]);
  for (const a of [-1 / f, 1 / f]) for (const b of [-f, f]) hex.push([0, a, b], [a, b, 0], [b, 0, a]);
  const n = v => new THREE.Vector3(...v).normalize();
  return [...pent.map(v => n(v).divideScalar(0.9393)), ...hex.map(v => n(v).divideScalar(0.9149))];
}

export function criaBola(opcoes = {}) {
  const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.38, metalness: 0, envMapIntensity: opcoes.reflexo ?? 1 });
  const u = mat.userData.u = { uGomos: { value: centros() }, uTinta: { value: new THREE.Color('#15171c') }, uBrilho: { value: 0 }, uCorBrilho: { value: new THREE.Color('#ffffff') }, uSol: { value: 1 } };
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLoc;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLoc = position;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vLoc; uniform vec3 uGomos[32]; uniform vec3 uTinta, uCorBrilho; uniform float uBrilho, uSol; float gPent, gCost;
        void gomo() { vec3 n = normalize(vLoc); float a = -1.0, b = -1.0; int k = 0; for (int i = 0; i < 32; i++) { float d = dot(n, uGomos[i]); if (d > a) { b = a; a = d; k = i; } else if (d > b) b = d; } gPent = k < 12 ? 1.0 : 0.0; gCost = a - b; }`)
      .replace('#include <color_fragment>', `gomo(); float w = fwidth(gCost), costura = 1.0 - smoothstep(0.016, 0.028 + w, gCost);
        diffuseColor.rgb = mix(vec3(0.93, 0.93, 0.90), uTinta, gPent); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.045), costura * 0.85);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness + costura * 0.4;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += mix(uCorBrilho * 0.25, uCorBrilho * 1.6, gPent) * uBrilho;')
      .replace('#include <lights_fragment_begin>', '#include <lights_fragment_begin>\nreflectedLight.directDiffuse *= uSol; reflectedLight.directSpecular *= uSol;')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= 0.72 + 0.28 * smoothstep(-1.0, 0.6, (vec4(normal, 0.0) * viewMatrix).y);');
  };
  mat.customProgramCacheKey = () => 'bola';
  const m = solida(new THREE.Mesh(new THREE.SphereGeometry(BOLA_R, 48, 32), mat)); alivia(m.geometry, 1, 0.24);
  return m;
}
