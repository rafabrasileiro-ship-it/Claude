import React, { useState } from 'react';
import { Keyboard, ScrollView, Share, StyleSheet, View, Pressable } from 'react-native';
import { Text, TextInput } from '../components/Text';
import { colors, fonts, radius, space, fs } from '../theme';
import { Btn, Card, H1, P } from '../components/ui';
import { useStore } from '../store';
import { activeStreak, lessonsToday, newProfile, tierName } from '../engine/game';
import { AVAILABLE, currentLevel, levelsCompleted } from '../engine/levels';
import { weakWords } from '../engine/pron';
import Bento from '../components/Bento';
import Portrait from '../art/Portrait';
import { avatarOf } from '../art/looks';
import { exportProfile, importProfile } from '../engine/backup';
import { pruneCards } from '../engine/exercises';
import { version as VERSION } from '../../package.json';
import { leaveField, useTyping } from '../components/useTyping';
import type { Profile } from '../types';

const GOALS = [1, 2, 3, 5];
const NB = '\u00A0'; // espaço que não quebra a linha entre o ícone e o número
const WHO: { sex: 'M' | 'F'; child: boolean; label: string }[] = [
  { sex: 'M', child: false, label: 'Homem' }, { sex: 'F', child: false, label: 'Mulher' }, { sex: 'M', child: true, label: 'Menino' }, { sex: 'F', child: true, label: 'Menina' },
];
const SHIELD_ITEMS = [
  'Sem chat aberto e sem contato com estranhos',
  'Sem anúncios e sem links para fora do app',
  'Conteúdo curado: família, fé, pátria e trabalho',
  'Ligas com competidores simulados (sem dados de outras pessoas)',
  'Progresso guardado só neste aparelho',
];

export default function Family() {
  const { state, setState } = useStore();
  const [pin, setPin] = useState('');
  const [unlocked, setUnlocked] = useState(false);
  const [name, setName] = useState('');
  const [age, setAge] = useState('');
  const [who, setWho] = useState(2);
  const [leaving, setLeaving] = useState<string | null>(null); // perfil à espera do segundo toque em "Remover"
  const [msg, setMsg] = useState('');
  const [code, setCode] = useState('');
  const [note, setNote] = useState<[boolean, string] | null>(null);
  const typing = useTyping();

  if (!unlocked) {
    const hasPin = !!state.parentPin;
    const enter = () => {
      if (pin.length !== 4) return;
      const open = () => leaveField(() => { setUnlocked(true); setMsg(''); setPin(''); });
      if (!hasPin) { setState((x) => ({ ...x, parentPin: pin })); open(); }
      else if (pin === state.parentPin) open();
      else { setMsg('PIN incorreto.'); setPin(''); }
    };
    return (
      <ScrollView contentContainerStyle={s.pad} keyboardShouldPersistTaps="handled">
        {!typing && <View style={{ alignItems: 'center' }}><Bento mood="saudacao" size={96} /></View>}
        <H1>Painel Familiar</H1>
        {!typing && <P>Área dos pais: gerencie os perfis dos filhos, defina metas diárias e acompanhe o progresso. Ambiente blindado: sem chat com estranhos, sem anúncios e sem conteúdo ideológico.</P>}
        <P style={{ fontFamily: fonts.sansBold }}>{hasPin ? 'Digite o PIN dos pais' : 'Crie um PIN de 4 dígitos'}</P>
        <TextInput value={pin} onChangeText={(t) => setPin(t.replace(/\D/g, '').slice(0, 4))} keyboardType="number-pad" secureTextEntry style={s.input} placeholder="____" placeholderTextColor={colors.muted} accessibilityLabel="PIN dos pais" maxLength={4} returnKeyType="done" onSubmitEditing={enter} />
        {!!msg && <Text style={{ color: colors.crimson }}>{msg}</Text>}
        <Btn title={hasPin ? 'Entrar' : 'Criar PIN'} disabled={pin.length !== 4} onPress={enter} />
      </ScrollView>
    );
  }

  const add = () => {
    const n = name.trim();
    if (!n) return;
    Keyboard.dismiss();
    const id = `p${Date.now()}`;
    setState((x) => ({ ...x, profiles: [...x.profiles, newProfile(id, n, WHO[who].child, WHO[who].sex, Number(age) || undefined)] }));
    setName(''); setAge('');
  };

  const backup = (p: Profile) => {
    Share.share({ title: `True Lingo: progresso de ${p.name}`, message: exportProfile(p) }).catch(() => setNote([false, 'Não foi possível abrir o compartilhamento.']));
  };
  const restore = () => {
    Keyboard.dismiss();
    const read = importProfile(code); const p = read && pruneCards(read);
    if (!p) { setNote([false, 'Código incompleto ou alterado. Copie a mensagem inteira, começando por TL1.']); return; }
    setState((x) => {
      const same = x.profiles.some((q) => q.id === p.id && q.name === p.name);
      const id = same ? p.id : `p${Date.now()}`;
      return { ...x, activeProfileId: id, profiles: same ? x.profiles.map((q) => (q.id === id ? p : q)) : [...x.profiles, { ...p, id }] };
    });
    setCode(''); setNote([true, `Progresso de ${p.name} restaurado: ${levelsCompleted(p)} níveis concluídos.`]);
  };
  const edit = (id: string, fn: (p: Profile) => Profile) => setState((x) => ({ ...x, profiles: x.profiles.map((q) => (q.id === id ? fn(q) : q)) }));

  return (
    <ScrollView contentContainerStyle={s.pad}>
      <H1>Painel Familiar</H1>
      <Card style={{ gap: 6, backgroundColor: colors.oliveSoft, borderColor: colors.olive }}>
        <Text style={[s.name, { color: colors.olive }]}>🛡️ Ambiente 100% blindado</Text>
        {SHIELD_ITEMS.map((t) => <P key={t} style={{ fontSize: fs(13) }}>✔ {t}</P>)}
      </Card>
      {state.profiles.map((p) => {
        const r = { name: tierName(p.league?.tier ?? 0, p.sex) };
        const active = p.id === state.activeProfileId;
        const cur = currentLevel(p);
        const today = lessonsToday(p); const goal = p.goal ?? 2;
        const weak = weakWords(p, 99).length;
        return (
          <Card key={p.id} style={[{ gap: 8 }, active && { borderColor: colors.gold, borderWidth: 2 }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Portrait who={avatarOf(p)} size={58} live={false} outfit={p.outfit} ring={active ? colors.gold : colors.line} />
              <Text style={[s.name, { flex: 1 }]}>{p.name}{p.age ? `, ${p.age} anos` : ''}{active ? '\nem uso' : ''}</Text>
            </View>
            <P style={{ fontSize: fs(13) }}>📍 Nível {cur.n}: {cur.title}</P>
            <P style={{ fontSize: fs(13) }}>🏅 {levelsCompleted(p)} de {AVAILABLE.length} níveis concluídos</P>
            <P style={{ fontSize: fs(13) }}>📅 Hoje: {today}/{goal} {goal === 1 ? 'lição' : 'lições'}{today >= goal ? ' ✔ meta cumprida' : ''} · 🧭 {activeStreak(p)} dias</P>
            <P style={{ fontSize: fs(13) }}>🎖️ {r.name} · {p.xp}{NB}XP · 🪙{NB}{p.talents} · 🥇{NB}{p.gold ?? 0}</P>
            <P style={{ fontSize: fs(13) }}>🗣️ {weak ? `${weak} palavra${weak > 1 ? 's' : ''} para treinar a pronúncia` : 'Pronúncia sem pendências'}</P>
            <Text style={s.label}>Meta diária de lições</Text>
            <View style={{ flexDirection: 'row', gap: space.sm }}>
              {GOALS.map((g) => (
                <Pressable key={g} onPress={() => edit(p.id, (q) => ({ ...q, goal: g }))} style={[s.goal, goal === g && s.goalOn]} accessibilityRole="button" accessibilityState={{ selected: goal === g }}>
                  <Text style={[s.goalT, goal === g && { color: '#fff' }]}>{g}</Text>
                </Pressable>
              ))}
            </View>
            <Btn kind={p.asr !== false ? 'ghost' : 'danger'} title={p.asr !== false ? '🎙️ Microfone: liberado' : '🎙️ Microfone: desligado'}
              onPress={() => edit(p.id, (q) => ({ ...q, asr: q.asr === false }))} />
            <Btn kind="ghost" title="💾 Guardar cópia do progresso" onPress={() => backup(p)} />
            {!active && <Btn title="Usar este perfil" onPress={() => setState((x) => ({ ...x, activeProfileId: p.id }))} />}
            {state.profiles.length > 1 && leaving !== p.id && (
              <Pressable onPress={() => setLeaving(p.id)} style={s.remove} accessibilityRole="button" accessibilityLabel={`Remover o perfil de ${p.name}`}><Text style={s.removeT}>Remover este perfil</Text></Pressable>
            )}
            {leaving === p.id && state.profiles.length > 1 && (
              <View style={s.warn}>
                <P style={{ fontSize: fs(13) }}>Remover {p.name}? Todo o progresso deste perfil será apagado do aparelho. Se quiser guardá-lo, faça antes uma cópia.</P>
                <View style={{ flexDirection: 'row', gap: space.sm }}>
                  <View style={{ flex: 1 }}><Btn title="Manter" onPress={() => setLeaving(null)} /></View>
                  <View style={{ flex: 1 }}><Btn kind="danger" title="Apagar" onPress={() => { setLeaving(null); setState((x) => {
                    const rest = x.profiles.filter((q) => q.id !== p.id);
                    return { ...x, profiles: rest, activeProfileId: x.activeProfileId === p.id ? rest[0].id : x.activeProfileId };
                  }); }} /></View>
                </View>
              </View>
            )}
          </Card>
        );
      })}
      <H1 style={{ fontSize: fs(18) }}>Adicionar alguém da família</H1>
      <TextInput value={name} onChangeText={setName} placeholder="Nome" placeholderTextColor={colors.muted} autoCapitalize="words" autoCorrect={false} style={s.inputText} />
      <TextInput value={age} onChangeText={(t) => setAge(t.replace(/\D/g, '').slice(0, 2))} placeholder="Idade" placeholderTextColor={colors.muted} keyboardType="number-pad" style={s.inputText} />
      <View style={s.grid}>
        {WHO.map((w, i) => <View key={w.label} style={{ width: '48%' }}><Btn kind={who === i ? 'primary' : 'ghost'} title={w.label} onPress={() => setWho(i)} /></View>)}
      </View>
      <Btn kind="gold" title="Adicionar perfil" disabled={!name.trim()} onPress={add} />
      <H1 style={{ fontSize: fs(18) }}>Restaurar uma cópia</H1>
      <P style={{ fontSize: fs(13), color: colors.muted }}>Trocou de celular? Cole aqui o código que você guardou (começa por TL1).</P>
      <TextInput value={code} onChangeText={setCode} placeholder="TL1…" placeholderTextColor={colors.muted} autoCapitalize="none" autoCorrect={false} multiline numberOfLines={3} style={[s.inputText, { maxHeight: 120 }]} />
      {note && <P style={{ color: note[0] ? colors.olive : colors.crimson, fontFamily: fonts.sansBold }}>{note[1]}</P>}
      <Btn kind="gold" title="Restaurar" disabled={!code.trim()} onPress={restore} />
      <Btn kind="ghost" title="Trancar área dos pais" onPress={() => setUnlocked(false)} />
      <Card style={{ gap: 6 }}>
        <Text style={s.name}>Sobre o True Lingo {VERSION}</Text>
        <P style={{ fontSize: fs(13) }}>130 níveis e 1.300 lições de inglês dos Estados Unidos para quem fala português, com vozes gravadas que funcionam sem internet.</P>
        <P style={{ fontSize: fs(13), color: colors.muted }}>As vozes em inglês são sintéticas, geradas com o modelo Kokoro-82M (licença Apache 2.0). Fontes Inter e Merriweather (licença SIL OFL). A Bíblia Sagrada e os clássicos da Biblioteca vêm de textos em domínio público; as traduções para o português são próprias.</P>
        <P style={{ fontSize: fs(13), color: colors.muted }}>Para avaliar a pronúncia, o app usa o reconhecimento de voz do próprio celular.</P>
      </Card>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  pad: { padding: space.md, gap: space.md, paddingBottom: 60 },
  name: { fontFamily: fonts.serif, fontSize: fs(16), color: colors.navy },
  input: { fontFamily: fonts.sansBold, fontSize: fs(28), letterSpacing: 12, textAlign: 'center', borderWidth: 1.5, borderColor: colors.line, borderRadius: radius.md, padding: space.md, backgroundColor: colors.card },
  label: { fontFamily: fonts.sansBold, fontSize: fs(13), color: colors.navy, marginTop: 4 },
  remove: { alignSelf: 'center', paddingVertical: 10, paddingHorizontal: space.md },
  removeT: { fontFamily: fonts.sansBold, fontSize: fs(13), color: colors.crimson },
  warn: { gap: space.sm, padding: space.md, borderRadius: radius.md, borderWidth: 2, borderColor: colors.crimson, backgroundColor: '#FDF1F2' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  goal: { flex: 1, paddingVertical: 10, borderRadius: radius.md, borderWidth: 2, borderBottomWidth: 4, borderColor: colors.line, alignItems: 'center', backgroundColor: '#fff' },
  goalOn: { backgroundColor: colors.cobalt, borderColor: colors.cobalt },
  goalT: { fontFamily: fonts.sansBold, fontSize: fs(16), color: colors.navy },
  inputText: { fontFamily: fonts.sans, fontSize: fs(16), borderWidth: 1.5, borderColor: colors.line, borderRadius: radius.md, padding: space.md, backgroundColor: colors.card },
});
