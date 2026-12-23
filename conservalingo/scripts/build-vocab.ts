/**
 * Lista de palavras que o corretor usa para separar erro de digitação ("mornin") de erro de inglês ("She work"):
 * todas as do curso e, do inglês comum (scripts/common-words.txt), as que ficam a uma letra de alguma delas
 * ("wine" para "wife").  Uso: npx tsx scripts/build-vocab.ts
 *
 * common-words.txt: palavras inteiras do vocabulário do Whisper (MIT) que constam no dicionário misaki (Apache-2.0).
 */
import { readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
import { earGroups, levelContent, lineText, radio, readings, wisdom } from '../src/engine/content';
import { AVAILABLE } from '../src/engine/levels';

const ENGLISH = new Set(['en', 'model', 'alt', 'accept']);
export function vocabulary(): string {
  const words = new Set<string>();
  const add = (t: string) => t.toLowerCase().replace(/[’‘]/g, "'").split(/[^a-z']+/).forEach((x) => { const w = x.replace(/^'+|'+$/g, '').replace(/'/g, ''); if (w.length > 1 || w === 'a' || w === 'i') words.add(w); });
  const walk = (o: unknown, key = ''): void => {
    if (typeof o === 'string') { if (ENGLISH.has(key) && !/[ãõçáéíóúâêôà]/i.test(o)) add(o); } else if (Array.isArray(o)) o.forEach((x) => walk(x, key));
    else if (o && typeof o === 'object') Object.entries(o).forEach(([k, v]) => walk(v, k));
  };
  AVAILABLE.forEach((l) => { const { chunks, dialogues, listening, chronicle, ...rest } = levelContent(l.id)!; walk([chunks, dialogues, listening, chronicle], ''); walk(rest, ''); });
  walk(radio); readings.forEach((r) => r.lines.forEach((l) => add(lineText(l)))); wisdom.forEach((w) => add(w.en));
  earGroups.forEach((g) => g.pairs.forEach((p) => { add(p[0]); add(p[2]); }));
  // Vizinhas a uma letra: cada palavra entra no índice com uma letra a menos em cada posição; quem divide uma forma está a uma letra (ou duas, e aí não atrapalha).
  const cuts = (w: string) => [w, ...[...w].map((_, i) => w.slice(0, i) + w.slice(i + 1))]; const index = new Set([...words].flatMap(cuts));
  readFileSync(join(__dirname, 'common-words.txt'), 'utf8').split('\n').forEach((w) => { if (w.length > 1 && cuts(w).some((c) => index.has(c))) words.add(w); });
  return JSON.stringify({ words: [...words].sort().join(' ') }) + '\n';
}
if (process.argv[1]?.endsWith('build-vocab.ts')) { const v = vocabulary(); writeFileSync(join(__dirname, '../src/data/vocab.json'), v); console.log(`✔ ${v.split(' ').length} palavras em src/data/vocab.json (${(v.length / 1024).toFixed(0)} KB)`); }
