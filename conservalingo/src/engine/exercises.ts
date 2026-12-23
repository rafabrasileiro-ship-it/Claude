import type { Exercise, LevelContent, LessonSpec, PairItem, Profile, Step, Turn } from '../types';
import { shuffle, pick } from './rng';
import { curriculum, people, levelContent, pronTips, earGroups, type EarGroup } from './content';
import { earVoice, narrator } from './voice';
import { AVAILABLE, allItems, itemOf, lessonsDone, levelNumber, voiceOf, type Item } from './levels';
import { dictationOk, firstLetters, slipped, weakWords, writeOk, tipFor } from './pron';
import { dueKeys, weakestKeys } from './srs';

const norm = (s: string) => s.toLowerCase().replace(/[’‘`´]/g, "'").replace(/[.,!?;:"“”]/g, '').replace(/\s+/g, ' ').trim();
export const normalize = norm;
export const tokens = (s: string) => s.replace(/([.,!?;:"“”])/g, '').split(/\s+/).filter(Boolean);
const name = (who?: string) => (who ? people[who]?.name ?? '' : '');
const itemKey = (levelId: string, ref: string) => `${levelId}:${ref}`;
const stepKey = (levelId: string, slot: number, i: number) => `${levelId}@${slot}.${i}`;
const escapeRx = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function distinct(pool: string[], exclude: string[], n: number, rnd: () => number) {
  const ex = new Set(exclude.map(norm));
  const uniq = Array.from(new Map(pool.filter((p) => !ex.has(norm(p))).map((p) => [norm(p), p])).values());
  return pick(uniq, n, rnd);
}
const chunkPool = (lv: LevelContent) => allItems(lv).filter((i) => i.kind === 'chunk');
const linePool = (lv: LevelContent) => allItems(lv).filter((i) => i.kind === 'line');
const poolFor = (lv: LevelContent, it: Item) => {
  const own = it.kind === 'chunk' ? chunkPool(lv) : linePool(lv);
  return own.length >= 4 ? own : allItems(lv);
};

function choose(lv: LevelContent, it: Item, dir: 'en-pt' | 'pt-en', rnd: () => number, id: string): Exercise {
  const pool = poolFor(lv, it);
  const toPt = dir === 'en-pt';
  const answer = toPt ? it.pt : it.en;
  return {
    id, kind: 'choose', prompt: toPt ? 'Qual é a tradução?' : 'Como se diz em inglês?', question: toPt ? it.en : it.pt,
    speak: it.en, voice: it.voice, who: it.who, answer,
    options: shuffle([answer, ...distinct(pool.map((p) => (toPt ? p.pt : p.en)), [answer], 3, rnd)], rnd),
    explain: `“${it.en}” = “${it.pt}”.${it.note ? ` ${it.note}` : ''}`, srsKey: itemKey(lv.id, it.ref),
  };
}
function listen(lv: LevelContent, it: Item, rnd: () => number, id: string): Exercise {
  return {
    id, kind: 'listen', prompt: 'Ouça e escolha o que você ouviu', question: '🔊', speak: it.en, voice: it.voice, who: it.who, answer: it.en, meaning: it.pt,
    options: shuffle([it.en, ...distinct(poolFor(lv, it).map((p) => p.en), [it.en], 3, rnd)], rnd),
    explain: `Você ouviu “${it.en}” — ${it.pt}. Ouça de novo no botão 🐢.`, srsKey: itemKey(lv.id, it.ref),
  };
}
function bank(lv: LevelContent, it: Item, dir: 'pt-en' | 'en-pt', rnd: () => number, id: string): Exercise {
  const toEn = dir === 'pt-en';
  const target = toEn ? it.en : it.pt;
  const words = tokens(target);
  const pool = linePool(lv).flatMap((x) => tokens(toEn ? x.en : x.pt));
  const lower = new Set(words.map((w) => w.toLowerCase()));
  const extra = distinct(pool.filter((w) => !lower.has(w.toLowerCase())), [], 2, rnd);
  return {
    id, kind: toEn ? 'bank_en' : 'bank_pt', prompt: toEn ? 'Traduza para o inglês' : 'Traduza para o português',
    question: toEn ? it.pt : it.en, speak: it.en, voice: it.voice, who: it.who, bank: shuffle([...words, ...extra], rnd), answer: target,
    srsKey: itemKey(lv.id, it.ref),
  };
}
function dictation(lv: LevelContent, it: Item, id: string): Exercise {
  return {
    id, kind: 'dictation', prompt: 'Ditado: escreva em inglês o que você ouviu', question: '🔊', speak: it.en, voice: it.voice, who: it.who, answer: it.en, meaning: it.pt,
    explain: it.pt, srsKey: itemKey(lv.id, it.ref),
  };
}
function write(lv: LevelContent, it: Item, hint: 'first' | 'none', id: string): Exercise {
  return {
    id, kind: 'write', prompt: hint === 'first' ? 'Traduza para o inglês (dica: primeiras letras)' : 'Traduza para o inglês, sem dicas',
    question: it.pt, answer: it.en, accept: [it.en, ...(it.alt ?? [])], hint: hint === 'first' ? firstLetters(it.en) : undefined,
    speak: it.en, voice: it.voice, who: it.who, srsKey: itemKey(lv.id, it.ref),
  };
}
function speak(it: Item, id: string): Exercise {
  return { id, kind: 'speak', prompt: 'Leia em voz alta com boa dicção', question: it.en, speak: it.en, voice: it.voice, who: it.who, answer: it.en, hint: it.pt };
}
/** Conversa guiada: o personagem pergunta, o aluno responde de viva voz e o assunto continua (até 3 turnos). */
export function roleplay(lv: LevelContent, id: string, only?: number): Exercise[] {
  const r = lv.roleplay;
  const turns = [r as Turn, ...(r.turns ?? [])];
  const history: NonNullable<Exercise['history']> = [];
  const all = turns.map((t, i): Exercise => {
    const past = [...history];
    history.push({ who: r.who, en: t.ask, pt: t.askPt }, { who: '', en: t.model, pt: t.modelPt });
    return {
      id: `${id}.t${i}`, kind: 'roleplay', prompt: i === 0 ? `Converse com ${name(r.who) || 'o personagem'}: responda em inglês` : 'Continue a conversa em inglês', question: t.askPt, speak: t.ask,
      voice: voiceOf(r.who), who: r.who, answer: t.model, accept: t.accept, hint: t.modelPt, explain: `Resposta modelo: “${t.model}” — ${t.modelPt}`, history: past, turn: [i + 1, turns.length],
    };
  });
  return only === undefined ? all : [{ ...all[Math.min(only, all.length - 1)], history: [], turn: undefined, prompt: `${name(r.who)} pergunta. Responda em inglês, falando.` }];
}
function question(lv: LevelContent, qi: number, rnd: () => number, id: string): Exercise {
  const q = lv.listening.questions[qi];
  return {
    id, kind: 'choose', prompt: `Pergunta sobre o áudio “${lv.listening.title}”`, question: q.q, options: shuffle([...q.options], rnd), answer: q.answer,
    speak: q.lang === 'pt' ? undefined : q.answer, voice: narrator(q.answer), explain: `Resposta: “${q.answer}”. Ouça o diálogo de novo para confirmar.`, srsKey: `${lv.id}@q${qi}`,
  };
}
/** Ligue os pares: inglês de um lado, português do outro. */
export function matchPairs(items: { levelId: string; it: Item }[], id: string): Exercise {
  const seen = new Set<string>(); const pairs: PairItem[] = [];
  for (const { levelId, it } of items) {
    if (seen.has(norm(it.en)) || seen.has(norm(it.pt))) continue;
    seen.add(norm(it.en)); seen.add(norm(it.pt));
    pairs.push({ en: it.en, pt: it.pt, voice: it.voice, key: itemKey(levelId, it.ref) });
  }
  return { id, kind: 'match', prompt: 'Ligue os pares', question: 'Ligue os pares', answer: '', pairs };
}
export function wordSpeak(w: string, id: string): Exercise {
  return { id, kind: 'speak', word: true, prompt: 'Registro de Fonemas: diga a palavra', question: w, speak: w, voice: narrator(w), answer: w, hint: tipFor(w).title };
}

/** Converte um passo do JSON do nível em exercício(s) concreto(s). */
export function buildStep(lv: LevelContent, slot: number, i: number, step: Step, rnd: () => number, id = stepKey(lv.id, slot, i)): Exercise[] {
  const item = (ref: string) => {
    const it = itemOf(lv, ref);
    if (!it) throw new Error(`${lv.id}: referência inexistente ${ref}`);
    return it;
  };
  switch (step.kind) {
    case 'learn': {
      const it = item(step.ref);
      return [{ id, kind: 'learn', prompt: 'Novo bloco de expressão', question: it.en, answer: it.pt, speak: it.en, voice: it.voice, hint: it.note }];
    }
    case 'note': {
      const examples = (step.examples ?? []).map((r) => { const it = item(r); return { en: it.en, pt: it.pt, voice: it.voice }; });
      return [{ id, kind: 'note', prompt: step.title, question: step.title, answer: '', note: { title: step.title, body: step.body, examples, tip: step.tip } }];
    }
    case 'choose': return [choose(lv, item(step.ref), step.dir, rnd, id)];
    case 'context':
      return [{ id, kind: 'choose', prompt: 'Escolha a resposta certa', question: step.q, options: shuffle([...step.options], rnd), answer: step.answer,
        speak: step.speak, voice: narrator(step.speak ?? ''), explain: step.explain, srsKey: stepKey(lv.id, slot, i) }];
    case 'listen': return [listen(lv, item(step.ref), rnd, id)];
    case 'fill': {
      const it = item(step.ref);
      const q = it.en.replace(new RegExp(`\\b${escapeRx(step.blank)}\\b`), '___');
      return [{ id, kind: 'choose', prompt: 'Complete a frase', question: q, hint: it.pt, options: shuffle([...step.options], rnd), answer: step.blank,
        speak: it.en, voice: it.voice, who: it.who, explain: step.explain ?? `Frase completa: “${it.en}” — ${it.pt}`, srsKey: stepKey(lv.id, slot, i) }];
    }
    case 'bank': return [bank(lv, item(step.ref), step.dir, rnd, id)];
    case 'next': {
      const m = /^(d\d+)\.(\d+)$/.exec(step.ref)!;
      const dlg = lv.dialogues.find((d) => d.id === m[1])!;
      const k = Number(m[2]); const line = dlg.lines[k]; const prev = dlg.lines[k - 1];
      const pool = [...dlg.lines.filter((_, j) => j !== k && j !== k - 1).map((l) => l.en), ...linePool(lv).map((x) => x.en)];
      return [{ id, kind: 'choose', prompt: `O que ${name(line.who)} responde?`, question: prev.en, who: prev.who, cue: { en: prev.en, voice: voiceOf(prev.who) },
        options: shuffle([line.en, ...distinct(pool, [line.en, prev.en], 2, rnd)], rnd), answer: line.en, speak: line.en, voice: voiceOf(line.who),
        meaning: line.pt, explain: `${name(line.who)} responde: “${line.en}” — ${line.pt}`, srsKey: itemKey(lv.id, step.ref) }];
    }
    case 'dictation': return [dictation(lv, item(step.ref), id)];
    case 'speak': return [speak(item(step.ref), id)];
    case 'write': return [write(lv, item(step.ref), step.hint, id)];
    case 'roleplay': return roleplay(lv, id, slot === 10 ? 0 : undefined);
    case 'match': return [matchPairs((step.refs.length ? step.refs : pick(chunkPool(lv).map((c) => c.ref), 5, rnd)).map((r) => ({ levelId: lv.id, it: item(r) })), id)];
    case 'questions': return lv.listening.questions.map((_, qi) => question(lv, qi, rnd, `${id}.${qi}`));
    case 'question': return [question(lv, step.index, rnd, id)];
    default: return []; // 'interleave' e 'review' dependem do histórico do aluno (ver buildLesson)
  }
}

/** Exercício de revisão a partir de uma chave do Caderno/FSRS ("L001:c3", "L001@2.5", "L001@q1"). */
export function exerciseForKey(key: string, rnd: () => number, id: string): Exercise | null {
  const m = /^(L\d{3})([:@])(.+)$/.exec(key);
  if (!m) return null;
  const lv = levelContent(m[1]);
  if (!lv) return null;
  if (m[2] === ':') {
    const it = itemOf(lv, m[3]);
    if (!it) return null;
    const r = rnd();
    if (it.kind === 'chunk') return r < 0.4 ? choose(lv, it, 'en-pt', rnd, id) : r < 0.7 ? choose(lv, it, 'pt-en', rnd, id) : listen(lv, it, rnd, id);
    const short = tokens(it.en).length <= 9;
    return r < 0.35 ? bank(lv, it, 'pt-en', rnd, id) : r < 0.55 ? listen(lv, it, rnd, id) : r < 0.8 || !short ? dictation(lv, it, id) : write(lv, it, 'first', id);
  }
  const q = /^q(\d+)$/.exec(m[3]);
  if (q) return lv.listening.questions[Number(q[1])] ? question(lv, Number(q[1]), rnd, id) : null;
  const st = /^(\d+)\.(\d+)$/.exec(m[3]);
  if (!st) return null;
  const step = lv.lessons[Number(st[1]) - 1]?.steps[Number(st[2])];
  if (!step) return null;
  const ex = buildStep(lv, Number(st[1]), Number(st[2]), step, rnd, id)[0];
  return ex ? { ...ex, id } : null;
}

const graded = (e: Exercise) => e.kind !== 'learn' && e.kind !== 'note' && e.kind !== 'speak' && e.kind !== 'roleplay' && e.kind !== 'match';

/** Este cartão ainda aponta para algo que existe no conteúdo atual? (só lacunas e perguntas de contexto têm chave de passo) */
export function cardExists(key: string): boolean {
  const m = /^(L\d{3})(?::(.+)|@q(\d+)|@(\d+)\.(\d+))$/.exec(key);
  const lv = m && levelContent(m[1]);
  if (!m || !lv) return false;
  if (m[2]) return !!itemOf(lv, m[2]);
  if (m[3]) return !!lv.listening.questions[Number(m[3])];
  const kind = lv.lessons[Number(m[4]) - 1]?.steps[Number(m[5])]?.kind;
  return kind === 'fill' || kind === 'context';
}
/** Depois de uma atualização do conteúdo, descarta os cartões que ficaram sem item correspondente. */
export function pruneCards(p: Profile): Profile {
  if (p.content === curriculum.version) return p;
  return { ...p, content: curriculum.version, srs: Object.fromEntries(Object.entries(p.srs).filter(([k]) => cardExists(k))) };
}

/** Intercalação: mistura o nível atual com itens de níveis anteriores já iniciados (abre só os níveis sorteados). */
export function interleave(lv: LevelContent, p: Profile, count: number, rnd: () => number): Exercise[] {
  const n = levelNumber(lv.id);
  const prev = AVAILABLE.filter((l) => l.n < n && lessonsDone(p, l.id) > 0);
  const nPrev = prev.length ? Math.floor(count / 2) : 0;
  const fromPrev: string[] = [];
  for (const k of shuffle(Object.keys(p.srs).filter((x) => /^L\d{3}:/.test(x) && levelNumber(x.slice(0, 4)) < n), rnd)) {
    if (fromPrev.length >= nPrev) break;
    if (cardExists(k)) fromPrev.push(k);
  }
  if (fromPrev.length < nPrev) { // poucos cartões: completa com itens de alguns níveis já feitos
    const more = pick(prev, 4, rnd).flatMap((l) => allItems(levelContent(l.id)!).map((it) => itemKey(l.id, it.ref))).filter((k) => !fromPrev.includes(k));
    fromPrev.push(...pick(more, nPrev - fromPrev.length, rnd));
  }
  const cur = allItems(lv).map((it) => itemKey(lv.id, it.ref));
  const seenCur = cur.filter((k) => p.srs[k]);
  const fromCur = pick(seenCur.length >= count - fromPrev.length ? seenCur : cur, count - fromPrev.length, rnd);
  return shuffle([...fromPrev, ...fromCur], rnd).map((k, i) => exerciseForKey(k, rnd, `mix.${i}`)).filter(Boolean) as Exercise[];
}

/** Revisão Cirúrgica: itens com menor probabilidade de lembrança (FSRS) + palavras de pronúncia mais fraca. */
export function surgicalReview(lv: LevelContent, p: Profile, count: number, rnd: () => number): Exercise[] {
  const n = levelNumber(lv.id);
  const words = weakWords(p, 2);
  const keys = weakestKeys(p.srs, (k) => /^L\d{3}/.test(k) && Number(k.slice(1, 4)) <= n, count - words.length);
  const out = keys.map((k, i) => exerciseForKey(k, rnd, `rev.${i}`)).filter(Boolean) as Exercise[];
  if (out.length < count - words.length) {
    const extra = pick(allItems(lv).map((it) => itemKey(lv.id, it.ref)).filter((k) => !keys.includes(k)), count - words.length - out.length, rnd);
    extra.forEach((k, i) => { const e = exerciseForKey(k, rnd, `rev.x${i}`); if (e) out.push(e); });
  }
  words.forEach((w, i) => out.push(wordSpeak(w.w, `rev.w${i}`)));
  return shuffle(out, rnd);
}

/** Blocos já vistos (níveis começados), para os treinos livres. Com muitos níveis feitos, sorteia alguns em vez de abrir todos. */
export function knownChunks(p: Profile, rnd: () => number, max = 14): { levelId: string; it: Item }[] {
  const known = AVAILABLE.filter((l) => lessonsDone(p, l.id) > 0 || l.n < (p.placed ?? 0));
  const levels = known.length > max ? pick(known, max, rnd) : known;
  if (!levels.length) levels.push(AVAILABLE[0]);
  return levels.flatMap((l) => chunkPool(levelContent(l.id)!).map((it) => ({ levelId: l.id, it })));
}
const compact = (x: { it: Item }) => x.it.en.length <= 26 && x.it.pt.length <= 30;
/** Os pares aparecem no fim do fundamento (blocos novos), no começo do diálogo e no começo da intercalação (com níveis anteriores). */
function lessonMatch(lv: LevelContent, slot: number, p: Profile, rnd: () => number): Exercise | null {
  if (slot !== 1 && slot !== 4 && slot !== 7) return null;
  const own = chunkPool(lv).map((it) => ({ levelId: lv.id, it }));
  const taught = new Set((lv.lessons[0]?.steps ?? []).flatMap((s) => (s.kind === 'learn' ? [s.ref] : [])));
  let items = slot === 1 ? own.filter((x) => taught.has(x.it.ref)) : slot === 4 ? own.filter((x) => Number(x.it.ref.slice(1)) <= 7) : own;
  if (slot === 7) {
    const prev = knownChunks(p, rnd, 4).filter((x) => x.levelId < lv.id).filter(compact);
    items = [...pick(items.filter(compact), 3, rnd), ...pick(prev, 2, rnd), ...pick(items, 5, rnd)];
  } else if (slot === 4) items = shuffle([...items.filter(compact)], rnd).concat(items);
  const ex = matchPairs(items, `${lv.id}@${slot}.pares`);
  ex.pairs = ex.pairs!.slice(0, 5);
  return ex.pairs.length >= 4 ? ex : null;
}

/** Monta a lição (slot 1–10) de um nível. */
export function buildLesson(lv: LevelContent, slot: number, p: Profile, rnd: () => number): { spec: LessonSpec; exercises: Exercise[] } {
  const spec = lv.lessons[slot - 1];
  const exercises: Exercise[] = [];
  spec.steps.forEach((st, i) => {
    if (st.kind === 'interleave') exercises.push(...interleave(lv, p, st.count, rnd));
    else if (st.kind === 'review') exercises.push(...surgicalReview(lv, p, st.count, rnd));
    else exercises.push(...buildStep(lv, slot, i, st, rnd));
  });
  const m = lessonMatch(lv, slot, p, rnd);
  if (m) exercises.splice(slot === 1 ? exercises.length : 0, 0, m);
  return { spec, exercises };
}

/** Treino de Revisão & Pronúncia: itens vencidos (FSRS) + palavras do Registro de Fonemas. Restaura 1 escudo. */
export function buildPractice(p: Profile, rnd: () => number, now = Date.now()): Exercise[] {
  const keys = dueKeys(p.srs, now, 40).filter(cardExists).slice(0, 8);
  const out = keys.map((k, i) => exerciseForKey(k, rnd, `prc.${i}`)).filter(Boolean) as Exercise[];
  weakWords(p, 3).forEach((w, i) => out.push(wordSpeak(w.w, `prc.w${i}`)));
  return shuffle(out, rnd);
}
/** Treino só de pronúncia (Caderno → Registro de Fonemas). */
export function buildPhonPractice(p: Profile): Exercise[] {
  return weakWords(p, 8).map((w, i) => wordSpeak(w.w, `phon.${i}`));
}

/** Pares: 4 rodadas com os blocos que você já viu (os mais esquecidos primeiro). */
export function buildPairs(p: Profile, rnd: () => number, rounds = 4): Exercise[] {
  const all = knownChunks(p, rnd).filter(compact);
  const weak = weakestKeys(p.srs, (k) => /^L\d{3}:c\d+$/.test(k), rounds * 3).filter(cardExists);
  const first = weak.map((k) => ({ levelId: k.slice(0, 4), it: itemOf(levelContent(k.slice(0, 4))!, k.slice(5))! })).filter(compact);
  const pool = [...first, ...shuffle(all.filter((x) => !first.some((f) => f.levelId === x.levelId && f.it.ref === x.it.ref)), rnd)];
  const out: Exercise[] = [];
  for (let r = 0; r < rounds && pool.length >= 4; r++) {
    const ex = matchPairs(shuffle(pool.splice(0, 5), rnd), `pares.${r}`);
    if (ex.pairs!.length >= 4) out.push(ex);
  }
  return out;
}

/** Desafio Relâmpago: perguntas curtas em série (inglês → português e português → inglês), sem repetir até esgotar. */
export interface Flash { en: string; pt: string; voice: string; toPt: boolean; options: string[]; answer: string; key: string }
export function flashDeck(p: Profile, rnd: () => number, size = 60): Flash[] {
  const all = knownChunks(p, rnd).filter((x) => x.it.en.length <= 34 && x.it.pt.length <= 40);
  const deck: Flash[] = [];
  while (deck.length < size && all.length >= 4) {
    for (const x of shuffle(all, rnd)) {
      const toPt = rnd() < 0.6; const answer = toPt ? x.it.pt : x.it.en;
      const wrong = distinct(all.map((y) => (toPt ? y.it.pt : y.it.en)), [answer], 2, rnd);
      deck.push({ en: x.it.en, pt: x.it.pt, voice: x.it.voice, toPt, answer, options: shuffle([answer, ...wrong], rnd), key: itemKey(x.levelId, x.it.ref) });
      if (deck.length >= size) break;
    }
  }
  return deck;
}

/** Ouvido Afiado: ouve-se uma das duas palavras do par; o aluno diz qual foi. */
export interface EarRound { group: EarGroup; a: [string, string]; b: [string, string]; voice: string; heard: string }
export function earRounds(rnd: () => number, count = 12, groupId?: string): EarRound[] {
  const pool = earGroups.filter((g) => !groupId || g.id === groupId).flatMap((g) => g.pairs.map((p, i) => ({ g, p, i })));
  return pick(pool, count, rnd).map(({ g, p, i }) => ({ group: g, a: [p[0], p[1]], b: [p[2], p[3]], voice: earVoice(g.id, i, p[0], p[2]), heard: rnd() < 0.5 ? p[0] : p[2] }));
}

// ─────────────── Teste de Nivelamento (busca adaptativa pelos blocos de níveis) ───────────────
/** Primeiro nível de cada bloco com conteúdo pronto. */
export const placementSteps = () => {
  const by = new Map<number, number[]>();
  AVAILABLE.forEach((l) => by.set(l.block, [...(by.get(l.block) ?? []), l.n]));
  return [...by.entries()].sort((a, b) => a[0] - b[0]).map(([block, ns]) => ({ block, first: ns[0], levels: ns }));
};
/** Perguntas de um bloco: uma lacuna de gramática, uma escolha de sentido e uma escuta, de níveis sorteados do bloco. */
export function placementProbe(levels: number[], rnd: () => number, round: number): Exercise[] {
  const ids = pick(levels, 3, rnd).map((n) => AVAILABLE.find((l) => l.n === n)!.id);
  const at = (i: number) => levelContent(ids[i % ids.length])!;
  const steps = (lv: LevelContent, kind: Step['kind']) => lv.lessons.flatMap((ls) => ls.steps.map((st, i) => ({ ls, st, i })).filter((x) => x.st.kind === kind));
  const out: Exercise[] = [];
  const f = pick(steps(at(0), 'fill'), 1, rnd)[0];
  if (f) out.push(buildStep(at(0), f.ls.slot, f.i, f.st, rnd, `nv${round}.0`)[0]);
  const lineOf = (lv: LevelContent) => pick(linePool(lv).filter((x) => tokens(x.en).length >= 4), 1, rnd)[0];
  out.push(choose(at(1), lineOf(at(1)), 'en-pt', rnd, `nv${round}.1`));
  out.push(listen(at(2), lineOf(at(2)), rnd, `nv${round}.2`));
  return out.map((e) => ({ ...e, srsKey: undefined }));
}
/**
 * Busca adaptativa: blocos < lo já dominados, bloco hi ainda difícil. Quando a busca fecha, uma rodada extra confirma
 * o último bloco vencido, para que um chute de sorte não leve ninguém longe demais.
 */
export interface PlacementState { lo: number; hi: number; confirming: boolean; done: boolean }
export const placementStart = (blocks: number): PlacementState => ({ lo: 0, hi: blocks, confirming: false, done: blocks === 0 });
/** Bloco testado na rodada atual. */
export const placementBlock = (s: PlacementState) => (s.confirming ? s.lo - 1 : Math.floor((s.lo + s.hi) / 2));
export function placementNext(s: PlacementState, pass: boolean): PlacementState {
  if (s.confirming) { const at = pass ? s.lo : s.lo - 1; return { lo: at, hi: at, confirming: false, done: true }; }
  const mid = placementBlock(s); const lo = pass ? mid + 1 : s.lo; const hi = pass ? s.hi : mid;
  return { lo, hi, confirming: lo >= hi && lo > 0, done: lo >= hi && lo === 0 };
}

export const isGraded = graded;
export function checkAnswer(ex: Exercise, given: string): boolean {
  if (ex.kind === 'dictation') return dictationOk(ex.answer, given);
  if (ex.kind === 'write') return writeOk(ex.accept ?? [ex.answer], given);
  return norm(given) === norm(ex.answer);
}
/** Acertou, mas escorregou na grafia ("dont", "mornin")? Devolve a frase certa com o ponto de atenção marcado. */
export function spelling(ex: Exercise, given: string): { w: string; ok: boolean }[] | null {
  if (ex.kind !== 'write' && ex.kind !== 'dictation') return null;
  if (!slipped(ex.accept ?? [ex.answer], given)) return null;
  const words = compare(ex, given); return words.some((x) => !x.ok) ? words : null;
}
/** Compara a resposta do aluno com o modelo mais próximo e marca as palavras que faltaram (maior subsequência comum). */
export function compare(ex: Exercise, given: string): { w: string; ok: boolean }[] {
  const mine = norm(given).split(' ').filter(Boolean);
  const best = (ex.accept ?? [ex.answer]).map((model) => {
    const words = model.split(/\s+/); const key = words.map(norm);
    const L = Array.from({ length: words.length + 1 }, () => new Array<number>(mine.length + 1).fill(0));
    for (let i = words.length - 1; i >= 0; i--) for (let j = mine.length - 1; j >= 0; j--) L[i][j] = key[i] === mine[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    const out: { w: string; ok: boolean }[] = []; let j = 0;
    for (let i = 0; i < words.length; i++) {
      while (j < mine.length && L[i][j] === L[i][j + 1]) j++;
      const ok = j < mine.length && key[i] === mine[j] && L[i][j] === L[i + 1][j + 1] + 1;
      if (ok) j++;
      out.push({ w: words[i], ok });
    }
    return { out, rate: L[0][0] / words.length };
  }).sort((a, b) => b.rate - a.rate)[0];
  return best.rate >= 0.34 ? best.out : ex.answer.split(/\s+/).map((w) => ({ w, ok: true })); // quase nada em comum: mostra a resposta sem marcas
}
export { pronTips };
