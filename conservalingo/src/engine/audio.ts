import { Image, Platform } from 'react-native';
import * as Speech from 'expo-speech';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { PACKS, type Clip, type Pack } from '../audio/packs';
import { narrator, wordKey } from './voice';
import type { Voice } from '../types';

/**
 * Inglês: vozes neurais pré-gravadas, uma por personagem, com pronúncia nativa dos EUA.
 * Português: voz pt-BR do aparelho, sempre com o idioma explícito. Cada texto é falado SOMENTE na sua língua.
 * 🐢 Devagar: o mesmo clipe esticado no tempo, sem mudar a altura da voz (pitch), já no primeiro toque.
 */
export const SLOW_RATE = 0.7;
let player: AudioPlayer | null = null;
let modeSet = false;

// ─────────────── Quem está falando agora (o retrato mexe a boca em sincronia) ───────────────
let speaking: Voice | null = null;
let hush: ReturnType<typeof setTimeout> | null = null;
const watchers = new Set<(v: Voice | null) => void>();
function setSpeaking(v: Voice | null, ms = 0) {
  if (hush) { clearTimeout(hush); hush = null; }
  if (speaking !== v) { speaking = v; watchers.forEach((f) => f(v)); }
  if (v && ms) hush = setTimeout(() => setSpeaking(null), ms);
}
export function onSpeaking(f: (v: Voice | null) => void): () => void { watchers.add(f); f(speaking); return () => { watchers.delete(f); }; }

// ─────────────── Clipes: um pacote por nível, carregado só quando preciso ───────────────
const loaded = new Map<string, Pack>();
export function loadPack(id: string): Pack | undefined {
  const have = loaded.get(id);
  if (have) return have;
  const p = PACKS[id]?.();
  if (p) loaded.set(id, p);
  return p;
}
/** Prepara os clipes de um nível (e de itens de outros níveis, pela chave do Caderno: "L003:c2"). */
export function preload(...ids: (string | undefined)[]) {
  ids.forEach((k) => { const m = k && /^([LR]\d{2,3}|words|wisdom|ear|library)/.exec(k); if (m) loadPack(m[1]); });
}
function clipFor(text: string, voice: Voice): Clip | undefined {
  const keys = [`${voice}|${text}`, `${narrator(text)}|${text}`, `nf|${text}`, `nm|${text}`];
  const single = !/\s/.test(text.trim());
  if (single) { const w = wordKey(text); keys.push(`${narrator(w)}|${w}`); loadPack('words'); }
  for (const k of keys) for (const p of loaded.values()) if (p[k]) return p[k];
  for (const id of Object.keys(PACKS)) if (!loaded.has(id)) { const p = loadPack(id); const k = p && keys.find((x) => p[x]); if (k) return p![k]; }
  return undefined;
}
/** O iPhone não toca Ogg. Se o app foi compilado sem `npm run audio:ios`, lê a voz em inglês do aparelho em vez de ficar mudo. */
const playable = (c?: Clip) => (c && Platform.OS === 'ios' && /\.ogg/.test(Image.resolveAssetSource(c[0])?.uri ?? '') ? undefined : c);
/** Existe clipe pré-gravado para este texto em inglês? (evita ler português com voz inglesa) */
export const hasClip = (text: string, voice: Voice = 'nf') => clipFor(text, voice) !== undefined;

// ─────────────── Voz do aparelho (português e reserva do inglês) ───────────────
const ptVoice: { id?: string } = {};
const enVoice: { id?: string } = {};

async function bestVoice(prefix: string): Promise<string | undefined> {
  try {
    const all = await Speech.getAvailableVoicesAsync();
    const list = all.filter((v) => v.language?.replace('_', '-').toLowerCase().startsWith(prefix.toLowerCase()));
    const score = (v: (typeof list)[number]) =>
      (v.quality === 'Enhanced' ? 4 : 0) + (/network|neural|wavenet|premium|enhanced/i.test(v.identifier + v.name) ? 3 : 0) + (/compact|espeak|legacy/i.test(v.identifier) ? -3 : 0);
    return list.sort((a, b) => score(b) - score(a))[0]?.identifier;
  } catch { return undefined; }
}

let active: { stop: () => void } | null = null;

function stopAll() {
  const a = active; active = null; a?.stop();
  setSpeaking(null);
  try { Speech.stop(); } catch { /* noop */ }
  try { player?.pause(); } catch { /* noop */ }
}

function speakDevice(text: string, language: 'en-US' | 'pt-BR', slow: boolean, voice?: string) {
  Speech.speak(text, { language, voice, rate: slow ? 0.7 : 0.95 }); // sem alterar pitch: evita som robótico
}

/** Toca um clipe. A velocidade é definida ANTES de carregar e tocar: o 🐢 já sai devagar no primeiro toque. */
function playClip(src: number, slow: boolean, fromMs = 0) {
  if (!modeSet) { modeSet = true; setAudioModeAsync({ playsInSilentMode: true }).catch(() => {}); }
  const rate = slow ? SLOW_RATE : 1;
  if (!player) player = createAudioPlayer(null);
  player.shouldCorrectPitch = true;
  player.setPlaybackRate(rate, 'high');
  player.replace(src);
  player.setPlaybackRate(rate, 'high');
  if (fromMs > 0) player.seekTo(fromMs / 1000).catch(() => {});
  player.play();
  return player;
}

/** Fala um texto em INGLÊS (clipe pré-gravado; se faltar, usa a melhor voz en-US do aparelho). */
export function say(text: string, voice: Voice = narrator(text), slow = false) {
  try {
    stopAll();
    const clip = playable(clipFor(text, voice));
    if (clip) { playClip(clip[0], slow); setSpeaking(voice, clip[2] / (slow ? SLOW_RATE : 1) + 120); return; }
    const go = (id?: string) => speakDevice(text, 'en-US', slow, id);
    if (enVoice.id) go(enVoice.id);
    else bestVoice('en-US').then((id) => { enVoice.id = id; go(id); });
  } catch { /* áudio indisponível */ }
}

/** Fala um texto em PORTUGUÊS do Brasil com a melhor voz pt-BR disponível. */
export function sayPt(text: string, slow = false) {
  try {
    stopAll();
    const go = (id?: string) => speakDevice(text, 'pt-BR', slow, id);
    if (ptVoice.id) go(ptVoice.id);
    else bestVoice('pt-BR').then((id) => { ptVoice.id = id; go(id); });
  } catch { /* áudio indisponível */ }
}

export function stopSpeaking() { stopAll(); }

/**
 * Fala em inglês e avisa, palavra por palavra, qual está sendo pronunciada AGORA (tempos reais da gravação).
 * onWord(i): índice da palavra (texto.split(/\s+/)); onEnd(completed): true se terminou, false se foi interrompida.
 * range [a, b): toca só as palavras de a até b−1, recortadas da mesma gravação. Retorna uma função para cancelar.
 */
export function sayTimed(text: string, voice: Voice, slow: boolean, onWord: (i: number) => void, onEnd: (completed: boolean) => void, range?: [number, number]): () => void {
  stopAll();
  let done = false; let timer: ReturnType<typeof setInterval> | null = null; let last = -1;
  const handle = { stop: () => { try { Speech.stop(); player?.pause(); } catch { /* noop */ } finish(false); } };
  const finish = (ok: boolean) => {
    if (done) return; done = true;
    if (timer) clearInterval(timer);
    if (active === handle) active = null;
    setSpeaking(null);
    onEnd(ok);
  };
  active = handle;
  setSpeaking(voice);
  const advance = (ms: number, ts: number[]) => {
    let i = -1;
    for (let j = 0; j < ts.length; j++) { if (ts[j] <= ms) i = j; else break; }
    if (i > last) { last = i; onWord(i); }
  };
  try {
    const clip = playable(clipFor(text, voice));
    if (clip) {
      const [src, ts, dur] = clip;
      const from = range ? Math.max(0, ts[range[0]] - 40) : 0;
      const to = range && range[1] < ts.length ? ts[range[1]] - 50 : dur - 20;
      const p = playClip(src, slow, from);
      const rate = slow ? SLOW_RATE : 1;
      const t0 = Date.now();
      // Relógio local, corrigido pela posição real do player a cada 200 ms (menos chamadas nativas, animação lisa).
      let base = -1; let at = 0; let sync = 0;
      timer = setInterval(() => {
        const now = Date.now();
        if (base < 0 || now - sync > 200) {
          sync = now;
          const pos = (p.currentTime || 0) * 1000;
          if (pos > 0 && pos >= from - 150) { base = pos; at = now; } // antes do salto, o player ainda informa a posição antiga
        }
        if (base >= 0) {
          const est = base + (now - at) * rate;
          advance(est + 40, ts);
          if (est >= to) { if (to < dur - 20) p.pause(); finish(true); return; }
        }
        if (now - t0 > (to - from) / rate + 6000) finish(true); // nunca trava a tela se o aparelho não informar a posição
      }, 33);
    } else {
      // sem clipe: voz do aparelho, tempos estimados pelas letras
      const words = text.split(/\s+/).filter(Boolean);
      const unit = slow ? 105 : 70;
      const ts: number[] = []; let acc = 0;
      words.forEach((w) => { ts.push(acc * unit); acc += Math.max(2, w.replace(/\W/g, '').length + (/[,.;:!?]$/.test(w) ? 3 : 0)); });
      const go = (id?: string) => {
        if (done) return;
        const t0 = Date.now();
        timer = setInterval(() => { const ms = Date.now() - t0; advance(ms, ts); if (ms > acc * unit * 2 + 5000) finish(true); }, 40); // idem: sem aviso de término, segue adiante
        Speech.speak(text, { language: 'en-US', voice: id, rate: slow ? 0.7 : 0.95, onDone: () => finish(true), onStopped: () => finish(false), onError: () => finish(false) });
      };
      if (enVoice.id) go(enVoice.id); else bestVoice('en-US').then((id) => { enVoice.id = id; go(id); });
    }
  } catch { finish(false); }
  return () => handle.stop();
}

/** Toca a gravação do próprio aluno (arquivo local gerado pelo reconhecimento de fala). */
export function playUri(uri: string) {
  try {
    stopAll();
    if (!modeSet) { modeSet = true; setAudioModeAsync({ playsInSilentMode: true }).catch(() => {}); }
    const p = createAudioPlayer({ uri }); p.play();
  } catch { /* sem áudio */ }
}
