import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from './Text';
import { colors, fonts, fs } from '../theme';
import { dayKey } from '../engine/game';

const WEEK = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];
/** Calendário da Constância: as últimas 5 semanas, mais escuro quanto mais sessões no dia. */
export default function Calendar({ days, goal }: { days: Record<string, number>; goal: number }) {
  const now = new Date(); now.setHours(12, 0, 0, 0);
  const today = dayKey(now); const wd = (now.getDay() + 6) % 7; // segunda = 0
  const start = new Date(now); start.setDate(now.getDate() - wd - 28);
  const cells = Array.from({ length: 35 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return { key: dayKey(d), n: d.getDate(), future: d > now }; });
  return (
    <View accessibilityLabel="Calendário das últimas cinco semanas" style={{ gap: 6 }}>
      <View style={s.row}>{WEEK.map((w, i) => <Text key={i} style={s.wd}>{w}</Text>)}</View>
      {[0, 1, 2, 3, 4].map((r) => (
        <View key={r} style={s.row}>
          {cells.slice(r * 7, r * 7 + 7).map((c) => {
            const v = days[c.key] ?? 0; const full = v >= goal;
            return (
              <View key={c.key} style={[s.cell, v > 0 && { backgroundColor: full ? colors.olive : '#A9CDB3', borderColor: full ? '#134226' : '#8DB99A' }, c.future && { opacity: 0.25 }, c.key === today && { borderColor: colors.gold, borderWidth: 3 }]}>
                <Text style={[s.n, v > 0 && { color: full ? '#fff' : colors.olive }]}>{c.n}</Text>
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}
const s = StyleSheet.create({
  row: { flexDirection: 'row', gap: 6 },
  wd: { flex: 1, textAlign: 'center', fontFamily: fonts.sansBold, fontSize: fs(11), color: colors.muted },
  cell: { flex: 1, aspectRatio: 1, borderRadius: 10, borderWidth: 1.5, borderColor: colors.line, backgroundColor: '#F4F5F2', alignItems: 'center', justifyContent: 'center' },
  n: { fontFamily: fonts.sansBold, fontSize: fs(11), color: '#9AA1AC' },
});
