// Simulação compartilhada: uma câmera tremendo (6 a 11 Hz) olha uma "parede" com um vão (cena analítica), o rastreador estima
// o movimento a partir de quadros sintéticos e a segmentação (32x32, como o modelo) chega com atraso.
import { MotionTracker } from '../../src/core/motion.js';
import { apply, identity } from '../../src/core/transform.js';
import { GRID, NUM_CLASSES, CLASS } from '../../src/core/surfaces.js';
import { makeScene, render, pose } from './scene.js';

export const FPS = 30, SW = 96, SH = 128;
const simScene = makeScene(11);

/** probabilidades 32x32x32 sintéticas: cada célula tem {classe: prob} dado por fn(cx, cy); o resto vai para "outros". */
export function probsFrom(fn) {
  const p = new Float32Array(GRID * GRID * NUM_CLASSES);
  for (let cy = 0; cy < GRID; cy++) for (let cx = 0; cx < GRID; cx++) {
    const o = (cy * GRID + cx) * NUM_CLASSES, d = fn(cx, cy);
    let rest = 1;
    for (const [c, v] of Object.entries(d)) { p[o + Number(c)] = v; rest -= v; }
    p[o + CLASS.OTHER] += Math.max(0, rest);
  }
  return p;
}

/** "Parede" da cena: retângulo com um vão (janela) no meio. Coordenadas do mundo (U,V). */
export const wallAt = (U, V) => (U > 0.08 && U < 0.92 && V > 0.04 && V < 0.8 && !(U > 0.52 && U < 0.74 && V > 0.2 && V < 0.55) ? 1 : 0);

export const trajectory = (amp) => (t) => pose(
  amp * (5 * Math.sin(2 * Math.PI * 7.5 * t) + 2 * Math.sin(2 * Math.PI * 10.7 * t + 1) + 6 * Math.sin(2 * Math.PI * 1.3 * t)),
  amp * (4 * Math.sin(2 * Math.PI * 6.1 * t + 2) + 2.5 * Math.sin(2 * Math.PI * 9.3 * t) + 5 * Math.sin(2 * Math.PI * 0.9 * t + 1)),
  amp * (0.5 * Math.sin(2 * Math.PI * 5.2 * t) + 0.4 * Math.sin(2 * Math.PI * 1.1 * t)),
  1, SW, SH);

const trackCache = new Map();
/** Poses verdadeiras e o que o rastreador REAL estimou em quadros sintéticos com ruído (uma vez por amplitude). */
export function trackRun(amp, seconds, seed = 21) {
  const key = `${amp}|${seconds}|${seed}`;
  if (trackCache.has(key)) return trackCache.get(key);
  const poseAt = trajectory(amp), tracker = new MotionTracker(), frames = [], Ts = [], results = [];
  for (let i = 0; i <= seconds * FPS; i++) {
    const T = poseAt(i / FPS), gray = render(simScene, T, SW, SH, { noise: 2, seed: seed + i });
    const res = tracker.track(gray, SW, SH);
    Ts.push(T); frames.push(gray); results.push({ ...res, D: Float64Array.from(res.D) });
  }
  const run = { Ts, frames, results };
  trackCache.set(key, run);
  return run;
}

/** O que o modelo 32x32 veria da pose T: fração de parede por célula. */
export function wallProbs(T) {
  return probsFrom((cx, cy) => {
    let s = 0;
    for (let sy = 0; sy < 4; sy++) for (let sx = 0; sx < 4; sx++) { const [U, V] = apply(T, (cx + (sx + 0.5) / 4) / GRID, (cy + (sy + 0.5) / 4) / GRID); s += wallAt(U, V); }
    return { [CLASS.WALL]: s / 16 };
  });
}

/** Rastreador de mentira que repete resultados já calculados (a simulação fica rápida) ou ignora o movimento (baseline). */
export function replayTracker(results, { compensate = true } = {}) {
  let i = 0;
  return {
    reset() { i = 0; },
    track() {
      const r = results[Math.min(i++, results.length - 1)];
      return compensate ? r : { ...r, D: identity(), ok: true, flat: false, motion: 0 };
    },
  };
}
