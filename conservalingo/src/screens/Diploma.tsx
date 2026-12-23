import React, { useEffect, useRef, useState } from 'react';
import * as Sharing from 'expo-sharing';
import { captureRef } from 'react-native-view-shot';
import { Modal, ScrollView, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '../components/Text';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { colors, fonts, fs, space } from '../theme';
import { Btn } from '../components/ui';
import Bento from '../components/Bento';
import Portrait from '../art/Portrait';
import Confetti from '../art/Confetti';
import { avatarOf } from '../art/looks';
import { curriculum } from '../engine/content';
import { useStore } from '../store';
import { leaveField } from '../components/useTyping';
import type { Profile } from '../types';

const ROMAN = ['I', 'II', 'III', 'IV', 'V'];
const CAN = [
  'cumprimentar, apresentar-se e conversar sobre a casa, o trabalho e a família',
  'contar o que aconteceu, planejar o futuro e receber bem as pessoas',
  'negociar, dar conselhos e conversar sobre história, cidadania e campo',
  'argumentar, relatar com precisão e ler textos clássicos',
  'discursar, negociar em alto nível e defender ideias com elegância',
];
/** Diploma de Honra: um por Era concluída (26 níveis, 260 lições). */
export default function Diploma({ era, profile, onClose }: { era: number; profile: Profile; onClose: () => void }) {
  const e = curriculum.eras[era - 1]; const last = era === curriculum.eras.length;
  const paper = useRef<React.ComponentRef<typeof View>>(null); const [canShare, setCanShare] = useState(false);
  useEffect(() => { Sharing.isAvailableAsync().then(setCanShare).catch(() => {}); }, []);
  const share = async () => {
    try {
      const uri = await captureRef(paper, { format: 'png', quality: 1, result: 'tmpfile' });
      await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Compartilhar o diploma' });
    } catch { setCanShare(false); } // volta a sugerir a captura de tela
  };
  // Perfil infantil: a janela de enviar (WhatsApp, e-mail…) só abre com o PIN da família.
  const { state } = useStore(); const locked = profile.isChild; const [ask, setAsk] = useState(false); const [pin, setPin] = useState(''); const [wrong, setWrong] = useState(false);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const askPin = () => { setAsk(true); scroll.current?.scrollTo({ y: 0, animated: false }); };
  const typePin = (t: string) => {
    const v = t.replace(/\D/g, '').slice(0, 4); setWrong(false); setPin(v.length < 4 ? v : '');
    if (v.length < 4) return;
    if (v !== state.parentPin) return setWrong(true);
    leaveField(() => { setAsk(false); share(); });
  };
  return (
    <Modal visible animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <SafeAreaProvider><SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.navy }}>
      <ScrollView ref={scroll} style={{ backgroundColor: colors.ivory }} contentContainerStyle={s.pad} keyboardShouldPersistTaps="handled">
        {ask && (/* no alto da tela, onde o teclado nunca cobre */
          <View style={{ gap: space.sm }}>
            <Text style={s.tip}>Chame um responsável: para enviar, é preciso o PIN da família.</Text>
            <TextInput value={pin} onChangeText={typePin} keyboardType="number-pad" secureTextEntry autoFocus maxLength={4} placeholder="••••" placeholderTextColor={colors.muted} style={s.pin} accessibilityLabel="PIN da família" />
            {wrong && <Text style={[s.tip, { color: colors.crimson }]}>PIN incorreto.</Text>}
          </View>
        )}
        <View ref={paper} collapsable={false} style={s.outer}>
          <View style={s.inner}>
            <Text style={s.brand}>TRUE LINGO</Text>
            <Text style={s.title}>Diploma de Honra</Text>
            <View style={s.rule} />
            <Portrait who={avatarOf(profile)} size={120} mood="happy" outfit={profile.outfit ?? 'outfit-formal'} ring={colors.gold} />
            <Text style={s.small}>Conferido a</Text>
            <Text style={s.name} adjustsFontSizeToFit numberOfLines={1}>{profile.name}</Text>
            <Text style={s.body}>por concluir a Era {ROMAN[era - 1]}, “{e.title}”, com 26 níveis e 260 lições, alcançando o patamar {e.cefr} do True Lingo.</Text>
            <Text style={s.body}>{profile.sex === 'M' ? 'Ele' : 'Ela'} já sabe {CAN[era - 1]}.</Text>
            <View style={s.rule} />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Bento mood="saudacao" size={92} /><View><Text style={s.sign}>Tio Bento</Text><Text style={s.small}>Mestre de cerimônias</Text></View></View>
            <Text style={s.motto}>“Soli Deo gloria”</Text>
          </View>
        </View>
        {last && <Text style={s.end}>Da primeira saudação ao último discurso: 130 níveis e 1.300 lições. A jornada está só começando.</Text>}
        {!ask && (canShare && (!locked || state.parentPin) ? <Btn kind="gold" title="Compartilhar o diploma" onPress={() => (locked ? askPin() : share())} />
          : <Text style={s.tip}>{locked ? 'Mostre este diploma à sua família!' : 'Faça uma captura de tela para guardar ou enviar à família.'}</Text>)}
        <Btn title="Fechar" onPress={onClose} />
      </ScrollView>
      <Confetti />
      </SafeAreaView></SafeAreaProvider>
    </Modal>
  );
}
const s = StyleSheet.create({
  pad: { padding: space.md, gap: space.md, paddingBottom: 90 },
  outer: { borderWidth: 4, borderColor: colors.gold, borderRadius: 18, padding: 7, backgroundColor: '#fff' },
  inner: { borderWidth: 2, borderColor: colors.navy, borderRadius: 12, padding: space.md, alignItems: 'center', gap: 10, backgroundColor: '#FFFDF6' },
  brand: { fontFamily: fonts.sansBold, fontSize: fs(12), letterSpacing: 4, color: colors.gold },
  title: { fontFamily: fonts.serif, fontSize: fs(25), color: colors.navy, textAlign: 'center' },
  rule: { height: 3, width: '60%', backgroundColor: colors.gold, borderRadius: 2 },
  small: { fontFamily: fonts.sans, fontSize: fs(12), color: colors.muted },
  name: { fontFamily: fonts.serif, fontSize: fs(28), color: colors.crimson, textAlign: 'center' },
  body: { fontFamily: fonts.serifRegular, fontSize: fs(13), lineHeight: fs(13) * 1.6, color: colors.ink, textAlign: 'center' },
  sign: { fontFamily: fonts.serif, fontSize: fs(18), color: colors.navy },
  motto: { fontFamily: fonts.serifRegular, fontSize: fs(12), color: colors.gold },
  end: { fontFamily: fonts.serif, fontSize: fs(15), lineHeight: fs(15) * 1.5, color: colors.navy, textAlign: 'center' },
  pin: { fontFamily: fonts.sansBold, fontSize: fs(22), letterSpacing: 12, textAlign: 'center', color: colors.navy, backgroundColor: colors.card, borderWidth: 2, borderColor: colors.line, borderRadius: 14, paddingVertical: 12 },
  tip: { fontFamily: fonts.sans, fontSize: fs(13), color: colors.muted, textAlign: 'center' },
});
