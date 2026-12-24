// Joga partidas inteiras de computador contra computador, sem tela, e conta o que aconteceu.
import { Partida, PASSO } from '../src/main/assets/js/sim.js';
import { pensa } from '../src/main/assets/js/ia.js';
import { CARROS, DIFICULDADES } from '../src/main/assets/js/dados.js';

export function joga({ est, n = 1, difs = [1, 1], modelos, semente = 1, tempo = 120, max = 420 }) {
  const m = (t, k) => modelos ? modelos[t][k % modelos[t].length] : CARROS[(semente * 7 + t * 3 + k * 5) % CARROS.length];
  const p = new Partida({ estadio: est, tempo, semente, difs: difs.map(i => DIFICULDADES[i]), times: [0, 1].map(t => Array.from({ length: n }, (_, k) => ({ modelo: m(t, k) }))) });
  const cont = {}, soma = (k, v = 1) => { cont[k] = (cont[k] || 0) + v; }; let jogo = 0, solta = 0, fora = 0, parado = 0, maxParado = 0, cedo = 0;
  for (let i = 0; i < max * 60 && p.fase !== 'fim'; i++) {
    pensa(p, PASSO); p.passo();
    for (const e of p.eventos.splice(0)) { soma(e.tipo); if (e.tipo === 'gol') { soma(e.contra ? 'gol_contra' : e.conduzindo ? 'gol_conduz' : 'gol_chute'); if (p.desdeSaida < 4) cedo++; } }
    if (p.fase === 'gol' && p.tFase > 1) p.segue();
    if (p.fase === 'jogo') { jogo++; p.desdeSaida = p.tFase; if (!p.bola.dono) solta++; const v = Math.hypot(p.bola.vx, p.bola.vz); if (v < 0.5) maxParado = Math.max(maxParado, ++parado); else parado = 0; }
    for (const c of p.carros) { if (!Number.isFinite(c.x + c.y + c.z + c.vx + c.vz + c.h)) throw new Error('carro com número inválido'); if (Math.abs(c.x) > p.W + 0.6 || Math.abs(c.z) > p.L + 7) fora++; }
    const b = p.bola; if (!Number.isFinite(b.x + b.y + b.z + b.vx + b.vz)) throw new Error('bola com número inválido'); if (Math.abs(b.x) > p.W || Math.abs(b.z) > p.L + 7 || b.y < 0) fora++;
  }
  return { p, cont, min: jogo / 3600, solta: solta / Math.max(1, jogo), fora, parado: maxParado / 60, cedo };
}
