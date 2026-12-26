// A partida na tela: carros, bola, goleiros, efeitos. Desenha a partir de "fotos" do estado, então o replay usa o mesmo código do jogo ao vivo.
import * as THREE from './lib/three.module.min.js';
import { BOLA_R, GOL } from './dados.js';
import { volta, limita } from './sim.js';
import { criaCarro, veste } from './carro3d.js';
import { Lata, prendeCarro } from './lata3d.js';
import { criaGoleiro, animaGoleiro } from './goleiro3d.js';
import { criaBola } from './bola3d.js';
import { Particulas, Marcas, Decalques, Fita, Campo, Jatos, JATOS, medidaJato, rgb, sopro } from './efeitos.js';

const NC = 12, NB = 8, NG = 6;                          // números por carro, bola e goleiro em cada foto
const mix = (a, b, t) => a + (b - a) * t;
const aprox = (a, b, v, dt) => a + (b - a) * (1 - Math.exp(-v * dt));
const R = Math.random;

/** Guarda o estado de cada passo da simulação (os últimos segundos servem para o replay). */
export class Gravador {
  constructor(partida, max = 420) { this.p = partida; this.max = max; this.nc = partida.carros.length; this.tam = this.nc * NC + NB + 2 * NG; this.f = new Float32Array(this.tam * max); this.k = -1; this.evs = []; }
  foto(k) { const i = ((k % this.max) + this.max) % this.max; return this.f.subarray(i * this.tam, (i + 1) * this.tam); }
  grava() {
    const p = this.p, b = p.bola, q = this.foto(++this.k); let i = 0;
    for (const c of p.carros) { q.set([c.x, c.y, c.z, c.h, c.vf, c.w, c.derrapa, c.turbo ? 1 : 0, c.freando ? 1 : 0, c.tonto > 0 ? 1 : 0, c.carga, c.bote > 0 ? 1 : 0], i); i += NC; }
    q.set([b.x, b.y, b.z, b.q[0], b.q[1], b.q[2], b.q[3], b.viva ? 1 : 0], i); i += NB;
    for (const g of p.goleiros) { q.set([g.x, g.z, g.vx, g.mergulho, g.lado, g.tonto > 0 ? 1 : 0], i); i += NG; }
    while (this.evs.length && this.evs[0].k < this.k - this.max) this.evs.shift();
  }
  evento(e) { this.evs.push({ k: this.k, e }); }
}

export class Vista {
  /** E: estádio 3D; mod: { carros, goleiros }; op: { cores, meu (índice do carro do jogador ou -1), reflexo } */
  constructor(E, partida, mod, op) {
    this.E = E; this.p = partida; this.op = op; this.t = 0; this.tremor = 0; this.lum = { sol: 1, luz: 1 };
    this.cores = op.cores; this.rgbTime = op.cores.map(rgb); this.grupo = new THREE.Group(); E.cena.add(this.grupo);
    const ref = { reflexo: op.reflexo ?? 1 }, refCarro = { ...ref, u: E.u };
    this.carros = partida.carros.map(c => {
      const v = criaCarro(mod.carros, c.modelo.id, op.cores[c.time], refCarro), pecas = c.modelo.niveis; this.grupo.add(v.grupo); veste(v, pecas); v.nitro = pecas ? pecas[1] : 1; v.boca = medidaJato(v.info); v.jato = 0; v.lata = new Lata(c.modelo.id, 1 - 0.11 * ((pecas ? pecas[5] : 1) - 1)); v.sujo = 0; v.mat.userData.u.uPo.value.set(...rgb(E.vis.sujeira[0]), 0); if (v.info.rodas[0][3] > 0.7) v.mat.userData.u.uPoY.value.set(1.7, 0.9);
      return Object.assign(v, { c, s: { x: 0, y: 0, z: 0, h: 0, vf: 0, w: 0, derrapa: 0, turbo: 0, freando: 0, tonto: 0, carga: -1, bote: 0 }, rol: 0, vrol: 0, arf: 0, varf: 0, alt: 0, valt: 0, vfa: 0, dir: 0, coice: 0, sol: 1, claro: 1, pinga: 0 });
    });
    this.goleiros = partida.goleiros.map(g => { const v = criaGoleiro(mod.goleiros, E.vis.goleiro, op.cores[g.time], ref); this.grupo.add(v.grupo); return Object.assign(v, { g, e: { x: 0, z: 0, vx: 0, mergulho: 0, lado: 1, tonto: 0 }, humor: 0 }); });
    this.bola = criaBola(ref); this.bola.material.userData.u.uPo.value.set(...rgb(E.vis.sujeira[0]), E.vis.sujeira[1]); this.grupo.add(this.bola); this.b = { x: 0, y: BOLA_R, z: 0, viva: 1, v: 0 }; this.bAnt = new THREE.Vector3(); this.corBola = new THREE.Color('#15171c'); this.alvoCor = new THREE.Color();
    this.fx = new Particulas(op.leve ? 380 : 700); this.marcas = new Marcas(E.vis.marca, op.leve ? 500 : 900); this.dec = new Decalques(44); this.rastro = new Fita(26); this.mira = new Fita(20, { mira: true }); this.campo = new Campo(); this.jatos = new Jatos();
    this.grupo.add(this.jatos.obj, this.fx.obj, this.marcas.obj, this.dec.obj, this.rastro.obj, this.mira.obj, this.campo.grupo);
    this.trilha = new Float32Array(26 * 3); this.miraPts = new Float32Array(20 * 3); this.ondas = []; this.corPo = rgb(E.vis.poeira); this.qa = new THREE.Quaternion(); this.qb = new THREE.Quaternion(); this.chama = 0;
    this.lua = E.est.g < 15; this.gelo = E.est.id === 'antartida'; this.neon = E.est.id === 'toquio'; this.v3 = new THREE.Vector3();
  }

  /** Lê as fotos A e B misturadas por k (0 a 1). */
  le(A, B, k) {
    let i = 0;
    for (const v of this.carros) {
      const s = v.s, pula = Math.abs(A[i] - B[i]) + Math.abs(A[i + 2] - B[i + 2]) > 4, q = pula ? 1 : k;
      s.x = mix(A[i], B[i], q); s.y = mix(A[i + 1], B[i + 1], q); s.z = mix(A[i + 2], B[i + 2], q); s.h = A[i + 3] + volta(B[i + 3] - A[i + 3]) * q;
      s.vf = mix(A[i + 4], B[i + 4], q); s.w = mix(A[i + 5], B[i + 5], q); s.derrapa = B[i + 6]; s.turbo = B[i + 7]; s.freando = B[i + 8]; s.tonto = B[i + 9]; s.carga = B[i + 10]; s.bote = B[i + 11]; s.pulou = pula; i += NC;
    }
    const b = this.b, pula = Math.abs(A[i] - B[i]) + Math.abs(A[i + 2] - B[i + 2]) > 5, q = pula ? 1 : k;
    b.x = mix(A[i], B[i], q); b.y = mix(A[i + 1], B[i + 1], q); b.z = mix(A[i + 2], B[i + 2], q); b.viva = B[i + 7]; b.pulou = pula;
    this.qa.set(A[i + 3], A[i + 4], A[i + 5], A[i + 6]); this.qb.set(B[i + 3], B[i + 4], B[i + 5], B[i + 6]); this.bola.quaternion.copy(this.qa).slerp(this.qb, q); i += NB;
    for (const v of this.goleiros) { const e = v.e, u = Math.abs(A[i] - B[i]) > 3 ? 1 : k; e.x = mix(A[i], B[i], u); e.z = mix(A[i + 1], B[i + 1], u); e.vx = B[i + 2]; e.mergulho = mix(A[i + 3], B[i + 3], u); e.lado = B[i + 4]; e.tonto = B[i + 5]; i += NG; }
  }

  po(x, y, z, n, forca, o = {}) {
    for (let i = 0; i < n; i++) { const a = R() * 6.28, f = forca * (0.3 + R() * 0.7); this.fx.nova({ x: x + (R() - 0.5) * 0.6, y: y + R() * 0.3, z: z + (R() - 0.5) * 0.6, vx: Math.cos(a) * f, vy: 0.6 + R() * f * 0.5, vz: Math.sin(a) * f, cor: this.corPo, tipo: 0, de: 0.35, ate: 1.5 + R(), dura: (0.6 + R() * 0.7) * (this.lua ? 2 : 1), alfa: 0.42, arrasto: this.lua ? 0.8 : 2.2, giro: R() - 0.5, ...o }); }
  }
  faisca(x, y, z, n, f, c = [1, 0.72, 0.28]) {
    for (let i = 0; i < n; i++) { const a = R() * 6.28, v = f * (0.4 + R()); this.fx.nova({ x, y, z, vx: Math.cos(a) * v, vy: R() * f * 0.9, vz: Math.sin(a) * v, cor: c.map(k => k * 3), tipo: 6, de: 0.11 + R() * 0.07, ate: 0.02, dura: 0.25 + R() * 0.4, alfa: 1, soma: 1, peso: this.lua ? 6 : 22 }); }
  }
  estrelas(x, y, z, n, c) { for (let i = 0; i < n; i++) { const a = i / n * 6.28; this.fx.nova({ x, y, z, vx: Math.cos(a) * 7, vy: 3 + R() * 3, vz: Math.sin(a) * 7, cor: c.map(k => k * 2.2 + 0.4), tipo: 3, de: 0.75, ate: 0.15, dura: 0.5 + R() * 0.2, alfa: 1, soma: 0.8, arrasto: 3, giro: 6 }); } }
  confete(x, y, z, n, cs, f = 16) {
    for (let i = 0; i < n; i++) { const a = R() * 6.28, v = f * Math.sqrt(R()); this.fx.nova({ x, y, z, vx: Math.cos(a) * v, vy: 6 + R() * f * 0.9, vz: Math.sin(a) * v, cor: cs[i % cs.length], tipo: this.gelo && i % 3 === 0 ? 5 : 2, de: 0.26, ate: 0.2, dura: 1.6 + R() * 1.6, alfa: 1, arrasto: 1.6, peso: this.lua ? 2 : 6, giro: (R() - 0.5) * 16 }); }
  }
  onda(x, z, c, r = 10, dura = 0.6, y = 0.05) { this.ondas.push({ x, z, c, r, dura, t: 0, y }); }

  /** Leva a pancada para a lataria: ela amassa onde bateu, e a roda mais perto entorta um pouco. */
  amassa(v, e, nx, nz, g, largo) {
    const { D, x, z } = v.lata.bate(v.s, e.x, e.z, nx, nz, g, largo); if (!v.lata.usada) v.lata.liga(v); if (D < 0.07) return;
    for (const w of v.rodas) if (Math.sign(w.x) === Math.sign(x) && Math.hypot(w.x - x, w.z - z) < w.r + 0.42) { w.cai = limita((w.cai || 0) + Math.sign(w.x) * D * 0.42, -0.13, 0.13); w.torta = limita((w.torta || 0) + (R() - 0.5) * D, -0.10, 0.10); }
  }

  /** Troca o carro do jogador pelo modelo completo da garagem. Os dois ficam no mesmo lugar e só um aparece: o leve continua fazendo a sombra. */
  enriquece(modelos) {
    const v = this.carros[this.meu]; if (!v || v.ricos) return; prendeCarro(modelos, v.id); const r = criaCarro(modelos, v.id, this.cores[v.c.time], { reflexo: this.op.reflexo ?? 1, u: this.E.u, irmao: v }), malhas = g => { const l = []; g.traverse(o => { if (o.isMesh) l.push(o); }); return l; };
    v.leves = malhas(v.grupo); v.ricos = malhas(r.grupo); for (const m of v.ricos) { m.castShadow = false; m.visible = false; } if (r.cano && v.cano) v.cano.add(...r.cano.children); for (const o of [...r.chassi.children]) if (o !== r.cano) v.chassi.add(o); r.rodas.forEach((w, i) => v.rodas[i].gira.add(...w.gira.children)); this.mostraRico();
  }
  mostraRico() { const v = this.carros[this.meu]; if (!v || !v.ricos) return; const sim = this.op.nivel ? this.op.nivel() <= 2 : true; if (sim === v.rico) return; v.rico = sim; for (const m of v.leves) m.layers.set(sim ? 1 : 0); for (const m of v.ricos) m.visible = sim; }

  /** Efeito visual de cada acontecimento da simulação. replay: a lataria já levou essa pancada. */
  evento(e, replay = false) {
    const s = e.carro ? this.carros[e.carro.i].s : null;
    switch (e.tipo) {
      case 'trombada': { const f = Math.min(1, e.forca / 30); if (!replay) { const pa = e.a.f.peso, pb = e.b.f.peso, k = 2 * e.forca / (pa + pb); this.amassa(this.carros[e.a.i], e, -e.nx, -e.nz, k * pb, 0.55); this.amassa(this.carros[e.b.i], e, e.nx, e.nz, k * pa, 0.55); } this.faisca(e.x, e.y, e.z, 5 + f * 16, 5 + f * 8); if (f > 0.35) this.po(e.x, 0.3, e.z, 4, 3); for (const c of [e.a, e.b]) { const v = this.carros[c.i]; v.vrol += (R() - 0.5) * 7 * f; v.valt += 2.2 * f; v.varf += (R() - 0.5) * 5 * f; } this.treme(f * 0.5, e.x, e.z); break; }
      case 'parede': if (e.carro && !replay) this.amassa(this.carros[e.carro.i], e, e.nx, e.nz, e.forca, 1.1); this.faisca(e.x, e.y, e.z, 4 + Math.min(12, e.forca * 0.4), 4 + e.forca * 0.15); if (!e.bola) this.treme(Math.min(0.35, e.forca * 0.012), e.x, e.z); else if (e.y > 3.2) this.campo.bate(e); break;
      case 'quique': if (e.forca > 6) { this.po(e.x, 0.1, e.z, Math.min(9, e.forca * 0.5), 2 + e.forca * 0.12); this.onda(e.x, e.z, this.corPo, 2 + e.forca * 0.08, 0.35); } break;
      case 'trave': this.faisca(e.x, e.y, e.z, 18, 9, [1, 1, 0.8]); this.treme(0.3, e.x, e.z); break;
      case 'toque': this.po(e.x, 0.4, e.z, 2, 2); break;
      case 'dividida': this.estrelas(e.x, 2, e.z, 12, [1, 0.95, 0.6]); this.faisca(e.x, 1.2, e.z, 16, 10); this.onda(e.x, e.z, [1.6, 1.6, 1.5], 6, 0.45); this.po(e.x, 0.3, e.z, 6, 4); this.treme(0.35, e.x, e.z); break;
      case 'lancou': { const q = e.carro.modelo.id === 'canhao', v = this.carros[e.carro.i]; v.coice = 1; v.varf -= 2 + 3 * e.carga; this.onda(this.b.x, this.b.z, this.rgbTime[e.carro.time].map(k => k * 1.6 + 0.3), 3 + 4 * e.carga, 0.4);
        const h = s.h, bx = s.x + Math.sin(h) * 2.4, bz = s.z + Math.cos(h) * 2.4, y = q ? 1.8 : 0.9; for (let i = 0; i < (q ? 16 : 7); i++) this.fx.nova({ x: bx, y, z: bz, vx: Math.sin(h + (R() - 0.5) * 0.7) * (6 + R() * 12), vy: R() * 3, vz: Math.cos(h + (R() - 0.5) * 0.7) * (6 + R() * 12), cor: i % 2 ? [0.9, 0.86, 0.8] : [3, 1.5, 0.4], tipo: i % 2 ? 0 : 4, soma: i % 2 ? 0 : 1, de: 0.4, ate: q ? 2.2 : 1.2, dura: 0.35 + R() * 0.4, alfa: 0.7, arrasto: 4 });
        this.treme(0.12 + e.carga * (q ? 0.4 : 0.2), s.x, s.z); break; }
      case 'roubo': this.estrelas(e.x, 1.4, e.z, 10, this.rgbTime[e.ladrao.time]); this.onda(e.x, e.z, this.rgbTime[e.ladrao.time].map(k => k * 1.6 + 0.3), 5, 0.4); break;
      case 'escapou': if (e.autor) this.estrelas(this.b.x, 1.4, this.b.z, 6, [1, 1, 1]); break;
      case 'bote': this.po(s.x - Math.sin(s.h) * 2, 0.2, s.z - Math.cos(s.h) * 2, 7, 5); this.carros[e.carro.i].varf -= 2.5; break;
      case 'pastilha': this.onda(e.x, e.z, [0.4, 2.2, 1.6], 4, 0.45); for (let i = 0; i < 10; i++) { const a = R() * 6.28; this.fx.nova({ x: e.x + Math.cos(a), y: 0.2, z: e.z + Math.sin(a), vy: 4 + R() * 5, cor: [0.5, 2.4, 1.8], tipo: 6, soma: 1, de: 0.2, ate: 0.02, dura: 0.5 + R() * 0.3, alfa: 1 }); } break;
      case 'turbo': this.onda(s.x - Math.sin(s.h) * 2.2, s.z - Math.cos(s.h) * 2.2, [2.4, 1.1, 0.3], 3, 0.3); break;
      case 'defesa': if (e.goleiro) { this.estrelas(e.x, e.y, e.z, 9, [1, 1, 1]); this.goleiros[e.goleiro.time].humor = 1; this.tHumor = 1.0; } break;
      case 'derrubou': this.estrelas(e.x, 2.6, e.z, 9, [1, 0.9, 0.3]); this.treme(0.4, e.x, e.z); break;
      case 'dominou': this.onda(this.b.x, this.b.z, this.rgbTime[e.carro.time].map(k => k * 1.4 + 0.15), 2.6, 0.28); break;
      case 'gol': { const c = this.rgbTime[e.time], cs = [c, [0.95, 0.95, 0.92], c, this.E.vis.id === 'coliseu' ? [0.62, 0.02, 0.05] : [1, 0.78, 0.15]]; this.confete(e.x, 2.2, e.z, this.op.leve ? 70 : 150, cs); this.faisca(e.x, 2, e.z, 30, 20, c.map(k => k + 0.3));
        for (let i = 0; i < 4; i++) this.ondas.push({ x: e.x, z: e.z, c: c.map(k => k * 2.4 + 0.3), r: 14 + i * 7, dura: 0.7 + i * 0.16, t: -i * 0.07, y: 0.06 }); this.po(e.x, 0.4, e.z, 16, 12); this.treme(1, e.x, e.z);
        this.goleiros[1 - e.time].humor = -1; this.goleiros[e.time].humor = 1; this.tHumor = 4; this.E.bateRede(Math.sign(e.z), e.x, e.y, e.z, Math.min(1.8, 0.5 + e.v * 0.03)); break; }
    }
  }

  treme(f, x, z) { const d = Math.hypot(x - this.foco.x, z - this.foco.z); this.tremor = Math.max(this.tremor, f * limita(1.3 - d / 45, 0.1, 1)); }
  get foco() { return this.meu >= 0 ? this.carros[this.meu].s : this.b; }
  get meu() { return this.op.meu; }

  /** Atualiza tudo para o quadro. ops: { mira: {rumo, v, noGol, carga} | null, dono (time com a bola ou -1), aoVivo } */
  quadro(dt, camera, ops = {}) {
    this.t += dt; const { E, b, t, dec } = this; E.atualiza(dt); dec.comeca(); this.jatos.comeca();
    this.mostraRico(); for (const v of this.carros) this.carro(v, dt, ops);
    // bola
    const viva = b.viva > 0.5; this.bola.visible = viva; this.bola.position.set(b.x, b.y, b.z);
    E.luzEm(b.x, b.z, this.lum); const ub = this.bola.material.userData.u; ub.uSol.value = aprox(ub.uSol.value, b.y > 6 ? 1 : this.lum.sol, 10, dt);
    this.alvoCor.set(ops.dono >= 0 ? this.cores[ops.dono] : '#15171c'); if (ops.dono >= 0) this.alvoCor.multiplyScalar(0.8); this.corBola.lerp(this.alvoCor, 1 - Math.exp(-10 * dt)); ub.uTinta.value.copy(this.corBola);
    if (this.neon) { ub.uBrilho.value = 0.9; ub.uCorBrilho.value.set(ops.dono >= 0 ? this.cores[ops.dono] : '#8ff2ff'); }
    const vel = b.pulou ? 0 : this.v3.set(b.x, b.y, b.z).distanceTo(this.bAnt) / Math.max(dt, 1e-3); this.bAnt.set(b.x, b.y, b.z); b.v = aprox(b.v, Math.min(vel, 70), 12, dt);
    if (viva) { const k = limita(1 - (b.y - BOLA_R) / 9, 0.18, 1); dec.poe(0, b.x, b.z, 0, 1.5 + (1 - k), 1.5 + (1 - k), [0, 0, 0], 0.62 * k); if (b.y > 3.2) dec.poe(3, b.x, b.z, 0, 1.6, 1.6, [1, 1, 1], limita((b.y - 3.2) / 3, 0, 0.75)); }
    // rastro
    const T = this.trilha; if (b.pulou || !viva) for (let i = 0; i < 26; i++) T.set([b.x, b.y, b.z], i * 3);
    this.tr = (this.tr || 0) + dt; while (this.tr > 1 / 90) { this.tr -= 1 / 90; T.copyWithin(3, 0, 75); T.set([b.x, b.y, b.z], 0); } T.set([b.x, b.y, b.z], 0);
    const fr = limita((b.v - 27) / 22, 0, 1), ur = this.rastro.u; ur.uAlfa.value = aprox(ur.uAlfa.value, viva ? fr * 0.85 : 0, 12, dt); this.rastro.obj.visible = ur.uAlfa.value > 0.02;
    if (this.rastro.obj.visible) { const c = this.rgbTime[ops.ultimo ?? 0]; ur.uCor.value.setRGB(c[0] * 1.5 + 0.25, c[1] * 1.5 + 0.25, c[2] * 1.5 + 0.25); this.rastro.molda(T, q => BOLA_R * 0.92 * (1 - q * 0.8), camera.position); }
    // mira
    const m = ops.mira, um = this.mira.u; um.uT.value = t; um.uAlfa.value = aprox(um.uAlfa.value, m ? 1 : 0, 16, dt); this.mira.obj.visible = um.uAlfa.value > 0.03;
    if (m) { const comp = 7 + m.carga * 24, M = this.miraPts; for (let i = 0; i < 20; i++) { const d = BOLA_R + 0.3 + comp * i / 19; M.set([b.x + Math.sin(m.rumo) * d, 0.07, b.z + Math.cos(m.rumo) * d], i * 3); } um.uComp.value = comp; if (m.noGol) um.uCor.value.setRGB(0.35, 2.0, 0.7); else um.uCor.value.setRGB(1.6, 1.6, 1.6); this.mira.molda(M, q => 0.55 + 0.35 * m.carga, null); }
    // tochas do Coliseu
    if (E.tochas.length) { this.fogo = (this.fogo || 0) + dt * E.tochas.length * (this.op.leve ? 4 : 9); while (this.fogo > 1) { this.fogo--; const q = E.tochas[R() * E.tochas.length | 0], g = R(); this.fx.nova({ x: q[0] + (R() - 0.5) * 0.36, y: q[1] + 0.2, z: q[2] + (R() - 0.5) * 0.36, vx: (R() - 0.5) * 0.5, vy: 1.9 + R() * 1.5, vz: (R() - 0.5) * 0.5, cor: [1.35 + g * 1.1, 0.22 + g * 0.62, 0.012 + g * 0.05], tipo: 4, soma: 0.12, de: 0.62 + R() * 0.2, ate: 0.10, dura: 0.42 + R() * 0.34, alfa: 0.85, giro: (R() - 0.5) * 2 }); } }
    // goleiros
    if (this.tHumor > 0) { this.tHumor -= dt; if (this.tHumor <= 0) for (const v of this.goleiros) v.humor = 0; }
    for (const v of this.goleiros) { const e = v.e; animaGoleiro(v, e, t, dt, v.g.time === 0 ? -1 : 1, e.mergulho > 0.4 ? 0 : v.humor); E.luzEm(e.x, limita(e.z, -E.est.L + 2, E.est.L - 2), this.lum); v.mat.userData.u.uSol.value = this.lum.sol; dec.poe(0, e.x + e.lado * e.mergulho * 1.2, e.z, 0, 1.5 + e.mergulho * 1.6, 1.4, [0, 0, 0], 0.5); }
    // pastilhas e ondas
    for (const q of this.p.pastilhas) dec.poe(2, q.x, q.z, 0, 1.9, 1.9, q.espera > 0 ? [0.55, 0.6, 0.6] : [0.18, 1.0, 0.72], 0.9, q.espera > 0 ? 1 - q.espera / 7 : 1, 0.028);
    for (let i = this.ondas.length - 1; i >= 0; i--) { const o = this.ondas[i]; o.t += dt; if (o.t >= o.dura) { this.ondas.splice(i, 1); continue; } if (o.t < 0) continue; const k = o.t / o.dura; dec.poe(4, o.x, o.z, 0, o.r, o.r, o.c, (1 - k) * (1 - k), 1 - (1 - k) ** 3, o.y); }
    dec.fecha(t); this.jatos.fecha(t); this.fx.atualiza(dt); this.campo.atualiza(dt); this.marcas.u.uT.value = t; this.tremor = Math.max(0, this.tremor - dt * 2.4);
    if (E.torcida) { const u = E.torcida.material.uniforms; u.uAnimo.value.x = aprox(u.uAnimo.value.x, ops.animo ? ops.animo[0] : 0.3, 5, dt); u.uAnimo.value.y = aprox(u.uAnimo.value.y, ops.animo ? ops.animo[1] : 0.3, 5, dt); }
  }

  carro(v, dt, ops) {
    const { s, c, info } = v, { E, dec, t } = this, sx = Math.sin(s.h), cz = Math.cos(s.h), ac = s.pulou ? 0 : limita((s.vf - v.vfa) / Math.max(dt, 1e-3), -60, 60); v.vfa = s.vf;
    v.grupo.position.set(s.x, s.y, s.z); v.grupo.rotation.y = s.h;
    // carroceria: molas de rolagem, arfagem e altura
    const h = Math.min(dt, 1 / 30), ar = limita(s.w * s.vf * 0.0042, -0.13, 0.13), aa = limita(-ac * 0.0022, -0.09, 0.09) + (s.bote ? -0.06 : 0) + (s.carga >= 0 ? 0.035 * s.carga : 0);
    v.vrol += ((ar - v.rol) * 150 - v.vrol * 13) * h; v.rol += v.vrol * h; v.varf += ((aa - v.arf) * 150 - v.varf * 13) * h; v.arf += v.varf * h; v.valt += ((0 - v.alt) * 220 - v.valt * 14) * h; v.alt += v.valt * h;
    if (s.y <= 0.01 && Math.abs(s.vf) > 5) v.valt += (R() - 0.5) * Math.min(1, Math.abs(s.vf) / 30) * 0.9;
    v.chassi.rotation.set(limita(v.arf, -0.25, 0.25), 0, limita(v.rol, -0.3, 0.3) + (s.tonto ? Math.sin(t * 26) * 0.05 : 0)); v.chassi.position.y = limita(v.alt, -0.12, 0.35);
    v.dir = aprox(v.dir, limita(s.w * 2.7 / Math.max(5, Math.abs(s.vf)) * 1.7, -0.6, 0.6), 14, dt); v.giro += s.vf * dt;
    for (const w of v.rodas) { w.eixo.rotation.y = (w.frente ? v.dir : 0) + (w.torta || 0); w.eixo.rotation.z = w.cai || 0; w.gira.rotation.x = (v.giro / w.r) % 6.2832; } v.lata.quadro(dt);
    v.sujo = Math.min(1, v.sujo + (s.y < 0.15 ? Math.abs(s.vf) * (1 + s.derrapa * 0.25) : 0) * dt / 900); v.mat.userData.u.uPo.value.w = E.vis.sujeira[1] * (0.18 + 0.82 * v.sujo);
    if (v.cano) { v.coice = Math.max(0, v.coice - dt * 2.6); const k = v.coice * v.coice; v.cano.rotation.x = -0.03 - (s.carga >= 0 ? 0.16 * s.carga : 0) - k * 0.10; for (const m of v.cano.children) m.position.z = (m.userData.z0 ??= m.position.z) - k * 0.55; }
    E.luzEm(s.x, s.z, this.lum); v.sol = aprox(v.sol, this.lum.sol, 9, dt); v.claro = aprox(v.claro, this.lum.luz, 9, dt); v.luz(v.sol, v.claro); v.mat.userData.u.uBrilho.value = (0.55 + 0.45 * (1 - v.sol)) * (s.turbo ? 1.6 + Math.sin(t * 60) * 0.3 : 1);
    // chão: sombra de contato e anel do jogador
    const k = limita(1 - s.y / 4, 0, 1); dec.poe(0, s.x, s.z, s.h, c.hw * 1.42, c.hl * 1.22, [0, 0, 0], 0.72 * k);
    if (c.i === this.meu && !ops.semAnel) dec.poe(1, s.x, s.z, s.h, 3.5, 3.5, [1, 1, 1], 0.85);
    // rodas de trás: poeira e marca
    const vel = Math.abs(s.vf), chao = s.y < 0.15, d = limita((s.derrapa - 2.2) / 7, 0, 1), arr = (s.freando ? 0.8 : 0) + d + (s.turbo && vel < 24 ? 0.6 : 0);
    v.pinga += dt * ((vel > 6 ? vel * 0.35 : 0) * (this.neon ? 0.1 : 1) + arr * 34) * (this.op.leve ? 0.5 : 1);
    v.rodas.forEach((w, i) => {
      if (w.frente) return; const lado = w.eixo.position.x, x = s.x + cz * lado + sx * w.eixo.position.z, z = s.z - sx * lado + cz * w.eixo.position.z;
      this.marcas.risca(c.i * 4 + i, x, z, sx, cz, 0.17, chao ? limita(arr * 0.75 + (this.neon ? 0 : vel > 8 ? 0.10 : 0), 0, 0.62) : 0, t);
      if (chao && v.pinga > 1) { v.pinga -= 1; this.fx.nova({ x, y: 0.15, z, vx: -sx * vel * 0.12 + (R() - 0.5) * 2, vy: 0.8 + R() * 1.4 + arr, vz: -cz * vel * 0.12 + (R() - 0.5) * 2, cor: this.corPo, tipo: this.gelo && R() < 0.3 ? 6 : 0, de: 0.3, ate: 1.1 + arr * 1.2, dura: (0.5 + R() * 0.5) * (this.lua ? 2.2 : 1), alfa: 0.24 + 0.22 * Math.min(1, arr), arrasto: 1.6, giro: R() - 0.5, peso: this.lua ? 0.6 : 0 }); }
    });
    // turbo: jatos nos escapes, com o clarão deles no chão
    v.jato = s.turbo ? aprox(v.jato, 1, 22, dt) : Math.max(0, v.jato - dt * 6);
    if (v.jato > 0.04) { const cima = info.fumaca_cima, [r, comp] = v.boca; for (const q of info.bocal) { const [l, y, t2] = sopro(info, q); this.jatos.poe(s.x + cz * q[0] + sx * q[2], s.y + q[1] + v.alt, s.z - sx * q[0] + cz * q[2], cz * l + sx * t2, y, cz * t2 - sx * l, r, comp, v.jato, v.nitro); }
      const q = info.bocal[0]; if (!cima) dec.poe(5, s.x + sx * (q[2] - comp * 0.45), s.z + cz * (q[2] - comp * 0.45), s.h, 1.7, 1.3 + comp * 0.6, JATOS[v.nitro - 1][2], 0.6 * v.jato * limita(1 - s.y / 2, 0, 1)); }
    if (!s.turbo && info.fumaca_cima && ac > 9 && R() < dt * 30) for (const q of info.bocal) this.fx.nova({ x: s.x + cz * q[0] + sx * q[2], y: q[1], z: s.z - sx * q[0] + cz * q[2], vy: 2.4, vx: (R() - 0.5), cor: [0.12, 0.12, 0.13], tipo: 0, de: 0.2, ate: 0.9, dura: 0.6, alfa: 0.4, arrasto: 1 });
    // ímã do Gatuno: faíscas até a bola do rival
    if (info.ima && this.b.viva && ops.dono >= 0 && ops.dono !== c.time) { const dx = this.b.x - s.x, dz = this.b.z - s.z, dist = Math.hypot(dx, dz); if (dist < 7.5 && dx * sx + dz * cz > 0 && R() < dt * 40) { const q = info.ima[R() < 0.5 ? 0 : 1], x = s.x + cz * q[0] + sx * q[2], z = s.z - sx * q[0] + cz * q[2], n = 5; for (let i = 1; i <= n; i++) { const f = i / n; this.fx.nova({ x: mix(x, this.b.x, f) + (R() - 0.5) * 0.5, y: mix(q[1], this.b.y, f) + (R() - 0.5) * 0.5, z: mix(z, this.b.z, f) + (R() - 0.5) * 0.5, cor: this.rgbTime[c.time].map(k2 => k2 * 2 + 0.8), tipo: 6, soma: 1, de: 0.13, ate: 0.03, dura: 0.10, alfa: 1 }); } } }
  }

  descarta() { for (const v of this.carros) v.lata.descarta(); this.E.cena.remove(this.grupo); this.grupo.traverse(o => { if (o.material) o.material.dispose(); }); for (const o of [this.fx, this.marcas, this.dec, this.jatos, this.rastro, this.mira]) o.obj.geometry.dispose(); this.bola.geometry.dispose(); this.campo.q[0].m.geometry.dispose(); }
}
