// Leitor dos modelos 3D em .json escritos pelos scripts de arte/ (o formato está explicado em arte/empacota.py).
import * as THREE from './lib/three.module.min.js';

const TIPOS = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const ITENS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const NOMES = { POSITION: 'position', NORMAL: 'normal', COLOR_0: 'cor', _PBR: 'pbr', _EXT: 'ext', _MAT: 'mat', _DET: 'det', TEXCOORD_0: 'uv' };

export async function carregaModelo(url) {
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(url + ': ' + resp.status);
  return leModelo(await resp.json());
}

function deBase64(t) {
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(t);
  const s = atob(t), n = s.length, b = new Uint8Array(n);
  for (let i = 0; i < n; i++) b[i] = s.charCodeAt(i);
  return b;
}

const abreGzip = async b => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());

/** Desfaz a arrumação dos vetores: cada um vem separado por byte e só com a diferença para o vizinho. */
export async function vetores(g) {
  const cru = g.gz ? await abreGzip(deBase64(g.dados)) : deBase64(g.dados), buf = new ArrayBuffer(g.buffers[0].byteLength), fora = new Uint8Array(buf); let p = 0;
  for (const a of g.accessors) {
    const v = g.bufferViews[a.bufferView], T = TIPOS[a.componentType], s = v.byteStride || T.BYTES_PER_ELEMENT * ITENS[a.type], n = v.byteLength / s, o = v.byteOffset;
    if (v.target === 34963) {                                    // lista de índices
      const idx = new T(buf, o, n); let x = 0;
      for (let i = 0; i < n; i++) {
        let z = cru[p + i] | cru[p + n + i] << 8; if (s === 4) z |= cru[p + 2 * n + i] << 16 | cru[p + 3 * n + i] << 24;
        x += (z >>> 1) ^ -(z & 1); idx[i] = x;
      }
    } else for (let k = 0; k < s; k++) {
      let x = 0; const e = p + k * n;
      for (let i = 0, q = o + k; i < n; i++, q += s) { x = (x + cru[e + i]) & 255; fora[q] = x; }
    }
    p += n * s;
  }
  return buf;
}

/** Devolve { pecas: { nome: { geo, pos, esc, extras } }, extras }. */
export async function leModelo(g) {
  const buf = await vetores(g);
  const atrib = i => {
    const a = g.accessors[i], bv = g.bufferViews[a.bufferView], T = TIPOS[a.componentType];
    const itens = bv.byteStride ? bv.byteStride / T.BYTES_PER_ELEMENT : ITENS[a.type];
    return new THREE.BufferAttribute(new T(buf, bv.byteOffset, a.count * itens), itens, !!a.normalized);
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

/** Peça que se mexe no campo: faz sombra e é desenhada antes do estádio, para o que fica atrás dela não ser calculado à toa. */
export const solida = m => { m.castShadow = true; m.renderOrder = -1; return m; };
