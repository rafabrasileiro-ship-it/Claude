import test from 'node:test';
import assert from 'node:assert/strict';
import { clampSplit, knobCenter, grabOffset, dragSplit, nudgeSplit, GRAB_PX, EDGE_MARGIN, SNAP_PX, CENTER_SNAP_PX, KEY_STEP, KEY_STEP_BIG } from '../src/core/divider.js';

const W = 390;
const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg ?? ''} esperado ${b}, veio ${a}`);

test('clampSplit: limita a 0..1 e trata valores inválidos como o meio', () => {
  assert.equal(clampSplit(-3), 0);
  assert.equal(clampSplit(7), 1);
  assert.equal(clampSplit(0.37), 0.37);
  assert.equal(clampSplit(NaN), 0.5);
  assert.equal(clampSplit(undefined), 0.5);
});

test('knobCenter: acompanha a linha no meio e fica dentro da tela nas bordas', () => {
  near(knobCenter(0.5, W), 195, 1e-9);
  near(knobCenter(0.3, W), 117, 1e-9);
  assert.equal(knobCenter(0, W), EDGE_MARGIN);
  assert.equal(knobCenter(1, W), W - EDGE_MARGIN);
  assert.equal(knobCenter(0.02, W), EDGE_MARGIN);          // 7,8 px: a alça não sai da tela
  assert.equal(knobCenter(0.98, W), W - EDGE_MARGIN);
  assert.equal(knobCenter(0.5, 60), 30);                    // tela mais estreita que duas margens: no meio
  assert.equal(knobCenter(0.5, 0), 0);                      // ainda sem layout: não vira NaN
});

test('grabOffset: pega perto da linha/alça, ignora o resto', () => {
  assert.equal(grabOffset(195, 0.5, W), 0);
  assert.equal(grabOffset(195 + 30, 0.5, W), 30);
  assert.equal(grabOffset(195 - GRAB_PX, 0.5, W), -GRAB_PX);
  assert.equal(grabOffset(195 + GRAB_PX + 1, 0.5, W), null);
  assert.equal(grabOffset(20, 0.5, W), null);
  assert.equal(grabOffset(100, 0.5, 0), null);
});

test('grabOffset: com a divisória na borda, a alça visível é o alvo (e a linha também)', () => {
  assert.equal(grabOffset(EDGE_MARGIN, 0, W), 0);           // centro da alça
  assert.equal(grabOffset(EDGE_MARGIN + 25, 0, W), 25);
  assert.equal(grabOffset(5, 0, W), 5);                     // mais perto da linha (x=0) do que da alça: pega a linha
  assert.equal(grabOffset(W - EDGE_MARGIN, 1, W), 0);
  assert.equal(grabOffset(W - EDGE_MARGIN - 25, 1, W), -25);
  assert.equal(grabOffset(EDGE_MARGIN + GRAB_PX + 1, 0, W), null);
  assert.equal(grabOffset(W / 2, 0, W), null);
});

test('dragSplit: sem pulo — pegar com o dedo deslocado mantém a divisória onde estava', () => {
  for (const s of [0.2, 0.35, 0.5, 0.63, 0.8]) {
    for (const off of [-35, -10, 0, 12, 33]) {
      const x = s * W + off;
      const g = grabOffset(x, s, W);
      assert.notEqual(g, null, `s=${s} off=${off}`);
      near(dragSplit(x, g, W), s, 1e-9, `s=${s} off=${off}`);
    }
  }
});

test('dragSplit: a divisória anda junto com o dedo, pixel a pixel', () => {
  const x0 = 0.5 * W + 18, g = grabOffset(x0, 0.5, W);
  near(dragSplit(x0 + 100, g, W) * W - 0.5 * W, 100, 1e-9);
  near(dragSplit(x0 - 120, g, W) * W - 0.5 * W, -120, 1e-9);
});

test('dragSplit: ímã nas bordas leva a 0 (tudo pintado) e 1 (tudo original)', () => {
  assert.equal(dragSplit(0, 0, W), 0);
  assert.equal(dragSplit(SNAP_PX, 0, W), 0);
  assert.ok(dragSplit(SNAP_PX + 1, 0, W) > 0);
  assert.equal(dragSplit(W, 0, W), 1);
  assert.equal(dragSplit(W - SNAP_PX, 0, W), 1);
  assert.ok(dragSplit(W - SNAP_PX - 1, 0, W) < 1);
  assert.equal(dragSplit(-80, 0, W), 0);                    // dedo fora da tela
  assert.equal(dragSplit(W + 80, 0, W), 1);
  assert.equal(dragSplit(100, 0, 0), 0.5);                  // sem layout
});

test('dragSplit: ímã no meio — perto de 50% vira 50% exato, fora da zona anda normalmente', () => {
  const mid = W / 2;
  assert.equal(dragSplit(mid, 0, W), 0.5);
  assert.equal(dragSplit(mid + CENTER_SNAP_PX, 0, W), 0.5);
  assert.equal(dragSplit(mid - CENTER_SNAP_PX, 0, W), 0.5);
  near(dragSplit(mid + CENTER_SNAP_PX + 1, 0, W), (mid + CENTER_SNAP_PX + 1) / W, 1e-12);
  near(dragSplit(mid - CENTER_SNAP_PX - 1, 0, W), (mid - CENTER_SNAP_PX - 1) / W, 1e-12);
  assert.equal(dragSplit(mid + 7 + 20, 20, W), 0.5);          // vale para a posição da divisória (dedo menos deslocamento de pega)
});

test('nudgeSplit: teclado anda de 5% em 5% (20% com Shift) e nunca sai de 0..1', () => {
  near(nudgeSplit(0.5, 1), 0.55, 1e-9);
  near(nudgeSplit(0.5, -1), 0.45, 1e-9);
  near(nudgeSplit(0.5, 1, KEY_STEP_BIG), 0.7, 1e-9);
  assert.equal(nudgeSplit(0.97, 1), 1);
  assert.equal(nudgeSplit(0.02, -1), 0);
  assert.equal(nudgeSplit(NaN, 1), 0.55);
  let s = 0.5; for (let i = 0; i < 12; i++) s = nudgeSplit(s, -1);
  assert.equal(s, 0);
  assert.equal(KEY_STEP, 0.05);
});

test('dragSplit: é monótono e sempre fica entre 0 e 1', () => {
  let prev = -1;
  for (let x = -50; x <= W + 50; x += 1) {
    const v = dragSplit(x, 7, W);
    assert.ok(v >= 0 && v <= 1, `x=${x} v=${v}`);
    assert.ok(v >= prev, `x=${x}`);
    prev = v;
  }
});

test('da borda: pegar a alça e arrastar para dentro não "salta" além do ímã', () => {
  // divisória em 0 (alça em x=40): o dedo pega a alça no centro e puxa para a direita
  const g = grabOffset(EDGE_MARGIN, 0, W);
  assert.equal(g, 0);
  assert.equal(dragSplit(EDGE_MARGIN + 2, g, W), 0);        // ainda dentro do ímã
  const v = dragSplit(EDGE_MARGIN + 30, g, W);
  near(v * W, EDGE_MARGIN + 30, 1e-9);                      // depois disso a linha acompanha o dedo exatamente
  // e a alça fica debaixo do dedo
  near(knobCenter(v, W), EDGE_MARGIN + 30, 1e-9);
});

test('de uma borda à outra: dá para atravessar a tela inteira e voltar', () => {
  let split = 0.5, grab = grabOffset(0.5 * W, split, W);
  for (const x of [300, 380, 389]) { split = dragSplit(x, grab, W); }
  assert.equal(split, 1);
  grab = grabOffset(knobCenter(split, W), split, W);        // pega a alça na borda direita
  assert.equal(grab, 0);
  for (const x of [200, 90, 20]) { split = dragSplit(x, grab, W); }
  assert.equal(split, 0);
});
