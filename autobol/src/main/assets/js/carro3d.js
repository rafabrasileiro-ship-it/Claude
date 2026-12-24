// Carros em 3D: material por vértice, rodas, canhão que recua, chama da turbina.
import * as THREE from './lib/three.module.min.js';
import { malhaDe } from './modelo.js';

/**
 * Material dos carros. Cada vértice traz a própria cor (sRGB), sombra de contato, metal, rugosidade, brilho e se é pintura do time:
 * assim o carro inteiro sai numa única chamada de desenho.
 */
export function materialCarro(cor, opcoes = {}) {
  const m = new THREE.MeshStandardMaterial({ metalness: 1, roughness: 1, envMapIntensity: opcoes.reflexo ?? 1 });
  const u = m.userData.u = { uTime: { value: new THREE.Color(cor) }, uBrilho: { value: 1 }, uSol: { value: 1 } };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 cor; attribute vec4 pbr; varying vec4 vCor; varying vec4 vPbr;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCor = vec4(pow(cor.rgb, vec3(2.2)), cor.a); vPbr = pbr;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vCor; varying vec4 vPbr; uniform vec3 uTime; uniform float uBrilho; uniform float uSol;')
      .replace('#include <color_fragment>', 'vec3 tinta = vCor.rgb * mix(vec3(1.0), uTime, vPbr.a); diffuseColor.rgb = tinta;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = max(0.05, vPbr.g);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vPbr.r;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += tinta * vPbr.b * 3.2 * uBrilho;')
      .replace('#include <lights_fragment_begin>', '#include <lights_fragment_begin>\nreflectedLight.directDiffuse *= uSol; reflectedLight.directSpecular *= uSol;')
      .replace('#include <aomap_fragment>', `float ao = vCor.a;
        reflectedLight.indirectDiffuse *= ao;
        reflectedLight.indirectSpecular *= mix(ao, 1.0, 0.25) * ao;
        reflectedLight.directDiffuse *= mix(1.0, ao, 0.45);`);
  };
  m.customProgramCacheKey = () => 'carro';
  return m;
}

/** Monta um carro. Devolve o grupo e o que a animação precisa mexer. */
export function criaCarro(modelos, id, cor, opcoes) {
  const { pecas, extras } = modelos, info = extras[id], mat = materialCarro(cor, opcoes);
  const grupo = new THREE.Group(), chassi = new THREE.Group();   // chassi inclina; as rodas ficam no chão
  grupo.add(chassi);
  const corpo = malhaDe(pecas[id], mat);
  corpo.castShadow = true;
  chassi.add(corpo);
  let cano = null;
  if (pecas[id + '_cano']) {
    cano = new THREE.Group(); cano.position.set(0, 1.7, -1.42);          // gira em cima da torre
    const m = malhaDe(pecas[id + '_cano'], mat); m.castShadow = true; m.position.sub(cano.position);
    cano.add(m); chassi.add(cano);
  }
  const rodas = [];
  info.rodas.forEach(([x, y, z, r], i) => {
    for (const s of [1, -1]) {
      const eixo = new THREE.Group(), gira = new THREE.Group(), m = malhaDe(pecas[id + (i ? '_roda_t' : '_roda_d')], mat);
      m.castShadow = true;
      eixo.position.set(s * x, y, z);
      if (s < 0) { const vira = new THREE.Group(); vira.rotation.y = Math.PI; vira.add(m); gira.add(vira); } else gira.add(m);
      eixo.add(gira); grupo.add(eixo);
      rodas.push({ eixo, gira, r, frente: i === 0, y });
    }
  });
  return { id, grupo, chassi, corpo, cano, rodas, info, mat, giro: 0 };
}
