import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseCatalog } from '../src/catalog.js';
import { Prefs, PREFS_KEY, MAX_RECENTS, MAX_FAVORITES, refOf, resolveRefs, safeStorage } from '../src/core/prefs.js';

const catalog = parseCatalog(JSON.parse(readFileSync(new URL('../../shared/assets/catalog/vivacril_catalog.json', import.meta.url), 'utf8')));

class MemStorage {
  constructor(init = {}) { this.m = new Map(Object.entries(init)); }
  getItem(k) { return this.m.has(k) ? this.m.get(k) : null; }
  setItem(k, v) { this.m.set(k, String(v)); }
  removeItem(k) { this.m.delete(k); }
}
const R = (p, c) => ({ p, c });

test('favoritas: alterna, a mais nova vem primeiro e sobrevive a reabrir o app', () => {
  const st = new MemStorage();
  const a = new Prefs(st);
  assert.equal(a.toggleFavorite(R('grafiato', 'Café')), true);
  assert.equal(a.toggleFavorite(R('latex-fosco', 'Branco Neve')), true);
  assert.deepEqual(a.favorites, [R('latex-fosco', 'Branco Neve'), R('grafiato', 'Café')]);
  assert.equal(a.isFavorite(R('grafiato', 'Café')), true);
  assert.equal(a.isFavorite(R('grafiato', 'Marfim')), false);
  const b = new Prefs(st);                                                    // "reabriu o app"
  assert.deepEqual(b.favorites, a.favorites);
  assert.equal(b.toggleFavorite(R('grafiato', 'Café')), false);               // desfavoritar
  assert.deepEqual(new Prefs(st).favorites, [R('latex-fosco', 'Branco Neve')]);
});

test('recentes: a mais recente primeiro, sem repetir, no máximo 12', () => {
  const p = new Prefs(new MemStorage());
  p.pushRecent(R('a', '1')); p.pushRecent(R('a', '2')); p.pushRecent(R('a', '1'));
  assert.deepEqual(p.recents, [R('a', '1'), R('a', '2')]);                    // repetida sobe para o início, sem duplicar
  for (let i = 0; i < 30; i++) p.pushRecent(R('b', String(i)));
  assert.equal(p.recents.length, MAX_RECENTS);
  assert.deepEqual(p.recents[0], R('b', '29'));
  assert.ok(!p.recents.some((r) => r.p === 'a'));                             // as mais antigas saíram
});

test('favoritas: limite de 60 descarta as mais antigas', () => {
  const p = new Prefs(new MemStorage());
  for (let i = 0; i < MAX_FAVORITES + 5; i++) p.toggleFavorite(R('x', String(i)));
  assert.equal(p.favorites.length, MAX_FAVORITES);
  assert.deepEqual(p.favorites[0], R('x', String(MAX_FAVORITES + 4)));
  assert.ok(!p.isFavorite(R('x', '0')));
});

test('sem armazenamento (janela privada), ou com erro ao ler/gravar: continua funcionando na memória', () => {
  const sem = new Prefs(null);
  assert.equal(sem.toggleFavorite(R('a', '1')), true);
  assert.equal(sem.isFavorite(R('a', '1')), true);
  sem.pushRecent(R('a', '1'));
  assert.equal(sem.recents.length, 1);

  const quebrado = { getItem() { throw new Error('bloqueado'); }, setItem() { throw new Error('cheio'); }, removeItem() { throw new Error('x'); } };
  const q = new Prefs(quebrado);
  assert.deepEqual(q.favorites, []);
  assert.doesNotThrow(() => { q.toggleFavorite(R('a', '1')); q.pushRecent(R('a', '2')); });
  assert.equal(q.isFavorite(R('a', '1')), true);
});

test('dados guardados corrompidos ou de outro formato são ignorados', () => {
  assert.deepEqual(new Prefs(new MemStorage({ [PREFS_KEY]: '{não é json' })).favorites, []);
  assert.deepEqual(new Prefs(new MemStorage({ [PREFS_KEY]: '[1,2,3]' })).favorites, []);
  const misto = new Prefs(new MemStorage({ [PREFS_KEY]: JSON.stringify({ f: [R('a', '1'), null, { p: 5, c: 'x' }, R('a', '1'), 'lixo', R('b', '2')], r: 'nada' }) }));
  assert.deepEqual(misto.favorites, [R('a', '1'), R('b', '2')]);              // só as válidas, sem duplicar
  assert.deepEqual(misto.recents, []);
});

test('resolveRefs: vira {product, color} do catálogo e ignora cores que saíram dele', () => {
  const grafiato = catalog.find((p) => p.id === 'grafiato');
  const cafe = grafiato.colors.find((c) => c.name === 'Café');
  const res = resolveRefs([refOf(grafiato, cafe), R('linha-que-sumiu', 'X'), R('grafiato', 'Cor que sumiu')], catalog);
  assert.equal(res.length, 1);
  assert.equal(res[0].product, grafiato);
  assert.equal(res[0].color, cafe);
});

test('safeStorage: em Node (sem localStorage) devolve null em vez de quebrar', () => {
  assert.doesNotThrow(() => safeStorage());
});
