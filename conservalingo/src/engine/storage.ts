import AsyncStorage from '@react-native-async-storage/async-storage';
import type { AppState } from '../types';
import { STATE_KEY, decodeState, encodeState } from './backup';
import { newProfile } from './game';

export function initialState(): AppState {
  return { version: 1, activeProfileId: 'p1', profiles: [newProfile('p1', 'Aluno', false, 'M')], parentPin: null };
}

export async function loadState(): Promise<AppState> {
  try {
    const s = await decodeState((k) => AsyncStorage.getItem(k));
    if (s) return s;
  } catch {
    // Não deu para ler: guarda uma cópia do que havia (nada se perde em silêncio) e recomeça.
    try { const raw = await AsyncStorage.getItem(STATE_KEY); if (raw) await AsyncStorage.setItem(`${STATE_KEY}:ilegivel`, raw); } catch { /* sem armazenamento */ }
  }
  return initialState();
}

let writing = false; let pending: AppState | null = null;
/** Grava sempre o estado mais recente, uma gravação por vez (toques rápidos não disputam entre si). */
export async function saveState(s: AppState) {
  pending = s;
  if (writing) return;
  writing = true;
  while (pending) {
    const cur = pending; pending = null;
    try { await AsyncStorage.multiSet(encodeState(cur)); } catch { /* sem persistência */ }
  }
  writing = false;
}
