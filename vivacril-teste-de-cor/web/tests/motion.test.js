import test from 'node:test';
import assert from 'node:assert/strict';
import { identity, mul, inv, apply, similarityToNormalized, MotionLog, motionMagnitude } from '../src/core/transform.js';
import { MotionTracker, trackerSize } from '../src/core/motion.js';
import { makeScene, render, pose, pointErr, rng } from './helpers/scene.js';

test('transform: mul/inv/apply e MotionLog.relative', () => {
  const A = pose(3, -2, 1, 1.01, 96, 128), B = pose(-1, 4, -0.5, 0.99, 96, 128);
  const I = mul(A, inv(A));
  assert.ok(pointErr(I, identity(), 96, 128) < 1e-9);
  const log = new MotionLog(32);
  const ids = [0];
  const Cs = [identity()];
  let C = identity();
  for (let i = 0; i < 10; i++) { const D = i % 2 ? A : B; ids.push(log.push(D)); C = mul(C, D); Cs.push(C); }
  // M(k<-t) = C_k^-1 C_t
  const M = log.relative(3, 9);
  const expect = mul(inv(Cs[3]), Cs[9]);
  assert.ok(pointErr(M, expect, 96, 128) < 1e-9);
  assert.equal(log.relative(0, 10) !== null, true);
  const small = new MotionLog(4);
  for (let i = 0; i < 6; i++) small.push(A);
  assert.equal(small.relative(0), null, 'quadro fora do histórico');
  assert.ok(small.relative(4) !== null);
});

test('trackerSize: múltiplos de 4 e proporção do quadro', () => {
  assert.deepEqual(trackerSize(480, 640), [96, 128]);
  assert.deepEqual(trackerSize(360, 640), [72, 128]);
  assert.deepEqual(trackerSize(640, 480), [128, 96]);
});

function trackPair(scene, T0, T1, w, h, opts0 = {}, opts1 = {}) {
  const tr = new MotionTracker();
  tr.track(render(scene, T0, w, h, opts0), w, h);
  const res = tr.track(render(scene, T1, w, h, opts1), w, h);
  const Dtrue = mul(inv(T0), T1);               // leva o quadro 1 ao quadro 0
  return { res, err: pointErr(res.D, Dtrue, w, h) };
}

const W = 96, H = 128;
const scene = makeScene(7);

test('rastreador: translações de 1 a 10 px com erro < 0,15 px', () => {
  for (const [dx, dy] of [[1, 0], [0, 2], [3.3, -2.7], [-5, 4], [8, 8], [-10, 6.5]]) {
    const { res, err } = trackPair(scene, identity(), pose(dx, dy, 0, 1, W, H), W, H);
    assert.ok(res.ok, `ok em (${dx},${dy})`);
    assert.ok(err < 0.15, `erro ${err.toFixed(3)} px em (${dx},${dy})`);
  }
});

test('rastreador: rotação, escala e translação combinadas', () => {
  const cases = [[2, -1, 1.0, 1.0], [0, 0, 2.0, 1.0], [-3, 2, -1.5, 1.0], [1, 1, 1.0, 1.02], [4, -3, -2.0, 0.985]];
  for (const [dx, dy, rot, sc] of cases) {
    const { res, err } = trackPair(scene, pose(1, 1, 0.3, 1, W, H), pose(1 + dx, 1 + dy, 0.3 + rot, sc, W, H), W, H);
    assert.ok(res.ok);
    assert.ok(err < 0.35, `erro ${err.toFixed(3)} px em ${JSON.stringify([dx, dy, rot, sc])}`);
  }
});

test('rastreador: ruído forte (6 níveis) ainda é aceito como alinhado', () => {
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const sc = makeScene(seed), tr = new MotionTracker();
    tr.track(render(sc, identity(), W, H, { noise: 6, seed: 1 }), W, H);
    const res = tr.track(render(sc, pose(2 + (seed % 5), 1 + (seed % 3), 0.3, 1, W, H), W, H, { noise: 6, seed: 2 }), W, H);
    assert.ok(res.ok, `cena ${seed}`);
  }
});

test('rastreador: ruído de sensor e mudança de exposição (ganho/viés)', () => {
  const T1 = pose(3.5, -2, 0.8, 1, W, H);
  let { res, err } = trackPair(scene, identity(), T1, W, H, { noise: 3, seed: 1 }, { noise: 3, seed: 2 });
  assert.ok(res.ok && err < 0.35, `ruído: erro ${err.toFixed(3)}`);
  ({ res, err } = trackPair(scene, identity(), T1, W, H, { gain: 1 }, { gain: 1.12, bias: 9 }));
  assert.ok(res.ok && err < 0.35, `exposição: erro ${err.toFixed(3)}`);
});

test('rastreador: objeto que se mexe sozinho (outlier) quase não atrapalha', () => {
  const T1 = pose(4, 3, 0, 1, W, H);
  const { res, err } = trackPair(scene, identity(), T1, W, H, {}, { patch: { x0: 10, x1: 40, y0: 30, y1: 70, v: 250 } });
  assert.ok(res.ok);
  assert.ok(err < 0.8, `erro ${err.toFixed(3)} px com um quadrado de 30x40 px "invasor"`);
});

test('rastreador: imagem sem textura não "voa" (movimento ~0, sem falha)', () => {
  const tr = new MotionTracker();
  const flat = new Uint8ClampedArray(W * H).fill(130);
  tr.track(flat, W, H);
  const noisy = new Uint8ClampedArray(W * H); const r = rng(3);
  for (let i = 0; i < noisy.length; i++) noisy[i] = 130 + (r() - 0.5) * 3;
  const res = tr.track(noisy, W, H);
  assert.ok(res.ok);
  assert.ok(res.motion < 0.004, `movimento espúrio ${res.motion}`);
});

test('rastreador: salto muito grande é marcado como perdido (não inventa um alinhamento)', () => {
  const { res } = trackPair(scene, identity(), pose(60, 45, 20, 1, W, H), W, H);
  assert.equal(res.ok, false);
  assert.ok(res.motion === 0, 'transformação identidade quando perdido');
});

test('tremor simulado (6 a 11 Hz, 30 fps): erro acumulado de 2 s < 0,6 px', () => {
  const tr = new MotionTracker(), log = new MotionLog(180);
  const fps = 30;
  const traj = (t) => [
    5 * Math.sin(2 * Math.PI * 7.5 * t) + 2 * Math.sin(2 * Math.PI * 10.7 * t + 1) + 7 * Math.sin(2 * Math.PI * 1.3 * t),
    4 * Math.sin(2 * Math.PI * 6.1 * t + 2) + 2.5 * Math.sin(2 * Math.PI * 9.3 * t) + 6 * Math.sin(2 * Math.PI * 0.9 * t + 1),
    0.6 * Math.sin(2 * Math.PI * 5.2 * t) + 0.5 * Math.sin(2 * Math.PI * 1.1 * t),
  ];
  const poseAt = (t) => { const [dx, dy, rot] = traj(t); return pose(dx, dy, rot, 1, W, H); };
  let worst = 0, lost = 0;
  const first = render(scene, poseAt(0), W, H, { noise: 2, seed: 10 });
  tr.track(first, W, H);
  const startPose = poseAt(0);
  for (let i = 1; i < 2 * fps; i++) {
    const t = i / fps;
    const res = tr.track(render(scene, poseAt(t), W, H, { noise: 2, seed: 10 + i }), W, H);
    if (!res.ok) lost++;
    log.push(res.D);
    // pose acumulada estimada (quadro i -> quadro 0) contra a verdade
    const Mtrue = mul(inv(startPose), poseAt(t));
    worst = Math.max(worst, pointErr(log.relative(0, i), Mtrue, W, H));
  }
  assert.equal(lost, 0);
  assert.ok(worst < 0.6, `pior erro acumulado ${worst.toFixed(3)} px`);
});

test('desempenho: uma estimativa por quadro em < 6 ms (mediana, Node)', () => {
  const tr = new MotionTracker();
  const frames = [0, 1, 2, 3].map((i) => render(scene, pose(i * 2, -i, i * 0.4, 1, W, H), W, H));
  tr.track(frames[0], W, H);
  const ts = [];
  for (let k = 0; k < 60; k++) {
    const t0 = performance.now(); tr.track(frames[1 + (k % 3)], W, H); ts.push(performance.now() - t0);
  }
  ts.sort((a, b) => a - b);
  assert.ok(ts[30] < 6, `mediana ${ts[30].toFixed(2)} ms`);
});

test('motionMagnitude mede deslocamento em larguras do quadro', () => {
  const M = similarityToNormalized(0, 0, 9.6, 0, 96, 128);          // 10% da largura
  assert.ok(Math.abs(motionMagnitude(M, 128 / 96) - 0.1) < 1e-9);
});

test('rastreador: borrão de movimento (6 px por quadro) não é confundido com perda', () => {
  const tr = new MotionTracker();
  const blurred = (T0, T1, K = 6) => {
    const acc = new Float32Array(W * H);
    for (let k = 0; k < K; k++) {
      const f = k / (K - 1), P = new Float64Array(9);
      for (let i = 0; i < 9; i++) P[i] = T0[i] + (T1[i] - T0[i]) * f;
      const fr = render(scene, P, W, H, { noise: 1.5, seed: 40 + k });
      for (let i = 0; i < acc.length; i++) acc[i] += fr[i] / K;
    }
    return acc;
  };
  let lost = 0, worst = 0;
  tr.track(blurred(pose(0, 0, 0, 1, W, H), pose(6, 3, 0.1, 1, W, H)), W, H);
  for (let i = 1; i < 14; i++) {                                  // (depois disso a vista sai da região com textura da cena sintética)
    const T0 = pose(6 * i, 3 * i, 0.1 * i, 1, W, H), T1 = pose(6 * (i + 1), 3 * (i + 1), 0.1 * (i + 1), 1, W, H);
    const res = tr.track(blurred(T0, T1), W, H);
    if (!res.ok) lost++;
    else worst = Math.max(worst, Math.abs(res.tx - 6));
  }
  assert.equal(lost, 0, 'nenhum quadro desfocado deve ser marcado como perdido');
  assert.ok(worst < 2.5, `erro de translação ${worst.toFixed(2)} px`);
});

test('rastreador: cenas sem relação (câmera tapada / outro lugar) são marcadas como perdidas', () => {
  let accepted = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const tr = new MotionTracker();
    tr.track(render(makeScene(seed), identity(), W, H), W, H);
    if (tr.track(render(makeScene(seed + 100), identity(), W, H), W, H).ok) accepted++;
  }
  assert.equal(accepted, 0, `${accepted} de 12 cenas sem relação foram aceitas como alinhadas`);
});
