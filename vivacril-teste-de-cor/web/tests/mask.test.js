import test from 'node:test';
import assert from 'node:assert/strict';
import { MaskPipeline, warpBilinear, erodeU8, selectRegion, LightingEstimator } from '../src/core/mask.js';
import { Observer, softmaxLogits, CLASS, GRID, NUM_CLASSES, OBS_DEFAULTS } from '../src/core/surfaces.js';
import { identity } from '../src/core/transform.js';
import { probsFrom } from './helpers/sim.js';
import { SRGB_TO_LINEAR, lumaLinear } from '../src/core/color.js';

const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg || ''} esperado ${b}±${eps}, veio ${a}`);
const shift = (du, dv) => new Float64Array([1, 0, du, 0, 1, dv, 0, 0, 1]);

test('softmaxLogits: probabilidades somam 1 e respeitam a quantização', () => {
  const q = new Int8Array(GRID * GRID * NUM_CLASSES).fill(-20);
  for (let c = 0; c < GRID * GRID; c++) q[c * NUM_CLASSES + CLASS.WALL] = 20;
  const p = softmaxLogits(q, 0.22, 62);
  for (const c of [0, 100, 1023]) {
    let s = 0; for (let k = 0; k < NUM_CLASSES; k++) s += p[c * NUM_CLASSES + k];
    near(s, 1, 1e-5);
    assert.ok(p[c * NUM_CLASSES + CLASS.WALL] > 0.99);
  }
});

test('observação: parede confiante pinta, objeto não, e só as superfícies habilitadas contam', () => {
  const N = 64, ob = new Observer(N);
  const probs = probsFrom((cx) => (cx < 16 ? { [CLASS.WALL]: 0.97 } : cx < 24 ? { [CLASS.FLOOR]: 0.95 } : { [CLASS.MIRROR]: 0.9 }));
  let o = ob.observe(probs, { wall: true, floor: false, ceiling: false });
  near(o[32 * N + 4], 1, 1e-6, 'parede');
  near(o[32 * N + 40], 0, 1e-6, 'piso desligado');
  near(o[32 * N + 60], 0, 1e-6, 'espelho');
  o = ob.observe(probs, { wall: true, floor: true, ceiling: false });
  near(o[32 * N + 40], 1, 1e-6, 'piso ligado');
  o = ob.observe(probs, { wall: false, floor: false, ceiling: true });
  near(o[32 * N + 4], 0, 1e-6, 'teto: nada');
});

test('observação: dúvida (parede 65%) pinta pela metade; evidência de objeto vetada mesmo com parede alta', () => {
  const N = 32, ob = new Observer(N);
  let probs = probsFrom(() => ({ [CLASS.WALL]: 0.65, [CLASS.OTHER]: 0.35 }));
  const o1 = ob.observe(probs, { wall: true, floor: false, ceiling: false })[16 * N + 16];
  assert.ok(o1 > 0.2 && o1 < 0.8, `meio-termo ${o1}`);
  probs = probsFrom(() => ({ [CLASS.WALL]: 0.68, [CLASS.DOOR]: 0.32 }));
  const o2 = ob.observe(probs, { wall: true, floor: false, ceiling: false })[16 * N + 16];
  const probs2 = probsFrom(() => ({ [CLASS.WALL]: 0.68, [CLASS.OTHER]: 0.32 }));
  const o3 = ob.observe(probs2, { wall: true, floor: false, ceiling: false })[16 * N + 16];
  assert.ok(o2 < o3, `porta (${o2.toFixed(2)}) deve pintar menos que "outros" (${o3.toFixed(2)}) com a mesma probabilidade de parede`);
});

test('observação: classAt devolve a classe mais provável da célula', () => {
  const ob = new Observer(32);
  const probs = probsFrom((cx) => (cx < 16 ? { [CLASS.WALL]: 0.9 } : { [CLASS.MIRROR]: 0.8 }));
  assert.equal(ob.classAt(probs, 0.1, 0.5), CLASS.WALL);
  assert.equal(ob.classAt(probs, 0.9, 0.5), CLASS.MIRROR);
});

test('warpBilinear: identidade preserva e deslocamento anda na direção certa', () => {
  const n = 32, src = new Float32Array(n * n);
  for (let y = 10; y < 20; y++) for (let x = 10; x < 20; x++) src[y * n + x] = 1;
  const dst = new Float32Array(n * n), cov = new Float32Array(n * n);
  warpBilinear(src, n, identity(), dst, cov, true);
  for (let i = 0; i < src.length; i++) near(dst[i], src[i], 1e-5);
  // M leva a saída à fonte: saída(u) = fonte(u + 5/32): o objeto parece andar 5 px para a ESQUERDA
  warpBilinear(src, n, shift(5 / n, 0), dst, cov, true);
  near(dst[15 * n + 6], 1, 1e-5); near(dst[15 * n + 16], 0, 1e-5);
  // cobertura: pixels que caem fora da fonte têm cov 0
  near(cov[15 * n + n - 1], 0, 1e-6);
});

test('estado: render leva a máscara ao quadro atual e a área nova (sem dados) fica sem tinta', () => {
  const N = 48, p = new MaskPipeline(N);
  const obs = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) obs[y * N + x] = x >= 12 && x < 36 ? 1 : 0;   // faixa vertical
  p.integrate(obs, null, { frameId: 0 });
  let out = p.render(identity());
  assert.equal(out[24 * N + 24], 255); assert.equal(out[24 * N + 5], 0);
  // a câmera andou: o conteúdo deslocou-se 6 px para a esquerda na imagem (M leva atual->estado: u_estado = u + 6/N)
  out = p.render(shift(6 / N, 0));
  assert.equal(out[24 * N + 8], 255, 'faixa agora começa em x=6');
  assert.equal(out[24 * N + 4], 0);
  // a borda direita do quadro atual vê além do estado (x+6 >= 48): sem dados -> sem tinta
  out = p.render(shift(20 / N, 0));
  assert.equal(out[24 * N + 40], 0, 'fora do que o estado conhece');
});

test('fusão: pinta devagar (50%), despinta rápido (85%), área nova assume a observação', () => {
  const N = 16, p = new MaskPipeline(N), z = new Float32Array(N * N), one = new Float32Array(N * N).fill(1);
  p.integrate(z, null, { frameId: 0 });
  p.integrate(one, identity(), { frameId: 1 });
  near(p.state[100], 0.5, 1e-6, 'sobe 50%');
  p.integrate(one, identity(), { frameId: 2 });
  near(p.state[100], 0.75, 1e-6);
  p.integrate(z, identity(), { frameId: 3 });
  near(p.state[100], 0.75 * 0.15, 1e-6, 'cai 85%');
  // deslocamento grande: a parte sem prior copia a observação
  const q = new MaskPipeline(N);
  q.integrate(z, null, { frameId: 0 });
  q.integrate(one, shift(0.9, 0), { frameId: 1 });
  near(q.state[8 * N + N - 1], 1, 1e-6, 'sem prior -> observação direta');
});

test('fusão: rastreio perdido descarta o estado antigo', () => {
  const N = 16, p = new MaskPipeline(N), one = new Float32Array(N * N).fill(1), z = new Float32Array(N * N);
  p.integrate(one, null, { frameId: 0 });
  p.integrate(z, identity(), { frameId: 1, lost: true });
  near(p.state[50], 0, 1e-9);
});

test('exclusão por toque acompanha a cena e some do desenho', () => {
  const N = 48, p = new MaskPipeline(N), one = new Float32Array(N * N).fill(1);
  p.integrate(one, null, { frameId: 0 });
  const region = new Uint8Array(N * N);
  for (let y = 20; y < 28; y++) for (let x = 20; x < 28; x++) region[y * N + x] = 1;
  const n = p.addExclusion(region, identity());
  assert.ok(n >= 60 && n <= 70);
  let out = p.render(identity());
  assert.equal(out[24 * N + 24], 0); assert.equal(out[24 * N + 5], 255);
  // a câmera anda 8 px: a exclusão vai junto (u_estado = u + 8/N  =>  exclusão aparece 8 px à esquerda)
  out = p.render(shift(8 / N, 0));
  assert.equal(out[24 * N + 16], 0); assert.equal(out[24 * N + 24], 255);
  // nova observação (outro quadro): a exclusão continua sobre o mesmo ponto da cena
  p.integrate(one, shift(8 / N, 0), { frameId: 1 });
  out = p.render(identity());
  assert.equal(out[24 * N + 16], 0);
  p.clearExclusions();
  assert.equal(p.render(identity())[24 * N + 16], 255);
});

test('seleção de uma parede acompanha o movimento (semente transformada)', () => {
  const N = 64, p = new MaskPipeline(N), obs = new Float32Array(N * N);
  for (let y = 4; y < 60; y++) for (let x = 0; x < 64; x++) if ((x >= 4 && x <= 24) || (x >= 40 && x <= 60)) obs[y * N + x] = 1;
  p.integrate(obs, null, { frameId: 0 });
  assert.equal(p.selectAt(14 / N, 30 / N), true);
  let out = p.render(identity());
  assert.equal(out[30 * N + 14], 255); assert.equal(out[30 * N + 50], 0);
  // a câmera anda 3 px, nova observação do mesmo cenário deslocado
  const obs2 = new Float32Array(N * N);
  for (let y = 4; y < 60; y++) for (let x = 0; x < 64; x++) { const xs = x + 3; if ((xs >= 4 && xs <= 24) || (xs >= 40 && xs <= 60)) obs2[y * N + x] = 1; }
  p.integrate(obs2, shift(3 / N, 0), { frameId: 1 });
  out = p.render(identity());
  assert.equal(out[30 * N + 10], 255, 'continua pintando a parede escolhida');
  assert.equal(out[30 * N + 46], 0, 'a outra parede continua sem tinta');
  p.clearSelection();
  p.integrate(obs2, identity(), { frameId: 2 });
  assert.equal(p.render(identity())[30 * N + 46], 255);
});

test('pincel apaga e restaura (revisão)', () => {
  const N = 64, p = new MaskPipeline(N), obs = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < 40; x++) obs[y * N + x] = 1;
  p.integrate(obs, null, { frameId: 0 });
  p.brush(14 / N, 30 / N, 0.05, false);
  near(p.finalMask()[30 * N + 14], 0, 1e-6);
  p.brush(50 / N, 30 / N, 0.03, true);
  near(p.finalMask()[30 * N + 50], 1, 1e-6);
  p.clearEdits();
  near(p.finalMask()[30 * N + 14], 1, 1e-6);
  assert.equal(p.finalMask()[30 * N + 50], 0);
});

test('erosão: tira uma margem junto de objetos mas não da borda do quadro', () => {
  const n = 20, src = new Uint8Array(n * n), tmp = new Uint8Array(n * n), out = new Uint8Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < 12; x++) src[y * n + x] = 255;      // pintado à esquerda, objeto à direita
  erodeU8(src, n, 2, tmp, out);
  assert.equal(out[10 * n + 9], 255); assert.equal(out[10 * n + 10], 0); assert.equal(out[10 * n + 11], 0);
  assert.equal(out[10 * n + 0], 255, 'a borda do quadro não é comida');
  assert.equal(out[0 * n + 5], 255);
});

test('seleção de região (componente conexo) e estimador de luz', () => {
  const N = 64, m = new Float32Array(N * N);
  for (let y = 4; y <= 60; y++) for (let x = 0; x < N; x++) if ((x >= 4 && x <= 24) || (x >= 40 && x <= 60)) m[y * N + x] = 1;
  const sel = selectRegion(m, N, 14 / N, 30 / N);
  assert.equal(sel[30 * N + 14], 1); assert.equal(sel[30 * N + 50], 0);
  assert.equal(selectRegion(m, N, 32 / N, 2 / N, 0.4, 2), null);
  const est = new LightingEstimator();
  const rgba = new Uint8ClampedArray(512 * 512 * 4).fill(128);
  est.update(rgba, new Float32Array(192 * 192).fill(1), 192);
  near(est.wallMeanLuma, lumaLinear(SRGB_TO_LINEAR[128], SRGB_TO_LINEAR[128], SRGB_TO_LINEAR[128]), 1e-3);
  const before = est.wallMeanLuma;
  est.update(rgba, new Float32Array(192 * 192), 192);
  assert.equal(est.wallMeanLuma, before);
});
