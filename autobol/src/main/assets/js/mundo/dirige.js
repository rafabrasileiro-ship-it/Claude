// Física de direção do mundo aberto: carroceria solta no espaço, quatro molas, pneus que agarram e escorregam, motor com câmbio automático, batidas.
// Batida fraca empurra o carro como um bloco; batida forte acorda a rede de nós e vigas (lataria.js), que amassa, absorve e devolve o movimento.
// Sem nada de desenho: roda igual nos testes. Eixos do carro: x = esquerda, y = cima, z = frente.
import { Lataria, Par, RODA0, SOLTA, amassa } from './lataria.js';
import { ESQUELETOS } from './esqueletos.js';

/** Aderência, quanto segura e quanto treme cada piso, na ordem de PISO (chao.js). */
export const PISOS = [
  { nome: 'asfalto', mu: 1.00, rola: 0.012, treme: 0.0000, passo: 1.0 }, { nome: 'pedra', mu: 0.92, rola: 0.016, treme: 0.0034, passo: 5.2 }, { nome: 'cascalho', mu: 0.72, rola: 0.024, treme: 0.0050, passo: 3.1 }, { nome: 'capim', mu: 0.62, rola: 0.055, treme: 0.0110, passo: 1.9 },
  { nome: 'terra', mu: 0.66, rola: 0.042, treme: 0.0100, passo: 2.1 }, { nome: 'rocha', mu: 0.82, rola: 0.036, treme: 0.0140, passo: 2.4 }, { nome: 'areia', mu: 0.52, rola: 0.110, treme: 0.0060, passo: 1.3 }, { nome: 'madeira', mu: 0.88, rola: 0.014, treme: 0.0036, passo: 7.0 }, { nome: 'pó de mármore', mu: 0.70, rola: 0.020, treme: 0.0040, passo: 2.6 },
];
const G = 9.81, SUB = 4, lim = (v, a, b) => v < a ? a : v > b ? b : v, V0 = 2.6;
/** A partir de quantos m/s a batida amassa (parede, outro carro, chão), e quantos carros amassam ao mesmo tempo. */
export const AMASSA = { parede: 1.35, carro: 1.2, chao: 2.0, junto: 5 };

/** Completa a ficha de um carro: relações do câmbio, torque, arrasto, molas. */
export function prepara(f) {
  const m = f.massa, vm = f.vmax / 3.6, n = f.marchas || 3, r = f.rodas[1][3], g = { ...f }; g.rpmMax = f.rpmMax || 4200; g.lenta = f.lenta || 620; const wm = g.rpmMax * Math.PI / 30, alto = wm * r / (vm * 1.04), baixo = wm * r / (vm * (f.primeira || 0.30)); g.rel = []; for (let i = 0; i < n; i++) g.rel.push(baixo * Math.pow(alto / baixo, n > 1 ? Math.pow(i / (n - 1), 0.88) : 1));
  g.torque = f.kw * 1000 / (wm * 0.80) / 0.90; g.arrasto = Math.max(0.35, (f.kw * 1000 * 0.86 / vm - m * G * 0.012) / (vm * vm)); g.cy = f.cg || 0.56; g.cz = f.cgz || 0;
  const zf = f.rodas[0][2] - g.cz, zt = f.rodas[1][2] - g.cz; g.L = zf - zt; g.carga = [m * G * -zt / g.L / 2, m * G * zf / g.L / 2]; const hz = f.mola || 1.55, k = q => q / G * (2 * Math.PI * hz) ** 2; g.k = g.carga.map(k); g.c = g.carga.map((q, i) => 2 * Math.sqrt(g.k[i] * q / G) * (f.amort || 0.42)); g.barra = g.k.map((q, i) => q * (f.barra || 0.55) * (i ? 0.85 : 1.1)); g.curso = f.curso || 0.13;
  const [lx, ly, lz] = [f.larg, f.alt * 0.72, f.comp]; g.I = [m * (ly * ly + lz * lz) / 12 * 1.05, m * (lx * lx + lz * lz) / 12 * 0.95, m * (lx * lx + ly * ly) / 12 * 1.25]; g.mu = f.mu || 0.98; return g;
}

const O = { x: 0, y: 0, z: 0 };
export class Carro {
  constructor(ficha, chao) {
    const f = this.f = ficha.rel ? ficha : prepara(ficha); this.chao = chao; this.x = this.y = this.z = 0; this.q = [0, 0, 0, 1]; this.vx = this.vy = this.vz = 0; this.wx = this.wy = this.wz = 0; this.R = new Float64Array(9); this.gira();
    this.rodas = [0, 1, 2, 3].map(i => { const t = i >> 1, w = f.rodas[t]; return { t, lado: i & 1 ? -1 : 1, x: (i & 1 ? -1 : 1) * w[0], y: w[1] - f.cy, z: w[2] - f.cz, r: w[3], comp: f.carga[t] / f.k[t], om: 0, ang: 0, est: 0, Fz: 0, desl: 0, patina: 0, chao: false, piso: 0, cx: 0, cy: 0, cz: 0, fase: i * 1.7, torta: 0, cai: 0, falta: false, furado: false, r0: w[3], x0: (i & 1 ? -1 : 1) * w[0], y0: w[1] - f.cy, z0: w[2] - f.cz }; });
    this.com = { dir: 0, gas: 0, freio: 0, mao: 0 }; this.dir = 0; this.marcha = 1; this.rpm = f.lenta; this.troca = 0; this.desde = 9; this.pisa = 0; this.vf = 0; this.vl = 0; this.giro = 0; this.noChao = 4; this.ajuda = 1; this.leve = 1; this.forca = 1; this.eventos = []; this.perto = []; this.ar = 0; this.odo = 0; this.molhado = 0; this.parado = 0; this.solto = true; this.livre = 0; this.lata = null; this.temLata = !!ESQUELETOS[f.id]; this.folgas = new Map(); this.pa = new Float64Array(7); this.saude = 1; this.radiador = 0; this.semRoda = 0; this.cp = [0, 0, f.comp / 2, f.larg / 2];
    // cantos da carroceria, para quando ela encosta no chão (capotar, quina de barranco)
    const a = f.larg / 2 * 0.94, b = f.comp / 2 * 0.95, y0 = (f.vao || 0.24) - f.cy, y1 = f.alt - f.cy; this.cantos = []; for (const sx of [-1, 1]) { for (const sz of [-1, 1]) this.cantos.push([sx * a, y0, sz * b]); for (const sz of [-0.42, 0.22]) this.cantos.push([sx * a * 0.72, y1, sz * b]); this.cantos.push([sx * a, y0 + (y1 - y0) * 0.5, b * 0.9], [sx * a, y0 + (y1 - y0) * 0.5, -b * 0.9]); } this.cantos0 = this.cantos.map(q => [...q]);
  }
  gira() { const [x, y, z, w] = this.q, R = this.R; R[0] = 1 - 2 * (y * y + z * z); R[1] = 2 * (x * y + z * w); R[2] = 2 * (x * z - y * w); R[3] = 2 * (x * y - z * w); R[4] = 1 - 2 * (x * x + z * z); R[5] = 2 * (y * z + x * w); R[6] = 2 * (x * z + y * w); R[7] = 2 * (y * z - x * w); R[8] = 1 - 2 * (x * x + y * y); }
  /** Põe o carro parado (ou a v m/s) em cima do chão de (x, z), virado para o ângulo h (frente = sen h, cos h). */
  poe(x, z, h, y = 1e9, v = 0) {
    if (this.acordado) this.adormece(); this.folgas.clear(); const s = this.chao.acha(x, z, y), nx = s.nx, ny = s.ny, nz = s.nz, sy = s.y, f = this.f; let fx = Math.sin(h), fz = Math.cos(h), fy = -(fx * nx + fz * nz) / ny; const L = Math.hypot(fx, fy, fz); fx /= L; fy /= L; fz /= L; const lx = ny * fz - nz * fy, ly = nz * fx - nx * fz, lz = nx * fy - ny * fx;
    // matriz [esquerda, cima, frente] para quatérnio
    const t = lx + ny + fz; let q; if (t > 0) { const k = Math.sqrt(t + 1) * 2; q = [(nz - fy) / k, (fx - lz) / k, (ly - nx) / k, k / 4]; } else if (lx > ny && lx > fz) { const k = Math.sqrt(1 + lx - ny - fz) * 2; q = [k / 4, (nx + ly) / k, (fx + lz) / k, (nz - fy) / k]; } else if (ny > fz) { const k = Math.sqrt(1 + ny - lx - fz) * 2; q = [(nx + ly) / k, k / 4, (fy + nz) / k, (fx - lz) / k]; } else { const k = Math.sqrt(1 + fz - lx - ny) * 2; q = [(fx + lz) / k, (fy + nz) / k, k / 4, (ly - nx) / k]; }
    this.q = q; this.gira(); const R = this.R; this.x = x + R[3] * f.cy + R[6] * f.cz; this.y = sy + R[4] * f.cy + R[7] * f.cz; this.z = z + R[5] * f.cy + R[8] * f.cz; this.vx = R[6] * v; this.vy = R[7] * v; this.vz = R[8] * v; this.wx = this.wy = this.wz = 0; for (const w of this.rodas) { w.comp = f.carga[w.t] / f.k[w.t]; w.om = v / w.r; w.desl = w.patina = 0; } this.marcha = 1; this.troca = 0; this.dir = 0; this.rpm = f.lenta; this.molhado = 0; this.ar = 0; this.vf = v; this.parado = 0; this.livre = 0; if (this.lata) this.lata.leva(); return this;
  }
  /** Rumo do carro no chão. */
  get h() { return Math.atan2(this.R[6], this.R[8]); }
  get kmh() { return Math.abs(this.vf) * 3.6; }
  /** Ponto do modelo (origem no chão, embaixo do meio do carro) no mundo. */
  origem(o = O) { const R = this.R, f = this.f; o.x = this.x - R[3] * f.cy - R[6] * f.cz; o.y = this.y - R[4] * f.cy - R[7] * f.cz; o.z = this.z - R[5] * f.cy - R[8] * f.cz; return o; }

  /** Quanto as rodas da frente viram com o volante todo para um lado, a v m/s. */
  vira(v) { const f = this.f; return Math.min(f.volante || 0.60, Math.atan(f.L * f.mu * G * 1.18 / Math.max(4, v * v)) + 0.055); }
  /** Um quadro da simulação (dt = 1/60). Com mais de um carro, usar passos(). */
  passo(dt) { UM[0] = this; passos(UM, dt); }
  /** Começo do quadro: pedais, volante e quem está por perto. */
  antes(dt) {
    const f = this.f, c = this.com, chao = this.chao; this.eventos.length = 0; if (this.lata) this.lata.fatos.length = 0; const R = this.R; this.vf = this.vx * R[6] + this.vy * R[7] + this.vz * R[8]; this.vl = this.vx * R[0] + this.vy * R[1] + this.vz * R[2]; const va = Math.abs(this.vf);
    // pedais: o freio vira ré quando o carro já parou; o acelerador freia quando ele anda para trás
    let gas = c.gas, freio = c.freio; if (this.marcha > 0) { if (freio > 0.1 && gas < 0.1 && this.vf < 0.7) { this.pisa += dt; if (this.pisa > 0.10) { this.marcha = -1; this.pisa = 0; } } else this.pisa = 0; } else if (gas > 0.1 && this.vf > -0.8) this.marcha = 1;
    if (this.marcha < 0) { const t = gas; gas = freio; freio = t; } this.gas = gas; this.freio = freio;
    // volante: menos ângulo quanto mais rápido, e uma mãozinha para segurar a traseira
    const beta = va > 4 ? Math.atan2(this.vl, va) : 0, mx = this.vira(va); let alvo = -c.dir * mx; if (this.marcha > 0) alvo += lim(beta, -0.7, 0.7) * (0.62 + 0.38 * this.livre) * this.ajuda * lim((va - 4) / 6, 0, 1); if (this.livre > 0 && c.mao < 0.1 && this.marcha > 0) alvo += (beta - c.dir * 0.16 - alvo) * this.livre * lim((Math.hypot(this.vf, this.vl) - 3) / 3, 0, 1); alvo = lim(alvo, -(f.volante || 0.60), f.volante || 0.60); const vel = (Math.abs(alvo) < Math.abs(this.dir) ? 3.4 : 2.5) * dt; this.dir += lim(alvo - this.dir, -vel, vel);
    // freio de mão puxado solta o carro das ajudas; ele continua solto enquanto andar de lado com o pé no acelerador. O volante diz quanto de lado: virado para dentro abre, solto ou para fora endireita
    this.livre = c.mao > 0.1 && va > 4 ? Math.min(1, this.livre + dt * 6) : Math.max(0, this.livre - dt * (Math.abs(beta) > 0.12 && gas > 0.3 && this.marcha > 0 ? 0.05 : 2.4)); { const l = Math.sign(beta) || 1, d = c.dir * l; this.quina = l * (d > 0 ? 0.08 + 0.72 * Math.pow(d, 0.6) : Math.max(0, 0.08 + 0.4 * d)); }
    // candidatos a batida
    this.perto.length = 0; const raio = f.comp / 2 + 1.2 + Math.hypot(this.vx, this.vz) * dt; chao.solidos(this.x, this.z, raio, this.guarda || (this.guarda = s => { this.perto.push(s); }));
    // pé leve: segura o acelerador quando as rodas de tração só patinam (o freio de mão libera)
    { const t = f.tracao === 'd' ? 0 : 2, p = Math.max(this.rodas[t].patina, this.rodas[t + 1].patina), q = c.mao > 0.1 ? 1 : 1 - 0.86 * this.ajuda * (1 - 0.9 * this.livre) * lim((p - 0.7) / 1.5, 0, 1); this.leve += (q - this.leve) * Math.min(1, dt * 14); }
    this.cambio(dt); if (this.lata && this.lata.ativa) { this.lata.limpa(); this.lata.lembra(); this.lata.planos(); }
  }
  /** Fim do quadro: rodas, estrago e parada. */
  depois(dt) {
    const gas = this.gas, va = Math.abs(this.vf); if (this.lata) this.estrago(dt); if (this.radiador > 0.35) this.saude = Math.max(1 - 0.5 * this.radiador, this.saude - dt * 0.03 * this.radiador);
    for (const w of this.rodas) { w.ang = (w.ang + w.om * dt) % 6.283185307; } this.odo += va * dt; this.ar = this.noChao ? 0 : this.ar + dt;
    // quase parado, sem pedir nada: para de vez (não escorrega na ladeira)
    if (va < 0.35 && gas < 0.05 && this.noChao > 2 && Math.abs(this.vl) < 0.3 && Math.abs(this.wy) < 0.3) { this.parado += dt; if (this.parado > 0.12) { const k = Math.exp(-dt * 22); this.vx *= k; this.vz *= k; this.vy *= k; this.wx *= k; this.wy *= k; this.wz *= k; } } else this.parado = 0;
    if (!Number.isFinite(this.x + this.y + this.z + this.q[0] + this.vx + this.wx)) this.eventos.push({ t: 'perdido' });
  }

  cambio(dt) {
    const f = this.f, tr = f.tracao === 'd' ? 0 : 1, w1 = this.rodas[tr * 2], w2 = this.rodas[tr * 2 + 1], om = (w1.om + w2.om) / 2, rel = this.marcha < 0 ? f.rel[0] * 0.95 : f.rel[this.marcha - 1], nr = Math.abs(om) * rel * 30 / Math.PI; this.desde += dt;
    if (this.troca > 0) { this.troca -= dt; } else if (this.marcha > 0) {
      const alto = f.rpmMax * (0.52 + 0.41 * this.gas), n = f.rel.length, patina = Math.max(w1.patina, w2.patina) > 0.35 && this.kmh < 40;
      if (this.marcha < n && nr > alto && this.desde > 0.55 && !patina && this.noChao) { this.marcha++; this.troca = 0.24; this.desde = 0; } else if (this.marcha > 1 && this.desde > 0.7) { const b = f.rel[this.marcha - 2] / rel; if (nr * b < f.rpmMax * (0.30 + 0.44 * this.gas)) { this.marcha--; this.troca = 0.16; this.desde = 0; } }
    }
    const alvo = Math.max(f.lenta + (this.troca > 0 ? 0 : this.gas * f.rpmMax * 0.30 * lim(1 - this.kmh / 30, 0, 1)), Math.min(nr, f.rpmMax * 1.03)); this.rpm += (alvo - this.rpm) * Math.min(1, dt * 14);
  }
  /** Torque nas rodas de tração, somadas. */
  empurra(om) {
    const f = this.f; if (this.troca > 0) return 0; const rel = this.marcha < 0 ? f.rel[0] * 0.95 : f.rel[this.marcha - 1], n = Math.abs(om) * rel * 30 / Math.PI, x = n / f.rpmMax; let t; if (x > 1.02) t = -0.10; else { const q = (Math.max(x, 0.18) - 0.46) / 1.15; t = this.gas * this.leve * (1 - q * q) * (x > 0.97 ? (1.02 - x) * 20 : 1) - (1 - this.gas) * 0.13 * Math.min(1, x * 1.6); }
    if (this.marcha < 0) return -(t > 0 ? t * lim((11 + this.vf) / 3, 0, 1) : -0) * f.torque * rel * 0.9 * this.forca * this.saude; return t * f.torque * rel * 0.9 * (t > 0 ? this.forca * this.saude : om > 0.5 ? 1 : 0);
  }

  sub(h, vez) {
    const f = this.f, R = this.R, chao = this.chao, m = f.massa, lx = R[0], ly = R[1], lz = R[2], ux = R[3], uy = R[4], uz = R[5], fx = R[6], fy = R[7], fz = R[8]; let Fx = 0, Fy = -m * G, Fz = 0, Tx = 0, Ty = 0, Tz = 0; const W = this.rodas, tr = f.tracao === 'd' ? 0 : 1; let noChao = 0;
    const vv = Math.sqrt(this.vx * this.vx + this.vy * this.vy + this.vz * this.vz), ar = f.arrasto * vv; Fx -= ar * this.vx; Fy -= ar * this.vy; Fz -= ar * this.vz;
    // molas
    for (let i = 0; i < 4; i++) {
      const w = W[i], c0 = f.carga[w.t] / f.k[w.t], yl = w.y - c0, dx = w.x * lx + yl * ux + w.z * fx, dy = w.x * ly + yl * uy + w.z * fy, dz = w.x * lz + yl * uz + w.z * fz, px = this.x + dx, py = this.y + dy, pz = this.z + dz, antes = w.comp; w.chao = false; w.Fz = 0; w.F = 0; if (w.falta) { w.comp = 0; w.om = 0; w.desl = w.patina = 0; continue; }
      if (uy < 0.25) { w.comp = Math.max(0, w.comp - h * 2); continue; }
      const base = py + ux * 0, s = chao.acha(px, pz, py - w.r + 0.25); let gy = s.y; const nx = s.nx, ny = s.ny, nz = s.nz, piso = s.piso, P = PISOS[piso]; w.piso = piso;
      // a roda é redonda: sente o degrau um pouco antes e um pouco depois
      const hh = Math.hypot(fx, fz) || 1, ex = fx / hh * w.r * 0.6, ez = fz / hh * w.r * 0.6, incl = (nx * ex + nz * ez) / ny; let g1 = chao.acha(px + ex, pz + ez, py - w.r + 0.25).y - w.r * 0.2 + incl; if (g1 > gy) gy = g1; g1 = chao.acha(px - ex, pz - ez, py - w.r + 0.25).y - w.r * 0.2 - incl; if (g1 > gy) gy = g1;
      if (P.treme) gy += P.treme * (Math.sin(px * P.passo + pz * 1.3) + Math.sin(pz * P.passo * 1.17 - px * 0.9));
      const un = ux * nx + uy * ny + uz * nz; let comp = (w.r - (py - gy) * ny) / Math.max(0.35, un); if (comp <= 0) { w.comp = Math.max(0, antes - h * 1.6); w.om *= 1 - h * 0.05; continue; }
      const mx = c0 + f.curso; w.chao = true; noChao++; const rate = lim((comp - antes) / h, -6, 6); w.comp = Math.min(comp, mx + 0.05); let F = f.k[w.t] * Math.min(comp, mx) + f.c[w.t] * (rate > 0 ? 0.75 : 1.2) * rate; if (comp > mx) F += (comp - mx) * f.k[w.t] * 7 + Math.max(0, rate) * f.c[w.t] * 1.6; w.F = F; w.nx = nx; w.ny = ny; w.nz = nz; const e = w.comp - c0; w.cx = dx + ux * comp - nx * w.r; w.cy = dy + uy * comp - ny * w.r; w.cz = dz + uz * comp - nz * w.r; w.e = e;
    }
    for (let t = 0; t < 2; t++) { const a = W[t * 2], b = W[t * 2 + 1], k = f.barra[t] * (a.comp - b.comp); if (a.chao) a.F += k; if (b.chao) b.F -= k; }
    this.noChao = noChao; const T = this.empurra((W[tr * 2].om + W[tr * 2 + 1].om) / 2), dif = (W[tr * 2].om - W[tr * 2 + 1].om) * 140, mao = this.com.mao;
    for (let i = 0; i < 4; i++) {
      const w = W[i], motriz = w.t === tr; let Td = motriz ? T / 2 - lim(dif, -500, 500) * w.lado : 0; const I = 1.4 + (motriz ? 0.10 * f.rel[Math.max(0, this.marcha - 1)] * f.rel[Math.max(0, this.marcha - 1)] * 0.5 : 0); if (w.t === 0) w.est = this.dir; if (w.falta) continue;
      if (!w.chao || w.F <= 0) { w.om += Td / I * h; const b = (this.freio * 900 + (w.t ? mao * 2500 : 0) + 2) / I * h; w.om = Math.abs(w.om) < b ? 0 : w.om - Math.sign(w.om) * b; w.desl *= 0.9; w.patina *= 0.9; continue; }
      const { nx, ny, nz } = w, N = Math.min(w.F, f.massa * G * 1.6); w.Fz = N; const an = (w.t === 0 ? this.dir : 0) + w.torta, s = an ? Math.sin(an) : 0, co = an ? Math.cos(an) : 1; let ax = fx * co + lx * s, ay = fy * co + ly * s, az = fz * co + lz * s; const d = ax * nx + ay * ny + az * nz; ax -= nx * d; ay -= ny * d; az -= nz * d; const L = 1 / Math.sqrt(ax * ax + ay * ay + az * az); ax *= L; ay *= L; az *= L; const bx = ny * az - nz * ay, by = nz * ax - nx * az, bz = nx * ay - ny * ax;       // b = n x a: para a esquerda
      const rx = w.cx, ry = w.cy, rz = w.cz, vx = this.vx + this.wy * rz - this.wz * ry, vy = this.vy + this.wz * rx - this.wx * rz, vz = this.vz + this.wx * ry - this.wy * rx, va = vx * ax + vy * ay + vz * az, vb = vx * bx + vy * by + vz * bz;
      const P = PISOS[w.piso], q = N / f.carga[w.t]; let mu = f.mu * P.mu * lim(1.10 - 0.10 * q, 0.75, 1.15); if (w.t && mao > 0.1) mu *= 0.86; if (w.furado) mu *= 0.72; const solto = P.mu < 0.8 ? 1.5 : 1, kp = 0.105 * solto, ap = (f.deriva || 0.150) * solto, vd = Math.max(Math.abs(va), Math.abs(w.om * w.r), V0);
      const kx = (w.om * w.r - va) / vd / kp, ky = -vb / vd / ap, rho = Math.sqrt(kx * kx + ky * ky), g = rho > 0.02 ? Math.sin(1.45 * Math.atan(1.9 * rho)) / rho : 2.755, k = mu * N * g, Fa0 = k * kx, K = k * w.r / (kp * vd), den = I + h * w.r * K;
      let om = w.om + h * (Td - w.r * Fa0) / den; let B = this.freio * f.massa * G * w.r * (w.t ? 0.205 : 0.345) * 1.12; if (kx < -1.5 && Math.abs(va) > 3) B *= 0.22; if (w.t) B += mao * f.massa * G * w.r * 0.9; B += (w.furado ? 0.05 + P.rola : P.rola) * N * w.r; const db = h * B / den; om = Math.abs(om) <= db ? 0 : om - Math.sign(om) * db;
      const lm = mu * N; let Fa = lim(Fa0 + K * (om - w.om), -lm, lm), Fb = k * ky; const tot = Math.hypot(Fa, Fb); if (tot > lm) { Fa *= lm / tot; Fb *= lm / tot; } w.om = om; w.desl += (Math.max(0, rho - 1.15) * Math.min(1, Math.max(Math.abs(va), Math.abs(om * w.r), Math.abs(vb)) / 4) - w.desl) * 0.25; w.patina += (Math.max(0, kx - 1) - w.patina) * 0.2;
      const px = nx * N + ax * Fa + bx * Fb, py = ny * N + ay * Fa + by * Fb, pz = nz * N + az * Fa + bz * Fb; Fx += px; Fy += py; Fz += pz;
      // o esforço de lado e de freio entra um pouco acima do chão (centro de rolagem): o carro inclina sem tombar à toa
      const alto = f.rolagem ?? 0.34, hx = rx + ux * alto * f.cy, hy = ry + uy * alto * f.cy, hz = rz + uz * alto * f.cy, tx = ax * Fa + bx * Fb, ty = ay * Fa + by * Fb, tz = az * Fa + bz * Fb; Tx += ry * nz * N - rz * ny * N + hy * tz - hz * ty; Ty += rz * nx * N - rx * nz * N + hz * tx - hx * tz; Tz += rx * ny * N - ry * nx * N + hx * ty - hy * tx;
    }
    // ajuda de estabilidade: segura o rodopio quando o motorista não pediu freio de mão
    if (noChao > 2 && this.ajuda) { const va = Math.abs(this.vf); if (va > 5) { const r = this.wx * ux + this.wy * uy + this.wz * uz, quer = this.vf * Math.tan(this.dir) / f.L, mx = f.mu * G / va, erro = lim(quer, -mx, mx) - r, k = this.ajuda * (mao > 0.1 ? 0.12 : 1 - this.livre) * lim((va - 5) / 8, 0, 1), M = lim(erro * f.I[1] * 3.2, -f.massa * 2.6, f.massa * 2.6) * k; Tx += ux * M; Ty += uy * M; Tz += uz * M; } }
    // de lado: segura o ângulo pedido em vez de endireitar ou rodar
    if (noChao > 2 && this.livre > 0.05 && mao < 0.1) { const v2 = this.vx * this.vx + this.vz * this.vz; if (v2 > 9 && this.vf > 0) { const r = this.wx * ux + this.wy * uy + this.wz * uz, be = Math.atan2(this.vl, this.vf), curva = (this.vz * Fx - this.vx * Fz) / (m * v2), quer = curva + 3.2 * (be - this.quina), M = lim((lim(quer, -2.6, 2.6) - r) * f.I[1] * 7, -m * 9, m * 9) * this.livre * lim((v2 - 9) / 16, 0, 1); Tx += ux * M; Ty += uy * M; Tz += uz * M; } }
    if (!noChao) { const k = 0.6 * f.I[0]; Tx -= this.wx * k; Tz -= this.wz * k; }
    const l = this.lata; if (l && l.acordada) { const a = this.wx, b = this.wy, c = this.wz; this.torce(Tx * h, Ty * h, Tz * h); l.campo(Fx / m * h, Fy / m * h, Fz / m * h, this.wx - a, this.wy - b, this.wz - c); return; }
    this.vx += Fx / m * h; this.vy += Fy / m * h; this.vz += Fz / m * h; this.torce(Tx * h, Ty * h, Tz * h); const pa = this.pa; pa[0] = this.x; pa[1] = this.y; pa[2] = this.z; for (let i = 0; i < 4; i++) pa[3 + i] = this.q[i];
    this.x += this.vx * h; this.y += this.vy * h; this.z += this.vz * h; const q = this.q, wx = this.wx * h / 2, wy = this.wy * h / 2, wz = this.wz * h / 2, a = q[0], b = q[1], c = q[2], d = q[3]; q[0] += wx * d + wy * c - wz * b; q[1] += wy * d + wz * a - wx * c; q[2] += wz * d + wx * b - wy * a; q[3] -= wx * a + wy * b + wz * c; const L = 1 / Math.hypot(q[0], q[1], q[2], q[3]); q[0] *= L; q[1] *= L; q[2] *= L; q[3] *= L; this.gira(); if (vez & 1) this.raspa(h);
  }
  /** Volta ao começo deste passo (a rede acorda antes do contato, não dentro da parede). */
  recua() { const p = this.pa, q = this.q; this.x = p[0]; this.y = p[1]; this.z = p[2]; for (let i = 0; i < 4; i++) q[i] = p[3 + i]; this.gira(); }
  get acordado() { return !!this.lata && this.lata.acordada; }
  /** Acorda a rede de nós. sempre: mesmo com muitos outros já amassando. Devolve false quando este carro não amassa agora. */
  acorda(sempre) { if (!this.temLata) return false; if (this.acordado) return true; if (!sempre && acordados >= AMASSA.junto) return false; const l = this.lata || (this.lata = new Lataria(this)); if (!l.ativa) l.limpa(); acordados++; l.acorda(); l.planos(); this.parado = 0; return true; }
  /** Impulso de giro (N·m·s) no mundo. */
  torce(tx, ty, tz) { const R = this.R, I = this.f.I, a = (tx * R[0] + ty * R[1] + tz * R[2]) / I[0], b = (tx * R[3] + ty * R[4] + tz * R[5]) / I[1], c = (tx * R[6] + ty * R[7] + tz * R[8]) / I[2]; this.wx += R[0] * a + R[3] * b + R[6] * c; this.wy += R[1] * a + R[4] * b + R[7] * c; this.wz += R[2] * a + R[5] * b + R[8] * c; }
  /** Quanto um impulso unitário na direção n, no ponto r (a partir do centro), muda a velocidade do ponto. */
  solta(rx, ry, rz, nx, ny, nz) { const ax = ry * nz - rz * ny, ay = rz * nx - rx * nz, az = rx * ny - ry * nx, R = this.R, I = this.f.I, a = (ax * R[0] + ay * R[1] + az * R[2]), b = (ax * R[3] + ay * R[4] + az * R[5]), c = (ax * R[6] + ay * R[7] + az * R[8]); return 1 / this.f.massa + a * a / I[0] + b * b / I[1] + c * c / I[2]; }
  impulso(rx, ry, rz, jx, jy, jz) { const k = 1 / this.f.massa; this.vx += jx * k; this.vy += jy * k; this.vz += jz * k; this.torce(ry * jz - rz * jy, rz * jx - rx * jz, rx * jy - ry * jx); }

  /** Carroceria no chão. */
  raspa(h) {
    const R = this.R, chao = this.chao; if (this.acordado || (R[4] > 0.9 && this.noChao > 2 && !this.semRoda)) return; for (const [a, b, c] of this.cantos) {
      const rx = a * R[0] + b * R[3] + c * R[6], ry = a * R[1] + b * R[4] + c * R[7], rz = a * R[2] + b * R[5] + c * R[8], y = this.y + ry, s = chao.acha(this.x + rx, this.z + rz, y + 0.5), fundo = (s.y - y) * s.ny; if (fundo <= 0) continue;
      const nx = s.nx, ny = s.ny, nz = s.nz, vx = this.vx + this.wy * rz - this.wz * ry, vy = this.vy + this.wz * rx - this.wx * rz, vz = this.vz + this.wx * ry - this.wy * rx, vn = vx * nx + vy * ny + vz * nz; if (vn < -AMASSA.chao && this.bateu(() => this.eventos.push({ t: 'raspa', f: -vn, v: Math.hypot(vx - vn * nx, vz - vn * nz), x: this.x + rx, y, z: this.z + rz, a, b, c }))) return; const k = this.solta(rx, ry, rz, nx, ny, nz), j = Math.max(0, (-vn * (vn < -1.5 ? 1.12 : 1) + Math.min(2.5, fundo * 9)) / k); if (j <= 0) continue; this.impulso(rx, ry, rz, nx * j, ny * j, nz * j);
      let tx = vx - vn * nx, ty = vy - vn * ny, tz = vz - vn * nz; const vt = Math.hypot(tx, ty, tz); if (vt > 0.01) { tx /= vt; ty /= vt; tz /= vt; const jt = Math.min(0.42 * j, vt / this.solta(rx, ry, rz, tx, ty, tz)); this.impulso(rx, ry, rz, -tx * jt, -ty * jt, -tz * jt); }
      if (vn < -1.2 || vt > 3) this.eventos.push({ t: 'raspa', f: Math.max(-vn, 0), v: vt, x: this.x + rx, y, z: this.z + rz, a, b, c });
    }
  }

  /** Paredes, muros, postes e troncos em volta. */
  bate(h) {
    const f = this.f, R = this.R; if (!this.perto.length || this.acordado) return; const o = this.origem(OB), base = o.y, topo = this.y + (f.alt - f.cy); for (const s of this.perto) {
      if (s[7] < base + 0.42 || s[6] > topo) continue; const redondo = s.length > 8, c = redondo ? this.circulo(s) : this.caixa(s); if (!c) { if (this.folgas.size) this.folgas.delete(s); continue; } if (!this.desconta(s, c)) continue; const n = c, yc = lim(this.y - 0.12, s[6], s[7]);
      { const rx = n.x - this.x, ry = yc - this.y, rz = n.z - this.z, vx = this.vx + this.wy * rz - this.wz * ry, vz = this.vz + this.wx * ry - this.wy * rx, vn = vx * n.nx + vz * n.nz; if (vn < -AMASSA.parede && this.bateu(() => this.conta('batida', -vn, Math.abs(vz * n.nx - vx * n.nz), n.x, yc, n.z, n.nx, n.nz, s))) return; }
      this.x += n.nx * n.f; this.z += n.nz * n.f; const rx = n.x - this.x, ry = yc - this.y, rz = n.z - this.z, vx = this.vx + this.wy * rz - this.wz * ry, vz = this.vz + this.wx * ry - this.wy * rx, vn = vx * n.nx + vz * n.nz; if (vn >= 0) continue; const j = -vn * (1 + (vn < -2 ? 0.18 : 0)) / this.solta(rx, ry, rz, n.nx, 0, n.nz); this.impulso(rx, ry, rz, n.nx * j, 0, n.nz * j);
      const tx = -n.nz, tz = n.nx, vt = vx * tx + vz * tz, jt = lim(-vt / this.solta(rx, ry, rz, tx, 0, tz), -0.30 * j, 0.30 * j); this.impulso(rx, ry, rz, tx * jt, 0, tz * jt); if (Math.abs(vt) > 2.5) this.risca(n.x, yc, n.z, Math.abs(vt) * h * 0.22); if (vn < -0.6 || Math.abs(vt) > 2) this.conta('batida', -vn, Math.abs(vt), n.x, yc, n.z, n.nx, n.nz, s);
    }
  }
  /** Marca a pintura no ponto em que raspou, sem amassar. */
  risca(x, y, z, q) { if (this.temLata) (this.lata || (this.lata = new Lataria(this))).risca(x, y, z, q); }
  /** Pancada de uma coisa solta e pesada (vaso, barril) no ponto do mundo, na direção (nx, nz), com impulso j (já descontado do carro) e v m/s: afunda só ali. */
  golpe(x, y, z, nx, nz, j, v) { if (this.acorda()) this.lata.golpe(x, y, z, nx, nz, j, v); }
  /** Bateu forte: guarda o aviso, volta ao começo do passo e acorda a rede. */
  bateu(avisa) { if (!this.temLata || acordados >= AMASSA.junto) return false; avisa(); this.recua(); return this.acorda(); }
  /** Quem dormiu encostado (poste dentro do amassado) continua encostado, sem levar um tranco: só conta o que entrar além disso. */
  desconta(s, c) { if (!this.folgas.size) return true; const g = this.folgas.get(s); if (g === undefined) return true; if (c.f < g) this.folgas.set(s, c.f); c.f -= g; return c.f > 0.001; }
  conta(t, f, v, x, y, z, nx, nz, com) { const rx = x - this.x, ry = y - this.y, rz = z - this.z, R = this.R; this.eventos.push({ t, f, v, x, y, z, nx, nz, com, a: rx * R[0] + ry * R[1] + rz * R[2], b: rx * R[3] + ry * R[4] + rz * R[5], c: rx * R[6] + ry * R[7] + rz * R[8] }); }
  /** Retângulo do carro visto de cima: [x, z, frente x, frente z, meio comprimento, meia largura]. */
  planta(r) { const R = this.R, o = this.origem(OP), L = Math.hypot(R[6], R[8]) || 1, up = Math.max(0, R[4]); const q = this.cp; r[0] = o.x * 0.5 + this.x * 0.5 + R[0] * q[0] + R[6] * q[1]; r[1] = o.z * 0.5 + this.z * 0.5 + R[2] * q[0] + R[8] * q[1]; r[2] = R[6] / L; r[3] = R[8] / L; r[4] = q[2] * (0.35 + 0.65 * L); r[5] = q[3] * (up > 0.5 ? 1 : 0.8); return r; }
  circulo(s) {                                            // [x, z, raio, , , , base, topo, 'c']
    const r = this.planta(QA), dx = s[0] - r[0], dz = s[1] - r[1], u = dx * r[2] + dz * r[3], v = -dx * r[3] + dz * r[2], cu = lim(u, -r[4], r[4]), cv = lim(v, -r[5], r[5]); let eu = u - cu, ev = v - cv, d = Math.hypot(eu, ev); if (d >= s[2]) return null; let f; if (d < 1e-5) { const a = r[4] - Math.abs(u), b = r[5] - Math.abs(v); if (a < b) { eu = Math.sign(u) || 1; ev = 0; f = a + s[2]; } else { ev = Math.sign(v) || 1; eu = 0; f = b + s[2]; } } else { eu /= d; ev /= d; f = s[2] - d; }
    const c = CT; c.nx = -(eu * r[2] - ev * r[3]); c.nz = -(eu * r[3] + ev * r[2]); c.f = f; c.x = r[0] + cu * r[2] - cv * r[3]; c.z = r[1] + cu * r[3] + cv * r[2]; return c;
  }
  caixa(s) { const r = this.planta(QA); QB[0] = s[0]; QB[1] = s[1]; QB[2] = s[2]; QB[3] = s[3]; QB[4] = s[4]; QB[5] = s[5]; return cruza(r, QB); }

  /* ---------------------------------------------------------------- estrago */
  /** Uma vez por quadro, com a rede ativa: forma nova, avisos de batida, roda torta, radiador; e a hora de dormir. */
  estrago(dt) {
    const l = this.lata; if (!l.ativa) return; if (l.jn > 0 && l.acordada) { const n = l.jn, h = Math.hypot(l.nx, l.nz) || 1, novo = l.sossego > 0.12 && l.vq > 1; l.sossego = 0; if (novo && !this.eventos.some(e => e.t === 'batida' || e.t === 'carro')) this.conta(l.comCarro ? 'carro' : 'batida', Math.min(l.vq, 30), 0, l.jx / n, l.jy / n, l.jz / n, l.nx / h, l.nz / h, l.comCarro); } else l.sossego += dt; l.comCarro = null;
    if (l.risco > 3) this.eventos.push({ t: 'raspa', f: 0, v: l.risco, x: l.rx, y: l.ry, z: l.rz, a: 0, b: 0, c: 0 }); if (!l.acordada) { l.guarda(); return; } if (!Number.isFinite(l.agita + this.x + this.vx)) { l.zera(); this.mecanica(); this.mede(); this.eventos.push({ t: 'perdido' }); return; }
    this.sono = l.calma > 0.12 || l.tempo > 3 || (l.tempo > 1.4 && l.sossego > 0.1); l.guarda(); l.olhaVidros(); this.mecanica();
  }
  adormece() { this.lata.dorme(); this.mecanica(); this.mede(); this.folgas.clear(); for (const s of this.perto) { const c = s.length > 8 ? this.circulo(s) : this.caixa(s); if (c) this.folgas.set(s, c.f + 0.004); } this.sono = false; }
  /** De 0 (inteiro) a 1 (perda total), para a oficina e os avisos. */
  get dano() { const l = this.lata; return !l || l.intacta ? 0 : lim(0.012 + l.obra / (this.f.massa * 260) + this.semRoda * 0.15 + (1 - this.saude) * 0.4, 0, 1); }
  /** Rodas fora do lugar, radiador e motor, pela forma da lataria. */
  mecanica() {
    const l = this.lata, m = l.m, Z = l.Z, Z0 = m.Z, por = m.por; this.semRoda = 0; for (let i = 0; i < 4; i++) {
      const w = this.rodas[i]; if (l.estado[RODA0 + i] === SOLTA) { w.falta = true; this.semRoda++; continue; } const k = m.rodas[i].n * 3, dx = Z[k] - Z0[k], dy = Z[k + 1] - Z0[k + 1], dz = Z[k + 2] - Z0[k + 2], a = m.rodas[i].base * 3; if (l.acordada && (Math.hypot(dx, dz) > 0.66 || Math.hypot(dx - Z[a] + Z0[a], dy - Z[a + 1] + Z0[a + 1], dz - Z[a + 2] + Z0[a + 2]) > 0.30)) { l.perdeRoda(i); this.semRoda++; continue; }
      w.falta = false; if (!w.furado && l.acordada && Math.hypot(dx, dz) > 0.17) { w.furado = true; w.r = w.r0 * 0.87; this.eventos.push({ t: 'fura', i, x: this.x + w.cx, y: this.y + w.cy, z: this.z + w.cz }); } w.x = w.x0 + lim(dx, -0.3, 0.3); w.y = w.y0 + lim(dy, -0.12, 0.12); w.z = w.z0 + lim(dz, -0.4, 0.4); w.torta = Math.abs(dz) + Math.abs(dx) > 0.025 ? lim(-dz * w.lado * 0.75 + dx * 0.35, -0.42, 0.42) : 0; w.cai = lim(-dx * w.lado * 1.4 + dy, -0.4, 0.4);
    }
    // quanto a ponta do carro entrou em cima do motor
    const zf = m.e.motor[1], frente = zf > 0, s = frente ? 0 : m.e.fatias.length - 1, a = por.get(frente ? 'mofc' : 'motc') * 3; let g = 0, n = 0; for (const q of [`m${s}`, `d${s}e`, `d${s}d`]) { const i = por.get(q); if (i === undefined) continue; g += Math.abs(Z0[i * 3 + 2] - Z0[a + 2]) - Math.abs(Z[i * 3 + 2] - Z[a + 2]); n++; } const fundo = n ? Math.max(g / n, frente ? Math.abs(Z0[por.get('a0e') * 3 + 2] - Z[por.get('a0e') * 3 + 2] + Z0[por.get('a0d') * 3 + 2] - Z[por.get('a0d') * 3 + 2]) / 2 - 0.22 : 0) : 0; this.radiador = Math.max(this.radiador, frente ? lim((fundo - 0.12) / 0.28, 0, 1) : lim((fundo - 0.12) / 0.25, 0, 0.7)); const k = lim((Math.hypot(Z[a] - Z0[a], Z[a + 1] - Z0[a + 1], Z[a + 2] - Z0[a + 2]) - 0.06) / 0.30, 0, 1); this.saude = Math.min(this.saude, 1 - 0.45 * k);
  }
  /** Contorno novo, depois de amassado: retângulo visto de cima e cantos que encostam no chão. */
  mede() {
    const l = this.lata, m = l.m, Z = l.Z, D = m.dono, f = this.f, N = []; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const n of m.casca) if (!l.estado[D[n]] && D[n] < RODA0) { const x = Z[n * 3], z = Z[n * 3 + 2]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); N.push(n * 3); } const X = f.larg / 2, W = f.comp / 2, cz = f.cz; x0 = Math.max(-X, x0 - 0.01); x1 = Math.min(X, x1 + 0.01); z0 = Math.max(-W, z0 + cz - 0.01); z1 = Math.min(W, z1 + cz + 0.01); this.cp = [(x0 + x1) / 2, (z0 + z1) / 2, (z1 - z0) / 2, (x1 - x0) / 2];
    // apoios: em cada quarto do carro, o nó mais baixo e o mais alto; e os quatro mais para fora, a meia altura
    const melhor = f => { let b = -1e9, r = null; for (const i of N) { const p = f(Z[i], Z[i + 1], Z[i + 2]); if (p > b) { b = p; r = [Z[i], Z[i + 1], Z[i + 2]]; } } return r; }, C = []; for (const a of [-1, 1]) for (const b of [-1, 1]) for (const v of [-1, 1]) { const q = melhor((x, y, z) => x * a < -0.02 || z * b < -0.02 ? -1e6 : y * v * 6 + x * a * 0.3 + z * b * 0.3); if (q) C.push(q); } for (const a of [-1, 1]) for (const b of [-1, 1]) C.push(melhor((x, y, z) => x * a * 2 + z * b)); this.cantos = C;
  }
  /** Oficina: tudo novo. */
  conserta() { if (this.lata) { this.lata.zera(); this.mecanica(); } this.radiador = 0; this.saude = 1; for (const w of this.rodas) { w.falta = w.furado = false; w.torta = w.cai = 0; w.r = w.r0; } this.semRoda = 0; this.folgas.clear(); this.cp = [0, 0, this.f.comp / 2, this.f.larg / 2]; this.cantos = this.cantos0.map(q => [...q]); }
  /** Guincho: devolve rodas e motor para dar para dirigir; a lataria continua amassada. */
  guincho() { const l = this.lata; if (l) { if (l.acordada) this.adormece(); l.rodasNovas(); this.mecanica(); } this.radiador = Math.min(this.radiador, 0.3); this.saude = Math.max(this.saude, 0.9); for (const w of this.rodas) { w.furado = false; w.r = w.r0; } }
  /** Larga a rede (carro que sai de cena). */
  larga() { if (this.acordado) this.lata.acordada = false; }
}
const OB = { x: 0, y: 0, z: 0 }, OP = { x: 0, y: 0, z: 0 }, QA = [0, 0, 0, 0, 0, 0], QB = [0, 0, 0, 0, 0, 0], QC = [0, 0, 0, 0, 0, 0], CT = { nx: 0, nz: 0, f: 0, x: 0, z: 0 };

/** Dois retângulos deitados que se cruzam: a menor saída para o primeiro {nx, nz, f} e o ponto de contato. */
export function cruza(a, b) {
  const dx = a[0] - b[0], dz = a[1] - b[1]; let m = 1e9, nx = 0, nz = 0, dono = 0; for (let i = 0; i < 4; i++) {
    const q = i < 2 ? a : b, ex = i & 1 ? -q[3] : q[2], ez = i & 1 ? q[2] : q[3], ra = Math.abs(a[2] * ex + a[3] * ez) * a[4] + Math.abs(-a[3] * ex + a[2] * ez) * a[5], rb = Math.abs(b[2] * ex + b[3] * ez) * b[4] + Math.abs(-b[3] * ex + b[2] * ez) * b[5], d = dx * ex + dz * ez, s = ra + rb - Math.abs(d); if (s <= 0) return null; if (s < m - 1e-4) { m = s; const k = d < 0 ? -1 : 1; nx = ex * k; nz = ez * k; dono = i < 2 ? 1 : 0; }
  }
  // contato: média dos cantos que mais entraram no outro
  const q = dono ? b : a, k = dono ? 1 : -1; let s1 = 0, sx = 0, sz = 0, mx = -1e9; const P = PT; for (let i = 0; i < 4; i++) { const u = (i & 1 ? 1 : -1) * q[4], v = (i & 2 ? 1 : -1) * q[5], x = q[0] + q[2] * u - q[3] * v, z = q[1] + q[3] * u + q[2] * v, p = (x * nx + z * nz) * k; P[i * 3] = x; P[i * 3 + 1] = z; P[i * 3 + 2] = p; if (p > mx) mx = p; }
  const o = dono ? a : b; for (let i = 0; i < 4; i++) { const w = Math.max(0, 0.06 - (mx - P[i * 3 + 2])); if (w > 0) { let x = P[i * 3], z = P[i * 3 + 1]; const ex = x - o[0], ez = z - o[1], u = lim(ex * o[2] + ez * o[3], -o[4], o[4]), v = lim(-ex * o[3] + ez * o[2], -o[5], o[5]); x = o[0] + o[2] * u - o[3] * v; z = o[1] + o[3] * u + o[2] * v; s1 += w; sx += x * w; sz += z * w; } }
  const c = CT; c.nx = nx; c.nz = nz; c.f = m; c.x = sx / s1; c.z = sz / s1; return c;
}
const PT = new Float64Array(12);

/** Batida fraca entre dois carros, como dois blocos; a forte acorda as duas redes. Devolve a força (m/s) ou 0. */
export function carroCarro(a, b) {
  if (Math.abs(a.y - b.y) > 1.7) return 0; const c = cruza(a.planta(QA), b.planta(QC)); if (!c) { if (a.folgas.size) a.folgas.delete(b); if (b.folgas.size) b.folgas.delete(a); return 0; } if (!a.desconta(b, c) || !b.desconta(a, c)) return 0; const ma = a.f.massa, mb = b.f.massa, pa = mb / (ma + mb), y = (a.y + b.y) / 2, { vn, vt } = choque(a, b, c, y), { x, z, nx, nz } = c, avisa = () => { a.conta('carro', -vn, Math.abs(vt), x, y, z, nx, nz, b); b.conta('carro', -vn, Math.abs(vt), x, y, z, -nx, -nz, a); };
  if (vn < -AMASSA.carro && a.temLata && b.temLata && acordados + 1 < AMASSA.junto) { avisa(); a.recua(); b.recua(); a.acorda(); b.acorda(); return -vn; }
  a.x += nx * c.f * pa; a.z += nz * c.f * pa; b.x -= nx * c.f * (1 - pa); b.z -= nz * c.f * (1 - pa); if (vn >= 0) return 0.01;
  const ax = x - a.x, ay = y - a.y, az = z - a.z, bx = x - b.x, by = y - b.y, bz = z - b.z, j = -vn * 1.22 / (a.solta(ax, ay, az, nx, 0, nz) + b.solta(bx, by, bz, nx, 0, nz)); a.impulso(ax, ay, az, nx * j, 0, nz * j); b.impulso(bx, by, bz, -nx * j, 0, -nz * j); const tx = -nz, tz = nx, jt = lim(-vt / (a.solta(ax, ay, az, tx, 0, tz) + b.solta(bx, by, bz, tx, 0, tz)), -0.3 * j, 0.3 * j); a.impulso(ax, ay, az, tx * jt, 0, tz * jt); b.impulso(bx, by, bz, -tx * jt, 0, -tz * jt); if (Math.abs(vt) > 2.5) { const q = Math.abs(vt) / 240 * 0.22; a.risca(x, y, z, q); b.risca(x, y, z, q); }
  if (vn < -0.5) avisa(); return -vn;
}
/** Velocidade com que os dois se encontram no contato c: de frente (vn) e de raspão (vt). */
const CH = { vn: 0, vt: 0 }, choque = (a, b, c, y) => { const ax = c.x - a.x, ay = y - a.y, az = c.z - a.z, bx = c.x - b.x, by = y - b.y, bz = c.z - b.z, vx = a.vx + a.wy * az - a.wz * ay - b.vx - b.wy * bz + b.wz * by, vz = a.vz + a.wx * ay - a.wy * ax - b.vz - b.wx * by + b.wy * bx; CH.vn = vx * c.nx + vz * c.nz; CH.vt = vz * c.nx - vx * c.nz; return CH; };

let acordados = 0; const UM = [null], PARES = [], USA = [], ATIVAS = [], VAO = [];
/** Quantos carros estão com a rede acordada agora (para os testes). */
export const quantosAcordados = () => acordados;
/** Um quadro da simulação (dt = 1/60) de todos os carros de uma vez, com as batidas entre eles. */
export function passos(L, dt) {
  const h = dt / SUB; acordados = 0; for (const c of L) { if (c.acordado) acordados++; c.antes(dt); } for (let i = 0; i < SUB; i++) {
    for (const c of L) c.sub(h, i); for (const c of L) c.bate(h); USA.length = 0;
    for (let a = 0; a < L.length; a++) for (let b = a + 1; b < L.length; b++) {
      const p = L[a], q = L[b], dx = p.x - q.x, dz = p.z - q.z, r = (p.f.comp + q.f.comp) * 0.56 + 0.3; if (dx * dx + dz * dz > r * r || Math.abs(p.y - q.y) > 1.9) continue; if (!p.acordado && !q.acordado) carroCarro(p, q); else if (p.acordado !== q.acordado) {
        // um já está amassando e encosta no outro: acorda o outro também
        const d = p.acordado ? q : p, c = d.temLata ? cruza(p.planta(QA), q.planta(QC)) : null; if (c) { const y = (p.y + q.y) / 2, { vn, vt } = choque(p, q, c, y); if (vn < -0.6) { p.conta('carro', -vn, Math.abs(vt), c.x, y, c.z, c.nx, c.nz, q); q.conta('carro', -vn, Math.abs(vt), c.x, y, c.z, -c.nx, -c.nz, p); } d.recua(); d.acorda(true); }
      }
      if (p.acordado && q.acordado) { const k = USA.length; USA.push((PARES[k] ||= new Par()).poe(p.lata, q.lata)); p.lata.comCarro = q; q.lata.comCarro = p; }
    }
    ATIVAS.length = 0; for (const c of L) if (c.lata && c.lata.ativa) ATIVAS.push(c.lata); if (ATIVAS.length) amassa(ATIVAS, USA, h);
  }
  for (const c of L) c.depois(dt);
  // quem se acalmou dorme; dois carros encostados dormem juntos, e o que já entrou de um no outro fica como está
  for (const c of L) if (c.sono && c.acordado && !USA.some(p => { const o = p.a.c === c ? p.b.c : p.b.c === c ? p.a.c : null; return o && o.acordado && !o.sono; })) VAO.push(c); for (const c of VAO) c.adormece(); for (const c of VAO) for (const o of L) if (o !== c && Math.hypot(o.x - c.x, o.z - c.z) < 7) { const q = cruza(c.planta(QA), o.planta(QC)); if (q) { c.folgas.set(o, q.f + 0.004); o.folgas.delete(c); } } VAO.length = 0;
}

/** Ensaio antes do passeio: batidas de mentira, longe de tudo, para a primeira de verdade já achar o código aquecido. respira() devolve a vez à tela de carga entre uma fatia e outra. */
export async function ensaia(fichas, respira) {
  const piso = { y: 0, nx: 0, ny: 1, nz: 0, piso: 0, estrada: 0, lado: 0, seg: 0 }, muro = [0, 12, 1, 0, 60, 0.5, -1, 5], fundo = { acha: () => piso, solidos: (x, z, r, faz) => faz(muro) }, vazio = { acha: () => piso, solidos() {} }, dt = 1 / 60;
  const novo = (i, ch, x, z, h, v) => new Carro(fichas[i % fichas.length], ch).poe(x, z, h, 1e9, v);
  for (const L of [[novo(3, fundo, 0, 0, 0.2, 20)], [novo(1, vazio, 0, 0, 0, 16), novo(4, vazio, 0.6, 12, Math.PI, 16)], [novo(0, fundo, 0, 0, 0, 14)]])
    for (let i = 0, t = performance.now(); i < 66; i++) { passos(L, dt); if (performance.now() - t > 24) { await respira(); t = performance.now(); } }
}
