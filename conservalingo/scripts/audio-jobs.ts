/**
 * Lista TODO texto em inglês que o app pode falar, com a voz de cada personagem, separado em pacotes (um por nível).
 * Uso: npx tsx scripts/audio-jobs.ts  →  grava scripts/audio-jobs.json (lido por scripts/generate-audio.py)
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { earGroups, levelContent, pronTips, radio, readings, wisdom } from '../src/engine/content';
import { AVAILABLE, itemOf, voiceOf } from '../src/engine/levels';
import { cleanWord, tipById } from '../src/engine/pron';
import { earVoice, narrator, wordKey } from '../src/engine/voice';
import type { Voice } from '../src/types';

/** [voz, texto, chave?] — a chave só difere do texto nas palavras soltas (minúsculas). */
export type Job = [Voice, string, string?];

export function audioJobs(): Record<string, Job[]> {
  const packs: Record<string, Map<string, Job>> = {};
  const add = (pack: string, v: Voice, text: string) => { if (text) (packs[pack] ??= new Map()).set(`${v}|${text}`, [v, text]); };
  const word = new Map<string, string>();
  const words = (text: string) => text.split(/\s+/).map(cleanWord).filter((w) => /[a-z]/i.test(w)).forEach((w) => {
    const k = wordKey(w); const had = word.get(k);
    if (!had || (had !== k && w === k)) word.set(k, w); // prefere a forma minúscula; nomes próprios ficam com maiúscula
  });
  for (const l of AVAILABLE) {
    const lv = levelContent(l.id)!; const id = l.id;
    lv.chunks.forEach((c) => add(id, narrator(c.en), c.en));
    lv.sentences.forEach((s) => add(id, voiceOf(s.who), s.en));
    lv.dialogues.forEach((d) => d.lines.forEach((ln) => add(id, voiceOf(ln.who), ln.en)));
    lv.listening.lines.forEach((ln) => add(id, voiceOf(ln.who), ln.en));
    lv.listening.questions.forEach((q) => { if (q.lang !== 'pt') add(id, narrator(q.answer), q.answer); });
    lv.chronicle.segments.forEach((sg) => {
      sg.lines.forEach((ln) => add(id, voiceOf(ln.who), ln.en));
      if (sg.stop.lang !== 'pt') sg.stop.options.forEach((o) => add(id, narrator(o), o));
    });
    add(id, voiceOf(lv.roleplay.who), lv.roleplay.ask);
    (lv.roleplay.turns ?? []).forEach((t) => add(id, voiceOf(lv.roleplay.who), t.ask));
    lv.roleplay.accept.forEach(words);
    (lv.roleplay.turns ?? []).forEach((t) => t.accept.forEach(words));
    for (const les of lv.lessons) for (const st of les.steps) {
      if (st.kind === 'speak') words(itemOf(lv, st.ref)!.en);
      if (st.kind === 'context' && st.speak) add(id, narrator(st.speak), st.speak);
      if (st.kind === 'note' && st.tip) tipById(st.tip)?.words.slice(0, 4).forEach(words);
    }
  }
  pronTips.forEach((t) => t.words.forEach(words));
  earGroups.forEach((g) => g.pairs.forEach((p, i) => { const v = earVoice(g.id, i); add('ear', v, p[0]); add('ear', v, p[2]); }));
  radio.forEach((e) => e.lines.forEach((ln) => add(e.id, voiceOf(ln.who), ln.en)));
  wisdom.forEach((w) => add('wisdom', narrator(w.en), w.en));
  readings.forEach((r) => { const t = r.words.map((w) => w[0]).join(' '); add('wisdom', narrator(t), t); r.words.forEach((w) => (/\s/.test(w[0]) ? add('wisdom', narrator(w[0]), w[0]) : words(w[0]))); });
  const out: Record<string, Job[]> = {};
  for (const [k, m] of Object.entries(packs)) out[k] = [...m.values()];
  out.words = [...word].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([k, w]) => [narrator(k), w, k]);
  return out;
}

if (process.argv[1]?.endsWith('audio-jobs.ts')) {
  const packs = audioJobs();
  writeFileSync(join(__dirname, 'audio-jobs.json'), JSON.stringify(packs));
  const n = Object.values(packs).reduce((a, p) => a + p.length, 0);
  console.log(`${n} falas em ${Object.keys(packs).length} pacotes (${packs.words.length} palavras soltas)`);
}
