import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import { PACKS } from '../audio/packs';
import { playerNow as current, loadPack, say, sayTimed, SLOW_RATE, stopSpeaking } from './audio';
import { clipUri, openPack } from './clips';
import { levelContent } from './content';
import { initialState, saveState } from './storage';
import type { Profile, Voice } from '../types';

/**
 * Conferência das vozes no próprio aparelho. Só existe no APK de teste do CI (EXPO_PUBLIC_SELFTEST=1, ver
 * .github/workflows/test-conservalingo-android.yml); no app normal este arquivo nem é compilado.
 * O resultado sai no log do Android, em linhas "[teste] …".
 */
const log = (...a: unknown[]) => console.log('[teste]', ...a);
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

async function packs() {
  const t0 = Date.now(); let bad = 0; let bytes = 0;
  const ids = Object.keys(PACKS);
  for (const id of ids) {
    try {
      const p = loadPack(id)!; await openPack(p);
      const own = Object.values(p.clips).filter((c) => typeof c !== 'string');
      const size = new File((await Asset.fromModule(p.file).downloadAsync()).localUri!).size ?? 0; bytes += size;
      const end = own.reduce((m, c) => Math.max(m, c[0] + c[1]), 0);
      if (size !== end) { bad++; log('ERRO pacote', id, 'tem', size, 'bytes, esperado', end); continue; }
      for (const c of [own[0], own[own.length - 1]]) {
        const uri = clipUri(p, c[0], c[1]); const head = uri ? String.fromCharCode(...new File(uri).bytesSync().slice(0, 4)) : 'nada';
        if (head !== 'OggS') { bad++; log('ERRO pacote', id, 'recorte começa com', head); }
      }
    } catch (e) { bad++; log('ERRO pacote', id, String(e)); }
  }
  log('PACOTES', ids.length - bad, '/', ids.length, `${(bytes / 1048576).toFixed(1)} MB em ${Date.now() - t0} ms`);
}

/** Toca pelo mesmo caminho dos botões 🔊 e 🐢 e mede: demora para começar e velocidade real. */
async function tap(name: string, text: string, voice: Voice, slow: boolean) {
  const t0 = Date.now(); say(text, voice, slow);
  let first = 0; let p0 = 0;
  while (Date.now() - t0 < 5000) { const pos = current()?.currentTime ?? 0; if (current()?.playing && pos > 0 && pos < 1) { first = Date.now(); p0 = pos; break; } await wait(10); }
  if (!first) { log('ERRO não tocou', name, JSON.stringify(text)); return; }
  let last = first; let pos = p0;
  while (current()?.playing && Date.now() - first < 12000) { last = Date.now(); pos = current()!.currentTime; await wait(15); }
  log('TOQUE', name, slow ? '🐢' : '🔊', `começou em ${first - t0} ms`, `velocidade ${((pos - p0) * 1000 / Math.max(1, last - first)).toFixed(2)}`, `durou ${last - first} ms`);
  await wait(500);
}

/** Palavras que surgem com a voz: compara o instante de cada uma com o tempo marcado na gravação. */
async function words(name: string, text: string, voice: Voice, slow: boolean, range?: [number, number]) {
  const p = Object.values(PACKS).map((f) => f()).find((x) => Array.isArray(x.clips[`${voice}|${text}`])); const marks = (p?.clips[`${voice}|${text}`] as [number, number, number[], number] | undefined)?.[2];
  if (!marks) { log('ERRO sem gravação', name); return; }
  const seen: [number, number][] = [];
  const ok = await new Promise<boolean>((done) => { sayTimed(text, voice, slow, (i) => seen.push([i, Date.now()]), done, range); });
  const rate = slow ? SLOW_RATE : 1; const [i0, t0] = seen[0] ?? [0, 0];
  const off = seen.map(([i, t]) => Math.round(t - t0 - (marks[i] - marks[i0]) / rate));
  log('PALAVRAS', name, slow ? '🐢' : '🔊', ok ? 'até o fim' : 'INTERROMPIDA', `${seen.length} de ${range ? range[1] - range[0] : marks.length}`, `atraso máx ${Math.max(0, ...off.map(Math.abs))} ms`, JSON.stringify(off));
  await wait(500);
}

export async function run() {
  await wait(4000); log('INICIO');
  const l1 = levelContent('L001')!; const l45 = levelContent('L045')!; const l130 = levelContent('L130')!;
  const d = l45.dialogues[0].lines[0]; const e = l130.chronicle.segments[0].lines[0]; const f = l1.dialogues[0].lines[0];
  await tap('nível 45, 1º toque da sessão', d.en, d.who, true);   // o 🐢 já no primeiro toque, sem nada carregado antes
  await tap('nível 45', d.en, d.who, false);
  await tap('nível 45', d.en, d.who, true);
  await tap('nível 1', f.en, f.who, true);
  await tap('nível 130', e.en, e.who, false);
  await tap('nível 130', e.en, e.who, true);
  await words('nível 45', d.en, d.who, false);
  await words('nível 130', e.en, e.who, false);
  await words('nível 130', e.en, e.who, true);
  await words('nível 130, trecho', e.en, e.who, false, [3, 7]);
  // interrompe no meio e toca outra: não pode misturar
  say(e.en, e.who); await wait(700); await tap('depois de interromper', d.en, d.who, false);
  stopSpeaking();
  await packs();
  // Deixa um aluno no nível 45 para o robô percorrer as telas na próxima abertura.
  const s = initialState(); const now = Date.now(); const completed: Record<string, number> = {};
  for (let l = 1; l <= 45; l++) for (let i = 1; i <= (l < 45 ? 10 : 7); i++) completed[`L${String(l).padStart(3, '0')}-${String(i).padStart(2, '0')}`] = 3;
  const srs: Profile['srs'] = {}; for (let l = 42; l <= 45; l++) for (let i = 1; i <= 6; i++) srs[`L${String(l).padStart(3, '0')}:c${i}`] = { s: 5, d: 5, last: now - 6 * 86400000, due: now - 86400000, reps: 3, lapses: 0 } as Profile['srs'][string];
  const p: Profile = { ...s.profiles[0], name: 'Rafael', sex: 'M', anchor: 'Honrar minha família', completed, srs, talents: 380, gold: 3, xp: 4200, asr: true };
  const era1 = Object.fromEntries(Object.entries(completed).filter(([k]) => Number(k.slice(1, 4)) <= 26));
  const kid: Profile = { ...s.profiles[0], id: 'p2', name: 'Miguel', isChild: true, sex: 'M', age: 8, anchor: 'Honrar minha família', completed: era1, talents: 120, xp: 2600 };   // para testar o PIN no diploma do filho
  await saveState({ ...s, profiles: [p, kid], activeProfileId: p.id });
  log('FIM');
}
