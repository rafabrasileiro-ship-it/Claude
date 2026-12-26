// Os carros da máfia: ficha de cada um (história, cores, física, som) e o desenho deles no mundo aberto: lataria presa aos nós da física, faróis e sombra de contato.
import * as THREE from '../lib/three.module.min.js';
import { carregaModelo, malhaDe, solida } from '../modelo.js';
import { criaCarro, materialCarro } from '../carro3d.js';
import { alivia } from '../sombra.js';
import { prepara } from './dirige.js';
import { moldeDe } from './molde.js';
import { Chapa, carregaChapa, lampadas, nulo, prende, prendeVidro, sombraBatida } from './chapa.js';
import { FIM } from './comum.js';

/** notas: velocidade, arranque, curva e resistência, de 1 a 10. som: gravação de motor usada (ver som.js) e faixa do giro em Hz. */
export const FROTA = [
  { id: 'padrino', nome: 'Padrino', ano: 1931, tipo: 'Limusine do chefe', frase: 'Pesada, preta e silenciosa. O Don vai no banco de trás.', notas: [5, 4, 4, 10],
    cores: [['Preto', '#07080a'], ['Vinho', '#3a0c12'], ['Azul-noite', '#0b1526'], ['Verde-garrafa', '#0c2018'], ['Marfim', '#cfc4a8']],
    som: { fonte: 'canhao', min: 20, max: 88, vol: 1.0 }, buzina: 'ahuga',
    ficha: { massa: 2150, kw: 118, vmax: 148, marchas: 3, comp: 5.25, larg: 1.87, alt: 1.80, cg: 0.60, cgz: 0.02, rodas: [[0.735, 0.395, 1.72, 0.395], [0.735, 0.395, -1.58, 0.395]], mola: 1.22, amort: 0.36, barra: 0.28, rolagem: 0.20, curso: 0.15, mu: 0.93, deriva: 0.17, volante: 0.62, vao: 0.27, rpmMax: 3800, primeira: 0.34 } },
  { id: 'bandito', nome: 'Bandito', ano: 1934, tipo: 'Cupê de fuga', frase: 'Leve e nervoso: o carro que ninguém alcança nas curvas do morro.', notas: [7, 7, 6, 6],
    cores: [['Vinho', '#5d1016'], ['Preto', '#090a0c'], ['Cinza', '#4a4f55'], ['Amarelo-palha', '#b8913a'], ['Verde', '#1e3d2c']],
    som: { fonte: 'flecha', min: 22, max: 128, vol: 0.95 }, buzina: 'ahuga',
    ficha: { massa: 1360, kw: 118, vmax: 164, marchas: 3, comp: 5.10, larg: 1.84, alt: 1.65, cg: 0.55, cgz: 0.0, rodas: [[0.715, 0.37, 1.56, 0.37], [0.715, 0.37, -1.34, 0.37]], mola: 1.38, amort: 0.38, barra: 0.30, rolagem: 0.20, curso: 0.14, mu: 0.97, deriva: 0.17, volante: 0.64, vao: 0.27, rpmMax: 4300, primeira: 0.34 } },
  { id: 'contrabando', nome: 'Contrabando', ano: 1938, tipo: 'Caminhonete do vinho', frase: 'Barris na carroceria e motor forte de subida. Aguenta qualquer estrada.', notas: [4, 5, 3, 9],
    cores: [['Verde', '#1c3a2c'], ['Azul', '#1d3a5a'], ['Ferrugem', '#6e2f18'], ['Areia', '#a08a5e'], ['Preto', '#0c0d0f']],
    som: { fonte: 'brutus', min: 22, max: 84, vol: 1.05 }, buzina: 'ahuga',
    ficha: { massa: 1950, kw: 104, vmax: 132, marchas: 4, comp: 5.10, larg: 1.96, alt: 1.86, cg: 0.64, cgz: -0.10, rodas: [[0.775, 0.405, 1.66, 0.405], [0.775, 0.405, -1.44, 0.405]], mola: 1.45, amort: 0.40, barra: 0.32, rolagem: 0.18, curso: 0.17, mu: 0.92, deriva: 0.17, volante: 0.62, vao: 0.30, rpmMax: 3600, primeira: 0.26 } },
  { id: 'capo', nome: 'Capo', ano: 1956, tipo: 'Sedã rabo de peixe', frase: 'Cromado de ponta a ponta. Macio na reta, balança nas curvas.', notas: [8, 8, 5, 8],
    cores: [['Azul-noite', '#0d1a2e'], ['Preto', '#08090b'], ['Verde-água', '#5f9a90'], ['Coral', '#b04a3e'], ['Marfim', '#cbbf9f']],
    som: { fonte: 'canhao', min: 21, max: 112, vol: 1.0 }, buzina: 'dupla',
    ficha: { massa: 1880, kw: 176, vmax: 182, marchas: 3, comp: 5.40, larg: 1.96, alt: 1.52, cg: 0.53, cgz: 0.04, rodas: [[0.80, 0.365, 1.64, 0.365], [0.80, 0.365, -1.42, 0.365]], mola: 1.18, amort: 0.34, barra: 0.30, rolagem: 0.22, curso: 0.15, mu: 0.98, deriva: 0.16, volante: 0.62, vao: 0.22, rpmMax: 4600, primeira: 0.36 } },
  { id: 'diva', nome: 'Diva', ano: 1957, tipo: 'Barchetta de corrida', frase: 'Aberta, vermelha e barulhenta. A mais rápida da ilha.', notas: [10, 10, 10, 3],
    cores: [['Vermelho', '#b3202a'], ['Azul-céu', '#4d86b0'], ['Prata', '#9aa2a8'], ['Creme', '#cdbf96'], ['Verde-corrida', '#123a26']],
    som: { fonte: 'gatuno', min: 28, max: 232, vol: 0.9 }, buzina: 'dupla',
    ficha: { massa: 960, kw: 142, vmax: 208, marchas: 4, comp: 4.25, larg: 1.64, alt: 1.14, cg: 0.42, cgz: -0.04, rodas: [[0.655, 0.33, 1.24, 0.33], [0.655, 0.33, -1.20, 0.33]], mola: 1.85, amort: 0.48, barra: 0.45, rolagem: 0.26, curso: 0.11, mu: 1.06, deriva: 0.145, volante: 0.60, vao: 0.17, rpmMax: 6800, primeira: 0.36 } },
  { id: 'palermo', nome: 'Palermo', ano: 1957, tipo: 'Carrinho da família', frase: 'Pequeno, valente e com a mudança no teto. Passa em qualquer beco.', notas: [3, 3, 8, 4],
    cores: [['Creme-esverdeado', '#cfd8cf'], ['Azul-claro', '#7fa5b5'], ['Vermelho', '#a32a22'], ['Amarelo', '#d2ab4a'], ['Branco', '#dcd9cc']],
    som: { fonte: 'besouro', min: 38, max: 142, vol: 0.8 }, buzina: 'fina',
    ficha: { massa: 640, kw: 33, vmax: 118, marchas: 4, comp: 3.36, larg: 1.36, alt: 1.42, cg: 0.50, cgz: -0.12, rodas: [[0.555, 0.28, 1.00, 0.28], [0.555, 0.28, -0.95, 0.28]], mola: 1.62, amort: 0.42, barra: 0.35, rolagem: 0.22, curso: 0.12, mu: 0.98, deriva: 0.16, volante: 0.66, vao: 0.20, rpmMax: 4800, primeira: 0.28 } },
];
export const carroDaMafia = id => FROTA.find(c => c.id === id) || FROTA[0];
for (const c of FROTA) c.pronta = prepara({ ...c.ficha, id: c.id });
/** Cores comuns nas ruas (o trânsito não usa as cores de luxo). */
const DE_RUA = ['#7d8a86', '#8b3a2a', '#c9c2ad', '#4c6a7a', '#2f4a3a', '#9a8a5a', '#3a3f46', '#a8a49a', '#6a2a24', '#5a7a86', '#b09a6a', '#1e2227'];

const V = new THREE.Vector3(), V1 = new THREE.Vector3(1, 1, 1), Q = new THREE.Quaternion(), EU = new THREE.Euler(), MI = new THREE.Matrix4(), UNS = new THREE.Vector4(1, 1, 1, 1), lim = (v, a, b) => v < a ? a : v > b ? b : v;
const PERTO = 46, SOLTA = 52;                              // metros: troca entre o modelo com rodas e o de longe

/** Um carro desenhado: modelo com rodas que giram de perto, malha única de longe. */
export class Viatura {
  constructor(frota, id, cor) {
    this.frota = frota; this.id = id; this.f = carroDaMafia(id); this.cor = cor; this.grupo = new THREE.Group(); this.grupo.matrixAutoUpdate = false; this.p = new THREE.Vector3(); this.q = new THREE.Quaternion(); this.carro = null; this.longe = null; this.perto = null; this.farol = 0; this.freia = 0; this.lum = { sol: 1, luz: 1 }; this.dir = 0; this.voltas = [0, 0, 0, 0]; this.susp = [0, 0, 0, 0]; this.treme = 0; this.sol = 1; this.claro = 1; this.lamp = 0; this.ve = 1; this.lata = null; this.luzes = UNS; frota.grupo.add(this.grupo); frota.lista.push(this);
  }
  /** Troca de modelo: rico = o completo, já carregado. */
  veste(modelos) { if (this.modelos === modelos && this.carro) return; if (this.carro) { this.grupo.remove(this.carro.grupo); this.carro.descarta(); } this.modelos = modelos; const c = this.carro = criaCarro(modelos, this.id, this.cor, { u: this.frota.E.u, reflexo: 1 }); if (this.ve < 1) c.ve(this.ve); this.grupo.add(c.grupo); c.grupo.traverse(o => { o.frustumCulled = false; }); c.grupo.visible = this.perto !== false;
    const b = modelos.pecas[this.id + '_motor']; this.motor = null; if (b) { this.motor = malhaDe(b, c.mat); this.motor.frustumCulled = false; this.motor.visible = false; c.grupo.add(this.motor); } this.liga(); }   // o motor só é desenhado depois de uma batida: antes o capô tapa
  pinta(cor) { this.cor = cor; if (this.carro) this.carro.mat.userData.u.uTime.value.set(cor); if (this.longe) this.longe.material.userData.u.uTime.value.set(cor); }
  /** Escolhe o modelo pela distância até a câmera. */
  nivel(d) {
    const perto = this.perto === true ? d < SOLTA : d < PERTO; if (perto === this.perto) return; this.perto = perto; if (perto && !this.carro) this.veste(this.frota.leves); if (this.carro) this.carro.grupo.visible = perto;
    if (!perto && !this.longe) { const m = materialCarro(this.cor, { u: this.frota.E.u, reflexo: 1 }); this.longe = solida(malhaDe(this.frota.leves.pecas[this.id + '_longe'], m)); this.longe.castShadow = false; this.longe.frustumCulled = false; this.grupo.add(this.longe); this.liga(); } if (this.longe) this.longe.visible = !perto;
  }
  /** Vai ficando transparente (ou inteiro de novo) até chegar em alvo. */
  apaga(alvo, dt) { if (this.ve === alvo) return; const n = this.ve + (alvo - this.ve) * (1 - Math.exp(-dt * 9)); this.ve = Math.abs(n - alvo) < 0.02 ? alvo : n; if (this.carro) this.carro.ve(this.ve); }
  /** Quantas das retas da câmera (c) até os pontos (ps) atravessam este carro, com folga m. Ponto dentro dele não conta: numa batida os dois ficam encaixados e nenhum tapa o outro. -1 = a câmera está dentro dele. */
  tapa(c, ps, m) {
    const e = this.grupo.matrix.elements, f = this.f.ficha, lx = f.larg / 2 + m, lz = f.comp / 2 + m, y0 = -0.4, y1 = f.alt + m, no = (q, i) => (q.x - this.p.x) * e[i] + (q.y - this.p.y) * e[i + 1] + (q.z - this.p.z) * e[i + 2], ax = no(c, 0), ay = no(c, 4), az = no(c, 8); let n = 0;
    if (ax > -lx && ax < lx && ay > y0 && ay < y1 && az > -lz && az < lz) return -1;
    for (const q of ps) { const dx = no(q, 0) - ax || 1e-6, dy = no(q, 4) - ay || 1e-6, dz = no(q, 8) - az || 1e-6, x0 = (-lx - ax) / dx, x1 = (lx - ax) / dx, a0 = (y0 - ay) / dy, a1 = (y1 - ay) / dy, z0 = (-lz - az) / dz, z1 = (lz - az) / dz, sai = Math.min(Math.max(x0, x1), Math.max(a0, a1), Math.max(z0, z1)); if (sai < 1 && Math.max(0, Math.min(x0, x1), Math.min(a0, a1), Math.min(z0, z1)) < sai) n++; }
    return n;
  }
  /** Aponta os materiais de agora para a textura dos nós (ou para nenhuma, se o carro está inteiro). */
  liga() {
    if (this.motor) this.motor.visible = this.torto === true; const h = this.torto ? this.chapa : null, tex = h ? h.tex : nulo, poe = (u, peca) => { u.uNos.value = tex; u.uAmassa.value = h ? 1 : 0; u.uCaixa.value.set(peca.pos.x, peca.pos.y, peca.pos.z, peca.esc); u.uLuzes.value = h ? h.luzes : UNS; }, c = this.carro, m = this.modelos; this.luzes = h ? h.luzes : UNS;
    if (c) { poe(c.mat.userData.u, m.pecas[this.id]); if (c.vidro) { poe(c.vidro.uniforms, m.pecas[this.id + '_vidro']); if (h) c.vidro.uniforms.uLinhaV.value = h.linhaV; } if (h) { this.sombra ||= sombraBatida(); this.sombra.uniforms.uNos.value = tex; this.sombra.uniforms.uCaixa.value = c.mat.userData.u.uCaixa.value; } c.corpo.userData.sombra = h ? this.sombra : null; }
    if (this.longe) poe(this.longe.material.userData.u, this.frota.leves.pecas[this.id + '_longe']);
  }
  /** Novinho de novo: nada amassado, rodas no lugar. */
  inteira() { this.lata = this.base = null; if (!this.torto) return; this.torto = false; this.chapa.zera(); this.liga(); const c = this.carro; if (c) c.rodas.forEach(r => this.encaixa(r)); }
  encaixa(r) { const e = r.eixo; e.matrixAutoUpdate = true; e.visible = true; e.position.set(r.x, r.y, r.z); e.rotation.set(0, 0, 0); }
  /** Carro batido: a sombra embaixo dele fica no plano do chão e acompanha o comprimento que sobrou. */
  assenta(l) {
    const c = l.c, b = this.base ||= { y: 0, nx: 0, ny: 1, nz: 0, x: 0, z: 0, a: 0, b: 0, v: -1 }, s = c.chao.acha(c.x, c.z, c.y); b.x = c.x; b.z = c.z; b.y = s.y; b.nx = s.nx; b.ny = s.ny; b.nz = s.nz; if (b.v === l.versao && !l.acordada) return; b.v = l.versao;
    const { Z } = l, { por, e, f } = l.m, n = e.fatias.length - 1, [p, q] = e.pele || [0, 0]; let u = -9, w = 9; for (const k of ['a', 'b']) for (const d of ['e', 'd']) { u = Math.max(u, Z[por.get(`${k}0${d}`) * 3 + 2] + p); w = Math.min(w, Z[por.get(`${k}${n}${d}`) * 3 + 2] - q); } b.a = u + f.cz; b.b = w + f.cz;
  }
  /** Leva para o desenho o que a física fez com a lataria e com as rodas. */
  amassa(k) {
    const l = this.lata; if (!l || l.intacta) { if (this.torto) { const g = this.lata; this.inteira(); this.lata = g; } return; } if (!this.torto) { this.chapa ||= new Chapa(l.m); this.torto = true; this.liga(); } this.chapa.segue(l, this.grupo.matrix, k); this.assenta(l);
    const c = this.carro; if (!c || this.perto === false) return; for (let i = 0; i < 4; i++) {
      const r = c.rodas[i], w = l.c.rodas[i], e = r.eixo; if (!w.falta) { if (!e.matrixAutoUpdate || !e.visible) this.encaixa(r); e.position.set(r.x + w.x - w.x0, r.y + w.y - w.y0 + this.susp[i], r.z + w.z - w.z0); e.rotation.y = (r.frente ? this.dir : 0) + w.torta; e.rotation.z = w.cai * w.lado; continue; }
      const v = l.voam.find(q => q.i === i); e.visible = !!v; if (!v) continue; e.matrixAutoUpdate = false; const m = (a, b) => a + (b - a) * k; Q.setFromEuler(EU.set(0, m(v.h0, v.h), m(v.incl0, v.incl), 'YZX')); e.matrix.compose(V.set(m(v.x0, v.x), m(v.y0, v.y), m(v.z0, v.z)), Q, V1).premultiply(MI.copy(this.grupo.matrix).invert()); e.matrixWorldNeedsUpdate = true; let d = v.ang - v.ang0; if (d < -3) d += 6.283185307; else if (d > 3) d -= 6.283185307; r.gira.rotation.x = v.ang0 + d * k;
    }
  }
  /** Põe no lugar (p, q), com a luz de lá. k: ponto entre o passo anterior da física e o de agora. */
  poe(p, q, dt, k = 1) {
    this.p.copy(p); this.q.copy(q); const kk = k; k = 1 - Math.exp(-(dt || 1) * 7); const g = this.grupo; g.matrix.compose(p, q, V.set(1, 1, 1)); g.matrixWorldNeedsUpdate = true; const E = this.frota.E; E.luzEm(p.x, p.z, this.lum); this.sol += (this.lum.sol - this.sol) * k; this.claro += (0.25 + 0.75 * this.lum.luz - this.claro) * k; this.lamp += (this.lum.lamp - this.lamp) * k;
    const c = this.carro; if (this.perto !== false && c) { c.luz(this.sol, this.claro, this.lamp); c.acende(this.farol, this.freia); for (let i = 0; i < 4; i++) { const r = c.rodas[i]; r.eixo.position.y = r.y + this.susp[i]; r.eixo.rotation.y = r.frente ? this.dir : 0; r.gira.rotation.x = this.voltas[i]; } } this.amassa(kk);
    if (this.longe && !this.perto) { const u = this.longe.material.userData.u; u.uSol.value = this.sol; u.uClaro.value = this.claro; u.uLampada.value = this.lamp; u.uAcende.value.set(this.farol, this.freia); }
  }
  some() { const f = this.frota; f.grupo.remove(this.grupo); const i = f.lista.indexOf(this); if (i >= 0) f.lista.splice(i, 1); if (this.carro) this.carro.descarta(); if (this.chapa) this.chapa.descarta(); if (this.sombra) this.sombra.dispose(); if (this.longe) this.longe.material.dispose(); this.carro = this.longe = null; }
}

/** Manchas deitadas no chão e brilhos no ar, um desenho só para cada tipo. */
class Manchas {
  constructor(max, soma, frag, vert) {
    this.max = max; this.n = 0; this.a = new Float32Array(max * 4); this.b = new Float32Array(max * 4); this.c = new Float32Array(max * 4); const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.at = ['a', 'b', 'c'].map(k => { const t = new THREE.InstancedBufferAttribute(this[k], 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('i' + k, t); return t; });
    this.obj = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: soma ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor, vertexShader: vert, fragmentShader: frag })); this.obj.frustumCulled = false; this.obj.matrixAutoUpdate = false; this.obj.renderOrder = soma ? 9 : 1.5; g.instanceCount = 0;
  }
  poe(a0, a1, a2, a3, b0, b1, b2, b3, c0, c1, c2, c3) { if (this.n >= this.max) return; const i = this.n++ * 4, { a, b, c } = this; a[i] = a0; a[i + 1] = a1; a[i + 2] = a2; a[i + 3] = a3; b[i] = b0; b[i + 1] = b1; b[i + 2] = b2; b[i + 3] = b3; c[i] = c0; c[i + 1] = c1; c[i + 2] = c2; c[i + 3] = c3; }
  fecha() { this.obj.geometry.instanceCount = this.n; this.obj.visible = this.n > 0; for (const t of this.at) { t.clearUpdateRanges(); t.addUpdateRange(0, this.n * 4); t.needsUpdate = true; } this.n = 0; }
}

export class Frota {
  constructor(E) {
    this.E = E; this.grupo = new THREE.Group(); this.lista = []; this.ricos = new Map(); E.cena.add(this.grupo);
    // a: centro e meio comprimento; b: eixo da frente e meia largura; c: eixo do lado e força
    const deitada = 'attribute vec4 ia, ib, ic; varying vec2 vP; varying float vF; varying vec3 vW; void main() { vP = position.xy; vF = ic.w; vec3 p = ia.xyz + ib.xyz * position.y * ia.w + ic.xyz * position.x * ib.w; vW = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }';
    this.contato = new Manchas(48, false, 'varying vec2 vP; varying float vF; void main() { vec2 q = max(abs(vP) - vec2(0.50, 0.70), 0.0) / vec2(0.50, 0.30); float a = pow(clamp(1.0 - length(q), 0.0, 1.0), 1.5) * vF; if (a < 0.004) discard; gl_FragColor = vec4(0.0, 0.0, 0.0, a); }', deitada);
    this.poca = new Manchas(24, true, `varying vec2 vP; varying float vF; void main() { float y = vP.y * 0.5 + 0.5, x = vP.x / (0.30 + 0.70 * y), a = smoothstep(1.0, 0.1, abs(x)) * smoothstep(0.0, 0.18, y) * pow(1.0 - y, 1.3) * vF; if (a < 0.003) discard; gl_FragColor = vec4(vec3(1.0, 0.80, 0.50) * a, 1.0);${FIM}}`, deitada);
    // a: posição e tamanho; c: cor e força. O brilho fica virado para a câmera
    this.brilho = new Manchas(96, true, `varying vec2 vP; varying vec4 vC; void main() { float r = length(vP); if (r > 1.0) discard; float a = pow(1.0 - r, 3.2) * 0.9 + smoothstep(0.22, 0.0, r) * 1.4; gl_FragColor = vec4(vC.rgb * a * vC.a, 1.0);${FIM}}`, 'attribute vec4 ia, ib, ic; varying vec2 vP; varying vec4 vC; void main() { vP = position.xy; vC = ic; vec4 p = viewMatrix * vec4(ia.xyz, 1.0); p.xy += position.xy * ia.w; p.z += 0.12; gl_Position = projectionMatrix * p; }');
    this.brilho.obj.material.polygonOffset = false; this.grupo.add(this.contato.obj, this.poca.obj, this.brilho.obj);
  }
  /** Carro entre a câmera e o do jogador (eu) fica quase transparente: colado atrás, o teto dele taparia a rua. Sem jogador, volta tudo ao normal. olha: o jogador girou a câmera para ver em volta, então nada some. */
  desvia(dt, eu, cam, olha) {
    const ps = this.cantos ||= [0, 1, 2, 3, 4].map(() => new THREE.Vector3()), vale = eu && cam.distanceTo(eu.p) > 3.4; if (vale) { const f = eu.f.ficha, x = f.larg * 0.42, z = f.comp * 0.44, m = eu.grupo.matrix; ps[0].set(x, 0.3, -z); ps[1].set(-x, 0.3, -z); ps[2].set(x, 0.3, z); ps[3].set(-x, 0.3, z); ps[4].set(0, f.alt * 0.9, 0); for (const p of ps) p.applyMatrix4(m); }
    for (const v of this.lista) { if (v === eu || v.oculta) continue; let alvo = 1; if (vale && v.p.distanceToSquared(cam) < 200) { const n = v.tapa(cam, ps, v.ve < 1 ? 0.4 : 0.1); alvo = n < 0 ? 0 : n > 1 && !olha ? 0.22 : 1; } v.apaga(alvo, dt); }
  }
  async carrega() { if (this.leves) return this; const [m] = await Promise.all([carregaModelo('modelos/mafia.json'), carregaChapa()]); for (const c of FROTA) this.amarra(m, c); this.leves = m; const c = this.vulto = criaCarro(m, 'palermo', '#000', { u: this.E.u, reflexo: 1 }); c.ve(0.5); c.corpo.userData.sombra = sombraBatida(); c.corpo.frustumCulled = false; c.grupo.visible = false; this.grupo.add(c.grupo); return this; }   // o vulto nunca aparece: só deixa prontos o programa transparente e o da sombra amassada
  /** Prende as malhas do carro c aos nós da estrutura dele e guarda a versão leve de cada uma, para a sombra. */
  amarra(m, c) { const o = moldeDe(c.id, c.pronta), P = m.pecas; for (const k of [c.id, c.id + '_longe', c.id + '_motor']) if (P[k]) prende(P[k], o); c.lampadas ||= lampadas(P[c.id]); prendeVidro(P[c.id + '_vidro'], o); for (const k in P) if (k.startsWith(c.id) && !k.endsWith('_vidro') && !k.endsWith('_longe') && !k.endsWith('_motor')) alivia(P[k].geo, P[k].esc); return m; }
  /** Carro completo, com cabine, motorista e cromados finos. Guarda os três últimos usados. */
  rico(id) { const g = this.ricos; let p = g.get(id); if (p) g.delete(id); else { p = carregaModelo(`modelos/mafia_${id}.json`).then(m => this.amarra(m, carroDaMafia(id))); p.catch(() => g.delete(id)); } g.set(id, p); if (g.size > 3) { const [velho, m] = [...g].find(([k]) => !this.lista.some(v => v.id === k && v.rica)) || []; if (velho) { g.delete(velho); m.then(q => { for (const k in q.pecas) q.pecas[k].geo.dispose(); }).catch(() => {}); } } return p; }
  nova(id, cor) { return new Viatura(this, id, cor || DE_RUA[Math.random() * DE_RUA.length | 0]); }

  /** Sombra de contato, brilho dos faróis e luz no chão de todos os carros. noite: 0 a 1. */
  quadro(noite) {
    const cam = this.E.camera; for (const v of this.lista) {
      if (v.oculta) continue; const f = v.f.ficha, e = v.grupo.matrix.elements, lx = e[0], ly = e[1], lz = e[2], ux = e[4], uy = e[5], uz = e[6], fx = e[8], fy = e[9], fz = e[10], p = v.p, d = cam ? Math.hypot(p.x - cam.x, p.y - cam.y, p.z - cam.z) : 0; if (uy > 0.5 && d < 260) {
        const a = (v.noAr ? 0.25 : 1) * (0.50 + 0.26 * v.sol) * lim(1.6 - d / 170, 0, 1), s = 0.045 + d * 0.0006, g = v.base; if (!g) this.contato.poe(p.x + ux * s, p.y + uy * s, p.z + uz * s, f.comp / 2 + 0.28, fx, fy, fz, f.larg / 2 + 0.26, lx, ly, lz, a);
        else { const { nx, ny, nz } = g, t = fx * nx + fy * ny + fz * nz; let X = fx - nx * t, Y = fy - ny * t, Z = fz - nz * t; const L = Math.hypot(X, Y, Z) || 1, m = (g.a + g.b) / 2; X /= L; Y /= L; Z /= L; const cx = p.x + fx * m, cz = p.z + fz * m, cy = g.y - ((cx - g.x) * nx + (cz - g.z) * nz) / ny; this.contato.poe(cx + nx * s, cy + ny * s, cz + nz * s, (g.a - g.b) / 2 + 0.24, X, Y, Z, f.larg / 2 + 0.26, ny * Z - nz * Y, nz * X - nx * Z, nx * Y - ny * X, a * lim(1.5 - (p.y - cy) * 1.2, 0, 1)); }
      }
      if ((v.farol > 0.02 || v.freia > 0.3) && v.ve > 0.6) {
        const zf = f.comp / 2 - 0.12, perto = lim(1 - d / 420, 0, 1), olha = cam ? ((cam.x - p.x) * fx + (cam.y - p.y) * fy + (cam.z - p.z) * fz) / Math.max(d, 0.1) : 0, kf = v.farol * noite * lim(olha * 1.6 + 0.1, 0, 1), kt = Math.max(v.farol * noite * 0.35, v.freia > 0.6 ? 0.20 + 0.38 * noite : 0) * lim(-olha * 1.6 + 0.1, 0, 1), tam = 0.44 + d * 0.010;
        const L = v.luzes; for (let k = 0; k < 4; k++) { const atras = k > 1, a = (atras ? kt : kf) * (k === 0 ? L.x : k === 1 ? L.y : k === 2 ? L.z : L.w) * (0.35 + 0.65 * perto); if (a < 0.02) continue; for (const l of v.f.lampadas[k]) { const q = v.torto ? v.chapa.leva(l, V) : V.set(l.x, l.y, l.z); q.applyMatrix4(v.grupo.matrix); if (atras) this.brilho.poe(q.x, q.y, q.z, tam * 0.6, 0, 0, 0, 0, 1.9, 0.16, 0.06, a); else this.brilho.poe(q.x + fx * 0.05, q.y + fy * 0.05, q.z + fz * 0.05, tam, 0, 0, 0, 0, 2.6, 2.0, 1.15, a); } }
        const kp = (L.x + L.y) / 2; if (!v.meu && kp > 0 && v.farol * noite > 0.2 && d < 150 && uy > 0.6) this.poca.poe(p.x + fx * (zf + 7.6) + ux * 0.12, p.y + fy * (zf + 7.6) + uy * 0.12, p.z + fz * (zf + 7.6) + uz * 0.12, 7.6, fx, fy, fz, 3.1, lx, ly, lz, 0.40 * kp * v.farol * noite * lim(1.4 - d / 110, 0, 1));
      }
    }
    this.contato.fecha(); this.poca.fecha(); this.brilho.fecha();
  }
  descarta() { for (const v of [...this.lista]) v.some(); this.E.cena.remove(this.grupo); for (const m of [this.contato, this.poca, this.brilho]) { m.obj.geometry.dispose(); m.obj.material.dispose(); } if (this.vulto) this.vulto.descarta(); if (this.leves) for (const k in this.leves.pecas) this.leves.pecas[k].geo.dispose(); for (const p of this.ricos.values()) p.then(q => { for (const k in q.pecas) q.pecas[k].geo.dispose(); }).catch(() => {}); }
}
export { DE_RUA };
