import type { Voice } from '../types';

/**
 * Elenco de vozes: cada personagem fala com a própria voz (id do personagem);
 * blocos, palavras e provérbios são lidos por dois narradores ('nf' e 'nm'), sempre o mesmo para o mesmo texto.
 */
export function narrator(text: string): Voice {
  let h = 7;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0;
  return h % 3 === 0 ? 'nm' : 'nf';
}
/** Chave de uma palavra solta: sem pontuação e em minúsculas ("Welcome!" → "welcome"). */
export const wordKey = (w: string) => w.replace(/[.,!?;:"“”()…]/g, '').replace(/’/g, "'").toLowerCase();
/** Pares em que o outro narrador deixa a diferença mais clara (medido com reconhecimento de fala). */
const CLEARER: Record<string, Voice> = { 'man|men': 'nm', 'bag|beg': 'nm', 'sand|send': 'nm', 'and|end': 'nm', 'how|howl': 'nm', 'warm|warn': 'nf', 'team|teen': 'nf', 'advice|advise': 'nf' };
/** Pares do Ouvido Afiado: as duas palavras do par sempre na mesma voz, para o aluno comparar só o som. */
export const earVoice = (group: string, i: number, a: string, b: string): Voice => CLEARER[`${a}|${b}`] ?? ((i + group.length) % 2 ? 'nm' : 'nf');
