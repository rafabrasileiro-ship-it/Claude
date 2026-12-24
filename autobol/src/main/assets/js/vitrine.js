// Garagem e oficina: o carro escolhido no centro do campo. Na garagem ele gira devagar; na oficina a câmera chega perto da peça,
// o capô abre, o motor velho sai no guincho, o novo entra e ronca pela primeira vez. Dá para girar com o dedo.
import * as THREE from './lib/three.module.min.js';
import { criaCarro, criaMotor, materialCarro, veste } from './carro3d.js';
import { Decalques, Particulas, Jatos, JATOS, medidaJato, sopro, rgb } from './efeitos.js';

const R = Math.random, lim = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, suave = t => { t = lim(t); return t * t * (3 - 2 * t); }, mix = (a, b, k) => a + (b - a) * k;
/** Passa um pouco do ponto e volta, como tampa pesada no fim do curso. */
const mola = t => { t = lim(t); const s = 1.25, q = t - 1; return 1 + (s + 1) * q * q * q + s * q * q; };

// De onde a câmera olha: [giro, altura do olho, distância, altura do alvo, alvo à frente, alvo ao lado], para um campo de 36° na altura livre da tela.
const COFRE = { flecha: [1.15, 1.98, 1.72, 0.60, -1.17], canhao: [0.50, 2.15, 1.85, 0.74, 1.52], besouro: [2.75, 1.38, 1.62, 0.84, -1.45], gatuno: [0.06, 1.78, 1.55, 0.45, 1.42], brutus: [0.55, 3.0, 1.85, 1.46, 1.40], foguete: [2.25, 1.98, 2.15, 0.86, -1.68] };
const ATRAS = { flecha: 1, besouro: 1, foguete: 1 }, ATRAS_SAI = { besouro: 1, foguete: 1 }, caixa = new THREE.Box3(), meio3 = new THREE.Vector3();
function vista(parte, id, info) {
  if (parte === 'motor') return ATRAS[id] ? [2.28, 2.3, 6.0, 0.72, -0.2] : [0.72, 2.3, 6.0, id === 'brutus' ? 1.1 : 0.75, 0.2];
  if (parte === 'turbo') return [2.55, 1.7, 5.4, 0.8, -0.9];
  if (parte === 'pneus') { const [x, y, z] = info.rodas[0]; return [1.02, y + 0.75, 3.2, y, z, x]; }
  if (parte === 'lancador') return id === 'canhao' ? [1.0, 2.6, 6.2, 1.15, 0] : [0.42, 1.5, 5.6, 0.75, 0.6];
  if (parte === 'ima') return id === 'gatuno' ? [-0.62, 1.9, 4.8, 1.05, 0.5] : [-0.45, 1.5, 5.6, 0.75, 0.6];
  return [0.86, 1.9, 6.0, id === 'brutus' ? 1.1 : 0.75, 0];
}
// Giro do motor na primeira acelerada: [segundos, giro]
const RONCO = [[0, 0], [0.10, 0.10], [0.45, 0.13], [0.55, 0.34], [0.85, 0.16], [1.10, 0.92], [1.38, 0.30], [1.62, 1.08], [2.05, 1.12], [2.45, 0.20]];
/** Gancho do guincho: corrente que vem do alto, moitão amarelo e duas cintas até o motor. Usa o mesmo material do motor. */
function criaGancho(mat) {
  const P = [], N = [], C = [], M = [], X = [], v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3(), q = new THREE.Matrix4();
  const poe = (g, m, cor, pbr) => { const f = g.toNonIndexed(), p = f.attributes.position, k = f.attributes.normal; nm.getNormalMatrix(m); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m); n.fromBufferAttribute(k, i).applyMatrix3(nm).normalize(); P.push(v.x, v.y, v.z); N.push(n.x, n.y, n.z); C.push(...cor, 1); M.push(...pbr); X.push(0, 0, 0, 0); } g.dispose(); f.dispose(); };
  const reta = (a, b, r, cor, pbr) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), c = d.length(); poe(new THREE.CylinderGeometry(r, r, c, 8, 1), q.compose(A.add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1)), cor, pbr); };
  const aco = [0.62, 0.65, 0.70], metal = [0.9, 0.32, 0, 0], tinta = [0, 0.35, 0, 0];
  for (let i = 0; i < 46; i++) poe(new THREE.TorusGeometry(0.030, 0.0085, 6, 10), q.compose(new THREE.Vector3(0, 0.56 + i * 0.062, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, i % 2 ? Math.PI / 2 : 0, 0)), new THREE.Vector3(0.78, 1.35, 1)), aco, metal);
  poe(new THREE.CylinderGeometry(0.075, 0.075, 0.075, 20), q.compose(new THREE.Vector3(0, 0.46, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)), new THREE.Vector3(1, 1, 1)), [0.98, 0.72, 0.05], tinta); poe(new THREE.CylinderGeometry(0.026, 0.026, 0.085, 12), q, aco, metal);
  poe(new THREE.TorusGeometry(0.038, 0.012, 8, 16), q.compose(new THREE.Vector3(0, 0.355, 0), new THREE.Quaternion(), new THREE.Vector3(1, 1.15, 1)), aco, metal);
  for (const l of [1, -1]) reta([l * 0.004, 0.33, 0], [l * 0.20, -0.03, 0], 0.011, [0.85, 0.10, 0.08], [0, 0.7, 0, 0]);
  const g = new THREE.BufferGeometry(), at = (a, k) => new THREE.BufferAttribute(new Float32Array(a), k); g.setAttribute('position', at(P, 3)); g.setAttribute('normal', at(N, 3)); g.setAttribute('cor', at(C, 4)); g.setAttribute('pbr', at(M, 4)); g.setAttribute('ext', at(X, 4)); const m = new THREE.Mesh(g, mat); m.castShadow = true; m.visible = false; return m;
}
const curva = (c, t) => { let i = 1; while (i < c.length - 1 && c[i][0] < t) i++; const [a, x] = c[i - 1], [b, y] = c[i]; return mix(x, y, lim((t - a) / (b - a))); };

export class Vitrine {
  /** modelos: carros da partida (leves); fonte: { detalhe(id), motores(id) }, promessas com o carro completo e os cinco motores dele. */
  constructor(E, modelos, cor, fonte, som) {
    this.E = E; this.mod = modelos; this.fonte = fonte; this.som = som; this.cor = cor; this.grupo = new THREE.Group(); E.cena.add(this.grupo); this.dec = new Decalques(4); this.fx = new Particulas(320); this.jatos = new Jatos(8); this.jato = 0; this.grupo.add(this.dec.obj, this.jatos.obj, this.fx.obj);
    this.a = 0.7; this.va = 0; this.y = 0; this.vy = 0; this.t = 0; this.po = rgb(E.vis.poeira); this.lum = {}; this.ox = null; this.oy = 0;
    this.oficina = false; this.parte = 'motor'; this.niveis = [1, 1, 1, 1, 1, 1]; this.capo = 0; this.querCapo = 0; this.giro = 0; this.ex = 0; this.treme = 0; this.matMotor = materialCarro(cor, { u: E.u }); this.festa = null; this.livre = { x: 0.5, y: 0.5, w: 1, h: 1 };
  }

  mostra(id, niveis) {
    if (niveis) this.niveis = [...niveis]; if (this.id === id) { this.arruma(); return; } this.id = id; this.tr = null; this.mots = null; this.capo = this.querCapo = 0; this.poe(this.mod, id); this.y = 2.2; this.vy = 0; this.bateu = false;
    this.fonte.detalhe(id).then(m => { if (this.id === id && !this.fim) this.poe(m, id); }).catch(() => {}); if (this.oficina || id === 'foguete') this.buscaMotores();
  }
  poe(modelos, id) { this.tira(); this.carro = criaCarro(modelos, id, this.cor, { u: this.E.u }); this.completo = this.carro.capos.length > 0; this.grupo.add(this.carro.grupo); this.arruma(); }
  tira() { if (this.gancho) { this.larga({ grupo: this.gancho }); this.gancho.visible = false; } if (this.carro) { this.grupo.remove(this.carro.grupo); this.carro.descarta(); this.carro = this.motor = this.velho = null; } }
  arrasta(dx) { if (this.oficina) this.ex += dx * 0.008; else { this.va = dx * 0.6; this.a += dx * 0.01; } }

  /* ---------------------------------------------------------------- oficina */
  /** Entra ou sai da oficina. */
  trabalha(sim) { if (this.oficina === sim) return; this.oficina = sim; this.ex = 0; if (sim) { this.a = Math.atan2(Math.sin(this.a), Math.cos(this.a)); this.buscaMotores(); } else { this.pula(); this.querCapo = 0; } }
  buscaMotores() { const id = this.id; if (this.mots && this.mots.de === id) { this.arruma(); return; } this.fonte.motores(id).then(m => { if (this.id === id && !this.fim) { this.mots = { de: id, m }; this.arruma(); } }).catch(() => {}); }
  /** Deixa o carro com as peças que ele tem: motor no cofre, cor do aro e das proteções. */
  arruma() {
    const c = this.carro; if (!c) return; veste(c, this.niveis); if (!this.completo || !this.mots || this.tr) return;
    if (!this.motor || this.motor.nivel !== this.niveis[0]) { this.larga(this.motor); this.motor = this.encaixa(this.niveis[0]); } if (c.bocal) c.bocal.visible = !this.motor;
  }
  encaixa(nivel) { const c = this.carro, k = c.info.cofre, m = criaMotor(this.mots.m, nivel, this.matMotor); m.grupo.scale.setScalar(k.esc || 1); c.chassi.add(m.grupo); this.leva(m, 0); caixa.setFromObject(m.grupo); m.topo = caixa.isEmpty() ? 0.4 : caixa.max.y - caixa.min.y; m.grupo.getWorldPosition(meio3); m.topo = caixa.max.y - meio3.y; return m; }
  larga(m) { if (m && m.grupo.parent) m.grupo.parent.remove(m.grupo); }
  /** Caminho do motor: u = 0 no lugar, 1 fora de vista. Na frente ou no meio sobe; no Besouro sai por trás; no Foguete desliza pela cauda. */
  leva(m, u) {
    const p = this.carro.info.cofre.pos, id = this.id, g = m.grupo; let y = 2.3 * u, z = 0;
    if (id === 'besouro') { z = -1.25 * suave(u / 0.5); y = 2.0 * suave((u - 0.38) / 0.62); } else if (id === 'foguete') { z = -2.5 * suave(u / 0.62); y = 2.4 * suave((u - 0.55) / 0.45); }
    m.y = y; m.z = z; g.position.set(p[0], p[1] + y, p[2] + z); const b = suave(u * 2.5) * (1 - u); g.rotation.set(0.05 * Math.sin(this.t * 5) * b, 0.34 * Math.sin(u * 3.1), 0.07 * Math.sin(this.t * 4.1 + 1) * b); m.u = u; m.fora = y > 0.05;
  }
  /** Gancho preso em cima do motor m (ou subindo sozinho: extra metros acima dele). */
  prende(m, extra = 0) {
    if (!this.gancho) this.gancho = criaGancho(this.matMotor); const g = this.gancho, p = this.carro.info.cofre.pos; if (g.parent !== this.carro.chassi) this.carro.chassi.add(g); g.visible = extra < 2.6; g.position.set(p[0], p[1] + (m.topo || 0.4) + m.y + extra, p[2] + m.z); g.rotation.y = m.grupo.rotation.y;
  }
  /** Mostra outro nível no cofre, só para ver. */
  espia(nivel) {
    if (this.tr || !this.mots || !this.completo) return false; if (this.motor && this.motor.nivel === nivel) return true;
    this.larga(this.motor); this.motor = this.encaixa(nivel); this.pop = 0; if (this.carro.bocal) this.carro.bocal.visible = false; const p = this.noMundo(this.carro.info.cofre.pos, 0.3); this.faisca(p, 16, 2.2); return true;
  }
  abreCapo(b) { if (this.tr) return; b = b ? 1 : 0; if (b === this.querCapo) return; this.querCapo = b; if (this.som) this.som.toca('capo', b ? 0.7 : 0.45, { bus: this.som.tela }); if (!b && this.motor && this.motor.nivel !== this.niveis[0]) { this.larga(this.motor); this.motor = null; this.arruma(); } }

  /** Troca o motor do nível `de` pelo `nivel`, do começo ao fim; depois chama avisa(). */
  troca(de, nivel, avisa) {
    this.niveis[0] = nivel; if (!this.mots || !this.completo) { this.arruma(); avisa(); return; }
    if (this.motor && this.motor.nivel !== de) { this.larga(this.motor); this.motor = null; } if (!this.motor) this.motor = this.encaixa(de); if (this.carro.bocal) this.carro.bocal.visible = false;
    const ab = this.capo > 0.6, A = ab ? 0 : 0.45, B = A + (ab ? 0.5 : 1.15), C = B + 0.92, D = C + 0.85, L = D + 0.5, F = L + 2.55; this.tr = { t: 0, nivel, avisa, A, B, C, D, L, F, fim: F + 1.0, c0: this.capo, feito: {} }; this.ex *= 0.3; this.querCapo = 1;
  }
  pula() { const q = this.tr; if (!q) return; this.tr = null; this.larga(this.velho); this.velho = null; this.larga(this.motor); this.motor = null; this.capo = this.querCapo = 0; this.giro = 0; this.arruma(); if (this.som) this.som.prova(null); q.avisa(); }

  passo(dt) {
    const q = this.tr, c = this.carro, s = this.som, uma = (n, t, f) => { if (q.t >= t && !q.feito[n]) { q.feito[n] = 1; f(); } }, som = (n, v, o) => s && s.toca(n, v, { bus: s.tela, ...o }), k = c.info.cofre, meio = [k.pos[0], k.pos[1] + 0.25, k.pos[2]]; q.t += dt; const t = q.t;
    uma('abre', q.A, () => q.c0 < 0.6 && som('capo', 0.8)); if (t < q.F) this.capo = Math.max(q.c0, lim((t - q.A) / 0.85));
    uma('solta', q.B - 0.12, () => { som('chave', 0.65); this.som && this.som.prova(this.id); }); if (t > q.B - 0.12 && t < q.B + 0.5 && R() < dt * 30) this.faisca(this.noMundo([meio[0] + (R() - 0.5) * k.larg * 0.8, meio[1], meio[2] + (R() - 0.5) * k.comp * 0.7]), 5, 2.4);
    uma('puxa', q.B, () => som('guincho', 0.5)); uma('desce', q.C - 0.05, () => som('guincho', 0.42, { taxa: 0.86, min: 0 }));
    uma('sai', q.B, () => { this.velho = this.motor; this.motor = null; if (c.bocal) c.bocal.visible = false; }); if (this.velho) { const u = lim((t - q.B) / 0.88); this.leva(this.velho, u * u * (1.6 - 0.6 * u)); this.prende(this.velho); if (u >= 1) { this.larga(this.velho); this.velho = null; } }
    uma('entra', q.C, () => { this.motor = this.encaixa(q.nivel); }); if (this.motor && t < q.D && t >= q.C) { const u = 1 - lim((t - q.C) / (q.D - q.C)); this.leva(this.motor, 1 - (1 - u) * (1 - u) * (1 - u) * (1 - u * -0.0)); this.prende(this.motor); }
    if (this.carro.info.cofre && !ATRAS_SAI[this.id]) { if (t < q.B && t > q.B - 0.5 && this.motor) this.prende(this.motor, 2.7 * (1 - suave((t - q.B + 0.5) / 0.46))); if (t > q.D && this.motor && this.gancho && this.gancho.visible) this.prende(this.motor, 3.2 * suave((t - q.D - 0.12) / 0.9)); } else if (t > q.D && this.gancho) this.gancho.visible = false; else if (this.gancho && this.gancho.visible) this.gancho.visible = ((this.velho || this.motor) || { y: 0 }).y > 0.03;
    uma('senta', q.D, () => { this.leva(this.motor, 0); this.treme = 0.55; this.vc = -1.5; som('encaixe', 0.95); const p = this.noMundo(meio); this.faisca(p, 46, 3.4); for (const [x, , z] of c.info.rodas) for (const l of [1, -1]) this.roda(this.noMundo([l * x, 0.12, z]), 9, 1.7); });
    uma('aperta', q.D + 0.12, () => som('chave', 0.5, { taxa: 1.12, min: 0 })); uma('liga', q.L, () => { som('arranque', 0.7); });
    if (t > q.L && t < q.F) { this.giro = curva(RONCO, t - q.L); if (s) s.giraProva(this.giro, t - q.L < 0.5 ? 0 : 1); this.fogo(dt, this.giro); }
    uma('fecha', q.F, () => { q.c1 = this.capo; }); if (t >= q.F) { const u = lim((t - q.F - 0.15) / 0.42); this.capo = 1 - u * u; this.giro += (0 - this.giro) * Math.min(1, dt * 5); if (s) s.giraProva(this.giro, 1 - u); uma('bate', q.F + 0.55, () => { som('encaixe', 0.55, { taxa: 1.5, min: 0 }); this.treme = 0.25; this.vc = -0.8; }); }
    if (t >= q.fim) { this.tr = null; this.capo = this.querCapo = 0; this.giro = 0; if (s) s.prova(null); this.arruma(); q.avisa(); }
  }

  /** Comemoração curta quando a peça comprada não é o motor. */
  celebra(parte, niveis) { this.niveis = [...niveis]; this.arruma(); this.festa = { parte, t: 0 }; const c = this.carro, s = this.som; if (!c) return; this.vy = 3.1; this.y = Math.max(this.y, 0.01); this.bateu = true; if (s) s.toca('chave', 0.6, { bus: s.tela });
    const som = { turbo: 'turbo', pneus: 'derrapa', lancador: this.id === 'canhao' ? 'canhao' : 'chutao', ima: 'pastilha', blindagem: 'batidao' }[parte]; if (s) s.toca(som, 0.7, { bus: s.tela, atraso: 0.45 });
    if (parte === 'pneus') for (const [x, y, z] of c.info.rodas) for (const l of [1, -1]) this.faisca(this.noMundo([l * (x + 0.2), y, z]), 14, 2.4); }
  passoFesta(dt) {
    const f = this.festa, c = this.carro, i = c.info; f.t += dt; if (f.t > 1.7) { this.festa = null; for (const w of c.rodas) w.gira.rotation.x = 0; if (c.cano) c.cano.position.z = -1.42; return; }
    const uma = (t, g) => { if (f.t >= t && f.t - dt < t) g(); }, frente = i.boca || [0, 0.8, 2.3];
    if (f.parte === 'turbo' && f.t > 0.4) this.fogo(dt, 1.2);
    if (f.parte === 'pneus') for (const w of c.rodas) w.gira.rotation.x += dt * 26 * Math.max(0, 1 - f.t / 1.6);
    if (f.parte === 'lancador') { uma(0.45, () => { const p = this.noMundo(frente); this.faisca(p, 40, 5); this.roda(p, 20, 3.4); this.treme = 0.4; }); if (c.cano) c.cano.position.z = -1.42 - 0.4 * Math.exp(-Math.max(0, f.t - 0.45) * 6) * (f.t > 0.45 ? 1 : 0); }
    if (f.parte === 'ima' && f.t < 1.2) for (let k = 0; k < 3; k++) { const a = R() * 6.28, r = 2.2 + R(), p = this.noMundo([Math.cos(a) * r * 0.8, 0.9 + Math.sin(a) * r * 0.5, 2.6 + R() * 1.4]), q = this.noMundo(i.ima ? i.ima[k & 1] : [0, 0.7, 2.0]); this.fx.nova({ x: p[0], y: Math.max(0.1, p[1]), z: p[2], vx: (q[0] - p[0]) * 2.6, vy: (q[1] - p[1]) * 2.6, vz: (q[2] - p[2]) * 2.6, cor: [0.5, 1.4, 3.2], tipo: 6, soma: 1, de: 0.10, ate: 0.03, dura: 0.38, alfa: 1 }); }
    if (f.parte === 'blindagem') uma(0.45, () => { for (const x of [-0.8, 0, 0.8]) this.faisca(this.noMundo([x, 0.7, 2.2]), 18, 4); this.treme = 0.35; });
  }

  noMundo([x, y, z], sobe = 0) { const s = Math.sin(this.a), c = Math.cos(this.a); return [c * x + s * z, y + sobe + this.y, -s * x + c * z]; }
  /** Faíscas em risco, viradas para onde voam. */
  faisca([x, y, z], n, f, cor = [2.8, 1.25, 0.30]) {
    const e = this.cam ? this.cam.matrixWorld.elements : [1, 0, 0, 0, 0, 1, 0, 0];
    for (let i = 0; i < n; i++) { const a = R() * 6.28, v = f * (0.35 + R()), vx = Math.cos(a) * v, vy = (0.1 + R()) * f * 0.8, vz = Math.sin(a) * v, t = 0.045 + R() * 0.075; this.fx.nova({ x, y, z, vx, vy, vz, cor: R() < 0.3 ? cor.map(k => k * 0.6 + 1.2) : cor, tipo: 1, rot: Math.atan2(vx * e[4] + vy * e[5] + vz * e[6], vx * e[0] + vy * e[1] + vz * e[2]), de: t, ate: t * 0.35, dura: 0.18 + R() * 0.34, alfa: 1, soma: 1, peso: 7 }); }
  }
  roda([x, y, z], n, f) { for (let i = 0; i < n; i++) { const a = i / n * 6.28, v = f * (0.8 + R() * 0.4); this.fx.nova({ x: x + Math.cos(a) * 0.35, y, z: z + Math.sin(a) * 0.35, vx: Math.cos(a) * v, vy: 0.3 + R() * 0.5, vz: Math.sin(a) * v, cor: this.po, tipo: 0, de: 0.12, ate: 0.55, dura: 0.7, alfa: 0.30, arrasto: 4 }); } }
  fogo(dt, giro) {
    const i = this.carro.info, sx = Math.sin(this.a), cz = Math.cos(this.a), forte = lim((giro - 0.55) * 2.4); this.jato = Math.max(this.jato, forte); this.fg = (this.fg || 0) + dt * (giro > 0.08 ? 7 + 10 * forte : 0);
    while (this.fg > 1) { this.fg--; for (const q of i.bocal) { const g = i.bocal_r ? 1 : 0, cima = i.fumaca_cima, [x, y, z] = this.noMundo(q);
      if (R() < 0.5 && !(g && forte > 0)) this.fx.nova({ x, y, z, vx: cima ? (R() - 0.5) * 0.4 : -sx * 1.6, vy: cima ? 2 : 0.5, vz: cima ? (R() - 0.5) * 0.4 : -cz * 1.6, cor: cima ? [0.10, 0.10, 0.11] : [0.45, 0.45, 0.47], tipo: 0, de: 0.14, ate: 0.8, dura: 0.8, alfa: 0.22, arrasto: 1.4, giro: R() - 0.5 }); } }
  }

  /* ---------------------------------------------------------------- a cada quadro */
  /** livre (garagem): { x, y } desloca o centro da imagem (fração da tela) para o carro ficar na parte sem painel. Na oficina vale this.livre. */
  quadro(dt, camera, livre) {
    const d1 = Math.min(dt, 0.05); this.t += dt; this.E.atualiza(dt); const c = this.carro, of = this.oficina;
    this.vy -= 24 * d1; this.y += this.vy * d1; if (this.y < 0) { this.y = 0; if (!this.bateu) for (let i = 0; i < 18; i++) { const a = i / 18 * 6.28, f = 3 + R() * 3; this.fx.nova({ x: Math.cos(a) * 1.4, y: 0.2, z: Math.sin(a) * 2, vx: Math.cos(a) * f, vy: 0.8, vz: Math.sin(a) * f, cor: this.po, tipo: 0, de: 0.4, ate: 1.5, dura: 0.8, alfa: 0.4, arrasto: 3 }); } this.bateu = true; this.vy = this.vy < -2 ? -this.vy * 0.22 : 0; }
    if (of) { this.a += (0 - this.a) * (1 - Math.exp(-5 * dt)); this.va = 0; } else { this.va += (0.32 - this.va) * Math.min(1, dt * 1.6); this.a += this.va * dt * (this.va > 1 || this.va < -1 ? 0.4 : 1); }
    if (c) {
      if (this.tr) this.passo(d1); else { const v = this.querCapo - this.capo; if (v) this.capo = lim(this.capo + Math.sign(v) * d1 / (v > 0 ? 0.85 : 0.5)); this.giro += ((of && this.capo > 0.7 ? 0.10 : 0) - this.giro) * Math.min(1, d1 * 2); } if (this.festa) this.passoFesta(d1);
      const g = this.giro, sobe = c.info.cano ? lim((this.capo - 0.32) / 0.68) : this.capo; c.abre(this.tr && this.tr.t >= this.tr.F ? sobe : mola(sobe)); if (c.cano) c.cano.rotation.x = -(c.info.cano || 0) * suave(this.capo * 1.9);
      if (this.motor) { this.motor.gira(d1, g); if (this.pop < 1) { this.pop = Math.min(1, this.pop + d1 * 6); this.motor.grupo.scale.setScalar((c.info.cofre.esc || 1) * (0.86 + 0.14 * mola(this.pop))); } if (g > 0.02 && !(this.tr && this.tr.t < this.tr.D)) { const f = 0.0022 + 0.004 * g; this.motor.grupo.rotation.z = Math.sin(this.t * (60 + 60 * g)) * f * 1.6; } }
      this.vc = (this.vc || 0) + (-(this.yc || 0) * 260 - (this.vc || 0) * 14) * d1; this.yc = (this.yc || 0) + this.vc * d1; c.chassi.position.y = this.yc * 0.5 + (g > 0.05 ? Math.sin(this.t * 71) * 0.0035 * g : 0); c.chassi.rotation.z = g > 0.05 ? Math.sin(this.t * 53) * 0.0022 * g : 0;
      c.grupo.position.y = this.y; c.grupo.rotation.y = this.a; this.E.luzEm(0, 0, this.lum); c.luz(this.lum.sol, this.lum.luz); this.matMotor.userData.u.uSol.value = this.lum.sol * (0.55 + 0.45 * this.capo); this.matMotor.userData.u.uBrilho.value = 0.75 + 0.5 * g;
    }
    this.acende(d1); this.dec.comeca(); if (c && this.jato > 0.04 && !c.info.fumaca_cima) { const [, comp] = medidaJato(c.info), z = c.info.bocal[0][2] - comp * 0.45, p = this.noMundo([0, 0, z]); this.dec.poe(5, p[0], p[2], this.a, 1.7, 1.3 + comp * 0.6, JATOS[this.niveis[1] - 1][2], 0.7 * this.jato); } this.dec.poe(0, 0, 0, this.a, 1.5, 2.8, [0, 0, 0], 0.75 * Math.max(0, 1 - this.y / 4)); this.dec.fecha(this.t); this.fx.atualiza(d1); this.olha(dt, camera, livre); this.E.foca(0, 0, of ? 7 : 14);
  }

  /** Jatos nos escapes enquanto o motor grita; apagam sozinhos. */
  acende(dt) {
    this.jatos.comeca(); const c = this.carro; if (c && this.jato > 0.04) { const i = c.info, [r, comp] = medidaJato(i), k = i.bocal_r ? 0.55 : 0.62, sx = Math.sin(this.a), cz = Math.cos(this.a); for (const q of i.bocal) { const [x, y, z] = this.noMundo(q), [l, alto, f] = sopro(i, q); this.jatos.poe(x, y + c.chassi.position.y, z, cz * l + sx * f, alto, cz * f - sx * l, r * (i.bocal_r ? 1 : 0.62), comp * k, this.jato, this.niveis[1]); } }
    this.jatos.fecha(this.t); this.jato = Math.max(0, this.jato - dt * 7);
  }

  olha(dt, camera, livre) {
    const k = this.cam = camera.cam, em = 1 - camera.em, w = innerWidth, h = innerHeight; let x = livre.x, y = livre.y, treme = 0;
    if (this.oficina && this.carro) {
      const L = this.livre, perto = this.parte === 'motor' && (this.querCapo || this.capo > 0.35), fim = this.tr && this.tr.t > this.tr.F + 0.35, v = perto && !fim ? COFRE[this.id] : vista(this.parte, this.id, this.carro.info), [a0, ye, d, ya, za, xa = 0] = v;
      const e = perto ? lim(this.ex, -0.75, 0.75) : this.ex, a = a0 + e, q = 0.325 / (Math.tan(camera.fov * Math.PI / 360) * Math.min(L.h, L.w * w / h / (perto ? 1.35 : 1.5))) * (perto ? 1 : 0.84); this.ex = perto ? e : this.ex;
      camera.a2.set(xa, ya, za); camera.p2.set(xa + Math.sin(a) * d * q, Math.max(0.35, ya + (ye - ya) * q), za + Math.cos(a) * d * q); camera.move(dt, 4.6, 4.6); x = 0.5 - L.x; y = 0.5 - L.y; treme = this.treme; this.treme *= Math.exp(-6 * dt); k.near = 0.12;
    } else { const d = 7.9 + 2.6 * em; camera.p2.set(Math.sin(0.5) * d, 2.5 + 0.7 * em, Math.cos(0.5) * d); camera.a2.set(0, 1.0, 0); camera.move(dt, 4, 4); k.near = 0.3; }
    camera.aplica(dt, treme * 0.45); if (this.ox === null) { this.ox = x; this.oy = y; } const f = 1 - Math.exp(-6 * dt); this.ox += (x - this.ox) * f; this.oy += (y - this.oy) * f; k.setViewOffset(w, h, this.ox * w, this.oy * h, w, h);
  }

  descarta(camera) { this.fim = true; if (this.som) this.som.prova(null); camera.cam.near = 0.3; camera.cam.clearViewOffset(); this.E.cena.remove(this.grupo); this.tira(); if (this.gancho) this.gancho.geometry.dispose(); this.matMotor.dispose(); for (const o of [this.dec, this.fx, this.jatos]) { o.obj.geometry.dispose(); o.obj.material.dispose(); } }
}
