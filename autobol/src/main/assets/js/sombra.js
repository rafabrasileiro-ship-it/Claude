// Sombra dos carros. Só o chão recebe sombra e o chão é plano: então as peças são achatadas nele, na direção do sol, e pintadas de preto
// numa imagem à parte, que o chão lê uma única vez por ponto (o mapa de sombra comum faz umas 25 leituras).
import * as THREE from './lib/three.module.min.js';

const leves = new WeakMap(), vazia = new THREE.BufferGeometry();

/** Guarda uma versão da peça com poucos triângulos, só para a sombra: junta os vértices do mesmo cubinho (grao, em metros). */
export function alivia(geo, esc = 1, grao = 0.06) {
  if (leves.has(geo)) return; const p = geo.attributes.position, a = p.array, n = p.count, s = p.itemSize, k = esc / (p.normalized ? 32767 : 1) / grao, dono = new Map(), novo = new Uint32Array(n), I = geo.index ? geo.index.array : null, m = I ? I.length : n, ja = new Set(), idx = [];
  for (let i = 0; i < n; i++) { const c = ((Math.round(a[i * s] * k) + 512) * 1024 + Math.round(a[i * s + 1] * k) + 512) * 1024 + Math.round(a[i * s + 2] * k) + 512, q = dono.get(c); if (q === undefined) { dono.set(c, i); novo[i] = i; } else novo[i] = q; }
  for (let i = 0; i < m; i += 3) {
    const x = novo[I ? I[i] : i], y = novo[I ? I[i + 1] : i + 1], z = novo[I ? I[i + 2] : i + 2]; if (x === y || y === z || x === z) continue;
    const e = Math.min(x, y, z), g = Math.max(x, y, z), c = (e * 131072 + (x + y + z - e - g)) * 131072 + g; if (ja.has(c)) continue; ja.add(c); idx.push(x, y, z);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', p); g.setIndex(idx); if (!geo.boundingSphere) geo.computeBoundingSphere(); g.boundingSphere = geo.boundingSphere; leves.set(geo, g); geo.addEventListener('dispose', () => g.dispose());
}

/** A malha `para` usa os mesmos triângulos de `de`, mas com vértices próprios (a lataria amassada): a versão leve dela também acompanha o amassado. */
export function herda(de, para) { const l = leves.get(de); if (!l) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', para.attributes.position); g.setIndex(l.index); g.boundingSphere = l.boundingSphere; leves.set(para, g); }
/** Desfaz o herda. */
export function deserda(para) { const g = leves.get(para); if (!g) return; leves.delete(para); g.setIndex(null); g.deleteAttribute('position'); g.dispose(); }

/** Trecho do material do chão: quanto de sol passa no ponto p (1 = sem sombra). Some aos poucos na borda da imagem. */
export const LE_SOMBRA = `uniform sampler2D uSombra; uniform vec4 uSombraM;
  float passaSol(vec2 p) { vec2 q = (p - uSombraM.xy) * uSombraM.z, a = abs(q); return mix(textureLod(uSombra, q + 0.5, uSombraM.w).r, 1.0, smoothstep(0.45, 0.5, max(a.x, a.y))); }`;

export class Sombra {
  /** sol: direção de onde vem a luz. */
  constructor(sol) {
    this.sol = sol; this.lado = 0; this.fila = []; this.tinha = 1; this.u = { uSombra: { value: null }, uSombraM: { value: new THREE.Vector4(0, 0, 1 / 60, 1) } };
    this.cena = new THREE.Scene(); this.cena.matrixWorldAutoUpdate = false; this.cam = new THREE.Camera(); this.cam.matrixWorldAutoUpdate = false;
    this.mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, depthTest: false, depthWrite: false, vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'void main() { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); }' });
    this.junta = o => { if (!o.castShadow || !o.isMesh) return; const l = this.cena.children, i = l.length; let p = this.fila[i]; if (!p) { p = this.fila[i] = new THREE.Mesh(vazia, this.mat); p.matrixAutoUpdate = false; } p.geometry = leves.get(o.geometry) || o.geometry; p.material = o.userData.sombra || this.mat; p.frustumCulled = o.frustumCulled; p.matrixWorld = o.matrixWorld; l.push(p); };
    this.tamanho(1024); this.foca(0, 0, 30);
  }

  /** Lado da imagem em pontos. */
  tamanho(lado) {
    if (lado === this.lado) return; this.lado = lado; if (this.alvo) this.alvo.dispose(); this.tinha = 1;
    this.alvo = new THREE.WebGLRenderTarget(lado, lado, { format: THREE.RedFormat, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.u.uSombra.value = this.alvo.texture;
  }

  /** Região do chão que a imagem cobre: quadrado de meia largura `raio` em volta de (x, z), andando de ponto em ponto para não tremer. */
  foca(x, z, raio) {
    const passo = 4 * raio / this.lado, k = 1 / raio, s = this.sol; x = Math.round(x / passo) * passo; z = Math.round(z / passo) * passo; this.u.uSombraM.value.set(x, z, 0.5 * k, 1);
    this.cam.projectionMatrix.set(k, -s.x / s.y * k, 0, -x * k, 0, -s.z / s.y * k, k, -z * k, 0, 1 / 60, 0, 0, 0, 0, 0, 1); this.cam.projectionMatrixInverse.copy(this.cam.projectionMatrix).invert();
  }

  /** Redesenha a sombra de tudo o que estiver visível na cena com castShadow. A cena já tem de estar com as posições atualizadas. */
  desenha(r, cena) {
    const l = this.cena.children; l.length = 0; cena.traverseVisible(this.junta); if (!l.length && !this.tinha) return; this.tinha = l.length;
    r.setRenderTarget(this.alvo); r.render(this.cena, this.cam); r.setRenderTarget(null);
  }

  descarta() { this.alvo.dispose(); this.mat.dispose(); }
}
