// Inteligência dos carros do computador: decide a cada fração de segundo, dirige a cada passo.
//
// Papéis em cada time: 'principal' vai na bola (ou está com ela); 'apoio' abre para receber ou fecha o meio;
// 'goleiro' (só no 3 x 3) fica entre a bola e o gol.

import { limita, volta } from './sim.js';
import { GOL, BOLA_R as R } from './dados.js';

const { gw } = GOL;
const alvoBase = { x: 0, z: 0, t: 0 };

/** Tempo aproximado para o carro chegar a um ponto. */
function chegada(c, x, z) {
  const dx = x - c.x, dz = z - c.z, v = c.f.vmax * c.fatVel;
  const dif = Math.abs(volta(Math.atan2(dx, dz) - c.h));
  return Math.max(0, Math.hypot(dx, dz) - c.hl - R) / v + dif * 0.2 + Math.max(0, c.tonto) + Math.max(0, v * 0.7 - c.vf) / c.f.acel * 0.3;
}

/** Primeiro ponto do caminho da bola a que o carro chega a tempo. */
function intercepta(p, c, saida = alvoBase) {
  const b = p.bola;
  if (b.dono) {
    // com dono: supõe que ele segue meio reto, meio na direção do gol
    const o = b.dono, s = p.ladoAtaque(o.time), gx = limita(o.x, -5, 5), gz = s * p.L;
    let dx = gx - b.x, dz = gz - b.z; const n = Math.hypot(dx, dz) || 1;
    dx = dx / n + Math.sin(o.h) * 0.8; dz = dz / n + Math.cos(o.h) * 0.8;
    const m = Math.hypot(dx, dz) || 1, v = Math.max(8, Math.abs(o.vf)) / m;
    for (let t = 0; t <= 3; t += 0.15) {
      const x = limita(b.x + dx * v * t, -p.W + 2, p.W - 2), z = limita(b.z + dz * v * t, -p.L + 1, p.L - 1);
      if (chegada(c, x, z) <= t + 0.05) { saida.x = x; saida.z = z; saida.t = t; return saida; }
    }
    saida.x = b.x + dx * v * 1.2; saida.z = b.z + dz * v * 1.2; saida.t = 9;
    return saida;
  }
  const tr = p.preve();
  for (let i = 0; i < tr.n; i++) {
    if (tr.y[i] > 3) continue;
    if (chegada(c, tr.x[i], tr.z[i]) <= i * 0.1) { saida.x = tr.x[i]; saida.z = tr.z[i]; saida.t = i * 0.1; return saida; }
  }
  const u = tr.n - 1;
  saida.x = tr.x[u]; saida.z = tr.z[u]; saida.t = chegada(c, saida.x, saida.z);
  return saida;
}

/** Distribui os papéis do time. */
function papeis(p, time) {
  const cs = p.times[time], b = p.bola, i = { x: 0, z: 0, t: 0 };
  let melhor = null, mt = 1e9;
  for (const c of cs) {
    let t = b.dono === c ? -5 : intercepta(p, c, i).t;
    if (c.humano) t -= 0.55;                               // o jogador tem preferência na bola
    if (c.ia && c.ia.papel === 'principal') t -= 0.25;     // evita troca-troca
    if (t < mt) { mt = t; melhor = c; }
  }
  if (b.dono && b.dono.time === time) melhor = b.dono;
  const s = -p.ladoAtaque(time);
  let ultimo = null, uz = -1e9;
  if (cs.length > 2) for (const c of cs) if (c !== melhor && !c.humano && c.z * s > uz) { uz = c.z * s; ultimo = c; }
  for (const c of cs) if (c.ia) c.ia.papel = c === melhor ? 'principal' : c === ultimo ? 'goleiro' : 'apoio';
}

/** Menor distância lateral dos rivais até o segmento bola → alvo (quem está atrás não conta). */
function caminhoLivre(p, time, x0, z0, x1, z1) {
  let dx = x1 - x0, dz = z1 - z0; const n = Math.hypot(dx, dz) || 1; dx /= n; dz /= n;
  let menor = 20;
  for (const o of p.times[1 - time]) {
    const ox = o.x + o.vx * 0.2 - x0, oz = o.z + o.vz * 0.2 - z0, a = ox * dx + oz * dz;
    if (a < 1 || a > n + 2) continue;
    menor = Math.min(menor, Math.abs(ox * dz - oz * dx));
  }
  return menor;
}

function vai(c, x, z, forca = 1) {
  const dx = x - c.x, dz = z - c.z, n = Math.hypot(dx, dz) || 1;
  c._alvo = n;
  c.cmd.x = dx / n * forca; c.cmd.z = dz / n * forca;
}
function rumo(c, a, forca = 1) { c.cmd.x = Math.sin(a) * forca; c.cmd.z = Math.cos(a) * forca; }

/** Rival mais perto da bola. */
function pressao(p, c) {
  const b = p.bola; let m = 1e9;
  for (const o of p.times[1 - c.time]) if (o.tonto <= 0) m = Math.min(m, Math.hypot(o.x + o.vx * 0.15 - b.x, o.z + o.vz * 0.15 - b.z) - o.hl);
  return m;
}

function decideComBola(p, c, ia, d) {
  const b = p.bola, s = p.ladoAtaque(c.time), gz = s * p.L, aperto = pressao(p, c);
  const dist = Math.hypot(b.x, gz - b.z), alcance = (c.f.chute - 14) * 1.15 * (p.est.g < 15 ? 1.25 : 1);
  ia.modo = 'conduz'; ia.turbo = false;

  // melhor canto do gol: livre de carros, fácil de virar e longe do alcance do goleiro
  let nota = -9, tx = 0, livre = 0, sobra = 0;
  const g = p.goleiros[1 - c.time], tVoo = Math.max(0, gz - b.z > 0 ? gz - b.z : b.z - gz) / (c.f.chute * 0.75);
  const pega = g.tonto > 0.3 ? 0 : 3.6 + Math.max(0, tVoo - 0.4 + 0.24 * g.dif.goleiro) * (6 + 5 * g.dif.goleiro);
  const canto = (gw - R - 0.5) * (0.35 + 0.65 * d.visao);          // só os melhores acertam o cantinho
  for (const x of [-canto, 0, canto]) {
    const a = Math.atan2(x - b.x, gz - b.z), desvio = Math.abs(volta(a - c.h)), l = Math.min(8, caminhoLivre(p, c.time, b.x, b.z, x, gz));
    const m = Math.abs(x - g.x) - pega, n = l * 0.2 - desvio * 1.2 + limita(m, -4, 2.5) * 0.28 * d.visao;
    if (n > nota) { nota = n; tx = x; livre = l; sobra = m; }
  }
  const frente = (gz - b.z) * s, ang = Math.atan2(tx - b.x, gz - b.z), desvio = Math.abs(volta(ang - c.h));
  const abertura = Math.abs(Math.atan2(gw - b.x, frente) - Math.atan2(-gw - b.x, frente));   // quanto do gol se vê
  if (frente > 2 && dist < alcance && desvio < 0.9 && livre > 2.4 && abertura > 0.16) {
    // de longe só arrisca quem chuta forte; perto do gol, quem está embalado prefere entrar com a bola
    const longe = limita((dist - 16) / 18, 0, 1), embalo = dist < 20 && aperto > 4 ? limita(c.vf * c.f.peso / 34, 0, 1) : 0;
    const vontade = (0.30 + limita(sobra, -4, 2) * 0.13 * d.visao + (aperto < 5 ? 0.30 : 0)) * (0.45 + 0.09 * c.modelo.chute) * (1 - 0.72 * longe * (1.35 - 0.1 * c.modelo.chute)) * (1 - 0.6 * embalo);
    if (p.sorteio() < vontade) {
      ia.modo = 'chute'; ia.tx = tx + (p.sorteio() - 0.5) * 1.2;
      ia.erro = (p.sorteio() + p.sorteio() - 1) * d.erro;
      ia.cargaAlvo = limita((dist - 8) / 26 + (p.sorteio() - 0.3) * 0.3, 0.02, aperto < 6 ? 0.4 : 1);
      ia.prazo = 1.3;
      return;
    }
  }
  // passe: pedido do jogador, ou companheiro mais adiantado e livre quando aperta
  const pediu = p.pedido[c.time] > 0;
  if (pediu || aperto < 5.5) {
    let para = null, pn = pediu ? -50 : 0.8;
    for (const o of p.times[c.time]) {
      if (o === c || o.tonto > 0) continue;
      const dx = o.x - b.x, dz = o.z - b.z, dd = Math.hypot(dx, dz);
      if (dd < 9 || dd > 48) continue;
      const l = Math.min(6, caminhoLivre(p, c.time, b.x, b.z, o.x, o.z));
      const n = dz * s / 18 + l * 0.35 - Math.abs(volta(Math.atan2(dx, dz) - c.h)) * 0.7 + (o.humano ? (pediu ? 20 : 0.5) : 0) - (l < 2 ? 2 : 0);
      if (n > pn) { pn = n; para = o; }
    }
    if (para && (pediu || p.sorteio() < 0.6)) { ia.modo = 'passe'; ia.para = para; ia.prazo = 1.1; return; }
  }
  // conduzir: testa rumos em volta da direção do gol e foge dos rivais
  if (frente > 20) ia.canto = 0;
  else if (!ia.canto) ia.canto = g.x > c.x * 0.3 ? -1 : 1;
  const bx = ia.canto ? ia.canto * (gw - 2.6) : limita(c.x, -gw + 3, gw - 3), fora = Math.abs(c.x) > gw - 1 && frente < 14;
  const base = Math.atan2(bx - c.x, (fora ? gz - s * 9 : gz + s * 3) - c.z);
  let melhor = -99, ameaca0 = 0;
  for (const o of [0, 0.32, -0.32, 0.65, -0.65, 1, -1, 1.45, -1.45]) {
    const a = base + o, dx = Math.sin(a), dz = Math.cos(a);
    let am = 0;
    for (const r of p.times[1 - c.time]) {
      if (r.tonto > 0.2) continue;
      const ox = r.x + r.vx * 0.35 - c.x, oz = r.z + r.vz * 0.35 - c.z, al = ox * dx + oz * dz, la = Math.abs(ox * dz - oz * dx);
      if (al > -1 && al < 22) am += Math.max(0, 1 - la / 5) * (1 - al / 26) * 1.7;
    }
    const px = c.x + dx * 11, pz = c.z + dz * 11;
    const parede = (Math.abs(px) > p.W - 3 ? 0.7 : 0) + (Math.abs(pz) > p.L - 2 && Math.abs(px) > gw - 1 ? 0.8 : 0);
    const n = Math.cos(o) * 1.25 - am * d.visao - parede - Math.abs(volta(a - c.h)) * 0.16 + (o === ia.ultimoDesvio ? 0.12 : 0);
    if (n > melhor) { melhor = n; ia.rumo = a; ia.ultimoDesvio = o; ameaca0 = am; }
  }
  ia.turbo = c.tanque > 0.15 && ameaca0 < 0.5 && Math.abs(volta(ia.rumo - c.h)) < 0.5 && (ia.turboLigado || p.sorteio() < d.turbo * (aperto < 9 || frente < 18 ? 0.8 : 0.35));
}

function decideSemBola(p, c, ia, d) {
  const b = p.bola, meu = -p.ladoAtaque(c.time), gz = meu * p.L, dono = b.dono, nosso = dono && dono.time === c.time;
  ia.turbo = false; ia.bote = false;
  const perigo = b.perigo === c.time;
  if (ia.papel === 'principal' || (perigo && !dono)) {
    const i = intercepta(p, c);
    ia.modo = 'busca'; ia.ax = i.x; ia.az = i.z; ia.tAlvo = i.t;
    if (dono && i.t > 2.2) {                                 // não alcança: corre para fechar o gol
      ia.ax = b.x * 0.35; ia.az = gz - meu * 7;
    }
    const dist = Math.hypot(ia.ax - c.x, ia.az - c.z);
    ia.turbo = dist > 11 && c.tanque > 0.2 && Math.abs(volta(Math.atan2(ia.ax - c.x, ia.az - c.z) - c.h)) < 0.6
      && (ia.turboLigado || p.sorteio() < d.turbo * (p.tFase < 1.6 ? d.saida : dono || perigo ? 0.8 : 0.4));
    ia.bote = dono && !nosso && p.sorteio() < d.bote;
    return;
  }
  if (c.tanque < 0.35 && !perigo) {                          // sem urgência: passa numa pastilha de turbo perto
    for (const q of p.pastilhas) {
      if (q.espera > 0 || Math.hypot(q.x - c.x, q.z - c.z) > 17) continue;
      ia.modo = 'busca'; ia.ax = q.x; ia.az = q.z; return;
    }
  }
  ia.modo = 'posicao';
  if (ia.papel === 'goleiro') {
    const perto = limita(1 - Math.abs(b.z - gz) / 60, 0, 1);
    ia.ax = limita(b.x * (0.22 + 0.2 * perto), -gw + 1.5, gw - 1.5); ia.az = gz - meu * (nosso ? 22 : 7 + 5 * (1 - perto));
    return;
  }
  if (nosso) {                                               // abre do lado oposto, um pouco à frente
    const lado = dono.x > 2 ? -1 : dono.x < -2 ? 1 : c.x >= 0 ? 1 : -1;
    ia.ax = lado * p.W * 0.45; ia.az = limita(dono.z - meu * 13, -p.L + 9, p.L - 9);
  } else {                                                   // fecha entre a bola e o gol
    ia.ax = b.x * 0.55; ia.az = b.z + (gz - b.z) * 0.45;
  }
}

function dirige(p, c, ia, dt) {
  const b = p.bola, cmd = c.cmd;
  // turbo sem pisca-pisca: ligado dura um pouco, desligado espera para voltar
  ia.tTurbo -= dt; if (ia.turbo !== ia.turboLigado && ia.tTurbo <= 0) { ia.turboLigado = ia.turbo; ia.tTurbo = ia.turbo ? 0.5 : 0.7; }
  cmd.turbo = ia.turboLigado; cmd.chute = false; cmd.mira = null;
  // preso dentro do gol: sai pela boca primeiro
  if (Math.abs(c.z) > p.L - 1.5 && Math.abs(c.x) < gw + 0.5 && b.dono !== c) {
    const s = Math.sign(c.z);
    if (Math.abs(c.z) > p.L + 0.5) { vai(c, limita(c.x, -gw + 2.6, gw - 2.6), s * (p.L - 7)); cmd.turbo = false; return; }
  }
  if (b.dono === c) {
    const s = p.ladoAtaque(c.time), meuGol = (c.z * -s - (p.L - 10));
    if (meuGol > 0 && Math.cos(c.h) * -s > 0.1 && Math.abs(c.x) < gw + 5) {   // de cara para o próprio gol: vira pelo lado
      cmd.x = c.x >= 0 ? 1 : -1; cmd.z = s * 0.25; cmd.turbo = false; return;
    }
    if (ia.modo === 'chute') {
      ia.prazo -= dt;
      const a = Math.atan2(ia.tx - b.x, s * p.L - b.z), dif = Math.abs(volta(a - c.h));
      rumo(c, a); cmd.turbo = false;
      cmd.mira = a + ia.erro; cmd.chute = c.carga < ia.cargaAlvo || dif > 0.4;
      if (c.carga < 0) cmd.chute = true;
      if (ia.prazo < 0) { ia.modo = 'conduz'; ia.rumo = a; ia.espera = 0; }
      return;
    }
    if (ia.modo === 'passe') {
      ia.prazo -= dt;
      const o = ia.para, dd = Math.hypot(o.x - b.x, o.z - b.z), t = dd / (c.f.chute * 0.66);
      const a = Math.atan2(o.x + o.vx * t * 0.8 - b.x, o.z + o.vz * t * 0.8 - b.z), dif = Math.abs(volta(a - c.h));
      rumo(c, a); cmd.turbo = false; cmd.mira = a;
      cmd.chute = dif > 0.38 ? c.carga >= 0 : c.carga < 0;   // de frente: aperta num passo e solta no outro
      if (ia.prazo < 0) { ia.modo = 'conduz'; ia.rumo = a; ia.espera = 0; }
      return;
    }
    rumo(c, ia.modo === 'conduz' ? ia.rumo : Math.atan2(-c.x, s * p.L - c.z));
    return;
  }
  if (ia.modo === 'posicao') {
    const d = Math.hypot(ia.ax - c.x, ia.az - c.z);
    if (d < 2.5) { vai(c, b.x, b.z, 0.09); cmd.turbo = false; } else vai(c, ia.ax, ia.az, Math.min(1, d / 9));
    return;
  }
  // busca: no fim da corrida, mira na própria bola
  const db = Math.hypot(b.x - c.x, b.z - c.z);
  if (db < 9 && b.viva) {
    const t = Math.min(0.35, db / 45), o = b.dono;
    vai(c, b.x + (o ? o.vx : b.vx) * t, b.z + (o ? o.vz : b.vz) * t);
    if (ia.bote && o && o.time !== c.time && c.esperaBote <= 0 && db < 7.5 && o.protecao <= 0
      && Math.abs(volta(Math.atan2(b.x + o.vx * 0.12 - c.x, b.z + o.vz * 0.12 - c.z) - c.h)) < 0.3) { cmd.chute = !c.apertou; ia.bote = false; }
  } else vai(c, ia.ax, ia.az, ia.tAlvo > 0.3 ? limita(Math.hypot(ia.ax - c.x, ia.az - c.z) / (ia.tAlvo * c.f.vmax * 0.75), 0.35, 1) : 1);
  naoOrbita(c);
}

/** Alvo dentro do círculo de curva: sem frear, o carro ficaria girando em volta dele para sempre. */
function naoOrbita(c) {
  const b = c._alvo, dif = volta(Math.atan2(c.cmd.x, c.cmd.z) - c.h), sd = Math.abs(Math.sin(dif));
  if (Math.abs(dif) < 0.45 || !b) return;
  const raio = Math.max(5, Math.hypot(c.vx, c.vz)) / c.f.giro;
  if (b < 2.3 * raio * sd + 1.5) { c.cmd.x *= 0.22; c.cmd.z *= 0.22; c.cmd.turbo = false; }
}

/** Um passo de raciocínio para todos os carros do computador. */
export function pensa(p, dt) {
  for (const c of p.carros) if (!c.humano && !c.ia) {
    c.ia = { papel: 'apoio', modo: 'busca', espera: 0, ax: 0, az: 0, tAlvo: 0, turbo: false, bote: false, rumo: 0, tx: 0, erro: 0, cargaAlvo: 0, prazo: 0, para: null, ultimoDesvio: 0, canto: 0, turboLigado: false, tTurbo: 0 };
  }
  if (!p._papel || p.relogio >= p._papel || p.bola.dono !== p._dono) {
    p._papel = p.relogio + 0.2; p._dono = p.bola.dono;
    papeis(p, 0); papeis(p, 1);
  }
  for (const c of p.carros) {
    if (c.humano) continue;
    const ia = c.ia, d = c.dif;
    ia.espera -= dt;
    const mudou = (p.bola.dono === c) !== ia.tinha;
    if (mudou) { ia.tinha = p.bola.dono === c; ia.espera = Math.min(ia.espera, d.reacao * 0.5); if (ia.tinha) ia.modo = 'conduz', ia.rumo = c.h; else if (ia.modo !== 'posicao') ia.modo = 'busca'; }
    if (ia.espera <= 0) {
      ia.espera = d.reacao * (0.6 + 0.8 * p.sorteio());
      if (p.bola.dono === c) { if (ia.modo !== 'chute' && ia.modo !== 'passe') decideComBola(p, c, ia, d); } else decideSemBola(p, c, ia, d);
    }
    dirige(p, c, ia, dt);
  }
}
