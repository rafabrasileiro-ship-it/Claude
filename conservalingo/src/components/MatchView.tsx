import React, { useMemo, useRef, useState } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from './Text';
import type { Exercise } from '../types';
import { colors, fit, fonts, fs, SCREEN, space } from '../theme';
import { Btn } from './ui';
import { say } from '../engine/audio';
import { fx } from '../engine/fx';
import { mulberry32, shuffle } from '../engine/rng';

type Side = 'en' | 'pt';
/** Ligue os pares: toque no inglês (que fala) e na tradução. O resultado de cada bloco vai para a memória (FSRS). */
export default function MatchView({ ex, onDone, onPairs }: { ex: Exercise; onDone: () => void; onPairs?: (r: { key: string; ok: boolean }[]) => void }) {
  const pairs = ex.pairs!;
  const cols = useMemo(() => { const r = mulberry32(Date.now() & 0xffff); const idx = pairs.map((_, i) => i); return { en: shuffle(idx, r), pt: shuffle(idx, r) }; }, [ex.id]);
  const [sel, setSel] = useState<Record<Side, number | null>>({ en: null, pt: null });
  const [done, setDone] = useState<number[]>([]);
  const [bad, setBad] = useState<[number, number] | null>(null);
  const missed = useRef(new Set<number>());
  const shake = useRef(new Animated.Value(0)).current;

  const tap = (side: Side, i: number) => {
    if (bad || done.includes(i)) return;
    if (side === 'en') say(pairs[i].en, pairs[i].voice);
    const next = { ...sel, [side]: sel[side] === i ? null : i };
    if (next.en === null || next.pt === null) { setSel(next); return; }
    if (next.en === next.pt) {
      const all = [...done, i];
      setDone(all); setSel({ en: null, pt: null });
      fx(all.length === pairs.length ? 'combo' : 'ok');
      if (all.length === pairs.length) onPairs?.(pairs.map((p, k) => ({ key: p.key, ok: !missed.current.has(k) })));
    } else {
      missed.current.add(next.en); missed.current.add(next.pt);
      setBad([next.en, next.pt]); setSel(next); fx('bad');
      Animated.sequence([6, -6, 4, 0].map((toValue) => Animated.timing(shake, { toValue, duration: 60, useNativeDriver: true }))).start();
      setTimeout(() => { setBad(null); setSel({ en: null, pt: null }); }, 650);
    }
  };
  const finished = done.length === pairs.length;
  const tile = (side: Side, i: number) => {
    const text = side === 'en' ? pairs[i].en : pairs[i].pt;
    const ok = done.includes(i); const on = sel[side] === i; const wrong = !!bad && bad[side === 'en' ? 0 : 1] === i;
    return (
      <Animated.View key={i} style={{ flex: 1, transform: [{ translateX: wrong ? shake : 0 }] }}>
        <Pressable onPress={() => tap(side, i)} disabled={ok} accessibilityRole="button" accessibilityState={{ selected: on, disabled: ok }}
          style={[s.tile, on && s.on, ok && s.ok, wrong && s.bad]}>
          <Text style={[s.txt, { fontSize: fit(text, fs(14), (SCREEN - 42) / 2 - 22) }, side === 'pt' && { fontFamily: fonts.sansMedium }, ok && { color: colors.olive }, wrong && { color: colors.crimson }]} numberOfLines={3} adjustsFontSizeToFit>
            {text}
          </Text>
        </Pressable>
      </Animated.View>
    );
  };
  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={s.body}>
        <Text style={s.prompt}>{ex.prompt}</Text>
        <Text style={s.sub}>Toque no inglês para ouvir e depois na tradução.</Text>
        <View style={{ gap: 10 }}>
          {pairs.map((_, r) => <View key={r} style={s.row}>{tile('en', cols.en[r])}{tile('pt', cols.pt[r])}</View>)}
        </View>
      </ScrollView>
      <View style={[s.bar, finished && { backgroundColor: colors.oliveSoft }]}>
        {finished && <Text style={s.fb}>{missed.current.size ? '✔ Pares formados!' : '✔ Todos de primeira!'}</Text>}
        <Btn kind="success" title="Continuar" disabled={!finished} onPress={onDone} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  body: { padding: space.md, gap: space.md },
  prompt: { fontFamily: fonts.sansBold, fontSize: fs(18), color: colors.navy },
  sub: { fontFamily: fonts.sans, fontSize: fs(13), color: colors.muted },
  row: { flexDirection: 'row', gap: 10 },
  tile: { minHeight: 74, flex: 1, borderRadius: 16, borderWidth: 2, borderBottomWidth: 5, borderColor: colors.line, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8, paddingVertical: 8 },
  on: { borderColor: colors.cobalt, backgroundColor: colors.navySoft },
  ok: { borderColor: '#B7D3BF', backgroundColor: colors.oliveSoft, opacity: 0.55 },
  bad: { borderColor: colors.crimson, backgroundColor: colors.crimsonSoft },
  txt: { fontFamily: fonts.sansBold, fontSize: fs(14), color: colors.navy, textAlign: 'center' },
  bar: { padding: space.md, paddingBottom: space.lg + 16, gap: space.sm, borderTopWidth: 2, borderTopColor: colors.line },
  fb: { fontFamily: fonts.serif, fontSize: fs(18), color: colors.olive },
});
