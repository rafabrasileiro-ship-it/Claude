// Leitor mínimo de .glb: só o que os scripts de arte/ escrevem (peças com vetores compactos, sem animação).
import * as THREE from './lib/three.module.min.js';

const TIPOS = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const ITENS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const NOMES = { POSITION: 'position', NORMAL: 'normal', COLOR_0: 'cor', _PBR: 'pbr', _MAT: 'mat', _DET: 'det', TEXCOORD_0: 'uv' };

export async function carregaGlb(url) {
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(url + ': ' + resp.status);
  return leGlb(await resp.arrayBuffer());
}

/** Devolve { pecas: { nome: { geo, pos, esc, extras } }, extras }. */
export function leGlb(buf) {
  const dv = new DataView(buf), nj = dv.getUint32(12, true);
  const g = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, nj))), base = 28 + nj;
  const atrib = i => {
    const a = g.accessors[i], bv = g.bufferViews[a.bufferView], T = TIPOS[a.componentType];
    const itens = bv.byteStride ? bv.byteStride / T.BYTES_PER_ELEMENT : ITENS[a.type];
    return new THREE.BufferAttribute(new T(buf, base + bv.byteOffset, a.count * itens), itens, !!a.normalized);
  };
  const pecas = {};
  for (const no of g.nodes) {
    const p = g.meshes[no.mesh].primitives[0], geo = new THREE.BufferGeometry();
    for (const k in p.attributes) geo.setAttribute(NOMES[k] || k.toLowerCase(), atrib(p.attributes[k]));
    if (p.indices !== undefined) geo.setIndex(atrib(p.indices));
    if (p.attributes.POSITION !== undefined) {
      const m = g.accessors[p.attributes.POSITION], q = v => v / 32767;
      geo.boundingBox = new THREE.Box3(new THREE.Vector3(...m.min.map(q)), new THREE.Vector3(...m.max.map(q)));
      geo.boundingSphere = geo.boundingBox.getBoundingSphere(new THREE.Sphere());
    }
    pecas[no.name] = { geo, pos: new THREE.Vector3(...no.translation), esc: no.scale[0], extras: no.extras || null };
  }
  return { pecas, extras: g.scenes[0].extras || {} };
}

/** Tira da memória da placa de vídeo tudo o que está dentro de `raiz`: formas, materiais e texturas. */
export function limpa(raiz) {
  const some = v => { if (v && v.isTexture) v.dispose(); };
  raiz.traverse(o => {
    if (o.geometry) o.geometry.dispose();
    for (const m of [].concat(o.material || [])) { Object.values(m).forEach(some); for (const u of [m.uniforms, m.userData.u]) if (u) for (const k in u) some(u[k] && u[k].value); m.dispose(); }
  });
}

/** Malha pronta a partir de uma peça, já com a escala e o centro dela. */
export function malhaDe(peca, material) {
  const m = new THREE.Mesh(peca.geo, material);
  m.position.copy(peca.pos); m.scale.setScalar(peca.esc);
  return m;
}
