import test from 'node:test';
import assert from 'node:assert/strict';
import { downsampleRGBA, discRegion, growRegion, objectAt } from '../src/core/regions.js';

const N = 64;
function image(fn) {
  const a = new Uint8ClampedArray(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const [r, g, b] = fn(x, y); const o = (y * N + x) * 4; a[o] = r; a[o + 1] = g; a[o + 2] = b; a[o + 3] = 255; }
  return a;
}
const WALL = [235, 232, 225];

test('downsampleRGBA: média de caixa', () => {
  const src = new Uint8ClampedArray(8 * 8 * 4);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const o = (y * 8 + x) * 4; src[o] = x < 4 ? 0 : 200; src[o + 1] = 100; src[o + 2] = 50; src[o + 3] = 255; }
  const d = downsampleRGBA(src, 8, 2);
  assert.equal(d[0], 0); assert.equal(d[4], 200); assert.equal(d[1], 100);
});

test('discRegion: área ~ pi r^2 e limitada ao quadro', () => {
  const d = discRegion(N, 32, 32, 10);
  const area = d.reduce((s, v) => s + v, 0);
  assert.ok(area > 290 && area < 340, `${area}`);
  const edge = discRegion(N, 0, 0, 10);
  assert.ok(edge.reduce((s, v) => s + v, 0) > 60);
});

test('growRegion: pega o quadro vermelho e para na borda', () => {
  const img = image((x, y) => (x >= 20 && x < 36 && y >= 24 && y < 44 ? [180, 40, 40] : WALL));
  const { region, area, capped } = growRegion(img, N, 28, 34);
  assert.equal(capped, false);
  assert.equal(area, 16 * 20);
  assert.equal(region[34 * N + 28], 1); assert.equal(region[34 * N + 10], 0);
});

test('growRegion: para em borda fraca entre dois objetos de cores diferentes', () => {
  const img = image((x) => (x < 32 ? [200, 60, 60] : [60, 60, 200]));
  const { region } = growRegion(img, N, 10, 32);
  assert.equal(region[32 * N + 20], 1); assert.equal(region[32 * N + 40], 0);
});

test('objectAt: objeto distinto vira região por cor; parede lisa (vazamento) vira disco', () => {
  const img = image((x, y) => (x >= 20 && x < 36 && y >= 24 && y < 44 ? [180, 40, 40] : WALL));
  const o = objectAt(img, N, 28 / N, 34 / N);
  assert.equal(o.kind, 'cor');
  assert.ok(o.region[34 * N + 28] && o.region[34 * N + 19] /* folga de 1 px */);
  const leak = objectAt(img, N, 5 / N, 5 / N);                       // toque na parede lisa: cresce pelo quadro todo
  assert.equal(leak.kind, 'disco');
  assert.ok(leak.area < 0.1 * N * N);
});

test('objectAt: gradiente suave de iluminação não vaza para outro objeto', () => {
  const img = image((x, y) => (y > 40 ? [90, 60, 40] : [Math.round(220 + x * 0.1), 225, 230]));
  const o = objectAt(img, N, 30 / N, 50 / N);                        // toque no "móvel" marrom
  assert.ok(o.region[50 * N + 30]);
  assert.equal(o.region[20 * N + 30], 0, 'não invadiu a parede');
});
