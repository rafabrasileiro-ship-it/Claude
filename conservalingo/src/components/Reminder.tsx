import React, { useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { Text } from './Text';
import { colors, fonts, fs, radius, space } from '../theme';
import { useStore } from '../store';
import { allowReminders } from '../engine/notify';
import { REMINDER_HOURS } from '../engine/reminder';
import { Btn, Card, P } from './ui';

/** Lembrete diário: o aluno escolhe a hora ou desliga. Em `offer`, é o convite que aparece uma vez no fim de uma lição. */
export default function ReminderCard({ offer }: { offer?: boolean }) {
  const { state, setState } = useStore();
  const [blocked, setBlocked] = useState(false);
  const hour = state.reminder ?? null;
  const choose = async (h: number | null) => {
    if (h !== null && !(await allowReminders())) { setBlocked(true); return; }
    setBlocked(false); setState((x) => ({ ...x, reminder: h }));
  };
  return (
    <Card style={{ gap: space.sm }}>
      <Text style={s.title}>🔔 {offer && hour === null ? 'Quer que o Tio Bento lembre você?' : 'Lembrete diário'}</Text>
      <P style={{ fontSize: fs(14), color: colors.muted }}>
        {hour === null ? (offer && state.reminder === null ? 'Tudo bem. Se mudar de ideia, o lembrete fica na aba Honra.' : 'Escolha a melhor hora. Nos dias em que você já estudou, ele não avisa.') : `Combinado: por volta das ${hour}h, só nos dias em que você ainda não estudou.`}
      </P>
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        {REMINDER_HOURS.map((h) => (
          <Pressable key={h} onPress={() => choose(h)} style={[s.hour, hour === h && s.on]} accessibilityRole="button" accessibilityLabel={`Lembrar às ${h} horas`} accessibilityState={{ selected: hour === h }}>
            <Text style={[s.hourT, hour === h && { color: '#fff' }]}>{h}h</Text>
          </Pressable>
        ))}
      </View>
      {blocked && (
        <>
          <P style={{ fontSize: fs(14), color: colors.crimson }}>Os avisos do True Lingo estão bloqueados neste celular.</P>
          <Btn kind="ghost" title="Abrir as configurações" onPress={() => { Linking.openSettings().catch(() => {}); }} />
        </>
      )}
      {(hour !== null || (offer && state.reminder === undefined)) && (
        <Pressable onPress={() => choose(null)} style={s.off} accessibilityRole="button"><Text style={s.offT}>{hour !== null ? 'Desligar o lembrete' : 'Agora não'}</Text></Pressable>
      )}
    </Card>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: fonts.sansBold, fontSize: fs(15), color: colors.navy },
  hour: { flex: 1, paddingVertical: 12, borderRadius: radius.md, borderWidth: 2, borderBottomWidth: 4, borderColor: colors.line, alignItems: 'center', backgroundColor: '#fff' },
  on: { backgroundColor: colors.cobalt, borderColor: colors.cobalt },
  hourT: { fontFamily: fonts.sansBold, fontSize: fs(15), color: colors.navy },
  off: { alignSelf: 'center', paddingVertical: 8, paddingHorizontal: space.md },
  offT: { fontFamily: fonts.sansBold, fontSize: fs(13), color: colors.cobalt },
});
