import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseCatalog } from '../src/catalog.js';
import { hexToOklab, oklabToLch, oklabDistance, linearToOklab, srgbToLinear, hexToRgb } from '../src/core/color.js';
import { TONES, toneOf, buildPalette, filterPalette, groupByTone, lineFor, findEntry, normalizeText, entryKey } from '../src/core/palette.js';

const catalog = parseCatalog(JSON.parse(readFileSync(new URL('../../shared/assets/catalog/vivacril_catalog.json', import.meta.url), 'utf8')));
const palette = buildPalette(catalog);
const total = catalog.reduce((n, p) => n + p.colors.length, 0);
const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg ?? ''} esperado ${b}, veio ${a}`);
const byName = (name, hex) => palette.find((e) => e.name === name && (!hex || e.hex === hex));

// ---------- Oklab ----------
test('Oklab: branco, preto e cinza médio (valores de referência de Björn Ottosson)', () => {
  const [L, a, b] = hexToOklab('#FFFFFF');
  near(L, 1, 1e-3); near(a, 0, 1e-3); near(b, 0, 1e-3);
  const k = hexToOklab('#000000');
  near(k[0], 0, 1e-6);
  near(hexToOklab('#808080')[0], 0.5981, 2e-3);           // 128/255 em sRGB ~ L 0,598
  const red = oklabToLch(hexToOklab('#FF0000'));          // vermelho puro: L 0,628, C 0,258, matiz ~29°
  near(red.L, 0.628, 2e-3); near(red.C, 0.2577, 2e-3); near(red.h, 29.2, 0.5);
});

test('Oklab: o matiz é 0..360 e a distância é simétrica e nula entre iguais', () => {
  for (const hex of ['#0000FF', '#00FF00', '#FF00FF', '#123456']) {
    const { h } = oklabToLch(hexToOklab(hex));
    assert.ok(h >= 0 && h < 360, hex);
  }
  const p = hexToOklab('#C83738'), q = hexToOklab('#496B88');
  assert.equal(oklabDistance(p, p), 0);
  near(oklabDistance(p, q), oklabDistance(q, p), 1e-12);
  const [r, g, b] = hexToRgb('#725E54').map(srgbToLinear);
  const viaLinear = linearToOklab(r, g, b);
  hexToOklab('#725E54').forEach((v, i) => near(v, viaLinear[i], 1e-12));
});

// ---------- paleta ----------
test('paleta: cada cor do catálogo aparece uma vez (hex + nome) e lembra todas as linhas em que existe', () => {
  assert.equal(new Set(palette.map((e) => e.key)).size, palette.length);
  assert.equal(palette.reduce((n, e) => n + e.lines.length, 0), total);          // nada se perde: 226 entradas viram 118 cores
  assert.ok(palette.length < total && palette.length > 100, `cores únicas: ${palette.length}`);
  const neve = byName('Branco Neve');
  assert.equal(neve.hex, '#FFFFFF');
  assert.equal(neve.lines.length, 4);                                            // Látex + 3 texturas
  assert.deepEqual(neve.lines.map((l) => l.product.id), ['latex-fosco', 'arenatto-fosco-cristal', 'grafiato', 'textura-acrilica']);
});

test('paleta: mesmo nome com tons diferentes são cores diferentes e ficam marcadas como ambíguas', () => {
  const pratas = palette.filter((e) => e.name === 'Prata');
  assert.ok(pratas.length >= 3 && new Set(pratas.map((e) => e.hex)).size === pratas.length);
  assert.ok(pratas.every((e) => e.ambiguous));
  assert.equal(byName('Branco Neve').ambiguous, false);
  const titanio = byName('Titânio'), cinzaPiso = byName('Cinza', '#606869');
  assert.equal(titanio.hex, cinzaPiso.hex);                                      // mesmo hex, nomes diferentes: duas entradas
  assert.notEqual(titanio.key, cinzaPiso.key);
});

test('paleta: findEntry e lineFor escolhem a linha certa para aplicar', () => {
  const grafiato = catalog.find((p) => p.id === 'grafiato');
  const cafe = grafiato.colors.find((c) => c.name === 'Café');
  const e = findEntry(palette, cafe);
  assert.equal(e.name, 'Café');
  assert.equal(lineFor(e, grafiato).product, grafiato);                          // a linha atual, se tiver a cor
  const perolizado = catalog.find((p) => p.id === 'arenatto-perolizado');
  assert.equal(lineFor(e, perolizado).product.id, 'latex-fosco');                // senão, a primeira linha que a tenha
  assert.equal(findEntry(palette, { hex: '#010203', name: 'Inexistente' }), null);
  assert.equal(entryKey({ hex: '#a19a91', name: 'X' }), entryKey({ hex: '#A19A91', name: 'X' }));   // hex sem diferença de maiúsculas
});

// ---------- famílias de tom ----------
test('tons: todas as famílias têm cores e cada cor cai em exatamente uma', () => {
  const ids = new Set(TONES.map((t) => t.id));
  assert.equal(ids.size, TONES.length);
  for (const e of palette) assert.ok(ids.has(e.tone), `${e.name} ${e.hex} -> ${e.tone}`);
  for (const t of TONES) assert.ok(palette.some((e) => e.tone === t.id), `família vazia: ${t.id}`);
  const grupos = groupByTone(palette);
  assert.equal(grupos.reduce((n, g) => n + g.entries.length, 0), palette.length);
  assert.deepEqual(grupos.map((g) => g.tone.id), TONES.map((t) => t.id));          // ordem fixa das famílias
});

test('tons: cores conhecidas caem no grupo que o nome promete', () => {
  const tone = (name, hex) => byName(name, hex).tone;
  assert.equal(tone('Branco Neve'), 'brancos');
  assert.equal(tone('Branco Refletivo'), 'brancos');
  assert.equal(tone('Branco Gelo'), 'brancos');
  assert.equal(tone('Pérola', '#EFE0CA'), 'brancos');                              // creme muito claro
  assert.equal(tone('Dia de Chuva'), 'cinzas');
  assert.equal(tone('Cinza Geada'), 'cinzas');
  assert.equal(tone('Preto Absoluto'), 'pretos');
  assert.equal(tone('Preto'), 'pretos');
  assert.equal(tone('Grafite Lapiseira'), 'pretos');
  assert.equal(tone('Marfim'), 'beges');
  assert.equal(tone('Camurça', '#CCB997'), 'beges');
  assert.equal(tone('Café'), 'beges');
  assert.equal(tone('Marrom'), 'beges');
  assert.equal(tone('Vermelho Rustico'), 'vermelhos');
  assert.equal(tone('Goiaba'), 'vermelhos');
  assert.equal(tone('Flocos de Milho'), 'amarelos');
  assert.equal(tone('Amarelo Demarcação'), 'amarelos');
  assert.equal(tone('Verde Kiwi'), 'verdes');
  assert.equal(tone('Verde Musgo'), 'verdes');
  assert.equal(tone('Alecrim'), 'verdes');
  assert.equal(tone('Azul Profundo'), 'azuis');
  assert.equal(tone('Azul Médio'), 'azuis');
  assert.equal(tone('Berinjela'), 'azuis');                                        // violeta suave
});

test('tons: toneOf em cores extremas (independente do catálogo)', () => {
  const of = (hex) => toneOf(oklabToLch(hexToOklab(hex)));
  assert.equal(of('#FFFFFF'), 'brancos');
  assert.equal(of('#000000'), 'pretos');
  assert.equal(of('#808080'), 'cinzas');
  assert.equal(of('#FF0000'), 'vermelhos');
  assert.equal(of('#FFA500'), 'amarelos');                                         // laranja vai com amarelo/dourado
  assert.equal(of('#E8590C'), 'vermelhos');                                        // laranja queimado vai com terracota
  assert.equal(of('#FFFF00'), 'amarelos');
  assert.equal(of('#00A000'), 'verdes');
  assert.equal(of('#0000FF'), 'azuis');
  assert.equal(of('#800080'), 'azuis');
  assert.equal(of('#FF69B4'), 'vermelhos');                                        // rosa
});

test('grupos: dentro de cada família, da mais clara para a mais escura', () => {
  for (const g of groupByTone(palette)) {
    for (let i = 1; i < g.entries.length; i++) assert.ok(g.entries[i - 1].L >= g.entries[i].L - 1e-12, `${g.tone.id}: ${g.entries[i - 1].name} antes de ${g.entries[i].name}`);
  }
});

// ---------- busca ----------
test('busca: sem acento, sem maiúsculas, por nome, linha ou família', () => {
  assert.equal(normalizeText('  Algodão EGÍPCIO '), 'algodao egipcio');
  const nomes = (q, opts) => filterPalette(palette, { query: q, ...opts }).map((e) => e.name);
  assert.deepEqual(nomes('algodao egipcio'), ['Algodão Egípcio']);
  assert.ok(nomes('CINZA').includes('Cinza Geada'));
  assert.ok(nomes('verde').includes('Verde Kiwi') && nomes('verde').includes('Wasabi'));   // Wasabi: pela família "Verdes"
  assert.ok(nomes('cimento').includes('Cor Cimento') && nomes('cimento').length > 5);        // pela linha "Cimento Queimado"
  assert.deepEqual(nomes('kiwi verde'), ['Verde Kiwi']);                                      // todas as palavras, em qualquer ordem
  assert.deepEqual(nomes('xyzxyz'), []);
  assert.equal(filterPalette(palette).length, palette.length);                                // sem filtro: tudo
  assert.ok(nomes('', { tone: 'pretos' }).every((n) => byName(n) && byName(n).tone === 'pretos'));
  assert.deepEqual(nomes('kiwi', { tone: 'brancos' }), []);                                   // família e texto se somam
});
