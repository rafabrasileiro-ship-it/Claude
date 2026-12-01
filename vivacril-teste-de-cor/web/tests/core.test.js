import test from 'node:test';
import assert from 'node:assert/strict';
import { srgbToLinear, lumaLinear, hexToRgb, lrvFromHex, lrvFraction, autoExposure, SRGB_TO_LINEAR } from '../src/core/color.js';
import { validateWhiteCard, calibrateWhiteCard } from '../src/core/calibration.js';
import { cropFor, viewToFrame, CompareMode } from '../src/core/geometry.js';
import { MaskPipeline, selectRegion, LightingEstimator } from '../src/core/mask.js';

const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg ?? ''} esperado ${b}, veio ${a}`);

// ---------- cor ----------
test('curva sRGB: extremos, meio e trecho linear', () => {
  near(srgbToLinear(0), 0, 1e-9);
  near(srgbToLinear(1), 1, 1e-6);
  near(srgbToLinear(0.5), 0.2140, 1e-3);                 // 50% sRGB = 21,4% linear
  near(srgbToLinear(1 / 255), 0.0003035, 1e-5);
  near(SRGB_TO_LINEAR[128], srgbToLinear(128 / 255), 1e-6);
});

test('hexToRgb e erros', () => {
  const c = hexToRgb('#FF8000');
  near(c[0], 1, 1e-9); near(c[1], 128 / 255, 1e-9); near(c[2], 0, 1e-9);
  assert.throws(() => hexToRgb('#FFF'));
  assert.throws(() => hexToRgb('zzzzzz'));
});

test('LRV a partir do hex', () => {
  assert.equal(lrvFromHex('#FFFFFF'), 100);
  assert.equal(lrvFromHex('#000000'), 0);
  assert.equal(lrvFromHex('#7D766E'), 18);               // Cinza Asfalto (catálogo)
  assert.equal(lrvFraction(100), 0.95);
  assert.equal(lrvFraction(0), 0.05);
});

test('exposição automática fica no intervalo do handoff', () => {
  near(autoExposure(0), 0.6, 1e-9);
  near(autoExposure(1), 1.3, 1e-9);
  near(autoExposure(0.45), 1.0, 0.01);
});

// ---------- calibração ----------
test('folha branca neutra => tint e correção identidade', () => {
  const c = calibrateWhiteCard(0.6, 0.6, 0.6);
  c.ambientTint.forEach((v) => near(v, 1, 1e-9));
  c.whiteCorrection.forEach((v) => near(v, 1, 1e-9));
});

test('folha branca em luz quente: tint quente normalizado e correção inversa', () => {
  const c = calibrateWhiteCard(0.80, 0.60, 0.35);
  assert.ok(c.ambientTint[0] > 1 && c.ambientTint[2] < 1);
  near(lumaLinear(...c.ambientTint), 1, 1e-4);
  const r = 0.80 * c.whiteCorrection[0], g = 0.60 * c.whiteCorrection[1], b = 0.35 * c.whiteCorrection[2];
  near(r, g, 0.02); near(g, b, 0.02);
});

test('folha branca rejeita amostra escura ou estourada', () => {
  assert.ok(validateWhiteCard(0.02, 0.02, 0.02));
  assert.ok(validateWhiteCard(1, 1, 1));
  assert.equal(validateWhiteCard(0.7, 0.7, 0.7), null);
  assert.equal(calibrateWhiteCard(0.02, 0.02, 0.02), null);
});

// ---------- geometria ----------
test('crop é centralizado e preserva a proporção', () => {
  const tall = cropFor(9 / 19.5, 3 / 4);
  assert.equal(tall[1], 1); assert.ok(tall[0] < 1); near(tall[2], (1 - tall[0]) / 2, 1e-9);
  const wide = cropFor(1, 3 / 4);
  assert.equal(wide[0], 1); assert.ok(wide[1] < 1); near(wide[3], (1 - wide[1]) / 2, 1e-9);
});

test('viewToFrame inverte o crop e trata o lado a lado', () => {
  const crop = cropFor(9 / 19.5, 3 / 4);
  const [cx, cy] = viewToFrame(0.5, 0.5, crop, CompareMode.PAINTED);
  near(cx, 0.5, 1e-9); near(cy, 0.5, 1e-9);
  const [lx] = viewToFrame(0.25, 0.5, crop, CompareMode.SIDE_BY_SIDE);
  const [rx] = viewToFrame(0.75, 0.5, crop, CompareMode.SIDE_BY_SIDE);
  near(lx, rx, 1e-9); near(lx, 0.5, 1e-9);
});

// ---------- máscara ----------
const N = 64;
/** Duas paredes (colunas 4..24 e 40..60) separadas por um vão, ocupando as linhas 4..60. */
function twoWalls() {
  const a = new Uint8Array(N * N);
  for (let i = 0; i < a.length; i++) {
    const x = i % N, y = Math.floor(i / N);
    a[i] = y >= 4 && y <= 60 && ((x >= 4 && x <= 24) || (x >= 40 && x <= 60)) ? 1 : 0;
  }
  return a;
}

test('seleção pega só a parede tocada', () => {
  const m = Float32Array.from(twoWalls());
  const sel = selectRegion(m, N, 14 / N, 30 / N);
  assert.equal(sel[30 * N + 14], 1); assert.equal(sel[30 * N + 50], 0);
  const total = m.reduce((s, v) => s + (v > 0 ? 1 : 0), 0);
  assert.equal(total, sel.reduce((s, v) => s + v, 0) * 2);   // as duas paredes têm o mesmo tamanho
});

test('seleção encosta numa parede próxima mas não longe', () => {
  const m = Float32Array.from(twoWalls());
  assert.notEqual(selectRegion(m, N, 28 / N, 30 / N, 0.15, 6), null);
  assert.equal(selectRegion(m, N, 32 / N, 2 / N, 0.15, 2), null);
});

test('pipeline suaviza borda e mantém o interior', () => {
  const p = new MaskPipeline(N);
  const out = p.update(twoWalls());
  near(out[30 * N + 14], 1, 1e-5);
  assert.ok(out[30 * N + 3] > 0.05 && out[30 * N + 3] < 0.95);
  near(out[30 * N + 32], 0, 1e-5);
});

test('EMA 70/30 (e 90/10 quando a cena muda muito)', () => {
  const p = new MaskPipeline(N, 0);
  p.update(new Uint8Array(N * N));
  near(p.update(new Uint8Array(N * N).fill(1))[100], 0.9, 1e-4);
  const p2 = new MaskPipeline(N, 0);
  const base = new Uint8Array(N * N).map((_, i) => (i % 7 === 0 ? 1 : 0));
  p2.update(base);
  const b2 = base.slice(); b2[7] = 0;
  near(p2.update(b2)[7], 0.3, 1e-4);                        // 0.7*0 + 0.3*1
});

test('giroscópio faz a máscara seguir mais rápido o movimento', () => {
  const still = new MaskPipeline(16, 0), moving = new MaskPipeline(16, 0);
  const a = new Uint8Array(256), b = a.slice(); b[5] = 1;
  still.update(a); moving.update(a);
  near(still.update(b, 0)[5], 0.7, 1e-4);
  near(moving.update(b, 1.5)[5], 0.9, 1e-4);
});

test('seleção sobrevive aos próximos quadros e pode ser limpa', () => {
  const p = new MaskPipeline(N);
  p.update(twoWalls());
  assert.equal(p.selectAt(14 / N, 30 / N), true);
  let out = p.update(twoWalls());
  near(out[30 * N + 14], 1, 1e-5); near(out[30 * N + 50], 0, 1e-5);
  p.clearSelection();
  out = p.update(twoWalls());
  near(out[30 * N + 50], 1, 1e-5);
});

test('pincel apaga e restaura', () => {
  const p = new MaskPipeline(N);
  p.update(twoWalls());
  p.brush(14 / N, 30 / N, 0.05, false);
  near(p.finalMask()[30 * N + 14], 0, 1e-5);
  p.brush(32 / N, 30 / N, 0.03, true);
  near(p.finalMask()[30 * N + 32], 1, 1e-5);
  p.clearEdits();
  near(p.finalMask()[30 * N + 14], 1, 1e-5);
});

test('toBytes arredonda e limita', () => {
  const p = new MaskPipeline(4);
  const b = p.toBytes(Float32Array.of(0, 0.5, 1, 2));
  assert.deepEqual(Array.from(b), [0, 128, 255, 255]);
});

test('estimador de luz: média da parede, ignora parede quase ausente', () => {
  const est = new LightingEstimator();
  const n = 64 * 64;
  const rgba = new Uint8ClampedArray(n * 4).fill(128);
  const mask = new Float32Array(n).fill(1);
  est.update(rgba, mask);
  near(est.wallMeanLuma, srgbToLinear(128 / 255), 1e-3);
  const before = est.wallMeanLuma;
  est.update(rgba, new Float32Array(n));                    // sem parede
  assert.equal(est.wallMeanLuma, before);
});
