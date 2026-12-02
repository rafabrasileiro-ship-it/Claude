import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseCatalog } from '../src/catalog.js';
import { hexToRgb, srgbToLinear } from '../src/core/color.js';
import { buildPalette } from '../src/core/palette.js';
import { patchRadius, samplePatchLinear, linearToHex, nearestColors, matchLevel, MATCH_VERY_CLOSE, MATCH_CLOSE } from '../src/core/dropper.js';

const catalog = parseCatalog(JSON.parse(readFileSync(new URL('../../shared/assets/catalog/vivacril_catalog.json', import.meta.url), 'utf8')));
const palette = buildPalette(catalog);
const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg ?? ''} esperado ${b}, veio ${a}`);
const lin = (hex) => hexToRgb(hex).map(srgbToLinear);

function solid(w, h, [r, g, b]) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) { data[i * 4] = r; data[i * 4 + 1] = g; data[i * 4 + 2] = b; data[i * 4 + 3] = 255; }
  return { data, width: w, height: h };
}

// ---------- leitura da cor ----------
test('janela de leitura: raio proporcional à imagem, com mínimo', () => {
  assert.equal(patchRadius(1280, 720), 14);
  assert.equal(patchRadius(200, 100), 6);
  assert.ok(patchRadius(4000, 3000) > patchRadius(1280, 720));
});

test('samplePatchLinear: cor uniforme volta como a mesma cor linear', () => {
  const img = solid(64, 48, [200, 100, 50]);
  const s = samplePatchLinear(img, 0.5, 0.5, 6);
  near(s[0], srgbToLinear(200 / 255), 1e-6); near(s[1], srgbToLinear(100 / 255), 1e-6); near(s[2], srgbToLinear(50 / 255), 1e-6);
});

test('samplePatchLinear: a média é feita em LINEAR (metade preto e metade branco dá 0,5 linear, não 0,5 sRGB)', () => {
  const img = solid(20, 10, [0, 0, 0]);
  for (let y = 0; y < 10; y++) for (let x = 10; x < 20; x++) { const o = (y * 20 + x) * 4; img.data[o] = img.data[o + 1] = img.data[o + 2] = 255; }
  const s = samplePatchLinear(img, 0.5, 0.5, 4);                              // janela 9x9 centrada na divisa x=10 (colunas 6..14)
  assert.ok(s[0] > 0.3 && s[0] < 0.7, String(s[0]));                           // ~5/9 de branco; em sRGB seria ~0,26 de média
  near(s[0], s[1], 1e-12);
});

test('samplePatchLinear: perto da borda a janela é cortada e ponto fora da imagem não quebra', () => {
  const img = solid(30, 30, [255, 255, 255]);
  const canto = samplePatchLinear(img, 0, 0, 10);
  near(canto[0], 1, 1e-9);
  assert.equal(samplePatchLinear(img, 5, 5, 3), null);                         // totalmente fora
});

test('linearToHex: ida e volta com o hex', () => {
  for (const hex of ['#FFFFFF', '#000000', '#C83738', '#496B88', '#9D958A']) {
    const [r, g, b] = lin(hex);
    assert.equal(linearToHex(r, g, b), hex);
  }
  assert.equal(linearToHex(2, -1, 0.5), '#FF00BC');                            // fora de 0..1 é limitado
});

// ---------- cor mais parecida ----------
test('conta-gotas: ler exatamente a cor de uma tinta devolve essa tinta, "muito parecida"', () => {
  for (const nome of ['Vermelho Rustico', 'Azul Profundo', 'Verde Kiwi', 'Flocos de Milho', 'Café', 'Preto Absoluto', 'Algodão Egípcio']) {
    const e = palette.find((x) => x.name === nome);
    const r = nearestColors(palette, lin(e.hex));
    assert.equal(r[0].entry.hex, e.hex, nome);
    near(r[0].dE, 0, 1e-9, nome);
    assert.equal(r[0].level, 'muito');
  }
});

test('conta-gotas: devolve 3 cores diferentes (sem repetir o mesmo hex), da mais próxima à mais distante', () => {
  const r = nearestColors(palette, lin('#B9AF9C'));
  assert.equal(r.length, 3);
  assert.equal(new Set(r.map((x) => x.entry.hex)).size, 3);
  assert.ok(r[0].dE <= r[1].dE && r[1].dE <= r[2].dE);
  assert.equal(r[0].entry.hex, '#B9AF9C');                                      // Galho Seco
  assert.equal(nearestColors(palette, lin('#B9AF9C'), { n: 5 }).length, 5);
});

test('conta-gotas: uma cor que o catálogo não tem fica com a mais próxima e é só "aproximada"', () => {
  const r = nearestColors(palette, lin('#FF00FF'));                             // magenta puro
  assert.equal(r[0].level, 'aproximada');
  assert.ok(r[0].dE > MATCH_CLOSE);
  const rosa = nearestColors(palette, lin('#D08080'));
  assert.ok(['vermelhos', 'beges'].includes(rosa[0].entry.tone), rosa[0].entry.tone);
});

test('conta-gotas: um verde "de camisa" acha um verde, e um azul acha um azul (não um cinza)', () => {
  assert.equal(nearestColors(palette, lin('#4F9A3A'))[0].entry.tone, 'verdes');
  assert.equal(nearestColors(palette, lin('#2F6F9F'))[0].entry.tone, 'azuis');
  assert.equal(nearestColors(palette, lin('#F5CB35'))[0].entry.tone, 'amarelos');
});

test('conta-gotas: um pouco de ruído da câmera não muda a escolha', () => {
  const e = palette.find((x) => x.name === 'Azul Profundo');
  const [r, g, b] = lin(e.hex);
  for (const k of [0.97, 1.02, 1.04]) assert.equal(nearestColors(palette, [r * k, g * k, b * k])[0].entry.hex, e.hex);
});

test('conta-gotas: o ganho da calibração desfaz a cor da luz do cômodo', () => {
  const alvo = palette.find((x) => x.name === 'Branco Gelo');
  const [r, g, b] = lin(alvo.hex);
  const luzQuente = [r * 1.25, g * 1.0, b * 0.7];                               // a câmera vê a parede amarelada pela lâmpada
  const semCalibrar = nearestColors(palette, luzQuente)[0];
  assert.notEqual(semCalibrar.entry.hex, alvo.hex);                              // sem calibrar, erra para um bege
  const ganhos = [1 / 1.25, 1 / 1.0, 1 / 0.7];                                   // o que a folha branca mediria
  assert.equal(nearestColors(palette, luzQuente, { gains: ganhos })[0].entry.hex, alvo.hex);
});

test('conta-gotas: níveis de semelhança', () => {
  assert.equal(matchLevel(0), 'muito');
  assert.equal(matchLevel(MATCH_VERY_CLOSE - 1e-6), 'muito');
  assert.equal(matchLevel(MATCH_VERY_CLOSE), 'boa');
  assert.equal(matchLevel(MATCH_CLOSE - 1e-6), 'boa');
  assert.equal(matchLevel(MATCH_CLOSE), 'aproximada');
  assert.equal(matchLevel(0.5), 'aproximada');
});
