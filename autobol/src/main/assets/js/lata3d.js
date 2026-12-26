// A lataria dos carros de futebol na tela: prende o modelo à grade de nós (amassa.js), leva para a placa de vídeo o que cada pancada fez e trinca os vidros.
import * as THREE from './lib/three.module.min.js';
import { Amassado, Grade, NOS } from './amassa.js';

const PANOS = 24, LINHAS = NOS + 1 + PANOS, prontos = new Map();      // linhas da textura: os nós, uma neutra e os vidros
const lugares = ({ geo, pos, esc }) => { const P = geo.attributes.position, s = P.itemSize, a = P.array, e = P.normalized ? esc / 32767 : esc; return { n: P.count, p: i => [a[i * s] * e + pos.x, a[i * s + 1] * e + pos.y, a[i * s + 2] * e + pos.z], chave: i => ((a[i * s] + 32768) * 65536 + a[i * s + 1] + 32768) * 65536 + a[i * s + 2] + 32768 }; };

/** Cria os atributos osso e peso: de que nós da grade cada vértice da peça depende. */
function prende(peca, g) {
  const { geo } = peca; if (geo.attributes.osso) return; const { n, p } = lugares(peca), O = new Uint8Array(n * 4), W = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) { const [x, y, z] = p(i); g.pesos(x, y, z, O, W, i * 4); } geo.setAttribute('osso', new THREE.BufferAttribute(O, 4)); geo.setAttribute('peso', new THREE.BufferAttribute(W, 4, true));
}
/** Separa os vidros soltos de uma malha: [{ v: vértices, c: centro, h: meia medida }]. */
function vidros(peca) {
  const { n, p, chave } = lugares(peca), I = peca.geo.index.array, pai = Int32Array.from({ length: n }, (_, i) => i), raiz = i => { while (pai[i] !== i) i = pai[i] = pai[pai[i]]; return i; }, ja = new Map(), l = new Map();
  for (let i = 0; i < n; i++) { const c = chave(i), j = ja.get(c); if (j === undefined) ja.set(c, i); else pai[raiz(i)] = raiz(j); } for (let i = 0; i < I.length; i += 3) { pai[raiz(I[i + 1])] = raiz(I[i]); pai[raiz(I[i + 2])] = raiz(I[i]); }
  for (let i = 0; i < n; i++) { const r = raiz(i), q = p(i); let o = l.get(r); if (!o) l.set(r, o = { v: [], a: [...q], b: [...q] }); o.v.push(i); for (let k = 0; k < 3; k++) { o.a[k] = Math.min(o.a[k], q[k]); o.b[k] = Math.max(o.b[k], q[k]); } }
  return [...l.values()].map(o => ({ v: o.v, c: o.a.map((q, k) => (q + o.b[k]) / 2), h: o.a.map((q, k) => Math.max(0.02, (o.b[k] - q) / 2)) }));
}
const longe = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Deixa um carro pronto para amassar. O primeiro modelo de cada carro (o leve) manda na grade e na lista de vidros; o completo segue a mesma. */
export function prendeCarro({ pecas, extras }, id) {
  const corpo = pecas[id], vid = pecas[id + '_vidro']; let q = prontos.get(id);
  if (!q) { const b = corpo.geo.boundingBox, e = corpo.esc, c = corpo.pos, caixa = [b.min.x * e + c.x, b.min.y * e + c.y, b.min.z * e + c.z, b.max.x * e + c.x, b.max.y * e + c.y, b.max.z * e + c.z]; q = { g: new Grade(caixa, extras[id].rodas), panos: null }; prontos.set(id, q); }
  for (const k in pecas) if (k === id || k.startsWith(id + '_capo') || k === id + '_vidro') prende(pecas[k], q.g);
  if (vid && !vid.geo.attributes.vid) {
    const l = vidros(vid), V = new Uint8Array(vid.geo.attributes.position.count * 4), primeiro = !q.panos; if (primeiro) q.panos = l.sort((a, b) => b.v.length - a.v.length).slice(0, PANOS).map(o => ({ c: o.c, h: o.h, luz: Math.hypot(...o.h) < 0.17 }));
    for (const o of l) { let k = -1, d = 0.45; q.panos.forEach((r, i) => { const s = longe(r.c, o.c) + 0.5 * longe(r.h, o.h); if (s < d) { d = s; k = i; } }); for (const i of o.v) V[i * 4] = k + 1; } vid.geo.setAttribute('vid', new THREE.BufferAttribute(V, 4));
  }
  return q;
}

export class Lata {
  /** duro: 1 sem proteção; menos com a blindagem da oficina. */
  constructor(id, duro = 1) { this.q = prontos.get(id); this.a = new Amassado(this.q.g, duro); this.d = new Float32Array(LINHAS * 16); this.tex = new THREE.DataTexture(this.d, 4, LINHAS, THREE.RGBAFormat, THREE.FloatType); this.panos = new Uint8Array(PANOS); this.usada = false; this.sorte = Math.random() * 900 | 0; }

  /** Pancada no mundo: ponto (x, z), rumo para dentro do carro (nx, nz) e força g. s: onde o carro está. Devolve { D, x, z }: o que amassou e onde, visto do carro. */
  bate(s, x, z, nx, nz, g, largo) {
    const S = Math.sin(s.h), C = Math.cos(s.h), dx = x - s.x, dz = z - s.z, { ini, fim } = this.q.g, lx = dx * C - dz * S, lz = dx * S + dz * C, bx = nx * C - nz * S, bz = nx * S + nz * C, alto = Math.max(0.62, ini[1] + 0.28 * (fim[1] - ini[1]) * (ini[1] > 0.6 ? 1.4 : 1)), px = Math.min(fim[0], Math.max(ini[0], lx)), pz = Math.min(fim[2], Math.max(ini[2], lz));
    const D = this.a.bate(px, alto, pz, bx, 0, bz, g, largo); if (D > 0.055) this.estilhaca([px, alto, pz], D); return { D, x: px, z: pz };
  }
  /** Vidros: a lente perto da pancada quebra; a janela trinca numa pancada forte e perde um pedaço numa muito forte. */
  estilhaca(p, D) { this.q.panos.forEach((q, k) => { const d = Math.hypot(...p.map((v, i) => Math.max(0, Math.abs(v - q.c[i]) - q.h[i]))), n = q.luz ? (d < 0.40 ? 2 : 0) : D > 0.13 && d < 0.55 + D * 3 ? (this.panos[k] && D > 0.20 ? 2 : 1) : 0; if (n > this.panos[k]) { this.panos[k] = n; this.vidrou = true; } }); }

  /** Anda o tempo; quando algo mudou, atualiza a textura. */
  quadro(dt) {
    const v = this.a.versao, anda = this.a.passo(dt); if (!anda && v === this.visto) return; this.visto = this.a.versao; const { d } = this; this.a.escreve(d);
    this.q.panos.forEach((q, k) => { const o = (NOS + 1 + k) * 16, s = n => { const a = Math.sin((this.sorte + k * 37 + n * 11.3) * 12.9898) * 43758.5453; return a - Math.floor(a) - 0.5; }; d[o] = this.panos[k]; d[o + 1] = s(4) * 10; d[o + 2] = q.luz ? 1 : 0; for (let j = 0; j < 3; j++) { d[o + 4 + j] = q.c[j] + s(j) * q.h[j] * 1.1; d[o + 8 + j] = q.c[j]; d[o + 12 + j] = q.h[j]; } });
    this.tex.needsUpdate = true;
  }
  /** Liga os materiais do carro à textura desta lataria. */
  liga({ mat, vidro }) { this.usada = true; for (const u of [mat.userData.u, vidro && vidro.uniforms]) if (u) { u.uNos.value = this.tex; u.uAmassa.value = 1; if (u.uLinhaV) u.uLinhaV.value = NOS; } }
  descarta() { this.tex.dispose(); }
}
