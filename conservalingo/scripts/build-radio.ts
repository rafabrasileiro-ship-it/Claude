/**
 * Compila conteudo/radio.txt → src/data/radio.json (Rádio True Lingo: um episódio por bloco de níveis).
 * Uso: npx tsx scripts/build-radio.ts   (aponta erros com a linha; nada é gravado se houver erro)
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { curriculum, familyOf, people } from '../src/engine/content';
import type { RadioEpisode } from '../src/types';

const root = join(__dirname, '..');
const errs: string[] = [];
const out: RadioEpisode[] = [];
const MAX: Record<string, number> = { A1: 10, A2: 13, B1: 16, B2: 19, C1: 23 };
let e: RadioEpisode | null = null;
readFileSync(join(root, 'conteudo/radio.txt'), 'utf8').split('\n').forEach((raw, i) => {
  const ln = raw.trim(); const fail = (m: string) => errs.push(`radio.txt:${i + 1}: ${m}`);
  if (!ln || ln.startsWith('#')) return;
  const parts = ln.split('|').map((x) => x.trim());
  if (ln.startsWith('@ ')) {
    const block = Number(parts[0].slice(2));
    if (block !== out.length || parts.length !== 4) fail('cabeçalho fora de ordem ou incompleto');
    e = { id: `R${String(block + 1).padStart(2, '0')}`, block, icon: parts[1], title: parts[2], intro: parts[3], lines: [], questions: [] };
    out.push(e); return;
  }
  if (!e) { fail('texto antes do primeiro @'); return; }
  const cefr = curriculum.eras.find((x) => curriculum.blocks[e!.block].from >= x.from && curriculum.blocks[e!.block].from <= x.to)!.cefr;
  if (ln.startsWith('? ')) {
    const opts = parts.slice(1); const star = opts.filter((o) => o.startsWith('*'));
    if (opts.length !== 3 || star.length !== 1) fail('a pergunta precisa de 3 opções e uma *');
    e.questions.push({ q: parts[0].slice(2), options: opts.map((o) => o.replace(/^\*/, '')), answer: (star[0] ?? '').slice(1), lang: cefr[0] === 'A' ? 'pt' : 'en' });
    return;
  }
  const m = /^([a-z]+):\s*(.+)$/.exec(parts[0]);
  if (!m || parts.length !== 2) { fail('fala inválida'); return; }
  const allowed = new Set(['bento', ...curriculum.blocks[e.block].cast.flatMap((c) => familyOf[c] ?? [c])]);
  if (!people[m[1]] || !allowed.has(m[1])) fail(`${m[1]} fora do elenco do bloco`);
  const n = m[2].split(/\s+/).length; if (n > MAX[cefr]) fail(`${n} palavras (máximo ${MAX[cefr]} no ${cefr})`);
  e.lines.push({ who: m[1], en: m[2], pt: parts[1] });
});
out.forEach((x) => {
  if (x.questions.length !== 3) errs.push(`${x.id}: são 3 perguntas`);
  const w = x.lines.reduce((a, l) => a + l.en.split(/\s+/).length, 0);
  if (x.lines.length < 10 || w < 70) errs.push(`${x.id}: episódio curto (${x.lines.length} falas, ${w} palavras)`);
});
if (out.length !== curriculum.blocks.length) errs.push(`${out.length} episódios para ${curriculum.blocks.length} blocos`);
if (errs.length) { console.error(errs.join('\n')); process.exit(1); }
writeFileSync(join(root, 'src/data/radio.json'), `${JSON.stringify(out, null, 1)}\n`);
console.log(`✔ ${out.length} episódios, ${out.reduce((a, x) => a + x.lines.length, 0)} falas`);
