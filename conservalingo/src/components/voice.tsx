import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, type StyleProp, type TextStyle } from 'react-native';
import { Text } from './Text';
import { colors } from '../theme';
import { onSpeaking, sayTimed, stopSpeaking } from '../engine/audio';
import { narrator } from '../engine/voice';
import type { Voice } from '../types';

/** Verdadeiro enquanto esta voz (personagem) estiver falando: faz o retrato mexer a boca. */
export function useSpeaking(voice?: Voice): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => (voice ? onSpeaking((v) => setOn(v === voice)) : undefined), [voice]);
  return on;
}

export type Now = { text: string; i: number } | null;
/** Fala um texto e informa qual palavra está soando agora (para acendê-la na tela). */
export function useKaraoke() {
  const [now, setNow] = useState<Now>(null);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; stopSpeaking(); }; }, []);
  const speak = (text: string, voice?: Voice, slow = false) => {
    sayTimed(text, voice ?? narrator(text), slow, (i) => alive.current && setNow({ text, i }), () => alive.current && setNow(null));
  };
  return { now, speak };
}

/** Texto em inglês em que cada palavra se acende no instante em que é pronunciada. */
export function Karaoke({ text, now, style, after }: { text: string; now: Now; style?: StyleProp<TextStyle>; after?: string }) {
  const on = now?.text === text ? now.i : -1;
  const words = text.split(/\s+/);
  return (
    <Text style={style}>
      {words.map((w, i) => <Text key={i} style={i === on && s.on}>{w}{i < words.length - 1 ? ' ' : ''}</Text>)}
      {after}
    </Text>
  );
}
const s = StyleSheet.create({ on: { color: '#B07F06', backgroundColor: colors.goldSoft } });
