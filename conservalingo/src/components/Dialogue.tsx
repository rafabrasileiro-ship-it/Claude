import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from './Text';
import { colors, fitted, fonts, space, fs, HIDDEN, SCREEN } from '../theme';
import Portrait from '../art/Portrait';
import { people } from '../engine/content';
import { voiceOf } from '../engine/levels';
import { sayPt, sayTimed, stopSpeaking } from '../engine/audio';
import type { DialogueLine } from '../types';

export type Play = { line: number; word: number; seq: boolean } | null;
const END = 999; // fala inteira já dita, à espera da próxima

/** Reprodução de diálogo: fala por fala, com cada palavra aparecendo no instante em que é pronunciada. */
export function useDialogue(lines: DialogueLine[], slow: boolean, onFocus?: (i: number) => void, onFinish?: () => void) {
  const [play, setPlay] = useState<Play>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cb = useRef({ onFocus, onFinish, slow, lines }); cb.current = { onFocus, onFinish, slow, lines };

  const stop = () => { if (timer.current) clearTimeout(timer.current); timer.current = null; stopSpeaking(); setPlay(null); };
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); stopSpeaking(); }, []);

  const playLine = (i: number, seq: boolean) => {
    if (timer.current) clearTimeout(timer.current);
    const all = cb.current.lines; const d = all[i];
    setPlay({ line: i, word: -1, seq });
    cb.current.onFocus?.(i);
    sayTimed(d.en, voiceOf(d.who), cb.current.slow, (w) => setPlay({ line: i, word: w, seq }), (ok) => {
      if (!ok) return;
      if (seq && i + 1 < all.length) { setPlay({ line: i, word: END, seq }); timer.current = setTimeout(() => playLine(i + 1, true), 450); }
      else { setPlay(null); if (seq) cb.current.onFinish?.(); }
    });
  };
  return { play, stop, playLine, playAll: () => playLine(0, true) };
}
/** Mantém a fala atual à vista, mesmo quando os balões mudam de altura durante a conversa. */
export function useFollow(margin: number) {
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const ys = useRef<number[]>([]); const at = useRef(-1);
  const go = () => scroll.current?.scrollTo({ y: Math.max(0, (ys.current[at.current] ?? 0) - margin), animated: true });
  return {
    scroll,
    focus: (i: number) => { at.current = i; go(); },
    layout: (i: number, y: number) => { const moved = ys.current[i] !== y; ys.current[i] = y; if (moved && i === at.current) go(); },
  };
}
/** Quem está falando neste instante (para o palco). */
export const speakerOf = (lines: DialogueLine[], play: Play) => (play && play.word < END ? lines[play.line]?.who ?? null : null);

export function Bubbles({ lines, play, onTap, onLayoutLine, hideText, me }: {
  lines: DialogueLine[]; play: Play; onTap: (i: number) => void; onLayoutLine?: (i: number, y: number) => void; hideText?: boolean; me?: string;
}) {
  const first = lines[0]?.who;
  return (
    <>
      {lines.map((d, i) => {
        const right = d.who !== first; // cada pessoa sempre do mesmo lado
        const words = d.en.split(/\s+/).filter(Boolean);
        const cur = play && play.line === i ? play.word : null;
        const upcoming = !!play && play.seq && i > play.line;
        const speaking = cur !== null && cur < END;
        const pt = !hideText && !upcoming && !(speaking && play?.seq); // na conversa inteira, a tradução só entra depois da fala
        return (
          <View key={i} onLayout={(e) => onLayoutLine?.(i, e.nativeEvent.layout.y)} style={[s.row, right && { flexDirection: 'row-reverse' }, upcoming && { opacity: 0.3 }]}>
            <View style={{ alignItems: 'center', width: 64 }}>
              <Portrait who={d.who === 'me' ? me ?? 'me-m1' : d.who} size={54} talking={speaking} live={speaking} ring={speaking ? colors.gold : '#fff'} />
              <Text style={s.who} numberOfLines={2}>{people[d.who]?.name}</Text>
            </View>
            <View style={[s.bubble, right && { backgroundColor: colors.navySoft }, speaking && { borderColor: colors.gold }]}>
              <Pressable onPress={() => onTap(i)} accessibilityRole="button" accessibilityLabel="Ouvir em inglês">
                <Text style={[s.en, fitted(d.en, fs(15), SCREEN - 138, 1.45)]}>
                  {words.map((w, k) => {
                    const shown = !hideText && !upcoming && (cur === null || k <= cur);
                    const now = cur !== null && k === cur;
                    return <Text key={k} style={[now && s.now, !shown && { color: HIDDEN }]}>{w}{k < words.length - 1 ? ' ' : ''}</Text>;
                  })}
                  {cur === null && !hideText && !upcoming ? ' 🔊' : ''}
                </Text>
              </Pressable>
              {pt && (
                <Pressable onPress={() => sayPt(d.pt)} accessibilityRole="button" accessibilityLabel="Ouvir em português">
                  <Text style={s.pt}>{d.pt}</Text>
                </Pressable>
              )}
            </View>
          </View>
        );
      })}
    </>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' },
  bubble: { flex: 1, backgroundColor: colors.card, borderRadius: 18, padding: 14, borderWidth: 2, borderColor: colors.line, gap: 4 },
  en: { fontFamily: fonts.sansBold, fontSize: fs(15), color: colors.navy, lineHeight: fs(15) * 1.45 },
  now: { color: '#B07F06', backgroundColor: colors.goldSoft },
  pt: { fontFamily: fonts.sans, fontSize: fs(13), color: colors.muted, lineHeight: fs(13) * 1.4 },
  who: { fontFamily: fonts.sansBold, fontSize: fs(11), color: colors.muted, marginTop: 2, textAlign: 'center' },
});
