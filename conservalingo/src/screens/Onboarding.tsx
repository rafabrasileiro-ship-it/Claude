import React, { useState } from 'react';
import { ScrollView, StyleSheet, Pressable, View } from 'react-native';
import { Text, TextInput } from '../components/Text';
import { colors, fonts, radius, space, fs } from '../theme';
import { Btn, H1, P } from '../components/ui';
import { useStore } from '../store';
import { ANCHORS } from '../engine/pnl';
import Bento, { type BentoMood } from '../components/Bento';
import Portrait from '../art/Portrait';
import { AVATARS, avatarOf } from '../art/looks';
import { AVAILABLE } from '../engine/levels';
import { leaveField, useTyping } from '../components/useTyping';

const GOALS: [number, string, string][] = [[1, 'Tranquila', '1 lição, uns 5 minutos'], [2, 'Constante', '2 lições, uns 10 minutos'], [3, 'Firme', '3 lições, uns 15 minutos'], [5, 'Intensa', '5 lições, uns 25 minutos']];
const FAMILY = ['ayrton', 'maria', 'miguel', 'alice', 'jose', 'liz', 'flavia', 'beto'];

/** Primeiros passos: quem estuda, o motivo (Frase-Âncora), a meta diária e o ponto de partida. */
export default function Onboarding({ onPlacement }: { onPlacement: () => void }) {
  const { profile, updateProfile } = useStore();
  const typing = useTyping();
  const known = Object.keys(profile.completed).length > 0; // já estudou em uma versão anterior: só confirma
  const [step, setStep] = useState(0);
  const [name, setName] = useState(profile.name === 'Aluno' ? '' : profile.name);
  const [who, setWho] = useState<{ sex: 'M' | 'F'; child: boolean } | null>(profile.name === 'Aluno' ? null : { sex: profile.sex, child: profile.isChild });
  const [face, setFace] = useState<string | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [custom, setCustom] = useState('');
  const [goal, setGoal] = useState(2);
  const anchor = (custom.trim() || sel || '').trim();
  const faces = who ? AVATARS[who.child ? 'child' : 'adult'][who.sex] : [];
  const mine = face ?? (who ? faces[0] : avatarOf(profile));

  const finish = (placement: boolean) => {
    updateProfile((p) => ({ ...p, name: name.trim() || p.name, sex: who?.sex ?? p.sex, isChild: who?.child ?? p.isChild, avatar: mine, anchor, goal }));
    if (placement) onPlacement();
  };
  const WHO: { sex: 'M' | 'F'; child: boolean; label: string }[] = [
    { sex: 'M', child: false, label: 'Homem' }, { sex: 'F', child: false, label: 'Mulher' }, { sex: 'M', child: true, label: 'Menino' }, { sex: 'F', child: true, label: 'Menina' },
  ];
  const head = (mood: BentoMood, title: string, text: string) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
      <Bento mood={mood} size={112} />
      <View style={{ flex: 1, gap: 4 }}><H1>{title}</H1><P>{text}</P></View>
    </View>
  );
  const opt = (on: boolean, onPress: () => void, title: string, sub?: string) => (
    <Pressable key={title} onPress={onPress} style={[s.opt, on && s.optSel]} accessibilityRole="button" accessibilityState={{ selected: on }}>
      <Text style={[s.optT, on && { color: colors.navy }]}>{title}</Text>
      {sub ? <Text style={s.optS}>{sub}</Text> : null}
    </Pressable>
  );

  return (
    <View style={{ flex: 1 }}>
      {step > 0 && <View style={s.dots}>{[1, 2, 3, 4].map((k) => <View key={k} style={[s.dot, k <= step && { backgroundColor: colors.gold }]} />)}</View>}
      <ScrollView contentContainerStyle={s.pad} keyboardShouldPersistTaps="handled">
        {step === 0 && (
          <>
            <View style={{ alignItems: 'center' }}><Bento mood="saudacao" size={210} /></View>
            <Text style={s.brand}>True Lingo</Text>
            <P style={{ textAlign: 'center', fontSize: fs(16) }}>Inglês de verdade, com histórias de família, fé, trabalho e amor à pátria.</P>
            <View style={s.crew}>{FAMILY.map((w, i) => <View key={w} style={{ marginLeft: i ? -12 : 0 }}><Portrait who={w} size={48} live={false} ring="#fff" /></View>)}</View>
            <P style={{ textAlign: 'center', color: colors.muted }}>Eu sou o Tio Bento, e vou com você do primeiro “Good morning” até o seu discurso de formatura.</P>
          </>
        )}
        {step === 1 && (
          <>
            {head('incentivador', 'Quem vai estudar?', 'Assim eu falo com você do jeito certo.')}
            <TextInput value={name} onChangeText={setName} placeholder="Seu primeiro nome" placeholderTextColor={colors.muted} style={s.input} maxLength={20} autoCapitalize="words" autoCorrect={false} />
            <View style={s.grid}>{WHO.map((w) => { const on = who?.sex === w.sex && who.child === w.child; return (
              <Pressable key={w.label} onPress={() => { setWho(w); setFace(null); }} style={[s.opt, { width: '48.4%', alignItems: 'center' }, on && s.optSel]} accessibilityRole="button" accessibilityState={{ selected: on }}>
                <Text style={s.optT}>{w.label}</Text>
              </Pressable>
            ); })}</View>
            {who && (
              <>
                <Text style={s.q}>Escolha o seu retrato</Text>
                <View style={{ flexDirection: 'row', gap: 10, justifyContent: 'center' }}>
                  {faces.map((f) => <Pressable key={f} onPress={() => setFace(f)} accessibilityRole="button" accessibilityLabel="Retrato" accessibilityState={{ selected: mine === f }}><Portrait who={f} size={faces.length > 2 ? 76 : 104} live={mine === f} mood={mine === f ? 'happy' : 'calm'} ring={mine === f ? colors.gold : colors.line} /></Pressable>)}
                </View>
              </>
            )}
          </>
        )}
        {step === 2 && (
          <>
            {head('pensativo', 'Por que aprender inglês?', 'Esta é a sua Frase-Âncora. Eu a lembrarei nos dias difíceis.')}
            {ANCHORS.map((a) => opt(sel === a && !custom, () => { setSel(a); setCustom(''); }, `⚓ ${a}`))}
            <TextInput value={custom} onChangeText={setCustom} placeholder="Ou escreva a sua própria frase" placeholderTextColor={colors.muted} style={s.input} maxLength={60} />
          </>
        )}
        {step === 3 && (
          <>
            {head('alerta', 'Qual será a sua meta diária?', 'Pouco, mas todo dia: é assim que se constrói.')}
            {GOALS.map(([n, t, d]) => opt(goal === n, () => setGoal(n), t, d))}
          </>
        )}
        {step === 4 && (
          <>
            {head('orgulhoso', `Tudo pronto${name.trim() ? `, ${name.trim()}` : ''}!`, 'Só falta saber de onde partimos.')}
            {opt(false, () => finish(false), '🌱 Começar do zero', 'Do Nível 1, sem pressa')}
            {opt(false, () => finish(true), '🧭 Já sei um pouco', `Um teste rápido acha o seu ponto entre os ${AVAILABLE.length} níveis`)}
          </>
        )}
      </ScrollView>
      <View style={[s.bar, typing && { paddingBottom: 12, paddingTop: 12 }]}>
        {step === 0 && <Btn title={known ? 'Continuar minha jornada' : 'Vamos começar'} onPress={() => setStep(1)} />}
        {step === 1 && <Btn title="Continuar" disabled={!who || !name.trim()} onPress={() => leaveField(() => setStep(2))} />}
        {step === 2 && <Btn title={anchor ? 'Continuar' : 'Escolher depois'} kind={anchor ? 'primary' : 'ghost'} onPress={() => leaveField(() => setStep(3))} />}
        {step === 3 && <Btn title="Continuar" onPress={() => (known ? finish(false) : setStep(4))} />}
        {step > 0 && !typing && <Btn kind="ghost" title="Voltar" onPress={() => setStep(step - 1)} />}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  pad: { padding: space.md, gap: space.md, paddingBottom: space.xl, flexGrow: 1, justifyContent: 'center' },
  dots: { flexDirection: 'row', gap: 8, paddingHorizontal: space.md, paddingTop: space.md },
  dot: { flex: 1, height: 10, borderRadius: 5, backgroundColor: colors.line },
  brand: { fontFamily: fonts.serif, fontSize: 40, lineHeight: 52, color: colors.navy, textAlign: 'center' },
  crew: { flexDirection: 'row', justifyContent: 'center' },
  q: { fontFamily: fonts.sansBold, fontSize: fs(15), color: colors.navy, textAlign: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 },
  opt: { padding: space.md, borderRadius: radius.lg, borderWidth: 2, borderBottomWidth: 5, borderColor: colors.line, backgroundColor: '#fff', gap: 2 },
  optSel: { borderColor: colors.cobalt, backgroundColor: colors.navySoft },
  optT: { fontFamily: fonts.sansBold, fontSize: fs(16), color: colors.ink },
  optS: { fontFamily: fonts.sans, fontSize: fs(13), color: colors.muted },
  input: { borderWidth: 2, borderColor: colors.line, borderRadius: radius.lg, padding: space.md, fontFamily: fonts.sansMedium, fontSize: fs(17), backgroundColor: '#fff', color: colors.ink },
  bar: { padding: space.md, paddingBottom: space.lg + 16, gap: space.sm, borderTopWidth: 2, borderTopColor: colors.line },
});
