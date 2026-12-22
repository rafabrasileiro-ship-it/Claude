/**
 * Revisão editorial dos níveis: pontuação EN × PT, tamanho das frases por CEFR, repetição entre níveis,
 * reciclagem dos blocos e pistas de tradução trocada.  Uso: npx tsx scripts/lint-content.ts [de] [até]
 */
import { levelContent, radio } from '../src/engine/content';
import { AVAILABLE } from '../src/engine/levels';

const [from, to] = [Number(process.argv[2] ?? 1), Number(process.argv[3] ?? 130)];
const LIMIT: Record<string, number> = { A1: 10, A2: 13, B1: 16, B2: 19, C1: 23 };
const out: string[] = [];
const words = (s: string) => s.split(/\s+/).filter(Boolean).length;
const end = (s: string) => { const m = /([.!?…])[”")]*(\s*\([^)]*\))?$/.exec(s.trim()); return m ? m[1] : ''; };
const flat = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}' ]/gu, '').replace(/\s+/g, ' ').trim();
const PT_ONLY = /[ãõçáéíóúâêô]|\b(que|não|uma|para|com|você|ele|ela|são|está)\b/i;
const NAMES = /José|Heloísa|Cecília|Flávia|Maitê|Antônio|São|Curitiba|Iguaçu|Brasília/g;
const EN_ONLY = /\b(the|is|are|you|with|and|this|that|we|they|of|have)\b/i;

const chunkAt = new Map<string, string>(); const lineAt = new Map<string, string>();
for (const l of AVAILABLE) {
  const lv = levelContent(l.id)!; const show = l.n >= from && l.n <= to;
  const say = (m: string) => { if (show) out.push(`${l.id}: ${m}`); };
  const pairs: [string, string, string][] = [];
  lv.chunks.forEach((c) => pairs.push([c.id, c.en, c.pt]));
  lv.sentences.forEach((s) => pairs.push([s.id, s.en, s.pt]));
  lv.dialogues.forEach((d) => d.lines.forEach((x, i) => pairs.push([`${d.id}.${i}`, x.en, x.pt])));
  lv.listening.lines.forEach((x, i) => pairs.push([`l.${i}`, x.en, x.pt]));
  lv.chronicle.segments.forEach((g, i) => g.lines.forEach((x, j) => pairs.push([`h${i + 1}.${j}`, x.en, x.pt])));
  [lv.roleplay, ...(lv.roleplay.turns ?? [])].forEach((t, i) => { pairs.push([`r${i}`, t.ask, t.askPt], [`r${i}>`, t.model, t.modelPt]); });
  const max = LIMIT[l.cefr];
  for (const [id, en, pt] of pairs) {
    const c = id[0] === 'c';
    if (!c && end(en) !== end(pt)) say(`${id} pontuação final: "${en}" × "${pt}"`);
    if (c && /\?$/.test(en) !== /\?( \(.*\))?$/.test(pt)) say(`${id} interrogação: "${en}" × "${pt}"`);
    if (!c) for (const s of en.split(/(?<=[.!?])\s+/)) if (words(s) > max) say(`${id} longa para ${l.cefr} (${words(s)}): ${s}`);
    if (PT_ONLY.test(en.replace(NAMES, ''))) say(`${id} português no inglês? "${en}"`);
    if (EN_ONLY.test(pt.replace(/“[^”]*”/g, ''))) say(`${id} inglês no português? "${pt}"`);
    if (/ {2}|\s[.,!?]|\.\.\./.test(en + pt)) say(`${id} espaço/reticências: "${en}" × "${pt}"`);
  }
  for (const c of lv.chunks) {
    const k = flat(c.en); const o = chunkAt.get(k); if (o) say(`bloco repetido de ${o}: ${c.en}`); else chunkAt.set(k, l.id);
    const text = flat([...pairs.filter((p) => p[0][0] !== 'c').map((p) => p[1])].join(' '));
    // reciclado = todas as palavras de conteúdo do bloco (aceitando flexão) aparecem em alguma fala do nível
    const stems = k.split(' ').filter((w) => w.length > 3 || k.split(' ').length === 1).map((w) => w.replace(/(ing|ed|es|s|y|e)$/, ''));
    if (!stems.every((w) => text.includes(w))) say(`bloco não reaparece em nenhuma fala: ${c.en}`);
  }
  for (const [id, en] of pairs) if (id[0] !== 'c' && words(en) >= 5) { const k = flat(en); const o = lineAt.get(k); if (o && o.slice(0, 4) !== l.id) say(`${id} frase repetida de ${o}: ${en}`); else if (!o) lineAt.set(k, `${l.id} ${id}`); }
  const sl = lv.sentences.map((s) => flat(s.en)); if (new Set(sl).size !== sl.length) say('frase duplicada dentro do nível');
  for (const st of lv.lessons.flatMap((x) => x.steps)) if (st.kind === 'fill') {
    const s = lv.sentences.find((x) => x.id === st.ref); if (s && s.en.split(new RegExp(`(?<![\\w'])${st.blank}(?![\\w'])`)).length !== 2) say(`lacuna "${st.blank}" aparece mais de uma vez em: ${s.en}`);
  }
}
radio.forEach((e) => e.lines.forEach((x, i) => { if (end(x.en) !== end(x.pt)) out.push(`${e.id}.${i} pontuação final: "${x.en}" × "${x.pt}"`); }));
console.log(out.length ? out.join('\n') : '✔ revisão sem apontamentos');
console.log(`${out.length} apontamentos`);
