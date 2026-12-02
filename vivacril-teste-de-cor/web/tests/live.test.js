import test from 'node:test';
import assert from 'node:assert/strict';
import { LiveSegmentation } from '../src/core/live.js';
import { GRID, NUM_CLASSES, CLASS } from '../src/core/surfaces.js';
import { apply, identity } from '../src/core/transform.js';
import { makeScene, render, pose } from './helpers/scene.js';
import { SW, SH, FPS, probsFrom, wallAt, wallProbs, trackRun, replayTracker } from './helpers/sim.js';

const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg || ''} esperado ${b}±${eps}, veio ${a}`);

/** Roda a câmera tremendo com o controlador real (LiveSegmentation); a segmentação chega `latencyFrames` quadros depois. */
function simulate({ compensate, amp = 1, latencyFrames = 5, seconds = 4, N = 96, setup = null }) {
  const { Ts, frames, results } = trackRun(amp, seconds);
  const live = new LiveSegmentation({ size: N });
  live.tracker = replayTracker(results, { compensate });
  if (setup) setup(live);
  let inflight = null, inter = 0, leak = 0, miss = 0, wallPx = 0, nonPx = 0, eroded = 0;
  for (let i = 0; i < Ts.length; i++) {
    live.onFrame(frames[i], SW, SH);
    if (inflight && live.frameId - inflight.frame >= latencyFrames) { live.onProbs(inflight.frame, inflight.probs); inflight = null; }
    if (!inflight) inflight = { frame: live.begin(), probs: wallProbs(Ts[i]) };
    if (i < 30 || !live.pipe.hasState) continue;
    const m = live.render();
    eroded += live.erodeRadius();
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const [U, V] = apply(Ts[i], (x + 0.5) / N, (y + 0.5) / N);
      const gt = wallAt(U, V), pr = m[y * N + x] > 127 ? 1 : 0;
      if (gt) { wallPx++; if (!pr) miss++; } else { nonPx++; if (pr) leak++; }
      inter += gt && pr ? 1 : 0;
    }
  }
  return { iou: inter / (wallPx + leak), leak: leak / nonPx, miss: miss / wallPx, eroded };
}

test('tremor + atraso de 150 ms: a máscara compensada fica colada na parede; a antiga escorrega', () => {
  const old = simulate({ compensate: false });
  const neu = simulate({ compensate: true });
  console.log('  [sim 1x/150ms] sem rastreio:', JSON.stringify(old), ' compensada:', JSON.stringify(neu));
  assert.ok(neu.iou > 0.9, `IoU compensado ${neu.iou.toFixed(3)}`);
  assert.ok(neu.iou > old.iou + 0.15, `ganho de IoU ${(neu.iou - old.iou).toFixed(3)}`);
  assert.ok(neu.leak < old.leak * 0.25, `vazamento ${neu.leak.toFixed(4)} vs ${old.leak.toFixed(4)}`);
  assert.equal(neu.eroded, 0, 'rastreio saudável não precisa de margem extra');
});

test('tremor forte (2x) e atraso de 300 ms continuam bem melhores que sem rastreio', () => {
  const old = simulate({ compensate: false, amp: 2, latencyFrames: 9 });
  const neu = simulate({ compensate: true, amp: 2, latencyFrames: 9 });
  console.log('  [sim 2x/300ms] sem rastreio:', JSON.stringify(old), ' compensada:', JSON.stringify(neu));
  assert.ok(neu.iou > 0.85, `IoU ${neu.iou.toFixed(3)}`);
  assert.ok(neu.iou > old.iou + 0.3);
  assert.ok(neu.leak < 0.01);
});

test('pipeline completo com o rastreador real (sem replay): 1,5 s de tremor', () => {
  const { Ts, frames } = trackRun(1, 4);
  const live = new LiveSegmentation({ size: 96 });
  let inflight = null, inter = 0, un = 0;
  for (let i = 0; i < 45; i++) {
    live.onFrame(frames[i], SW, SH);
    if (inflight && live.frameId - inflight.frame >= 5) { live.onProbs(inflight.frame, inflight.probs); inflight = null; }
    if (!inflight) inflight = { frame: live.begin(), probs: wallProbs(Ts[i]) };
    if (i < 20 || !live.pipe.hasState) continue;
    const m = live.render();
    for (let y = 0; y < 96; y++) for (let x = 0; x < 96; x++) {
      const [U, V] = apply(Ts[i], (x + 0.5) / 96, (y + 0.5) / 96);
      const gt = wallAt(U, V), pr = m[y * 96 + x] > 127 ? 1 : 0;
      inter += gt && pr ? 1 : 0; un += gt || pr ? 1 : 0;
    }
  }
  assert.ok(inter / un > 0.9, `IoU ${(inter / un).toFixed(3)}`);
});

test('trocar de superfície refaz a máscara na hora (sem esperar a próxima inferência)', () => {
  const live = new LiveSegmentation({ size: 64 });
  const gray = new Uint8ClampedArray(SW * SH).fill(120);
  live.onFrame(gray, SW, SH);
  const probs = probsFrom((cx, cy) => (cy < 8 ? { [CLASS.CEILING]: 0.95 } : cy > 24 ? { [CLASS.FLOOR]: 0.95 } : { [CLASS.WALL]: 0.95 }));
  live.onProbs(live.begin(), probs);
  let m = live.render();
  assert.equal(m[32 * 64 + 32], 255); assert.equal(m[2 * 64 + 32], 0); assert.equal(m[60 * 64 + 32], 0);
  live.setEnabled({ wall: false, floor: true, ceiling: false });
  m = live.render();
  assert.equal(m[32 * 64 + 32], 0); assert.equal(m[60 * 64 + 32], 255); assert.equal(m[2 * 64 + 32], 0);
  live.setEnabled({ wall: true, floor: true, ceiling: true });
  m = live.render();
  assert.equal(m[32 * 64 + 32], 255); assert.equal(m[60 * 64 + 32], 255); assert.equal(m[2 * 64 + 32], 255);
});

test('espelho entre duas paredes: veto impede a tinta mesmo com "parede" provável', () => {
  const live = new LiveSegmentation({ size: 64 });
  live.onFrame(new Uint8ClampedArray(SW * SH).fill(120), SW, SH);
  const probs = probsFrom((cx, cy) => (cx >= 12 && cx < 20 && cy >= 8 && cy < 20 ? { [CLASS.WALL]: 0.62, [CLASS.MIRROR]: 0.38 } : { [CLASS.WALL]: 0.95 }));
  live.onProbs(live.begin(), probs);
  const m = live.render();
  assert.equal(m[(14 * 2) * 64 + 32], 0, 'dentro do espelho');
  assert.equal(m[(14 * 2) * 64 + 8], 255, 'parede ao lado');
});

test('rastreio perdido: a nova segmentação substitui o estado (sem borrar com a antiga)', () => {
  const scene = makeScene(3), live = new LiveSegmentation({ size: 64 });
  live.onFrame(render(scene, identity(), SW, SH), SW, SH);
  live.onProbs(live.begin(), probsFrom(() => ({ [CLASS.WALL]: 0.97 })));
  assert.equal(live.render()[32 * 64 + 32], 255);
  // a câmera é tapada / aponta para outro lugar (cena sem relação com a anterior): o rastreio falha
  const r = live.onFrame(render(makeScene(99), identity(), SW, SH), SW, SH);
  assert.equal(r.ok, false);
  assert.equal(live.erodeRadius(), 2, 'margem maior enquanto não há compensação');
  const f = live.begin();
  live.onProbs(f, probsFrom(() => ({ [CLASS.OTHER]: 1 })));
  assert.equal(live.render()[32 * 64 + 32], 0, 'o estado antigo foi descartado, não misturado');
});

test('toque e exclusão acompanham o movimento da câmera', () => {
  const live = new LiveSegmentation({ size: 64 });
  const scene = makeScene(5);
  live.onFrame(render(scene, identity(), SW, SH), SW, SH);
  live.onProbs(live.begin(), probsFrom((cx) => (cx < 15 || cx > 17 ? { [CLASS.WALL]: 0.97 } : { [CLASS.OTHER]: 1 })));   // duas paredes separadas por um vão
  // a câmera anda 6 px para a direita (a cena se desloca para a esquerda na imagem)
  const T = pose(6, 0, 0, 1, SW, SH);
  live.onFrame(render(scene, T, SW, SH), SW, SH);
  // a parede esquerda agora termina 6 px (6/96 = 6,25% da largura) mais para a esquerda
  const m = live.render();
  const edgeNow = (() => { let x = 0; while (x < 64 && m[32 * 64 + x] > 127) x++; return x; })();
  near(edgeNow, (15 / 32) * 64 - 4, 1.2, 'borda direita da parede esquerda');
  // tocar na parede esquerda seleciona só ela; a outra deixa de ser pintada
  assert.equal(live.select(0.1, 0.5), true);
  const m2 = live.render();
  assert.equal(m2[32 * 64 + 4], 255); assert.equal(m2[32 * 64 + 60], 0);
  live.pipe.clearSelection();
  // exclusão: um retângulo no quadro ATUAL; depois de outro movimento ele continua sobre o mesmo ponto da cena
  const region = new Uint8Array(64 * 64);
  for (let y = 28; y < 36; y++) for (let x = 4; x < 12; x++) region[y * 64 + x] = 1;
  assert.ok(live.exclude(region) > 40);
  assert.equal(live.render()[32 * 64 + 8], 0);
  const T2 = pose(10, 0, 0, 1, SW, SH);                         // mais 4 px de movimento: a cena anda ~2,7 px da máscara para a esquerda
  live.onFrame(render(scene, T2, SW, SH), SW, SH);
  const m3 = live.render();
  assert.equal(m3[32 * 64 + 11], 255, 'a borda direita da exclusão andou junto com a cena (liberou o pixel 11)');
  assert.equal(m3[32 * 64 + 2], 0, 'e a esquerda passou a cobrir o pixel 2');
  assert.equal(m3[32 * 64 + 6], 0);
});

test('classAt informa a classe sob o dedo, mesmo com a câmera já em outro quadro', () => {
  const live = new LiveSegmentation({ size: 64 });
  const scene = makeScene(5);
  live.onFrame(render(scene, identity(), SW, SH), SW, SH);
  live.onProbs(live.begin(), probsFrom((cx) => (cx < 16 ? { [CLASS.WALL]: 0.95 } : { [CLASS.MIRROR]: 0.9 })));
  assert.equal(live.classAt(0.2, 0.5), CLASS.WALL);
  assert.equal(live.classAt(0.8, 0.5), CLASS.MIRROR);
  assert.equal(new LiveSegmentation({ size: 64 }).classAt(0.5, 0.5), -1);
});

test('congelar na revisão: o estado vai para o quadro atual e a máscara visível não muda', () => {
  const { Ts, frames } = trackRun(1, 4);
  const live = new LiveSegmentation({ size: 96 });
  let inflight = null;
  for (let i = 0; i < 40; i++) {
    live.onFrame(frames[i], SW, SH);
    if (inflight && live.frameId - inflight.frame >= 5) { live.onProbs(inflight.frame, inflight.probs); inflight = null; }
    if (!inflight) inflight = { frame: live.begin(), probs: wallProbs(Ts[i]) };
  }
  const before = Uint8Array.from(live.render());
  live.freezeToCurrent();
  assert.equal(live.pipe.frameId, live.frameId);
  const after = live.pipe.render(identity());
  let diff = 0; for (let i = 0; i < before.length; i++) if (Math.abs(before[i] - after[i]) > 40) diff++;
  assert.ok(diff / before.length < 0.01, `${(100 * diff / before.length).toFixed(2)}% dos pixels mudaram`);
});

test('foto avulsa: loadStill usa a observação direta (sem fusão)', () => {
  const live = new LiveSegmentation({ size: 64 });
  live.loadStill(probsFrom((cx) => (cx < 16 ? { [CLASS.WALL]: 0.97 } : { [CLASS.OTHER]: 1 })));
  const m = live.render();
  assert.equal(m[32 * 64 + 8], 255); assert.equal(m[32 * 64 + 56], 0);
});

test('desempenho: onFrame + render (128x128) por quadro em < 8 ms (mediana, Node)', () => {
  const { Ts, frames } = trackRun(1, 4);
  const live = new LiveSegmentation({ size: 128 });
  live.onFrame(frames[0], SW, SH);
  live.onProbs(live.begin(), wallProbs(Ts[0]));
  const ts = [];
  for (let i = 1; i < 61; i++) {
    const t0 = performance.now();
    live.onFrame(frames[i], SW, SH);
    live.render();
    ts.push(performance.now() - t0);
  }
  ts.sort((a, b) => a - b);
  console.log(`  [desempenho] mediana ${ts[30].toFixed(2)} ms, p90 ${ts[54].toFixed(2)} ms por quadro (Node)`);
  assert.ok(ts[30] < 8, `mediana ${ts[30].toFixed(2)} ms`);
});

test('resume (volta da revisão): exclusões ficam, o estado é substituído pela próxima segmentação', () => {
  const live = new LiveSegmentation({ size: 64 });
  const scene = makeScene(5);
  live.onFrame(render(scene, identity(), SW, SH), SW, SH);
  live.onProbs(live.begin(), probsFrom(() => ({ [CLASS.WALL]: 0.97 })));
  const region = new Uint8Array(64 * 64);
  for (let y = 28; y < 36; y++) for (let x = 28; x < 36; x++) region[y * 64 + x] = 1;
  live.exclude(region);
  live.freezeToCurrent();
  live.resume();
  live.onFrame(render(scene, identity(), SW, SH), SW, SH);
  assert.equal(live.render()[32 * 64 + 32], 0, 'exclusão continua');
  live.onProbs(live.begin(), probsFrom((cx) => (cx < 16 ? { [CLASS.WALL]: 0.97 } : { [CLASS.OTHER]: 1 })));
  const m = live.render();
  assert.equal(m[32 * 64 + 8], 255); assert.equal(m[32 * 64 + 56], 0, 'o estado antigo foi substituído');
  assert.equal(m[32 * 64 + 32], 0, 'a exclusão sobreviveu à troca');
});
