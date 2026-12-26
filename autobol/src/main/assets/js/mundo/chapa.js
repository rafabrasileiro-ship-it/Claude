// O desenho da lataria batida: cada vértice do modelo segue os quatro nós mais perto da peça dele (molde.js), e a conta é feita na placa de vídeo.
// O JavaScript só calcula, por nó, para onde ele foi e quanto girou e amassou em volta (uma textura pequena por carro batido).
import * as THREE from '../lib/three.module.min.js';
import { COMUM, PECAS } from './molde.js';
import { PARADA, SOLTA } from './lataria.js';

/** Pontos da textura por nó: três linhas da matriz e uma do estrago (amassado, riscado, quanto a chapa em volta andou). */
const LADO = 4, PORTA0 = PECAS.indexOf('porta_de'), MOLDURA = 10, RODA0 = PECAS.indexOf('roda_0'), EPS = 0.16, nulo = new THREE.DataTexture(new Float32Array(16), 4, 1, THREE.RGBAFormat, THREE.FloatType); nulo.needsUpdate = true;
/** As mesmas para todos os carros: dobras (rg) e por onde a tinta sai (b); linhas, inclinação e distância dos cacos do vidro. */
export const CHAPA = { value: null }, TRINCADO = { value: null };
let pedida = null;
const poeEm = (onde, url, repete) => new Promise((ok, erro) => new THREE.TextureLoader().load(url, t => { t.colorSpace = THREE.NoColorSpace; if (repete) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; onde.value = t; ok(t); }, undefined, () => erro(new Error(url))));
export function carregaChapa() { return pedida ||= Promise.all([poeEm(CHAPA, 'tex/chapa.jpg', true), poeEm(TRINCADO, 'tex/trinca.webp', false)]).catch(e => { pedida = null; throw e; }); }

/** Uniformes que todo material de carro tem (ver carro3d.js). uCaixa: centro e escala da malha, para achar o lugar de fábrica do vértice. */
export const uniformes = () => ({ uNos: { value: nulo }, uAmassa: { value: 0 }, uCaixa: { value: new THREE.Vector4(0, 0, 0, 1) }, uLuzes: { value: new THREE.Vector4(1, 1, 1, 1) }, uChapa: CHAPA, uTrinca: TRINCADO });

/** Vértice: segueNos(posição, normal) entorta os dois. vDano: amassado, riscado, quanto a chapa em volta andou, 1 se não segue nó nenhum; vRep e vRepN: lugar e normal de fábrica. */
export const SEGUE = `attribute vec4 osso, peso; uniform highp sampler2D uNos; uniform float uAmassa; uniform vec4 uCaixa; varying vec4 vDano; varying highp vec3 vRep; varying vec3 vRepN;
float vinca(vec3 x) { float a = dot(x, vec3(1.7, 2.7, 4.5)) + 0.30 * sin(dot(x, vec3(2.3, -1.9, 3.7))), b = dot(x, vec3(-3.1, 2.1, 6.3)) + 0.26 * sin(dot(x, vec3(4.1, 2.2, -1.4))); return (abs(fract(a) - 0.5) * 4.0 - 1.0) * 0.6 + (abs(fract(b) - 0.5) * 4.0 - 1.0) * 0.4; }
void segueNos(inout vec3 p, inout vec3 n) {
  vRep = p * uCaixa.w + uCaixa.xyz; vRepN = n; vDano = vec4(0.0);
  if (peso.x == 0.0) {                                       // roda, canhão, carro da garagem: não segue nó nenhum, mas a altura do chão conta para o reflexo e a poeira
#ifdef MUNDO
    vRep.y = 0.34 + dot(vec3(modelMatrix[0].y, modelMatrix[1].y, modelMatrix[2].y), p);
#else
    vRep.y = (modelMatrix * vec4(p, 1.0)).y;
#endif
    vDano.w = 1.0; return; }
  if (uAmassa < 0.5) return;
  vec4 a = vec4(0.0), b = a, c = a; for (int i = 0; i < 4; i++) { int k = int(osso[i] + 0.5); float w = peso[i]; if (w > 0.0) { a += texelFetch(uNos, ivec2(0, k), 0) * w; b += texelFetch(uNos, ivec2(1, k), 0) * w; c += texelFetch(uNos, ivec2(2, k), 0) * w; vDano += texelFetch(uNos, ivec2(3, k), 0) * w; } }
  vec4 q = vec4(vRep, 1.0); vec3 d = vec3(dot(a, q), dot(b, q), dot(c, q)); if (vDano.x > 0.02) { vec3 u = vec3(vRep.x, vRep.y - 0.55, 0.0); d += u / (length(u) + 0.25) * vinca(vRep) * 0.036 * vDano.x; }
  a.x += 1.0; b.y += 1.0; c.z += 1.0; n = vec3(dot(cross(b.xyz, c.xyz), n), dot(cross(c.xyz, a.xyz), n), dot(cross(a.xyz, b.xyz), n)); p += d / uCaixa.w;
}`;

/** Pedaço: dobra a normal e tira a tinta. Usa vDano, vRep e vRepN. */
export const DOBRA = `varying vec4 vDano; varying highp vec3 vRep; varying vec3 vRepN; uniform sampler2D uChapa; uniform mat3 normalMatrix; float vRisco = 0.0, vMetal = 0.0;
void dobraChapa(inout vec3 n, vec3 plano) {
  highp vec3 dx = dFdx(vRep), dy = dFdy(vRep); if (vDano.x + vDano.y < 0.012) return;
  vec3 a = abs(normalize(vRepN)); a *= a; a *= a; a /= a.x + a.y + a.z; const float F = 1.35; vec3 t = vec3(0.0), g = vec3(0.0); float r = 0.0;
  if (a.x > 0.06) { t = textureGrad(uChapa, vRep.zy * F, dx.zy * F, dy.zy * F).rgb; g.zy += (t.rg * 2.0 - 1.0) * a.x; r += t.b * a.x; } if (a.y > 0.06) { t = textureGrad(uChapa, vRep.zx * F + 0.37, dx.zx * F, dy.zx * F).rgb; g.zx += (t.rg * 2.0 - 1.0) * a.y; r += t.b * a.y; } if (a.z > 0.06) { t = textureGrad(uChapa, vRep.xy * F + 0.71, dx.xy * F, dy.xy * F).rgb; g.xy += (t.rg * 2.0 - 1.0) * a.z; r += t.b * a.z; }
  float k = clamp(vDano.x, 0.0, 1.0); n = normalize(mix(n, plano, smoothstep(0.10, 0.55, k) * 0.62)); n = normalize(n - normalMatrix * g * (0.85 * k + 0.10 * min(vDano.y, 1.0)));
  float s = min(vDano.y, 0.8) * 0.62 + k * k * 0.14, longe = smoothstep(4.0, 26.0, max(length(dx), length(dy)) * F * 512.0), m = s * 0.55;      // de longe os riscos somem num pixel: fica a parte da tinta que saiu
  vRisco = mix(smoothstep(1.0 - s, 1.0 - s + 0.12, r) * step(0.004, s), s * 0.8, longe); vMetal = mix(smoothstep(1.0 - m, 1.0 - m + 0.14, r) * step(0.05, s), m * 0.7, longe);
}`;

/** Vidro: devolve a força da trinca no ponto, inclina a normal de cada caco e joga fora o que já caiu (arte/trinca.py faz o desenho). */
export const TRINCA = `uniform sampler2D uTrinca; flat varying vec4 vPano, vBate, vMeio, vTam; varying highp vec3 vRep; varying vec3 vRepN; varying vec4 vDano;
float acaso(float x) { return fract(sin(x * 91.17) * 43758.55); }
vec2 noPano(vec3 v) { return vTam.x <= vTam.y && vTam.x <= vTam.z ? v.zy : vTam.z <= vTam.y || vTam.y > 0.10 ? v.xy : v.xz; }
float trinca(inout vec3 n) {
  if (vPano.x < 0.5) return 0.0; highp vec2 q = noPano(vRep - vBate.xyz); float s = vPano.y; vec2 e = abs(noPano(vRep - vMeio.xyz)) / max(noPano(vTam.xyz), vec2(0.01)), u = mat2(cos(s), sin(s), -sin(s), cos(s)) * q / 1.7 + 0.5; vec3 t = texture2D(uTrinca, u).rgb;
  if (vPano.x > 2.5 || (vPano.z > 0.5 && vPano.x > 1.5)) { vec2 l = noPano(vRep) * 9.0 + s; float dente = max(abs(fract(l.x) - 0.5), abs(fract(l.y * 1.3) - 0.5)) * 2.0; if (max(e.x, e.y) < 0.985 - 0.20 * dente * dente) discard; return 0.35; }
  if (vPano.x > 1.5 && t.b * 0.85 < 0.12 + 0.07 * acaso(s + 3.0)) discard; float ate = vPano.x > 1.5 ? 0.84 : 0.34 + 0.30 * acaso(s), a = 1.0 - smoothstep(ate * 0.6, ate, length(q)), g = t.g * 6.2832; vec3 b = normalize(cross(n, vec3(0.05, 1.0, 0.12)));
  n = normalize(n + (b * cos(g) + cross(b, n) * sin(g)) * 0.075 * a); return t.r * a;
}`;

/* ---------------------------------------------------------------- vértices presos aos nós */
const receitas = new WeakMap();
/** Listas prontas de um molde: lugares dos nós (com quatro a mais por porta, para a moldura da janela), vizinhos de cada um e a conta que não muda. */
function receita(m) {
  let r = receitas.get(m); if (r) return r; const n = m.n, X = [...m.X], dono = [...m.dono], T = m.e.teto, mold = [];
  m.pecas.forEach(p => { if (p.p < PORTA0 || p.p >= PORTA0 + 4 || !p.n1) return; const i = n + mold.length * 4, q = p.nome.at(-1) === 'e' ? 1 : -1; for (const [k, sobe] of [[1, 0], [3, 0], [1, 1], [3, 1]]) { const j = (p.n0 + k) * 3, z = X[j + 2], t = T.reduce((a, b) => Math.abs(b[0] - z) < Math.abs(a[0] - z) ? b : a); X.push(sobe ? q * t[1] : X[j], sobe ? t[2] : X[j + 1], z); dono.push(p.p + MOLDURA); } mold.push({ p: p.p, i }); });
  const N = dono.length, linhas = N + m.vidros.length, D = (a, b) => Math.hypot(X[a * 3] - X[b * 3], X[a * 3 + 1] - X[b * 3 + 1], X[a * 3 + 2] - X[b * 3 + 2]), viz = [], Qi = new Float64Array(n * 9);
  for (let i = 0; i < n; i++) {                              // vizinhos da mesma peça e a inversa da soma deles
    const l = []; for (let j = 0; j < n; j++) if (j !== i && dono[j] === dono[i]) l.push([D(i, j), j]); l.sort((a, b) => a[0] - b[0]); l.length = Math.min(l.length, 9); const k = 3 / Math.max(1, l.length), v = l.map(([d, j]) => ({ j, w: k / (d * d), x: X[j * 3] - X[i * 3], y: X[j * 3 + 1] - X[i * 3 + 1], z: X[j * 3 + 2] - X[i * 3 + 2] })); viz.push(v);
    let xx = EPS, yy = EPS, zz = EPS, xy = 0, xz = 0, yz = 0; for (const { w, x, y, z } of v) { xx += w * x * x; yy += w * y * y; zz += w * z * z; xy += w * x * y; xz += w * x * z; yz += w * y * z; } const a = yy * zz - yz * yz, b = xz * yz - xy * zz, c = xy * yz - xz * yy, d = 1 / (xx * a + xy * b + xz * c); Qi.set([a * d, b * d, c * d, b * d, (xx * zz - xz * xz) * d, (xy * xz - xx * yz) * d, c * d, (xy * xz - xx * yz) * d, (xx * yy - xy * xy) * d], i * 9);
  }
  const roda = Array.from({ length: n }, (_, i) => { const l = []; for (let j = 0; j < n; j++) if (D(i, j) < 0.85) l.push(j); return l; }), porPeca = []; dono.forEach((p, i) => { (porPeca[p] ||= []).push(i); }); r = { m, n, N, linhas, X, viz, roda, Qi, porPeca, mold, caixas: m.vidros.map(q => ({ c: [q.x, q.y, q.z], h: [0.3, 0.2, 0.3] })) };
  for (const q of mold) q.nos = [0, 1, 2, 3].map(k => pesos(r, X[(q.i + k) * 3], X[(q.i + k) * 3 + 1], X[(q.i + k) * 3 + 2], 0)); receitas.set(m, r); return r;
}
const PI = new Int32Array(5), PD = new Float64Array(5);
/** Os quatro nós da peça p que mandam no ponto e o peso de cada um. */
function pesos(r, x, y, z, p) {
  const L = r.porPeca[p] || r.porPeca[0], X = r.X, k = Math.min(5, L.length); PD.fill(1e9); for (const i of L) { const a = X[i * 3] - x, b = X[i * 3 + 1] - y, c = X[i * 3 + 2] - z, d = a * a + b * b + c * c; if (d >= PD[k - 1]) continue; let j = k - 1; while (j > 0 && PD[j - 1] > d) { PD[j] = PD[j - 1]; PI[j] = PI[j - 1]; j--; } PD[j] = d; PI[j] = i; }
  const R = Math.sqrt(PD[k - 1]) * (k < 5 ? 1.25 : 1) + 1e-6, s = []; let t = 0; for (let j = 0; j < Math.min(4, k); j++) { const w = Math.max(0, 1 - Math.sqrt(PD[j]) / R) ** 2 + 1e-9; s.push([PI[j], w]); t += w; } for (const q of s) q[1] /= t; return s;
}
/** Prende uma peça do modelo aos nós: cria os atributos osso e peso, que valem para todos os carros iguais. */
export function prende(peca, m) {
  const { geo, pos, esc } = peca; if (!geo || geo.attributes.osso) return; const r = receita(m), P = geo.attributes.position, E = geo.attributes.ext, n = P.count, s = P.itemSize, a = P.array, e = P.normalized ? esc / 32767 : esc, O = new Uint8Array(n * 4), W = new Uint8Array(n * 4), ja = new Map();
  for (let i = 0; i < n; i++) {
    const p = E ? E.array[i * E.itemSize + 2] : 0; if (p >= RODA0 && p < PORTA0 + MOLDURA) continue; const x = a[i * s], y = a[i * s + 1], z = a[i * s + 2], c = ((x + 32768) * 65536 + y + 32768) * 65536 + z + 32768, j = ja.get(c); if (j !== undefined && E.array[j * E.itemSize + 2] === p) { for (let k = 0; k < 4; k++) { O[i * 4 + k] = O[j * 4 + k]; W[i * 4 + k] = W[j * 4 + k]; } continue; } ja.set(c, i);
    const l = pesos(r, x * e + pos.x, y * e + pos.y, z * e + pos.z, p); let t = 255; l.forEach(([q, w], k) => { O[i * 4 + k] = q; const v = k ? Math.round(w * 255) : 0; W[i * 4 + k] = v; t -= v; }); W[i * 4] = Math.max(1, t);
  }
  geo.setAttribute('osso', new THREE.BufferAttribute(O, 4)); geo.setAttribute('peso', new THREE.BufferAttribute(W, 4, true));
}
/** Vidros: além de seguir os nós, cada vértice sabe de que vidro é (o número da linha dele na textura). */
export function prendeVidro(peca, m) {
  const { geo, pos, esc } = peca; if (!geo || geo.attributes.vid) return; prende(peca, m); const r = receita(m), P = geo.attributes.position, n = P.count, s = P.itemSize, a = P.array, e = P.normalized ? esc / 32767 : esc, I = geo.index.array, pai = new Int32Array(n), raiz = i => { while (pai[i] !== i) i = pai[i] = pai[pai[i]]; return i; }, lugar = new Map(), ilhas = new Map(), V = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) { pai[i] = i; const c = ((a[i * s] + 32768) * 65536 + a[i * s + 1] + 32768) * 65536 + a[i * s + 2] + 32768, j = lugar.get(c); if (j === undefined) lugar.set(c, i); else pai[raiz(i)] = raiz(j); } for (let i = 0; i < I.length; i += 3) { const q = raiz(I[i]); pai[raiz(I[i + 1])] = q; pai[raiz(I[i + 2])] = raiz(I[i]); }
  for (let i = 0; i < n; i++) { const q = raiz(i), x = [0, 1, 2].map(k => a[i * s + k] * e + pos.getComponent(k)); let c = ilhas.get(q); if (!c) ilhas.set(q, c = { a: [...x], b: [...x], v: [] }); c.v.push(i); for (let k = 0; k < 3; k++) { c.a[k] = Math.min(c.a[k], x[k]); c.b[k] = Math.max(c.b[k], x[k]); } }
  const tam = []; for (const c of ilhas.values()) { const meio = c.a.map((q, k) => (q + c.b[k]) / 2), grande = Math.hypot(...c.a.map((q, k) => c.b[k] - q)) > 0.34; let b = 1e9, k = 0; m.vidros.forEach((q, i) => { if (q.luz === grande) return; const d = Math.hypot(q.x - meio[0], q.y - meio[1], q.z - meio[2]); if (d < b) { b = d; k = i; } }); for (const i of c.v) V[i * 4] = k; const t = tam[k] ||= { a: [...c.a], b: [...c.b] }; for (let j = 0; j < 3; j++) { t.a[j] = Math.min(t.a[j], c.a[j]); t.b[j] = Math.max(t.b[j], c.b[j]); } }
  tam.forEach((t, k) => { r.caixas[k] = { c: t.a.map((q, j) => (q + t.b[j]) / 2), h: t.a.map((q, j) => Math.max(0.02, (t.b[j] - q) / 2)) }; }); geo.setAttribute('vid', new THREE.BufferAttribute(V, 4));
}

/** Lâmpadas de um modelo já preso aos nós: [farol esquerdo, farol direito, lanternas da esquerda, lanternas da direita]. Cada uma guarda o lugar de fábrica, os nós que mandam nela e os pesos. */
export function lampadas({ geo, pos, esc }) {
  const { position: P, ext: E, pbr: B, osso: O, peso: W } = geo.attributes, a = P.array, s = P.itemSize, e = P.normalized ? esc / 32767 : esc;
  return [[1, 1], [1, -1], [2, 1], [2, -1]].map(([grupo, lado]) => {
    let g = []; for (let i = 0; i < P.count; i++) { if (E.array[i * 4 + 1] !== grupo || !B.array[i * 4 + 2]) continue; const x = a[i * s] * e + pos.x, y = a[i * s + 1] * e + pos.y, z = a[i * s + 2] * e + pos.z; if (x * lado <= 0) continue; let c = g.find(c => Math.hypot(c.x / c.k - x, c.y / c.k - y, c.z / c.k - z) < 0.16); if (!c) g.push(c = { x: 0, y: 0, z: 0, k: 0, i }); c.x += x; c.y += y; c.z += z; c.k++; }
    if (grupo === 1 && g.length) g = [g.reduce((p, q) => q.z / q.k > p.z / p.k ? q : p)];      // farol: só o da frente ofusca
    return g.map(({ x, y, z, k, i }) => ({ x: x / k, y: y / k, z: z / k, n: Array.from(O.array.subarray(i * 4, i * 4 + 4)), w: Array.from(W.array.subarray(i * 4, i * 4 + 4), v => v / 255) }));
  });
}

/* ---------------------------------------------------------------- um carro batido */
/** Melhor giro que leva os pontos de fábrica (xs) para onde eles estão agora, começando do giro q. */
function giroDe(q, S) {
  let [a, b, c, d] = q; for (let v = 0; v < 12; v++) { const xx = a * a, yy = b * b, zz = c * c, xy = a * b, xz = a * c, yz = b * c, wx = d * a, wy = d * b, wz = d * c, R0 = 1 - 2 * (yy + zz), R1 = 2 * (xy + wz), R2 = 2 * (xz - wy), R3 = 2 * (xy - wz), R4 = 1 - 2 * (xx + zz), R5 = 2 * (yz + wx), R6 = 2 * (xz + wy), R7 = 2 * (yz - wx), R8 = 1 - 2 * (xx + yy), e = 1 / (Math.abs(R0 * S[0] + R1 * S[1] + R2 * S[2] + R3 * S[3] + R4 * S[4] + R5 * S[5] + R6 * S[6] + R7 * S[7] + R8 * S[8]) + 1e-9), ox = (R1 * S[2] - R2 * S[1] + R4 * S[5] - R5 * S[4] + R7 * S[8] - R8 * S[7]) * e, oy = (R2 * S[0] - R0 * S[2] + R5 * S[3] - R3 * S[5] + R8 * S[6] - R6 * S[8]) * e, oz = (R0 * S[1] - R1 * S[0] + R3 * S[4] - R4 * S[3] + R6 * S[7] - R7 * S[6]) * e, an = Math.hypot(ox, oy, oz); if (an < 1e-6) break; const s = Math.sin(an / 2) / an, x = ox * s, y = oy * s, z = oz * s, w = Math.cos(an / 2), A = w * a + x * d + y * c - z * b, B = w * b - x * c + y * d + z * a, C = w * c + x * b - y * a + z * d, D = w * d - x * a - y * b - z * c, L = 1 / Math.hypot(A, B, C, D); a = A * L; b = B * L; c = C * L; d = D * L; }
  q[0] = a; q[1] = b; q[2] = c; q[3] = d;
}
const S9 = new Float64Array(9), R9 = new Float64Array(9), INV = new THREE.Matrix4();

export class Chapa {
  constructor(m) { const r = this.r = receita(m); this.m = m; this.d = new Float32Array(r.linhas * LADO * 4); this.tex = new THREE.DataTexture(this.d, LADO, r.linhas, THREE.RGBAFormat, THREE.FloatType); this.Y = new Float64Array(r.N * 3); this.gira = PECAS.map(() => [0, 0, 0, 1]); this.luzes = new THREE.Vector4(1, 1, 1, 1); this.zera(); }
  zera() { this.versao = -1; this.solto = false; for (const q of this.gira) { q[0] = q[1] = q[2] = 0; q[3] = 1; } this.luzes.set(1, 1, 1, 1); }
  /** Lê a lataria l e atualiza a textura, se algo mudou. M: matriz com que o carro é desenhado; k: ponto entre o passo anterior e o de agora. */
  segue(l, M, k) {
    const nova = l.versao !== this.versao || l.acordada || l.pend.length > 0, E = l.estado; if (!nova && !l.livres.length && !this.solto) return; const { r, m, Y, d } = this, X = r.X, cy = m.f.cy, cz = m.f.cz, e = INV.copy(M).invert().elements; this.solto = false;
    for (const p of m.pecas) {
      if (!p.n1 || p.p >= RODA0) continue; const longe = E[p.p] >= SOLTA; if (longe) this.solto = true; else if (!nova) continue;
      if (longe) for (let i = p.n0 * 3; i < p.n1 * 3; i += 3) { const x = l.P0[i] + (l.P[i] - l.P0[i]) * k, y = l.P0[i + 1] + (l.P[i + 1] - l.P0[i + 1]) * k, z = l.P0[i + 2] + (l.P[i + 2] - l.P0[i + 2]) * k; Y[i] = e[0] * x + e[4] * y + e[8] * z + e[12]; Y[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; Y[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]; }
      else for (let i = p.p ? p.n0 * 3 : 0; i < p.n1 * 3; i += 3) { if (m.dono[i / 3] !== p.p) continue; Y[i] = l.Z[i]; Y[i + 1] = l.Z[i + 1] + cy; Y[i + 2] = l.Z[i + 2] + cz; }
      const R = R9; if (p.p) {                                // giro da peça inteira: é ele que vale onde ela é fina demais para os vizinhos dizerem
        let x = 0, y = 0, z = 0, u = 0, v = 0, w = 0; const n = p.n1 - p.n0; for (let i = p.n0 * 3; i < p.n1 * 3; i += 3) { x += X[i]; y += X[i + 1]; z += X[i + 2]; u += Y[i]; v += Y[i + 1]; w += Y[i + 2]; } x /= n; y /= n; z /= n; u /= n; v /= n; w /= n; S9.fill(0); for (let i = p.n0 * 3; i < p.n1 * 3; i += 3) { const a = X[i] - x, b = X[i + 1] - y, c = X[i + 2] - z, f = Y[i] - u, g = Y[i + 1] - v, h = Y[i + 2] - w; S9[0] += f * a; S9[1] += g * a; S9[2] += h * a; S9[3] += f * b; S9[4] += g * b; S9[5] += h * b; S9[6] += f * c; S9[7] += g * c; S9[8] += h * c; }
        const q = this.gira[p.p]; giroDe(q, S9); const [a, b, c, f] = q; R[0] = 1 - 2 * (b * b + c * c); R[1] = 2 * (a * b + f * c); R[2] = 2 * (a * c - f * b); R[3] = 2 * (a * b - f * c); R[4] = 1 - 2 * (a * a + c * c); R[5] = 2 * (b * c + f * a); R[6] = 2 * (a * c + f * b); R[7] = 2 * (b * c - f * a); R[8] = 1 - 2 * (a * a + b * b);
      } else { R.fill(0); R[0] = R[4] = R[8] = 1; }
      for (let n = p.n0; n < p.n1; n++) {
        if (m.dono[n] !== p.p) continue; const i = n * 3, Q = r.Qi, q = n * 9, o = n * 16; let s0 = R[0] * EPS, s1 = R[3] * EPS, s2 = R[6] * EPS, s3 = R[1] * EPS, s4 = R[4] * EPS, s5 = R[7] * EPS, s6 = R[2] * EPS, s7 = R[5] * EPS, s8 = R[8] * EPS;      // s: linhas = para onde foi, colunas = de onde veio
        for (const v of r.viz[n]) { const j = v.j * 3, a = (Y[j] - Y[i]) * v.w, b = (Y[j + 1] - Y[i + 1]) * v.w, c = (Y[j + 2] - Y[i + 2]) * v.w; s0 += a * v.x; s1 += a * v.y; s2 += a * v.z; s3 += b * v.x; s4 += b * v.y; s5 += b * v.z; s6 += c * v.x; s7 += c * v.y; s8 += c * v.z; }
        const linha = (h, a, b, c, y, f) => { const u = a * Q[q] + b * Q[q + 3] + c * Q[q + 6], v = a * Q[q + 1] + b * Q[q + 4] + c * Q[q + 7], w = a * Q[q + 2] + b * Q[q + 5] + c * Q[q + 8]; d[h] = f === 0 ? u - 1 : u; d[h + 1] = f === 1 ? v - 1 : v; d[h + 2] = f === 2 ? w - 1 : w; d[h + 3] = y - (u * X[i] + v * X[i + 1] + w * X[i + 2]); };
        linha(o, s0, s1, s2, Y[i], 0); linha(o + 4, s3, s4, s5, Y[i + 1], 1); linha(o + 8, s6, s7, s8, Y[i + 2], 2);
      }
    }
    if (nova) { this.estrago(l); this.molduras(l, nova); this.panos(l); this.versao = l.versao; } else if (this.solto) this.molduras(l, false); this.tex.needsUpdate = true;
  }
  /** Quanto o metal encolheu ou esticou em volta de cada nó, e quanto a pintura dele raspou. */
  estrago(l) {
    const { m, d } = this, { A, B, L0, tipo } = m, n = m.n, s = this.som ||= new Float64Array(n), c = this.con ||= new Uint16Array(n); s.fill(0); c.fill(0); for (let i = 0; i < m.b; i++) { if (tipo[i] !== COMUM || m.max[i] > 0) continue; const v = Math.abs(l.L[i] / L0[i] - 1), a = A[i] / 3, b = B[i] / 3; s[a] += v; c[a]++; s[b] += v; c[b]++; }
    for (let i = 0; i < n; i++) { const o = i * 16 + 12; d[o] = c[i] ? 1 - Math.exp(-Math.max(0, s[i] / c[i] - 0.006) * 7) : 0; d[o + 1] = Math.min(1.2, l.arranha[i]); d[o + 2] = d[o + 3] = 0; }
    const { Y, r } = this, X = r.X, u = this.foi ||= new Float64Array(n); for (let i = 0; i < n; i++) { const k = i * 3, p = m.dono[i]; u[i] = p < RODA0 && l.estado[p] === 0 ? Math.hypot(Y[k] - X[k], Y[k + 1] - X[k + 1], Y[k + 2] - X[k + 2]) : 0; }
    for (let i = 0; i < n; i++) { let v = 0; for (const j of r.roda[i]) if (u[j] > v) v = u[j]; d[i * 16 + 14] = v < 0.015 ? 0 : Math.min(0.42, v * 1.15); }      // quanto a chapa em volta andou: o que está por dentro é desenhado mais fundo que isso
  }
  /** Moldura da janela: com a porta fechada segue o teto; aberta ou solta, vai com a porta. */
  molduras(l) {
    const { r, d, m, Y } = this, X = r.X; for (const q of r.mold) {
      if (l.estado[q.p] === 0) for (let k = 0; k < 4; k++) { const o = (q.i + k) * 16; for (let j = 0; j < 16; j++) { let s = 0; for (const [n, w] of q.nos[k]) s += d[n * 16 + j] * w; d[o + j] = s; } }
      else { const [a, b, c, f] = this.gira[q.p], P = m.pecas[q.p]; let x = 0, y = 0, z = 0, u = 0, v = 0, w = 0; const n = P.n1 - P.n0; for (let i = P.n0 * 3; i < P.n1 * 3; i += 3) { x += X[i] / n; y += X[i + 1] / n; z += X[i + 2] / n; u += Y[i] / n; v += Y[i + 1] / n; w += Y[i + 2] / n; } const R = [1 - 2 * (b * b + c * c), 2 * (a * b - f * c), 2 * (a * c + f * b), 2 * (a * b + f * c), 1 - 2 * (a * a + c * c), 2 * (b * c - f * a), 2 * (a * c - f * b), 2 * (b * c + f * a), 1 - 2 * (a * a + b * b)], t = [u - R[0] * x - R[1] * y - R[2] * z, v - R[3] * x - R[4] * y - R[5] * z, w - R[6] * x - R[7] * y - R[8] * z]; R[0]--; R[4]--; R[8]--; for (let k = 0; k < 4; k++) { const o = (q.i + k) * 16; for (let h = 0; h < 3; h++) { d[o + h * 4] = R[h * 3]; d[o + h * 4 + 1] = R[h * 3 + 1]; d[o + h * 4 + 2] = R[h * 3 + 2]; d[o + h * 4 + 3] = t[h]; } d[o + 12] = 0.05; d[o + 13] = d[o + 14] = d[o + 15] = 0; } }
    }
  }
  /** Vidros: estado, ponto em que cada um trincou e tamanho. Farol e lanterna quebrados apagam. */
  panos(l) {
    const { r, d, m } = this; m.vidros.forEach((q, k) => { const o = (r.N + k) * 16, v = l.vidros[k], c = r.caixas[k], s = n => { const a = Math.sin((l.semente % 977 + k * 37 + n * 11.3) * 12.9898) * 43758.5453; return a - Math.floor(a) - 0.5; }; d[o] = v; d[o + 1] = s(4) * 10; d[o + 2] = q.luz ? 1 : 0; d[o + 3] = 0; for (let j = 0; j < 3; j++) { d[o + 4 + j] = c.c[j] + s(j) * c.h[j] * 1.1; d[o + 8 + j] = c.c[j]; d[o + 12 + j] = c.h[j]; } });
    const f = n => { const i = m.vidros.findIndex(q => q.nome === n); return i < 0 || l.vidros[i] < 2 ? 1 : 0; }; this.luzes.set(f('farol_e'), f('farol_d'), f('lanterna_e'), f('lanterna_d'));
  }
  /** Onde foi parar um ponto de fábrica preso aos nós (ver lampadas): a mesma conta do vértice. */
  leva({ x, y, z, n, w }, o) { const d = this.d; let a = 0, b = 0, c = 0; for (let k = 0; k < 4; k++) { const j = n[k] * 16, p = w[k]; if (!p) continue; a += p * (d[j] * x + d[j + 1] * y + d[j + 2] * z + d[j + 3]); b += p * (d[j + 4] * x + d[j + 5] * y + d[j + 6] * z + d[j + 7]); c += p * (d[j + 8] * x + d[j + 9] * y + d[j + 10] * z + d[j + 11]); } return o.set(x + a, y + b, z + c); }
  /** Primeira linha dos vidros na textura. */
  get linhaV() { return this.r.N; }
  descarta() { this.tex.dispose(); }
}

/** Material da sombra de um carro batido: a mesma conta dos nós, pintando de preto. */
export const sombraBatida = () => new THREE.ShaderMaterial({ side: THREE.DoubleSide, depthTest: false, depthWrite: false, uniforms: { uNos: { value: nulo }, uAmassa: { value: 1 }, uCaixa: { value: new THREE.Vector4(0, 0, 0, 1) } }, vertexShader: `${SEGUE}\nvoid main() { vec3 p = position, n = vec3(0.0, 1.0, 0.0); segueNos(p, n); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`, fragmentShader: 'void main() { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); }' });
export { nulo };
