// O passeio pela ilha: carro do jogador, câmera, poeira e marcas, trânsito, lugares, trabalhos e GPS. O motor desenha; a tela é de painel.js.
import * as THREE from '../lib/three.module.min.js';
import { Particulas, Marcas } from '../efeitos.js';
import { AMASSA, Carro, ensaia } from './dirige.js';
import { Rotas } from './rotas.js';
import { FROTA, Frota, carroDaMafia } from './frota.js';
import { Transito } from './transito.js';
import { LUGARES, TRABALHOS, COR_TIPO, Trabalho } from './trabalhos.js';
import { FIM } from './comum.js';

const PASSO = 1 / 60, R = Math.random, lim = (v, a, b) => v < a ? a : v > b ? b : v, suave = (a, b, v) => { const t = lim((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, giro = a => Math.atan2(Math.sin(a), Math.cos(a)), V = (x, y, z) => new THREE.Vector3(x, y, z);
/** Onde o passeio começa: cidade, estrada e ponto dela. */
const COMECO = ['portino_cais', 40], MODOS = ['perto', 'longe', 'capo'];
/** Poeira de cada piso (cor de dia) e quanto levanta. */
const PO = { 2: [[0.80, 0.72, 0.58], 1], 3: [[0.52, 0.50, 0.34], 0.55], 4: [[0.62, 0.47, 0.32], 0.9], 5: [[0.86, 0.85, 0.82], 0.8], 6: [[0.90, 0.80, 0.60], 1], 8: [[0.93, 0.91, 0.87], 1.25] };

/** Marcos de luz no chão: anel e facho de cada trabalho, do destino e da oficina. */
class Marcos {
  constructor(u, max = 24) {
    this.max = max; this.n = 0; this.a = new Float32Array(max * 4); this.c = new Float32Array(max * 4); const g = new THREE.InstancedBufferGeometry(), p = [], uv = [], ix = [], N = 40; for (let i = 0; i <= N; i++) { const a = i / N * 2 * Math.PI; p.push(Math.cos(a), 0, Math.sin(a), Math.cos(a), 1, Math.sin(a)); uv.push(i / N, 0, i / N, 1); if (i < N) { const k = i * 2; ix.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2)); g.setIndex(ix); this.at = ['a', 'c'].map(k => { const t = new THREE.InstancedBufferAttribute(this[k], 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('i' + k, t); return t; });
    this.u = { uT: u.uT, uNoite: u.uNoite }; this.obj = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'attribute vec4 ia, ic; varying vec2 vU; varying vec4 vC; varying float vD; void main() { vU = uv; vC = ic; vec3 p = ia.xyz + vec3(position.x * ia.w, position.y * 3.4 - 0.9, position.z * ia.w); vD = distance(p, cameraPosition); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }',
      fragmentShader: `varying vec2 vU; varying vec4 vC; varying float vD; uniform float uT, uNoite; void main() { float y = vU.y * 3.4 - 0.9, f = pow(max(0.0, 1.0 - max(y, 0.0) / 2.4), 2.2), listra = smoothstep(0.45, 0.55, abs(fract(vU.x * 9.0 - uT * 0.25 + y * 0.35) - 0.5) * 2.0), a = (f * (0.32 + 0.30 * listra) + smoothstep(0.34, 0.24, abs(y - 0.12)) * 0.5) * vC.a * smoothstep(3.0, 9.0, vD); if (a < 0.004) discard; vec3 cor = vC.rgb * 1.05;
      #ifdef TONE_MAPPING
        cor /= max(toneMappingExposure, 0.1);        // a cor do anel é a mesma de dia, de tarde e de noite
      #endif
      gl_FragColor = vec4(cor, 1.0);${FIM} gl_FragColor = vec4(gl_FragColor.rgb * a, a * mix(0.88, 0.60, uNoite)); }` }));
    this.obj.frustumCulled = false; this.obj.renderOrder = 9.5; g.instanceCount = 0;
  }
  poe(x, y, z, r, cor, a = 1) { if (this.n >= this.max) return; const i = this.n++ * 4; this.a.set([x, y, z, r], i); this.c.set([cor.r, cor.g, cor.b, a], i); }
  fecha() { this.obj.geometry.instanceCount = this.n; this.obj.visible = this.n > 0; for (const t of this.at) t.needsUpdate = true; this.n = 0; }
}

export class Passeio {
  /** painel: a tela (mapa, velocímetro, avisos). avisos para fora: aoAcabar(resultado do trabalho), aoGanhar(moedas, motivo). */
  constructor({ motor, E, camera, ctl, som, prefs, painel }) {
    Object.assign(this, { motor, E, cam: camera.cam, camera, ctl, som, prefs, painel }); this.chao = E.chao; this.rotas = new Rotas(E.chao); this.frota = new Frota(E); this.quantos = 9; this.transito = new Transito(E, this.frota, this.rotas, this.quantos); this.transito.olho = E.camera; this.grupo = new THREE.Group(); E.cena.add(this.grupo);
    this.fx = new Particulas(420); this.marcas = new Marcas('#0b0b0c', 800); this.marcos = new Marcos(E.u); this.grupo.add(this.fx.obj, this.marcas.obj, this.marcos.obj); this.carro = null; this.viatura = null; this.a = [0, 0, 0, 0, 0, 0, 1]; this.b = [0, 0, 0, 0, 0, 0, 1]; this.acum = 0; this.t = 0; this.estado = 'nada'; this.pausado = false; this.farol = false;
    this.trabalho = null; this.alvo = null; this.rota = []; this.tRota = 0; this.aqui = null; this.perto = null; this.preso = 0; this.virado = 0; this.agua = 0; this.dirAgora = 0; this.tremor = 0; this.visto = {}; this.escapa = 0; this.aoAcabar = () => {}; this.aoGanhar = () => {}; this.aoTrocar = () => {}; this.cores = {}; for (const k in COR_TIPO) this.cores[k] = new THREE.Color(COR_TIPO[k]); this.pontosT = TRABALHOS.map(d => { const q = this.rotas.perto(...d.de), k = q.t.pts[q.k], e = q.t.e, i = Math.min(q.t.pts.length - 2, Math.max(1, q.k)), a = q.t.pts[i - 1] * 2, b = q.t.pts[i + 1] * 2, P = this.chao.P, h = Math.hypot(P[b] - P[a], P[b + 1] - P[a + 1]) || 1, f = e.hw * 0.5; return { d, x: P[k * 2] - (P[b + 1] - P[a + 1]) / h * f, z: P[k * 2 + 1] + (P[b] - P[a]) / h * f, y: this.chao.Y[k * 4 + 1] }; });
    { const q = this.chao.E.find(e => e.nome === 'fastello_rua'), k = q.o + 22; this.oficina = { x: this.chao.P[k * 2], z: this.chao.P[k * 2 + 1], y: this.chao.Y[k * 4 + 1] }; }
    // câmera
    this.modo = MODOS.includes(prefs.cameraM) ? prefs.cameraM : 'perto'; this.pos = V(); this.olhar = V(); this.cp = V(); this.ca = V(); this.rumo = 0; this.pitch = 0; this.ox = this.oy = 0; this.soltou = 9; this.fov = 55; this.gira = 0.7; this.vg = 0; this.novo = true; this.encosta = 1; this.lado = 0; this.vaoX = this.vaoY = 0;
  }

  get ids() { return FROTA.map(c => c.id); }
  /** Estrago do carro do jogador, de 0 a 1. */
  get dano() { return this.carro ? this.carro.dano : 0; }
  ficha(id) { return carroDaMafia(id); }
  get rumoMapa() { return this.modo === 'capo' ? this.carro.h : this.rumo; }
  async muda(hora) { await this.E.muda(hora); if (!this.andou || this.estado === 'garagem') this.farol = false; this.farolSozinho(); }
  /** De noite o farol já começa ligado. */
  farolSozinho() { const f = this.E.noite > 0.3; if (f !== this.farolAuto) { this.farolAuto = f; this.farol = f; this.ctl.bF.classList.toggle('aceso', f); } }

  /* ---------------------------------------------------------------- carro do jogador */
  async carrega() { await this.frota.carrega(); await ensaia(FROTA.map(c => c.pronta), () => new Promise(ok => setTimeout(ok, 0))); }
  /** Troca o carro do jogador, no lugar em que ele está. */
  async veste(id, cor) {
    const f = carroDaMafia(id), vez = this.vez = {}; let onde = null; if (this.carro) { const c = this.carro; onde = [c.x, c.z, c.h, c.y + 0.5]; } if (this.viatura && this.idCarro === id) { this.viatura.pinta(cor); this.cor = cor; return; } if (this.carro) this.carro.larga();
    const c = new Carro(f.pronta, this.chao); if (onde) c.poe(...onde); else { const [nome, i] = COMECO, e = this.chao.E.find(q => q.nome === nome), k = e.o + i, P = this.chao.P, h = Math.atan2(P[k * 2 + 2] - P[k * 2 - 2], P[k * 2 + 3] - P[k * 2 - 1]); c.poe(P[k * 2] - Math.cos(h) * 1.6, P[k * 2 + 1] + Math.sin(h) * 1.6, h, this.chao.Y[k * 4 + 1] + 1); }
    if (this.viatura) this.viatura.some(); this.carro = c; this.idCarro = id; this.cor = cor; this.f = f; const v = this.viatura = this.frota.nova(id, cor); v.meu = true; v.nivel(0); this.copia(); this.a = [...this.b]; this.pousa = 0; this.marcas.ult.clear(); this.som.motorDoMundo && this.som.motorDoMundo(f); this.aoTrocar(f);
    const rico = () => this.frota.rico(id).then(m => { if (this.vez === vez && this.viatura === v && this.fim !== true) { v.rica = true; v.ricos = m; v.veste(this.motor.nivel > 3 && this.estado !== 'garagem' ? this.frota.leves : m); } }).catch(() => {}); v.veste(this.frota.leves); await rico();
  }
  copia() { const o = this.carro.origem(), q = this.carro.q, b = this.b; b[0] = o.x; b[1] = o.y; b[2] = o.z; b[3] = q[0]; b[4] = q[1]; b[5] = q[2]; b[6] = q[3]; }
  /** Põe o carro num ponto, parado. */
  poe(x, z, h, y = 1e9) { this.carro.poe(x, z, h, y); this.copia(); this.a = [...this.b]; this.novo = true; this.virado = this.agua = this.preso = 0; this.marcas.ult.clear(); this.dirAgora = 0; this.transito.esvazia(x, z, 9); }
  /** Guincho: volta para a estrada mais perto, na mão certa, virado para onde ia, com rodas e motor remendados. A lataria fica como está. */
  volta() { const c = this.carro; c.guincho(); const q = this.rotas.perto(c.x, c.z), t = q.t.pts, { P, Y } = this.chao, k = lim(q.k, 1, t.length - 2), a = t[k - 1], b = t[k + 1]; let h = Math.atan2(P[b * 2] - P[a * 2], P[b * 2 + 1] - P[a * 2 + 1]); if (Math.cos(h - c.h) < 0) h += Math.PI; const f = q.t.e.hw > 2.6 ? q.t.e.hw * 0.45 : 0, m = t[k]; this.poe(P[m * 2] - Math.cos(h) * f, P[m * 2 + 1] + Math.sin(h) * f, h, Y[m * 4 + 1] + 1); }
  desvira() { const c = this.carro; if (c.semRoda) c.guincho(); this.poe(c.x, c.z, c.h, c.y + 1.2); }
  conserta() { this.carro.conserta(); }
  trava(s) { this.travado = s; }

  /* ---------------------------------------------------------------- estados */
  garagem() { this.estado = 'garagem'; if (this.andou) this.passa(0.7); this.novo = true; this.painel.mostra(false); this.gira = 0.55; this.trocaMalha(); }
  /** Na garagem as plantas em volta do carro somem, para nada ficar entre ele e a câmera. */
  clareira() { const c = this.carro, l = this.E.verde.uLimpa.value; if (this.estado === 'garagem' && c) l.set(c.x, c.z, c.f.comp * (innerWidth < innerHeight ? 2.6 : 1.4) + 5); else l.z = 0; }
  dirige() { this.estado = 'dirige'; this.clareira(); this.pausado = false; this.andou = true; this.painel.mostra(true); this.rumo = this.carro.h; this.ctl.larga(); this.trocaMalha(); this.farolSozinho(); this.passa(1.0); this.novo = true; }
  /** Desliza a câmera de onde está para o próximo enquadramento em s segundos. */
  passa(s) { this.daqui = this.pos.clone(); this.daquiA = this.olhar.clone(); this.tPassa = this.durP = s; }
  trocaMalha() { const v = this.viatura; if (v && v.ricos) { const m = this.motor.nivel > 3 && this.estado !== 'garagem' ? this.frota.leves : v.ricos; if (m !== v.modelos) v.veste(m); } }
  trocaCamera() { this.modo = MODOS[(MODOS.indexOf(this.modo) + 1) % MODOS.length]; this.prefs.cameraM = this.modo; this.prefs.salva(); this.passa(0.45); return this.modo; }
  /** Arrastar o dedo no meio da tela olha em volta. */
  arrasta(dx, dy) { if (this.estado === 'garagem') { this.vg = -dx * 0.5; this.gira -= dx * 0.008; } else { this.ox = lim(this.ox - dx * 0.0065, -3.1, 3.1); this.oy = lim(this.oy + dy * 0.004, -0.35, 0.75); this.soltou = 0; } }

  /* ---------------------------------------------------------------- GPS e trabalhos */
  /** Destino escolhido pelo jogador no mapa: a estrada mais perto do toque. */
  aponta(x, z) { if (this.trabalho) return; const q = this.rotas.perto(x, z), k = q.t.pts[q.k], P = this.chao.P; this.marca({ x: P[k * 2], z: P[k * 2 + 1], y: this.chao.Y[k * 4 + 1], cor: '#4d7dff', nome: 'Destino' }); }
  guia(d) { const o = this.pontosT.find(q => q.d === d); this.marca({ x: o.x, z: o.z, y: o.y, cor: COR_TIPO[d.tipo], nome: d.nome }); }
  /** Leva o carro até o anel do trabalho, virado para o caminho, e começa. */
  comecaLa(d) { const o = this.pontosT.find(q => q.d === d), [tx, tz] = d.para || (d.rota ? d.rota[1] : [d.centro[0], d.centro[1]]), l = this.rotas.caminho(o.x, o.z, tx, tz), P = this.chao.P, k = l[Math.min(3, l.length - 1)]; this.poe(o.x, o.z, k === undefined ? 0 : Math.atan2(P[k * 2] - o.x, P[k * 2 + 1] - o.z), o.y + 1); this.novo = true; this.comecaTrabalho(d); }
  marca(alvo) { this.alvo = alvo; this.tRota = 0; this.rota = []; if (alvo) this.traca(); }
  traca() { const c = this.carro, a = this.alvo; if (!a || a.rota) return; this.rota = this.rotas.caminho(c.x, c.z, a.x, a.z); this.tRota = this.t; }
  comecaTrabalho(def) { if (this.trabalho) this.largaTrabalho(); this.dif = this.prefs.dif; this.perto = null; this.painel.cartao(null); this.trabalho = new Trabalho(this, def); this.painel.tarefa(this.trabalho.info); this.som.toca('confirma', 0.6, { bus: this.som.tela, varia: 0 }); }
  largaTrabalho() { if (!this.trabalho) return; this.trabalho.larga(); this.trabalho = null; this.painel.tarefa(null); this.marca(null); this.travado = 0; this.espera = 1.5; }
  acaba(r) { this.acabou = { r, em: r.medalha ? 1.1 : 0.7 }; this.painel.avisa(r.motivo, r.medalha ? 'bom' : 'ruim', 1.6); this.som.toca(r.medalha ? 'taca' : 'uuh', 0.5, { bus: this.som.tela, varia: 0 }); }
  avisa(...a) { this.painel.avisa(...a); }
  toca(n, v, op) { this.som.toca(n, v, op); }

  /** Entre dois pontos no ar, até onde o caminho está livre de paredes e morro (0 a 1). */
  livre(x0, y0, z0, x1, y1, z1) {
    const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, L = Math.hypot(dx, dz), chao = this.chao; let t = 1; for (let i = 1; i <= 6; i++) { const k = i / 6, g = chao.terra(x0 + dx * k, z0 + dz * k); if (g > y0 + dy * k) { t = Math.min(t, (i - 1) / 6 + 0.02); break; } } if (L < 0.01) return t;
    chao.solidos((x0 + x1) / 2, (z0 + z1) / 2, L / 2 + 0.3, S => { if (S.length > 8) return; const [cx, cz, ux, uz, a, b, base, topo] = S, px = x0 - cx, pz = z0 - cz, u0 = px * ux + pz * uz, w0 = -px * uz + pz * ux, du = dx * ux + dz * uz, dw = -dx * uz + dz * ux, m = 0.22; let e = 0, s = 1; for (const [p, d, h] of [[u0, du, a + m], [w0, dw, b + m]]) { if (Math.abs(d) < 1e-6) { if (Math.abs(p) > h) return; continue; } let q0 = (-h - p) / d, q1 = (h - p) / d; if (q0 > q1) { const q = q0; q0 = q1; q1 = q; } e = Math.max(e, q0); s = Math.min(s, q1); if (e > s) return; } if (e >= t || e <= 0) return; const ye = y0 + dy * e, ys = y0 + dy * s; if (Math.min(ye, ys) > topo + 0.2 || Math.max(ye, ys) < base) return; t = e; }); return t;
  }
  vendo(x, y, z) { return this.E.camera.esfera(x, y + 1, z, 3) && this.livre(this.pos.x, this.pos.y, this.pos.z, x, y + 1.4, z) > 0.98; }

  /* ---------------------------------------------------------------- um passo da física */
  passo() {
    const dt = PASSO, c = this.carro, com = c.com, i = this.ctl.dirige(); this.t += dt; this.a.splice(0, 7, ...this.b); this.quer = i;
    // volante com curso: o dedo pede, a mão acompanha; no teclado mais devagar
    const vel = (i.digital ? (Math.abs(i.dir) > Math.abs(this.dirAgora) || i.dir * this.dirAgora < 0 ? 3.0 : 5.5) : 9) * dt; this.dirAgora += lim(i.dir - this.dirAgora, -vel, vel); com.dir = this.dirAgora; com.gas += lim(i.gas - com.gas, -dt * 9, dt * 5); com.freio += lim(i.freio - com.freio, -dt * 10, dt * 6); com.mao = i.mao ? 1 : 0;
    if (this.travado > 0) { this.travado -= dt; com.gas = 0; com.freio = 0; com.mao = 1; c.gasFalso = i.gas; } if (this.pilotoTeste && !(this.travado > 0)) this.pilotoTeste(dt, c);
    this.transito.passo(dt, c, c.x, c.z); if (c.lata) for (const q of c.lata.fatos) this.quebrou(q, c); for (const e of c.eventos) this.evento(e); this.E.objetos.bate(c, (q, f, x, y, z, j, nx, nz) => this.derrubou(q, f, x, y, z, j, nx, nz)); this.E.objetos.passo(dt); for (const e of this.transito.eventos) this.doTransito(e); this.copia();
    if (this.trabalho && !this.acabou) this.trabalho.passo(dt); if (this.acabou) { this.acabou.em -= dt; if (this.acabou.em <= 0) { const { r } = this.acabou; this.acabou = null; this.largaTrabalho(); this.aoAcabar(r); return; } }
    this.cuida(dt); this.pneus(dt); this.vapor(dt);
  }
  /** Capotou, caiu na água, sumiu do mapa: põe de volta. */
  cuida(dt) {
    const c = this.carro, terra = this.chao.terra(c.x, c.z), parado = Math.abs(c.vx) + Math.abs(c.vy) + Math.abs(c.vz) < 1.6; this.virado = c.R[4] < 0.45 && parado ? this.virado + dt : 0; if (this.virado > 1.7) { this.virado = 0; this.painel.apaga(() => this.desvira()); }
    const fundo = terra < -0.5 && c.y < 0.35; this.molha = lim(0.25 - (c.y - 0.45), 0, 1.2) * (terra < -0.05 ? 1 : 0); if (this.molha > 0.05) { const k = Math.exp(-dt * this.molha * 1.7); c.vx *= k; c.vz *= k; if (Math.hypot(c.vx, c.vz) > 2 && R() < 0.7) this.respinga(c.x, 0.05, c.z, 2); }
    this.agua = fundo && c.y < -0.35 ? this.agua + dt : 0; if (this.agua > 0.9) { this.agua = -2; this.toca('mergulho', 0.8); this.painel.apaga(() => this.volta()); this.painel.avisa('Carro não nada', '', 1.8); } if (Math.abs(c.x) > 1590 || Math.abs(c.z) > 1590) this.volta();
  }
  evento(e) {
    if (e.t === 'perdido') { this.carro.q = [0, 0, 0, 1]; this.carro.x = this.a[0]; this.carro.z = this.a[2]; this.carro.vx = this.carro.vy = this.carro.vz = 0; this.volta(); return; }
    const f = e.f || 0; if (e.t === 'raspa') { if (R() < 0.4 && e.v > 3) this.faisca(e.x, e.y, e.z, 3, 3); if (this.t - (this.ultRaspa || 0) > 0.2 && (e.v > 3 || f > 1.5)) { this.ultRaspa = this.t; this.som.baque && this.som.baque('raspa', lim((f + e.v * 0.3) / 8, 0.1, 1), e); } return; } if (e.t === 'fura') { this.som.baque && this.som.baque('fura', 0.8, e); return; }
    if (f > 0.9 && this.t - (this.ultBate || 0) > 0.09) { this.ultBate = this.t; this.som.baque && this.som.baque(e.t === 'carro' ? 'carro' : 'muro', lim(f / 11, 0.08, 1), e); this.tremor = Math.max(this.tremor, lim(f / 9, 0, 1)); if (this.ctl.vibra && navigator.vibrate && f > 1.5) navigator.vibrate(Math.min(120, 20 + f * 9)); if (f > 2) { this.faisca(e.x, e.y, e.z, Math.min(24, 4 + f * 2), 4 + f * 0.3); this.poeira(e.x, e.y, e.z, Math.min(8, f), [0.7, 0.66, 0.6]); } }
    else if (e.v > 4 && R() < 0.35) this.faisca(e.x, e.y, e.z, 2, 3); if (this.trabalho) this.trabalho.bateu(f);
  }
  /** Uma peça da lataria se abriu ou se soltou, um vidro quebrou, uma roda saiu. */
  quebrou(q, c) {
    const s = this.som, em = { x: q.x, y: q.y, z: q.z }, meu = c === this.carro; if (q.t === 'vidro') { const luz = q.nome[0] === 'f' && q.nome[1] === 'a' || q.nome[0] === 'l' && q.nome[2] === 'n'; if (q.nivel > 1 || !luz) { s.baque && s.baque('vidro', luz ? 0.35 : q.nivel > 1 ? 0.9 : 0.5, em); this.cacos(q.x, q.y, q.z, luz ? 5 : q.nivel > 1 ? 16 : 4, 2.2, c); } return; }
    if (q.t === 'pendura') { s.baque && s.baque('lata', 0.5, em); if (meu) this.tremor = Math.max(this.tremor, 0.25); return; } s.baque && s.baque(q.t === 'roda' ? 'roda' : 'lata', 0.9, em); this.faisca(q.x, q.y, q.z, 8, 4); this.lascas(q.x, q.y, q.z, 5, 3, [0.12, 0.12, 0.13], c); if (meu) this.tremor = Math.max(this.tremor, 0.4);
  }
  derrubou(q, f, x, y, z, j, nx, nz) { const s = q.T.som, k = lim(f / 13, 0.08, 1), c = this.carro; this.som.baque && this.som.baque(s, k, { x, y, z }); if (this.trabalho) this.trabalho.bateu(f * Math.min(1, q.T.m / 160)); const cor = s === 'feno' ? [0.85, 0.68, 0.30] : s === 'pedra' ? [0.8, 0.77, 0.7] : [0.62, 0.45, 0.28]; this.lascas(x, y, z, Math.min(16, 4 + f), 2 + f * 0.35, cor, c); if (s === 'pedra' && f > 3) this.tremor = Math.max(this.tremor, 0.5); if (q.T.m > 45 && f > 5) c.golpe(x, y, z, nx, nz, j, f); }
  doTransito(e) {
    if (e.t === 'buzina') this.som.buzinaDe && this.som.buzinaDe(e.v.f.buzina, { x: e.v.x, y: e.v.y + 1, z: e.v.z }, 0.5, 0.22 + R() * 0.5); else if (e.t === 'quebrou') this.quebrou(e.q, e.v.carro); else if (e.t === 'raspa') { if (R() < 0.4) this.faisca(e.x, e.y, e.z, 2, 3, e.v.carro); if (this.t - (this.ultRaspaT || 0) > 0.25) { this.ultRaspaT = this.t; this.som.baque && this.som.baque('raspa', lim((e.f + e.k * 0.3) / 8, 0.1, 0.8), e); } }
    else { this.som.baque && this.som.baque('carro', lim(e.f / 12, 0.06, 1) * 0.8, e); if (e.f > 3) { this.faisca(e.x, e.y, e.z, Math.min(16, 3 + e.f), 4, e.v.carro); this.poeira(e.x, e.y, e.z, Math.min(6, e.f), [0.7, 0.66, 0.6]); } }
  }

  /** Marcas, fumaça e poeira dos pneus. */
  pneus(dt) {
    const c = this.carro, v2 = Math.hypot(c.vx, c.vz); this.tp = (this.tp || 0) + dt; const vai = this.tp > 0.033; if (vai) this.tp = 0; let grita = 0, cascalha = 0; c.rodas.forEach((w, i) => {
      const d = w.chao ? w.desl : 0, liso = w.piso < 2 || w.piso === 7; if (liso) grita = Math.max(grita, d); else if (w.chao) cascalha = Math.max(cascalha, lim(v2 / 22, 0, 1) * 0.6 + d * 0.5); if (!vai) return; const x = c.x + w.cx, y = c.y + w.cy, z = c.z + w.cz, m = c.R, larg = 0.075 + (this.f.ficha.larg - 1.3) * 0.05; this.marcas.risca(i, x, z, m[6], m[8], larg, liso ? lim((d - 0.35) * 0.9, 0, 0.62) : w.chao && w.piso === 3 && v2 > 3 ? 0.20 : 0, this.t, y + 0.025);
      if (!w.chao) return; const po = PO[w.piso]; if (po && v2 > 3 && R() < lim(v2 / 20, 0, 1) * 0.62 * po[1] + d * 0.5) { const l = this.luzPo(po[0]), k = R(); this.fx.nova({ x: x + (R() - 0.5) * 0.3, y: y + 0.12, z: z + (R() - 0.5) * 0.3, vx: c.vx * 0.22 + (R() - 0.5) * 1.6, vy: 0.5 + R() * 0.9, vz: c.vz * 0.22 + (R() - 0.5) * 1.6, cor: l, tipo: 0, de: 0.25, ate: 1.3 + k * 1.3 * lim(v2 / 16, 0.3, 1), dura: 0.8 + k * 0.7, alfa: 0.26 * po[1], arrasto: 1.6, giro: R() - 0.5 }); }
      else if (liso && d > 0.8 && R() < 0.7) { const l = this.luzPo([0.86, 0.86, 0.88]); this.fx.nova({ x, y: y + 0.1, z, vx: c.vx * 0.15 + (R() - 0.5), vy: 0.6 + R() * 0.6, vz: c.vz * 0.15 + (R() - 0.5), cor: l, tipo: 0, de: 0.22, ate: 1.1 + R() * 0.9, dura: 0.7 + R() * 0.5, alfa: Math.min(0.34, d * 0.16), arrasto: 1.4, giro: R() - 0.5 }); }
    }); this.grita = grita; this.cascalha = cascalha;
    // escapamento
    this.escapa += dt * (2.2 + c.gas * 9) * (this.f.ano < 1950 ? 1.3 : 0.8); if (this.escapa > 1 && v2 < 16) { this.escapa = 0; const f = this.f.ficha, [x, y, z] = this.noMundo(-f.larg * 0.30, 0.26, -f.comp / 2 + 0.05), l = this.luzPo([0.55, 0.55, 0.58]), m = c.R; this.fx.nova({ x, y, z, vx: c.vx * 0.6 - m[6] * (0.8 + c.gas), vy: 0.35, vz: c.vz * 0.6 - m[8] * (0.8 + c.gas), cor: l, tipo: 0, de: 0.07, ate: 0.42 + c.gas * 0.3, dura: 0.7, alfa: 0.13 + 0.12 * c.gas, arrasto: 1.5, giro: R() - 0.5 }); }
  }
  /** Radiador furado solta vapor pelo capô; motor muito machucado, fumaça escura. Vale para o jogador e para quem está quebrado por perto. */
  vapor(dt) {
    this.sopra(dt, this.carro, this.f, 1); for (const v of this.transito.lista) if (v.carro && v.carro.radiador > 0.2 && Math.abs(v.x - this.carro.x) < 70 && Math.abs(v.z - this.carro.z) < 70) this.sopra(dt, v.carro, v.f, 0.55);
  }
  sopra(dt, c, F, quanto) {
    const q = c.radiador, l = c.lata; if (q < 0.2 || !l) return; if (R() < dt * (6 + 22 * q) * quanto) { const i = l.m.por.get('mofc') * 3, tras = l.m.e.motor[1] < 0, z = tras ? l.m.X[l.m.por.get('motc') * 3 + 2] - 0.1 : (l.Z[i + 2] + c.f.cz) + 0.25, [x, y, zz] = this.noMundo((R() - 0.5) * 0.7, F.ficha.alt * 0.60, z, c), k = this.luzPo([0.92, 0.93, 0.95]); this.fx.nova({ x, y, z: zz, vx: c.vx * 0.35 + (R() - 0.5) * 0.5, vy: 1.1 + R() * 0.9, vz: c.vz * 0.35 + (R() - 0.5) * 0.5, cor: k, tipo: 0, de: 0.14, ate: 1.1 + R() * 0.9, dura: 1.1 + R() * 0.9, alfa: 0.10 + 0.20 * q, arrasto: 0.8, giro: R() - 0.5 }); }
    if (c.saude < 0.75 && R() < dt * 18 * (1 - c.saude) * quanto) { const [x, y, z] = this.noMundo((R() - 0.5) * 0.4, F.ficha.alt * 0.60, l.m.e.motor[0] + 0.3, c), k = this.luzPo([0.16, 0.15, 0.15]); this.fx.nova({ x, y, z, vx: c.vx * 0.4, vy: 1.5 + R(), vz: c.vz * 0.4, cor: k, tipo: 0, de: 0.16, ate: 1.4 + R(), dura: 1.6, alfa: 0.26, arrasto: 0.8, giro: R() - 0.5 }); }
  }
  luzPo(c) { const u = this.E.u, s = u.uSolC.value, k = u.uCeuC.value, L = this.viatura, a = 0.42 * L.sol, b = 0.75 * L.claro, l = u.uLampC.value, q = 0.35 * L.lamp; return [c[0] * (s.x * a + k.x * b + l.x * q), c[1] * (s.y * a + k.y * b + l.y * q), c[2] * (s.z * a + k.z * b + l.z * q)]; }
  noMundo(x, y, z, c = this.carro) { const m = c.R, f = c.f, b = y - f.cy, d = z - f.cz; return [c.x + x * m[0] + b * m[3] + d * m[6], c.y + x * m[1] + b * m[4] + d * m[7], c.z + x * m[2] + b * m[5] + d * m[8]]; }
  faisca(x, y, z, n, f, c = this.carro) { const e = this.cam.matrixWorld.elements; for (let i = 0; i < n; i++) { const a = R() * 6.28, v = f * (0.3 + R()), vx = Math.cos(a) * v + c.vx * 0.3, vy = (0.2 + R()) * f * 0.7, vz = Math.sin(a) * v + c.vz * 0.3, t = 0.03 + R() * 0.05; this.fx.nova({ x, y, z, vx, vy, vz, cor: [3.0, 1.5, 0.45], tipo: 1, rot: Math.atan2(vx * e[4] + vy * e[5] + vz * e[6], vx * e[0] + vy * e[1] + vz * e[2]), de: t * 1.6, ate: t * 0.4, dura: 0.18 + R() * 0.3, alfa: 1, soma: 1, peso: 8 }); } }
  lascas(x, y, z, n, f, cor, c) { const l = this.luzPo(cor); for (let i = 0; i < n; i++) { const a = R() * 6.28, v = f * R(); this.fx.nova({ x, y, z, vx: Math.cos(a) * v + c.vx * 0.5, vy: 1 + R() * f * 0.6, vz: Math.sin(a) * v + c.vz * 0.5, cor: l, tipo: 2, de: 0.05 + R() * 0.07, ate: 0.04, dura: 0.5 + R() * 0.6, alfa: 1, peso: 9, giro: (R() - 0.5) * 18 }); } }
  /** Vidro estilhaçado: pedacinhos claros que pulam e caem. */
  cacos(x, y, z, n, f, c) { const l = this.luzPo([0.80, 0.95, 1.0]); for (let i = 0; i < n; i++) { const a = R() * 6.28, v = f * R(); this.fx.nova({ x: x + (R() - 0.5) * 0.5, y: y + (R() - 0.5) * 0.3, z: z + (R() - 0.5) * 0.4, vx: Math.cos(a) * v + c.vx * 0.6, vy: 0.6 + R() * f * 0.7, vz: Math.sin(a) * v + c.vz * 0.6, cor: [l[0] * 1.3, l[1] * 1.3, l[2] * 1.3], tipo: 2, de: 0.02 + R() * 0.03, ate: 0.015, dura: 0.6 + R() * 0.5, alfa: 0.9, peso: 9, giro: (R() - 0.5) * 26 }); } }
  poeira(x, y, z, n, cor) { const l = this.luzPo(cor); for (let i = 0; i < n; i++) this.fx.nova({ x, y, z, vx: (R() - 0.5) * 3, vy: R() * 1.6, vz: (R() - 0.5) * 3, cor: l, tipo: 0, de: 0.2, ate: 0.9 + R() * 0.6, dura: 0.7 + R() * 0.4, alfa: 0.3, arrasto: 2.4, giro: R() - 0.5 }); }
  respinga(x, y, z, n) { const l = this.luzPo([0.85, 0.93, 1]), c = this.carro; for (let i = 0; i < n; i++) this.fx.nova({ x: x + (R() - 0.5) * 2, y, z: z + (R() - 0.5) * 2, vx: c.vx * 0.4 + (R() - 0.5) * 3, vy: 1.5 + R() * 3, vz: c.vz * 0.4 + (R() - 0.5) * 3, cor: l, tipo: 6, de: 0.12, ate: 0.4, dura: 0.6, alfa: 0.4, peso: 8 }); }

  /* ---------------------------------------------------------------- a cada quadro */
  quadro(dt) {
    const parado = this.pausado || this.estado !== 'dirige'; if (!this.carro) return; if (!parado) { this.acum += Math.min(dt, 0.1); while (this.acum >= PASSO) { this.acum -= PASSO; this.passo(); if (this.pausado) { this.acum = 0; break; } } }
    const k = parado ? 1 : this.acum / PASSO, { a, b } = this, v = this.viatura, c = this.carro, E = this.E, d1 = Math.min(dt, 0.05); E.atualiza(this.pausado ? 0 : dt); const s = a[3] * b[3] + a[4] * b[4] + a[5] * b[5] + a[6] * b[6] < 0 ? -1 : 1; TP.set(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k); TQ.set(a[3] * s + (b[3] - a[3] * s) * k, a[4] * s + (b[4] - a[4] * s) * k, a[5] * s + (b[5] - a[5] * s) * k, a[6] * s + (b[6] - a[6] * s) * k).normalize();
    const noite = E.noite, aceso = this.farol ? Math.max(0.45, noite) : 0; v.farol = aceso; v.freia = (c.freio > 0.1 && c.marcha > 0 && !parado) || c.com.mao ? 2.4 : aceso * 0.8; v.dir = c.dir; for (let i = 0; i < 4; i++) { const w = c.rodas[i]; v.voltas[i] = w.ang; v.susp[i] = lim(w.comp - c.f.carga[w.t] / c.f.k[w.t], -0.12, 0.13); } v.noAr = !c.noChao; v.lata = c.lata; AMASSA.junto = this.motor.nivel > 4 ? 2 : this.motor.nivel > 2 ? 3 : 5; if (v.carro) { const n = c.rpm / c.f.rpmMax, g = v.carro.chassi; g.position.y = parado ? 0 : Math.sin(this.t * c.rpm * 0.105 * 2) * 0.0022 * (1.2 - n); g.rotation.z = parado ? 0 : Math.sin(this.t * c.rpm * 0.052) * 0.0016 * (this.f.ano < 1950 ? 1.4 : 0.7) * (1.2 - n); } v.poe(TP, TQ, dt, k); if (this.transito.lista.length || this.estado === 'dirige') this.transito.quadro(k, dt, TV, TQ2);
    this.olha(dt); E.objetos.quadro(TP.x, TP.z); E.foca(TP.x, TP.y, TP.z, this.estado === 'garagem' ? 9 : 26);
    // farol de verdade do carro do jogador
    const u = E.u; const vivos = (v.luzes.x + v.luzes.y) / 2; if (aceso > 0.05 && vivos > 0) { const m = c.f, [x, y, z] = [TP.x, TP.y, TP.z], q = TV.set(0, 0, 1).applyQuaternion(TQ), h = m.alt * 0.5; u.uFarP.value.set(x + q.x * m.comp * 0.42, y + q.y * m.comp * 0.42 + h, z + q.z * m.comp * 0.42, aceso * vivos * (0.25 + 0.75 * noite)); q.y -= 0.10; u.uFarD.value.copy(q.normalize()); } else u.uFarP.value.w = 0;
    this.frota.desvia(d1, this.estado === 'dirige' && this.modo !== 'capo' ? v : null, this.cam.position, Math.abs(this.ox) > 0.35); this.frota.quadro(Math.max(noite, 0.25)); if (!parado) { this.fx.atualiza(d1); this.marcas.u.uT.value = this.t; } this.luzMarcos(); if (this.estado === 'dirige') { if (!parado) { this.lugares(dt); this.mostraDica(dt); } this.painel.quadro(this, dt, TP, this.cam); } if (this.som.mundo) this.som.mundo(dt, this, parado); this.tremor *= Math.exp(-dt * 6);
  }

  luzMarcos() {
    const m = this.marcos, c = this.carro; if (this.estado === 'dirige') { const a = this.alvo; if (a && !a.rota) m.poe(a.x, a.y, a.z, 5.5, a.c || (a.c = new THREE.Color(a.cor || '#ffc81a'))); else if (a && a.nome) m.poe(a.x, a.y, a.z, 7, a.c || (a.c = new THREE.Color(a.cor)));
      if (!this.trabalho) { for (const q of this.pontosT) { const d = Math.hypot(q.x - c.x, q.z - c.z); if (d < 320) m.poe(q.x, q.y, q.z, 3.6, this.cores[q.d.tipo], lim(2 - d / 180, 0, 1)); } const o = this.oficina, d = Math.hypot(o.x - c.x, o.z - c.z); if (d < 300) m.poe(o.x, o.y, o.z, 4, this.cores.oficina, lim(2 - d / 170, 0, 1)); } } m.fecha();
  }
  /** Onde estamos: placa da cidade, trabalho por perto, oficina, GPS. */
  lugares(dt) {
    this.tl = (this.tl || 0) + dt; if (this.tl < 0.2) return; this.tl = 0; const c = this.carro, P = this.prefs; let aqui = null; for (const l of LUGARES) if (Math.hypot(c.x - l.x, c.z - l.z) < l.r * (this.aqui === l ? 1.15 : 1)) aqui = l; if (aqui !== this.aqui) { this.aqui = aqui; if (aqui) { const novo = !P.lugares.includes(aqui.id); if (novo) { P.lugares.push(aqui.id); P.salva(); } if (novo || this.t - (this.visto[aqui.id] ?? -999) > 90) this.painel.lugar(aqui, novo); if (novo) this.aoGanhar(aqui.cidade ? 60 : 80, `${aqui.nome} descoberto`); this.visto[aqui.id] = this.t; } } if (aqui) this.visto[aqui.id] = this.t;
    this.espera = Math.max(0, (this.espera || 0) - 0.2); let perto = null;
    // com o pé no pedal e sem sair do lugar por 5 s: oferece o guincho
    { const i = this.quer, A = this.ancora || (this.ancora = [c.x, c.z]), d = Math.hypot(c.x - A[0], c.z - A[1]), tp = this.trabalho ? this.trabalho.d.tipo : ''; if (d > 9 || this.travado > 0) { A[0] = c.x; A[1] = c.z; this.preso = 0; } else if (i && (i.gas > 0.4 || i.freio > 0.4) && tp !== 'fuga' && (tp !== 'deriva' || Math.hypot(c.vx, c.vz) < 1.5)) this.preso += 0.2; if (this.preso > 5) perto = 'preso'; }
    if (!perto && !this.trabalho && !this.espera) { for (const q of this.pontosT) if (Math.hypot(q.x - c.x, q.z - c.z) < 5) perto = q.d; if (Math.hypot(this.oficina.x - c.x, this.oficina.z - c.z) < 5 && this.dano > 0.01) perto = 'oficina'; if (perto !== this.perto && Math.abs(c.vf) > 6) perto = null; } if (perto !== this.perto) { this.perto = perto; this.painel.cartao(perto); }
    const a = this.alvo; if (a && !a.rota) { const l = this.rota, q = this.chao.P; let m = 1e9, k = 0; for (let i = 0; i < l.length; i++) { const d = Math.hypot(q[l[i] * 2] - c.x, q[l[i] * 2 + 1] - c.z); if (d < m) { m = d; k = i; } } if (k > 0) l.splice(0, k); if ((m > 24 && this.t - this.tRota > 2) || !l.length) this.traca(); if (!this.trabalho && Math.hypot(a.x - c.x, a.z - c.z) < 9) { this.marca(null); this.painel.avisa('Você chegou', 'bom', 1.4); } } else if (!a) this.rota = [];
  }
  ensina() { this.dicas = { n: 0, t: 0 }; }
  /** Uma dica de cada vez, só nos primeiros passeios, trocando quando o jogador já fez. */
  mostraDica(dt) {
    const d = this.dicas; if (!d) return; d.t += dt; const c = this.carro, tq = this.ctl.tocou && this.ctl.meio !== 'teclado', L = [
      [tq ? 'Segure ACELERAR para andar' : 'W ou seta para cima acelera', () => Math.abs(c.vf) > 5], [tq ? 'O analógico é o volante: arraste para os lados' : 'A e D, ou as setas, viram o volante', () => d.t > 1.5 && Math.abs(c.com.dir) > 0.3], [tq ? 'FREAR para o carro. Parado, ele dá ré' : 'S ou seta para baixo freia e dá ré', () => d.t > 5 || c.com.freio > 0.5],
      [tq ? 'Toque na bússola para ver o mapa e os trabalhos' : 'M abre o mapa e os trabalhos', () => d.t > 6], ['Pare num anel de luz para aceitar um trabalho', () => d.t > 6 || this.trabalho] ];
    if (d.n >= L.length || this.trabalho) { this.painel.dica(null); this.dicas = null; return; } this.painel.dica(L[d.n][0]); if (d.t > 0.8 && L[d.n][1]()) { d.n++; d.t = 0; }
  }
  aceita() { const p = this.perto; if (!p) return false; if (p === 'preso') { this.painel.cartao(null); this.perto = null; this.preso = 0; this.painel.apaga(() => this.volta()); return true; } if (p === 'oficina') { this.painel.cartao(null); this.perto = null; this.painel.apaga(() => { this.conserta(); this.som.toca('chave', 0.7); this.painel.avisa('Novinho em folha', 'bom', 1.6); }); return true; } this.comecaTrabalho(p); return true; }

  /* ---------------------------------------------------------------- câmera */
  olha(dt) {
    const cam = this.cam, c = this.carro, f = c.f, pe = innerWidth < innerHeight, asp = innerWidth / innerHeight, p = TP, d1 = Math.min(dt, 0.1); let alvoFov = pe ? 68 : 54, direto = false; const fr = TV.set(0, 0, 1).applyQuaternion(TQ), h = Math.atan2(fr.x, fr.z), vel = Math.hypot(c.vx, c.vz);
    if (this.estado === 'garagem') {
      this.clareira(); this.vg += (0.16 - this.vg) * Math.min(1, dt * 1.4); this.gira += this.vg * dt; const a = h + this.gira, L = Math.max(f.comp * 1.30 + 1.0, f.comp * 0.55 / (Math.tan((pe ? 52 : 38) * Math.PI / 360) * asp * (pe ? 1 : 0.61)) + 0.9), alt = 1.25 + f.alt * 0.35, q = this.livre(p.x, p.y + 1.3, p.z, p.x + Math.sin(a) * L, p.y + alt, p.z + Math.cos(a) * L); this.encosta += (Math.max(0.45, q - 0.03) - this.encosta) * (1 - Math.exp(-dt * 5)); const e = this.encosta; this.cp.set(p.x + Math.sin(a) * L * e, p.y + alt, p.z + Math.cos(a) * L * e); this.cp.y = Math.max(this.cp.y, this.chao.acha(this.cp.x, this.cp.z, this.cp.y + 1).y + 0.35); this.ca.set(p.x, p.y + f.alt * 0.44, p.z); alvoFov = pe ? 52 : 38;
      // casa ou muro perto empurra a câmera para junto do carro: a lente abre até os quatro cantos dele caberem na parte livre da tela
      { const ex = p.x - this.cp.x, ez = p.z - this.cp.z, m = Math.hypot(ex, ez) || 1, sh = Math.sin(h), ch = Math.cos(h); let quer = 0; for (const s of [-1, 1]) for (const q of [-1, 1]) { const x = ex + sh * f.comp / 2 * s + ch * f.larg / 2 * q, z = ez + ch * f.comp / 2 * s - sh * f.larg / 2 * q; quer = Math.max(quer, Math.abs(x * ez - z * ex) / Math.max(m * 0.3, x * ex + z * ez)); } alvoFov = lim(Math.atan(quer * 1.08 / (asp * (pe ? 1 : 0.61))) * 114.6, alvoFov, 86); }
    } else if (this.modo === 'capo') {
      const y = f.alt * 0.60 + 0.24, z = f.comp * 0.10 + 0.25; TP2.set(0, y, z).applyQuaternion(TQ).add(p); this.cp.copy(TP2); TV2.set(-this.lado * 0.25, y - 0.10 + this.oy * 2, z + 9).applyQuaternion(TQ).add(p); if (this.ox) { const s = Math.sin(this.ox), q = Math.cos(this.ox), x = TV2.x - TP2.x, zz = TV2.z - TP2.z; TV2.x = TP2.x + x * q + zz * s; TV2.z = TP2.z - x * s + zz * q; } this.ca.copy(TV2); direto = true; alvoFov = pe ? 76 : 62; cam.up.set(0, 1, 0).applyQuaternion(TQ).lerp(CIMA, 0.35).normalize();
    } else {
      const longe = this.modo === 'longe', re = c.marcha < 0 && c.vf < -1.2, hv = vel > 3.5 && !re ? Math.atan2(c.vx, c.vz) : h, dif = lim(giro(hv - h), -0.9, 0.9); const quer = h + dif * 0.55, kr = 1 - Math.exp(-d1 * (vel > 2 ? 4.2 : 2.4)); this.rumo = this.novo ? h : this.rumo + giro(quer - this.rumo) * kr; this.pitch += (lim(fr.y, -0.4, 0.4) - this.pitch) * (this.novo ? 1 : 1 - Math.exp(-d1 * 3.2));
      this.soltou += dt; if (this.soltou > (vel > 4 ? 1.1 : 3.5)) { const q = Math.exp(-dt * 3); this.ox *= q; this.oy *= q; if (Math.abs(this.ox) < 0.003) this.ox = 0; if (Math.abs(this.oy) < 0.003) this.oy = 0; }
      const em = lim((1.1 - asp) / 0.6, 0, 1), L = (f.comp * 0.62 + 3.5 + vel * 0.022 + em * 2.2) * (longe ? 1.62 : 1), alt = (f.alt * 0.55 + 1.12 + em * 0.8) * (longe ? 1.75 : 1), a = this.rumo + this.ox, inc = -this.pitch * 0.72 + this.oy, cy = Math.cos(inc), sy = Math.sin(inc), yc = p.y + f.alt * 0.72, x1 = p.x - Math.sin(a) * L * cy, y1 = p.y + alt + L * sy, z1 = p.z - Math.cos(a) * L * cy, q = this.livre(p.x, yc, p.z, x1, y1, z1), al = Math.max(0.30, q * 0.96); this.encosta = al < this.encosta ? al : this.encosta + (al - this.encosta) * (1 - Math.exp(-d1 * 2.6)); const e = this.encosta;
      this.cp.set(p.x + (x1 - p.x) * e, yc + (y1 - yc) * e, p.z + (z1 - p.z) * e); const g = this.chao.acha(this.cp.x, this.cp.z, this.cp.y + 0.6).y + 0.55; if (this.cp.y < g) this.cp.y = g; const fa = 2.6 + vel * 0.05; this.ca.set(p.x + Math.sin(a) * fa, p.y + f.alt * 0.60 + 0.12 + this.pitch * fa * 0.8 - this.oy * 1.2, p.z + Math.cos(a) * fa); alvoFov += Math.min(12, vel * 0.26);
    }
    if (this.modo !== 'capo' || this.estado === 'garagem') cam.up.set(0, 1, 0); const dirL = c.wy * 0.5; this.lado += (dirL - this.lado) * (1 - Math.exp(-d1 * 5));
    if (this.novo) { this.novo = false; this.pos.copy(this.cp); this.olhar.copy(this.ca); this.encosta = this.estado === 'garagem' ? this.encosta : 1; } else if (direto) { this.pos.copy(this.cp); this.olhar.copy(this.ca); } else { const kp = 1 - Math.exp(-d1 * 14), ka = 1 - Math.exp(-d1 * 18); this.pos.x += (this.cp.x - this.pos.x) * kp; this.pos.z += (this.cp.z - this.pos.z) * kp; this.pos.y += (this.cp.y - this.pos.y) * (1 - Math.exp(-d1 * 9)); this.olhar.x += (this.ca.x - this.olhar.x) * ka; this.olhar.z += (this.ca.z - this.olhar.z) * ka; this.olhar.y += (this.ca.y - this.olhar.y) * (1 - Math.exp(-d1 * 9)); const pe2 = this.chao.terra(this.pos.x, this.pos.z) + 0.4; if (this.pos.y < pe2) this.pos.y = pe2; }
    cam.position.copy(this.pos); let alvo = this.olhar; if (this.tPassa > 0) { this.tPassa -= Math.min(dt, 0.05); if (this.tPassa > 0 && this.daqui.distanceTo(this.pos) < 60) { const t = suave(0, 1, 1 - this.tPassa / this.durP); cam.position.lerpVectors(this.daqui, this.pos, t); TA.lerpVectors(this.daquiA, this.olhar, t); alvo = TA; } }
    if (this.tremor > 0.02 && !this.pausado) { const q = this.tremor * this.tremor * 0.16, t = this.t * 41; cam.position.x += Math.sin(t * 1.1) * q; cam.position.y += Math.sin(t * 1.4 + 1) * q; cam.position.z += Math.sin(t * 0.9 + 2) * q; }
    cam.lookAt(alvo); this.fov += (alvoFov - this.fov) * (this.novo ? 1 : 1 - Math.exp(-d1 * 4)); if (Math.abs(cam.fov - this.fov) > 0.03 || cam.far !== 5000) { cam.fov = this.fov; cam.near = 0.18; cam.far = 5000; cam.updateProjectionMatrix(); } // o carro fica no meio da parte livre da tela: ao lado (ou acima) da ficha na garagem, acima do velocímetro na estrada
    const g = this.estado === 'garagem', kv = this.vista ? 1 - Math.exp(-d1 * 5) : 1; this.vista = true; this.vaoX += ((g && !pe ? 0.195 : 0) - this.vaoX) * kv; this.vaoY += ((g ? pe ? 0.215 : 0.015 : this.modo === 'capo' ? 0 : pe ? 0.085 : 0.06) - this.vaoY) * kv;
    if (Math.abs(this.vaoX) + Math.abs(this.vaoY) > 0.002) cam.setViewOffset(innerWidth, innerHeight, this.vaoX * innerWidth, this.vaoY * innerHeight, innerWidth, innerHeight); else if (cam.view && cam.view.enabled) cam.clearViewOffset();
  }

  descarta() { this.fim = true; this.estado = 'nada'; this.transito.descarta(); this.frota.descarta(); this.E.cena.remove(this.grupo); for (const o of [this.fx, this.marcas, this.marcos]) { o.obj.geometry.dispose(); o.obj.material.dispose(); } const c = this.cam; c.near = 0.3; c.far = 900; c.up.set(0, 1, 0); if (c.view) c.clearViewOffset(); c.updateProjectionMatrix(); this.painel.mostra(false); }
}
const TP = V(), TQ = new THREE.Quaternion(), TV = V(), TQ2 = new THREE.Quaternion(), TP2 = V(), TV2 = V(), TA = V(), CIMA = V(0, 1, 0);
