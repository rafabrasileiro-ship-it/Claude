import type { AppState } from '../types';
import { dailyWisdom, levelContent } from './content';
import { activeStreak, dayKey } from './game';
import { currentLevel, itemOf, nextSlot } from './levels';

/** Horários oferecidos para o lembrete diário (hora cheia, no fuso do celular). */
export const REMINDER_HOURS = [7, 12, 18, 21] as const;
export interface Reminder { at: Date; title: string; body: string }
const DAYS = 7;

/**
 * O que o Tio Bento vai dizer nos próximos 7 dias. A lista é refeita sempre que o aluno abre o app ou estuda:
 * dia com estudo não tem aviso, cada aviso já traz um pouco de inglês, e depois de uma semana sem resposta ele para de chamar.
 */
export function remindersFor(state: AppState, now = new Date()): Reminder[] {
  const hour = state.reminder;
  if (hour === undefined || hour === null) return [];
  const p = state.profiles.find((x) => x.id === state.activeProfileId) ?? state.profiles[0];
  const level = currentLevel(p); const lv = levelContent(level.id); const lesson = lv?.lessons[(nextSlot(p, level.id) ?? 1) - 1];
  const streak = activeStreak(p, dayKey(now)); const studied = (p.days?.[dayKey(now)] ?? 0) > 0;

  // Blocos para puxar pela memória: os mais fracos do Caderno ou, para quem está começando, os do nível atual.
  const weak = Object.entries(p.srs).filter(([k]) => /^L\d{3}:c\d+$/.test(k)).sort((a, b) => a[1].s - b[1].s).map(([k]) => k);
  const recall = [...weak, ...(lv?.chunks ?? []).map((c) => `${level.id}:${c.id}`)]
    .map((k) => { const [id, ref] = k.split(':'); const l = levelContent(id); return l && itemOf(l, ref); })
    .filter((it) => it && it.pt.length <= 40 && !/[/(…]/.test(it.pt)).map((it) => it!.pt.replace(/[.!]$/, ''));

  const next = { title: 'Sua próxima lição está pronta', body: lesson ? `“${lesson.title}”. Uns três minutos, no seu ritmo.` : 'Uns três minutos, no seu ritmo.' };
  const say = (k: number, at: Date) => {
    if (k === DAYS - 1) return { title: 'Sua trilha continua aqui', body: 'Este é o meu último aviso até você voltar. Uma lição curta recomeça tudo. Tio Bento' };
    if (k === 0) return streak >= 2 ? { title: `${streak} dias seguidos`, body: `Uma lição curta hoje mantém a sua constância, ${p.name}.` } : next;
    if (k % 3 === 1 && recall.length) return { title: 'Você ainda lembra?', body: `Como se diz “${recall[Math.floor(k / 3) % recall.length]}” em inglês? Toque para treinar.` };
    if (k % 3 === 2) return { title: 'Frase do dia', body: `“${dailyWisdom(Number(dayKey(at).replace(/-/g, ''))).en}” Toque para ouvir.` };
    return p.anchor ? { title: p.anchor, body: 'Foi por isso que você começou. Três minutos de inglês já contam.' } : next;
  };
  const out: Reminder[] = [];
  for (let d = 0; out.length < DAYS; d++) {
    const at = new Date(now); at.setDate(at.getDate() + d); at.setHours(hour, 0, 0, 0);
    if (at <= now || (d === 0 && studied)) continue;
    out.push({ at, ...say(out.length, at) });
  }
  return out;
}
