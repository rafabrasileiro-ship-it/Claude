// Carros em 3D: pintura com verniz que espelha o estádio, vidros transparentes, rodas, capô que abre, canhão que recua.
import * as THREE from './lib/three.module.min.js';
import { malhaDe, solida } from './modelo.js';
import { AR } from './mundo/comum.js';
import { DOBRA, SEGUE, TRINCA, uniformes } from './mundo/chapa.js';

/* O estádio foi fotografado do centro do campo (uAmb). Para o reflexo andar junto com o carro, o raio vai até a parede
   (ou o chão) e a foto é consultada na direção do ponto em que ele bateu. No mundo aberto (MUNDO) a foto é tirada ao lado do carro, sem parar (mundo/espelho.js).
   sobCarro: o chão colado no carro fica na sombra dele, e a parte de baixo da lataria espelha esse escuro. */
export const ESPELHO = `uniform samplerCube uAmb; uniform float uAmbF, uSol; uniform vec4 uCampo; uniform vec3 uSolD, uSolC;
float sobCarro(float alto, vec3 r) { return r.y < 0.0 ? mix(0.26, 1.0, smoothstep(0.0, 1.05, (max(alto, 0.0) + 0.03) / max(-r.y, 0.002) * length(r.xz))) : 1.0; }
#ifdef MUNDO
uniform vec3 uAmbP;
vec3 noEstadio(vec3 p, vec3 r) { float t = r.y < -0.002 ? min((max(vRep.y, 0.0) + 0.03) / -r.y, 15.0) : 15.0; vec3 d = p - uAmbP; return d * min(1.0, 5.0 / max(length(d), 0.01)) + r * t; }
#else
vec3 noEstadio(vec3 p, vec3 r) { vec3 t = vec3((sign(r.x) * (uCampo.x + 9.0) - p.x) / r.x, r.y > 0.0 ? (24.0 - p.y) / r.y : -(p.y + 0.02) / r.y, (sign(r.z) * (uCampo.y + 9.0) - p.z) / r.z);
  return p + r * max(0.05, min(min(t.x, t.y), t.z)) - vec3(0.0, 2.2, 0.0); }
#endif
float discoSol(vec3 r) { float d = max(dot(r, uSolD), 0.0); return pow(d, 2400.0) * 42.0 + pow(d, 180.0) * 0.8; }`;

const doEstadio = u => ({ uAmb: u.uAmbV || u.uAmb, ...(u.uAmbP ? { uAmbP: u.uAmbP } : {}), uAmbF: u.uAmbF, uCampo: u.uCampo, uSolD: u.uSolD, uSolC: u.uSolC });
/* No mundo aberto os carros ficam longe da câmera e passam por sombra e lampiões: entram o ar, a claridade do lugar e o farol de quem vem atrás. */
const doMundo = u => ({ uCeuC: u.uCeuC, uLampC: u.uLampC, uNevA: u.uNevA, uNevB: u.uNevB, uNev: u.uNev, uFarP: u.uFarP, uFarD: u.uFarD, uFarC: u.uFarC, uClaro: { value: 1 }, uLampada: { value: 0 }, uAcende: { value: new THREE.Vector2(0, 0) } });
const AR_CARRO = AR.replace('uniform vec3 uSolC, uCeuC, uLampC, uNevA, uNevB, uSolD, uFarD, uFarC;', 'uniform vec3 uCeuC, uLampC, uNevA, uNevB, uFarD, uFarC;') + ' uniform float uClaro, uLampada;';

/**
 * Material dos carros. Cada vértice traz a própria cor (sRGB), sombra de contato, metal, rugosidade, brilho, se é pintura do time
 * e quanto verniz tem por cima: assim o carro inteiro sai numa única chamada de desenho.
 * opcoes: u = uniformes do estádio (para o verniz espelhar), reflexo = força do ambiente, de = uniformes de outro material, para os dois andarem juntos.
 */
export function materialCarro(cor, opcoes = {}) {
  const m = new THREE.MeshStandardMaterial({ metalness: 1, roughness: 1, envMapIntensity: opcoes.reflexo ?? 1 }), verniz = !!opcoes.u, mundo = !!(opcoes.u && opcoes.u.mundo);
  const u = m.userData.u = opcoes.de ? { ...opcoes.de, uCaixa: { value: new THREE.Vector4(0, 0, 0, 1) } } : { uPo: { value: mundo ? new THREE.Vector4(0.30, 0.255, 0.19, 0.30) : new THREE.Vector4(0, 0, 0, 0) }, uPoY: { value: new THREE.Vector2(0.78, 0.10) }, uTime: { value: new THREE.Color(cor) }, uBrilho: { value: 1 }, uSol: { value: 1 }, uAro: { value: new THREE.Vector4(1, 1, 1, 0) }, uFriso: { value: new THREE.Vector4(1, 1, 1, 0) }, ...uniformes() };
  if (verniz && !opcoes.de) Object.assign(u, doEstadio(opcoes.u), mundo ? doMundo(opcoes.u) : null); if (mundo) m.defines.MUNDO = 1;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 cor, pbr, ext; varying vec4 vCor, vPbr; varying float vVerniz; uniform vec4 uAro, uFriso, uLuzes; uniform vec2 uAcende;\n' + SEGUE)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvec3 aqui = position; segueNos(aqui, objectNormal);')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        transformed = aqui; vec4 grupo = ext.y * 255.0 > 1.5 ? uFriso : ext.y * 255.0 > 0.5 ? uAro : vec4(0.0);
        vCor = vec4(mix(pow(cor.rgb, vec3(2.2)), grupo.rgb * (0.35 + 0.65 * max(cor.r, cor.b)), grupo.a), cor.a); vPbr = pbr; vVerniz = ext.x;${mundo ? ' if (ext.y > 0.002) vPbr.b = pbr.b * (ext.y * 255.0 > 1.5 ? uAcende.y * (vRep.x > 0.0 ? uLuzes.z : uLuzes.w) : uAcende.x * (vRep.x > 0.0 ? uLuzes.x : uLuzes.y));' : ''}`)
      // batida: o que fica por dentro (ext.w) é desenhado mais fundo do que está, para o forro não furar a chapa amassada
      .replace('#include <project_vertex>', '#include <project_vertex>\nif (ext.w > 0.0 && vDano.z > 0.0) { vec4 l = projectionMatrix * vec4(mvPosition.xyz * (1.0 + ext.w * vDano.z / length(mvPosition.xyz)), 1.0); gl_Position.z = l.z * gl_Position.w / l.w; }');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec4 vCor, vPbr; varying float vVerniz; uniform vec3 uTime; uniform float uBrilho; uniform vec4 uPo; uniform vec2 uPoY; ${DOBRA} ${verniz ? ESPELHO : 'uniform float uSol;'} ${mundo ? AR_CARRO : ''}`)
      .replace('#include <color_fragment>', `vec3 tinta = vCor.rgb * mix(vec3(1.0), uTime, vPbr.a);
        float raso = 1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))); diffuseColor.rgb = tinta * mix(1.0, 1.16 - 0.62 * raso, vVerniz * vPbr.a);
        vec2 mancha = texture2D(uChapa, vRep.zy * mix(0.31, 0.11, vDano.w) + vRep.x * 0.17).rg; float po = mix(smoothstep(uPoY.x, uPoY.y, vRep.y + (mancha.x - 0.5) * 0.9), 0.30, vDano.w) * smoothstep(0.24, 0.62, mancha.y) * uPo.a * (1.0 - 0.85 * vPbr.r); diffuseColor.rgb = mix(diffuseColor.rgb, uPo.rgb, po);      // poeira da estrada ou do campo`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(max(0.05, vPbr.g), 0.85, po * 0.8);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vPbr.r * (1.0 - po * 0.6);')
      // batida: a chapa dobra; onde raspou sai a tinta, primeiro até o fundo cinza, depois até o metal
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        dobraChapa(normal, normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)))); float pintado = max(vPbr.a, step(0.6, vVerniz)), saiu = vRisco * pintado; if (vRisco > 0.0) { float m = vMetal * pintado; diffuseColor.rgb = mix(mix(diffuseColor.rgb, vec3(0.21, 0.20, 0.19), saiu * 0.85), vec3(0.40, 0.405, 0.42), m); roughnessFactor = mix(mix(roughnessFactor, 0.72, saiu), 0.46, m); metalnessFactor = mix(metalnessFactor * (1.0 - saiu), 1.0, m); roughnessFactor = mix(roughnessFactor, max(roughnessFactor, 0.42), vRisco * (1.0 - pintado)); }`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += tinta * vPbr.b * 3.2 * uBrilho;')
      .replace('#include <lights_fragment_begin>', '#include <lights_fragment_begin>\nreflectedLight.directDiffuse *= uSol; reflectedLight.directSpecular *= uSol;' + (mundo ? ' reflectedLight.indirectDiffuse *= uClaro; reflectedLight.indirectSpecular *= uClaro;' : ''))
      .replace('#include <aomap_fragment>', `float ao = vCor.a;${verniz ? `
        float cromo = metalnessFactor * smoothstep(0.42, 0.20, roughnessFactor); if (cromo > 0.01) {      // cromado: espelha o lugar, não a luz geral
          vec3 dq = (vec4(vViewPosition, 0.0) * viewMatrix).xyz, rq = reflect(-normalize(dq), inverseTransformDirection(normal, viewMatrix));
          reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, material.specularColor * textureCube(uAmb, noEstadio(cameraPosition - dq, rq), roughnessFactor * 5.0).rgb * uAmbF * sobCarro(vRep.y, rq), cromo);
        }` : ''}
        reflectedLight.indirectDiffuse *= ao;
        reflectedLight.indirectSpecular *= mix(ao, 1.0, 0.25) * ao;
        reflectedLight.directDiffuse *= mix(1.0, ao, 0.45);`)
      .replace('#include <opaque_fragment>', `${verniz ? `float vz = vVerniz * (1.0 - saiu) * (1.0 - po * 1.6); if (vz > 0.01) {
          vec3 daqui = (vec4(vViewPosition, 0.0) * viewMatrix).xyz, vW = normalize(daqui), nW = inverseTransformDirection(normal, viewMatrix), rW = reflect(-vW, nW);
          float fr = (0.045 + 0.955 * pow(1.0 - saturate(dot(nW, vW)), 5.0)) * vz, tapa = smoothstep(0.05, 0.75, ao) * sobCarro(vRep.y, rW);
          outgoingLight = outgoingLight * (1.0 - fr) + (textureCube(uAmb, noEstadio(cameraPosition - daqui, rW)).rgb * uAmbF * tapa + uSolC * uSol * discoSol(rW)) * fr;
        }` : ''}${mundo ? ' { vec3 pW = cameraPosition - (vec4(vViewPosition, 0.0) * viewMatrix).xyz; vec3 nM = inverseTransformDirection(normal, viewMatrix), vM = normalize(cameraPosition - pW), rM = reflect(-vM, nM); vec3 poste = uLampC * uLampada; outgoingLight += tinta * (1.0 - metalnessFactor) * poste * (0.30 + 0.34 * nM.y) * ao + poste * (vz * 0.05 + metalnessFactor * 0.55 * tinta) * (smoothstep(0.55, 0.95, rM.y) + 0.25 * max(rM.y, 0.0)) * ao; outgoingLight = comAr(outgoingLight + diffuseColor.rgb * farol(pW, nM), pW); }' : ''}
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => mundo ? 'carro-m' : verniz ? 'carro-v' : 'carro';
  return m;
}

/** Vidros e lentes: película escura por cima do interior, reflexo do estádio que cresce nas bordas e o brilho do sol. */
export function materialVidro(opcoes = {}) {
  const mundo = !!opcoes.u.mundo, m = new THREE.ShaderMaterial({
    uniforms: opcoes.de ? { ...opcoes.de, uCaixa: { value: new THREE.Vector4(0, 0, 0, 1) } } : { ...doEstadio(opcoes.u), ...(mundo ? doMundo(opcoes.u) : {}), uSol: { value: 1 }, uLuz: { value: 1 }, uVe: { value: 1 }, uLinhaV: { value: 0 }, ...uniformes() }, defines: mundo ? { MUNDO: 1 } : {}, transparent: true, depthWrite: false, premultipliedAlpha: true,
    vertexShader: `attribute vec4 cor, pbr, vid; varying vec3 vP, vN; varying vec4 vC; uniform float uLinhaV; flat varying vec4 vPano, vBate, vMeio, vTam;
      ${SEGUE}
      void main() { vC = vec4(pow(cor.rgb, vec3(2.2)), pbr.r); vec3 aqui = position, nn = normal; segueNos(aqui, nn); vPano = vBate = vMeio = vTam = vec4(0.0); if (uAmassa > 0.5) { int l = int(uLinhaV + vid.x + 0.5); vPano = texelFetch(uNos, ivec2(0, l), 0); vBate = texelFetch(uNos, ivec2(1, l), 0); vMeio = texelFetch(uNos, ivec2(2, l), 0); vTam = texelFetch(uNos, ivec2(3, l), 0); }
        vec4 p = modelMatrix * vec4(aqui, 1.0); vP = p.xyz; vN = mat3(modelMatrix) * nn; gl_Position = projectionMatrix * viewMatrix * p; }`,
    fragmentShader: `varying vec3 vP, vN; varying vec4 vC; uniform float uLuz, uVe; ${TRINCA} ${ESPELHO} ${mundo ? AR_CARRO : ''}
      void main() { vec3 v = normalize(vP - cameraPosition), n = normalize(vN); float tr = trinca(n); vec3 r = reflect(v, n); float f = 0.05 + 0.95 * pow(1.0 - max(0.0, -dot(v, n)), 5.0);
        vec3 c = vC.rgb * vC.a * uLuz * (1.0 - f) + ${mundo ? 'uLampC * uLampada * f * smoothstep(0.4, 0.95, r.y) * 0.5 + ' : ''}textureCube(uAmb, noEstadio(vP, r)).rgb * uAmbF * f + uSolC * uSol * discoSol(r) * f;
        ${mundo ? 'c = comAr(c, vP);' : ''}
        gl_FragColor = vec4(c, mix(vC.a, 1.0, f)); if (tr > 0.0) gl_FragColor = mix(gl_FragColor, vec4((textureCubeLodEXT(uAmb, vec3(n.x, abs(n.y) + 0.35, n.z), 4.0).rgb * uAmbF * 0.55 + uSolC * uSol * 0.10) * uLuz + 0.02, 1.0), tr * 0.72);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor *= uVe;
      }`,
  });
  m.userData.u = m.uniforms; return m;
}

/* As peças da oficina aparecem no carro: cada nível de pneu pinta os aros, cada nível de blindagem pinta as proteções. Nível 1 é a cor de fábrica. */
const AROS = [null, [0.80, 0.84, 0.90, 0.85], [0.78, 0.02, 0.03, 1], [0.95, 0.60, 0.10, 1], [0.02, 0.78, 0.95, 1]];
const FRISOS = [null, [0.42, 0.46, 0.52, 0.9], [0.95, 0.62, 0.03, 1], [0.70, 0.02, 0.03, 1], [1.0, 0.70, 0.18, 1]];
export function veste(carro, niveis) {
  const u = carro.mat.userData.u, a = niveis && AROS[niveis[2] - 1], f = niveis && FRISOS[niveis[5] - 1];
  if (a) u.uAro.value.set(...a); else u.uAro.value.w = 0; if (f) u.uFriso.value.set(...f); else u.uFriso.value.w = 0;
}

const EIXOS = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };

/** Motor solto (níveis 1 a 5 do arquivo motor_<carro>.json): as polias, ventoinhas e turbos ficam separados para girar. */
export function criaMotor({ pecas }, nivel, mat) {
  const grupo = new THREE.Group(), giram = [], nome = 'motor_' + nivel;
  for (const k in pecas) {
    if (k !== nome && !k.startsWith(nome + '_')) continue; const p = pecas[k], m = solida(malhaDe(p, mat));
    if (!p.extras) { grupo.add(m); continue; }
    const g = new THREE.Group(); g.position.set(...p.extras.pivo); m.position.sub(g.position); g.add(m); grupo.add(g); giram.push({ g, eixo: p.extras.eixo, vel: p.extras.vel });
  }
  return { nivel, grupo, gira(dt, k) { for (const q of giram) q.g.rotation[q.eixo] = (q.g.rotation[q.eixo] + q.vel * k * dt) % 6.28318; } };
}

/** Monta um carro. Devolve o grupo e o que a animação precisa mexer. opcoes.irmao: outro desenho do mesmo carro, para os dois terem a mesma luz, cor e amassados. */
export function criaCarro(modelos, id, cor, opcoes = {}) {
  const { pecas, extras } = modelos, info = extras[id], irmao = opcoes.irmao, mat = materialCarro(cor, irmao ? { ...opcoes, de: irmao.mat.userData.u } : opcoes);
  const na = (m, p) => { (m.userData.u || m.uniforms).uCaixa.value.set(p.pos.x, p.pos.y, p.pos.z, p.esc); return m; }, outro = p => { const m = na(materialCarro(cor, { ...opcoes, de: mat.userData.u }), p); mats.push(m); return m; }, mats = [];      // cada peça sabe onde fica no carro
  na(mat, pecas[id]);
  const grupo = new THREE.Group(), chassi = new THREE.Group();   // chassi inclina; as rodas ficam no chão
  grupo.add(chassi);
  const corpo = solida(malhaDe(pecas[id], mat));
  chassi.add(corpo);
  let vidro = null;
  if (pecas[id + '_vidro'] && opcoes.u) { vidro = na(materialVidro(irmao && irmao.vidro ? { ...opcoes, de: irmao.vidro.uniforms } : opcoes), pecas[id + '_vidro']); const v = malhaDe(pecas[id + '_vidro'], vidro); v.renderOrder = 3; chassi.add(v); }
  let bocal = null;                                              // o Foguete da garagem usa este bocal enquanto não há motor montado
  if (pecas[id + '_bocal']) { bocal = solida(malhaDe(pecas[id + '_bocal'], outro(pecas[id + '_bocal']))); chassi.add(bocal); }
  let cano = null;
  if (pecas[id + '_cano']) {
    cano = new THREE.Group(); cano.position.set(0, 1.7, -1.42);          // gira em cima da torre
    const m = solida(malhaDe(pecas[id + '_cano'], mat)); m.position.sub(cano.position);
    cano.add(m); chassi.add(cano);
  }
  const capos = [];                                              // só no modelo da garagem
  for (const nome in pecas) if (nome.startsWith(id + '_capo')) {
    const p = pecas[nome], g = new THREE.Group(), m = solida(malhaDe(p, outro(p)));
    g.position.set(...p.extras.pivo); m.position.sub(g.position); g.add(m); chassi.add(g); capos.push({ g, eixo: Array.isArray(p.extras.eixo) ? new THREE.Vector3(...p.extras.eixo) : EIXOS[p.extras.eixo], ang: p.extras.ang });
  }
  const rodas = [];
  info.rodas.forEach(([x, y, z, r], i) => {
    for (const s of [1, -1]) {
      const eixo = new THREE.Group(), gira = new THREE.Group(), m = solida(malhaDe(pecas[id + (i ? '_roda_t' : '_roda_d')], mat));
      eixo.position.set(s * x, y, z);
      if (s < 0) { const vira = new THREE.Group(); vira.rotation.y = Math.PI; vira.add(m); gira.add(vira); } else gira.add(m);
      eixo.add(gira); grupo.add(eixo);
      rodas.push({ eixo, gira, r, frente: i === 0, x: s * x, y, z });
    }
  });
  return {
    id, grupo, chassi, corpo, cano, bocal, capos, rodas, info, mat, vidro, giro: 0,
    /** Sol que chega no carro (0 a 1): muda na sombra do estádio. No mundo aberto, também a claridade do céu e a luz dos postes. */
    luz(sol, claro = 1, lampada = 0) { const u = mat.userData.u; u.uSol.value = sol; if (u.uClaro) { u.uClaro.value = claro; u.uLampada.value = lampada; if (vidro) { vidro.uniforms.uClaro.value = claro; vidro.uniforms.uLampada.value = lampada; } } if (vidro) { vidro.uniforms.uSol.value = sol; vidro.uniforms.uLuz.value = 0.4 + 0.6 * claro; } },
    /** Só no mundo aberto: brilho dos faróis e das lanternas. */
    acende(farol, atras) { const a = mat.userData.u.uAcende; if (a) a.value.set(farol, atras); },
    /** Deixa ver através do carro: 1 inteiro, 0 invisível. A transparência é outro programa: mundo/frota.js deixa um exemplar pronto. */
    ve(k) {
      const some = k < 1; if (some !== mat.transparent) { mat.transparent = some; mat.needsUpdate = true; grupo.traverse(o => { if (o.material === mat) o.renderOrder = some ? 2.9 : -1; }); }
      mat.opacity = k; if (vidro) vidro.uniforms.uVe.value = k;
    },
    /** Abre o capô: 0 fechado, 1 aberto. */
    abre(k) { for (const c of capos) c.g.quaternion.setFromAxisAngle(c.eixo, c.ang * k); },
    descarta() { mat.dispose(); for (const m of mats) m.dispose(); if (vidro) vidro.dispose(); },
  };
}
