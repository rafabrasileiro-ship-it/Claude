import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from './Text';
import Portrait, { type Mood } from '../art/Portrait';
import { colors, fonts, fs, space } from '../theme';
import { people } from '../engine/content';
import { useSpeaking } from './voice';

/** Personagem com balão de fala: é ele quem diz a frase, com a própria voz. */
export default function Speaker({ who, mood, size = 88, onPress, label, children, right, name }: {
  who: string; mood?: Mood; size?: number; onPress?: () => void; label?: string; children: React.ReactNode; right?: boolean; name?: string;
}) {
  const talking = useSpeaking(who);
  return (
    <View style={[s.row, right && { flexDirection: 'row-reverse' }]}>
      <View style={{ alignItems: 'center', width: size + 6 }}>
        <Portrait who={who} size={size} mood={mood} talking={talking} ring="#FFFFFF" />
        <Text style={s.name} numberOfLines={2}>{name ?? people[who]?.name ?? ''}</Text>
      </View>
      <Pressable style={[s.bubble, talking && { borderColor: colors.gold }]} onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? 'button' : undefined} accessibilityLabel={label}>
        <View style={[s.tail, right ? s.tailR : s.tailL, talking && { borderColor: colors.gold }]} />
        {children}
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  name: { fontFamily: fonts.sansBold, fontSize: fs(11), color: colors.muted, marginTop: 2, textAlign: 'center' },
  bubble: { flex: 1, backgroundColor: '#fff', borderRadius: 18, borderWidth: 2, borderColor: colors.line, padding: 14, gap: 6 },
  tail: { position: 'absolute', top: '50%', marginTop: -14, width: 14, height: 14, backgroundColor: '#fff', borderColor: colors.line, transform: [{ rotate: '45deg' }] },
  tailL: { left: -8, borderLeftWidth: 2, borderBottomWidth: 2 },
  tailR: { right: -8, borderRightWidth: 2, borderTopWidth: 2 },
});
