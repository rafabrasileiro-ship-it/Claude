/**
 * Compila os roteiros em texto (conteudo/*.txt) para o JSON oficial dos níveis (src/data/levels/L*.json),
 * montando as 10 lições na cadência do handoff. Formato e regras: docs/GUIA_DE_CONTEUDO.md
 * Uso: npx tsx scripts/build-levels.ts            (aponta erros com arquivo e linha; nada é gravado se houver erro)
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import curriculum from '../src/data/curriculum.json';
import type { Chunk, ChronicleStop, DialogueLine, LessonSpec, LevelContent, Question, Sentence, Step, Turn } from '../src/types';

const root = join(__dirname, '..');
const errs: string[] = [];
let at = '';
const fail = (m: string) => { errs.push(`${at}: ${m}`); };

type Ctx = { q: string; options: string[]; answer: string; explain?: string; speak?: string };
type Fill = { s: number; options: string[]; explain?: string };
interface Raw {
  n: number; wisdom: string; tips: string[]; grammar: string; chunks: Chunk[]; sentences: Sentence[];
  dTitle: string; dialogue: DialogueLine[]; lTitle: string; listening: DialogueLine[]; questions: Question[];
  icon: string; hTitle: string; hIntro: string; segments: { lines: DialogueLine[]; stop?: ChronicleStop }[];
  who: string; turns: Turn[]; note?: { title: string; body: string }; pron?: { body: string; tip: string };
  ctx: Ctx[]; fills: Fill[]; heads: Record<number, [string, string, string]>; identity: string; presup: string; future: string[];
}

const bar = (s: string) => s.split('|').map((x) => x.trim());
const nl = (s: string) => s.replace(/\s*\/\/\s*/g, '\n');
/** "*certa | errada | errada | sobra…" → opções (a certa marcada com *) e o que vier depois. */
function options(parts: string[]): { options: string[]; answer: string; rest: string[] } {
  const opts = parts.slice(0, 3); const star = opts.filter((o) => o.startsWith('*'));
  if (opts.length < 3 || opts.some((o) => !o)) fail('são 3 opções');
  if (star.length !== 1) fail('marque uma (e só uma) opção certa com *');
  const clean = opts.map((o) => o.replace(/^\*/, '').trim());
  if (new Set(clean.map((o) => o.toLowerCase())).size !== 3) fail(`opções repetidas: ${clean.join(' / ')}`);
  return { options: clean, answer: (star[0] ?? '').replace(/^\*/, '').trim(), rest: parts.slice(3) };
}
function line(s: string): DialogueLine {
  const m = /^([a-z]+):\s*(.+)$/.exec(s);
  if (!m) { fail(`fala inválida: ${s}`); return { who: 'bento', en: '?', pt: '?' }; }
  const [en, pt, ...x] = bar(m[2]);
  if (!en || !pt || x.length) fail(`fala sem tradução ou com | a mais: ${s}`);
  return { who: m[1], en, pt: pt ?? '' };
}

function parse(file: string): Raw[] {
  const out: Raw[] = []; let r: Raw | null = null; let mode: 'd' | 'l' | 'h' | '' = '';
  readFileSync(file, 'utf8').split('\n').forEach((raw0, i) => {
    const raw = raw0.trim(); at = `${file.split('/').pop()}:${i + 1}`;
    if (!raw || raw.startsWith('#')) return;
    const head = /^=== (\d+) \| (\w+) \| (.+)$/.exec(raw);
    if (head) {
      r = { n: Number(head[1]), wisdom: head[2], tips: head[3].trim().split(/\s+/), grammar: '', chunks: [], sentences: [], dTitle: '', dialogue: [], lTitle: '', listening: [], questions: [],
        icon: '', hTitle: '', hIntro: '', segments: [], who: '', turns: [], ctx: [], fills: [], heads: {}, identity: '', presup: '', future: [] };
      out.push(r); mode = ''; return;
    }
    if (!r) { fail('texto antes do primeiro ==='); return; }
    const m = /^(\S+)\s+(.+)$/.exec(raw); const k = m?.[1] ?? ''; const v = m?.[2] ?? '';
    if (/^[a-z]+:$/.test(k)) {
      const ln = line(raw);
      if (mode === 'd') r.dialogue.push(ln); else if (mode === 'l') r.listening.push(ln);
      else if (mode === 'h') { let g = r.segments[r.segments.length - 1]; if (!g || g.stop) { g = { lines: [] }; r.segments.push(g); } g.lines.push(ln); }
      else fail('fala fora de D/L/H');
      return;
    }
    switch (k) {
      case 'G': r.grammar = v; break;
      case 'c': { const [en, pt, note] = bar(v); if (!en || !pt) fail('bloco precisa de EN | PT'); r.chunks.push({ id: `c${r.chunks.length + 1}`, en, pt, ...(note ? { note } : {}) }); break; }
      case 's': { const x = /^([a-z]+) (.+)$/.exec(v)!; const [en, pt, alt] = bar(x[2]); if (!en || !pt) fail('frase precisa de EN | PT');
        r.sentences.push({ id: `s${r.sentences.length + 1}`, who: x[1], en, pt, ...(alt ? { alt: alt.split(' ; ').map((a) => a.trim()) } : {}) }); break; }
      case 'D': mode = 'd'; r.dTitle = v; break;
      case 'L': mode = 'l'; r.lTitle = v; break;
      case 'H': { mode = 'h'; const [t, intro] = bar(v); const x = /^(\S+) (.+)$/.exec(t)!; r.icon = x[1]; r.hTitle = x[2]; r.hIntro = intro; break; }
      case '?': { const [q, ...o] = bar(v); const x = options(o); r.questions.push({ q, options: x.options, answer: x.answer, lang: 'pt' }); break; }
      case '!d': case '!m': case '!c': case '!de': case '!me': case '!ce': {
        const [q, ...o] = bar(v); const x = options(o); if (!x.rest[0]) fail('parada sem explicação'); const g = r.segments[r.segments.length - 1];
        if (!g || g.stop) { fail('parada sem falas antes'); break; }
        g.stop = { kind: k[1] === 'd' ? 'deduce' : k[1] === 'm' ? 'moral' : 'complete', q, options: x.options, answer: x.answer, lang: k.length === 3 ? 'en' : 'pt', why: x.rest[0] }; break; }
      case 'R': { const x = /^([a-z]+) (.+)$/.exec(v)!; const [ask, askPt] = bar(x[2]); r.who = x[1]; r.turns.push({ ask, askPt, model: '', modelPt: '', accept: [] }); break; }
      case '+': { const [ask, askPt] = bar(v); r.turns.push({ ask, askPt, model: '', modelPt: '', accept: [] }); break; }
      case '>': { const [model, modelPt, alt] = bar(v); const t = r.turns[r.turns.length - 1]; if (!t || t.model) { fail('resposta sem pergunta'); break; }
        t.model = model; t.modelPt = modelPt; t.accept = [model, ...(alt ? alt.split(' ; ').map((a) => a.trim()) : [])]; break; }
      case 'N': { const [title, body] = bar(v); r.note = { title, body: nl(body ?? '') }; if (!body) fail('nota sem corpo'); break; }
      case 'P': { const [body, tip] = bar(v); r.pron = { body: nl(body), tip }; if (!tip) fail('dica de pronúncia sem id'); break; }
      case 'x': case 'X': { const [q, ...o] = bar(v); const x = options(o); r.ctx.push({ q, options: x.options, answer: x.answer, ...(x.rest[0] ? { explain: x.rest[0] } : {}), ...(k === 'x' ? { speak: x.rest[1] || x.answer } : {}) }); break; }
      case 'f': { const x = /^(\d+) (.+)$/.exec(v)!; const [o, explain] = bar(x[2]); r.fills.push({ s: Number(x[1]), options: o.split('/').map((y) => y.trim()), explain }); break; }
      case 'T1': case 'T2': case 'T6': { const p = bar(v); if (p.length !== 3) fail('título | objetivo | intro'); r.heads[Number(k[1])] = p as [string, string, string]; break; }
      case 'I': r.identity = v; break;
      case 'J': r.presup = v; break;
      case 'F': r.future = bar(v); break;
      default: fail(`linha não reconhecida: ${raw.slice(0, 60)}`);
    }
  });
  return out;
}

// ─────────────── Textos-modelo das lições de estrutura fixa (rodízio por nível) ───────────────
const POOL: Record<number, [string, string][]> = {
  3: [
    ['Entender uma conversa inteira só pelo ouvido.', 'Quando você ouvir a conversa pela segunda vez, vai entender muito mais do que imagina.'],
    ['Captar quem fala, o que acontece e por quê.', 'Quando você relaxar e só escutar, vai notar que o sentido chega antes da tradução.'],
    ['Reconhecer no ouvido as expressões que você já viu.', 'Quando a primeira frase conhecida aparecer, o resto da conversa vai se abrir para você.'],
    ['Achar os detalhes importantes sem ler nada.', 'Quando você fechar os olhos e ouvir, vai perceber que já separa cada palavra.'],
  ],
  4: [
    ['Acompanhar o diálogo e responder no momento certo.', 'Quando você acompanhar a conversa palavra por palavra, vai sentir o ritmo natural do inglês.'],
    ['Prever a próxima fala, como numa conversa de verdade.', 'Quando você adivinhar a resposta antes de ela aparecer, vai saber que já pensa em inglês.'],
    ['Entrar na conversa e montar as falas principais.', 'Quando as palavras surgirem uma a uma, deixe a melodia da frase guiar você.'],
    ['Usar as novas expressões dentro de um diálogo real.', 'Quando você chegar à última fala, estas pessoas já vão parecer vizinhas suas.'],
  ],
  5: [
    ['Falar com clareza, palavra por palavra, e conversar em inglês.', 'Quando você ouvir a sua própria voz, vai perceber o quanto a sua pronúncia já melhorou.'],
    ['Ganhar firmeza na dicção e responder de viva voz.', 'Quando você falar devagar e com calma, vai notar que a clareza vem sozinha.'],
    ['Treinar os sons difíceis e manter uma conversa curta.', 'Quando a boca aprender o caminho, a frase vai sair inteira, sem esforço.'],
    ['Dizer as frases do nível em voz alta, sem ler por letras.', 'Quando você imitar a música da frase, e não só as palavras, vai soar muito mais natural.'],
  ],
  6: [
    ['Traduzir do português para o inglês com cada vez menos dicas.', 'Quando você escrever a última frase sem nenhuma dica, vai saber que este inglês já é seu.'],
    ['Passar da ideia em português para a frase em inglês.', 'Quando você confiar na primeira resposta que vier à mente, vai se surpreender com os acertos.'],
    ['Escrever frases completas de memória.', 'Quando você tirar as rodinhas da bicicleta, vai descobrir que já sabe pedalar.'],
  ],
  7: [
    ['Misturar o tema de hoje com o de níveis anteriores.', 'Quando as perguntas vierem misturadas, seu cérebro vai aprender a reconhecer cada situação num piscar de olhos.'],
    ['Alternar assuntos para fixar de verdade.', 'Quando você acertar algo de semanas atrás, vai sentir o alicerce firme debaixo dos pés.'],
    ['Resgatar o que você já sabe, em ordem imprevisível.', 'Quando a mente trocar de assunto sem se perder, a memória estará trabalhando a seu favor.'],
  ],
  8: [
    ['Viver a história e escolher a atitude certa em cada ponto de parada.', 'Quando chegar cada ponto de parada, você vai escolher com calma, como quem já esteve lá.'],
    ['Acompanhar a história e decidir o que vem a seguir.', 'Quando a história avançar, você vai entender primeiro o sentido e depois cada palavra.'],
    ['Entender uma história inteira em inglês e tirar dela uma lição.', 'Quando você chegar ao fim, vai lembrar das frases porque vai lembrar da história.'],
  ],
  9: [
    ['Reforçar o que está mais perto de ser esquecido e as palavras de pronúncia mais difícil.', 'Quando você revisar agora o que estava fraco, essas palavras vão ficar firmes por muito mais tempo.'],
    ['Consertar só o que precisa de conserto, sem perder tempo.', 'Quando você corrigir os pontos fracos hoje, amanhã eles serão os seus pontos fortes.'],
  ],
  10: [
    ['Provar o domínio do nível: escuta, fala, gramática e tradução.', 'Quando você concluir este checkpoint, terá dado mais um passo firme na construção do seu legado.'],
    ['Mostrar, sem pressa, que este nível é seu.', 'Quando você responder à última pergunta, vai olhar para trás e ver quanto caminho já andou.'],
  ],
};

const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

function compile(r: Raw): LevelContent {
  at = `nível ${r.n}`;
  const def = curriculum.levels[r.n - 1];
  const need = (ok: unknown, m: string) => { if (!ok) fail(m); };
  need(r.grammar && r.identity && r.presup && r.future.length >= 3, 'faltam G, I, J ou F (3 partes)');
  need(r.chunks.length >= 8 && r.chunks.length <= 12, `${r.chunks.length} blocos (8–12)`);
  need(r.sentences.length >= 9, `${r.sentences.length} frases (mínimo 9)`);
  need(r.dialogue.length >= 5 && r.listening.length >= 5, 'diálogo e escuta precisam de 5+ falas');
  need(r.questions.length === 3, 'a escuta precisa de 3 perguntas'); need(r.segments.length === 4 && r.segments.every((g) => g.stop), 'a crônica precisa de 4 paradas');
  need(r.turns.length >= 2 && r.turns.every((t) => t.model && t.modelPt), 'conversa guiada: 2 ou 3 perguntas com resposta');
  need(r.note && r.pron && r.heads[1] && r.heads[2], 'faltam N, P, T1 ou T2'); need(r.ctx.length === 3, 'são 3 perguntas de contexto (x)'); need(r.fills.length >= 4, 'são 4 lacunas (f)');
  const S = r.sentences; const C = r.chunks;
  if (errs.length) return null as unknown as LevelContent;

  // Escolha das frases por tamanho: curtas → ditado e escrita sem dica; médias → fala; longas → banco de palavras.
  const byLen = S.map((s, i) => ({ id: s.id, i, n: words(s.en) })).sort((a, b) => a.n - b.n || a.i - b.i);
  const mid = byLen.filter((x) => x.n >= 3);
  const short = mid.filter((x) => x.n <= 12);
  need(short.length >= 6, 'são precisas 6 frases de 3 a 12 palavras (tradução livre)');
  const dict = [short[0], short[2]]; const wNone = [short[1], short[3]]; const wFirst = [short[4], short[5] ?? short[0]];
  const long = [...byLen].reverse();
  const banks = [long[0], long[1], long[2]];
  const ref = (x: { id: string }) => x.id;
  const c = (i: number) => C[i - 1].id;
  const fill = (f: Fill): Step => {
    const s = S[f.s - 1]; const blank = f.options[0];
    if (!s) { fail(`lacuna: frase ${f.s} não existe`); return { kind: 'interleave', count: 1 }; }
    if (!new RegExp(`(^|[^\\w'])${blank.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w'])`).test(s.en)) fail(`lacuna "${blank}" não está em "${s.en}"`);
    if (new Set(f.options.map((o) => o.toLowerCase())).size !== f.options.length || f.options.length !== 3) fail(`lacuna ${f.s}: 3 opções diferentes`);
    return { kind: 'fill', ref: s.id, blank, options: f.options, ...(f.explain ? { explain: f.explain } : {}) };
  };
  const ctx = (x: Ctx): Step => ({ kind: 'context', ...x });
  const learn = (i: number): Step => ({ kind: 'learn', ref: c(i) });
  const D = r.dialogue.map((l, i) => ({ i, n: words(l.en) })).filter((x) => x.i > 0);
  const next = D.find((x) => x.i >= 2 && !/\?$/.test(r.dialogue[x.i].en)) ?? D[0];
  const dBank = [...D].sort((a, b) => Math.abs(a.n - 8) - Math.abs(b.n - 8)).find((x) => x.i !== next.i)!;
  const examples = [...new Set(r.fills.slice(0, 3).map((f) => `s${f.s}`))];
  const pick = (slot: number) => POOL[slot][r.n % POOL[slot].length];
  const L = (slot: number, title: string, steps: Step[], extra: Partial<LessonSpec> = {}): LessonSpec => {
    const h = r.heads[slot] ?? [title, ...pick(slot)];
    return { slot, type: curriculum.slots[slot - 1].type as LessonSpec['type'], title: h[0], objective: h[1], intro: h[2], ...extra, steps };
  };
  const tail = C.slice(7).map((x) => x.id); // c8…c12: aprendidos no diálogo
  const speakRefs = [C[0].id, ...S.map((s) => s.id).filter((id) => !dict.some((d) => d.id === id)).filter((id) => words(S[Number(id.slice(1)) - 1].en) <= 14).slice(0, 4)];
  const lessons: LessonSpec[] = [
    L(1, '', [learn(1), learn(2), learn(3), { kind: 'choose', ref: c(2), dir: 'pt-en' }, ctx(r.ctx[0]), learn(4), learn(5), { kind: 'listen', ref: c(4) }, { kind: 'choose', ref: c(5), dir: 'en-pt' }, ctx(r.ctx[1])]),
    L(2, '', [{ kind: 'note', title: r.note!.title, body: r.note!.body, examples }, learn(6), learn(7), fill(r.fills[0]), fill(r.fills[1]), fill(r.fills[2]), { kind: 'listen', ref: c(6) }, { kind: 'bank', ref: ref(banks[0]), dir: 'pt-en' }]),
    L(3, r.lTitle, [{ kind: 'questions' }, { kind: 'dictation', ref: ref(dict[0]) }, { kind: 'dictation', ref: ref(dict[1]) }]),
    L(4, r.dTitle, [...tail.map((x): Step => ({ kind: 'learn', ref: x })), { kind: 'next', ref: `d1.${next.i}` }, { kind: 'bank', ref: `d1.${dBank.i}`, dir: 'pt-en' }, { kind: 'listen', ref: 'd1.0' }, { kind: 'choose', ref: tail[0], dir: 'pt-en' }], { dialogue: 'd1' }),
    L(5, 'Fale com clareza', [{ kind: 'note', title: 'Micro-dica de pronúncia', body: r.pron!.body, tip: r.pron!.tip }, ...speakRefs.map((x): Step => ({ kind: 'speak', ref: x })), { kind: 'roleplay' }]),
    L(6, 'Escreva sem medo', [{ kind: 'bank', ref: ref(banks[1]), dir: 'pt-en' }, { kind: 'bank', ref: ref(banks[2]), dir: 'en-pt' }, ...wFirst.map((x): Step => ({ kind: 'write', ref: ref(x), hint: 'first' })), ...wNone.map((x): Step => ({ kind: 'write', ref: ref(x), hint: 'none' }))]),
    L(7, 'Tudo junto', [{ kind: 'interleave', count: 8 }]),
    L(8, r.hTitle, []),
    L(9, 'Revisão cirúrgica', [{ kind: 'review', count: 8 }]),
    L(10, 'Checkpoint de Honra', [{ kind: 'listen', ref: c(3) }, ctx(r.ctx[2]), fill(r.fills[3]), { kind: 'dictation', ref: ref(wFirst[0]) }, { kind: 'bank', ref: ref(banks[0]), dir: 'pt-en' }, { kind: 'write', ref: ref(dict[1]), hint: 'none' }, { kind: 'speak', ref: ref(banks[1]) }, { kind: 'roleplay' }]),
  ];
  const [t0, ...turns] = r.turns;
  return {
    id: def.id, number: def.n, origin: 'autoral', title: def.title, grammar: r.grammar, chunks: C, sentences: S,
    dialogues: [{ id: 'd1', title: r.dTitle, vocab: tail, lines: r.dialogue }], listening: { title: r.lTitle, lines: r.listening, questions: r.questions },
    chronicle: { title: r.hTitle, icon: r.icon, cast: [...new Set(r.segments.flatMap((g) => g.lines.map((l) => l.who)))], intro: r.hIntro, segments: r.segments as LevelContent['chronicle']['segments'] },
    roleplay: { who: r.who, ...t0, ...(turns.length ? { turns } : {}) }, wisdom: r.wisdom, tips: r.tips,
    pnl: { identity: r.identity, presupposition: r.presup, futurePacing: r.future }, lessons,
  };
}

const src = join(root, 'conteudo');
const raws = readdirSync(src).filter((f) => /^\d{3}-\d{3}\.txt$/.test(f)).sort().flatMap((f) => parse(join(src, f)));
const seen = new Set<number>();
const levels = raws.map((r) => { if (seen.has(r.n)) errs.push(`nível ${r.n} repetido`); seen.add(r.n); const before = errs.length; const lv = compile(r); return errs.length === before ? lv : null; });
if (errs.length) { console.error('✖ Roteiro com erros:\n - ' + errs.slice(0, 40).join('\n - ')); process.exit(1); }
for (const lv of levels) writeFileSync(join(root, 'src/data/levels', `${lv!.id}.json`), JSON.stringify(lv, null, 1) + '\n');
console.log(`✔ ${levels.length} níveis compilados (${levels.map((l) => l!.number).join(', ')})`);
