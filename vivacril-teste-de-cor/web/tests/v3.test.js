import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { SurfacePaints } from '../src/core/paints.js';
import { zoomBy, NO_ZOOM, MAX_ZOOM } from '../src/core/zoom.js';
import { suggestCompare } from '../src/core/compare.js';
import { buildPalette, entryKey } from '../src/core/palette.js';
import { parseCatalog } from '../src/catalog.js';
import { quoteMessage } from '../src/config.js';
import { pack, unpack } from '../src/storage/projects.js';
import { LiveSegmentation } from '../src/core/live.js';
import { CLASS } from '../src/core/surfaces.js';
import { apply, identity } from '../src/core/transform.js';
import { SW, SH, trackRun, replayTracker, probsFrom } from './helpers/sim.js';

const products = parseCatalog(JSON.parse(fs.readFileSync(new URL('../../shared/assets/catalog/vivacril_catalog.json', import.meta.url))));
const palette = buildPalette(products), [P, Q] = products, [a, b, c] = P.colors;
const near = (x, y, eps, msg) => assert.ok(Math.abs(x - y) <= eps, `${msg || ''} esperado ${y}±${eps}, veio ${x}`);

// ---------- uma cor por superfície ----------
test('com uma superfície, a cor é dela; a recém-marcada começa com a cor da tela', () => {
  const s = new SurfacePaints({ wall: true });
  s.pick(P, a); assert.equal(s.multi, false);
  s.setEnabled({ wall: true, ceiling: true });
  assert.equal(s.map.ceiling.color, a); assert.equal(s.active, 'wall');
});

test('com duas, cada cor escolhida vale só para a superfície ativa, e sobrevive a desmarcar e marcar', () => {
  const s = new SurfacePaints({ wall: true });
  s.pick(P, a); s.setEnabled({ wall: true, ceiling: true });
  s.activate('ceiling'); s.pick(P, b);
  assert.deepEqual(s.entries().map((e) => e.color), [a, b]);
  s.setEnabled({ wall: true }); assert.equal(s.active, 'wall'); s.pick(P, c);
  s.setEnabled({ wall: true, ceiling: true });
  assert.deepEqual(s.entries().map((e) => e.color), [c, b]);
  assert.equal(s.activate('floor'), false, 'piso não está marcado');
  assert.deepEqual(s.layers().map((l) => l.color), [c, b, c], 'camada desmarcada repete a ativa');
});

test('ida e volta das referências; cor fora do catálogo é ignorada', () => {
  const s = new SurfacePaints({ wall: true, floor: true });
  s.pick(P, a); s.activate('floor'); s.pick(Q, Q.colors[0]);
  const t = new SurfacePaints({ wall: true, floor: true }); t.pick(P, c);
  t.fromRefs({ ...s.toRefs(), ceiling: { p: 'x', c: 'y' } }, products);
  assert.equal(t.map.wall.color, a); assert.equal(t.map.floor.product, Q); assert.equal(t.map.ceiling, null);
});

test('orçamento: cores diferentes ganham uma linha por superfície; iguais mantêm o texto de sempre', () => {
  const it = (surface, color) => ({ surface, color, line: 'Grafiato', url: 'https://x/g' });
  const two = quoteMessage({ color: 'A', line: 'Grafiato', items: [it('wall', 'A'), it('ceiling', 'B')] });
  assert.match(two, /• Parede: A \(Grafiato\)\n• Teto: B \(Grafiato\)\n• Área aproximada: ____ m²\n• Produto: https:\/\/x\/g$/);
  assert.match(quoteMessage({ color: 'A', line: 'Grafiato', surfaces: { wall: true, ceiling: true }, items: [it('wall', 'A'), it('ceiling', 'A')] }), /Testei a cor A da linha Grafiato[\s\S]*parede e teto/);
});

// ---------- zoom ----------
test('o ponto sob os dedos fica parado ao dar zoom, e a vista não sai da imagem', () => {
  const at = (z, n) => z.x + (n - 0.5) / z.s, z = zoomBy(NO_ZOOM, 2.5, 0.7, 0.4);
  near(at(z, 0.7), 0.7, 1e-9); near(at(zoomBy(z, 1.3, 0.2, 0.5), 0.2), at(z, 0.2), 1e-9);
  const far = zoomBy(z, 1, 0.5, 0.5, 9, -9);
  near(far.x, 0.5 / far.s, 1e-9); near(far.y, 1 - 0.5 / far.s, 1e-9);
  assert.equal(zoomBy(z, 100).s, MAX_ZOOM); assert.deepEqual(zoomBy(z, 0.01), { ...NO_ZOOM });
});

// ---------- comparar ----------
test('sugestões: a atual primeiro, depois as guardadas, depois vizinhas; sem repetir tom', () => {
  const fav = { product: P, color: P.colors[10] };
  const s = suggestCompare(palette, a, [fav, { product: P, color: a }], 4, P);
  assert.equal(s.length, 4); assert.equal(s[0].key, entryKey(a)); assert.equal(s[1].key, entryKey(fav.color));
  assert.equal(new Set(s.map((e) => e.hex)).size, 4);
  assert.ok(s.slice(2).every((e) => e.lines.some((l) => l.product === P)), 'as vizinhas existem na linha atual');
});

// ---------- meus testes ----------
test('pack/unpack devolve os mesmos bytes e comprime máscaras', async () => {
  const m = new Uint8Array(512 * 512).fill(255, 1000, 90000), p = await pack(m);
  assert.deepEqual(await unpack(p), m); assert.ok(p.data.length < m.length / 50, `${p.data.length} bytes`);
  const e = new Int8Array([-1, 0, 1]), u = await unpack(await pack(e));
  assert.deepEqual(new Int8Array(u.buffer, u.byteOffset, u.length), e);
});

// ---------- textura presa à parede ----------
test('a textura acompanha a cena: um ponto da parede cai sempre no mesmo lugar do desenho', () => {
  const { Ts, frames, results } = trackRun(1, 2), live = new LiveSegmentation({ size: 32 });
  live.tracker = replayTracker(results);
  let base = null, stuck = 0, loose = 0;
  for (let i = 0; i < Ts.length; i++) {
    live.onFrame(frames[i], SW, SH);
    const M = live.sceneMatrix(), W = apply(Ts[i], 0.5, 0.5);       // W: ponto do mundo no centro da tela
    base ||= { M, T: Ts[i] };
    const [bx, by] = apply(base.T, 0.5, 0.5), p = apply(M, 0.5, 0.5), o = apply(base.M, 0.5, 0.5);
    stuck = Math.max(stuck, Math.hypot((p[0] - o[0] - (W[0] - bx)) * SW, (p[1] - o[1] - (W[1] - by)) * SH));
    loose = Math.max(loose, Math.hypot((W[0] - bx) * SW, (W[1] - by) * SH));
  }
  assert.ok(loose > 8, `a câmera andou ${loose.toFixed(1)} px`); assert.ok(stuck < loose * 0.25, `escorregou ${stuck.toFixed(2)} px de ${loose.toFixed(1)}`);
});

test('rastreio perdido: a textura é ancorada de novo, sem valores absurdos', () => {
  const live = new LiveSegmentation({ size: 32 });
  live.tracker = { reset() {}, track: () => ({ D: new Float64Array([1, 0, 0.1, 0, 1, 0, 0, 0, 1]), ok: live._ok, motion: 0 }) };
  live._ok = true; for (let i = 0; i < 3; i++) { live.onFrame(null, 1, 1); live.sceneMatrix(); }
  near(live.sceneMatrix()[2], 0.2, 1e-9);
  live._ok = false; live.onFrame(null, 1, 1); assert.deepEqual(live.sceneMatrix(), identity());
});

test('ao vivo, teto e parede chegam à GPU como frações separadas', () => {
  const live = new LiveSegmentation({ size: 64 }), probs = probsFrom((x, y) => ({ [y < 12 ? CLASS.CEILING : CLASS.WALL]: 0.97 }));
  live.setEnabled({ wall: true, ceiling: true });
  live.onProbs(live.begin(), probs);
  const rg = live.renderShares(), at = (y) => rg[2 * (y * 64 + 30)];
  assert.ok(at(8) > 230 && at(50) < 25); assert.equal(rg[1], 0);
  live.setEnabled({ wall: true }); assert.equal(live.renderShares(), null);
});
