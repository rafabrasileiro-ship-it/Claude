// Física de direção do mundo aberto: carroceria solta no espaço, quatro molas, pneus que agarram e escorregam, motor com câmbio automático, batidas.
// Sem nada de desenho: roda igual nos testes. Eixos do carro: x = esquerda, y = cima, z = frente.

/** Aderência, quanto segura e quanto treme cada piso, na ordem de PISO (chao.js). */
export const PISOS = [
  { nome: 'asfalto', mu: 1.00, rola: 0.012, treme: 0.0000, passo: 1.0 }, { nome: 'pedra', mu: 0.92, rola: 0.016, treme: 0.0034, passo: 5.2 }, { nome: 'cascalho', mu: 0.72, rola: 0.024, treme: 0.0050, passo: 3.1 }, { nome: 'capim', mu: 0.62, rola: 0.055, treme: 0.0110, passo: 1.9 },
  { nome: 'terra', mu: 0.66, rola: 0.042, treme: 0.0100, passo: 2.1 }, { nome: 'rocha', mu: 0.82, rola: 0.036, treme: 0.0140, passo: 2.4 }, { nome: 'areia', mu: 0.52, rola: 0.110, treme: 0.0060, passo: 1.3 }, { nome: 'madeira', mu: 0.88, rola: 0.014, treme: 0.0036, passo: 7.0 }, { nome: 'pó de mármore', mu: 0.70, rola: 0.020, treme: 0.0040, passo: 2.6 },
];
const G = 9.81, SUB = 4, lim = (v, a, b) => v < a ? a : v > b ? b : v, V0 = 2.6;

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
    this.rodas = [0, 1, 2, 3].map(i => { const t = i >> 1, w = f.rodas[t]; return { t, lado: i & 1 ? -1 : 1, x: (i & 1 ? -1 : 1) * w[0], y: w[1] - f.cy, z: w[2] - f.cz, r: w[3], comp: f.carga[t] / f.k[t], om: 0, ang: 0, est: 0, Fz: 0, desl: 0, patina: 0, chao: false, piso: 0, cx: 0, cy: 0, cz: 0, fase: i * 1.7 }; });
    this.com = { dir: 0, gas: 0, freio: 0, mao: 0 }; this.dir = 0; this.marcha = 1; this.rpm = f.lenta; this.troca = 0; this.desde = 9; this.pisa = 0; this.vf = 0; this.vl = 0; this.giro = 0; this.noChao = 4; this.ajuda = 1; this.leve = 1; this.forca = 1; this.eventos = []; this.perto = []; this.ar = 0; this.odo = 0; this.molhado = 0; this.parado = 0; this.solto = true; this.livre = 0;
    // cantos da carroceria, para quando ela encosta no chão (capotar, quina de barranco)
    const a = f.larg / 2 * 0.94, b = f.comp / 2 * 0.95, y0 = (f.vao || 0.24) - f.cy, y1 = f.alt - f.cy; this.cantos = []; for (const sx of [-1, 1]) { for (const sz of [-1, 1]) this.cantos.push([sx * a, y0, sz * b]); for (const sz of [-0.42, 0.22]) this.cantos.push([sx * a * 0.72, y1, sz * b]); this.cantos.push([sx * a, y0 + (y1 - y0) * 0.5, b * 0.9], [sx * a, y0 + (y1 - y0) * 0.5, -b * 0.9]); }
  }
  gira() { const [x, y, z, w] = this.q, R = this.R; R[0] = 1 - 2 * (y * y + z * z); R[1] = 2 * (x * y + z * w); R[2] = 2 * (x * z - y * w); R[3] = 2 * (x * y - z * w); R[4] = 1 - 2 * (x * x + z * z); R[5] = 2 * (y * z + x * w); R[6] = 2 * (x * z + y * w); R[7] = 2 * (y * z - x * w); R[8] = 1 - 2 * (x * x + y * y); }
  /** Põe o carro parado (ou a v m/s) em cima do chão de (x, z), virado para o ângulo h (frente = sen h, cos h). */
  poe(x, z, h, y = 1e9, v = 0) {
    const s = this.chao.acha(x, z, y), nx = s.nx, ny = s.ny, nz = s.nz, sy = s.y, f = this.f; let fx = Math.sin(h), fz = Math.cos(h), fy = -(fx * nx + fz * nz) / ny; const L = Math.hypot(fx, fy, fz); fx /= L; fy /= L; fz /= L; const lx = ny * fz - nz * fy, ly = nz * fx - nx * fz, lz = nx * fy - ny * fx;
    // matriz [esquerda, cima, frente] para quatérnio
    const t = lx + ny + fz; let q; if (t > 0) { const k = Math.sqrt(t + 1) * 2; q = [(nz - fy) / k, (fx - lz) / k, (ly - nx) / k, k / 4]; } else if (lx > ny && lx > fz) { const k = Math.sqrt(1 + lx - ny - fz) * 2; q = [k / 4, (nx + ly) / k, (fx + lz) / k, (nz - fy) / k]; } else if (ny > fz) { const k = Math.sqrt(1 + ny - lx - fz) * 2; q = [(nx + ly) / k, k / 4, (fy + nz) / k, (fx - lz) / k]; } else { const k = Math.sqrt(1 + fz - lx - ny) * 2; q = [(fx + lz) / k, (fy + nz) / k, k / 4, (ly - nx) / k]; }
    this.q = q; this.gira(); const R = this.R; this.x = x + R[3] * f.cy + R[6] * f.cz; this.y = sy + R[4] * f.cy + R[7] * f.cz; this.z = z + R[5] * f.cy + R[8] * f.cz; this.vx = R[6] * v; this.vy = R[7] * v; this.vz = R[8] * v; this.wx = this.wy = this.wz = 0; for (const w of this.rodas) { w.comp = f.carga[w.t] / f.k[w.t]; w.om = v / w.r; w.desl = w.patina = 0; } this.marcha = 1; this.troca = 0; this.dir = 0; this.rpm = f.lenta; this.molhado = 0; this.ar = 0; this.vf = v; this.parado = 0; this.livre = 0; return this;
  }
  /** Rumo do carro no chão. */
  get h() { return Math.atan2(this.R[6], this.R[8]); }
  get kmh() { return Math.abs(this.vf) * 3.6; }
  /** Ponto do modelo (origem no chão, embaixo do meio do carro) no mundo. */
  origem(o = O) { const R = this.R, f = this.f; o.x = this.x - R[3] * f.cy - R[6] * f.cz; o.y = this.y - R[4] * f.cy - R[7] * f.cz; o.z = this.z - R[5] * f.cy - R[8] * f.cz; return o; }

  /** Um quadro da simulação (dt = 1/60). */
  passo(dt) {
    const f = this.f, c = this.com, chao = this.chao, h = dt / SUB; this.eventos.length = 0; const R = this.R; this.vf = this.vx * R[6] + this.vy * R[7] + this.vz * R[8]; this.vl = this.vx * R[0] + this.vy * R[1] + this.vz * R[2]; const va = Math.abs(this.vf);
    // pedais: o freio vira ré quando o carro já parou; o acelerador freia quando ele anda para trás
    let gas = c.gas, freio = c.freio; if (this.marcha > 0) { if (freio > 0.1 && gas < 0.1 && this.vf < 0.7) { this.pisa += dt; if (this.pisa > 0.10) { this.marcha = -1; this.pisa = 0; } } else this.pisa = 0; } else if (gas > 0.1 && this.vf > -0.8) this.marcha = 1;
    if (this.marcha < 0) { const t = gas; gas = freio; freio = t; } this.gas = gas; this.freio = freio;
    // volante: menos ângulo quanto mais rápido, e uma mãozinha para segurar a traseira
    const beta = va > 4 ? Math.atan2(this.vl, va) : 0, mx = Math.min(f.volante || 0.60, Math.atan(f.L * f.mu * G * 1.18 / Math.max(4, va * va)) + 0.055); let alvo = -c.dir * mx; if (this.marcha > 0) alvo += lim(beta, -0.7, 0.7) * (0.62 + 0.38 * this.livre) * this.ajuda * lim((va - 4) / 6, 0, 1); if (this.livre > 0 && c.mao < 0.1 && this.marcha > 0) alvo += (beta - c.dir * 0.16 - alvo) * this.livre * lim((Math.hypot(this.vf, this.vl) - 3) / 3, 0, 1); alvo = lim(alvo, -(f.volante || 0.60), f.volante || 0.60); const vel = (Math.abs(alvo) < Math.abs(this.dir) ? 3.4 : 2.5) * dt; this.dir += lim(alvo - this.dir, -vel, vel);
    // freio de mão puxado solta o carro das ajudas; ele continua solto enquanto andar de lado com o pé no acelerador. O volante diz quanto de lado: virado para dentro abre, solto ou para fora endireita
    this.livre = c.mao > 0.1 && va > 4 ? Math.min(1, this.livre + dt * 6) : Math.max(0, this.livre - dt * (Math.abs(beta) > 0.12 && gas > 0.3 && this.marcha > 0 ? 0.05 : 2.4)); { const l = Math.sign(beta) || 1, d = c.dir * l; this.quina = l * (d > 0 ? 0.08 + 0.72 * Math.pow(d, 0.6) : Math.max(0, 0.08 + 0.4 * d)); }
    // candidatos a batida
    this.perto.length = 0; const raio = f.comp / 2 + 1.2 + Math.hypot(this.vx, this.vz) * dt; chao.solidos(this.x, this.z, raio, this.guarda || (this.guarda = s => { this.perto.push(s); }));
    // pé leve: segura o acelerador quando as rodas de tração só patinam (o freio de mão libera)
    { const t = f.tracao === 'd' ? 0 : 2, p = Math.max(this.rodas[t].patina, this.rodas[t + 1].patina), q = c.mao > 0.1 ? 1 : 1 - 0.86 * this.ajuda * (1 - 0.9 * this.livre) * lim((p - 0.7) / 1.5, 0, 1); this.leve += (q - this.leve) * Math.min(1, dt * 14); }
    this.cambio(dt); for (let i = 0; i < SUB; i++) { this.sub(h, i); this.bate(h); }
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
    if (this.marcha < 0) return -(t > 0 ? t * lim((11 + this.vf) / 3, 0, 1) : -0) * f.torque * rel * 0.9 * this.forca; return t * f.torque * rel * 0.9 * (t > 0 ? this.forca : om > 0.5 ? 1 : 0);
  }

  sub(h, vez) {
    const f = this.f, R = this.R, chao = this.chao, m = f.massa, lx = R[0], ly = R[1], lz = R[2], ux = R[3], uy = R[4], uz = R[5], fx = R[6], fy = R[7], fz = R[8]; let Fx = 0, Fy = -m * G, Fz = 0, Tx = 0, Ty = 0, Tz = 0; const W = this.rodas, tr = f.tracao === 'd' ? 0 : 1; let noChao = 0;
    const vv = Math.sqrt(this.vx * this.vx + this.vy * this.vy + this.vz * this.vz), ar = f.arrasto * vv; Fx -= ar * this.vx; Fy -= ar * this.vy; Fz -= ar * this.vz;
    // molas
    for (let i = 0; i < 4; i++) {
      const w = W[i], c0 = f.carga[w.t] / f.k[w.t], yl = w.y - c0, dx = w.x * lx + yl * ux + w.z * fx, dy = w.x * ly + yl * uy + w.z * fy, dz = w.x * lz + yl * uz + w.z * fz, px = this.x + dx, py = this.y + dy, pz = this.z + dz, antes = w.comp; w.chao = false; w.Fz = 0; w.F = 0;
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
      const w = W[i], motriz = w.t === tr; let Td = motriz ? T / 2 - lim(dif, -500, 500) * w.lado : 0; const I = 1.4 + (motriz ? 0.10 * f.rel[Math.max(0, this.marcha - 1)] * f.rel[Math.max(0, this.marcha - 1)] * 0.5 : 0); if (w.t === 0) w.est = this.dir;
      if (!w.chao || w.F <= 0) { w.om += Td / I * h; const b = (this.freio * 900 + (w.t ? mao * 2500 : 0) + 2) / I * h; w.om = Math.abs(w.om) < b ? 0 : w.om - Math.sign(w.om) * b; w.desl *= 0.9; w.patina *= 0.9; continue; }
      const { nx, ny, nz } = w, N = Math.min(w.F, f.massa * G * 1.6); w.Fz = N; const s = w.t === 0 ? Math.sin(this.dir) : 0, co = w.t === 0 ? Math.cos(this.dir) : 1; let ax = fx * co + lx * s, ay = fy * co + ly * s, az = fz * co + lz * s; const d = ax * nx + ay * ny + az * nz; ax -= nx * d; ay -= ny * d; az -= nz * d; const L = 1 / Math.sqrt(ax * ax + ay * ay + az * az); ax *= L; ay *= L; az *= L; const bx = ny * az - nz * ay, by = nz * ax - nx * az, bz = nx * ay - ny * ax;       // b = n x a: para a esquerda
      const rx = w.cx, ry = w.cy, rz = w.cz, vx = this.vx + this.wy * rz - this.wz * ry, vy = this.vy + this.wz * rx - this.wx * rz, vz = this.vz + this.wx * ry - this.wy * rx, va = vx * ax + vy * ay + vz * az, vb = vx * bx + vy * by + vz * bz;
      const P = PISOS[w.piso], q = N / f.carga[w.t]; let mu = f.mu * P.mu * lim(1.10 - 0.10 * q, 0.75, 1.15); if (w.t && mao > 0.1) mu *= 0.86; const solto = P.mu < 0.8 ? 1.5 : 1, kp = 0.105 * solto, ap = (f.deriva || 0.150) * solto, vd = Math.max(Math.abs(va), Math.abs(w.om * w.r), V0);
      const kx = (w.om * w.r - va) / vd / kp, ky = -vb / vd / ap, rho = Math.sqrt(kx * kx + ky * ky), g = rho > 0.02 ? Math.sin(1.45 * Math.atan(1.9 * rho)) / rho : 2.755, k = mu * N * g, Fa0 = k * kx, K = k * w.r / (kp * vd), den = I + h * w.r * K;
      let om = w.om + h * (Td - w.r * Fa0) / den; let B = this.freio * f.massa * G * w.r * (w.t ? 0.205 : 0.345) * 1.12; if (kx < -1.5 && Math.abs(va) > 3) B *= 0.22; if (w.t) B += mao * f.massa * G * w.r * 0.9; B += P.rola * N * w.r; const db = h * B / den; om = Math.abs(om) <= db ? 0 : om - Math.sign(om) * db;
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
    this.vx += Fx / m * h; this.vy += Fy / m * h; this.vz += Fz / m * h; this.torce(Tx * h, Ty * h, Tz * h);
    this.x += this.vx * h; this.y += this.vy * h; this.z += this.vz * h; const q = this.q, wx = this.wx * h / 2, wy = this.wy * h / 2, wz = this.wz * h / 2, a = q[0], b = q[1], c = q[2], d = q[3]; q[0] += wx * d + wy * c - wz * b; q[1] += wy * d + wz * a - wx * c; q[2] += wz * d + wx * b - wy * a; q[3] -= wx * a + wy * b + wz * c; const L = 1 / Math.hypot(q[0], q[1], q[2], q[3]); q[0] *= L; q[1] *= L; q[2] *= L; q[3] *= L; this.gira(); if (vez & 1) this.raspa(h);
  }
  /** Impulso de giro (N·m·s) no mundo. */
  torce(tx, ty, tz) { const R = this.R, I = this.f.I, a = (tx * R[0] + ty * R[1] + tz * R[2]) / I[0], b = (tx * R[3] + ty * R[4] + tz * R[5]) / I[1], c = (tx * R[6] + ty * R[7] + tz * R[8]) / I[2]; this.wx += R[0] * a + R[3] * b + R[6] * c; this.wy += R[1] * a + R[4] * b + R[7] * c; this.wz += R[2] * a + R[5] * b + R[8] * c; }
  /** Quanto um impulso unitário na direção n, no ponto r (a partir do centro), muda a velocidade do ponto. */
  solta(rx, ry, rz, nx, ny, nz) { const ax = ry * nz - rz * ny, ay = rz * nx - rx * nz, az = rx * ny - ry * nx, R = this.R, I = this.f.I, a = (ax * R[0] + ay * R[1] + az * R[2]), b = (ax * R[3] + ay * R[4] + az * R[5]), c = (ax * R[6] + ay * R[7] + az * R[8]); return 1 / this.f.massa + a * a / I[0] + b * b / I[1] + c * c / I[2]; }
  impulso(rx, ry, rz, jx, jy, jz) { const k = 1 / this.f.massa; this.vx += jx * k; this.vy += jy * k; this.vz += jz * k; this.torce(ry * jz - rz * jy, rz * jx - rx * jz, rx * jy - ry * jx); }

  /** Carroceria no chão. */
  raspa(h) {
    const R = this.R, chao = this.chao; if (R[4] > 0.9 && this.noChao > 2) return; for (const [a, b, c] of this.cantos) {
      const rx = a * R[0] + b * R[3] + c * R[6], ry = a * R[1] + b * R[4] + c * R[7], rz = a * R[2] + b * R[5] + c * R[8], y = this.y + ry, s = chao.acha(this.x + rx, this.z + rz, y + 0.5), fundo = (s.y - y) * s.ny; if (fundo <= 0) continue;
      const nx = s.nx, ny = s.ny, nz = s.nz, vx = this.vx + this.wy * rz - this.wz * ry, vy = this.vy + this.wz * rx - this.wx * rz, vz = this.vz + this.wx * ry - this.wy * rx, vn = vx * nx + vy * ny + vz * nz, k = this.solta(rx, ry, rz, nx, ny, nz), j = Math.max(0, (-vn * (vn < -1.5 ? 1.12 : 1) + Math.min(2.5, fundo * 9)) / k); if (j <= 0) continue; this.impulso(rx, ry, rz, nx * j, ny * j, nz * j);
      let tx = vx - vn * nx, ty = vy - vn * ny, tz = vz - vn * nz; const vt = Math.hypot(tx, ty, tz); if (vt > 0.01) { tx /= vt; ty /= vt; tz /= vt; const jt = Math.min(0.42 * j, vt / this.solta(rx, ry, rz, tx, ty, tz)); this.impulso(rx, ry, rz, -tx * jt, -ty * jt, -tz * jt); }
      if (vn < -1.2 || vt > 3) this.eventos.push({ t: 'raspa', f: Math.max(-vn, 0), v: vt, x: this.x + rx, y, z: this.z + rz, a, b, c });
    }
  }

  /** Paredes, muros, postes e troncos em volta. */
  bate(h) {
    const f = this.f, R = this.R; if (!this.perto.length) return; const o = this.origem(OB), base = o.y, topo = this.y + (f.alt - f.cy); for (const s of this.perto) {
      if (s[7] < base + 0.42 || s[6] > topo) continue; const redondo = s.length > 8, c = redondo ? this.circulo(s) : this.caixa(s); if (!c) continue; const n = c, yc = lim(this.y - 0.12, s[6], s[7]);
      this.x += n.nx * n.f; this.z += n.nz * n.f; const rx = n.x - this.x, ry = yc - this.y, rz = n.z - this.z, vx = this.vx + this.wy * rz - this.wz * ry, vz = this.vz + this.wx * ry - this.wy * rx, vn = vx * n.nx + vz * n.nz; if (vn >= 0) continue; const j = -vn * (1 + (vn < -2 ? 0.18 : 0)) / this.solta(rx, ry, rz, n.nx, 0, n.nz); this.impulso(rx, ry, rz, n.nx * j, 0, n.nz * j);
      const tx = -n.nz, tz = n.nx, vt = vx * tx + vz * tz, jt = lim(-vt / this.solta(rx, ry, rz, tx, 0, tz), -0.30 * j, 0.30 * j); this.impulso(rx, ry, rz, tx * jt, 0, tz * jt); if (vn < -0.6 || Math.abs(vt) > 2) this.conta('batida', -vn, Math.abs(vt), n.x, yc, n.z, n.nx, n.nz, s);
    }
  }
  conta(t, f, v, x, y, z, nx, nz, com) { const rx = x - this.x, ry = y - this.y, rz = z - this.z, R = this.R; this.eventos.push({ t, f, v, x, y, z, nx, nz, com, a: rx * R[0] + ry * R[1] + rz * R[2], b: rx * R[3] + ry * R[4] + rz * R[5], c: rx * R[6] + ry * R[7] + rz * R[8] }); }
  /** Retângulo do carro visto de cima: [x, z, frente x, frente z, meio comprimento, meia largura]. */
  planta(r) { const R = this.R, f = this.f, o = this.origem(OP), L = Math.hypot(R[6], R[8]) || 1, up = Math.max(0, R[4]); r[0] = o.x * 0.5 + this.x * 0.5; r[1] = o.z * 0.5 + this.z * 0.5; r[2] = R[6] / L; r[3] = R[8] / L; r[4] = f.comp / 2 * (0.35 + 0.65 * L); r[5] = f.larg / 2 * (up > 0.5 ? 1 : 0.8); return r; }
  circulo(s) {                                            // [x, z, raio, , , , base, topo, 'c']
    const r = this.planta(QA), dx = s[0] - r[0], dz = s[1] - r[1], u = dx * r[2] + dz * r[3], v = -dx * r[3] + dz * r[2], cu = lim(u, -r[4], r[4]), cv = lim(v, -r[5], r[5]); let eu = u - cu, ev = v - cv, d = Math.hypot(eu, ev); if (d >= s[2]) return null; let f; if (d < 1e-5) { const a = r[4] - Math.abs(u), b = r[5] - Math.abs(v); if (a < b) { eu = Math.sign(u) || 1; ev = 0; f = a + s[2]; } else { ev = Math.sign(v) || 1; eu = 0; f = b + s[2]; } } else { eu /= d; ev /= d; f = s[2] - d; }
    const c = CT; c.nx = -(eu * r[2] - ev * r[3]); c.nz = -(eu * r[3] + ev * r[2]); c.f = f; c.x = r[0] + cu * r[2] - cv * r[3]; c.z = r[1] + cu * r[3] + cv * r[2]; return c;
  }
  caixa(s) { const r = this.planta(QA); QB[0] = s[0]; QB[1] = s[1]; QB[2] = s[2]; QB[3] = s[3]; QB[4] = s[4]; QB[5] = s[5]; return cruza(r, QB); }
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

/** Batida entre dois carros. Devolve a força (m/s) ou 0. */
export function carroCarro(a, b) {
  if (Math.abs(a.y - b.y) > 1.7) return 0; const c = cruza(a.planta(QA), b.planta(QC)); if (!c) return 0; const ma = a.f.massa, mb = b.f.massa, pa = mb / (ma + mb), y = (a.y + b.y) / 2; a.x += c.nx * c.f * pa; a.z += c.nz * c.f * pa; b.x -= c.nx * c.f * (1 - pa); b.z -= c.nz * c.f * (1 - pa);
  const ax = c.x - a.x, ay = y - a.y, az = c.z - a.z, bx = c.x - b.x, by = y - b.y, bz = c.z - b.z, vx = a.vx + a.wy * az - a.wz * ay - b.vx - b.wy * bz + b.wz * by, vz = a.vz + a.wx * ay - a.wy * ax - b.vz - b.wx * by + b.wy * bx, vn = vx * c.nx + vz * c.nz; if (vn >= 0) return 0.01;
  const j = -vn * 1.22 / (a.solta(ax, ay, az, c.nx, 0, c.nz) + b.solta(bx, by, bz, c.nx, 0, c.nz)); a.impulso(ax, ay, az, c.nx * j, 0, c.nz * j); b.impulso(bx, by, bz, -c.nx * j, 0, -c.nz * j); const tx = -c.nz, tz = c.nx, vt = vx * tx + vz * tz, jt = lim(-vt / (a.solta(ax, ay, az, tx, 0, tz) + b.solta(bx, by, bz, tx, 0, tz)), -0.3 * j, 0.3 * j); a.impulso(ax, ay, az, tx * jt, 0, tz * jt); b.impulso(bx, by, bz, -tx * jt, 0, -tz * jt);
  const x = c.x, z = c.z, nx = c.nx, nz = c.nz; if (vn < -0.5) { a.conta('carro', -vn, Math.abs(vt), x, y, z, nx, nz, b); b.conta('carro', -vn, Math.abs(vt), x, y, z, -nx, -nz, a); } return -vn;
}
