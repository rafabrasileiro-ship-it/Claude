import React, { useEffect, useRef, useState } from 'react';
import { BackHandler, Modal, ScrollView, StyleSheet, View } from 'react-native';
import { Btn, H1, P } from './ui';
import Bento from './Bento';
import { leaveField } from './useTyping';
import { stopSpeaking } from '../engine/audio';
import { colors, space } from '../theme';

/** Botão "voltar" do Android. `fn` devolve true quando já resolveu; senão, a tela de fora resolve (a mais interna responde primeiro). */
export function useBack(fn: () => boolean) {
  const cur = useRef(fn); cur.current = fn;
  useEffect(() => { const sub = BackHandler.addEventListener('hardwareBackPress', () => cur.current()); return () => sub.remove(); }, []);
}

/**
 * No meio de uma lição, o ✕ e o botão voltar do celular perguntam antes de sair: um toque sem querer perderia o que já foi feito.
 * `note` diz o que falta; null = nada a perder, sai na hora.
 */
export function useLeave(note: string | null, stay: string, onExit: () => void) {
  const [ask, setAsk] = useState(false);
  const leave = () => { if (!note) return onExit(); stopSpeaking(); leaveField(() => setAsk(true)); };
  useBack(() => { if (note) leave(); return !!note; });
  const sheet = (
    <Modal visible={ask} transparent animationType="fade" onRequestClose={() => setAsk(false)} statusBarTranslucent navigationBarTranslucent>
      <ScrollView style={{ backgroundColor: '#0E2347D9' }} contentContainerStyle={s.veil}>
        <View style={s.card}>
          <View style={{ alignItems: 'center' }}><Bento mood="incentivador" size={104} /></View>
          <H1 style={{ textAlign: 'center' }}>Quer mesmo sair?</H1>
          <P style={{ textAlign: 'center' }}>{note}</P>
          <Btn title={stay} onPress={() => setAsk(false)} />
          <Btn kind="ghost" title="Sair" onPress={() => { setAsk(false); onExit(); }} />
        </View>
      </ScrollView>
    </Modal>
  );
  return { leave, sheet };
}

const s = StyleSheet.create({
  veil: { flexGrow: 1, justifyContent: 'center', padding: space.lg },
  card: { backgroundColor: colors.ivory, borderRadius: 24, borderBottomWidth: 6, borderColor: colors.gold, padding: space.md, gap: space.md },
});
