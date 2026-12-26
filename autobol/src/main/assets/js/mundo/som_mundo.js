// Som do mundo aberto, em cima do som do jogo: motor do carro, pneus, vento, buzinas de época, bichos conforme a hora, mar perto da praia, sinos e motores do trânsito.
const lim = (v, a, b) => v < a ? a : v > b ? b : v, suave = (a, b, x) => { const t = lim((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, R = Math.random;
/** Altura (Hz) das gravações de motor em marcha lenta e em giro alto (as mesmas do futebol). */
const GRAVA = { flecha: [22, 77], canhao: [21, 50], besouro: [48, 66], gatuno: [24, 130], brutus: [27, 88] };
const AMBIENTE = ['mar', 'passaros', 'cigarras', 'grilos'], CHAO = ['derrapa', 'terra', 'vento'];
const GOLPES = ['ahuga', 'dupla', 'fina', 'sino', 'madeira', 'caco', 'garrafa', 'batida1', 'batida2', 'batida3', 'batidao', 'parede', 'mergulho', 'conta', 'vai', 'taca', 'uuh', 'chave', 'moedas', 'confirma', 'troca', 'encaixe', 'arranque', 'quique2'];
/** Quanto se ouve de cada bicho: [dia, fim de tarde, noite]. */
const BICHOS = { passaros: [0.50, 0.34, 0], cigarras: [0.20, 0.16, 0], grilos: [0, 0.16, 0.42] };
/** Torres com sino. */
const SINOS = [[90, 60], [1215, 385], [-560, -335], [-880, 440], [482, -110]];

export class SomMundo {
  constructor(som) { this.s = som; this.f = null; this.eu = null; this.outros = []; this.l = {}; this.dentro = false; this.mar = 0; this.tm = 0; this.sino = 12; this.hz = [0, 0]; }
  get tela() { return this.s.tela; }
  toca(n, v, o) { this.s.toca(n, v, o); }
  pausa(b) { this.s.pausa(b); if (b) this.buzina(false); }
  entra() { const s = this.s; this.dentro = true; s.menu(false); for (const v of s.camas) s.para(v, 0.8); s.camas = []; this.prepara(); }
  /** Busca os sons e liga as voltas; chamado de novo se o áudio só acordar depois. */
  async prepara() {
    const s = this.s; if (!s.ctx || this.pronto || this.indo) return; this.indo = true; const c = s.ctx; if (!this.bus) { this.bus = c.createGain(); this.bus.gain.value = 0; this.bus.connect(s.cena); } await s.carrega([...AMBIENTE, ...CHAO, ...GOLPES]); this.indo = false; if (!this.dentro) return; for (const n of AMBIENTE) this.l[n] = s.volta(n, this.bus, 0); for (const n of CHAO) this.l[n] = s.volta(n, s.surdo, 0); this.bus.gain.setTargetAtTime(1, c.currentTime, 0.8); this.pronto = true; if (this.f) this.motorDoMundo(this.f);
  }
  sai() { const s = this.s; this.dentro = false; this.pronto = false; this.buzina(false); if (!s.ctx) return; for (const k in this.l) s.para(this.l[k], 0.4); this.l = {}; this.solta(this.eu); this.eu = null; for (const v of this.outros) this.solta(v); this.outros = []; this.f = null; s.pausa(false); setTimeout(() => { if (!this.dentro) for (const n of AMBIENTE) s.esquece(n); }, 1500); }

  /* ---------------------------------------------------------------- motores */
  voz(fonte) { const s = this.s, c = s.ctx, saida = c.createGain(), pan = c.createStereoPanner ? c.createStereoPanner() : null; saida.gain.value = 0; if (pan) { saida.connect(pan); pan.connect(s.motores); } else saida.connect(s.motores); return { fonte, saida, pan, b: s.volta(`m_${fonte}_b`, saida), a: s.volta(`m_${fonte}_a`, saida), giro: 0, carga: 0 }; }
  solta(v) { if (!v) return; this.s.para(v.a, 0.2); this.s.para(v.b, 0.2); setTimeout(() => { v.saida.disconnect(); if (v.pan) v.pan.disconnect(); }, 600); }
  /** Troca o motor do jogador (com a partida do motor de arranque). */
  motorDoMundo(f) { this.f = f; const s = this.s; if (!this.pronto) return; const vez = this.vez = {}, n = f.som.fonte; s.carrega([`m_${n}_b`, `m_${n}_a`]).then(() => { if (this.vez !== vez || !this.dentro) return; this.solta(this.eu); this.eu = this.voz(n); this.eu.nasce = s.ctx.currentTime + 0.5; s.toca('arranque', 0.30, { bus: s.motores, varia: 0.04 }); }); }
  /** giro e carga de 0 a 1; vol final. */
  gira(v, som, giro, carga, vol, dt) {
    if (!v || !v.a || !v.b || !Number.isFinite(giro + carga + vol)) return; const t = this.s.ctx.currentTime, [hb, ha] = GRAVA[v.fonte]; v.giro += (giro - v.giro) * Math.min(1, dt * 14); v.carga += (carga - v.carga) * Math.min(1, dt * 9); const hz = som.min + (som.max - som.min) * v.giro, x = suave(0.08, 0.50, v.giro) * Math.PI / 2;
    v.b.g.gain.setTargetAtTime(Math.cos(x) * 0.85, t, 0.03); v.a.g.gain.setTargetAtTime(Math.sin(x) * (0.48 + 0.52 * v.carga), t, 0.03); v.b.s.playbackRate.setTargetAtTime(hz / hb, t, 0.03); v.a.s.playbackRate.setTargetAtTime(hz / ha, t, 0.03); v.saida.gain.setTargetAtTime(vol * som.vol * (0.52 + 0.48 * v.carga), t, 0.05);
  }

  /* ---------------------------------------------------------------- a cada quadro */
  mundo(dt, p, parado) {
    const s = this.s, c = s.ctx; if (!c || c.state !== 'running') return; if (!this.pronto) { this.prepara(); return; } const t = c.currentTime, e = p.cam.matrixWorld.elements, o = s.ouve; o.x = e[12]; o.y = e[13]; o.z = e[14]; const q = Math.hypot(e[0], e[2]) || 1; o.rx = e[0] / q; o.rz = e[2] / q; const car = p.carro, vel = Math.hypot(car.vx, car.vz), garagem = p.estado === 'garagem', liga = (n, g, tx) => { const v = this.l[n]; if (!v) return; v.g.gain.setTargetAtTime(g, t, 0.10); if (tx) v.s.playbackRate.setTargetAtTime(tx, t, 0.10); };
    if (this.eu && t > this.eu.nasce) { const f = car.f, gas = car.travado || p.travado > 0 ? car.gasFalso || 0 : car.gas; let giro = lim((car.rpm - f.lenta) / (f.rpmMax - f.lenta), 0, 1.08); if (p.travado > 0) giro = this.falso = (this.falso || 0) + ((gas ? 0.75 : 0) - (this.falso || 0)) * Math.min(1, dt * 5); this.gira(this.eu, p.f.som, garagem ? 0.02 : giro, garagem ? 0 : gas, garagem ? 0.30 : p.modo === 'capo' ? 1.05 : 0.95, dt); }
    const anda = parado ? 0 : 1; liga('derrapa', anda * suave(0.35, 1.5, p.grita || 0) * 0.40 * suave(1.5, 7, vel), 0.80 + 0.012 * vel); liga('terra', anda * lim(p.cascalha || 0, 0, 1) * 0.62, 0.72 + 0.018 * vel); liga('vento', anda * suave(9, 48, vel) * (p.f.ficha.alt < 1.3 ? 0.85 : 0.55), 0.85 + vel * 0.010);
    // bichos, mar e sinos
    this.tm += dt; if (this.tm > 0.5) { this.tm = 0; let d = 1e9; for (let i = 0; i < 12; i++) for (const r of [30, 70, 120, 180]) if (r < d && p.chao.terra(o.x + Math.sin(i * 0.5236) * r, o.z + Math.cos(i * 0.5236) * r) < 0) { d = r; break; } this.alvoMar = d > 200 ? 0 : (1 - d / 215) ** 1.6 * 0.62 / (1 + Math.max(0, o.y - 12) / 45); }
    this.mar += ((this.alvoMar || 0) - this.mar) * Math.min(1, dt * 1.2); liga('mar', this.mar); const h = { dia: 0, tarde: 1, noite: 2 }[p.E.hora] || 0, abafa = 1 - 0.45 * suave(8, 32, vel); for (const n in BICHOS) liga(n, BICHOS[n][h] * abafa * (1 - this.mar * 0.6));
    if (!parado || garagem) { this.sino -= dt; if (this.sino < 0) { this.sino = 70 + R() * 60; for (const [x, z] of SINOS) if (Math.hypot(x - o.x, z - o.z) < 340) { for (let i = 0; i < 3 + (R() * 3 | 0); i++) s.toca('sino', 0.62, { x, y: o.y + 18, z, longe: 190, varia: 0, atraso: i * 1.9, min: 0 }); break; } } }
    this.transito(dt, p, parado); if (!parado) this.buzina(!!(p.quer && p.quer.buzina)); else this.buzina(false);
  }
  /** Os dois carros mais perto do jogador têm motor de verdade. */
  transito(dt, p, parado) {
    const s = this.s, o = s.ouve, L = p.transito.lista; let a = null, b = null, da = 70, db = 70; if (!parado) for (const v of L) { if (v.modo === 'parado') continue; const d = Math.hypot(v.x - o.x, v.z - o.z) * (v.papel ? 0.7 : 1); if (d < da) { b = a; db = da; a = v; da = d; } else if (d < db) { b = v; db = d; } }
    for (const v of this.outros) if (v.dono !== a && v.dono !== b) { this.solta(v); v.fim = true; } this.outros = this.outros.filter(v => !v.fim);
    for (const [v, d] of [[a, da], [b, db]]) { if (!v) continue; let w = this.outros.find(q => q.dono === v); if (!w) { const n = v.f.som.fonte; if (!s.buf[`m_${n}_b`] || !s.buf[`m_${n}_a`]) { s.carrega([`m_${n}_b`, `m_${n}_a`]); continue; } w = this.voz(n); w.dono = v; this.outros.push(w); } const vm = v.f.pronta.vmax / 3.6, r = lim(Math.abs(v.v) / vm, 0, 1.1), g = v.carro && v.papel ? lim((v.carro.rpm - v.carro.f.lenta) / (v.carro.f.rpmMax - v.carro.f.lenta), 0, 1.05) : 0.06 + 0.72 * ((r * 2.6) % 1) * (r > 0.03 ? 1 : 0) + r * 0.2; this.gira(w, v.f.som, g, v.carro ? v.carro.gas || 0 : 0.55, 0.62 / (1 + (d / 15) ** 2), dt); if (w.pan) { const dx = v.x - o.x, dz = v.z - o.z; w.pan.pan.setTargetAtTime(lim((dx * o.rx + dz * o.rz) / (Math.hypot(dx, dz) || 1), -0.8, 0.8), s.ctx.currentTime, 0.06); } }
  }

  /* ---------------------------------------------------------------- buzinas e batidas */
  buzina(b) {
    const s = this.s; if (!s.ctx || !this.f) return; if (b === !!this.toca1) { if (b && this.f.buzina === 'ahuga' && s.ctx.currentTime > this.repete) { this.repete = s.ctx.currentTime + 1.35; s.toca('ahuga', 0.62, { varia: 0.02 }); } return; } if (!b) { if (this.toca1 !== true) s.para(this.toca1, 0.06); this.toca1 = null; return; }
    if (this.f.buzina === 'ahuga') { this.toca1 = true; this.repete = 0; this.buzina(true); } else this.toca1 = s.volta(this.f.buzina, s.efeitos, 0.42) || true;
  }
  buzinaDe(tipo, em, vol, dura) {
    const s = this.s, c = s.ctx; if (!c || c.state !== 'running') return; if (tipo === 'ahuga') { s.toca('ahuga', vol * 0.9, { ...em, longe: 38, taxa: 0.92 + R() * 0.2, junto: 'buz' + (R() * 9 | 0) }); return; } const o = s.ouve, dx = em.x - o.x, dz = em.z - o.z, d = Math.hypot(dx, dz) || 1, g = vol * 0.8 / (1 + (d / 38) ** 2); if (g < 0.012) return; const v = s.volta(tipo, s.efeitos, g, 0.92 + R() * 0.16); if (v) setTimeout(() => s.para(v, 0.06), dura * 1000);
  }
  /** Batida: tipo muro, carro, raspa, madeira, pedra, borracha ou feno; f de 0 a 1. */
  baque(tipo, f, em) {
    const s = this.s, op = { x: em.x, y: em.y, z: em.z, longe: 42 }; switch (tipo) {
      case 'carro': s.toca(f > 0.5 ? 'batidao' : 'batida' + (1 + (R() * 3 | 0)), 0.30 + 0.75 * f, { ...op, taxa: 1.05 - 0.2 * f, junto: 'batida' }); break;
      case 'muro': s.toca('parede', 0.25 + 0.75 * f, { ...op, taxa: 1.05 - 0.2 * f }); if (f > 0.3) s.toca('batida' + (1 + (R() * 3 | 0)), 0.15 + 0.7 * f, { ...op, taxa: 0.95 }); break;
      case 'raspa': s.toca('batida' + (1 + (R() * 3 | 0)), 0.10 + 0.22 * f, { ...op, taxa: 1.25, junto: 'raspa', min: 0.18 }); break;
      case 'madeira': s.toca('madeira', 0.30 + 0.7 * f, { ...op, taxa: 1.15 - 0.25 * f, min: 0.07 }); break;
      case 'pedra': s.toca('caco', 0.30 + 0.7 * f, { ...op, taxa: 1.1 - 0.2 * f, min: 0.07 }); break;
      case 'vidro': s.toca('garrafa', 0.22 + 0.65 * f, { ...op, taxa: 1.25 - 0.3 * f, junto: 'vidro', min: 0.05 }); break;
      case 'lata': s.toca('batida' + (1 + (R() * 3 | 0)), 0.35 + 0.5 * f, { ...op, taxa: 1.35 - 0.2 * f, junto: 'lata', min: 0.08 }); s.toca('encaixe', 0.3 * f, { ...op, taxa: 0.6, min: 0.08 }); break;
      case 'roda': s.toca('batidao', 0.5, { ...op, taxa: 1.2 }); s.toca('quique2', 0.8, { ...op, taxa: 0.6, atraso: 0.12 }); break;
      case 'fura': s.toca('quique2', 0.9, { ...op, taxa: 0.45 }); s.toca('madeira', 0.45, { ...op, taxa: 0.55 }); break;
      case 'borracha': s.toca('quique2', 0.25 + 0.6 * f, { ...op, taxa: 0.7, min: 0.07 }); break;
      case 'feno': s.toca('quique2', 0.18 + 0.4 * f, { ...op, taxa: 0.55, min: 0.12 }); break;
    }
  }
}
