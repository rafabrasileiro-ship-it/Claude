import type { Profile, SrsCard } from '../types';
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
type Slim = Omit<Profile, 'srs'> & { srs: Record<string, number[]> };

export function exportProfile(p: Profile): string {
  const srs = Object.fromEntries(Object.entries(p.srs).map(([k, c]) => [k, [n2(c.s), n2(c.d), Math.round(c.last / 6e4), Math.round(c.due / 6e4), c.reps, c.lapses]]));
  const json = JSON.stringify({ ...p, srs }).replace(/[\u0080-\uffff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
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
    const q = JSON.parse(unsqueeze(body)) as Slim;
    if (!q || typeof q.name !== 'string' || typeof q.completed !== 'object') return null;
    const srs = Object.fromEntries(Object.entries(q.srs ?? {}).map(([k, a]): [string, SrsCard] => [k, { s: a[0], d: a[1], last: a[2] * 6e4, due: a[3] * 6e4, reps: a[4], lapses: a[5] }]));
    return migrateProfile({ ...q, srs } as Profile);
  } catch { return null; }
}
