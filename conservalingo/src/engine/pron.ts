import vocab from '../data/vocab.json';
import { people, pronTips, type PronTip } from './content';
import type { PhonEntry, Profile } from '../types';

export const cleanWord = (w: string) => w.replace(/[.,!?;:"“”()]/g, '');
const base = (w: string) => cleanWord(w).toLowerCase().replace(/[’‘]/g, "'");

// ─────────────── O mesmo som, escrito de vários jeitos ───────────────
// O reconhecedor de voz devolve "$20", "7:00", "gonna", "do not" ou "their" para falas que soam iguais ao texto da lição.
const WHOLE: Record<string, string> = {
  "can't": 'can not', cannot: 'can not', "won't": 'will not', "shan't": 'shall not', "let's": 'let us', "y'all": 'you all', gonna: 'going to', wanna: 'want to', gotta: 'got to',
  mr: 'mister', mrs: 'missus', ms: 'miss', dr: 'doctor', ok: 'okay', alright: 'all right', mam: 'maam', '%': 'percent', '&': 'and',
};
const ENDING: [RegExp, string][] = [[/n't$/, ' not'], [/'ll$/, ' will'], [/'re$/, ' are'], [/'ve$/, ' have'], [/'m$/, ' am'], [/'d$/, ' would']];
/** 's = "is" só depois destas palavras; nas outras é posse (Paulo's). */
const IS = new Set(['it', 'he', 'she', 'that', 'what', 'who', 'where', 'how', 'when', 'why', 'there', 'here', 'everything', 'everyone', 'everybody', 'nobody', 'nothing', 'something', 'somebody', 'someone']);
const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const TENS = '- - twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
const ORDINAL: Record<string, string> = { one: 'first', two: 'second', three: 'third', five: 'fifth', eight: 'eighth', nine: 'ninth', twelve: 'twelfth' };
function count(n: number): string {
  if (n < 20) return ONES[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? ` ${ONES[n % 10]}` : '');
  if (n < 1000) return `${ONES[Math.floor(n / 100)]} hundred${n % 100 ? ` ${count(n % 100)}` : ''}`;
  if (n < 1e6) return `${count(Math.floor(n / 1000))} thousand${n % 1000 ? ` ${count(n % 1000)}` : ''}`;
  return n < 1e9 ? `${count(Math.floor(n / 1e6))} million${n % 1e6 ? ` ${count(n % 1e6)}` : ''}` : String(n);
}
/** Anos: 1822 → "eighteen twenty two"; 1905 → "nineteen oh five"; 2005 → "two thousand five". */
function year(n: number): string {
  const lo = n % 100;
  if (n < 1100 || n > 2099 || (n >= 2000 && n < 2010) || n % 1000 === 0) return count(n);
  return `${count(Math.floor(n / 100))} ${lo === 0 ? 'hundred' : lo < 10 ? `oh ${ONES[lo]}` : count(lo)}`;
}
function digits(w: string): string | null {
  let m = /^\$(\d[\d,]*)(?:\.(\d\d))?$/.exec(w);
  if (m) { const n = Number(m[1].replace(/,/g, '')); return `${count(n)} dollar${n === 1 ? '' : 's'}${m[2] && m[2] !== '00' ? ` ${count(Number(m[2]))}` : ''}`; }
  m = /^(\d{1,2}):(\d\d)$/.exec(w);
  if (m) return `${count(Number(m[1]))} ${m[2] === '00' ? 'oclock' : Number(m[2]) < 10 ? `oh ${ONES[Number(m[2])]}` : count(Number(m[2]))}`;
  m = /^(\d[\d,]*)(%|st|nd|rd|th)?$/.exec(w);
  if (!m) return null;
  const n = Number(m[1].replace(/,/g, '')); const say = /^\d{4}$/.test(m[1]) ? year(n) : count(n);
  if (m[2] === '%') return `${say} percent`;
  return m[2] ? say.replace(/\S+$/, (x) => ORDINAL[x] ?? (x.endsWith('y') ? `${x.slice(0, -1)}ieth` : `${x}th`)) : say;
}
/** Uma palavra escrita → as palavras que se ouvem ("don't" → do, not; "$20" → twenty, dollars; "worst-case" → worst, case). */
export function sounds(word: string): string[] {
  const w = word.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’‘]/g, "'").replace(/^[^a-z0-9$%&]+|[^a-z0-9%&]+$/g, '');
  if (!w) return [];
  const known = WHOLE[w] ?? digits(w); if (known) return known.split(' ');
  if (/[-/—–]/.test(w)) return w.split(/[-/—–]+/).flatMap(sounds);
  for (const [rx, full] of ENDING) if (rx.test(w)) return w.replace(rx, full).split(' ');
  const is = /^(.+)'s$/.exec(w);
  return is && IS.has(is[1]) ? [is[1], 'is'] : [w.replace(/[^a-z0-9]/g, '')];
}
const listen = (text: string) => text.replace(/\$(\d[\d,.]*) (thousand|million|billion)\b/gi, '$1 $2 dollars').split(/\s+/).flatMap(sounds);
/** Normaliza o que foi ouvido/digitado: minúsculas, contrações e números por extenso. */
export const expand = (text: string): string => listen(text).join(' ');

// Palavras diferentes com o mesmo som: quem falou certo não perde ponto porque o aparelho escreveu a outra.
const SAME = new Map('to too two,for four,their there,your youre,know no,right write,hear here,by buy bye,see sea,son sun,our hour,one won,new knew,meet meat,week weak,wear where,piece peace,flour flower,eight ate,whole hole,wait weight,mail male,plane plain,pear pair,road rode,through threw,would wood,sew so,blue blew,red read,steel steal,sail sale,tail tale,dear deer,bear bare,night knight,cent scent sent,whose whos,scene seen,stair stare,passed past,higher hire,aunt ant,principal principle,capital capitol,role roll,grate great,break brake,heal heel,made maid,waist waste,bored board,course coarse,oh owe,wheel weal,which witch,weather whether,inn in,bee be'
  .split(',').flatMap((g) => g.split(' ').map((w): [string, string] => [w, g])));
const sameSound = (a: string, b: string) => a === b || (SAME.has(a) && SAME.get(a) === SAME.get(b));
/** Nomes brasileiros: o reconhecedor em inglês escreve como consegue; basta ter soado algo parecido. */
const NAMES = new Set([...Object.values(people).flatMap((p) => sounds(p.name)), 'tio']);
/** Contrações coladas ("its", "were", "well"): vale a que o texto esperado tem. */
function unglue(heard: string[], expected: string[]): string[] {
  const glued = new Map<string, string[]>(); const plain = new Set<string>();
  expected.forEach((w) => { const t = sounds(w); if (t.length > 1 && /['’]/.test(w)) glued.set(w.toLowerCase().replace(/[^a-z]/g, ''), t); else t.forEach((x) => plain.add(x)); });
  return heard.flatMap((t) => (glued.has(t) && !plain.has(t) ? glued.get(t)! : [t]));
}

/** Micro-dica de pronúncia para brasileiros, ligada à palavra que o aluno errou. */
export function tipFor(word: string): PronTip {
  const w = base(word);
  const exact = pronTips.find((t) => t.words.some((x) => x.toLowerCase() === w));
  if (exact) return exact;
  const rx = pronTips.find((t) => { if (t.id === 'generic') return false; try { return new RegExp(t.rx, 'i').test(w); } catch { return false; } });
  return rx ?? tipById('generic') ?? pronTips[0];
}
export const tipById = (id: string) => pronTips.find((t) => t.id === id);

export type WordStatus = 'good' | 'near' | 'bad';
export interface ScoredWord { word: string; status: WordStatus; heard?: string }

function lev(a: string, b: string) {
  const m = a.length, n = b.length;
  const d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 1; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[m][n];
}
const sim = (a: string, b: string) => (sameSound(a, b) ? 1 : NAMES.has(a) && lev(a, b) / Math.max(a.length, b.length) <= 0.6 ? 1 : 1 - lev(a, b) / Math.max(a.length, b.length, 1));

/**
 * Compara o texto esperado com o que o reconhecedor ouviu, som por som (alinhamento por programação dinâmica), e devolve
 * o resultado de cada palavra escrita. good = reconhecida (e com confiança razoável); near = parecida/hesitante; bad = omitida ou trocada.
 * Observação: o Android só informa a confiança da frase inteira, não de cada palavra (0 ou -1 = não informada).
 */
export function scoreWords(expected: string, heard: string, confidence = -1): { words: ScoredWord[]; accuracy: number } {
  const exp = expected.split(/\s+/).filter(Boolean);
  const e: string[] = []; const owner: number[] = [];
  exp.forEach((w, i) => sounds(w).forEach((t) => { e.push(t); owner.push(i); }));
  const hy = unglue(listen(heard), exp);
  const m = e.length, n = hy.length;
  const D = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  const cost = (i: number, j: number) => 1 - sim(e[i], hy[j]);
  for (let i = 1; i <= m; i++) D[i][0] = i;
  for (let j = 1; j <= n; j++) D[0][j] = j;
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++)
    D[i][j] = Math.min(D[i - 1][j] + 1, D[i][j - 1] + 1, D[i - 1][j - 1] + cost(i - 1, j - 1));
  const shaky = confidence > 0 && confidence < 0.5;
  const got: { status: WordStatus; heard?: string }[] = new Array(m);
  let i = m, j = n;
  while (i > 0) {
    if (j > 0 && Math.abs(D[i][j] - (D[i - 1][j - 1] + cost(i - 1, j - 1))) < 1e-9) {
      const r = sim(e[i - 1], hy[j - 1]);
      got[i - 1] = { heard: hy[j - 1], status: r === 1 ? (shaky ? 'near' : 'good') : r >= 0.6 ? 'near' : 'bad' };
      i--; j--;
    } else if (j === 0 || Math.abs(D[i][j] - (D[i - 1][j] + 1)) < 1e-9) got[--i] = { status: 'bad' };
    else j--;
  }
  const words = exp.map((word, k): ScoredWord => {
    const part = got.filter((_, x) => owner[x] === k); const said = part.map((x) => x.heard).filter(Boolean).join(' ');
    const status = part.every((x) => x.status === 'good') ? 'good' : part.every((x) => x.status === 'bad') ? 'bad' : 'near';
    return { word, status, ...(said ? { heard: said } : {}) };
  });
  const pts = words.reduce((x, w) => x + (w.status === 'good' ? 1 : w.status === 'near' ? 0.5 : 0), 0);
  return { words, accuracy: exp.length ? pts / exp.length : 0 };
}

/** F1 de palavras entre a resposta falada e a melhor resposta aceita (roleplay). */
export function bestMatch(heard: string, accept: string[]) {
  const all = listen(heard);
  let best = { f1: 0, model: accept[0] };
  for (const a of accept) {
    const t = listen(a); const h = unglue(all, a.split(/\s+/));
    const pool = [...t]; let hit = 0;
    for (const w of h) { const k = pool.findIndex((x) => sim(x, w) === 1); if (k >= 0) { hit++; pool.splice(k, 1); } }
    const p = h.length ? hit / h.length : 0, r = t.length ? hit / t.length : 0;
    const f1 = p + r ? (2 * p * r) / (p + r) : 0;
    if (f1 > best.f1) best = { f1, model: a };
  }
  return best;
}

/** Texto digitado sem acento, maiúscula nem pontuação (só o apóstrofo fica). */
const plain = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’‘`´]/g, "'").replace(/[^a-z0-9' ]/g, ' ').replace(/\s+/g, ' ').trim();
const bare = (t: string) => plain(t).replace(/'/g, '');
let vocabulary: Set<string> | null = null;
const isWord = (w: string) => (vocabulary ??= new Set(vocab.words.split(' '))).has(w);
/**
 * Um único erro de digitação: uma letra trocada, a mais ou a menos, que não forma outra palavra ("mornin", "respct").
 * "He" por "She" ou "work" por "works" não é digitação, é inglês: conta como erro.
 */
function typo(model: string, given: string, least = 10) {
  if (model.length < least || lev(model, given) !== 1) return false;
  const a = model.split(' '); const b = given.split(' ');
  if (a.length !== b.length) return a.join('') === b.join(''); // só um espaço a mais ou a menos
  const i = a.findIndex((w, k) => w !== b[k]); const m = a[i].replace(/'/g, ''); const w = b[i].replace(/'/g, '');
  return m.length > 2 && !isWord(w) && ![`${m}s`, `${m}d`, m.replace(/[sd]$/, '')].includes(w);
}

/** Ditado: não cobra acento, maiúscula nem pontuação; aceita algarismos, apóstrofo esquecido e 1 erro de digitação em frases longas. */
export function dictationOk(answer: string, given: string) {
  const a = plain(answer); const g = plain(given);
  return a === g || bare(answer) === bare(given) || typo(a, g, 12) || (/\d/.test(g) && expand(answer) === expand(given));
}

// ─────────────── Escrita / tradução livre ───────────────
/** Tradução escrita: aceita qualquer resposta da lista, contrações, maiúsculas, apóstrofo esquecido e 1 erro de digitação em frases longas. */
export function writeOk(accept: string[], given: string) {
  const g = expand(given);
  return accept.some((a) => { const t = expand(a); return t === g || bare(a) === bare(given) || typo(t, g); });
}
/** Resposta aceita, mas com um deslize de grafia (apóstrofo ou uma letra)? Então vale mostrar a forma certa. */
export function slipped(accept: string[], given: string) {
  if (accept.some((a) => plain(a) === plain(given))) return false;
  return accept.some((a) => bare(a) === bare(given)) || !accept.some((a) => expand(a) === expand(given));
}
/** Dica com as primeiras letras: "Hello, I am Alice." → "H____, I a_ A____." */
export function firstLetters(en: string) {
  return en.split(/\s+/).map((w) => w.replace(/[A-Za-z']+/, (m) => (m.length <= 1 ? m : m[0] + '_'.repeat(m.length - 1)))).join(' ');
}

// ─────────────── Registro de Fonemas (histórico por palavra) ───────────────
export const phonKey = (w: string) => base(w);
export function recordPhon(p: Profile, words: ScoredWord[], now = Date.now()): Profile {
  const phon = { ...p.phon };
  for (const x of words) {
    const w = cleanWord(x.word); const k = phonKey(w);
    if (!k) continue;
    const e: PhonEntry = phon[k] ?? { w, g: 0, n: 0, b: 0, last: x.status, at: now };
    phon[k] = { ...e, g: e.g + (x.status === 'good' ? 1 : 0), n: e.n + (x.status === 'near' ? 1 : 0), b: e.b + (x.status === 'bad' ? 1 : 0), last: x.status, at: now };
  }
  return { ...p, phon };
}
/** Palavras que mais precisam de treino (pronúncia fraca ou última tentativa ruim). */
export function weakWords(p: Profile, limit = 8): PhonEntry[] {
  const score = (e: PhonEntry) => (e.b + e.n * 0.5) / (e.g + e.n + e.b + 1) + (e.last === 'bad' ? 0.5 : e.last === 'near' ? 0.25 : 0);
  return Object.values(p.phon ?? {}).filter((e) => e.last !== 'good' || score(e) >= 0.3).sort((a, b) => score(b) - score(a)).slice(0, limit);
}
