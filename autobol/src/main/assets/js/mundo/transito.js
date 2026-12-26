// O trânsito da ilha: carros que seguem a mão direita, freiam atrás dos outros e buzinam; quem vai levar batida sai do trilho e vira física de verdade.
// Também cuida dos carros estacionados e dos rivais das corridas e das fugas. O carro do jogador anda no mesmo passo que eles: a batida é uma só, com as duas latarias amassando.
import { Carro, cruza, passos } from './dirige.js';
import { Piloto, RITMO } from './rotas.js';
import { FROTA, DE_RUA, carroDaMafia } from './frota.js';

const R = Math.random, lim = (v, a, b) => v < a ? a : v > b ? b : v, PESO = [['palermo', 40], ['contrabando', 15], ['capo', 15], ['bandito', 13], ['diva', 9], ['padrino', 8]], SEM_SAIDA = new Set(['via_faro', 'via_torre', 'fastello_norte']);
const sorteia = () => { let n = R() * 100; for (const [id, p] of PESO) if ((n -= p) < 0) return id; return 'palermo'; };
const corDe = id => { const c = carroDaMafia(id); return id === 'palermo' || id === 'contrabando' ? DE_RUA[R() * DE_RUA.length | 0] : c.cores[R() * c.cores.length | 0][1]; };

/** Quatérnio de quem olha para f com a cabeça para n (n unitário). */
export function deitado(fx, fy, fz, nx, ny, nz, q) {
  const d = fx * nx + fy * ny + fz * nz; fx -= nx * d; fy -= ny * d; fz -= nz * d; const L = 1 / (Math.hypot(fx, fy, fz) || 1); fx *= L; fy *= L; fz *= L; const lx = ny * fz - nz * fy, ly = nz * fx - nx * fz, lz = nx * fy - ny * fx, t = lx + ny + fz;
  if (t > 0) { const k = Math.sqrt(t + 1) * 2; q[0] = (nz - fy) / k; q[1] = (fx - lz) / k; q[2] = (ly - nx) / k; q[3] = k / 4; } else if (lx > ny && lx > fz) { const k = Math.sqrt(1 + lx - ny - fz) * 2; q[0] = k / 4; q[1] = (nx + ly) / k; q[2] = (fx + lz) / k; q[3] = (nz - fy) / k; } else if (ny > fz) { const k = Math.sqrt(1 + ny - lx - fz) * 2; q[0] = (nx + ly) / k; q[1] = k / 4; q[2] = (fy + nz) / k; q[3] = (fx - lz) / k; } else { const k = Math.sqrt(1 + fz - lx - ny) * 2; q[0] = (fx + lz) / k; q[1] = (fy + nz) / k; q[2] = k / 4; q[3] = (ly - nx) / k; } return q;
}

class Veiculo {
  constructor(id, cor) { this.id = id; this.f = carroDaMafia(id); this.cor = cor; this.modo = 'trilho'; this.a = [0, 0, 0, 0, 0, 0, 1]; this.b = [0, 0, 0, 0, 0, 0, 1]; this.v = 0; this.s = 0; this.i = 0; this.carro = null; this.piloto = null; this.viatura = null; this.roda = 0; this.parado = 0; this.buzina = 0; this.susto = 0; this.dir = 0; this.freia = 0; this.idade = 0; this.fura = 0; this.papel = null; this.desvio = 0; this.quer = 0; this.evita = null; this.mist = 0; this.m0 = [0, 0, 0, 0, 0, 0, 1]; this.velho = null; this.quebrado = false; }
  /** A lataria deste carro, se ele já levou batida (mesmo que tenha voltado para o trilho). */
  get lata() { const c = this.carro || this.velho; return c ? c.lata : null; }
  get x() { return this.b[0]; } get y() { return this.b[1]; } get z() { return this.b[2]; }
}

export class Transito {
  constructor(E, frota, rotas, quantos = 9) { this.E = E; this.chao = E.chao; this.frota = frota; this.rotas = rotas; this.quantos = quantos; this.lista = []; this.livres = {}; this.eventos = []; this.limite = 230; this.vagas = null; this.cheio = false; this.olho = null; }

  /* ---------------------------------------------------------------- caminho de cada um */
  /** Prolonga a rota: em cada encontro sorteia uma saída que não seja a volta. */
  prolonga(v) {
    const { P } = this.chao, l = v.pontos, fim = l[l.length - 1]; let no = v.no, veio = v.trecho, op = no.l.filter(([t, s]) => t !== veio && !SEM_SAIDA.has(t.e.nome) && t.e.hw > 2.6); const ant = l[Math.max(0, l.length - 3)], hx = P[fim * 2] - P[ant * 2], hz = P[fim * 2 + 1] - P[ant * 2 + 1];
    const reto = ([t, s]) => { const a = s > 0 ? t.pts[Math.min(3, t.pts.length - 1)] : t.pts[Math.max(0, t.pts.length - 4)], x = P[a * 2] - P[fim * 2], z = P[a * 2 + 1] - P[fim * 2 + 1]; return (x * hx + z * hz) / ((Math.hypot(x, z) || 1) * (Math.hypot(hx, hz) || 1)); }; op = op.filter(o => reto(o) > -0.35); if (!op.length) return false;
    const [t, s] = op[R() * op.length | 0], pts = s > 0 ? t.pts : [...t.pts].reverse(); for (let i = 1; i < pts.length; i++) l.push(pts[i]); v.no = s > 0 ? t.b : t.a; v.trecho = t; return true;
  }
  /** Refaz a linha a partir de onde o carro está, guardando um trecho de trás para nada pular. */
  traca(v) {
    const { P } = this.chao; if (v.linha) { const [x, z] = v.linha[Math.max(0, v.i)]; let m = 1e9, k = 0; v.pontos.forEach((q, i) => { const d = Math.hypot(P[q * 2] - x, P[q * 2 + 1] - z); if (d < m) { m = d; k = i; } }); v.pontos.splice(0, Math.max(0, k - 7)); } for (let n = 0; v.pontos.length < 60 && n < 5; n++) if (!this.prolonga(v)) break;
    const novo = this.rotas.linha(v.pontos, { faixa: 0.46, aperto: 2.7, teto: 24, freia: 2.2 }), S = [0]; for (let i = 1; i < novo.length; i++) S.push(S[i - 1] + Math.hypot(novo[i][0] - novo[i - 1][0], novo[i][1] - novo[i - 1][1])); let s = 0;
    if (v.linha) { const [px, pz] = this.em(v, v.s); let m = 1e9; for (let i = 0; i + 1 < novo.length && i < 40; i++) { const ex = novo[i + 1][0] - novo[i][0], ez = novo[i + 1][1] - novo[i][1], t = lim(((px - novo[i][0]) * ex + (pz - novo[i][1]) * ez) / (ex * ex + ez * ez || 1), 0, 1), d = Math.hypot(novo[i][0] + ex * t - px, novo[i][1] + ez * t - pz); if (d < m) { m = d; s = S[i] + (S[i + 1] - S[i]) * t; v.i = i; } } } v.linha = novo; v.S = S; v.s = s; v.fim = S[S.length - 1];
  }
  /** Ponto da linha a s metros do começo: [x, z, y, velocidade]. */
  em(v, s) { const { linha: l, S } = v; let i = lim(v.i, 0, l.length - 2); while (i > 0 && S[i] > s) i--; while (i < l.length - 2 && S[i + 1] < s) i++; const t = lim((s - S[i]) / (S[i + 1] - S[i] || 1), 0, 1), a = l[i], b = l[i + 1]; PT[0] = a[0] + (b[0] - a[0]) * t; PT[1] = a[1] + (b[1] - a[1]) * t; PT[2] = a[2] + (b[2] - a[2]) * t; PT[3] = Math.min(a[3], b[3]); PT.i = i; return PT; }

  /** Assenta o carro na estrada, entre os dois eixos. */
  assenta(v, longe) {
    const f = v.f.ficha, L = f.rodas[0][2] - f.rodas[1][2], [fx, fz, fy] = this.em(v, v.s + L / 2), i = PT.i; v.i = i; let ax = fx, az = fz; const ay = fy; let [bx, bz, by] = this.em(v, v.s - L / 2);
    if (Math.abs(v.desvio) > 0.01 || v.quer) { const h = Math.hypot(ax - bx, az - bz) || 1, lx = (az - bz) / h, lz = -(ax - bx) / h, d1 = v.desvio + (v.quer - v.desvio) * 0.22; ax += lx * d1; az += lz * d1; bx += lx * v.desvio; bz += lz * v.desvio; } let ya = ay, yb = by, nx = 0, ny = 1, nz = 0; if (!longe) { let g = this.chao.acha(ax, az, ay + 1); ya = g.y; nx = g.nx; ny = g.ny; nz = g.nz; g = this.chao.acha(bx, bz, by + 1); yb = g.y; nx += g.nx; ny += g.ny; nz += g.nz; const q = Math.hypot(nx, ny, nz); nx /= q; ny /= q; nz /= q; }
    const b = v.b, meio = (f.rodas[0][2] + f.rodas[1][2]) / 2, dx = ax - bx, dy = ya - yb, dz = az - bz, d = Math.hypot(dx, dy, dz) || 1; if (longe) { const h = Math.hypot(dx, dz) || 1; nx = -dx * dy / (h * d); nz = -dz * dy / (h * d); ny = h / d; } deitado(dx, dy, dz, nx, ny, nz, QT); b[0] = (ax + bx) / 2 - dx / d * meio; b[1] = (ya + yb) / 2 - dy / d * meio; b[2] = (az + bz) / 2 - dz / d * meio; b[3] = QT[0]; b[4] = QT[1]; b[5] = QT[2]; b[6] = QT[3]; v.h = Math.atan2(dx, dz);
    if (v.mist > 0) { const k = 1 - v.mist * v.mist * (3 - 2 * v.mist), m = v.m0, e = m[3] * b[3] + m[4] * b[4] + m[5] * b[5] + m[6] * b[6] < 0 ? -1 : 1; for (let j = 0; j < 7; j++) b[j] = m[j] * (j > 2 ? e : 1) + (b[j] - m[j] * (j > 2 ? e : 1)) * k; }
    const [cx, cz] = this.em(v, v.s + L / 2 + 2.2), e = Math.atan2(cx - ax, cz - az) - v.h; v.dir += (lim(Math.atan2(Math.sin(e), Math.cos(e)), -0.5, 0.5) - v.dir) * 0.2;
  }

  /* ---------------------------------------------------------------- entrar e sair de cena */
  viatura(v) { const l = this.livres[v.id]; if (l && l.length) { const w = l.pop(); w.pinta(v.cor); w.apaga(1, 9); w.oculta = false; w.grupo.visible = true; v.viatura = w; } else v.viatura = this.frota.nova(v.id, v.cor); v.viatura.novo = true; return v.viatura; }
  tira(v) { const i = this.lista.indexOf(v); if (i >= 0) this.lista.splice(i, 1); if (v.vaga) v.vaga.usada = null; const w = v.viatura; if (w) { w.inteira(); w.grupo.visible = false; w.oculta = true; (this.livres[v.id] ||= []).push(w); v.viatura = null; } if (v.carro) v.carro.larga(); }
  /** Coloca um carro novo na estrada, longe dos olhos. longe: distância mínima do jogador. */
  semeia(px, pz, longe) {
    const { P, Y, E, donoSeg } = this.chao, n = P.length / 2; for (let k = 0; k < 260; k++) {
      const q = R() * n | 0, x = P[q * 2], z = P[q * 2 + 1], d = Math.hypot(x - px, z - pz); if (d < longe || d > this.limite - 15) continue; const e = E[donoSeg[q]]; if (e.hw < 2.6 || SEM_SAIDA.has(e.nome)) continue; const ti = this.rotas.dePonto[q]; if (ti < 0) continue; const o = this.olho; if (o && d < 185 && o.esfera(x, Y[q * 4 + 1] + 1, z, 4)) continue;
      if (this.lista.some(v => Math.hypot(v.x - x, v.z - z) < 30)) continue; const t = this.rotas.trechos[ti], k0 = t.pts.indexOf(q), s = R() < 0.5 ? 1 : -1, pts = s > 0 ? t.pts.slice(Math.max(0, k0 - 3)) : t.pts.slice(0, k0 + 4).reverse(); if (pts.length < 3) continue; const id = sorteia(), v = new Veiculo(id, corDe(id)); v.pontos = pts; v.no = s > 0 ? t.b : t.a; v.trecho = t; this.traca(v); if (v.linha.length < 4) continue; v.s = Math.min(v.fim * 0.5, 9); v.v = RITMO[e.tipo] * 0.6; v.gosto = 0.72 + R() * 0.32; this.assenta(v, true); v.a = [...v.b]; this.viatura(v); this.lista.push(v); return v;
    } return null;
  }
  /** Vagas de estacionamento nas cidades, achadas uma vez: beira da rua, chão plano e nada no caminho. */
  procuraVagas() {
    const { chao } = this, { E, P } = chao, V = this.vagas = [], sol = this.E.lugares.soltos; let sem = 11; const r = () => (sem = sem * 16807 % 2147483647) / 2147483647;
    for (const e of E) { if (!e.cidade) continue; for (let i = 5; i < e.q - 5; i += 4) { if (r() < 0.45) continue; const k = e.o + i, x0 = P[k * 2], z0 = P[k * 2 + 1], tx0 = P[k * 2 + 2] - P[k * 2 - 2], tz0 = P[k * 2 + 3] - P[k * 2 - 1], L = Math.hypot(tx0, tz0) || 1, tx = tx0 / L, tz = tz0 / L, s = r() < 0.5 ? 1 : -1, f = e.hw + (e.hw > 3 ? 0.55 : 1.0), x = x0 - tz * f * s, z = z0 + tx * f * s; if (this.rotas.nos.some(n => Math.hypot(n.x - x, n.z - z) < 9) || V.some(v => Math.hypot(v.x - x, v.z - z) < 7) || sol.some(q => Math.hypot(q[1] - x, q[3] - z) < 3)) continue;
      const y = chao.acha(x, z, chao.Y[k * 4 + 1] + 1).y; let ok = true, m0 = 1e9, m1 = -1e9; for (const [u, w] of [[2.3, 0.9], [2.3, -0.9], [-2.3, 0.9], [-2.3, -0.9]]) { const g = chao.acha(x + tx * u - tz * w, z + tz * u + tx * w, y + 1); if (g.piso !== 1 && g.piso !== 0) ok = false; const p = g.y - (chao.Y[k * 4 + 1] - y) * 0; m0 = Math.min(m0, p); m1 = Math.max(m1, p); } if (!ok || m1 - m0 > 0.75) continue;
      chao.solidos(x, z, 3.5, S => { if (!ok || S[7] < y + 0.25 || S[6] > y + 2) return; if (S.length > 8) { if (Math.hypot(S[0] - x, S[1] - z) < 2.4 + S[2]) ok = false; } else if (cruza([x, z, tx, tz, 2.75, 1.05], S)) ok = false; }); if (!ok) continue; const id = sorteia(); V.push({ x, z, y, h: Math.atan2(tx, tz) + (s > 0 ? 0 : Math.PI), id, cor: corDe(id), usada: null }); } }
    return V;
  }
  estaciona(px, pz) {
    if (!this.vagas) this.procuraVagas(); for (const g of this.vagas) { const d = Math.hypot(g.x - px, g.z - pz); if (g.usada || d > 125 || d < (this.cheio ? 70 : 0) || g.batida > 0 && d < 200) continue; const v = new Veiculo(g.id, g.cor); v.modo = 'parado'; v.vaga = g; g.usada = v; const c = new Carro(v.f.pronta, this.chao).poe(g.x, g.z, g.h, g.y + 1), o = c.origem(); v.b = [o.x, o.y, o.z, ...c.q]; v.a = [...v.b]; v.h = g.h; this.viatura(v); this.lista.push(v); }
  }
  /** Tira o trânsito comum de um pedaço do mapa (largada de corrida, por exemplo). */
  esvazia(x, z, r) { for (const v of [...this.lista]) if (!v.papel && Math.hypot(v.x - x, v.z - z) < r) this.tira(v); }
  /** Carro com motorista próprio (corrida ou perseguição). */
  rival(id, cor, x, z, h, y) { const v = new Veiculo(id, cor); v.modo = 'solto'; v.papel = 'rival'; v.carro = new Carro(v.f.pronta, this.chao).poe(x, z, h, y); v.piloto = new Piloto(v.carro, []); this.copia(v); v.a = [...v.b]; this.viatura(v); this.lista.push(v); return v; }

  /** Passa um carro do trilho (ou parado) para a física, de onde ele estava no começo do passo. */
  acorda(v) {
    if (v.modo === 'solto') return v.carro; const p = v.a, c = v.carro = v.velho || new Carro(v.f.pronta, this.chao); v.velho = null; c.poe(p[0], p[2], v.h, p[1] + 1.2, v.modo === 'parado' ? 0 : v.v); c.com.dir = c.com.gas = c.com.freio = c.com.mao = 0;
    v.era = v.modo; v.modo = 'solto'; v.piloto = v.era === 'parado' ? null : new Piloto(c, v.linha); if (v.piloto) v.piloto.i = v.i; else c.com.mao = 1; v.susto = 2.2 + R() * 2; if (v.vaga) v.vaga.batida = 1; return c;
  }
  copia(v) { const o = v.carro.origem(), q = v.carro.q, b = v.b; b[0] = o.x; b[1] = o.y; b[2] = o.z; b[3] = q[0]; b[4] = q[1]; b[5] = q[2]; b[6] = q[3]; v.v = v.carro.vf; v.h = v.carro.h; }

  /* ---------------------------------------------------------------- a cada passo da física */
  /** meu: o Carro do jogador (ou null). Ele anda aqui, junto com todos os que estão na física. */
  passo(dt, meu, px, pz) {
    const L = this.lista, noite = this.E.noite; this.eventos.length = 0; this.relogio = (this.relogio || 0) + dt;
    if (this.relogio > 0.5) { this.relogio = 0; for (let i = L.length - 1; i >= 0; i--) { const v = L[i]; if (v.papel) continue; const d = Math.hypot(v.x - px, v.z - pz); if (d > (v.modo === 'parado' ? 150 : this.limite + 25) || (v.modo === 'solto' && v.idade > 25 && d > 90)) this.tira(v); } let n = 0; for (const v of L) if (v.modo !== 'parado' && !v.papel && !v.vaga) n++; const q = noite > 0.8 ? Math.ceil(this.quantos * 0.7) : this.quantos; for (let k = 0; n < q && k < (this.cheio ? 1 : q); k++, n++) this.semeia(px, pz, this.cheio ? 120 : 34); this.estaciona(px, pz); this.cheio = true; }
    for (const v of L) { const { a, b } = v; for (let i = 0; i < 7; i++) a[i] = b[i]; v.idade += dt; v.buzina = Math.max(0, v.buzina - dt); if (v.modo === 'trilho') this.segue(v, dt, meu, px, pz); else if (v.modo === 'solto') this.conduz(v, dt, meu); }
    if (meu) this.desperta(dt, meu); for (const v of L) if (v.modo === 'solto') this.desperta(dt, v.carro);
    CORPOS.length = 0; if (meu) CORPOS.push(meu); for (const v of L) if (v.modo === 'solto') CORPOS.push(v.carro); if (CORPOS.length) passos(CORPOS, dt);
    for (const v of L) if (v.modo === 'solto') this.apanhou(v, meu); for (let i = L.length - 1; i >= 0; i--) if (L[i].modo === 'fora') this.tira(L[i]);
  }
  /** Um passo de quem anda no trilho: distância da frente, desvio, buzina. */
  segue(v, dt, meu, px, pz) {
    const p = this.em(v, v.s + 2), base = Math.min(p[3], 24) * v.gosto; v.fura = Math.max(0, v.fura - dt); v.mist = Math.max(0, v.mist - dt * 1.6); let [alvo, culpa, quem, ficha] = this.frente(v, meu, base, v.fura > 0); const reto = Math.sin(v.h), rz = Math.cos(v.h), e = v.evita;
    if (v.quer || Math.abs(v.desvio) > 0.05) { alvo = Math.min(alvo, 6.5); v.desvio += lim(v.quer - v.desvio, -1.5 * dt * Math.min(1, v.v), 1.5 * dt * Math.min(1, v.v)); if (v.quer && (!e || (e.x - v.x) * reto + (e.z - v.z) * rz < -7 || Math.hypot(e.x - v.x, e.z - v.z) > 40)) { v.quer = 0; v.evita = null; } }
    const ac = alvo > v.v ? Math.min(2.4, (alvo - v.v) * 1.2) : Math.max(-7, (alvo - v.v) * 2.6); v.v = Math.max(0, v.v + ac * dt); v.freia = ac < -0.9 || v.v < 0.3 ? 1 : 0; v.s += v.v * dt; v.roda = (v.roda + v.v * dt / v.f.ficha.rodas[1][3]) % 6.283185;
    if (v.v < 0.4) { v.parado += dt; const travou = culpa === 'eu' || (quem && quem.modo === 'solto' && !quem.papel && Math.abs(quem.v) < 0.6); if (culpa === 'eu' && v.parado > 1.4 && v.buzina <= 0) { v.buzina = 3 + R() * 4; this.eventos.push({ t: 'buzina', v }); } if (culpa === 'cruza' && !travou && v.parado > 4) { v.fura = 2.5; v.parado = 0; } if (travou && v.parado > 5 && !v.quer) { v.parado = 2; this.contorna(v, quem, ficha); } } else v.parado = 0;
    if (v.s > v.fim - 70) { this.traca(v); if (v.s > v.fim - 4) { v.modo = 'fora'; } } this.assenta(v, Math.hypot(v.x - px, v.z - pz) > 130);
  }
  /** Comandos de quem anda pela física: rival, motorista que levou susto, que segue viagem ou que ficou a pé. */
  conduz(v, dt, meu) {
    const c = v.carro, com = c.com; if (v.papel) { if (v.manda) v.manda(dt, v); return; } if (!v.piloto) return; const l = c.lata;
    if (!v.quebrado && (c.semRoda || c.radiador > 0.5 || c.saude < 0.7 || (l && l.pend.length))) v.quebrado = true; if (v.quebrado) { com.gas = 0; com.dir *= 0.96; com.freio = c.vf > 0.8 ? 0.8 : 0; com.mao = c.vf > 0.8 ? 0 : 1; return; }
    if (v.susto > 0) { v.susto -= dt; com.gas = 0; com.freio = c.vf > 0.8 ? 0.9 : 0; com.mao = c.vf > 0.8 ? 0 : 1; com.dir *= 0.9; return; } com.mao = 0; const q = this.frente(v, meu, 7, false)[0]; v.piloto.passo(dt, q); if (q < 0.3) { com.gas = 0; com.freio = c.vf > 0.4 ? 1 : 0; v.piloto.travado = 0; }
    if (v.piloto.fora < 1.3 && c.R[4] > 0.95 && c.noChao > 3 && c.vf > 1 && c.vf < 9 && !(l && l.ativa) && this.alinha(v)) return; if (v.piloto.i > v.linha.length - 10) v.piloto.l = v.linha = this.outra(v);
  }
  /** Quem está no trilho ou na vaga e vai encostar no carro c neste passo entra na física antes do toque. */
  desperta(dt, c) {
    let r = null; for (const v of this.lista) { if (v.modo === 'solto' || v.modo === 'fora' || Math.abs(c.x - v.x) > 7 || Math.abs(c.z - v.z) > 7 || Math.abs(c.y - v.y) > 2.4) continue; if (!r) { r = c.planta(PM); r[0] += c.vx * dt; r[1] += c.vz * dt; r[4] += 0.05; r[5] += 0.05; } const f = v.f.ficha; PL[0] = v.x; PL[1] = v.z; PL[2] = Math.sin(v.h); PL[3] = Math.cos(v.h); PL[4] = f.comp / 2; PL[5] = f.larg / 2; if (cruza(r, PL)) this.acorda(v); }
  }
  /** Depois do passo: o que cada um sentiu vira som, buzina e susto. */
  apanhou(v, meu) {
    const c = v.carro; for (const e of c.eventos) {
      if (e.t === 'perdido') { v.modo = 'fora'; return; } if (e.t === 'raspa') { if (e.v > 3) this.eventos.push({ t: 'raspa', v, f: e.f, k: e.v, x: e.x, y: e.y, z: e.z }); continue; }
      if (!v.papel && v.piloto && e.f > 0.5) { v.susto = Math.max(v.susto, 1.6 + Math.min(3, e.f * 0.4)); if (e.com === meu && meu && v.buzina <= 0 && e.f < 7) { v.buzina = 4; this.eventos.push({ t: 'buzina', v }); } } if (e.com === meu && meu) continue;        // o barulho da batida com o jogador já sai pelo carro dele
      if (e.f > (e.com ? 1 : 1.2) && (e.t !== 'carro' || e.nx > 0 || (e.nx === 0 && e.nz > 0))) this.eventos.push({ t: 'batida', v, f: e.f, x: e.x, y: e.y, z: e.z });
    }
    if (c.lata) for (const q of c.lata.fatos) this.eventos.push({ t: 'quebrou', v, q }); v.freia = c.com.freio > 0.2 && c.vf > 0.5 ? 1 : 0; this.copia(v); if (c.y < -3) v.modo = 'fora'; if (v.piloto && !v.papel && c.R[4] < 0.4) v.susto = 1;
  }
  /** Velocidade que dá para levar por causa de quem está na frente: [m/s, por que, quem, ficha de quem]. */
  frente(v, meu, base, fura) {
    const sx = Math.sin(v.h), cz = Math.cos(v.h), meia = v.f.ficha.comp / 2, larg = v.f.ficha.larg; let alvo = base, culpa = null, quem = null, ficha = null; if (v.modo === 'solto') { v.i = v.piloto.i; v.s = v.S[v.i] || 0; }
    const olha = (o, h, vel, f, eu) => { const x = o.x, z = o.z, dx = x - v.x, dz = z - v.z; if (Math.abs(dx) + Math.abs(dz) > 90) return; const u = dx * sx + dz * cz; if (u < 0.5 || u > 12 + v.v * 2.6) return; const q = this.em(v, v.s + u), e = Math.abs(Math.sin(h - v.h)), g = Math.abs(Math.cos(h - v.h)), lado = f.larg / 2 * g + f.comp / 2 * e, fundo = f.comp / 2 * g + f.larg / 2 * e; if (Math.hypot(q[0] + cz * v.desvio - x, q[1] - sx * v.desvio - z) > lado + larg / 2 + (eu ? 0.45 : 0.25)) return; const mesmo = Math.cos(h - v.h), vl = Math.max(0, vel * mesmo), vao = u - meia - fundo - 1.6, vq = vao > 0 ? Math.sqrt(vl * vl + 6.6 * vao) : vl * 0.6; if (vq < alvo) { alvo = vq; culpa = eu ? 'eu' : mesmo > 0.6 ? 'fila' : 'cruza'; quem = o; ficha = f; } };
    if (meu) olha(meu, meu.h, meu.vf, meu.f, true); if (!fura) for (const w of this.lista) if (w !== v) olha(w, w.h, w.v, w.f.ficha, false); OLHA[0] = alvo; OLHA[1] = culpa; OLHA[2] = quem; OLHA[3] = ficha; return OLHA;
  }
  /** Dá a volta em quem está parado no meio do caminho, se a outra mão estiver livre. */
  contorna(v, meu, f) {
    const sx = Math.sin(v.h), cz = Math.cos(v.h); for (const w of this.lista) { if (w === v || w === meu) continue; const dx = w.x - v.x, dz = w.z - v.z, u = dx * sx + dz * cz; if (u > -4 && u < 45 && Math.abs(dx * cz - dz * sx) < 6 && Math.cos(w.h - v.h) < 0.3 && w.v > 0.5) return; }
    const dx = meu.x - v.x, dz = meu.z - v.z, u = dx * sx + dz * cz, q = this.em(v, v.s + u), lado = f.larg / 2 * Math.abs(Math.cos(meu.h - v.h)) + f.comp / 2 * Math.abs(Math.sin(meu.h - v.h)), w = (meu.x - q[0]) * cz - (meu.z - q[1]) * sx, qx = q[0], qz = q[1], y = v.y;
    for (const d of [w + lado + v.f.ficha.larg / 2 + 0.7, w - lado - v.f.ficha.larg / 2 - 0.7]) { if (Math.abs(d) > 5.6) continue; const x = qx + cz * d, z = qz - sx * d, g = this.chao.acha(x, z, y + 1.5); if (Math.abs(g.y - y) > 1 || g.piso > 2) continue; let ok = true; this.chao.solidos(x, z, 3, S => { if (S[7] < y + 0.3 || S[6] > y + 2) return; if (S.length > 8 ? Math.hypot(S[0] - x, S[1] - z) < 1.4 : cruza([x, z, sx, cz, 3.6, 1.0], S)) ok = false; }); if (!ok) continue; v.quer = d; v.evita = meu; v.fura = 1; return; }
  }
  /** Depois do susto, já de volta à faixa: sai da física e segue no trilho. */
  alinha(v) { const c = v.carro, l = v.linha, i = lim(v.piloto.i, 0, l.length - 2), h = Math.atan2(l[i + 1][0] - l[i][0], l[i + 1][1] - l[i][1]); if (Math.cos(c.h - h) < 0.975 || i > l.length - 12) return false; const f = v.f.ficha, ex = l[i + 1][0] - l[i][0], ez = l[i + 1][1] - l[i][1], t = lim(((v.x - l[i][0]) * ex + (v.z - l[i][1]) * ez) / (ex * ex + ez * ez || 1), 0, 1); v.i = i; v.s = v.S[i] + (v.S[i + 1] - v.S[i]) * t + (f.rodas[0][2] + f.rodas[1][2]) / 2; v.m0 = [...v.b]; v.mist = 1; v.v = Math.max(0, c.vf); v.modo = 'trilho'; v.velho = c; v.carro = v.piloto = v.evita = null; v.desvio = v.quer = 0; v.roda = c.rodas[2].ang; v.parado = 0; return true; }
  /** Continua a linha de quem anda pela física. */
  outra(v) { v.i = v.piloto.i; v.s = v.S[v.i] || 0; this.traca(v); v.piloto.i = v.i; return v.linha; }

  /** Desenha todos, entre o passo anterior e o atual (k de 0 a 1). */
  quadro(k, dt, V, Q) {
    const cam = this.E.camera, noite = this.E.noite; for (const v of this.lista) { const w = v.viatura, a = v.a, b = v.b; if (!w) continue; V.set(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k); const s = a[3] * b[3] + a[4] * b[4] + a[5] * b[5] + a[6] * b[6] < 0 ? -1 : 1; Q.set(a[3] + (b[3] * s - a[3]) * k, a[4] + (b[4] * s - a[4]) * k, a[5] + (b[5] * s - a[5]) * k, a[6] + (b[6] * s - a[6]) * k).normalize();
      w.nivel(Math.hypot(V.x - cam.x, V.y - cam.y, V.z - cam.z)); w.farol = v.modo === 'parado' ? 0 : noite; w.freia = v.modo === 'parado' ? 0 : v.freia ? 2.4 : noite * 0.7; if (w.perto) { const c = v.carro; if (c) { w.dir = c.dir; for (let i = 0; i < 4; i++) { const r = c.rodas[i]; w.voltas[i] = r.ang; w.susp[i] = r.comp - c.f.carga[r.t] / c.f.k[r.t]; } } else { w.dir = v.dir; for (let i = 0; i < 4; i++) { w.voltas[i] = v.roda; w.susp[i] = 0; } } } w.lata = v.lata; w.poe(V, Q, w.novo ? 9 : dt, k); w.novo = false; }
  }
  descarta() { this.lista.length = 0; this.livres = {}; }
}
const CORPOS = [], OLHA = [0, null, null, null], PT = [0, 0, 0, 0], QT = [0, 0, 0, 1], PL = [0, 0, 0, 0, 0, 0], PM = [0, 0, 0, 0, 0, 0];
