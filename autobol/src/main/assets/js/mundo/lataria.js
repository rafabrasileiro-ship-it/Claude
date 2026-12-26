// A lataria que amassa de verdade: cada carro é uma rede de nós com massa ligados por vigas (molde.js). Viga apertada demais encolhe e não volta; esticada demais arrebenta.
// Enquanto nada encosta com força, a rede dorme e o carro anda como um corpo só (dirige.js). Na batida ela acorda, roda 1920 vezes por segundo e devolve ao carro a posição, o giro e a velocidade.
// Sem nada de desenho: roda igual nos testes.
import { APOIO, PASSO_FINO, PECAS, moldeDe, planoDe } from './molde.js';

/** Passos finos dentro de cada passo do carro. */
export const FINOS = 8;
/** Estado de cada peça: presa ao corpo, pendurada por um lado, solta no ar, parada no chão. */
export const PRESA = 0, PENDURADA = 1, SOLTA = 2, PARADA = 3;
export const RODA0 = PECAS.indexOf('roda_0'), CAPO = PECAS.indexOf('capo'), BAU = PECAS.indexOf('bau'), MALA = PECAS.indexOf('mala');
const G = 9.81, H = PASSO_FINO, MU_PAREDE = 0.34, MU_CARRO = 0.30, MU_CHAO = 0.46, QUINA = 0.12, FUNDO = 0.38, VENTO = 0.95, EMPURRA = 0.007, FOGE = 1.9, RISCA = 0.00014;      // RISCA: quanto da pintura sai por contato que escorrega. EMPURRA: quanto um nó que entrou em algo sai por passo fino. FOGE: até onde um nó pode ir do lugar dele, em metros
const lim = (v, a, b) => v < a ? a : v > b ? b : v, A9 = new Float64Array(9), F4 = [0, 0, 0, 0];

export class Lataria {
  constructor(carro) {
    const m = this.m = moldeDe(carro.f.id, carro.f), n = m.n, b = m.b; this.c = carro; this.Z = new Float64Array(n * 3);          // nós nos eixos do carro, a partir do centro de massa
    this.P = new Float64Array(n * 3); this.V = new Float64Array(n * 3);                                                            // nós no mundo: valem com a rede acordada, ou para peça pendurada, solta e parada
    for (const k of ['K', 'L', 'Yb', 'Yc', 'Yt']) this[k] = new Float64Array(b); this.estado = new Uint8Array(PECAS.length); this.descanso = new Float64Array(PECAS.length); this.rompido = new Uint8Array(m.grupos.length); this.ref = new Float64Array(m.nucleo.length * 3); this.rc = [0, 0, 0];
    this.presos = new Int32Array(n); this.nP = 0; this.gI = new Int32Array(n); this.gP = new Float64Array(n * 4); this.gN = 0; this.sI = new Int32Array(1024); this.sS = new Int32Array(1024); this.sN = 0; this.sD = new Float64Array(8 * 24); this.pD = new Float64Array(5 * 32); this.pI = new Int32Array(1024); this.pS = new Int32Array(1024); this.pN = 0; this.hI = new Int32Array(64); this.hS = new Int32Array(64); this.hN = 0; this.cx = new Float64Array(6); this.cab = new Float64Array(m.cabine.length * 8); this.mot = new Float64Array(m.motor.length * 8); this.vaza = 0;
    this.arranha = new Float32Array(n); this.vidros = new Uint8Array(m.vidros.length); this.P0 = new Float64Array(n * 3); this.fatos = []; this.voam = []; this.semente = m.semente + Math.round(Math.abs(carro.x * 7 + carro.z * 13)) % 9973 + 1; this.versao = 0; this.zera();
  }
  /** Novinho em folha. */
  zera() {
    const m = this.m; this.Z.set(m.Z); this.K.set(m.K); this.L.set(m.L0); let s = this.semente; for (let i = 0; i < m.b; i++) { s = s * 16807 % 2147483647; this.Yb[i] = m.Y0[i] * (0.90 + 0.20 * s / 2147483647); this.curva(i); } this.semente = s; this.estado.fill(PRESA); this.descanso.fill(0); this.rompido.fill(0); this.arranha.fill(0); this.vidros.fill(0); this.acordada = false; this.intacta = true; this.obra = this.obraQ = 0; this.calma = this.tempo = 0; this.sossego = 9; this.fatos.length = 0; this.voam.length = 0; this.obraA = 0; this.agita = 0; this.rx = this.ry = this.rz = 0; this.vaza = 0; this.limpa(); this.listas(); this.marcaRef(); this.versao++;
  }
  /** Quanto cada viga aguenta agora: dobrada cede um pouco mais fácil; toda socada vira um calço. */
  curva(i) {
    const m = this.m, s = this.L[i] / m.L0[i], y = this.Yb[i];
    if (s < 1) { this.Yc[i] = s < 0.24 ? 1e12 : s < 0.5 ? y * (0.82 + 7 * ((0.5 - s) / 0.25) ** 2) : y * (1 - 0.18 * Math.min(1, (1 - s) / 0.12)); this.Yt[i] = y * 1.2; } else { this.Yc[i] = y; this.Yt[i] = y * (1.6 + 1.2 * (s - 1)); } if (m.max[i] > 0) this.Yt[i] = m.max[i];
  }
  /** Refaz as listas de quem anda com o corpo e das peças penduradas e soltas. */
  listas() { const D = this.m.dono, E = this.estado; let k = 0; for (let i = 0; i < this.m.n; i++) if (E[D[i]] === PRESA) this.presos[k++] = i * 3; this.nP = k; this.pend = []; this.livres = []; for (const p of this.m.pecas) { if (p.p >= RODA0 || !p.n1) continue; if (E[p.p] === PENDURADA) this.pend.push(p); else if (E[p.p] === SOLTA) this.livres.push(p); } this.todas = !this.pend.length && !this.livres.length && !E.includes(PARADA); }
  get ativa() { return this.acordada || this.pend.length > 0 || this.livres.length > 0 || this.voam.length > 0; }
  marcaRef() { const { Z, ref: F, rc } = this, N = this.m.nucleo, m = this.m.massa; let x = 0, y = 0, z = 0, M = 0; for (const i of N) { const w = m[i]; x += w * Z[i * 3]; y += w * Z[i * 3 + 1]; z += w * Z[i * 3 + 2]; M += w; } rc[0] = x /= M; rc[1] = y /= M; rc[2] = z /= M; N.forEach((i, k) => { F[k * 3] = Z[i * 3] - x; F[k * 3 + 1] = Z[i * 3 + 1] - y; F[k * 3 + 2] = Z[i * 3 + 2] - z; }); }

  /* ---------------------------------------------------------------- acordar e dormir */
  /** Põe o nó (índice x 3) no mundo, andando com o corpo do carro. */
  poeNo(k) { const c = this.c, R = c.R, { Z, P, V } = this, a = Z[k], b = Z[k + 1], d = Z[k + 2], rx = a * R[0] + b * R[3] + d * R[6], ry = a * R[1] + b * R[4] + d * R[7], rz = a * R[2] + b * R[5] + d * R[8]; P[k] = c.x + rx; P[k + 1] = c.y + ry; P[k + 2] = c.z + rz; V[k] = c.vx + c.wy * rz - c.wz * ry; V[k + 1] = c.vy + c.wz * rx - c.wx * rz; V[k + 2] = c.vz + c.wx * ry - c.wy * rx; }
  /** O carro foi posto em outro lugar: o que está pendurado nele vai junto. */
  leva() { for (const p of this.pend) for (let i = p.n0 * 3; i < p.n1 * 3; i += 3) this.poeNo(i); }
  /** Começo do quadro: guarda onde estão as peças soltas e as rodas que voaram, para o desenho poder ficar entre um passo e outro. */
  lembra() { const { P, P0 } = this; for (const p of this.livres) for (let i = p.n0 * 3; i < p.n1 * 3; i++) P0[i] = P[i]; for (const w of this.voam) { w.x0 = w.x; w.y0 = w.y; w.z0 = w.z; w.h0 = w.h; w.incl0 = w.incl; w.ang0 = w.ang; } }
  acorda() { if (this.acordada) return; this.acordada = true; this.intacta = false; this.calma = this.tempo = this.sossego = 0; for (let k = 0; k < this.nP; k++) this.poeNo(this.presos[k]); }
  /** Guarda a forma nos eixos do carro (peças presas e penduradas). */
  guarda() {
    const c = this.c, R = c.R, { Z, P } = this, faz = k => { const x = P[k] - c.x, y = P[k + 1] - c.y, z = P[k + 2] - c.z; Z[k] = x * R[0] + y * R[1] + z * R[2]; Z[k + 1] = x * R[3] + y * R[4] + z * R[5]; Z[k + 2] = x * R[6] + y * R[7] + z * R[8]; };
    if (this.acordada) for (let k = 0; k < this.nP; k++) faz(this.presos[k]); for (const p of this.pend) for (let i = p.n0; i < p.n1; i++) faz(i * 3);
  }
  /** A batida acabou: a forma de agora passa a ser a forma do carro, sem mola nenhuma apertada. */
  dorme() {
    if (!this.acordada) return; this.guarda(); this.acordada = false; const { Z, L, K, estado: E } = this, { A, B, tipo } = this.m; for (const p of this.m.pecas) if (p.c > p.a && E[p.p] === PRESA) for (let i = p.a; i < p.c; i++) if (tipo[i] === 0 && K[i] > 0) { const a = A[i], b = B[i]; L[i] = Math.hypot(Z[b] - Z[a], Z[b + 1] - Z[a + 1], Z[b + 2] - Z[a + 2]); this.curva(i); } this.marcaRef(); this.versao++;
  }

  /* ---------------------------------------------------------------- o que cede e o que arrebenta */
  /** Viga além do limite (d: tamanho agora, f: força): muda de tamanho para sempre. Devolve a força que sobra. */
  cede(i, d, f) {
    const m = this.m, k = this.K[i], L = this.L[i], L0 = m.L0[i]; let n; if (f > 0) { if (d > L0 * m.rup[i]) { const g = m.g[i]; if (m.max[i] > 0) { this.rompe(g); return 0; } this.K[i] = 0; if (g >= 0 && m.grupos[g].tipo === 'braço') { let q = 0; for (const v of m.grupos[g].vigas) if (this.K[v]) q++; if (q < 5) this.perdeRoda(PECAS.indexOf(m.grupos[g].peca) - RODA0); } return 0; } n = d - this.Yt[i] / k; this.obra += this.Yt[i] * (n - L); } else { n = Math.max(L0 * 0.23, d + this.Yc[i] / k); if (n < L) this.obra += this.Yc[i] * (L - n); else n = L; }
    this.L[i] = n; this.curva(i); return k * (d - n);
  }
  /** Um grupo de vigas (dobradiça, trinco, suporte) arrebenta junto: a peça fica pendurada ou se solta. */
  rompe(g) {
    if (this.rompido[g]) return; const q = this.m.grupos[g], p = PECAS.indexOf(q.peca), P = this.m.pecas[p]; this.rompido[g] = 1; for (const i of q.vigas) this.K[i] = 0; const preso = P.grupos.some(k => !this.rompido[k]); this.estado[p] = preso ? PENDURADA : SOLTA; this.descanso[p] = 0; for (let i = P.n0 * 3; i < P.n1 * 3; i++) this.P0[i] = this.P[i]; this.fatos.push({ t: preso ? 'pendura' : 'solta', p, peca: q.peca, tipo: q.tipo, x: this.P[P.n0 * 3], y: this.P[P.n0 * 3 + 1], z: this.P[P.n0 * 3 + 2] }); this.listas(); this.versao++;
  }
  perdeRoda(i) {
    const p = RODA0 + i; if (this.estado[p]) return; const r = this.m.rodas[i], k = r.n * 3, { P, V } = this; this.estado[p] = SOLTA; for (const v of this.m.grupos[r.g.n].vigas) this.K[v] = 0; const w = this.c.rodas[i], R = this.c.R; this.voam.push({ i, x: P[k], y: P[k + 1], z: P[k + 2], vx: V[k], vy: V[k + 1] + 1.2, vz: V[k + 2], h: Math.atan2(R[6], R[8]), incl: 0, vi: (i & 1 ? 1 : -1) * 0.8, om: w.om, ang: w.ang, r: w.r, quieta: 0, x0: P[k], y0: P[k + 1], z0: P[k + 2], h0: Math.atan2(R[6], R[8]), incl0: 0, ang0: w.ang }); w.falta = true; this.fatos.push({ t: 'roda', i, x: P[k], y: P[k + 1], z: P[k + 2] }); this.listas(); this.versao++;
  }

  /** Rodas de volta no lugar, acompanhando o chassi amassado. */
  rodasNovas() { const m = this.m, { Z, K, L } = this; m.rodas.forEach((r, i) => { const k = r.n * 3; this.estado[RODA0 + i] = PRESA; for (let j = 0; j < 3; j++) Z[k + j] = m.Z[k + j]; for (const v of m.grupos[r.g.n].vigas) { const a = m.A[v], b = m.B[v]; K[v] = m.K[v]; L[v] = Math.hypot(Z[b] - Z[a], Z[b + 1] - Z[a + 1], Z[b + 2] - Z[a + 2]); this.curva(v); } }); this.voam.length = 0; this.listas(); this.versao++; }

  /** Impulso j na direção -(nx, nz) só nos nós perto do ponto; o resto do carro devolve o que já tinha perdido. */
  golpe(x, y, z, nx, nz, j, v) { const { P, V, m, estado: E } = this, L = [], M = this.c.f.massa; let s = 0; for (const n of m.casca) { if (E[m.dono[n]] > PENDURADA || m.dono[n] >= RODA0) continue; const i = n * 3, r = Math.hypot(P[i] - x, (P[i + 1] - y) * 0.7, P[i + 2] - z); if (r < 0.85) { const w = 1 - r / 0.85; L.push([i, w]); s += w * m.massa[n]; } } if (!s) return; const q = Math.min(j / s, v * 1.1), real = q * s; for (let k = 0; k < this.nP; k++) { const i = this.presos[k]; V[i] += nx * real / M; V[i + 2] += nz * real / M; } for (const [i, w] of L) { V[i] -= nx * q * w; V[i + 2] -= nz * q * w; this.arranha[i / 3] += 0.15 * w; } }
  /** Raspou como um bloco só, sem amassar: a pintura perto do ponto (no mundo) fica marcada. */
  risca(x, y, z, q) { const c = this.c, R = c.R, a = x - c.x, b = y - c.y, d = z - c.z, u = a * R[0] + b * R[1] + d * R[2], v = a * R[3] + b * R[4] + d * R[5], w = a * R[6] + b * R[7] + d * R[8], { Z, m, arranha: A } = this; for (const n of m.casca) { const i = n * 3, r = Math.hypot(Z[i] - u, (Z[i + 1] - v) * 0.8, Z[i + 2] - w); if (r < 0.75 && A[n] < 1) A[n] = Math.min(1, A[n] + q * (1 - r / 0.75)); } if (this.intacta) this.intacta = false; this.versao++; }
  /** Vidro não estica: trinca com pouco, cai com mais; farol e lanterna também. Uma vez por quadro. */
  olhaVidros() {
    const { Z, vidros: V } = this, m = this.m; m.vidros.forEach((q, k) => { if (V[k] >= 3) return; let s = 0; for (let i = 0; i < q.n.length; i += 2) { const a = q.n[i], b = q.n[i + 1]; s = Math.max(s, Math.abs(Math.hypot(Z[a] - Z[b], Z[a + 1] - Z[b + 1], Z[a + 2] - Z[b + 2]) / q.L[i / 2] - 1)); } if (!q.luz) s += this.obra / this.c.f.massa / 15000 + (k ? 0 : Math.max(0, this.vaza - 3) * 0.006); const n = s > q.cai ? 3 : s > q.meio ? 2 : s > q.trinca ? 1 : 0; if (n <= V[k]) return; V[k] = n; const c = this.c, R = c.R, a = q.x, b = q.y - c.f.cy, d = q.z - c.f.cz; this.fatos.push({ t: 'vidro', k, nome: q.nome, nivel: n, x: c.x + a * R[0] + b * R[3] + d * R[6], y: c.y + a * R[1] + b * R[4] + d * R[7], z: c.z + a * R[2] + b * R[5] + d * R[8] }); this.versao++; });
  }

  /* ---------------------------------------------------------------- forças */
  /** Um passo fino das vigas i0 a i1. fixo: a ponta B é do corpo rígido e não se mexe. */
  vigas(i0, i1, fixo) {
    const { P, V, K, L, Yc, Yt } = this, { D, tipo: T, A, B, w3: W } = this.m; for (let i = i0; i < i1; i++) {
      const k = K[i]; if (k === 0) continue; const a = A[i], b = B[i], dx = P[b] - P[a], dy = P[b + 1] - P[a + 1], dz = P[b + 2] - P[a + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-9, e = d - L[i], t = T[i]; if (t !== 0 && (t === APOIO ? e >= 0 : e <= 0)) continue;
      let f = k * e; if (t === 0 && (f > Yt[i] || f < -Yc[i])) { f = this.cede(i, d, f); if (K[i] === 0) continue; }
      f = (f + D[i] * ((V[b] - V[a]) * dx + (V[b + 1] - V[a + 1]) * dy + (V[b + 2] - V[a + 2]) * dz) / d) * H / d; const p = f * W[a]; V[a] += dx * p; V[a + 1] += dy * p; V[a + 2] += dz * p; if (fixo) continue; const q = f * W[b]; V[b] -= dx * q; V[b + 1] -= dy * q; V[b + 2] -= dz * q;
    }
  }
  /** O metal cede devagar enquanto está muito apertado: é isso que tira a mola da batida. */
  escorre(i0, i1, h) { const { P, K, L, Yc, Yt } = this, { tipo: T, A, B, max } = this.m, q = h / 0.032; for (let i = i0; i < i1; i++) { const k = K[i]; if (k === 0 || T[i] !== 0 || max[i] > 0) continue; const a = A[i], b = B[i], d = Math.hypot(P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]), e = d - L[i], f = k * e; if (f > Yt[i] * 0.3 || f < -Yc[i] * 0.3) { this.obra += Math.abs(f * e * q); L[i] += e * q; } } }
  forcas() {
    const E = this.estado; if (this.acordada) { if (this.todas) { this.vigas(0, this.m.b, false); return; } this.vigas(0, this.m.corpo, false); for (const p of this.m.pecas) if (p.p > 1 && p.c > p.a) { const e = E[p.p]; if (e < SOLTA) this.vigas(p.a, p.c, false); else if (e === SOLTA) this.vigas(p.a, p.b, false); } return; }
    for (const p of this.pend) { this.vigas(p.a, p.b, false); this.vigas(p.b, p.c, true); } for (const p of this.livres) this.vigas(p.a, p.b, false);
  }
  /** O que o carro sente por inteiro (molas, pneus, peso, ajudas) chega igual a todos os nós presos. */
  campo(ax, ay, az, bx, by, bz) { const { P, V, presos: S } = this, c = this.c; for (let k = 0; k < this.nP; k++) { const i = S[k], x = P[i] - c.x, y = P[i + 1] - c.y, z = P[i + 2] - c.z; V[i] += ax + by * z - bz * y; V[i + 1] += ay + bz * x - bx * z; V[i + 2] += az + bx * y - by * x; } }

  /* ---------------------------------------------------------------- contatos com o mundo */
  /** Uma vez por quadro: o chão embaixo de cada nó que pode encostar nele. */
  planos() {
    const c = this.c, { P, V, gI, gP } = this, { dono: D } = this.m, E = this.estado, dePe = c.R[4] > 0.9 && c.noChao > 2 && !this.semRodas; let k = 0; const poe = i => { const x = P[i], y = P[i + 1], z = P[i + 2], s = c.chao.acha(x, z, y - 0.30); if (y - s.y > 0.7 - V[i + 1] / 40) return; gI[k] = i; const q = k++ * 4; gP[q] = s.nx; gP[q + 1] = s.ny; gP[q + 2] = s.nz; gP[q + 3] = s.nx * x + s.ny * s.y + s.nz * z + 0.03; };
    if (this.acordada) { for (const i of this.m.casca) { const e = E[D[i]]; if (e === PARADA || (e === SOLTA && D[i] >= RODA0) || (e === PRESA && dePe)) continue; poe(i * 3); } } else for (const l of [this.pend, this.livres]) for (const p of l) for (let i = p.n0; i < p.n1; i++) poe(i * 3); this.gN = k;
  }
  get semRodas() { let n = 0; for (let i = 0; i < 4; i++) if (this.estado[RODA0 + i]) n++; return n; }
  /** A cada passo do carro: quem está perto de qual parede, quina e poste; vento e âncoras das penduradas. */
  prepara(h) {
    const c = this.c, { P, V, cx } = this, m = this.m, E = this.estado, D = m.dono, S = c.perto; this.sN = this.pN = this.hN = 0;
    if (this.acordada) {
      let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9; for (const n of m.casca) { if (E[D[n]] > PENDURADA) continue; const i = n * 3, x = P[i], y = P[i + 1], z = P[i + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; } cx[0] = x0; cx[1] = y0; cx[2] = z0; cx[3] = x1; cx[4] = y1; cx[5] = z1; this.cerca(S);
    } else for (const p of this.pend) for (const k of p.ancoras) this.poeNo(k);
    if (this.livres.length || (this.pend.length && !this.acordada)) this.cercaSoltas(); if (this.livres.length || this.pend.length) this.cerco();
    for (const l of [this.pend, this.livres]) for (const p of l) { for (let i = p.n0; i < p.n1; i++) V[i * 3 + 1] -= G * h; if (p.tri.length) this.vento(p, h); }
  }
  /** Onde estão agora as faces de um bloco (cabine ou motor) e a que velocidade andam. C: 8 números por face. */
  bloco(Q, C) { const { P } = this, c = this.c; Q.forEach((q, i) => { const o = i * 8, [a, , , d] = q.n, f = planoDe(q, P, F4), x = (P[a] + P[d]) / 2 - c.x, y = (P[a + 1] + P[d + 1]) / 2 - c.y, z = (P[a + 2] + P[d + 2]) / 2 - c.z; C[o] = f[0]; C[o + 1] = f[1]; C[o + 2] = f[2]; C[o + 3] = f[3]; C[o + 4] = c.vx + c.wy * z - c.wz * y; C[o + 5] = c.vy + c.wz * x - c.wx * z; C[o + 6] = c.vz + c.wx * y - c.wy * x; }); }
  /** O que está pendurado ou solto bate na cabine em vez de atravessar. */
  cerco() { if (!this.acordada) for (const k of this.m.cabNos) this.poeNo(k); this.bloco(this.m.cabine, this.cab); }
  /** Ponto entre os nós i e j (t: quanto para o lado de j) contra um bloco de faces Q: sai pela mais perto e empurra o bloco de volta. */
  noBloco(Q, C, i, j, t) {
    const { P, V } = this, s = 1 - t, x = P[i] * s + P[j] * t, y = P[i + 1] * s + P[j + 1] * t, z = P[i + 2] * s + P[j + 2] * t; let f = 0.6, k = -1; for (let o = 0; o < C.length; o += 8) { const d = C[o + 3] - C[o] * x - C[o + 1] * y - C[o + 2] * z; if (d <= 0) return; if (d < f) { f = d; k = o; } } if (k < 0) return;
    const nx = C[k], ny = C[k + 1], nz = C[k + 2], W = this.m.w3, N = Q[k / 8].n, wi = W[i] * s, wj = W[j] * t; let w = wi * s + wj * t; if (this.acordada) for (let q = 0; q < 4; q++) w += W[N[q]] / 16; const e = Math.min(f, EMPURRA) / w, rx = V[i] * s + V[j] * t - C[k + 4], ry = V[i + 1] * s + V[j + 1] * t - C[k + 5], rz = V[i + 2] * s + V[j + 2] * t - C[k + 6], vn = rx * nx + ry * ny + rz * nz; let a = 0, b = 0, c = 0; if (vn < 0) { const tx = rx - vn * nx, ty = ry - vn * ny, tz = rz - vn * nz, vt = Math.sqrt(tx * tx + ty * ty + tz * tz) + 1e-9, q = -Math.min(1, -0.35 * vn / vt); a = (tx * q - vn * nx) / w; b = (ty * q - vn * ny) / w; c = (tz * q - vn * nz) / w; if (k === 0 && C === this.cab && -vn > this.vaza) this.vaza = -vn; }
    P[i] += nx * e * wi; P[i + 1] += ny * e * wi; P[i + 2] += nz * e * wi; V[i] += a * wi; V[i + 1] += b * wi; V[i + 2] += c * wi; if (t !== 0) { P[j] += nx * e * wj; P[j + 1] += ny * e * wj; P[j + 2] += nz * e * wj; V[j] += a * wj; V[j + 1] += b * wj; V[j + 2] += c * wj; }
    if (this.acordada) { for (let q = 0; q < 4; q++) { const n = N[q], u = W[n] / 4; P[n] -= nx * e * u; P[n + 1] -= ny * e * u; P[n + 2] -= nz * e * u; V[n] -= a * u; V[n + 1] -= b * u; V[n + 2] -= c * u; } }
  }
  contraCabine() {
    const { P, cab: C } = this, Q = this.m.cabine, c = this.c; for (let o = 0; o < C.length; o += 8) C[o + 3] += (C[o] * C[o + 4] + C[o + 1] * C[o + 5] + C[o + 2] * C[o + 6]) * H;
    for (const l of [this.pend, this.livres]) for (const p of l) { const tampa = p.p === CAPO || p.p === MALA, a = p.n0 * 3; if (l === this.pend ? !tampa : Math.abs(P[a] - c.x) + Math.abs(P[a + 2] - c.z) > 6) continue; for (let n = p.n0; n < p.n1; n++) this.noBloco(Q, C, n * 3, n * 3, 0); if (tampa) for (let n = p.n0; n < p.n0 + 6; n++) { this.noBloco(Q, C, n * 3, n * 3 + 9, 0.34); this.noBloco(Q, C, n * 3, n * 3 + 9, 0.67); } }
  }
  /** Por dentro da lataria amassada: a chapa contra o motor, e cada fatia na frente da seguinte. */
  porDentro() {
    const { P, V, mot: C } = this, { motor: Q, miolo, fila: L, w3: W } = this.m, R = this.c.R, fx = R[6], fy = R[7], fz = R[8]; this.bloco(Q, C); for (let q = 0; q < Q.length; q++) { const [a, b, c, d] = Q[q].n, o = q * 8; for (let k = 0; k < 3; k++) C[o + 4 + k] = (V[a + k] + V[b + k] + V[c + k] + V[d + k]) / 4; } for (const q of miolo) this.noBloco(Q, C, q[0], q[1], q[2]);
    for (let k = 0; k < L.length; k += 2) { const i = L[k], j = L[k + 1], g = (P[i] - P[j]) * fx + (P[i + 1] - P[j + 1]) * fy + (P[i + 2] - P[j + 2]) * fz; if (g > 0.05) continue; const wi = W[i], wj = W[j], w = wi + wj, e = Math.min(0.05 - g, EMPURRA) / w, vn = (V[i] - V[j]) * fx + (V[i + 1] - V[j + 1]) * fy + (V[i + 2] - V[j + 2]) * fz, q = vn < 0 ? -vn / w : 0; P[i] += fx * e * wi; P[i + 1] += fy * e * wi; P[i + 2] += fz * e * wi; P[j] -= fx * e * wj; P[j + 1] -= fy * e * wj; P[j + 2] -= fz * e * wj; V[i] += fx * q * wi; V[i + 1] += fy * q * wi; V[i + 2] += fz * q * wi; V[j] -= fx * q * wj; V[j + 1] -= fy * q * wj; V[j + 2] -= fz * q * wj; }
  }
  /** Sólidos perto do carro: caixas viram faces (com as quinas redondas), postes viram postes. */
  cerca(S) {
    const { P, cx, sD, sI, sS, pD, pI, pS, hI, hS } = this, m = this.m, E = this.estado, D = m.dono, W = m.bordas; let ns = 0, np = 0, k = 0, j = 0, q = 0; const poste = (x, z, r, base, topo) => { if (np >= 32 || x + r < cx[0] - 0.4 || x - r > cx[3] + 0.4 || z + r < cx[2] - 0.4 || z - r > cx[5] + 0.4) return; pD[np * 5] = x; pD[np * 5 + 1] = z; pD[np * 5 + 2] = r; pD[np * 5 + 3] = base; pD[np * 5 + 4] = topo; np++; };
    for (const s of S) {
      if (s[7] < cx[1] - 0.05 || s[6] > cx[4] + 0.05) continue; if (s.length > 8) { poste(s[0], s[1], s[2], s[6], s[7]); continue; } const ex = Math.abs(s[2]) * s[4] + Math.abs(s[3]) * s[5], ez = Math.abs(s[3]) * s[4] + Math.abs(s[2]) * s[5]; if (s[0] + ex < cx[0] - 0.4 || s[0] - ex > cx[3] + 0.4 || s[1] + ez < cx[2] - 0.4 || s[1] - ez > cx[5] + 0.4 || ns >= 24) continue;
      const o = ns * 8; for (let i = 0; i < 8; i++) sD[o + i] = s[i]; for (const n of m.casca) { if (E[D[n]] > PENDURADA) continue; const i = n * 3, dx = P[i] - s[0], dz = P[i + 2] - s[1], g = 0.24 + m.raio[n] + m.pele[n]; if (Math.abs(dx * s[2] + dz * s[3]) < s[4] + g && Math.abs(dz * s[2] - dx * s[3]) < s[5] + g && k < 1024) { sI[k] = i; sS[k++] = o; } } ns++;
      const t = Math.min(QUINA, s[4], s[5]); for (const a of [-1, 1]) for (const b of [-1, 1]) { const u = a * (s[4] - t), v = b * (s[5] - t); poste(s[0] + s[2] * u - s[3] * v, s[1] + s[3] * u + s[2] * v, t, s[6], s[7]); }
    }
    this.sN = k; for (let n = 0; n < np; n++) {
      const x = pD[n * 5], z = pD[n * 5 + 1], g = pD[n * 5 + 2] + 0.40; for (let e = 0; e < m.nb && j < 1024; e++) { const a = W[e * 2], b = W[e * 2 + 1]; if (E[D[a / 3]] > PENDURADA || E[D[b / 3]] > PENDURADA) continue; const ax = P[a], az = P[a + 2], bx = P[b], bz = P[b + 2]; if ((ax < x - g && bx < x - g) || (ax > x + g && bx > x + g) || (az < z - g && bz < z - g) || (az > z + g && bz > z + g)) continue; pI[j] = e * 2; pS[j++] = n * 5; }
      for (let r = 0; r < 4; r++) { if (E[RODA0 + r]) continue; const i = m.rodas[r].n * 3; if (Math.hypot(P[i] - x, P[i + 2] - z) < g + 0.5 && q < 64) { hI[q] = i; hS[q++] = n * 5; } }
    } this.pN = j; this.hN = q;
  }
  /** Peças soltas e penduradas também batem nas paredes. */
  cercaSoltas() { const { P, sD, sI, sS } = this; let k = this.sN, ns = 0; for (let i = 0; i < k; i++) ns = Math.max(ns, sS[i] / 8 + 1); for (const l of this.acordada ? [this.livres] : [this.pend, this.livres]) for (const p of l) { const a = p.n0 * 3; this.c.chao.solidos(P[a], P[a + 2], 2.2, s => { if (s.length > 8 || ns >= 24 || s[6] > P[a + 1] + 1.5 || s[7] < P[a + 1] - 1.5) return; const o = ns++ * 8; for (let i = 0; i < 8; i++) sD[o + i] = s[i]; for (let i = p.n0; i < p.n1 && k < 1024; i++) { sI[k] = i * 3; sS[k++] = o; } }); } this.sN = k; }
  /** Vento nas chapas abertas: levanta o capô solto e empurra a porta. */
  vento(p, h) {
    const { P, V } = this, { T, w3: W } = this.m; for (const t of p.tri) {
      const a = T[t * 3], b = T[t * 3 + 1], c = T[t * 3 + 2], ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, A = Math.hypot(nx, ny, nz) || 1, sx = (V[a] + V[b] + V[c]) / 3, sy = (V[a + 1] + V[b + 1] + V[c + 1]) / 3, sz = (V[a + 2] + V[b + 2] + V[c + 2]) / 3, s = Math.hypot(sx, sy, sz), f = lim(-VENTO * s * (sx * nx + sy * ny + sz * nz) / A / 6, -900, 900) * h; for (const i of [a, b, c]) { const q = f * W[i]; V[i] += nx * q; V[i + 1] += ny * q; V[i + 2] += nz * q; }
    }
  }
  /** Empurrão de um plano parado em um nó: tira a velocidade de entrada, freia de lado e põe para fora. */
  encosta(i, nx, ny, nz, fundo, mu) {
    const { P, V } = this, vn = V[i] * nx + V[i + 1] * ny + V[i + 2] * nz; P[i] += nx * fundo; P[i + 1] += ny * fundo; P[i + 2] += nz * fundo; if (vn >= 0) return 0; V[i] -= vn * nx; V[i + 1] -= vn * ny; V[i + 2] -= vn * nz; const vt = Math.sqrt(V[i] * V[i] + V[i + 1] * V[i + 1] + V[i + 2] * V[i + 2]); if (vt > 1e-6) { this.arranha[i / 3] -= vn * (vt < 12 ? vt : 12) * RISCA; const k = Math.max(0, 1 + mu * vn / vt); V[i] *= k; V[i + 1] *= k; V[i + 2] *= k; } return -vn;
  }
  contatos() {
    const { P, V, gI, gP, sI, sS, sD, pI, pS, pD, hI, hS } = this, m = this.m, W = m.w3, M3 = m.m3, D = m.dono, E = this.estado, R = this.c.R, H2 = Math.hypot(R[6], R[8]) || 1, fx = R[6] / H2, fz = R[8] / H2;
    for (let k = 0; k < this.gN; k++) { const i = gI[k], q = k * 4, nx = gP[q], ny = gP[q + 1], nz = gP[q + 2], d = nx * P[i] + ny * P[i + 1] + nz * P[i + 2] - gP[q + 3]; if (d >= 0) continue; const vt = Math.abs(V[i] * nz - V[i + 2] * nx) + Math.hypot(V[i], V[i + 2]) * ny, j = this.encosta(i, nx, ny, nz, Math.min(-d * 0.5, EMPURRA), MU_CHAO); if (j > 0) { if (j > this.vq && E[D[i / 3]] === PRESA) this.vq = j; if (vt > this.risco) { this.risco = vt; this.rx = P[i]; this.ry = P[i + 1]; this.rz = P[i + 2]; } } }
    for (let k = 0; k < this.sN; k++) {
      const i = sI[k], o = sS[k], y = P[i + 1]; if (y > sD[o + 7] || y < sD[o + 6]) continue; const ux = sD[o + 2], uz = sD[o + 3], dx = P[i] - sD[o], dz = P[i + 2] - sD[o + 1], u = dx * ux + dz * uz, v = dz * ux - dx * uz, r = m.raio[i / 3]; let g = m.pele[i / 3], w = g; if (r) { const c = Math.abs(fx * ux + fz * uz); g = 0.10 + (r - 0.10) * c; w = 0.10 + (r - 0.10) * Math.sqrt(Math.max(0, 1 - c * c)); }
      const pu = sD[o + 4] + g - Math.abs(u), pv = sD[o + 5] + w - Math.abs(v); if (pu <= 0 || pv <= 0) continue; const alto = sD[o + 7] - y; let nx = 0, ny = 0, nz = 0, f; if (alto < 0.05 && alto < pu && alto < pv) { ny = 1; f = alto; } else if (pu < pv) { const s = u < 0 ? -1 : 1; nx = ux * s; nz = uz * s; f = pu; } else { const s = v < 0 ? -1 : 1; nx = -uz * s; nz = ux * s; f = pv; }
      const j = this.encosta(i, nx, ny, nz, Math.min(f, EMPURRA), MU_PAREDE); if (j > 0 && E[D[i / 3]] === PRESA) this.sente(j * M3[i], j, P[i], P[i + 1], P[i + 2], nx, nz);
    }
    for (let k = 0; k < this.pN; k++) {
      const e = pI[k], a = m.bordas[e], b = m.bordas[e + 1], o = pS[k], ax = P[a] - pD[o], az = P[a + 2] - pD[o + 1], ex = P[b] - P[a], ez = P[b + 2] - P[a + 2], L2 = ex * ex + ez * ez, t = L2 > 1e-8 ? lim(-(ax * ex + az * ez) / L2, 0, 1) : 0.5, dx = ax + ex * t, dz = az + ez * t, r = pD[o + 2] + Math.min(m.pele[a / 3], m.pele[b / 3]), d2 = dx * dx + dz * dz; if (d2 >= r * r) continue; const y = P[a + 1] + (P[b + 1] - P[a + 1]) * t; if (y < pD[o + 3] || y > pD[o + 4]) continue;
      const d = Math.sqrt(d2) || 1e-6, nx = dx / d, nz = dz / d, s = 1 - t, wa = W[a] * s, wb = W[b] * t, w = wa * s + wb * t, pc = Math.min(r - d, EMPURRA) / w; P[a] += nx * pc * wa; P[a + 2] += nz * pc * wa; P[b] += nx * pc * wb; P[b + 2] += nz * pc * wb;
      const vx = V[a] * s + V[b] * t, vy = V[a + 1] * s + V[b + 1] * t, vz = V[a + 2] * s + V[b + 2] * t, vn = vx * nx + vz * nz; if (vn >= 0) continue; const j = -vn / w, vt = vz * nx - vx * nz, jt = lim(-vt / w, -MU_PAREDE * j, MU_PAREDE * j), jy = lim(-vy / w, -MU_PAREDE * j, MU_PAREDE * j), jx = nx * j - nz * jt, jz = nz * j + nx * jt; V[a] += jx * wa; V[a + 1] += jy * wa; V[a + 2] += jz * wa; V[b] += jx * wb; V[b + 1] += jy * wb; V[b + 2] += jz * wb; this.sente(j, -vn, P[a] * s + P[b] * t, y, P[a + 2] * s + P[b + 2] * t, nx, nz);
    }
    if (this.acordada) this.porDentro(); if (this.livres.length || this.pend.length) this.contraCabine();
    for (let k = 0; k < this.hN; k++) { const i = hI[k], o = hS[k], y = P[i + 1], dx = P[i] - pD[o], dz = P[i + 2] - pD[o + 1], d = Math.hypot(dx, dz) || 1e-6, nx = dx / d, nz = dz / d, c = Math.abs(nx * fx + nz * fz), r = pD[o + 2] + 0.10 + (m.raio[i / 3] - 0.10) * c; if (d >= r || y < pD[o + 3] || y > pD[o + 4]) continue; const j = this.encosta(i, nx, 0, nz, Math.min(r - d, EMPURRA), MU_PAREDE); if (j > 0) this.sente(j * M3[i], j, P[i], y, P[i + 2], nx, nz); }
  }
  /** Soma o que bateu, para o som, as faíscas e a direção da batida. */
  sente(j, v, x, y, z, nx, nz) { this.jn += j; this.jx += x * j; this.jy += y * j; this.jz += z * j; this.nx += nx * j; this.nz += nz * j; if (v > this.vq) this.vq = v; }
  limpa() { this.jv = this.jn = this.jx = this.jy = this.jz = this.nx = this.nz = this.vq = this.risco = 0; }
  move() {
    const { P, V } = this, anda = (i0, i1) => { for (let i = i0; i < i1; i++) P[i] += V[i] * H; }; if (this.acordada) { if (this.todas) anda(0, P.length); else { const { presos: S } = this; for (let k = 0; k < this.nP; k++) { const i = S[k]; P[i] += V[i] * H; P[i + 1] += V[i + 1] * H; P[i + 2] += V[i + 2] * H; } } }
    else for (const p of this.pend) for (const k of p.ancoras) { P[k] += V[k] * H; P[k + 1] += V[k + 1] * H; P[k + 2] += V[k + 2] * H; } for (const l of [this.pend, this.livres]) for (const p of l) anda(p.n0 * 3, p.n1 * 3);
  }

  /* ---------------------------------------------------------------- de volta para o carro */
  /** Fim de um passo do carro: relaxa o metal, lê a posição e a velocidade do conjunto. */
  fecha(h) {
    if (this.acordada) {
      if (this.todas) this.escorre(0, this.m.b, h); else for (const p of this.m.pecas) if (p.c > p.a && this.estado[p.p] < PARADA) this.escorre(p.a, this.estado[p.p] === SOLTA ? p.b : p.c, h); this.tempo += h; this.extrai(); const q = this.obra - this.obraA; this.obraA = this.obra; this.calma = this.agita < 0.03 && q < this.c.f.massa * 0.03 ? this.calma + h : 0;
    }
    for (const w of this.voam) this.rolaRoda(w, h); for (const l of [this.livres]) for (const p of l) { let s = 0; const { V } = this; for (let i = p.n0 * 3; i < p.n1 * 3; i++) s += V[i] * V[i]; s /= p.n1 - p.n0; this.descanso[p.p] = s < 0.04 ? this.descanso[p.p] + h : 0; if (this.descanso[p.p] > 0.5) { this.estado[p.p] = PARADA; V.fill(0, p.n0 * 3, p.n1 * 3); for (let i = p.n0 * 3; i < p.n1 * 3; i++) this.P0[i] = this.P[i]; this.listas(); this.versao++; break; } }
  }
  extrai() {
    const { P, V, presos: S, ref: F, rc } = this, m3 = this.m.m3, c = this.c, n = this.nP; let M = 0, x = 0, y = 0, z = 0, vx = 0, vy = 0, vz = 0; for (let k = 0; k < n; k++) { const i = S[k], w = m3[i]; M += w; x += w * P[i]; y += w * P[i + 1]; z += w * P[i + 2]; vx += w * V[i]; vy += w * V[i + 1]; vz += w * V[i + 2]; } x /= M; y /= M; z /= M; vx /= M; vy /= M; vz /= M;
    let xx = 0, yy = 0, zz = 0, xy = 0, xz = 0, yz = 0, lx = 0, ly = 0, lz = 0; for (let k = 0; k < n; k++) { const i = S[k], w = m3[i], a = P[i] - x, b = P[i + 1] - y, d = P[i + 2] - z, u = (V[i] - vx) * w, v = (V[i + 1] - vy) * w, t = (V[i + 2] - vz) * w; xx += w * (b * b + d * d); yy += w * (a * a + d * d); zz += w * (a * a + b * b); xy -= w * a * b; xz -= w * a * d; yz -= w * b * d; lx += b * t - d * v; ly += d * u - a * t; lz += a * v - b * u; }
    const c0 = yy * zz - yz * yz, c1 = xz * yz - xy * zz, c2 = xy * yz - xz * yy, det = xx * c0 + xy * c1 + xz * c2, wx = (c0 * lx + c1 * ly + c2 * lz) / det, wy = (c1 * lx + (xx * zz - xz * xz) * ly + (xy * xz - xx * yz) * lz) / det, wz = (c2 * lx + (xy * xz - xx * yz) * ly + (xx * yy - xy * xy) * lz) / det;
    const am = this.jn > this.jv ? 0.015 : 0.14; this.jv = this.jn; let ag = 0; for (let k = 0; k < n; k++) { const i = S[k], a = P[i] - x, b = P[i + 1] - y, d = P[i + 2] - z, u = V[i] - vx - wy * d + wz * b, v = V[i + 1] - vy - wz * a + wx * d, t = V[i + 2] - vz - wx * b + wy * a; ag += m3[i] * (u * u + v * v + t * t); V[i] -= u * am; V[i + 1] -= v * am; V[i + 2] -= t * am; } this.agita = ag / M;
    // o miolo (assoalho e cintura da cabine) diz para onde o carro aponta
    const N = this.m.nucleo, A = A9; A.fill(0); let px = 0, py = 0, pz = 0, Q = 0; for (const i of N) { const k = i * 3, w = m3[k]; px += w * P[k]; py += w * P[k + 1]; pz += w * P[k + 2]; Q += w; } px /= Q; py /= Q; pz /= Q; for (let k = 0; k < N.length; k++) { const i = N[k] * 3, w = m3[i], a = (P[i] - px) * w, b = (P[i + 1] - py) * w, d = (P[i + 2] - pz) * w, u = F[k * 3], v = F[k * 3 + 1], t = F[k * 3 + 2]; A[0] += a * u; A[1] += b * u; A[2] += d * u; A[3] += a * v; A[4] += b * v; A[5] += d * v; A[6] += a * t; A[7] += b * t; A[8] += d * t; }
    const q = c.q, R = c.R; for (let k = 0; k < 5; k++) { const e = 1 / (Math.abs(R[0] * A[0] + R[1] * A[1] + R[2] * A[2] + R[3] * A[3] + R[4] * A[4] + R[5] * A[5] + R[6] * A[6] + R[7] * A[7] + R[8] * A[8]) + 1e-9), ox = (R[1] * A[2] - R[2] * A[1] + R[4] * A[5] - R[5] * A[4] + R[7] * A[8] - R[8] * A[7]) * e, oy = (R[2] * A[0] - R[0] * A[2] + R[5] * A[3] - R[3] * A[5] + R[8] * A[6] - R[6] * A[8]) * e, oz = (R[0] * A[1] - R[1] * A[0] + R[3] * A[4] - R[4] * A[3] + R[6] * A[7] - R[7] * A[6]) * e, an = Math.hypot(ox, oy, oz); if (an < 1e-10) break; const s = Math.sin(an / 2) / an, X = ox * s, Y = oy * s, Z = oz * s, C = Math.cos(an / 2), a = q[0], b = q[1], d = q[2], w = q[3]; q[0] = C * a + X * w + Y * d - Z * b; q[1] = C * b - X * d + Y * w + Z * a; q[2] = C * d + X * b - Y * a + Z * w; q[3] = C * w - X * a - Y * b - Z * d; const L = 1 / Math.hypot(q[0], q[1], q[2], q[3]); q[0] *= L; q[1] *= L; q[2] *= L; q[3] *= L; c.gira(); }
    c.x = px - rc[0] * R[0] - rc[1] * R[3] - rc[2] * R[6]; c.y = py - rc[0] * R[1] - rc[1] * R[4] - rc[2] * R[7]; c.z = pz - rc[0] * R[2] - rc[1] * R[5] - rc[2] * R[8]; c.wx = wx; c.wy = wy; c.wz = wz; const a = c.x - x, b = c.y - y, d = c.z - z; c.vx = vx + wy * d - wz * b; c.vy = vy + wz * a - wx * d; c.vz = vz + wx * b - wy * a;
    // nó arrancado não foge: a chapa rasgada segura
    const Z0 = this.m.Z; for (let k = 0; k < n; k++) { const i = S[k], a = P[i] - c.x, b = P[i + 1] - c.y, d = P[i + 2] - c.z, ex = a * R[0] + b * R[1] + d * R[2] - Z0[i], ey = a * R[3] + b * R[4] + d * R[5] - Z0[i + 1], ez = a * R[6] + b * R[7] + d * R[8] - Z0[i + 2], e2 = ex * ex + ey * ey + ez * ez; if (e2 < FOGE * FOGE) continue; const q = FOGE / Math.sqrt(e2), x1 = Z0[i] + ex * q, y1 = Z0[i + 1] + ey * q, z1 = Z0[i + 2] + ez * q, rx = x1 * R[0] + y1 * R[3] + z1 * R[6], ry = x1 * R[1] + y1 * R[4] + z1 * R[7], rz = x1 * R[2] + y1 * R[5] + z1 * R[8]; P[i] = c.x + rx; P[i + 1] = c.y + ry; P[i + 2] = c.z + rz; V[i] = c.vx + c.wy * rz - c.wz * ry; V[i + 1] = c.vy + c.wz * rx - c.wx * rz; V[i + 2] = c.vz + c.wx * ry - c.wy * rx; }
  }

  /** Roda que se soltou: quica, rola, tomba e para. */
  rolaRoda(w, h) {
    if (w.quieta > 0.4) return; const chao = this.c.chao, r = w.r, s = chao.acha(w.x, w.z, w.y - r + 0.3), al = r * Math.abs(Math.cos(w.incl)) + 0.09 * Math.abs(Math.sin(w.incl)), fx = Math.sin(w.h), fz = Math.cos(w.h); w.vy -= G * h; w.x += w.vx * h; w.y += w.vy * h; w.z += w.vz * h; const f = s.y + al - w.y; if (f > 0) {
      w.y += f; if (w.vy < 0) w.vy = w.vy < -0.9 ? -w.vy * 0.42 : 0; const vf = w.vx * fx + w.vz * fz, vl = w.vx * fz - w.vz * fx, de = Math.abs(Math.sin(w.incl)), a = Math.exp(-h * (0.12 + 3.4 * de)), b = Math.exp(-h * 7), nf = vf * a + (s.nx * fx + s.nz * fz) * G * h * (1 - de), nl = vl * b; w.vx = fx * nf + fz * nl; w.vz = fz * nf - fx * nl; w.om += (nf / r - w.om) * Math.min(1, h * 14); const v = Math.abs(nf), gi = Math.min(1, v / 7); w.vi += (Math.sin(w.incl) * 15 * (1 - gi) - Math.sin(w.incl) * 9 * gi - w.vi * (0.6 + gi * 2)) * h; w.incl += w.vi * h; w.h += Math.sin(w.incl) * v * 0.22 * h * Math.sign(nf || 1); if (Math.abs(w.incl) > 1.5) { w.incl = Math.sign(w.incl) * 1.5; w.vi *= -0.2; } w.quieta = Math.hypot(w.vx, w.vz) + Math.abs(w.vi) < 0.12 && Math.abs(w.incl) > 1.4 ? w.quieta + h : 0;
    } w.ang = (w.ang + w.om * h) % 6.283185307; chao.solidos(w.x, w.z, r + 0.2, q => { if (q[7] < w.y - r * 0.5 || q[6] > w.y + r) return; if (q.length > 8) { const dx = w.x - q[0], dz = w.z - q[1], d = Math.hypot(dx, dz) || 1, p = q[2] + r - d; if (p > 0) { const nx = dx / d, nz = dz / d, vn = w.vx * nx + w.vz * nz; w.x += nx * p; w.z += nz * p; if (vn < 0) { w.vx -= 1.5 * vn * nx; w.vz -= 1.5 * vn * nz; w.h += 0.3; } } return; } const dx = w.x - q[0], dz = w.z - q[1], u = dx * q[2] + dz * q[3], v = dz * q[2] - dx * q[3], pu = q[4] + r - Math.abs(u), pv = q[5] + r - Math.abs(v); if (pu <= 0 || pv <= 0) return; const k = pu < pv ? Math.sign(u) || 1 : Math.sign(v) || 1, nx = pu < pv ? q[2] * k : -q[3] * k, nz = pu < pv ? q[3] * k : q[2] * k, p = Math.min(pu, pv), vn = w.vx * nx + w.vz * nz; w.x += nx * p; w.z += nz * p; if (vn < 0) { w.vx -= 1.5 * vn * nx; w.vz -= 1.5 * vn * nz; const vv = Math.hypot(w.vx, w.vz); if (vv > 0.3) w.h = Math.atan2(w.vx, w.vz); } });
  }
}

/** Dois carros acordados que podem se tocar: os nós de um contra as faces do outro. */
export class Par {
  constructor() { this.I = new Int32Array(1600); this.n = 0; this.v = 0; }
  poe(a, b) { this.a = a; this.b = b; this.v = 0; return this; }
  /** Uma vez por passo do carro: quem pode encostar em quem. */
  prepara() { this.n = 0; const { a, b } = this, p = a.cx, q = b.cx, g = 0.12; if (p[0] > q[3] + g || q[0] > p[3] + g || p[1] > q[4] + g || q[1] > p[4] + g || p[2] > q[5] + g || q[2] > p[5] + g) return; this.junta(a, b, 0); this.junta(b, a, 1); }
  junta(a, b, qual) {
    const { I } = this, P = a.P, Q = b.P, { T, Tp, t: nt } = b.m, q = b.cx, p = a.cx, Ea = a.estado, Eb = b.estado, D = a.m.dono, C = CAND; let nc = 0; for (let t = 0; t < nt; t++) { if (Eb[Tp[t]] > PENDURADA) continue; const i = T[t * 3], j = T[t * 3 + 1], k = T[t * 3 + 2], x = (Q[i] + Q[j] + Q[k]) / 3, y = (Q[i + 1] + Q[j + 1] + Q[k + 1]) / 3, z = (Q[i + 2] + Q[j + 2] + Q[k + 2]) / 3, r = Math.sqrt(Math.max((Q[i] - x) ** 2 + (Q[i + 1] - y) ** 2 + (Q[i + 2] - z) ** 2, (Q[j] - x) ** 2 + (Q[j + 1] - y) ** 2 + (Q[j + 2] - z) ** 2, (Q[k] - x) ** 2 + (Q[k + 1] - y) ** 2 + (Q[k + 2] - z) ** 2)) + 0.12; if (x + r < p[0] || x - r > p[3] || y + r < p[1] || y - r > p[4] || z + r < p[2] || z - r > p[5]) continue; C[nc++] = t; C[nc++] = x; C[nc++] = y; C[nc++] = z; C[nc++] = r * r; if (nc > C.length - 8) break; }
    let n = this.n; for (const e of a.m.casca) { if (Ea[D[e]] > PENDURADA) continue; const i = e * 3, x = P[i], y = P[i + 1], z = P[i + 2], g = 0.10 + a.m.raio[e] + a.m.pele[e]; if (x < q[0] - g || x > q[3] + g || y < q[1] - g || y > q[4] + g || z < q[2] - g || z > q[5] + g) continue; for (let c = 0; c < nc; c += 5) { const dx = x - C[c + 1], dy = y - C[c + 2], dz = z - C[c + 3]; if (dx * dx + dy * dy + dz * dz > C[c + 4] + g * g) continue; if (n > I.length - 3) break; I[n++] = qual; I[n++] = i; I[n++] = C[c] * 3; } } this.n = n;
  }
  /** Um passo fino: cada nó responde só à face mais perto dele. */
  contatos() {
    const { I, n } = this; let k = 0; while (k < n) {
      const qual = I[k], i = I[k + 1], a = qual ? this.b : this.a, b = qual ? this.a : this.b, P = a.P, Q = b.P, { T } = b.m, px = P[i], py = P[i + 1], pz = P[i + 2]; let md = -FUNDO, mt = -1, mu = 0, mv = 0, X = 0, Y = 0, Z = 0; const g = 0.03 + a.m.pele[i / 3];
      for (; k < n && I[k + 1] === i && I[k] === qual; k += 3) { const t = I[k + 2], u = T[t], v = T[t + 1], w = T[t + 2], ax = Q[u], ay = Q[u + 1], az = Q[u + 2], ex = Q[v] - ax, ey = Q[v + 1] - ay, ez = Q[v + 2] - az, fx = Q[w] - ax, fy = Q[w + 1] - ay, fz = Q[w + 2] - az, nx = ey * fz - ez * fy, ny = ez * fx - ex * fz, nz = ex * fy - ey * fx, nn = nx * nx + ny * ny + nz * nz; if (nn < 1e-9) continue; const L = Math.sqrt(nn), wx = px - ax, wy = py - ay, wz = pz - az, d = (wx * nx + wy * ny + wz * nz) / L; if (d > g || d <= md) continue; const s = ((wy * fz - wz * fy) * nx + (wz * fx - wx * fz) * ny + (wx * fy - wy * fx) * nz) / nn; if (s < -0.04 || s > 1.04) continue; const r = ((ey * wz - ez * wy) * nx + (ez * wx - ex * wz) * ny + (ex * wy - ey * wx) * nz) / nn; if (r < -0.04 || s + r > 1.04) continue; md = d; mt = t; mu = s; mv = r; X = nx / L; Y = ny / L; Z = nz / L; }
      if (mt < 0) continue; const V = a.V, U = b.V, u = T[mt], v = T[mt + 1], w = T[mt + 2], A = 1 - mu - mv, wp = a.m.w3[i], wa = b.m.w3[u] * A, wb = b.m.w3[v] * mu, wc = b.m.w3[w] * mv, W = wp + wa * A + wb * mu + wc * mv, pc = Math.min(g - md, EMPURRA) * 0.8 / W; P[i] += X * pc * wp; P[i + 1] += Y * pc * wp; P[i + 2] += Z * pc * wp; Q[u] -= X * pc * wa; Q[u + 1] -= Y * pc * wa; Q[u + 2] -= Z * pc * wa; Q[v] -= X * pc * wb; Q[v + 1] -= Y * pc * wb; Q[v + 2] -= Z * pc * wb; Q[w] -= X * pc * wc; Q[w + 1] -= Y * pc * wc; Q[w + 2] -= Z * pc * wc;
      const rx = V[i] - U[u] * A - U[v] * mu - U[w] * mv, ry = V[i + 1] - U[u + 1] * A - U[v + 1] * mu - U[w + 1] * mv, rz = V[i + 2] - U[u + 2] * A - U[v + 2] * mu - U[w + 2] * mv, vn = rx * X + ry * Y + rz * Z; if (vn >= 0) continue; const j = -vn / W; let tx = rx - vn * X, ty = ry - vn * Y, tz = rz - vn * Z; const vt = Math.hypot(tx, ty, tz) || 1, jt = -Math.min(MU_CARRO * j, vt / W) / vt, jx = X * j + tx * jt, jy = Y * j + ty * jt, jz = Z * j + tz * jt;
      V[i] += jx * wp; V[i + 1] += jy * wp; V[i + 2] += jz * wp; U[u] -= jx * wa; U[u + 1] -= jy * wa; U[u + 2] -= jz * wa; U[v] -= jx * wb; U[v + 1] -= jy * wb; U[v + 2] -= jz * wb; U[w] -= jx * wc; U[w + 1] -= jy * wc; U[w + 2] -= jz * wc; const h = Math.hypot(X, Z) || 1, ri = -vn * (vt < 12 ? vt : 12) * RISCA; a.arranha[i / 3] += ri; b.arranha[u / 3] += ri * A; b.arranha[v / 3] += ri * mu; b.arranha[w / 3] += ri * mv; a.sente(j, -vn, px, py, pz, X / h, Z / h); b.sente(j, -vn, px, py, pz, -X / h, -Z / h); if (-vn > this.v) this.v = -vn;
    }
  }
}
const CAND = new Float64Array(5 * 260);

/** Um passo do carro (h segundos) para todas as redes acordadas e todas as peças penduradas ou soltas. */
export function amassa(L, pares, h) {
  for (const l of L) l.prepara(h); for (const p of pares) p.prepara(); for (let s = 0; s < FINOS; s++) { for (const l of L) l.forcas(); for (const l of L) l.contatos(); for (const p of pares) p.contatos(); for (const l of L) l.move(); } for (const l of L) l.fecha(h);
}
