import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { PACK_DIR, readPack } from './pack-reader';
import { curriculum, earGroups, levelContent, lineText, radio, readings, wisdom } from '../src/engine/content';
import { AVAILABLE, LEVELS, allItems, currentLevel, isDone, lessonId, lessonUnlocked, levelDone, levelUnlocked, nextSlot } from '../src/engine/levels';
import {
  buildLesson, buildPairs, buildPhonPractice, buildPractice, cardExists, checkAnswer, compare, earRounds, exerciseForKey, flashDeck, interleave, knownChunks, spelling,
  placementBlock, placementNext, placementProbe, placementStart, placementSteps, pruneCards, roleplay, surgicalReview,
} from '../src/engine/exercises';
import { STATE_KEY, decodeState, encodeState, exportProfile, importProfile } from '../src/engine/backup';
import { RETENTION, dueKeys, retrievability, review, weakestKeys, W } from '../src/engine/srs';
import { mulberry32 } from '../src/engine/rng';
import {
  newProfile, tierName, regenShields, touchStreak, activeStreak, dayKey, MAX_SHIELDS, SHIELD_REGEN_MS, stars, ensureDaily, bump, MISSIONS,
  standings, settleLeague, TIERS, migrateProfile, claimVault, vaultAvailable, missionsAllDone, VAULT_TALENTS, markDay,
} from '../src/engine/game';
import { completeLesson } from '../src/engine/progress';
import { REMINDER_HOURS, remindersFor } from '../src/engine/reminder';
import { scoreWords, bestMatch, dictationOk, slipped, tipFor, writeOk, firstLetters, expand, recordPhon, weakWords } from '../src/engine/pron';
import { beat, wordAt } from '../src/engine/beat';
import type { AppState, Exercise, Profile } from '../src/types';

const rnd = mulberry32(42);
const DAY = 86400000;
const fresh = () => newProfile('t', 'Teste', false, 'M');
const complete = (p: Profile, levelId: string, upTo = 10): Profile => {
  const c = { ...p.completed };
  for (let s = 1; s <= upTo; s++) c[lessonId(levelId, s)] = 3;
  return { ...p, completed: c };
};
function checkExercise(e: Exercise, where: string) {
  if (e.options) { assert.ok(e.options.includes(e.answer), `${where}: opção correta ausente`); assert.equal(new Set(e.options).size, e.options.length, `${where}: opções repetidas`); assert.ok(e.options.length >= 2, `${where}: poucas opções`); }
  if (e.bank) {
    const pool = [...e.bank];
    for (const w of e.answer.replace(/[.,!?;:"“”]/g, '').split(/\s+/)) { const i = pool.indexOf(w); assert.ok(i >= 0, `${where}: palavra ${w} ausente do banco`); pool.splice(i, 1); }
    assert.ok(checkAnswer(e, e.answer), `${where}: resposta do banco não confere`);
  }
  if (e.kind === 'write') assert.ok(checkAnswer(e, e.answer) && writeOk(e.accept!, e.answer.toLowerCase()), `${where}: tradução correta recusada`);
  if (e.kind === 'dictation') assert.ok(checkAnswer(e, e.answer), `${where}: ditado correto recusado`);
  if (e.kind === 'choose' && e.question.includes('___')) assert.ok(!e.question.includes(` ${e.answer} `) || e.question.split('___').length === 2, `${where}: lacuna`);
  if (e.kind === 'match') {
    const ps = e.pairs!; assert.ok(ps.length >= 4 && ps.length <= 5, `${where}: ${ps.length} pares`);
    assert.equal(new Set(ps.map((x) => x.en.toLowerCase())).size, ps.length, `${where}: inglês repetido nos pares`); assert.equal(new Set(ps.map((x) => x.pt.toLowerCase())).size, ps.length, `${where}: português repetido nos pares`);
  }
  if (e.kind !== 'note') assert.ok(e.question, `${where}: sem enunciado`);
}

// ── Currículo e lições de todos os níveis disponíveis ──
assert.equal(LEVELS.length, 130);
assert.equal(AVAILABLE.length, 130, 'os 130 níveis têm conteúdo');
let count = 0;
for (const l of AVAILABLE) {
  const lv = levelContent(l.id)!;
  for (let slot = 1; slot <= 10; slot++) {
    if (lv.lessons[slot - 1].type === 'cronica') continue;
    const { exercises } = buildLesson(lv, slot, fresh(), rnd);
    assert.ok(exercises.length >= 3, `${l.id}-${slot}: exercícios`);
    exercises.forEach((e) => { count++; checkExercise(e, `${l.id}-${slot}/${e.id}`); });
    assert.equal(new Set(exercises.map((e) => e.id)).size, exercises.length, `${l.id}-${slot}: ids repetidos`);
  }
}
// Nível 01 completo: 10 lições na cadência oficial
const L1 = levelContent('L001')!;
assert.deepEqual(L1.lessons.map((x) => x.type), ['fundamento', 'construcao', 'escuta', 'dialogo', 'fala', 'escrita', 'intercalacao', 'cronica', 'revisao', 'checkpoint']);
assert.equal(L1.chronicle.segments.length, 4);
assert.equal(L1.origin, 'autoral');

// ── Desbloqueio ──
let p = fresh();
assert.ok(levelUnlocked(p, 'L001') && !levelUnlocked(p, AVAILABLE[1].id));
assert.ok(lessonUnlocked(p, 'L001', 1) && !lessonUnlocked(p, 'L001', 2));
assert.ok(!levelUnlocked(p, 'L003') && !levelUnlocked(p, 'L999'), 'nível futuro ou inexistente fica trancado');
p = complete(p, 'L001', 4);
assert.ok(lessonUnlocked(p, 'L001', 5) && !lessonUnlocked(p, 'L001', 6));
assert.equal(nextSlot(p, 'L001'), 5);
assert.equal(currentLevel(p).id, 'L001');
p = complete(p, 'L001');
assert.ok(levelDone(p, 'L001') && levelUnlocked(p, AVAILABLE[1].id));
assert.equal(currentLevel(p).id, AVAILABLE[1].id);

// ── FSRS ──
let c = review(undefined, true, 0);
assert.equal(c.s, W[2]); assert.equal(c.reps, 1); assert.equal(Math.round((c.due - 0) / DAY), Math.round(W[2]));
assert.ok(Math.abs(retrievability(c, 0) - 1) < 1e-9);
assert.ok(Math.abs(retrievability(c, c.s * DAY) - RETENTION) < 1e-6, 'R(S) = 90%');
const c2 = review(c, true, c.due);
assert.ok(c2.s > c.s && c2.due - c.due > c.due - 0, 'intervalo cresce após acerto');
const lapse = review(c2, false, c2.due);
assert.ok(lapse.s < c2.s && lapse.lapses === 1 && lapse.due - c2.due === 10 * 60 * 1000, 'erro reduz a estabilidade e volta em 10 min');
const same = review(c, true, 1000);
assert.ok(Math.abs(same.s - c.s) < 1e-3, 'revisão no mesmo instante não infla a memória');
const wrongFirst = review(undefined, false, 0);
assert.equal(wrongFirst.s, W[0]);
assert.deepEqual(dueKeys({ a: { ...c, due: 5 }, b: { ...c, due: 10 ** 15 } }, 10), ['a']);
assert.deepEqual(weakestKeys({ a: c, b: { ...c, last: -100 * DAY } }, () => true, 1, 0), ['b']);

// ── Exercícios a partir das chaves do Caderno ──
assert.ok(exerciseForKey('L001:c4', rnd, 'x'));
assert.ok(exerciseForKey('L001:s9', rnd, 'x'));
assert.ok(exerciseForKey('L001:d1.5', rnd, 'x'));
assert.ok(exerciseForKey('L001@2.5', rnd, 'x'));
assert.ok(exerciseForKey('L001@q1', rnd, 'x'));
assert.equal(exerciseForKey('u1l1:v:Sir', rnd, 'x'), null);

// ── Intercalação e Revisão Cirúrgica ──
let q = complete(fresh(), 'L001');
q = { ...q, srs: { 'L001:c4': review(undefined, true, Date.now() - 30 * DAY), 'L001:s9': review(undefined, true, Date.now()) } };
const second = levelContent(AVAILABLE[1].id)!;
const mix = interleave(second, q, 8, rnd);
assert.equal(mix.length, 8);
assert.ok(mix.some((e) => e.srsKey?.startsWith('L001')) && mix.some((e) => e.srsKey?.startsWith(second.id)), 'intercalação mistura níveis');
q = recordPhon(q, [{ word: 'thank', status: 'bad' }, { word: 'morning', status: 'near' }, { word: 'Good', status: 'good' }]);
const rev = surgicalReview(L1, q, 8, rnd);
assert.equal(rev.length, 8);
assert.equal(rev.filter((e) => e.word).length, 2, 'revisão inclui as palavras de pronúncia mais fraca');
assert.ok(rev.some((e) => e.srsKey === 'L001:c4'), 'revisão prioriza o item mais esquecido');
const prc = buildPractice(q, rnd, Date.now() + 365 * DAY);
assert.ok(prc.length >= 3 && prc.some((e) => e.word));
assert.equal(buildPhonPractice(q).length, 2);
assert.deepEqual(weakWords(q).map((w) => w.w), ['thank', 'morning']);

// ── Recompensas, Talentos de Ouro e Provérbios ──
let r = completeLesson(fresh(), { lessonId: 'L001-10', type: 'checkpoint', errors: 0, wisdomId: 'w19' });
assert.equal(r.r.gold, 2); assert.equal(r.p.gold, 2); assert.equal(r.p.proverbs.w19.seen, 1);
assert.equal(completeLesson(r.p, { lessonId: 'L001-10', type: 'checkpoint', errors: 0 }).r.gold, 0, 'ouro só na primeira vez');
r = completeLesson(fresh(), { lessonId: 'L001-08', type: 'cronica', errors: 1 });
assert.equal(r.p.daily.c.chronicles, 1); assert.equal(r.p.daily.c.lessons, 1); assert.equal(r.p.gold, 0);
const prac = completeLesson({ ...fresh(), shields: { count: 2, updatedAt: Date.now() } }, { type: 'practice', errors: 0 });
assert.equal(prac.p.shields.count, 3); assert.equal(prac.p.daily.c.practice, 1);
assert.ok(wisdom.some((w) => w.id === 'w19'));

// ── Ofensiva com Escudo de Guarda ──
let g = fresh();
const daysAgo = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return dayKey(d); };
g = touchStreak(g); assert.equal(g.streak.count, 1); g = touchStreak(g); assert.equal(g.streak.count, 1);
assert.equal(touchStreak({ ...g, streak: { count: 4, last: daysAgo(1) } }).streak.count, 5);
assert.equal(touchStreak({ ...g, streak: { count: 4, last: '2000-01-01' } }).streak.count, 1);
const guarded = touchStreak({ ...g, guards: 1, streak: { count: 9, last: daysAgo(2) } });
assert.equal(guarded.streak.count, 10); assert.equal(guarded.guards, 0);
assert.equal(activeStreak({ ...g, guards: 1, streak: { count: 9, last: daysAgo(2) } }), 9);
assert.equal(activeStreak({ ...g, guards: 0, streak: { count: 9, last: daysAgo(2) } }), 0);
assert.equal(touchStreak({ ...g, guards: 1, streak: { count: 9, last: daysAgo(3) } }).streak.count, 1);

// ── Missões diárias e Cofre Diário ──
const ctx = { chronicleAvailable: false, hasDue: false, hour: 15 };
let m = ensureDaily(fresh(), ctx, '2026-01-05');
assert.equal(m.daily.picked.length, 3); assert.equal(new Set(m.daily.picked).size, 3);
assert.ok(!m.daily.picked.includes('chron') && !m.daily.picked.includes('early') && !m.daily.picked.includes('practice'));
assert.deepEqual(ensureDaily(m, ctx, '2026-01-05').daily.picked, m.daily.picked);
m = bump(m, 'lessons', 2, '2026-01-05'); assert.equal(m.daily.c.lessons, 2);
assert.equal(ensureDaily(m, ctx, '2026-01-06').daily.c.lessons, undefined);
assert.ok(MISSIONS.length >= 6);
const today = dayKey();
let v = ensureDaily(fresh(), ctx, today);
assert.ok(!vaultAvailable(v));
for (const id of v.daily.picked) { const def = MISSIONS.find((x) => x.id === id)!; v = bump(v, def.counter, def.goal, today); }
assert.ok(missionsAllDone(v) && vaultAvailable(v));
v = { ...v, shields: { count: 1, updatedAt: Date.now() } };
const opened = claimVault(v);
assert.equal(opened.talents, v.talents + VAULT_TALENTS); assert.equal(opened.shields.count, MAX_SHIELDS);
assert.equal(claimVault(opened), opened, 'cofre abre uma vez por dia');

// ── Liga semanal ──
assert.equal(TIERS.length, 6); assert.equal(tierName(5, 'F'), 'Matriarca'); assert.equal(tierName(2, 'M'), 'Cavaleiro');
const lg = { ...fresh(), league: { tier: 1, week: '2026-W01' } };
assert.equal(settleLeague({ ...lg, weekXp: { week: '2026-W01', xp: 99999 } }, new Date('2026-01-12T10:00:00')).league.tier, 2);
assert.equal(settleLeague({ ...lg, weekXp: { week: '2026-W01', xp: 0 } }, new Date('2026-01-12T10:00:00')).league.tier, 0);
assert.equal(standings(lg, 0.5).length, 30);

// ── Migração de perfis antigos ──
const old = { ...fresh(), srs: { 'u1l1:v:Sir': { ease: 2.5, interval: 1, due: 0, reps: 1 } }, gold: undefined, phon: undefined, goal: undefined, chests: ['u1'] } as unknown as Profile;
const mig = migrateProfile(old);
assert.deepEqual(mig.srs, {}); assert.equal(mig.gold, 0); assert.equal(mig.goal, 2); assert.deepEqual(mig.phon, {}); assert.deepEqual(mig.chests, []); assert.equal(mig.asr, true);

// ── Fala, escrita e ditado ──
assert.equal(expand("I'm fine, it's 6"), 'i am fine it is six');
assert.equal(expand('$20 at 7:00, 10% off on the 21st in 1822 and 2015'), 'twenty dollars at seven oclock ten percent off on the twenty first in eighteen twenty two and twenty fifteen');
assert.equal(expand("Paulo's worst-case plan costs $2 million, ma'am"), 'paulos worst case plan costs two million dollars maam');
const sc = scoreWords('Good morning, Sir.', 'good morning sir', 0.9);
assert.deepEqual(sc.words.map((w) => w.status), ['good', 'good', 'good']); assert.equal(sc.accuracy, 1);
assert.deepEqual(scoreWords('I am fine, thank you.', "I'm fine thank you", 0.9).words.map((w) => w.status), ['good', 'good', 'good', 'good', 'good']);
const sc2 = scoreWords('The truth is simple', 'the true is', 0.9);
assert.equal(sc2.words[1].status, 'near'); assert.equal(sc2.words[3].status, 'bad');
assert.equal(scoreWords('hello', 'hello', 0.3).words[0].status, 'near'); assert.equal(scoreWords('hello', 'hello', 0).words[0].status, 'good', 'confiança zero = não informada');
const says = (want: string, got: string) => scoreWords(want, got, 0.9).words.map((w) => w.status[0]).join('');
for (const [want, got] of [["I don't know, ma'am.", "I don't know ma'am"], ["I don't know, ma'am.", 'i do not know mam'], ["It's ten o'clock.", "it's 10:00"], ["It's late.", 'its late'], ["We're ready.", 'were ready'], ["We'll wait here.", 'well weight hear'],
  ['It costs twenty dollars.', 'it costs $20'], ['I am twenty-seven years old.', "I'm 27 years old"], ["We can't stay.", 'we cannot stay'], ['She is going to sing.', "she's gonna sing"], ['Hello, José!', 'hello jose'], ['Heloísa and Davi are here.', 'eloisa and davy are here'],
  ['Brazil became independent in 1822.', 'brazil became independent in 1822'], ["That's my mother's book.", "that's my mothers book"], ['Good morning, Mr. Keller.', 'good morning mister keller']]) assert.match(says(want, got), /^g+$/, `“${want}” dito certo (“${got}”) recebeu ${says(want, got)}`);
assert.equal(says('I like bread.', 'i like red'), 'ggn'); assert.equal(says('He works here.', 'he here'), 'gbg'); assert.equal(says("I don't know.", 'i know'), 'gbg'); assert.equal(says('The sheep is big.', 'the ship is big')[1], 'n'); assert.equal(says('I think so.', 'i sink so')[1], 'n');
assert.ok(bestMatch('yes please thank you very much', ['Yes, please. Thank you very much.']).f1 > 0.9);
assert.ok(dictationOk('Good morning, Sir.', 'good morning sir') && !dictationOk('Good morning, Sir.', 'good evening sir'));
assert.ok(dictationOk("I don't.", 'i don’t') && dictationOk('Hi, José!', 'hi jose') && dictationOk('I have two sons.', 'I have 2 sons') && !dictationOk('It is his.', 'it is this'));
assert.ok(writeOk(['Hello, I am Alice.'], "hello, i'm alice") && writeOk(['Good morning, Ma\'am.'], 'good morning maam') && !writeOk(['Goodbye, Sir.'], 'good night sir'));
assert.ok(writeOk(['Thank you, Ma\'am. Punctuality is respect.'], 'thank you maam punctuality is respct'));
// Digitação × inglês: letra trocada que não forma outra palavra passa; trocar a palavra, o plural ou a pessoa do verbo, não.
const wrong: [string, string][] = [['She is my sister, Sir.', 'He is my sister, Sir'], ['She works at the hospital.', 'She work at the hospital'], ['I like the books.', 'I like the book'], ['He bought a house.', 'He brought a house'],
  ['The book is on the table.', 'The book is in the table'], ['I have an apple.', 'I have a apple'], ["I don't know him.", 'I know him'], ['This is my son, Sir.', 'This is my sun, Sir'], ['We live in the city.', 'We lived in the city'],
  ['My wife is a doctor.', 'My wine is a doctor'], ['Nice to meet you, Sir.', 'Nice to meat you, Sir'], ['Nice to meet you, Sir.', 'Mice to meet you, Sir']];
wrong.forEach(([a, t]) => { assert.ok(!writeOk([a], t), `escrita aceitou ${t}`); assert.ok(!dictationOk(a, t), `ditado aceitou ${t}`); });
const fine: [string, string, boolean][] = [["I don't know.", 'i dont know', true], ["I don't know.", 'I don’t know', false], ["I don't know.", 'I do not know', false], ["It's raining, isn't it?", 'its raining isnt it', true],
  ["We'll be there at eight o'clock.", 'well be there at eight oclock', true], ['Good morning, my friend.', 'Good mornin my friend', true], ['Good morning, my friend.', 'goodmorning my friend', true], ["My father's house is old.", 'my fathers house is old', true]];
fine.forEach(([a, t, slip]) => { assert.ok(writeOk([a], t), `escrita recusou ${t}`); assert.equal(slipped([a], t), slip, `deslize em ${t}`); });
const dont = { kind: 'write', answer: "I don't know.", accept: ["I don't know."], question: '' } as unknown as Parameters<typeof spelling>[0];
assert.deepEqual(spelling(dont, 'i dont know')?.filter((x) => !x.ok).map((x) => x.w), ["don't"]); assert.equal(spelling(dont, 'I don’t know.'), null);
assert.equal(firstLetters('Hello, I am Alice.'), 'H____, I a_ A____.');
assert.equal(tipFor('truth').id, 'th_voiceless'); assert.equal(tipFor('school').id, 's_cluster'); assert.equal(tipFor("Ma'am").id, 'ae_sound'); assert.equal(tipFor('you').id, 'generic');

// ── Escudos e estrelas ──
let sh = { ...fresh(), shields: { count: 2, updatedAt: 0 } };
assert.equal(regenShields(sh, 3 * SHIELD_REGEN_MS + 1).shields.count, 5);
assert.equal(regenShields(sh, SHIELD_REGEN_MS).shields.count, 3);
assert.deepEqual([stars(0), stars(2), stars(5)], [3, 2, 1]);
assert.ok(!isDone(fresh(), 'L001', 1));

// ── Ligue os Pares, Desafio Relâmpago e Ouvido Afiado ──
const L30 = Array.from({ length: 30 }, (_, i) => AVAILABLE[i].id).reduce((a, id) => complete(a, id), fresh());
for (const who of [fresh(), q, L30]) {
  const rounds = buildPairs(who, mulberry32(3));
  assert.ok(rounds.length >= 1 && rounds.length <= 4); rounds.forEach((e) => checkExercise(e, 'pares'));
  const deck = flashDeck(who, mulberry32(4));
  assert.equal(deck.length, 60, 'o baralho do Desafio Relâmpago dura o minuto inteiro');
  deck.forEach((d) => { assert.ok(d.options.includes(d.answer) && new Set(d.options).size === d.options.length && d.options.length === 3, `relâmpago: ${d.en}`); assert.ok(cardExists(d.key)); });
}
assert.equal(buildPairs(L30, mulberry32(5)).length, 4);
assert.ok(new Set(knownChunks(L30, rnd, 5).map((x) => x.levelId)).size <= 5, 'com muitos níveis feitos, só alguns são abertos');
assert.ok(buildPairs({ ...L30, srs: { 'L007:c1': review(undefined, true, 0) } }, mulberry32(6)).some((e) => e.pairs!.some((x) => x.key === 'L007:c1')), 'o bloco mais esquecido entra nos pares');
const lesson = (slot: number) => buildLesson(L1, slot, L30, mulberry32(8)).exercises;
assert.equal(lesson(1).at(-1)!.kind, 'match'); assert.equal(lesson(4)[0].kind, 'match'); assert.ok(!lesson(2).some((e) => e.kind === 'match'));
assert.ok(buildLesson(levelContent('L020')!, 7, L30, mulberry32(9)).exercises[0].pairs!.some((x) => !x.key.startsWith('L020')), 'a intercalação junta pares de níveis anteriores');
earGroups.forEach((g) => earRounds(mulberry32(1), 12, g.id).forEach((r) => { assert.ok(r.group.id === g.id && [r.a[0], r.b[0]].includes(r.heard) && r.a[0] !== r.b[0], `ouvido ${g.id}`); }));
assert.equal(earRounds(rnd).length, 12);

// ── Conversa guiada: três turnos que se lembram do que já foi dito ──
let talks = 0;
for (const l of AVAILABLE) {
  const lv = levelContent(l.id)!; const t = roleplay(lv, 'x'); const total = 1 + (lv.roleplay.turns?.length ?? 0);
  assert.equal(t.length, total, `${l.id}: turnos`);
  t.forEach((e, i) => {
    assert.deepEqual(e.turn, [i + 1, total]); assert.equal(e.history!.length, i * 2); assert.ok(e.accept!.includes(e.answer), `${l.id}: modelo aceito`);
    assert.ok(e.accept!.every((a) => bestMatch(a, e.accept!).f1 > 0.99), `${l.id}: resposta aceita não é reconhecida`);
  });
  if (total === 3) talks++;
  assert.equal(roleplay(lv, 'x', 0).length, 1, 'no checkpoint, só a primeira pergunta');
}
assert.equal(talks, 130, 'todo nível tem conversa de três turnos');

// ── Teste de Nivelamento ──
const steps = placementSteps();
assert.equal(steps.length, 21); assert.equal(steps[0].first, 1); assert.equal(steps[20].first, 126);
/** Aluno simulado: passa em todo bloco < sabe; "sorte" = blocos em que chuta certo uma vez. */
const place = (sabe: number, sorte: number[] = []) => {
  let st = placementStart(steps.length); let rounds = 0; const luck = new Set(sorte);
  while (!st.done) { const b = placementBlock(st); st = placementNext(st, b < sabe || luck.delete(b)); assert.ok(++rounds <= 7, 'o teste não se alonga'); }
  return st.lo;
};
for (let k = 0; k <= steps.length; k++) assert.equal(place(k), k, `quem domina ${k} blocos começa no bloco ${k}`);
assert.ok(place(10, [10]) <= 10, 'um chute de sorte não leva o aluno adiante');
steps.forEach((b, i) => { const pr = placementProbe(b.levels, mulberry32(i + 1), i); assert.equal(pr.length, 3, `nivelamento do bloco ${i}`); pr.forEach((e) => { checkExercise(e, `nivelamento ${i}`); assert.equal(e.srsKey, undefined); }); });
const placed = { ...fresh(), placed: 39 };
assert.ok(levelUnlocked(placed, 'L039') && levelUnlocked(placed, 'L010') && !levelUnlocked(placed, 'L040'), 'o nivelamento abre os níveis até o ponto de partida');
assert.equal(currentLevel(placed).id, 'L039');
assert.equal(currentLevel(complete(placed, 'L039')).id, 'L040');

// ── Calendário da Constância, Rádio, Biblioteca e recordes ──
let cal = markDay(markDay(fresh(), '2026-03-01'), '2026-03-01'); assert.equal(cal.days['2026-03-01'], 2);
for (let i = 0; i < 420; i++) cal = markDay(cal, dayKey(new Date(2027, 0, 1 + i)));
assert.equal(Object.keys(cal.days).length, 400); assert.ok(!cal.days['2026-03-01'], 'guarda só os últimos 400 dias');
assert.equal(radio.length, curriculum.blocks.length);
radio.forEach((e, i) => { assert.equal(e.block, i); assert.ok(e.lines.length >= 8, `${e.id}: curto`); assert.equal(e.questions.length, 3); e.questions.forEach((x) => assert.ok(x.options.includes(x.answer) && new Set(x.options).size === x.options.length, `${e.id}: ${x.q}`)); });
readings.forEach((x) => { assert.ok(x.lines.length >= 4 && x.level >= 1 && x.level <= 130, x.id); x.questions.forEach((y) => assert.ok(y.options.includes(y.answer), `${x.id}: ${y.q}`)); x.lines.forEach((l) => assert.ok(lineText(l).length > 0)); });
assert.equal(completeLesson(fresh(), { type: 'radio', errors: 0 }).p.daily.c.radio, 1); assert.equal(completeLesson(fresh(), { type: 'reading', errors: 0 }).p.daily.c.reading, 1);
assert.deepEqual(completeLesson(fresh(), { type: 'flash', errors: 0 }).p.completed, {}, 'treino não destrava a trilha');

// ── Comparação da resposta com o modelo (o que faltou fica marcado) ──
const cmp = (accept: string[], given: string) => compare({ id: 'x', kind: 'write', prompt: '', question: '', answer: accept[0], accept }, given).map((x) => (x.ok ? x.w : `[${x.w}]`)).join(' ');
assert.equal(cmp(['I have two brothers.'], 'I have to brothers'), 'I have [two] brothers.');
assert.equal(cmp(['Good morning, Sir.', 'Good evening, Sir.'], 'good evening'), 'Good evening, [Sir.]');
assert.equal(cmp(['The bread is fresh.'], 'xyz'), 'The bread is fresh.');

// ── Cópia de segurança e gravação no aparelho ──
const rich: Profile = { ...q, name: 'Heloísa “Lôla” 🦅', talents: 321, proverbs: { w19: { seen: 2, memorized: true } }, placed: 27, radio: { R01: 3 }, books: { salmo23: 2 }, outfit: 'outfit-field' };
const code = exportProfile(rich); const back = importProfile(`Meu progresso:\n${code.slice(0, 90)}\n${code.slice(90)}\nAté logo!`)!;
assert.ok(back, 'código com texto em volta e quebras de linha'); assert.equal(back.name, rich.name); assert.deepEqual(back.completed, rich.completed); const hourly = (ph: Profile['phon']) => Object.fromEntries(Object.entries(ph).map(([k, e]) => [k, { ...e, at: Math.round(e.at / 36e5) }]));
assert.deepEqual(hourly(back.phon), hourly(rich.phon)); assert.equal(back.outfit, 'outfit-field'); assert.deepEqual(back.radio, rich.radio);
assert.deepEqual(Object.keys(back.srs), Object.keys(rich.srs)); assert.ok(Math.abs(back.srs['L001:c4'].s / rich.srs['L001:c4'].s - 1) < 0.06 && Math.abs(back.srs['L001:c4'].due - rich.srs['L001:c4'].due) <= 36e5);
assert.equal(importProfile(code.slice(0, -3)), null); assert.equal(importProfile(code.replace(/.$/, (x) => (x === 'A' ? 'B' : 'A'))), null); assert.equal(importProfile('olá'), null);
const heavy: Profile = { ...rich, srs: Object.fromEntries(AVAILABLE.flatMap((l) => allItems(levelContent(l.id)!).map((it) => [`${l.id}:${it.ref}`, review(undefined, true, Date.now())]))) };
// Curso inteiro concluído, com histórico realista de revisões: o código ainda cabe em uma mensagem do WhatsApp (65.536 letras)
const DAYMS = 864e5; const nowMs = Date.now(); const dice = mulberry32(7);
const graduate: Profile = { ...rich, completed: Object.fromEntries(AVAILABLE.flatMap((l) => Array.from({ length: 10 }, (_, i) => [lessonId(l.id, i + 1), 3]))),
  srs: Object.fromEntries(AVAILABLE.flatMap((l) => [...allItems(levelContent(l.id)!).map((it) => `${l.id}:${it.ref}`), ...Array.from({ length: 8 }, (_, i) => `${l.id}@${i + 1}.${i}`)].map((k, i) => {
    let t = nowMs - (130 - l.n) * 5 * DAYMS - (i % 10) * DAYMS; let x = review(undefined, dice() > 0.1, t);
    for (;;) { t = Math.max(x.due, t) + dice() * 5 * DAYMS; if (t > nowMs) return [k, x]; x = review(x, dice() > 0.12, t); }
  }))), days: Object.fromEntries(Array.from({ length: 400 }, (_, i) => [dayKey(new Date(nowMs - i * DAYMS)), 2])) };
const long = exportProfile(graduate); assert.ok(long.length < 65_000, `código de ${long.length} letras não cabe em uma mensagem`); assert.deepEqual(importProfile(long)!.completed, graduate.completed);
const state: AppState = { version: 1, activeProfileId: heavy.id, parentPin: '1234', reminder: 18, profiles: [heavy, { ...heavy, id: 'p2' }, fresh()] };
async function storage() {
  for (const [st, size] of [[state, undefined], [state, 50_000], [{ ...state, profiles: [fresh()] }, undefined]] as [AppState, number | undefined][]) {
    const db = new Map(encodeState(st, size)); assert.ok([...db.values()].every((x) => x.length <= 400_000), 'nenhum registro passa do limite do Android');
    const r = (await decodeState(async (k) => db.get(k) ?? null))!;
    assert.equal(r.profiles.length, st.profiles.length); assert.equal(r.parentPin, '1234'); assert.equal(r.reminder, 18); assert.deepEqual(Object.keys(r.profiles[0].srs), Object.keys(st.profiles[0].srs));
    if (db.size > 1) { db.delete(`${STATE_KEY}:0`); await assert.rejects(decodeState(async (k) => db.get(k) ?? null), /incompleto/); }
  }
  // Progresso gravado pela versão anterior do app (cartões por extenso, sem os campos novos)
  const { days: _d, radio: _r, books: _b, best: _x, placed: _p, ...v1 } = q;
  const old1 = (await decodeState(async (k) => (k === STATE_KEY ? JSON.stringify({ version: 1, activeProfileId: 't', parentPin: null, profiles: [v1] }) : null)))!;
  assert.deepEqual(old1.profiles[0].srs, q.srs); assert.deepEqual(old1.profiles[0].completed, q.completed); assert.deepEqual(old1.profiles[0].days, {});
}
// Cartões de itens que saíram do conteúdo somem uma única vez; os válidos ficam
const stale = pruneCards({ ...fresh(), srs: { 'L001:c4': c, 'L001:c99': c, 'L001:s98': c, 'L001@1.99': c, 'L001@q1': c, 'L001@q9': c, 'L777:c1': c } });
assert.deepEqual(Object.keys(stale.srs), ['L001:c4', 'L001@q1']); assert.equal(stale.content, curriculum.version); assert.equal(pruneCards(stale), stale);
for (const l of AVAILABLE) for (const sl of [1, 2, 4, 6, 10]) buildLesson(levelContent(l.id)!, sl, fresh(), mulberry32(l.n)).exercises.forEach((e) => { if (e.srsKey) assert.ok(cardExists(e.srsKey), `${l.id}-${sl}: cartão ${e.srsKey} não encontra o item`); });
assert.ok(buildPractice({ ...fresh(), srs: { 'L001:c99': { ...c, due: 0 }, 'L001:c4': { ...c, due: 1 } } }, rnd).length === 1, 'cartão órfão não trava a revisão');

// ── Lembrete diário: 7 avisos, só no futuro, nenhum no dia já estudado, e o último se despede ──
const at = new Date(2026, 11, 23, 14, 30); const remind = (hour: number | null | undefined, p: Profile) => remindersFor({ version: 1, activeProfileId: p.id, profiles: [p], parentPin: null, reminder: hour }, at);
assert.deepEqual(remind(undefined, q), []); assert.deepEqual(remind(null, q), []);
for (const p of [fresh(), q, graduate, { ...q, streak: { count: 9, last: '2026-12-23' }, days: { '2026-12-23': 1 }, anchor: 'Honrar minha família' }]) for (const h of REMINDER_HOURS) {
  const list = remind(h, p); const today = (p.days['2026-12-23'] ?? 0) > 0;
  assert.equal(list.length, 7); assert.ok(list.every((r, i) => r.at > at && r.at.getHours() === h && (!i || dayKey(r.at) > dayKey(list[i - 1].at))));
  assert.equal(dayKey(list[0].at), today || h <= 14 ? '2026-12-24' : '2026-12-23');
  assert.ok(list.every((r) => r.title && r.body.length > 15 && r.body.length < 260 && !/undefined|null|NaN/.test(r.title + r.body)), JSON.stringify(list)); assert.match(list[6].body, /último aviso/);
}
assert.equal(remind(18, { ...q, streak: { count: 9, last: '2026-12-23' } })[0].title, '9 dias seguidos');

// ── Palavras no compasso da voz: o relógio acompanha a voz mesmo quando o player informa mal a posição ──
{
  /** Toca de mentira: `voice(t)` é onde a voz está de verdade; `told(t)`, o que o player informa. Devolve o maior erro (ms de voz) depois de `after`. */
  const play = (rate: number, voice: (t: number) => number, told: (t: number) => number, from = 0, after = 0) => {
    const b = beat(rate, from); let worst = 0;
    for (let t = 0; t < 9000; t += 33) { if (b.due(t)) b.hear(told(t), t); const now = b.now(t); if (now >= 0 && t >= after) worst = Math.max(worst, Math.abs(now - voice(t))); }
    return Math.round(worst);
  };
  const rnd = mulberry32(7);
  for (const rate of [1, 0.7]) for (const from of [0, 1800]) {
    const voice = (t: number) => (t < 150 ? 0 : from + (t - 150) * rate); const name = `${rate}× a partir de ${from} ms`;
    const err = {
      exata: play(rate, voice, voice, from),
      tremida: play(rate, voice, (t) => voice(t) && voice(t) + (rnd() - 0.5) * 50, from),
      atrasando: play(rate, voice, (t) => (t < 150 ? 0 : from + (t - 150) * rate * 0.9), from),            // Android 11 do emulador
      adiantadaNoInicio: play(rate, voice, (t) => voice(t) && voice(t) + Math.max(0, 120 - t / 8), from, 1300),
    };
    assert.ok(err.exata <= 2 && err.tremida <= 90 && err.atrasando <= 130 && err.adiantadaNoInicio <= 40, `${name}: ${JSON.stringify(err)}`);
    // A voz para meio segundo (celular ocupado) e volta: as palavras esperam por ela.
    const stop = (t: number) => (t < 3000 ? voice(t) : t < 3500 ? voice(3000) : voice(t - 500));
    assert.ok(play(rate, stop, stop, from, 3800) <= 60, `${name}: não esperou a voz (${play(rate, stop, stop, from, 3800)} ms)`);
  }
  // Antes do salto para o meio da frase, o player ainda informa a posição antiga: ela não vale.
  const b = beat(1, 2000); b.hear(400, 0); assert.equal(b.now(50), -1); b.hear(2010, 100); assert.equal(b.now(150), 2060);
}

// ── Vozes: cada fala está inteira no arquivo do pacote, com um tempo por palavra (karaokê e trechos da mesma gravação) ──
let timed = 0;
const packIds = readdirSync(PACK_DIR).filter((x) => /^\w+\.bin$/.test(x)).map((x) => x.slice(0, -4));
const packs = new Map(packIds.map((id) => [id, readPack(id)!]));
for (const [id, { bytes, clips }] of packs) {
  const cuts = new Map<number, number>();
  for (const [key, c] of clips) {
    if (typeof c === 'string') { assert.equal(typeof packs.get(c)?.clips.get(key), 'object', `${id}: "${key}" aponta para ${c}, que não tem essa fala`); continue; }
    assert.equal(bytes.toString('latin1', c.at, c.at + 4), 'OggS', `${id}: "${key}" não começa em um clipe`); cuts.set(c.at, c.size);
    if (id === 'words') continue; // palavras soltas: a chave é a palavra, não o texto falado
    const text = key.split('|').slice(1).join('|'); timed++;
    assert.equal(c.ts.length, text.split(/\s+/).length, `${id}: uma marca por palavra em "${text}"`);
    assert.ok(c.ts.every((x, i) => i === 0 || x >= c.ts[i - 1]) && c.ts[c.ts.length - 1] < c.dur, `${id}: marcas fora de ordem em "${text}"`);
    const n = c.ts.length;   // tocando só um trecho, nem a palavra anterior nem a seguinte acendem
    if (n > 2) assert.deepEqual([wordAt(c.ts[0], c.ts, [1, n - 1]) > n - 2, wordAt(c.dur, c.ts, [1, n - 1]), wordAt(c.dur, c.ts)], [false, n - 2, n - 1], `${id}: trecho de "${text}"`);
  }
  let end = 0; for (const [at, size] of [...cuts].sort((x, y) => x[0] - y[0])) { assert.equal(at, end, `${id}: sobra ou falta no arquivo`); end = at + size; }
  assert.equal(end, bytes.length, `${id}: o arquivo tem ${bytes.length} bytes, o índice vai até ${end}`);
}

storage().then(() => {
  console.log(`✔ Motor OK (${count} exercícios gerados e verificados em ${AVAILABLE.length} níveis, ${timed} falas com tempo por palavra)`);
}).catch((e) => { console.error(e); process.exit(1); });
