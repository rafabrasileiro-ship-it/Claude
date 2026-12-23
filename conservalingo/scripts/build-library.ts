/**
 * Compila conteudo/biblioteca.txt → src/data/reading.json (Biblioteca Clássica).
 * Uso: npx tsx scripts/build-library.ts   (aponta erros com a linha; nada é gravado se houver erro)
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ReadingText } from '../src/types';

const root = join(__dirname, '..');
const cast = new Set<string>();
for (const f of JSON.parse(readFileSync(join(root, 'src/data/characters.json'), 'utf8')).families) { cast.add(f.id); cast.add(f.spouse.id); f.children.forEach((c: { id: string }) => cast.add(c.id)); }
cast.add('bento');
const errs: string[] = [];
const out: ReadingText[] = [];
let r: ReadingText | null = null;
readFileSync(join(root, 'conteudo/biblioteca.txt'), 'utf8').split('\n').forEach((raw, i) => {
  const ln = raw.trim(); const fail = (m: string) => errs.push(`biblioteca.txt:${i + 1}: ${m}`);
  if (!ln || ln.startsWith('#')) return;
  const parts = ln.slice(2).split('|').map((x) => x.trim());
  if (ln.startsWith('@ ')) {
    if (parts.length !== 8) { fail('cabeçalho precisa de 8 campos'); return; }
    const [id, icon, title, author, reader, level, cost, note] = parts;
    if (!cast.has(reader)) fail(`leitor desconhecido: ${reader}`);
    if (out.some((x) => x.id === id)) fail(`id repetido: ${id}`);
    r = { id, icon, title, author, reader, level: Number(level), cost: Number(cost), note, intro: '', lines: [], questions: [] };
    out.push(r); return;
  }
  if (!r) { fail('texto antes do primeiro @'); return; }
  if (ln.startsWith('! ')) { r.intro = ln.slice(2); return; }
  if (ln.startsWith('- ')) {
    const pairs = parts.map((p) => p.split(' = ').map((x) => x.trim()) as [string, string]);
    if (pairs.some((p) => p.length !== 2 || !p[0] || !p[1])) fail('trecho sem tradução');
    const en = pairs.map((p) => p[0]).join(' ');
    if (en.split(' ').length > 34) fail(`linha longa demais para uma gravação (${en.split(' ').length} palavras)`);
    if (/\s{2}|—/.test(en)) fail('espaço duplo ou travessão no inglês');
    r.lines.push(pairs); return;
  }
  if (ln.startsWith('? ')) {
    const opts = parts.slice(1); const star = opts.filter((o) => o.startsWith('*'));
    if (opts.length !== 3 || star.length !== 1) fail('a pergunta precisa de 3 opções e uma *');
    r.questions.push({ q: parts[0], options: opts.map((o) => o.replace(/^\*/, '')), answer: (star[0] ?? '').slice(1) });
    return;
  }
  fail(`linha não reconhecida: ${ln.slice(0, 40)}`);
});
out.forEach((x) => { if (x.questions.length !== 3 || !x.intro || x.lines.length < 6) errs.push(`${x.id}: faltam perguntas, contexto ou linhas`); });
if (errs.length) { console.error(errs.join('\n')); process.exit(1); }
writeFileSync(join(root, 'src/data/reading.json'), `${JSON.stringify(out, null, 1)}\n`);
console.log(`✔ ${out.length} textos, ${out.reduce((a, x) => a + x.lines.length, 0)} linhas, ${out.reduce((a, x) => a + x.lines.flat().map((p) => p[0]).join(' ').split(' ').length, 0)} palavras`);
