// Um "jogador de verdade" simulado (reação lenta, direção simples) contra o computador, para calibrar a dificuldade.
//   node testes/pessoa.mjs [reação em segundos, padrão 0.30] [vezes] [nível das peças, 1 a 5]
//   node testes/pessoa.mjs copa [reação] [vezes] [nível das peças]     chance de passar em cada jogo da copa
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads'; import { cpus } from 'node:os';
import { Partida, PASSO, volta } from '../src/main/assets/js/sim.js'; import { pensa } from '../src/main/assets/js/ia.js'; import { CARROS, ESTADIOS, DIFICULDADES, COPA, carroCom, carroDe, estadioDe, difDe, reforcoDos, reforca } from '../src/main/assets/js/dados.js';

/** Vê o campo com atraso, vai reto na bola, leva até o gol e chuta de perto. Não prevê nem desvia. */
export function pessoa(p, c, m, reacao) {
  const b = p.bola, fila = m.fila ||= []; fila.push({ x: b.x, z: b.z, vx: b.vx, vz: b.vz, dono: b.dono, y: b.y }); const v = fila.length > reacao * 60 ? fila.shift() : fila[0], cmd = c.cmd, s = p.ladoAtaque(c.time), gz = s * p.L;
  cmd.chute = false; cmd.turbo = false; cmd.mira = null; let ax, az;
  if (b.dono === c) {
    m.t = (m.t || 0) + PASSO; const g = p.goleiros[1 - c.time]; if (!m.canto) m.canto = g.x > 0 ? -1 : 1; ax = m.canto * 3.4; az = gz + s * 2; const d = Math.hypot(ax - c.x, gz - c.z), dif = Math.abs(volta(Math.atan2(ax - c.x, az - c.z) - c.h));
    if (d < 24 && dif < 0.35 && m.t > reacao) { m.seg = (m.seg || 0) + PASSO; cmd.chute = m.seg < 0.28; cmd.mira = Math.atan2(ax - b.x, gz - b.z); } else m.seg = 0; cmd.turbo = c.tanque > 0.3 && dif < 0.4 && d > 26;
  } else {
    m.t = 0; m.seg = 0; m.canto = 0; const d = Math.hypot(v.x - c.x, v.z - c.z), t = Math.min(0.7, d / 40); ax = v.x + v.vx * t; az = v.z + v.vz * t; const dif = Math.abs(volta(Math.atan2(ax - c.x, az - c.z) - c.h));
    if (v.dono && v.dono.time === c.time) { ax = v.x > 0 ? -14 : 14; az = v.z + s * 12; } cmd.turbo = c.tanque > 0.4 && d > 14 && dif < 0.4;
    if (v.dono && v.dono.time !== c.time && d < 6.5 && dif < 0.4 && c.esperaBote <= 0) { m.b = (m.b || 0) + PASSO; if (m.b > reacao * 0.6) { cmd.chute = !c.apertou; m.b = 0; } } else m.b = 0;
  }
  const dx = ax - c.x, dz = az - c.z, n = Math.hypot(dx, dz) || 1, dif = Math.abs(volta(Math.atan2(dx, dz) - c.h)), f = n < 9 && dif > 1 ? 0.45 : 1; cmd.x = dx / n * f; cmd.z = dz / n * f;
}
function jogo({ est, n, dif, carro, semente, reacao, nivel = 1, etapa }) {
  const j = COPA[etapa], d = j ? j.dif[dif] : dif, pecas = Array(6).fill(nivel), b = reforcoDos(pecas, d), r = k => reforca(CARROS[(semente * 5 + k * 7) % 6], b);
  const p = new Partida({ estadio: j ? estadioDe(j.estadio) : ESTADIOS[est], tempo: 120, semente, difs: [difDe(Math.max(1, d)), difDe(d)], times: [Array.from({ length: n }, (_, k) => ({ modelo: k ? r(k) : carroCom(CARROS[carro].id, pecas), humano: !k })), Array.from({ length: n }, (_, k) => ({ modelo: j ? reforca(carroDe(j.rival), b) : r(k + 3) }))] }), m = {}, c = p.times[0][0];
  for (let i = 0; i < 25000 && p.fase !== 'fim'; i++) { pessoa(p, c, m, reacao); pensa(p, PASSO); p.passo(); p.eventos.length = 0; if (p.fase === 'gol' && p.tFase > 1) p.segue(); }
  return { dif, n, carro, etapa, a: p.placar[0], b: p.placar[1], meus: c.gols, ouro: p.ouro };
}
if (!isMainThread) { if (workerData.pessoa) parentPort.postMessage(workerData.pessoa.map(jogo)); }
else if (process.argv[1].endsWith('pessoa.mjs')) {
  const copa = process.argv[2] === 'copa', a = process.argv.slice(copa ? 3 : 2), reacao = +(a[0] || 0.3), vezes = +(a[1] || 40), nivel = +(a[2] || 1), T = [];
  for (const dif of [0, 1, 2]) if (copa) for (let etapa = 0; etapa < COPA.length; etapa++) for (let k = 0; k < vezes; k++) T.push({ n: 1, dif, etapa, carro: k % 6, semente: k * 97 + dif * 7 + etapa, reacao, nivel }); else for (const n of [1, 2, 3]) for (let k = 0; k < vezes; k++) T.push({ est: k % 5, n, dif, carro: k % 6, semente: k * 97 + dif * 7 + n, reacao, nivel });
  const N = cpus().length, R = (await Promise.all(Array.from({ length: N }, (_, i) => new Promise((ok, no) => new Worker(new URL(import.meta.url), { workerData: { pessoa: T.filter((_, k) => k % N === i) } }).on('message', ok).on('error', no))))).flat();
  console.log('por carro (todas as partidas): ' + CARROS.map((c, i) => { const l = R.filter(r => r.carro === i); return `${c.nome} ${Math.round(l.filter(r => r.a > r.b).length / l.length * 100)}%`; }).join('  '));
  const pct = l => Math.round(l.filter(r => r.a > r.b).length / l.length * 100); console.log(`reação ${reacao} s, peças no nível ${nivel}`);
  if (copa) for (const dif of [0, 1, 2]) console.log(DIFICULDADES[dif].nome.padEnd(8), COPA.map((j, i) => `${j.fase} ${pct(R.filter(r => r.dif === dif && r.etapa === i))}%`).join('   '));
  else for (const dif of [0, 1, 2]) console.log(DIFICULDADES[dif].nome.padEnd(8), [1, 2, 3].map(n => { const l = R.filter(r => r.dif === dif && r.n === n), md = f => (l.reduce((s, r) => s + f(r), 0) / l.length).toFixed(1); return `${n}x${n}: ganha ${Math.round(l.filter(r => r.a > r.b).length / l.length * 100)}% (${md(r => r.a)} a ${md(r => r.b)}, meus ${md(r => r.meus)})`; }).join('   '));
}
