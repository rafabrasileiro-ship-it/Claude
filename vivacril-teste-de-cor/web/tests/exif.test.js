import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { injectExif, readExif, buildExifSegment, toAscii } from '../src/storage/exif.js';

// JPEG mínimo válido (1x1) gerado com PIL.
const TINY = new Uint8Array(fs.readFileSync(new URL('./tiny.jpg', import.meta.url)));

test('EXIF: grava e relê descrição, software e comentário (com acentos)', () => {
  const f = { description: 'Vivacril – Látex Acrílico Fosco – Branco Neve (#FFFFFF, LRV 100%)', software: 'Vivacril Teste de Cor', comment: 'Original – Açaí' };
  const out = injectExif(TINY, f);
  assert.equal(out[0], 0xff); assert.equal(out[1], 0xd8);
  const r = readExif(out);
  assert.equal(r.description, 'Vivacril - Latex Acrilico Fosco - Branco Neve (#FFFFFF, LRV 100%)');   // ASCII (padrão EXIF)
  assert.equal(r.software, 'Vivacril Teste de Cor');
  assert.equal(r.comment, 'Original – Açaí');                                                       // UserComment guarda o texto fiel
  assert.ok(out.length > TINY.length);
});

test('toAscii remove acentos e troca travessões', () => {
  assert.equal(toAscii('Açaí – Pérola'), 'Acai - Perola');
  assert.equal(toAscii('x\u{1F600}y'), 'x?y');
});

test('EXIF: substitui um APP1 anterior em vez de duplicar', () => {
  const a = injectExif(TINY, { description: 'primeiro', software: 'x' });
  const b = injectExif(a, { description: 'segundo', software: 'y' });
  assert.equal(readExif(b).description, 'segundo');
  const exifCount = Array.from(b).filter((v, i) => v === 0xff && b[i + 1] === 0xe1 && b[i + 4] === 0x45).length;
  assert.equal(exifCount, 1);
});

test('EXIF: rejeita arquivo que não é JPEG e limita o tamanho', () => {
  assert.throws(() => injectExif(new Uint8Array([1, 2, 3]), { description: 'x' }));
  assert.throws(() => buildExifSegment({ description: 'a'.repeat(70000) }));
});

test('EXIF: escreve arquivo de saída para conferência externa (PIL)', () => {
  const out = injectExif(TINY, { description: 'Vivacril – Cimento Queimado – Cinza Asfalto', software: 'Vivacril Teste de Cor', comment: 'ok' });
  fs.writeFileSync(new URL('./.out_exif.jpg', import.meta.url), out);
  assert.ok(true);
});
