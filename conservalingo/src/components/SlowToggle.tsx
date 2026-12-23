import React from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { Text } from './Text';
import { colors, fonts, fs } from '../theme';

/** Chave 🐢: deixa todas as falas da tela mais lentas, com a mesma altura de voz. */
export function SlowToggle({ on, onPress }: { on: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[s.box, on && s.on]} accessibilityRole="switch" accessibilityState={{ checked: on }} accessibilityLabel="Falar devagar">
      <Text style={s.t}>🐢</Text>
      <Text style={[s.l, on && { color: '#7A5A08' }]}>{on ? 'Devagar' : 'Normal'}</Text>
    </Pressable>
  );
}
const s = StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, paddingHorizontal: 12, borderRadius: 18, borderWidth: 2, borderBottomWidth: 4, borderColor: colors.line, backgroundColor: '#fff' },
  on: { backgroundColor: colors.goldSoft, borderColor: colors.gold },
  t: { fontSize: fs(16) },
  l: { fontFamily: fonts.sansBold, fontSize: fs(12), color: colors.muted },
});
