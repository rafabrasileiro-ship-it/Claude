// Física e regras da partida. Não sabe nada de tela nem de som: roda igual no navegador e no Node (testes).
//
// Eixos: x para a direita, y para cima, z na direção da câmera. O time 0 (jogador) defende z = +L e ataca z = -L.
// Um carro com rumo h aponta para (sen h, cos h) no plano (x, z).

import { fisicaDo, GOL, BOLA_R, PASTILHAS } from './dados.js';

export const PASSO = 1 / 60;
const TAU = Math.PI * 2;
const { gw, gh, gd, rp } = GOL;
const R = BOLA_R;

export const limita = (v, a, b) => (v < a ? a : v > b ? b : v);
/** Diferença de ângulo sempre entre -PI e PI. */
export const volta = a => { a = (a + Math.PI) % TAU; return (a < 0 ? a + TAU : a) - Math.PI; };

/** Sorteio com semente (mulberry32): os testes repetem a mesma partida. */
export function sorteador(s) {
  return () => {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const GOLEIRO_PADRAO = { goleiro: 0.85 };

/** Saída de bola: posição em fração de W e L para cada vaga do time. */
const FORMACAO = {
  1: [[0, 0.52]],
  2: [[-0.16, 0.5], [0.3, 0.74]],
  3: [[0, 0.5], [-0.5, 0.62], [0.5, 0.74]],
};

function novoCarro(i, time, vaga, modelo, humano) {
  return {
    i, time, vaga, modelo, humano, f: fisicaDo(modelo),
    hl: modelo.dim.hl, hw: modelo.dim.hw, hh: modelo.dim.hh,
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, h: 0, w: 0,
    ax: 0, ay: 0, az: 0, ah: 0,                 // passo anterior, para a tela interpolar
    cmd: { x: 0, z: 0, turbo: false, chute: false, mira: null }, apertou: false,
    tanque: 1, turbo: false,                    // turbo: 0 a 1 no tanque; ligado agora?
    carga: -1,                                  // -1 = sem carregar; 0 a 1 = força do lançamento
    bote: 0, esperaBote: 0,                     // s restantes
    tonto: 0, semPosse: 0, protecao: 0, pressao: 0,
    fatVel: 1, fatRoubo: 1,                     // dificuldade
    vf: 0, freando: false, derrapa: 0,          // para a tela e o som
    gols: 0, chutes: 0, roubos: 0, defesas: 0, passes: 0,
    ia: null,
  };
}

export class Partida {
  /**
   * times: [[{modelo, humano}], [{modelo}]]; tempo em segundos.
   * difs: dificuldade da IA de cada time (objeto de DIFICULDADES).
   */
  constructor({ estadio, times, tempo = 120, semente = 1, difs = [null, null], livre = false }) {
    if (difs[1] && times[1].length === 1 && times[0][0].humano) {            // mano a mano tem muito espaço: o computador pega mais leve
      const d = difs[1]; difs = [difs[0], { ...d, vel: d.vel * 0.94, reacao: d.reacao * 1.35, bote: d.bote * 0.8, meuGoleiro: Math.min(1, d.meuGoleiro + 0.15) }];
    }
    this.est = estadio;
    this.vyMax = Math.sqrt(2 * estadio.g * 8);                                // toque de carro não joga a bola a mais de 8 m
    this.W = estadio.W; this.L = estadio.L; this.rc = estadio.rc;
    this.sorteio = sorteador(semente);
    this.carros = [];
    this.times = [[], []];
    times.forEach((lista, t) => lista.forEach((j, vaga) => {
      const c = novoCarro(this.carros.length, t, vaga, j.modelo, !!j.humano);
      if (!c.humano && difs[t]) { c.fatVel = difs[t].vel; c.fatRoubo = difs[t].roubo; c.dif = difs[t]; }
      this.carros.push(c); this.times[t].push(c);
    }));
    this.bola = {
      x: 0, y: R, z: 0, vx: 0, vy: 0, vz: 0, ax: 0, ay: R, az: 0,
      q: [0, 0, 0, 1], aq: [0, 0, 0, 1],        // giro (quaternion)
      dono: null, ang: 0, angV: 0, raio: 0, posse: 0,
      ultimo: null, toque: [null, null], passador: null, perigo: -1, livre: 0, viva: true,
    };
    this.pastilhas = PASTILHAS.map(([x, z]) => ({ x: x * this.W, z: z * this.L, espera: 0 }));
    const humano = this.times[0].some(c => c.humano), qg = time => time === 0 && humano && difs[1] ? difs[1].meuGoleiro : (difs[time] || GOLEIRO_PADRAO).goleiro;
    this.goleiros = [0, 1].map(time => ({
      time, dif: { goleiro: qg(time) }, x: 0, z: 0, ax: 0, az: 0, vx: 0,
      mergulho: 0, am: 0, lado: 1, fase: 0,     // mergulho 0 = em pé, 1 = esticado para o lado
      espera: 0, vendo: false, tonto: 0, defesas: 0,
    }));
    this.placar = [0, 0];
    this.posse = [0, 0];
    this.tempo = tempo;
    this.ouro = false;                          // gol de ouro: empate no fim, o próximo gol decide
    this.livre = livre;                         // partida de fundo do menu: não termina
    this.pedido = [0, 0];                       // s: jogador pediu a bola
    this.relogio = 0;
    this.eventos = [];
    this.trajetoria = { n: 0, x: new Float32Array(32), y: new Float32Array(32), z: new Float32Array(32), quando: -1 };
    this.saida();
  }

  avisa(tipo, dados) { this.eventos.push({ tipo, ...dados }); }

  /** Rumo do gol que o time ataca. */
  ladoAtaque(time) { return time === 0 ? -1 : 1; }

  saida() {
    this.fase = 'entrada'; this.tFase = 0; this.contagem = 4;
    const n = Math.max(this.times[0].length, this.times[1].length);
    for (const c of this.carros) {
      const p = FORMACAO[n][c.vaga], s = c.time === 0 ? 1 : -1;
      c.x = p[0] * this.W * s; c.z = p[1] * this.L * s; c.y = 0;
      c.vx = c.vz = c.vy = c.w = c.vf = 0;
      c.h = Math.atan2(-c.x, -c.z);
      c.ax = c.x; c.az = c.z; c.ay = 0; c.ah = c.h;
      c.tanque = Math.max(c.tanque, 0.6); c.turbo = false; c.carga = -1;
      c.bote = c.esperaBote = c.tonto = c.semPosse = c.protecao = c.pressao = 0;
      c.apertou = c.cmd.chute; c.cmd.mira = null;
    }
    // quem está perdendo para o computador respira um pouco: ele corre menos quando abre vantagem
    const vant = this.times[0].some(c => c.humano) ? limita(this.placar[1] - this.placar[0], 0, 4) : 0;
    for (const c of this.times[1]) if (c.dif) c.fatVel = c.dif.vel * (1 - 0.035 * vant * (c.dif.elastico || 0));
    for (const g of this.goleiros) {
      g.x = g.ax = g.vx = g.mergulho = g.am = g.fase = g.tonto = g.espera = 0; g.vendo = false;
      g.z = g.az = -this.ladoAtaque(g.time) * (this.L - 1.1);
    }
    const b = this.bola;
    b.x = b.z = b.ax = b.az = 0; b.y = b.ay = R; b.vx = b.vy = b.vz = 0;
    b.dono = b.ultimo = b.passador = null; b.toque[0] = b.toque[1] = null; b.perigo = -1; b.livre = b.divide = 0; b.viva = true;
    this.trajetoria.quando = -1;
  }

  passo() {
    const dt = PASSO, b = this.bola;
    this.relogio += dt; this.tFase += dt;
    for (const c of this.carros) { c.ax = c.x; c.ay = c.y; c.az = c.z; c.ah = c.h; }
    b.ax = b.x; b.ay = b.y; b.az = b.z;
    for (let i = 0; i < 4; i++) b.aq[i] = b.q[i];
    for (const g of this.goleiros) { g.ax = g.x; g.az = g.z; g.am = g.mergulho; }

    if (this.fase === 'entrada') {
      const resta = Math.ceil(3 - this.tFase);
      if (resta < this.contagem && resta >= 0) {
        this.contagem = resta;
        this.avisa(resta > 0 ? 'contagem' : 'vai', { n: resta });
        if (resta === 0) { this.fase = 'jogo'; this.tFase = 0; }
      }
    }
    for (const c of this.carros) this.moveCarro(c, dt);
    this.batidas();
    for (const g of this.goleiros) this.moveGoleiro(g, dt);
    if (b.viva) {
      if (b.dono) this.conduz(dt);
      else { this.voaBola(b, dt / 2, true); this.voaBola(b, dt / 2, true); this.toques(dt); }
      if (this.fase === 'jogo') {
        if (b.dono) { this.disputa(dt); if (b.dono) this.posse[b.dono.time] += dt; }
        if (Math.abs(b.z) > this.L + R * 0.9) this.gol(b.z < 0 ? 0 : 1);
      }
    }
    this.giraBola(dt);
    if (this.fase === 'jogo') this.regras(dt);
  }

  regras(dt) {
    for (const p of this.pastilhas) {
      if (p.espera > 0) { p.espera -= dt; continue; }
      for (const c of this.carros) {
        if (c.tanque < 0.98 && (c.x - p.x) ** 2 + (c.z - p.z) ** 2 < 6.2) {
          c.tanque = Math.min(1, c.tanque + 0.5); p.espera = 7;
          this.avisa('pastilha', { carro: c, x: p.x, z: p.z });
          break;
        }
      }
    }
    for (let t = 0; t < 2; t++) if (this.pedido[t] > 0) this.pedido[t] -= dt;
    if (this.ouro || this.livre) return;
    const antes = Math.ceil(this.tempo);
    this.tempo -= dt;
    const agora = Math.ceil(this.tempo);
    if (agora < antes && agora <= 10 && agora > 0) this.avisa('relogio', { n: agora });
    // último lance: com a bola a caminho do gol, o juiz espera
    if (this.tempo <= 0 && !(this.bola.perigo >= 0 && this.tempo > -2.5)) {
      this.tempo = 0;
      if (this.placar[0] === this.placar[1]) { this.ouro = true; this.avisa('ouro', {}); this.saida(); }
      else this.termina();
    }
  }

  termina() {
    this.fase = 'fim'; this.tFase = 0;
    for (const c of this.carros) { c.carga = -1; c.turbo = false; }
    this.avisa('fim', { vencedor: this.placar[0] > this.placar[1] ? 0 : 1 });
  }

  // ------------------------------------------------------------------ carros

  moveCarro(c, dt) {
    const f = c.f, cmd = c.cmd, b = this.bola, parado = this.fase === 'entrada' || this.fase === 'fim';
    for (const k of ['bote', 'esperaBote', 'tonto', 'semPosse', 'protecao']) if (c[k] > 0) c[k] -= dt;
    let mx = cmd.x, mz = cmd.z, m = Math.hypot(mx, mz);
    if (cmd.pedais) m = cmd.gas;
    else if (m > 1) { mx /= m; mz /= m; m = 1; }
    if (parado || m < 0.08) m = 0;
    if (c.tonto > 0) m *= 0.3;

    this.botao(c, cmd.chute && !parado, dt);

    const comBola = b.dono === c;
    const quer = cmd.turbo && m > 0.1 && c.tonto <= 0 && c.tanque > (c.turbo ? 0 : 0.06);
    if (quer && !c.turbo) this.avisa('turbo', { carro: c });
    c.turbo = quer;
    c.tanque = limita(c.tanque + dt * (quer ? -1 / f.turboDura : this.fase === 'jogo' ? 1 / f.turboVolta : 0), 0, 1);

    const sx = Math.sin(c.h), cz = Math.cos(c.h);
    let vf = c.vx * sx + c.vz * cz, vl = -c.vx * cz + c.vz * sx;     // para a frente e para o lado
    const topo = f.vmax * c.fatVel * (quer ? f.turboVel : 1) * (comBola ? 1 - f.freioBola : 1) * (c.carga >= 0 ? 0.84 : 1);
    const chao = 0.6 + 0.4 * Math.min(1, this.est.ader / 9);          // gelo arranca devagar
    let giro = 0;
    c.freando = false;
    if (cmd.pedais) {
      // volante e pedais: só vira andando; o freio para o carro e, parado, dá ré
      const v = Math.abs(vf), solta = c.tonto > 0 ? 0.3 : 1, ac = f.acel * chao * solta * (quer ? 1.75 : 1), pe = parado ? 0 : cmd.freio * solta;
      giro = parado ? 0 : -cmd.dir * f.giro * 0.80 * Math.min(1, v / 5) * (1 - 0.30 * limita(v / f.vmax - 0.5, 0, 1)) * (c.bote > 0 ? 0.35 : 1) * (vf < -0.2 ? -1 : 1);
      if (pe > 0) { if (vf > 0) { c.freando = vf > 5; vf = Math.max(0, vf - 36 * chao * pe * dt); } else vf = Math.max(-7.5 * pe, vf - ac * 0.7 * dt); }
      else if (m > 0) { const alvo = topo * m; vf = vf < alvo ? Math.min(alvo, vf + ac * (vf < 0 ? 2 : 1) * dt) : Math.max(alvo, vf - 18 * chao * dt); }
      else vf -= Math.sign(vf) * Math.min(Math.abs(vf), (parado ? 26 : 6) * dt);
    } else if (m > 0) {
      const dif = volta(Math.atan2(mx, mz) - c.h), cosd = Math.cos(dif), v = Math.hypot(c.vx, c.vz);
      const max = f.giro * (0.6 + 0.4 * Math.min(1, v / 7)) * (1 - 0.22 * limita(v / f.vmax - 0.6, 0, 1)) * (c.bote > 0 ? 0.35 : 1);
      giro = limita(dif * 10, -max, max);
      const alvo = topo * m * (cosd > 0 ? 0.28 + 0.72 * cosd : 0.16);
      if (vf < alvo) vf = Math.min(alvo, vf + f.acel * chao * (quer ? 1.75 : 1) * dt);
      else { c.freando = cosd < 0.2 && vf > 8; vf = Math.max(alvo, vf - (c.bote > 0 ? 4 : cosd < 0 ? 40 : 18) * chao * dt); }
    } else vf -= Math.sign(vf) * Math.min(Math.abs(vf), (parado ? 26 : 12) * dt);
    c.w += (giro - c.w) * Math.min(1, dt * (c.tonto > 0 ? 3 : 16));
    c.h = volta(c.h + c.w * dt);

    // os pneus seguram o escorregão lateral; parte dele vira velocidade para a frente (curva não mata o embalo)
    const nl = vl * Math.exp(-this.est.ader * (c.tonto > 0 ? 0.3 : quer ? 0.85 : 1) * dt);
    if (vf > 0 && vf < topo) vf = Math.min(topo, vf + Math.abs(vl - nl) * 0.55);
    c.derrapa = Math.abs(nl); c.vf = vf;
    c.vx = vf * sx - nl * cz; c.vz = vf * cz + nl * sx;

    c.x += c.vx * dt; c.z += c.vz * dt;
    if (c.y > 0 || c.vy > 0) {
      c.vy -= this.est.g * dt; c.y += c.vy * dt;
      if (c.y <= 0) { c.y = 0; c.vy = c.vy < -4 ? -c.vy * 0.25 : 0; }
    }
    this.paredeCarro(c);
  }

  /** Mantém o carro (dois círculos) dentro do campo ou do gol. Com a bola dominada, ela conta como para-choque. */
  paredeCarro(c) {
    const d = c.hl - c.hw, sx = Math.sin(c.h), cz = Math.cos(c.h);
    for (let k = -1; k <= 1; k += 2) this.empurraCarro(c, c.x + sx * d * k, c.z + cz * d * k, c.hw);
    const b = this.bola;
    if (b.dono === c) this.empurraCarro(c, c.x + Math.sin(b.ang) * b.raio, c.z + Math.cos(b.ang) * b.raio, R * 0.98);
  }

  empurraCarro(c, x, z, r) {
    const p = this.contorno(x, z, r);
    if (!p) return;
    c.x += p.nx * p.d; c.z += p.nz * p.d;
    const vn = c.vx * p.nx + c.vz * p.nz;
    if (vn < 0) {
      c.vx -= 1.2 * vn * p.nx; c.vz -= 1.2 * vn * p.nz;
      c.vx *= 0.995; c.vz *= 0.995;
      if (vn < -7) this.avisa('parede', { x: x - p.nx * r, y: 0.8, z: z - p.nz * r, forca: -vn, carro: c, nx: p.nx, nz: p.nz });
    }
  }

  /** Parede no plano (x, z) para um círculo de raio r. Devolve a normal e quanto entrou, ou null. */
  contorno(x, z, r) {
    const s = this._c || (this._c = { nx: 0, nz: 0, d: 0 });
    const { W, L, rc } = this, ax = Math.abs(x), az = Math.abs(z), sx = x < 0 ? -1 : 1, sz = z < 0 ? -1 : 1;
    if (az > L) {                                              // dentro do gol
      const px = ax - (gw - r), pz = az - (L + gd - r);
      if (px <= 0 && pz <= 0) return null;
      if (px > pz) { s.nx = -sx; s.nz = 0; s.d = px; } else { s.nx = 0; s.nz = -sz; s.d = pz; }
      return s;
    }
    if (az > L - r && ax < gw + rp) {                          // na boca do gol só existe a trave
      const dx = x - sx * (gw + rp), dz = z - sz * L, d = Math.hypot(dx, dz) || 1e-6;
      if (d >= r + rp) return null;
      s.nx = dx / d; s.nz = dz / d; s.d = r + rp - d;
      return s;
    }
    const qx = ax - (W - rc), qz = az - (L - rc);
    if (qx > 0 && qz > 0) {                                    // canto arredondado
      const d = Math.hypot(qx, qz), p = d - (rc - r);
      if (p <= 0) return null;
      s.nx = -sx * qx / d; s.nz = -sz * qz / d; s.d = p;
      return s;
    }
    const px = ax - (W - r), pz = az - (L - r);
    if (px <= 0 && pz <= 0) return null;
    if (px > pz) { s.nx = -sx; s.nz = 0; s.d = px; } else { s.nx = 0; s.nz = -sz; s.d = pz; }
    return s;
  }

  /** Trombadas entre carros (cápsulas) e entre a bola dominada e os outros carros. */
  batidas() {
    const cs = this.carros, b = this.bola;
    for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) this.trombada(cs[i], cs[j]);
    const c = b.dono;
    if (!c) return;
    const bx = c.x + Math.sin(b.ang) * b.raio, bz = c.z + Math.cos(b.ang) * b.raio;
    for (const o of cs) {
      if (o === c || Math.abs(o.y - c.y) > 1.5) continue;
      const d = o.hl - o.hw, sx = Math.sin(o.h), cz = Math.cos(o.h);
      const t = limita((bx - o.x) * sx + (bz - o.z) * cz, -d, d);
      const dx = bx - (o.x + sx * t), dz = bz - (o.z + cz * t), dist = Math.hypot(dx, dz) || 1e-6;
      const p = R * 0.9 + o.hw - dist;
      if (p > 0) this.separa(o, c, dx / dist, dz / dist, p, 0.1);
    }
  }

  trombada(a, b) {
    if (Math.abs(a.y - b.y) > 1.6) return;
    const dx = b.x - a.x, dz = b.z - a.z;
    if (dx * dx + dz * dz > (a.hl + b.hl + 0.6) ** 2) return;
    // pontos mais próximos entre os dois eixos (cápsulas), refinando três vezes
    const da = a.hl - a.hw, db = b.hl - b.hw, asx = Math.sin(a.h), acz = Math.cos(a.h), bsx = Math.sin(b.h), bcz = Math.cos(b.h);
    let tb = 0, ta = 0;
    for (let k = 0; k < 3; k++) {
      ta = limita((b.x + bsx * tb - a.x) * asx + (b.z + bcz * tb - a.z) * acz, -da, da);
      tb = limita((a.x + asx * ta - b.x) * bsx + (a.z + acz * ta - b.z) * bcz, -db, db);
    }
    let nx = b.x + bsx * tb - a.x - asx * ta, nz = b.z + bcz * tb - a.z - acz * ta, d = Math.hypot(nx, nz);
    if (d < 1e-4) { nx = 1; nz = 0; d = 1; }
    const p = a.hw + b.hw - d;
    if (p <= 0) return;
    nx /= d; nz /= d;
    const forca = this.separa(a, b, nx, nz, p, 0.35);
    if (forca < 5) return;
    const pa = a.f.peso, pb = b.f.peso;
    const ga = forca * 2 * pb / (pa + pb), gb = forca * 2 * pa / (pa + pb);   // golpe sentido por cada um
    // gira um pouco quem leva a pancada fora do centro
    a.w += limita((acz * nx - asx * nz) * ta * ga * 0.05, -3, 3);
    b.w -= limita((bcz * nx - bsx * nz) * tb * gb * 0.05, -3, 3);
    this.avisa('trombada', { x: a.x + asx * ta + nx * a.hw, y: 0.9, z: a.z + acz * ta + nz * a.hw, forca, a, b, nx, nz });
    if (a.time !== b.time) { this.golpe(a, b, ga); this.golpe(b, a, gb); }
  }

  /** Tonteia quem leva pancada forte; se estava com a bola, ela escapa. */
  golpe(alvo, autor, g) {
    if (g < 15 || alvo.tonto > 0 || this.fase !== 'jogo') return;
    const frente = (alvo.x - autor.x) * Math.sin(autor.h) + (alvo.z - autor.z) * Math.cos(autor.h);
    if (frente < 0.8) return;                                  // só vale quem bate de frente
    alvo.tonto = limita((g - 11) * 0.05, 0.25, 0.8);
    alvo.carga = -1;
    if (this.bola.dono === alvo && alvo.protecao <= 0) {
      this.solta(alvo, autor);
      this.avisa('escapou', { carro: alvo, autor });
    }
  }

  separa(a, b, nx, nz, p, e) {
    const pa = a.f.peso, pb = b.f.peso, s = pa + pb;
    a.x -= nx * p * pb / s; a.z -= nz * p * pb / s;
    b.x += nx * p * pa / s; b.z += nz * p * pa / s;
    const vn = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
    if (vn >= 0) return 0;
    const j = -(1 + e) * vn;
    a.vx -= nx * j * pb / s; a.vz -= nz * j * pb / s;
    b.vx += nx * j * pa / s; b.vz += nz * j * pa / s;
    return -vn;
  }

  // ------------------------------------------------------------------ goleiros

  /** Acompanha a bola em cima da linha; quando vem chute, reage depois de um instante e mergulha. */
  moveGoleiro(g, dt) {
    const b = this.bola, s = -this.ladoAtaque(g.time), q = g.dif.goleiro, lim = gw - 1.1;
    let alvo = 0, vel = 4 + 3.5 * q, za = this.L - 1.1;
    if (g.tonto > 0) { g.tonto -= dt; g.vx = 0; g.mergulho = Math.min(1, g.mergulho + dt * 5); if (g.tonto <= 0) g.fase = 2; return; }
    if (this.fase === 'fim' || !b.viva) alvo = g.x;
    else {
      const dz = Math.abs(s * this.L - b.z), perto = limita(1 - dz / 30, 0, 1);
      alvo = b.x * (0.24 + 0.55 * perto * perto);
      za -= 1.8 * perto * (b.dono ? 1 : 0.3);
      const t = b.vz * s > 6 && !b.dono ? (s * this.L - 1.2 * s - b.z) / b.vz : -1;
      const x = b.x + b.vx * t * 0.95;
      if (t > 0 && t < 1.5 && Math.abs(x) < gw + 1) {
        if (!g.vendo) { g.vendo = true; g.espera = 0.4 - 0.24 * q + this.sorteio() * 0.14; g.erro = (this.sorteio() - 0.5) * (3.4 - 2.2 * q); }
        g.espera -= dt;
        if (g.espera <= 0) {
          alvo = x + g.erro; vel = 6 + 5 * q;
          const falta = alvo - g.x;
          if (g.fase === 0 && t < 0.5 && Math.abs(falta) > 1.3) { g.fase = 1; g.lado = falta < 0 ? -1 : 1; g.tempo = 0.75; this.avisa('mergulho', { goleiro: g }); }
        }
      } else g.vendo = false;
    }
    if (g.fase === 1) { g.tempo -= dt; g.mergulho = Math.min(1, g.mergulho + dt * 6); if (g.tempo <= 0) g.fase = 2; }
    else if (g.fase === 2) { g.mergulho = Math.max(0, g.mergulho - dt * 3); vel *= 0.35; if (g.mergulho === 0) g.fase = 0; }
    alvo = limita(alvo, -lim, lim);
    const v = limita((alvo - g.x) * 9, -vel, vel);
    g.vx += limita(v - g.vx, -70 * dt, 70 * dt);
    g.x = limita(g.x + g.vx * dt, -lim, lim);
    g.z += limita(s * za - g.z, -5 * dt, 5 * dt);
    if (this.fase !== 'jogo') return;
    // corpo no chão para os carros
    for (const c of this.carros) {
      if (Math.abs(c.z - g.z) > 5 || c.y > 1.5) continue;
      const d = c.hl - c.hw, sx = Math.sin(c.h), cz = Math.cos(c.h);
      const k = limita((g.x - c.x) * sx + (g.z - c.z) * cz, -d, d);
      let nx = c.x + sx * k - g.x, nz = c.z + cz * k - g.z; const n = Math.hypot(nx, nz) || 1e-6, p = c.hw + 0.95 - n;
      if (p <= 0) continue;
      nx /= n; nz /= n; c.x += nx * p; c.z += nz * p;
      const vn = c.vx * nx + c.vz * nz;
      if (vn >= 0) continue;
      c.vx -= 1.3 * vn * nx; c.vz -= 1.3 * vn * nz;
      if (-vn * c.f.peso > 20 && c.time !== g.time) this.derruba(g, c, nx, -vn);
    }
    if (g.tonto <= 0) this.defende(g);
  }

  derruba(g, c, nx, forca) {
    g.tonto = 1.2; g.fase = 0; g.lado = nx > 0 ? -1 : 1;
    this.avisa('derrubou', { goleiro: g, carro: c, x: g.x, z: g.z, forca });
  }

  /** Bola contra o corpo do goleiro: cápsula em pé que deita conforme ele mergulha. */
  defende(g) {
    const b = this.bola;
    if (!b.viva || Math.abs(b.z - g.z) > R + 1.6) return;
    const m = g.mergulho, x1 = g.x + g.lado * 2.1 * m, y1 = 2.7 - 1.5 * m, x0 = g.x, y0 = 0.9;
    const ux = x1 - x0, uy = y1 - y0, t = limita(((b.x - x0) * ux + (b.y - y0) * uy) / (ux * ux + uy * uy), 0, 1);
    let nx = b.x - x0 - ux * t, ny = b.y - y0 - uy * t, nz = b.z - g.z;
    const n = Math.hypot(nx, ny, nz) || 1e-6, raio = R + 0.85;
    if (n >= raio) return;
    const s = this.ladoAtaque(g.time), dono = b.dono, chute = b.ultimo && b.ultimo.time !== g.time;
    nx /= n; ny /= n; nz /= n;
    if (dono) {
      if (dono.time === g.time) return;                         // o próprio time conduz perto dele: não atrapalha
      // conduzindo a bola com embalo e peso, o carro atropela o goleiro; devagar, ele tira a bola
      const forca = -(dono.vx * nx + dono.vz * nz) * dono.f.peso;
      if (forca > 34) { this.derruba(g, dono, nx, forca); return; }
      this.solta(dono, null); dono.semPosse = 0.8; dono.tonto = 0.25;
    }
    const forte = !dono && Math.hypot(b.vx, b.vy, b.vz) > 41;    // bomba: passa pelas mãos dele
    b.x += nx * (raio - n); b.y = Math.max(R, b.y + ny * (raio - n)); b.z += nz * (raio - n);
    const vn = b.vx * nx + b.vy * ny + b.vz * nz;
    if (forte && vn < 0) {
      b.vx -= 0.5 * vn * nx; b.vy -= 0.5 * vn * ny; b.vz -= 0.35 * vn * nz;
      this.derruba(g, b.ultimo || this.times[1 - g.time][0], nx, 40);
      return;
    }
    if (vn < 0) { b.vx -= 1.45 * vn * nx; b.vy -= 1.45 * vn * ny; b.vz -= 1.45 * vn * nz; }
    // espalma para o campo e para o lado
    if (b.vz * s < 11) b.vz = s * (11 + this.sorteio() * 6);
    b.vx += (b.x > g.x ? 1 : -1) * (4 + this.sorteio() * 6); b.vy = Math.max(b.vy, 5 + this.sorteio() * 3);
    b.passador = null; b.perigo = -1; b.toque[g.time] = b.toque[g.time] || null;
    this.trajetoria.quando = -1;
    if (chute) { g.defesas++; this.avisa('defesa', { goleiro: g, x: b.x, y: b.y, z: b.z }); }
    b.ultimo = null;
  }

  // ------------------------------------------------------------------ botão de ação

  /** O que o botão grande faz agora: 'lancar', 'pedir' (companheiro com a bola) ou 'bote'. */
  acaoDe(c) {
    const d = this.bola.dono;
    if (d === c) return 'lancar';
    if (d && d.time === c.time) return 'pedir';
    return 'bote';
  }

  /** Bola solta ao alcance de um chute de primeira? */
  aoAlcance(c, folga) {
    const b = this.bola, dx = b.x - c.x, dz = b.z - c.z, d = Math.hypot(dx, dz);
    return b.viva && !b.dono && b.y < 3.2 && d < c.hl + R + folga && Math.abs(volta(Math.atan2(dx, dz) - c.h)) < 1.25;
  }

  botao(c, apertado, dt) {
    const novo = apertado && !c.apertou, soltou = !apertado && c.apertou, b = this.bola;
    c.apertou = apertado;
    if (this.fase !== 'jogo') { c.carga = -1; return; }
    if (b.dono === c) {
      if (apertado && c.tonto <= 0) c.carga = c.carga < 0 ? 0 : Math.min(1, c.carga + dt / 0.8);
      else if (soltou && c.carga >= 0) this.lanca(c, c.carga);
      else c.carga = -1;
      return;
    }
    c.carga = -1;
    if (!novo || c.tonto > 0) return;
    if (this.aoAlcance(c, 1.7) && c.semPosse <= 0) { this.domina(c); c.carga = 0; return; }
    if (b.dono && b.dono.time === c.time) { this.pedido[c.time] = 1.4; this.avisa('pediu', { carro: c }); return; }
    if (c.esperaBote > 0) return;
    // bote: arrancada curta na direção da bola, se ela estiver mais ou menos à frente
    const dif = volta(Math.atan2(b.x - c.x, b.z - c.z) - c.h);
    if (Math.abs(dif) < 0.7) c.h = volta(c.h + dif * 0.6);
    const vf = Math.max(0, c.vx * Math.sin(c.h) + c.vz * Math.cos(c.h));
    const v = Math.min(vf + 12, 43);
    c.vx = Math.sin(c.h) * v; c.vz = Math.cos(c.h) * v;
    c.bote = 0.3; c.esperaBote = c.f.recargaBote;
    this.avisa('bote', { carro: c });
  }

  // ------------------------------------------------------------------ bola

  /** Passo da bola solta. Também serve para prever o caminho (avisar = false). */
  voaBola(b, dt, avisar) {
    const e = this.est, k = 1 - 0.1 * dt;
    b.vy -= e.g * dt;
    b.vx *= k; b.vz *= k;
    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    if (b.y < R) {
      b.y = R;
      if (b.vy < 0) {
        if (avisar && b.vy < -5) this.avisa('quique', { x: b.x, z: b.z, forca: -b.vy });
        b.vy = -b.vy * e.quique;
        if (b.vy < 1.3) b.vy = 0;
        else { b.vx *= 0.985; b.vz *= 0.985; }
      }
    }
    if (b.y <= R + 0.02 && b.vy === 0) {                        // rolando: atrito
      const v = Math.hypot(b.vx, b.vz);
      if (v > 0) { const n = Math.max(0, v - (3 * e.atrito + e.atrito * v) * dt) / v; b.vx *= n; b.vz *= n; }
    }
    // paredes e gol
    const az = Math.abs(b.z), ax = Math.abs(b.x), sz = b.z < 0 ? -1 : 1, sx = b.x < 0 ? -1 : 1;
    if (az > this.L) {
      if (b.y > gh - R) { b.y = gh - R; if (b.vy > 0) b.vy *= -0.2; }
      if (ax > gw - R) { b.x = sx * (gw - R); if (b.vx * sx > 0) b.vx *= -0.2; }
      if (az > this.L + gd - R) { b.z = sz * (this.L + gd - R); if (b.vz * sz > 0) b.vz *= -0.15; }
      return;
    }
    if (az > this.L - R && ax < gw + rp) {
      if (b.y < gh + rp) {                                       // traves (cilindros em pé) e travessão (deitado)
        this.bateTrave(b, b.x - sx * (gw + rp), 0, b.z - sz * this.L, avisar);
        this.bateTrave(b, 0, b.y - gh - rp, b.z - sz * this.L, avisar);
        return;
      }
      const vn = b.vz * sz; b.z = sz * (this.L - R);             // por cima do travessão é parede
      if (vn > 0) { b.vz *= -0.74; if (avisar && vn > 5) this.avisa('parede', { x: b.x, y: b.y, z: sz * this.L, forca: vn, bola: true, nx: 0, nz: -sz }); }
      return;
    }
    const p = this.contorno(b.x, b.z, R);
    if (!p) return;
    b.x += p.nx * p.d; b.z += p.nz * p.d;
    const vn = b.vx * p.nx + b.vz * p.nz;
    if (vn < 0) {
      b.vx -= 1.74 * vn * p.nx; b.vz -= 1.74 * vn * p.nz;
      if (avisar && vn < -5) this.avisa('parede', { x: b.x - p.nx * R, y: b.y, z: b.z - p.nz * R, forca: -vn, bola: true, nx: p.nx, nz: p.nz });
    }
  }

  bateTrave(b, dx, dy, dz, avisar) {
    const d = Math.hypot(dx, dy, dz) || 1e-6, p = R + rp - d;
    if (p <= 0) return;
    const nx = dx / d, ny = dy / d, nz = dz / d, vn = b.vx * nx + b.vy * ny + b.vz * nz;
    b.x += nx * p; b.y = Math.max(R, b.y + ny * p); b.z += nz * p;
    if (vn < 0) {
      b.vx -= 1.75 * vn * nx; b.vy -= 1.75 * vn * ny; b.vz -= 1.75 * vn * nz;
      if (avisar && vn < -6) this.avisa('trave', { x: b.x, y: b.y, z: b.z, forca: -vn });
    }
  }

  /** Bola solta contra os carros: domina, desvia ou rebate. */
  toques(dt) {
    const b = this.bola;
    if (b.livre > 0) b.livre -= dt;
    this.vePerigo();
    if (this.fase !== 'jogo') return;
    if (b.divide > 0) b.divide -= dt; else if (this.dividida()) return;
    let melhor = null, md = 1e9;
    for (const c of this.carros) {
      const dx = b.x - c.x, dz = b.z - c.z, d2 = dx * dx + dz * dz;
      if (d2 > (c.hl + R + 2.5) ** 2) continue;
      const sx = Math.sin(c.h), cz = Math.cos(c.h), fr = dx * sx + dz * cz, la = -dx * cz + dz * sx, d = Math.sqrt(d2);
      const rel = Math.hypot(b.vx - c.vx, b.vz - c.vz), passe = b.passador && b.passador !== c && b.passador.time === c.time;
      if (c.semPosse <= 0 && c.tonto <= 0 && b.y < 2.5 + c.y && fr > 0 && Math.abs(la) < fr * 1.7
        && d < c.hl + R + c.f.ima + (passe ? 0.7 : 0) && rel < c.f.dominio * (passe ? 1.7 : 1) && d < md) { melhor = c; md = d; continue; }
      // contato com a lataria (caixa orientada)
      const qx = limita(la, -c.hw, c.hw), qz = limita(fr, -c.hl, c.hl), qy = limita(b.y, c.y + 0.25, c.y + c.hh * 2);
      let nl = la - qx, nf = fr - qz, ny = b.y - qy;
      let n = Math.hypot(nl, nf, ny);
      if (n >= R || n < 1e-5) continue;
      nl /= n; nf /= n; ny = Math.max(0, ny / n);
      const nx = -nl * cz + nf * sx, nz = nl * sx + nf * cz;
      const vn = (b.vx - c.vx) * nx + (b.vy - c.vy) * ny + (b.vz - c.vz) * nz;
      b.x += nx * (R - n); b.y += ny * (R - n); b.z += nz * (R - n);
      if (ny > 0.55) {                                                        // em cima do carro: escorrega pelo capô até a frente
        const f = (b.vx - c.vx) * sx + (b.vz - c.vz) * cz;
        if (f < 6) { b.vx += sx * (6 - f) * 0.3; b.vz += cz * (6 - f) * 0.3; }
      }
      if (vn < 0) {
        b.vx -= 1.5 * vn * nx; b.vy += -1.5 * vn * ny + Math.min(6, -vn * 0.14); b.vz -= 1.5 * vn * nz;
        c.vx += nx * vn * 0.12 / c.f.peso; c.vz += nz * vn * 0.12 / c.f.peso;
        const v = Math.hypot(b.vx, b.vz); if (v > 36) { b.vx *= 36 / v; b.vz *= 36 / v; }      // só o lançamento passa disso
        b.vy = Math.min(b.vy, this.vyMax);
        if (vn < -4) this.avisa('toque', { carro: c, x: b.x - nx * R, y: b.y, z: b.z - nz * R, forca: -vn });
        this.tocou(c);
      }
    }
    if (melhor) this.domina(melhor);
  }

  /** Dois rivais chegam juntos, de frente, na bola solta: ela espirra para cima e para o lado, com vantagem para quem vem com mais embalo. */
  dividida() {
    const b = this.bola, par = [null, null], pd = [1e9, 1e9];
    if (b.y > 2.6) return false;
    for (const c of this.carros) {
      if (c.tonto > 0) continue;
      const dx = b.x - c.x, dz = b.z - c.z, d = Math.hypot(dx, dz), fr = dx * Math.sin(c.h) + dz * Math.cos(c.h), la = -dx * Math.cos(c.h) + dz * Math.sin(c.h);
      if (d < c.hl + R + 1.5 && fr > 0 && Math.abs(la) < fr && d < pd[c.time]) { pd[c.time] = d; par[c.time] = c; }
    }
    const [a, c] = par;
    if (!a || !c) return false;
    const dx = c.x - a.x, dz = c.z - a.z, n = Math.hypot(dx, dz) || 1, ux = dx / n, uz = dz / n;
    const va = Math.max(0, a.vx * ux + a.vz * uz), vc = Math.max(0, -(c.vx * ux + c.vz * uz));
    if (va + vc < 14 || Math.sin(a.h) * Math.sin(c.h) + Math.cos(a.h) * Math.cos(c.h) > -0.2) return false;
    const sobra = limita((va * a.f.peso - vc * c.f.peso) / 38, -1, 1) * 11, lado = (this.sorteio() < 0.5 ? -1 : 1) * (9 + this.sorteio() * 8);
    this.tocou(sobra >= 0 ? a : c);
    b.toque[0] = a; b.toque[1] = c; b.passador = null; b.divide = 0.6;
    b.vx = ux * sobra - uz * lado; b.vz = uz * sobra + ux * lado; b.vy = this.vyMax * (0.42 + this.sorteio() * 0.2);
    a.semPosse = Math.max(a.semPosse, 0.3); c.semPosse = Math.max(c.semPosse, 0.3);
    this.avisa('dividida', { x: b.x, y: b.y, z: b.z, a, b: c, forca: va + vc });
    return true;
  }

  tocou(c) {
    const b = this.bola;
    if (b.perigo === c.time && b.ultimo && b.ultimo.time !== c.time) { c.defesas++; this.avisa('defesa', { carro: c }); }
    b.perigo = -1; b.ultimo = c; b.toque[c.time] = c;
    this.trajetoria.quando = -1;
  }

  domina(c) {
    const b = this.bola, antes = b.ultimo;
    if (b.passador && b.passador !== c && b.passador.time === c.time) { b.passador.passes++; this.avisa('passe', { de: b.passador, para: c }); }
    this.tocou(c);
    b.passador = null; b.dono = c; b.posse = 0;
    b.ang = Math.atan2(b.x - c.x, b.z - c.z); b.angV = c.w; b.raio = Math.hypot(b.x - c.x, b.z - c.z);
    c.protecao = antes && antes.time !== c.time ? 0.35 : 0.2; c.pressao = 0;
    this.avisa('dominou', { carro: c });
  }

  /** Bola dominada: presa por uma mola de ângulo à frente do carro, atrasa nas curvas. */
  conduz(dt) {
    const b = this.bola, c = b.dono, k = c.f.molaBola * (c.turbo ? 0.54 : 1);      // com turbo a bola demora mais a acompanhar
    b.posse += dt;
    b.angV += (k * k * volta(c.h - b.ang) - 2 * k * b.angV) * dt;
    b.ang = volta(b.ang + b.angV * dt);
    b.raio += (c.hl + R * 0.94 - b.raio) * Math.min(1, dt * 14);
    const x = c.x + Math.sin(b.ang) * b.raio, z = c.z + Math.cos(b.ang) * b.raio;
    b.vx = limita((x - b.x) / dt, -60, 60); b.vz = limita((z - b.z) / dt, -60, 60);
    b.x = x; b.z = z;
    b.vy -= this.est.g * dt; b.y += b.vy * dt;
    if (b.y < R) { b.y = R; b.vy = b.vy < -3 ? -b.vy * 0.35 : 0; }
    if (b.posse > 0.45 && Math.abs(volta(c.h - b.ang)) > c.f.folgaBola) {
      this.solta(c, null); this.avisa('escapou', { carro: c, autor: null });
    }
  }

  /** Larga a bola perto do carro, sem dono. */
  solta(c, autor) {
    const b = this.bola;
    b.dono = null; b.passador = null; c.carga = -1; c.pressao = 0; c.semPosse = autor ? 0.7 : 0.35;
    if (autor) {
      const a = Math.atan2(b.x - autor.x, b.z - autor.z) + (this.sorteio() - 0.5) * 1.2;
      const v = 9 + this.sorteio() * 6;
      b.vx = c.vx * 0.4 + Math.sin(a) * v; b.vz = c.vz * 0.4 + Math.cos(a) * v; b.vy = 4 + this.sorteio() * 3;
    } else { b.vx = c.vx + b.vx * 0.25; b.vz = c.vz + b.vz * 0.25; b.vy = 1.5; }
    b.vx = limita(b.vx, -40, 40); b.vz = limita(b.vz, -40, 40);
    this.trajetoria.quando = -1;
  }

  /** Rivais encostando na bola dominada acumulam pressão; cheia, é roubo. */
  disputa(dt) {
    const b = this.bola, c = b.dono;
    let ladrao = null, soma = 0;
    for (const o of this.carros) {
      if (o.time === c.time || o.tonto > 0 || o.semPosse > 0) continue;
      const sx = Math.sin(o.h), cz = Math.cos(o.h), d = o.hl - o.hw;
      const dx = b.x - o.x, dz = b.z - o.z, fr = dx * sx + dz * cz;
      if (fr < 0 || Math.abs(-dx * cz + dz * sx) > fr * 2.1) continue;      // só rouba com a frente
      const t = limita(fr, 0, d);
      const perto = Math.hypot(dx - sx * t, dz - cz * t) - o.hw - R;
      const alcance = o.f.alcance + (o.bote > 0 ? 0.55 : 0);
      if (perto > alcance) continue;
      let taxa = o.f.roubo * o.fatRoubo;
      if (o.bote > 0) taxa += o.f.bote;
      if (taxa * dt > soma) { soma = taxa * dt; ladrao = o; }
    }
    if (!ladrao || c.protecao > 0) { c.pressao = Math.max(0, c.pressao - 1.6 * dt); return; }
    c.pressao += soma / c.f.guarda;
    if (c.pressao < 1) return;
    c.semPosse = 0.75; c.pressao = 0; c.carga = -1; c.tonto = Math.max(c.tonto, 0.22);
    ladrao.roubos++;
    b.dono = null;
    this.avisa('roubo', { ladrao, vitima: c, x: b.x, y: b.y, z: b.z });
    this.domina(ladrao);
    ladrao.protecao = ladrao.f.fuga; ladrao.bote = 0;
  }

  // ------------------------------------------------------------------ lançamento

  /**
   * Para onde a bola vai se o carro lançar agora: rumo, velocidade e elevação.
   * Perto da direção do gol, o rumo é puxado para dentro da trave e a altura fica abaixo do travessão.
   */
  mira(c, carga) {
    const b = this.bola, s = this.ladoAtaque(c.time), saida = this._m || (this._m = { rumo: 0, v: 0, el: 0, noGol: false });
    const v = c.f.chute * (0.62 + 0.38 * carga);
    let rumo = c.cmd.mira == null ? c.h : c.h + limita(volta(c.cmd.mira - c.h), -0.45, 0.45);
    const dz = s * this.L - b.z, borda = gw - R - 0.35;
    const a1 = Math.atan2(-borda - b.x, dz), a2 = Math.atan2(borda - b.x, dz);
    let noGol = false;
    if (dz * s > 0.5) {
      const d1 = volta(rumo - a1), d2 = volta(rumo - a2);
      if (d1 * d2 <= 0 && Math.abs(d1) + Math.abs(d2) < Math.PI) noGol = true;   // já aponta para dentro
      else {
        const perto = Math.abs(d1) < Math.abs(d2) ? a1 : a2, ajuda = c.humano ? 0.36 : 0.12;
        if (Math.abs(volta(rumo - perto)) < ajuda) { rumo = perto; noGol = true; }
      }
    }
    let el = 0.07 + 0.26 * carga;
    if (noGol) {
      const dist = Math.abs(dz / Math.max(0.2, Math.abs(Math.cos(rumo))));
      while (el > 0.03 && this.alturaEm(v, el, dist) > gh - R - 0.7) el -= 0.03;
    } else if (this.est.g < 15) el *= 0.6;
    saida.rumo = volta(rumo); saida.v = v; saida.el = Math.max(0.02, el); saida.noGol = noGol;
    return saida;
  }

  /** Altura da bola depois de percorrer `dist` metros (com quiques). */
  alturaEm(v, el, dist) {
    const e = this.est;
    let y = this.bola.y, vy = v * Math.sin(el), vh = v * Math.cos(el), x = 0;
    for (let i = 0; i < 160 && x < dist; i++) {
      vy -= e.g * 0.025; y += vy * 0.025; x += vh * 0.025; vh *= 0.9975;
      if (y < R) { y = R; vy = -vy * e.quique; if (vy < 1.3) return R; }
    }
    return y;
  }

  lanca(c, carga) {
    const b = this.bola, m = this.mira(c, carga), h = Math.cos(m.el) * m.v;
    b.dono = null; c.carga = -1; c.semPosse = 0.4; c.pressao = 0;
    b.vx = Math.sin(m.rumo) * h; b.vz = Math.cos(m.rumo) * h; b.vy = Math.sin(m.el) * m.v;
    b.ultimo = c; b.toque[c.time] = c; b.passador = c;
    c.vx -= Math.sin(m.rumo) * 2.5; c.vz -= Math.cos(m.rumo) * 2.5;            // coice
    if (m.noGol) c.chutes++;
    this.trajetoria.quando = -1;
    this.avisa('lancou', { carro: c, carga, v: m.v, noGol: m.noGol });
  }

  /** Marca se a bola solta está indo para dentro de um gol (para "defesa" e último lance). */
  vePerigo() {
    const b = this.bola, v = Math.abs(b.vz);
    b.perigo = -1;
    const s = b.vz < 0 ? -1 : 1, naLinha = b.z * s > this.L - R;
    if (v < (naLinha ? 0.5 : 9)) return;
    const t = Math.max(0, (s * this.L - b.z) / b.vz);            // já em cima da linha: continua valendo
    if (t > 1.6) return;
    const x = b.x + b.vx * t * 0.94;
    if (Math.abs(x) < gw - 0.6) b.perigo = s < 0 ? 1 : 0;       // time que defende aquele gol
  }

  /** Posições previstas da bola a cada 0,1 s (até 3 s). Recalcula quando algo muda. */
  preve() {
    const tr = this.trajetoria;
    if (tr.quando >= 0 && this.relogio - tr.quando < 0.1) return tr;
    tr.quando = this.relogio;
    const b = this.bola, t = this._t || (this._t = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 });
    t.x = b.x; t.y = b.y; t.z = b.z; t.vx = b.vx; t.vy = b.vy; t.vz = b.vz;
    tr.n = 31;
    for (let i = 0; i < tr.n; i++) {
      tr.x[i] = t.x; tr.y[i] = t.y; tr.z[i] = t.z;
      for (let k = 0; k < 4; k++) this.voaBola(t, 0.025, false);
    }
    return tr;
  }

  giraBola(dt) {
    const b = this.bola, v = Math.hypot(b.vx, b.vz);
    if (!b.viva || v < 0.05) return;
    // rola em torno do eixo perpendicular ao movimento
    const a = v * dt / R * 0.5, s = Math.sin(a) / v, x = b.vz * s, z = -b.vx * s, w = Math.cos(a), q = b.q;
    const nx = w * q[0] + x * q[3] - z * q[1], ny = w * q[1] + z * q[0] - x * q[2];
    const nz = w * q[2] + x * q[1] + z * q[3], nw = w * q[3] - x * q[0] - z * q[2];
    const n = 1 / Math.hypot(nx, ny, nz, nw);
    q[0] = nx * n; q[1] = ny * n; q[2] = nz * n; q[3] = nw * n;
  }

  // ------------------------------------------------------------------ gol

  gol(time) {
    const b = this.bola;
    let autor = b.ultimo, contra = false;
    if (!autor || autor.time !== time) { contra = !!autor; autor = b.toque[time] || autor; }
    if (autor && autor.time === time) autor.gols++;
    this.placar[time]++;
    this.avisa('gol', { time, autor, contra, conduzindo: b.dono !== null, x: b.x, y: b.y, z: b.z, v: Math.hypot(b.vx, b.vz) });
    if (b.dono) { b.dono.carga = -1; b.dono = null; }
    b.viva = false; b.vx = b.vy = b.vz = 0;
    this.fase = 'gol'; this.tFase = 0;
    // a explosão joga os carros para longe
    for (const c of this.carros) {
      const dx = c.x - b.x, dz = c.z - b.z, d = Math.hypot(dx, dz) || 1;
      c.carga = -1; c.turbo = false;
      if (d > 26) continue;
      const f = (1 - d / 26) * 26;
      c.vx += dx / d * f; c.vz += dz / d * f; c.vy = 4 + f * 0.35; c.w += (this.sorteio() - 0.5) * 8; c.tonto = 0.9;
    }
    this.decidido = this.ouro && !this.livre;
  }

  /** Chamado pela tela quando a comemoração (e o replay) termina. */
  segue() {
    if (this.fase !== 'gol') return;
    if (this.livre || (!this.decidido && this.tempo > 0)) { this.saida(); return; }
    if (this.placar[0] !== this.placar[1]) { this.termina(); return; }
    this.ouro = true; this.avisa('ouro', {}); this.saida();      // empatou no último lance
  }
}
