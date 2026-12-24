import test from 'node:test';
import assert from 'node:assert/strict';
import { boxMean, GuidedFilter, StillFusion, VIEWS, composeStill } from '../src/core/still.js';
import { MaskPipeline, SurfaceLighting } from '../src/core/mask.js';
import { GRID, CLASS } from '../src/core/surfaces.js';
import { identity } from '../src/core/transform.js';
import { probsFrom } from './helpers/sim.js';
import { rng } from './helpers/scene.js';

const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg || ''} esperado ${b}±${eps}, veio ${a}`);
/** Como o modelo veria a leitura `view` de uma cena dada por classe(u, v). */
const look = (cls, view) => probsFrom((cx, cy) => {
  const px = (cx + 0.5) / GRID, u = view.x + (view.flip ? 1 - px : px) * view.w, v = view.y + ((cy + 0.5) / GRID) * view.h;
  return { [cls(u, v)]: 0.97 };
});
const fuse = (cls, size = 128) => { const f = new StillFusion(size); for (const v of VIEWS) f.add(look(cls, v), v); return f; };

test('boxMean é igual à média direta da janela, com a borda replicada', () => {
  const w = 13, h = 9, r = 3, rand = rng(4), src = Float32Array.from({ length: w * h }, rand), out = boxMean(src, w, h, r);
  const at = (x, y) => src[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0;
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) s += at(x + i, y + j);
    near(out[y * w + x], s / (2 * r + 1) ** 2, 1e-5, `(${x},${y})`);
  }
});

test('recortes e leitura espelhada caem no lugar certo do quadro (cena assimétrica)', () => {
  const cls = (u, v) => (u < 0.3 && v > 0.4 ? CLASS.WALL : CLASS.SOFA), n = 64;
  const { obs } = fuse(cls).observe({ wall: true }, n);
  let wrong = 0;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = (x + 0.5) / n, v = (y + 0.5) / n;
    if (Math.abs(u - 0.3) < 0.05 || Math.abs(v - 0.4) < 0.05) continue;
    if ((obs[y * n + x] > 0.5) !== (cls(u, v) === CLASS.WALL)) wrong++;
  }
  assert.equal(wrong, 0);
});

test('o filtro guiado leva a borda da máscara para a borda da imagem', () => {
  const n = 96, edge = 50, rgba = new Uint8ClampedArray(n * n * 4), p = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    rgba.set(x < edge ? [210, 205, 190, 255] : [90, 60, 40, 255], (y * n + x) * 4);
    p[y * n + x] = Math.min(1, Math.max(0, (edge + 5 - x) / 10 + 0.5));            // rampa larga, 5 px fora do lugar
  }
  const q = new GuidedFilter(rgba, n, 12, 1e-4).run(p), row = 48 * n;
  assert.ok(q[row + edge - 2] > 0.85 && q[row + edge + 2] < 0.5, `${q[row + edge - 2]} | ${q[row + edge + 2]}`);
  assert.ok(p[row + edge + 2] > 0.7, 'a entrada passava da borda');
});

test('composeStill separa teto, parede e piso; com uma superfície só não devolve frações', () => {
  const cls = (u, v) => (v < 0.25 ? CLASS.CEILING : v > 0.75 ? CLASS.FLOOR : CLASS.WALL), n = 64, f = fuse(cls);
  const g = new GuidedFilter(new Uint8ClampedArray(n * n * 4).fill(128), n, 2, 1e-3);
  const all = composeStill(f, g, { wall: true, ceiling: true, floor: true }), at = (a, v) => a[Math.floor(v * n) * n + 30];
  for (const v of [0.1, 0.5, 0.9]) assert.ok(at(all.state, v) > 0.95, 'tudo pintado');
  assert.ok(at(all.ceil, 0.1) > 0.9 && at(all.ceil, 0.5) < 0.1 && at(all.floor, 0.9) > 0.9 && at(all.floor, 0.5) < 0.1);
  const one = composeStill(f, g, { wall: true });
  assert.equal(one.ceil, null); assert.equal(one.floor, null);
  assert.ok(at(one.state, 0.5) > 0.95 && at(one.state, 0.1) < 0.05 && at(one.state, 0.9) < 0.05);
});

test('adoptStill traz pincel, exclusões e parede escolhida da máscara provisória', () => {
  const quick = new MaskPipeline(32), hd = new MaskPipeline(128), id = identity();
  quick.integrate(new Float32Array(32 * 32).fill(1), null, {});
  quick.brush(0.25, 0.25, 0.08, false);
  const region = new Uint8Array(32 * 32); region[24 * 32 + 24] = 1;
  quick.addExclusion(region, id);
  quick.selectAt(0.5, 0.5);
  hd.adoptStill({ state: new Float32Array(128 * 128).fill(1) }, quick);
  const m = hd.render(id), at = (u, v) => m[Math.floor(v * 128) * 128 + Math.floor(u * 128)];
  assert.equal(at(0.25, 0.25), 0); assert.equal(at(24.5 / 32, 24.5 / 32), 0); assert.equal(at(0.5, 0.5), 255);
  assert.ok(hd.hasSelection);
});

test('SurfaceLighting mede cada superfície: teto claro e parede avermelhada não se misturam', () => {
  const n = 64, rgba = new Uint8ClampedArray(n * n * 4), ceil = new Float32Array(n * n), floor = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) { const top = i < (n * n) / 2; ceil[i] = top ? 1 : 0; rgba.set(top ? [240, 240, 240, 255] : [150, 90, 80, 255], i * 4); }
  const l = new SurfaceLighting();
  l.update(rgba, new Float32Array(n * n).fill(1), n, { ceil, floor });
  assert.ok(l.mean(1, true)[0] > 0.8); assert.ok(l.mean(0, true)[0] < 0.35 && l.mean(0, true)[0] > 2 * l.mean(0, true)[2]);
  assert.deepEqual(l.mean(2, true), l.all.meanRGB, 'piso não visto: vale a média geral');
  assert.deepEqual(l.mean(0, false), l.all.meanRGB);
});
