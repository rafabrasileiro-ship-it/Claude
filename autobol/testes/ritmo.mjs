// Regente dos quadros com celulares simulados: cada um gasta um tempo por ponto da tela, tem um processador e uma tela de 60, 90 ou 120 Hz.
import { Ritmo } from '../src/main/assets/js/ritmo.js';
const PONTOS = [1, 0.7225, 0.5184, 0.3844, 0.2809, 0.2025, 0.1444];              // parte dos pontos da tela em cada nível
let s = 5; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;

/** gpu: ms por quadro no nível 0; fixo: ms que não dependem do nível; cpu: ms de processador. */
function celular({ gpu, fixo = 1, cpu = 3, hz = 60, nivel = 1, seg = 60, livre = t => t % 30 > 24, esquenta = 0, faixa = [0, 6] }) {
  const r = new Ritmo({ pesos: PONTOS, nivel, melhor: faixa[0], pior: faixa[1] }), v = 1000 / hz; let agora = 0, fimGpu = 0, trocas = 0, antes = 0; const quadros = [], niveis = [[0, r.nivel]];
  for (let i = 0; i < 30; i++) r.tela(v / 1000);
  let voo = [];
  while (agora < seg * 1000) {
    const calor = 1 + esquenta * Math.min(1, agora / 30000), g = (fixo + gpu * PONTOS[r.nivel]) * calor * (0.94 + R() * 0.12), c = cpu * (0.9 + R() * 0.2) + (R() < 0.004 ? 20 : 0);   // de vez em quando um soluço
    fimGpu = Math.max(fimGpu, agora + c) + g; voo.push(fimGpu); let prox = Math.ceil((agora + c + 0.01) / v) * v; voo = voo.filter(f => f > prox); while (voo.length > 1) { prox += v; voo = voo.filter(f => f > prox); }
    const dt = prox - agora; agora = prox; quadros.push([agora, dt]); if (r.quadro(dt / 1000, livre(agora / 1000))) { trocas++; niveis.push([+(agora / 1000).toFixed(1), r.nivel]); fimGpu += 12; } antes = agora;
  }
  const fps = (a, b) => { const q = quadros.filter(k => k[0] >= a * 1000 && k[0] < b * 1000); return q.length / q.reduce((x, k) => x + k[1], 0) * 1000; };
  let ruim = 0; for (let t = 0; t < seg; t++) if (fps(t, t + 1) < 57) ruim = t + 1;
  return { nivel: r.nivel, trocas, inicio: fps(3, 10), fim: fps(seg - 20, seg), hz: r.hz, ruim, niveis };
}
let mal = 0; const confere = (nome, ok, d) => { if (!ok) mal++; console.log(`${ok ? 'ok ' : 'NÃO'} ${nome.padEnd(46)} nível ${d.nivel}  início ${d.inicio.toFixed(1)}  fim ${d.fim.toFixed(1)} fps  trocas ${d.trocas}  tela ${d.hz} Hz${ok ? '' : '  ' + JSON.stringify(d.niveis)}`); };
let d;
d = celular({ gpu: 6 }); confere('60 Hz, placa com folga: imagem máxima', d.nivel === 0 && d.fim > 59.5 && d.trocas <= 2, d);
d = celular({ gpu: 14 }); confere('60 Hz, placa no ponto', d.nivel === 0 && d.fim > 59.3 && d.trocas <= 3, d);
for (const gpu of [18, 24, 32, 45, 60, 80]) { d = celular({ gpu }); confere(`60 Hz, imagem cheia levaria ${gpu} ms`, d.fim > 59 && d.inicio > 57.5 && d.trocas <= 8, d); }
d = celular({ gpu: 200 }); confere('60 Hz, placa fraca demais: fica no mais leve', d.nivel === 6 && d.trocas <= 4, d);
d = celular({ gpu: 6, hz: 120 }); confere('120 Hz, placa com folga', d.fim > 118 && d.nivel === 0 && d.hz === 120, d);
d = celular({ gpu: 11, hz: 120 }); confere('120 Hz, precisa baixar um pouco', d.fim > 116 && d.nivel <= 3 && d.nivel > 0, d);
d = celular({ gpu: 24, hz: 120 }); confere('120 Hz, placa média: passa de 60 sem borrar', d.fim > 75 && d.nivel <= 3, d);
d = celular({ gpu: 45, hz: 120 }); confere('120 Hz, placa fraca: segura os 60', d.fim > 59, d);
d = celular({ gpu: 9, hz: 90 }); confere('90 Hz', d.fim > 88 && d.hz === 90, d);
d = celular({ gpu: 6, hz: 120, cpu: 12 }); confere('120 Hz, processador lento: devolve a imagem', d.nivel <= 1 && d.fim > 59.5, d);
d = celular({ gpu: 15, esquenta: 0.6, seg: 90 }); confere('60 Hz, aparelho esquentando', d.fim > 59, d);
d = celular({ gpu: 24, faixa: [0, 3], nivel: 0 }); confere('60 Hz, opção Bonita também cuida dos 60', d.fim > 59 && d.nivel <= 3, d);
d = celular({ gpu: 6, livre: () => false }); confere('durante o lance nunca experimenta subir', d.nivel === 1 && d.trocas === 0, d);
console.log(mal ? `${mal} problemas` : 'tudo certo'); process.exit(mal ? 1 : 0);
