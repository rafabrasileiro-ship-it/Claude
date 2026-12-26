// Estradas fora das cidades: fitas de asfalto e cascalho que acompanham o relevo, com o acostamento descendo até o terreno.
// Só as de perto são desenhadas; de longe quem aparece é a estrada pintada no terreno.
import * as THREE from '../lib/three.module.min.js';
import { AR, FIM, Pedacos, RELEVO } from './comum.js';
import { LE_SOMBRA } from '../sombra.js';

const OMBRO = 1.3, TRECHO = 12;

export class Pistas {
  constructor(chao, pistas, u) {
    const pos = [], f = [], idx = [], P = chao.P, Y = chao.Y; this.partes = []; this.longe = 450;
    for (const e of [...chao.E].reverse()) {                 // a mais importante por último: nos cruzamentos ela cobre as outras
      if (e.cidade) continue; const b0 = pos.length / 3; let L = 0;
      for (let i = 0; i < e.q; i++) {
        const k = e.o + i, a = e.o + Math.max(0, i - 1), b = e.o + Math.min(e.q - 1, i + 1); let tx = P[b * 2] - P[a * 2], tz = P[b * 2 + 1] - P[a * 2 + 1]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l; const nx = -tz, nz = tx, x = P[k * 2], z = P[k * 2 + 1], ponte = Y[k * 4 + 3] > 0; if (i) L += Math.hypot(x - P[k * 2 - 2], z - P[k * 2 - 1]);
        const fora = ponte ? 0.55 : OMBRO; for (const [s, y] of [[-e.hw - fora, null], [-e.hw, Y[k * 4]], [0, Y[k * 4 + 1]], [e.hw, Y[k * 4 + 2]], [e.hw + fora, null]]) { const px = x + nx * s, pz = z + nz * s; pos.push(px, y !== null ? y : ponte ? Y[k * 4 + (s < 0 ? 0 : 2)] : Math.min(chao.terra(px, pz) + 0.02, Y[k * 4 + (s < 0 ? 0 : 2)]), pz); f.push(s, L, e.tipo, ponte ? 1 : 0); }
      }
      for (let i = 0; i < e.q - 1; i += TRECHO) {
        const ini = idx.length, fim = Math.min(e.q - 1, i + TRECHO), c = new THREE.Box3(), v = new THREE.Vector3(); for (let j = i; j < fim; j++) for (let q = 0; q < 4; q++) { const k = b0 + j * 5 + q; idx.push(k, k + 5, k + 1, k + 1, k + 5, k + 6); }
        for (let j = i; j <= fim; j++) for (const q of [0, 4]) { const k = (b0 + j * 5 + q) * 3; c.expandByPoint(v.set(pos[k], pos[k + 1], pos[k + 2])); } const s = c.getBoundingSphere(new THREE.Sphere()); this.partes.push({ ini, n: idx.length - ini, x: s.center.x, y: s.center.y, z: s.center.z, r: s.radius });
      }
    }
    const geo = this.geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); geo.setAttribute('faixa', new THREE.BufferAttribute(new Float32Array(f), 4)); geo.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1));
    // a fita sobe ou desce conforme a mão do sistema de coordenadas: garante que a face de cima é a da frente
    this.mat = new THREE.ShaderMaterial({
      uniforms: { ...u, uPistas: { value: pistas }, uLonge: { value: this.longe } }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -50, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 faixa; varying vec3 vP; varying vec4 vF; void main() { vP = position; vF = faixa; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `precision highp sampler2DArray; varying vec3 vP; varying vec4 vF; uniform sampler2D uPistas, uChao, uLuzT, uDet; uniform sampler2DArray uMuros; uniform float uLonge; ${AR} ${LE_SOMBRA} ${RELEVO}
        void main() { float d = length(vP - cameraPosition), h = abs(vF.x), hw = vF.z < 0.5 ? 3.7 : vF.z < 1.5 ? 3.1 : 2.5; vec2 uv = (vP.xz + 1600.0) / 3200.0;
          vec4 t = texture2D(uPistas, vec2((floor(vF.z + 0.5) + clamp(vF.x / 8.0 + 0.5, 0.006, 0.994)) / 3.0, vF.y / 12.0)); vec3 g = texture2D(uDet, vP.xz * 0.19).rgb;
          vec3 b = vF.w > 0.5 ? vec3(0.42, 0.37, 0.30) * (0.5 + g.b) : texture2D(uChao, uv).rgb * 0.88 * (0.4 + 1.2 * g.g), a = mix(b, t.rgb * (vF.z > 1.5 ? vec3(0.62, 0.59, 0.55) : vec3(0.88)), t.a); vec3 l = texture2D(uLuzT, uv).rgb;
          float s = passaSol(vP.xz - uSolD.xz / uSolD.y * vP.y), sol = 1.0, vao = 1.0; vec3 br = vec3(0.0), n = vec3(0.0, 1.0, 0.0);
          if (d < 55.0) {                                            // grão do asfalto e pedrinhas da terra branca
            float terra = step(1.5, vF.z), f = smoothstep(55.0, 16.0, d) * t.a; vec2 w = vF.xy * mix(0.62, 0.48, terra); vec3 cam = vec3(w, 13.0 + terra); vec4 q = texture(uMuros, cam); a *= mix(vec3(1.0), q.rgb / mix(vec3(0.146), vec3(0.70, 0.61, 0.44), terra), f * 0.85);
            if (uRelevo > 0.5) { vec2 r = rumoDoSol(vP, n, w); vec4 e = texture(uMuros, vec3(w + r * 0.010, cam.z)); sol = mix(pegaSol(e.g, q.g, 5.0 * f, uSolD.y), pegaSol(e.a, q.a, 1.7 * f, uSolD.y), terra); vao = mix(1.0, 0.6 + 0.8 * q.a, terra * f); }
          }
          if (uRelevo > 0.5) { vec3 v = (vP - cameraPosition) / d; float f = pow(1.0 - clamp(-v.y, 0.0, 1.0), 5.0), h = pow(max(dot(normalize(uSolD - v), n), 0.0), 38.0); br = (uCeuC * l.g * l.g * (0.02 + 0.42 * f) + uSolC * l.r * l.r * s * h * (0.03 + 0.5 * f)) * t.a * (1.0 - 0.85 * step(1.5, vF.z)); }
          vec3 c = a * (luzRel(l, s * sol, vao) + farol(vP, n)) + br;
          gl_FragColor = vec4(comAr(c, vP), max(vF.w, 1.0 - smoothstep(hw + 0.55, hw + 1.28, h)) * (1.0 - smoothstep(uLonge - 90.0, uLonge - 10.0, d)));${FIM}}`,
    });
    this.malha = new Pedacos(geo, this.mat, this.partes.length); this.malha.renderOrder = 0;
  }
  escolhe(v) { const m = this.malha, l = this.longe; m.zera(); for (const p of this.partes) if (v.dist(p.x, p.y, p.z) - p.r < l && v.esfera(p.x, p.y, p.z, p.r)) m.poe(p.ini, p.n); m.pronto(); }
  descarta() { this.geo.dispose(); this.mat.dispose(); }
}
