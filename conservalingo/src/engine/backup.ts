import type { AppState, Profile, SrsCard } from '../types';
import { hash, migrateProfile } from './game';

/**
 * Cópia do progresso em um código de texto (para guardar ou levar a outro aparelho).
 * TL1.<tamanho>.<conferência>.<dados>: JSON compactado (LZW) em letras que qualquer aplicativo de mensagem aceita.
 */
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const TOP = 1 << 16;

export function squeeze(text: string): string {
  const dict = new Map<string, number>(); for (let i = 0; i < 128; i++) dict.set(String.fromCharCode(i), i);
  let width = 8; let buf = 0; let bits = 0; let out = ''; let w = '';
  const emit = (code: number) => {
    buf = buf * 2 ** width + code; bits += width;
    while (bits >= 6) { const k = 2 ** (bits - 6); const v = Math.floor(buf / k); out += ABC[v]; buf -= v * k; bits -= 6; }
  };
  for (const c of text) {
    const wc = w + c;
    if (dict.has(wc)) { w = wc; continue; }
    emit(dict.get(w)!);
    if (dict.size < TOP) { dict.set(wc, dict.size); if (dict.size > 2 ** width && width < 16) width++; }
    w = c;
  }
  if (w) emit(dict.get(w)!);
  if (bits) out += ABC[buf * 2 ** (6 - bits)];
  return out;
}
export function unsqueeze(data: string): string {
  const dict: string[] = []; for (let i = 0; i < 128; i++) dict.push(String.fromCharCode(i));
  let width = 8; let buf = 0; let bits = 0; let i = 0; let prev = ''; const out: string[] = [];
  const read = (): number | null => {
    while (bits < width) { if (i >= data.length) return null; const v = ABC.indexOf(data[i++]); if (v < 0) throw new Error('código inválido'); buf = buf * 64 + v; bits += 6; }
    const k = 2 ** (bits - width); const code = Math.floor(buf / k); buf -= code * k; bits -= width; return code;
  };
  for (;;) {
    // o codificador já acrescentou uma entrada a mais do que nós: a largura acompanha o tamanho dele
    const theirs = Math.min(TOP, dict.length + (prev ? 1 : 0));
    while (theirs > 2 ** width && width < 16) width++;
    const code = read();
    if (code === null) break;
    const s = code < dict.length ? dict[code] : prev + prev[0];
    if (s === undefined) throw new Error('código inválido');
    out.push(s);
    if (prev && dict.length < TOP) dict.push(prev + s[0]);
    prev = s;
  }
  return out.join('');
}

const n2 = (x: number) => Math.round(x * 100) / 100;
/** Cartões FSRS em forma curta ([estabilidade, dificuldade, último, vencimento, revisões, lapsos]): ocupa menos da metade. */
export type Slim = Omit<Profile, 'srs'> & { srs: Record<string, number[]> };
export const slim = (p: Profile): Slim => ({
  ...p, srs: Object.fromEntries(Object.entries(p.srs).map(([k, c]) => [k, [n2(c.s), n2(c.d), Math.round(c.last / 6e4), Math.round(c.due / 6e4), c.reps, c.lapses]])),
});
/** Desfaz a forma curta (aceita também os cartões por extenso das versões anteriores). */
export const unslim = (q: Slim | Profile): Profile => ({
  ...q, srs: Object.fromEntries(Object.entries(q.srs ?? {}).map(([k, a]): [string, SrsCard] => [k, Array.isArray(a) ? { s: a[0], d: a[1], last: a[2] * 6e4, due: a[3] * 6e4, reps: a[4], lapses: a[5] } : a])),
});

/**
 * Forma do código de texto: cartões e estrelas por nível, em colunas (números parecidos ficam juntos e compactam melhor),
 * com horas em vez de milissegundos e o vencimento como diferença em relação à estabilidade. O curso inteiro concluído cabe em uma mensagem do WhatsApp (65 mil letras).
 */
const T0 = Date.UTC(2025, 0, 1); const HOUR = 36e5; const DAY = 24 * HOUR;
const LAST = ['good', 'near', 'bad'] as const;
type Packed = Omit<Profile, 'srs' | 'phon' | 'completed'> & { cards: Record<string, string[]>; sounds: Record<string, (number | string)[]>; stars: Record<string, string> };
function pack({ srs, phon, completed, ...rest }: Profile): Packed {
  const rows: Record<string, (string | number)[][]> = {}; const stars: Packed['stars'] = {};
  const hours = (t: number) => Math.round((t - T0) / HOUR);
  for (const [k, c] of Object.entries(srs)) {
    const st = c.s < 10 ? Math.round(c.s * 10) / 10 || 0.1 : Math.round(c.s);
    (rows[k.slice(0, 5)] ??= []).push([k.slice(5), st, Math.round(c.d * 10) / 10, hours(c.last), n2((c.due - c.last) / DAY - Math.round(st)), c.reps, c.lapses]);
  }
  const cards = Object.fromEntries(Object.entries(rows).map(([lv, list]) => [lv, list[0].map((_, col) => list.map((x) => x[col]).join(' '))]));
  for (const [k, n] of Object.entries(completed)) {
    const [lv, slot] = k.split('-'); const row = (stars[lv] ?? '0000000000').split('');
    row[Number(slot) - 1] = String(n); stars[lv] = row.join('');
  }
  return { ...rest, cards, stars, sounds: Object.fromEntries(Object.entries(phon).map(([k, e]) => [k, [e.g, e.n, e.b, LAST.indexOf(e.last), hours(e.at), ...(e.w === k ? [] : [e.w])]])) };
}
function unpack({ cards, stars, sounds, ...rest }: Packed): Profile {
  const srs: Profile['srs'] = {}; const completed: Profile['completed'] = {}; const phon: Profile['phon'] = {};
  for (const [lv, cols] of Object.entries(cards)) {
    const [refs, ...nums] = cols.map((c) => c.split(' '));
    refs.forEach((ref, i) => {
      const [st, d, h, more, reps, lapses] = nums.map((c) => Number(c[i]));
      srs[lv + ref] = { s: st, d, last: T0 + h * HOUR, due: T0 + h * HOUR + (Math.round(st) + more) * DAY, reps, lapses };
    });
  }
  for (const [lv, row] of Object.entries(stars)) [...row].forEach((n, i) => { if (n !== '0') completed[`${lv}-${String(i + 1).padStart(2, '0')}`] = Number(n); });
  for (const [k, [g, n, b, last, h, w]] of Object.entries(sounds)) phon[k] = { w: String(w ?? k), g: Number(g), n: Number(n), b: Number(b), last: LAST[Number(last)] ?? 'near', at: T0 + Number(h) * HOUR };
  return { ...rest, srs, completed, phon };
}

export function exportProfile(p: Profile): string {
  const json = JSON.stringify(pack(p)).replace(/[\u0080-\uffff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
  const body = squeeze(json);
  return `TL1.${body.length.toString(36)}.${hash(body).toString(36)}.${body}`;
}
/** Lê um código exportado; devolve null se estiver incompleto ou adulterado. */
export function importProfile(code: string): Profile | null {
  try {
    // tolera texto em volta e quebras de linha no meio (o tamanho diz onde o código termina)
    const m = /TL1\.([0-9a-z]+)\.([0-9a-z]+)\.([A-Za-z0-9_-]+)/.exec(code.replace(/\s+/g, ''));
    const body = m?.[3].slice(0, parseInt(m[1], 36)) ?? '';
    if (!m || hash(body).toString(36) !== m[2]) return null;
    const q = JSON.parse(unsqueeze(body)) as Slim | Packed;
    if (!q || typeof q.name !== 'string') return null;
    const p = 'cards' in q ? unpack(q) : unslim(q);
    return typeof p.completed === 'object' ? migrateProfile(p) : null;
  } catch { return null; }
}

// ─────────────── Gravação no aparelho ───────────────
export const STATE_KEY = 'conservalingo:state:v1';
/** O Android recusa registros acima de ~2 MB: um progresso grande é gravado em partes. */
const PART = 400_000;
const partKey = (i: number) => `${STATE_KEY}:${i}`;

/** Estado → texto(s) a gravar. O primeiro registro diz em quantas partes o progresso foi dividido. */
export function encodeState(s: AppState, size = PART): [string, string][] {
  const json = JSON.stringify({ ...s, profiles: s.profiles.map(slim) });
  if (json.length <= size) return [[STATE_KEY, json]];
  const n = Math.ceil(json.length / size);
  return [[STATE_KEY, JSON.stringify({ parts: n, length: json.length })], ...Array.from({ length: n }, (_, i): [string, string] => [partKey(i), json.slice(i * size, (i + 1) * size)])];
}
export async function decodeState(get: (key: string) => Promise<string | null>): Promise<AppState | null> {
  const raw = await get(STATE_KEY);
  if (!raw) return null;
  let s = JSON.parse(raw) as AppState & { parts?: number; length?: number };
  if (s.parts) {
    const all = (await Promise.all(Array.from({ length: s.parts }, (_, i) => get(partKey(i))))).join('');
    if (all.length !== s.length) throw new Error('progresso incompleto');
    s = JSON.parse(all);
  }
  return s.version === 1 && s.profiles?.length ? { ...s, profiles: s.profiles.map((p) => migrateProfile(unslim(p))) } : null;
}
