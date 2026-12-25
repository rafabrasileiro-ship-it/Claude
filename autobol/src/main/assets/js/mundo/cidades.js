// Cidades, sítios, pontes e muros: paredes com textura em camadas, janelas e portas de um atlas de fachadas, grades recortadas. A luz já vem pronta.
import * as THREE from '../lib/three.module.min.js';
import { AR, FIM, Pedacos, RECORTE, pontos } from './comum.js';
import { LE_SOMBRA } from '../sombra.js';
import { medida } from './pacote.js';

const LADO_MURO = 512;
/** Texturas de parede empilhadas numa imagem só viram uma textura em camadas. */
export function camadas(img, lado = LADO_MURO, aniso = 4) {
  const n = Math.round(img.height / img.width), d = new Uint8Array(lado * lado * 4 * n); for (let i = 0; i < n; i++) d.set(pontos(img, lado, lado, 0, i * img.width, img.width, img.width), i * lado * lado * 4);
  const t = new THREE.DataArrayTexture(d, lado, lado, n); t.format = THREE.RGBAFormat; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true; t.onUpdate = () => { t.image.data = null; t.onUpdate = null; }; return t;
}

const VERT = `attribute vec2 luz; attribute vec4 cor; varying vec3 vP; varying vec2 vU, vL; varying vec4 vC; uniform float uEscUv;
  void main() { vec4 p = modelMatrix * vec4(position, 1.0); vP = p.xyz; vU = uv * uEscUv; vL = luz; vC = vec4(pow(cor.rgb * 1.3, vec3(2.2)), cor.a * 255.0); gl_Position = projectionMatrix * viewMatrix * p; }`;

export class Cidades {
  constructor(pacotes, tex, u) {
    this.grupo = new THREE.Group(); this.grupo.matrixAutoUpdate = false; this.itens = []; this.perto = [2800, 650, 150]; const uni = (esc, ex) => ({ ...u, uEscUv: { value: esc }, ...ex });
    this.mats = {
      muro: new THREE.ShaderMaterial({ uniforms: uni(1 / 512, { uMuros: { value: tex.muros }, uLuzM: { value: tex.luzParede } }), vertexShader: VERT, fragmentShader: `precision highp sampler2DArray; varying vec3 vP; varying vec2 vU, vL; varying vec4 vC; uniform sampler2DArray uMuros; uniform sampler2D uLuzM; ${AR}
        void main() { vec3 a = texture(uMuros, vec3(vU, floor(vC.a + 0.5))).rgb * vC.rgb; vec3 c = a * (luzDe(texture2D(uLuzM, vL).rgb, 1.0) + farol(vP, normalize(cross(dFdx(vP), dFdy(vP))))); gl_FragColor = vec4(comAr(c, vP), 1.0);${FIM}}` }),
      muro_chao: new THREE.ShaderMaterial({ uniforms: uni(1 / 512, { uMuros: { value: tex.muros }, uLuzM: { value: tex.luzChao } }), vertexShader: VERT, fragmentShader: `precision highp sampler2DArray; varying vec3 vP; varying vec2 vU, vL; varying vec4 vC; uniform sampler2DArray uMuros; uniform sampler2D uLuzM; ${AR} ${LE_SOMBRA}
        void main() { vec3 a = texture(uMuros, vec3(vU, floor(vC.a + 0.5))).rgb * vC.rgb; float s = passaSol(vP.xz - uSolD.xz / uSolD.y * vP.y); a *= 0.80; vec3 c = a * (luzDe(texture2D(uLuzM, vL).rgb, s) + farol(vP, vec3(0.0, 1.0, 0.0))); gl_FragColor = vec4(comAr(c, vP), 1.0);${FIM}}` }),
      vao: new THREE.ShaderMaterial({ uniforms: uni(1 / 8192, { uFach: { value: tex.fachadas }, uLuzM: { value: tex.luzParede } }), vertexShader: VERT, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -8, ...RECORTE, side: THREE.FrontSide, fragmentShader: `varying vec3 vP; varying vec2 vU, vL; varying vec4 vC; uniform sampler2D uFach, uLuzM; uniform samplerCube uAmb; uniform float uAmbF, uNoite; ${AR}
        void main() { vec4 t = texture2D(uFach, vU); float vid = (1.0 - smoothstep(0.08, 0.20, abs(t.a - 0.502))) * (1.0 - smoothstep(0.32, 0.44, t.r)), par = 1.0 - smoothstep(0.12, 0.34, t.a), cob = 1.0 - par * smoothstep(0.47, 0.55, t.r); if (cob < 0.02) discard; vec3 a = t.rgb * mix(vec3(1.0), vC.rgb * 1.706, par), n = normalize(cross(dFdx(vP), dFdy(vP))), l = luzDe(texture2D(uLuzM, vL).rgb, 1.0) + farol(vP, n), c = a * l;
          // na borda do recorte a transparência também passa por 0,5: só é vidro se não houver recorte colado, senão a janela acesa ganhava contorno branco
          vec2 dx = dFdx(vU), dy = dFdy(vU), o = 1.5 * max(vec2(1.0 / 2048.0, 1.0 / 944.0), abs(dx) + abs(dy)); if (vid > 0.01) vid *= smoothstep(0.30, 0.45, min(min(textureGrad(uFach, vU + vec2(o.x, 0.0), dx, dy).a, textureGrad(uFach, vU - vec2(o.x, 0.0), dx, dy).a), min(textureGrad(uFach, vU + vec2(0.0, o.y), dx, dy).a, textureGrad(uFach, vU - vec2(0.0, o.y), dx, dy).a)));
          if (vid > 0.01) { vec3 v = normalize(vP - cameraPosition); float f = 0.06 + 0.94 * pow(1.0 - max(0.0, -dot(v, n)), 5.0); c += textureCube(uAmb, reflect(v, n)).rgb * uAmbF * f * vid; float ac = step(1.0 - uNoite * 0.62, vC.a / 255.0); c += vec3(1.0, 0.27, 0.022) * (0.26 + 1.7 * t.g) * (0.72 + 0.56 * fract(vC.a * 0.137)) * ac * vid * uNoite; }
          gl_FragColor = vec4(comAr(c, vP), cob);${FIM}}` }),
      grade: new THREE.ShaderMaterial({ uniforms: uni(1 / 8192, { uFach: { value: tex.fachadas }, uLuzM: { value: tex.luzParede } }), vertexShader: VERT, ...RECORTE, fragmentShader: `varying vec3 vP; varying vec2 vU, vL; varying vec4 vC; uniform sampler2D uFach, uLuzM; ${AR}
        void main() { vec4 t = texture2D(uFach, vU); float al = clamp((t.a - 0.36) / max(fwidth(t.a), 0.0001) + 0.5, 0.0, 1.0); if (al < 0.02) discard; vec3 c = t.rgb * vC.rgb * (luzDe(texture2D(uLuzM, vL).rgb, 1.0) + farol(vP, vec3(0.0, 1.0, 0.0))); gl_FragColor = vec4(comAr(c, vP), al);${FIM}}` }),
    };
    for (const nome in pacotes) {
      const { v, extra } = pacotes[nome], [ox, oy, oz] = extra.o;
      for (const g in extra.g) {
        const n = v[g + '_p'].q, geo = new THREE.BufferGeometry(), uv = (g.endsWith('_chao') ? Float32Array : Uint16Array).from(v[g + '_uv'].a) /* a rua comprida passa de 16 bits */, st = Uint16Array.from(v[g + '_st'].a), c = Uint8Array.from(v[g + '_c'].a), I = v[g + '_i'].a;
        geo.setAttribute('position', new THREE.BufferAttribute(medida(v[g + '_p']), 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setAttribute('luz', new THREE.BufferAttribute(st, 2, true)); geo.setAttribute('cor', new THREE.BufferAttribute(c, 4, true)); geo.setIndex(new THREE.BufferAttribute(n < 65536 ? Uint16Array.from(I) : Uint32Array.from(I), 1));
        const m = new Pedacos(geo, this.mats[g], extra.g[g].length); m.position.set(ox, oy, oz); m.updateMatrix(); m.matrixWorld.copy(m.matrix); m.renderOrder = g === 'muro_chao' ? 0.4 : g === 'grade' ? 0.3 : 0.1; m.name = nome + '_' + g; const partes = extra.g[g].map(([p, b, ini, q, x, y, z, r]) => ({ p, ini, n: q, x: x + ox, y: y + oy, z: z + oz, r })); this.itens.push({ m, partes, nome, chao: g === 'muro_chao' }); this.grupo.add(m);
      }
    }
  }
  escolhe(v) { const L = this.perto; for (const { m, partes, chao } of this.itens) { m.zera(); for (const p of partes) if (v.dist(p.x, p.y, p.z) - p.r < (chao ? L[0] : L[p.p]) && v.esfera(p.x, p.y, p.z, p.r)) m.poe(p.ini, p.n); m.pronto(); } }
  descarta() { for (const { m } of this.itens) m.geometry.dispose(); for (const k in this.mats) this.mats[k].dispose(); }
}
