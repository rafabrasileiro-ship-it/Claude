import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../components/Text';
import { colors, fonts, fs, radius, space } from '../theme';
import { Btn, Card, Center, H1, P, ProgressBar } from '../components/ui';
import Bento from '../components/Bento';
import { useLeave } from '../components/Leave';
import Confetti from '../art/Confetti';
import { useStore } from '../store';
import { earRounds } from '../engine/exercises';
import { completeLesson } from '../engine/progress';
import { bump } from '../engine/game';
import { mulberry32 } from '../engine/rng';
import { preload, say, stopSpeaking } from '../engine/audio';
import { fx } from '../engine/fx';

/** Ouvido Afiado: duas palavras quase iguais; o aluno diz qual ouviu. Treina os sons que o brasileiro confunde. */
export default function Ear({ onExit }: { onExit: () => void }) {
  const { profile, updateProfile } = useStore();
  const [only, setOnly] = useState<string | undefined>();
  const [run, setRun] = useState(0);
  const rounds = useMemo(() => earRounds(mulberry32((Date.now() + run * 7919) & 0xffffff), 12, only), [run]);
  const [i, setI] = useState(-1);
  const [pick, setPick] = useState<string | null>(null);
  const [wrong, setWrong] = useState<string[]>([]);
  const [hits, setHits] = useState(0);
  const record = profile.best?.ear ?? 0;
  useEffect(() => { preload('ear'); return () => stopSpeaking(); }, []);
  const r = rounds[Math.max(0, Math.min(i, rounds.length - 1))];
  useEffect(() => { if (i < 0 || i >= rounds.length) return; const t = setTimeout(() => say(r.heard, r.voice), 350); return () => clearTimeout(t); }, [i, run]);
  const rest = rounds.length - i;
  const { leave, sheet } = useLeave(i > 0 && rest > 0 ? `${rest > 1 ? `Faltam ${rest} palavras` : 'Falta só 1 palavra'}. Se sair agora, este treino recomeça do início.` : null, 'Continuar o treino', onExit);

  if (i < 0) {
    return (
      <Center>
        <Bento mood="pensativo" size={150} />
        <H1 style={{ textAlign: 'center' }}>👂 Ouvido Afiado</H1>
        <P style={{ textAlign: 'center' }}>“Ship” ou “sheep”? “Three” ou “tree”? Ouça e diga qual palavra foi dita. São os sons que mais confundem o ouvido brasileiro.</P>
        <P style={{ textAlign: 'center', color: colors.gold, fontFamily: fonts.sansBold }}>Seu recorde: {record}/12</P>
        <View style={{ alignSelf: 'stretch', gap: space.sm }}><Btn kind="gold" title="Começar" onPress={() => setI(0)} /><Btn kind="ghost" title="Voltar" onPress={onExit} /></View>
      </Center>
    );
  }
  if (i >= rounds.length) {
    const count = wrong.reduce<Record<string, number>>((m, g) => ({ ...m, [g]: (m[g] ?? 0) + 1 }), {});
    const worst = Object.entries(count).sort((a, b) => b[1] - a[1])[0]?.[0];
    const g = rounds.find((x) => x.group.id === worst)?.group;
    return (
      <View style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={[s.pad, { alignItems: 'stretch' }]}>
          <View style={{ alignItems: 'center' }}><Bento mood={hits >= 10 ? 'celebracao' : 'incentivador'} size={150} /></View>
          <Text style={s.score}>{hits}/{rounds.length}</Text>
          <H1 style={{ textAlign: 'center' }}>{hits >= 11 ? 'Ouvido de maestro!' : hits >= 8 ? 'Ouvido cada vez mais afiado!' : 'O ouvido se treina, um som por vez.'}</H1>
          {g && <Card style={{ backgroundColor: colors.goldSoft, gap: 8 }}><Text style={s.kicker}>SOM PARA TREINAR · {g.title}</Text><P>{g.tip}</P>
            <Btn kind="gold" title="Treinar só este som" onPress={() => { setOnly(g.id); setWrong([]); setHits(0); setPick(null); setRun(run + 1); setI(0); }} /></Card>}
          <Btn title="Continuar" onPress={onExit} />
        </ScrollView>
        {hits >= 11 && <Confetti />}
      </View>
    );
  }

  const answer = (w: string) => {
    if (pick) return;
    const ok = w === r.heard; setPick(w); fx(ok ? 'ok' : 'bad');
    if (ok) { setHits((n) => n + 1); updateProfile((p) => bump(p, 'earHits')); } else setWrong((x) => [...x, r.group.id]);
  };
  const next = () => {
    setPick(null);
    if (i + 1 >= rounds.length) {
      fx('level');
      updateProfile((p0) => {
        const p = completeLesson(p0, { type: 'ear', errors: rounds.length - hits, bonusTalents: Math.floor(hits / 3) }).p;
        return { ...p, best: { ...(p.best ?? { flash: 0, ear: 0 }), ear: Math.max(p.best?.ear ?? 0, only ? 0 : hits) } };
      });
    }
    setI(i + 1);
  };
  const ok = pick === r.heard;
  return (
    <View style={{ flex: 1 }}>
      <View style={s.top}>
        <Pressable onPress={leave} hitSlop={12} accessibilityRole="button" accessibilityLabel="Sair"><Text style={{ fontSize: fs(24), color: colors.muted }}>✕</Text></Pressable>
        <View style={{ flex: 1 }}><ProgressBar value={i / rounds.length} color={colors.gold} /></View>
        <Text style={s.count}>👂 {hits}</Text>
      </View>
      <ScrollView contentContainerStyle={s.pad}>
        <Text style={s.kicker}>{r.group.title.toUpperCase()}</Text>
        <Text style={s.prompt}>Qual palavra você ouviu?</Text>
        <View style={{ flexDirection: 'row', gap: space.md, justifyContent: 'center' }}>
          <Pressable onPress={() => say(r.heard, r.voice)} style={s.speaker} accessibilityRole="button" accessibilityLabel="Ouvir"><Text style={{ fontSize: fs(38) }}>🔊</Text></Pressable>
          <Pressable onPress={() => say(r.heard, r.voice, true)} style={[s.speaker, { backgroundColor: colors.goldSoft, borderColor: colors.gold }]} accessibilityRole="button" accessibilityLabel="Ouvir devagar"><Text style={{ fontSize: fs(38) }}>🐢</Text></Pressable>
        </View>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          {[r.a, r.b].map(([en, pt]) => {
            const good = pick !== null && en === r.heard; const bad = pick === en && en !== r.heard;
            return (
              <Pressable key={en} onPress={() => (pick ? say(en, r.voice) : answer(en))} accessibilityRole="button"
                style={[s.word, good && { borderColor: colors.olive, backgroundColor: colors.oliveSoft }, bad && { borderColor: colors.crimson, backgroundColor: colors.crimsonSoft }]}>
                <Text style={[s.en, good && { color: colors.olive }, bad && { color: colors.crimson }]} adjustsFontSizeToFit numberOfLines={1}>{en}</Text>
                <Text style={s.pt} adjustsFontSizeToFit numberOfLines={2}>{pt}</Text>
                {pick !== null && <Text style={{ fontSize: fs(16) }}>🔊</Text>}
              </Pressable>
            );
          })}
        </View>
        {pick !== null && <Card style={{ backgroundColor: ok ? colors.oliveSoft : colors.goldSoft, gap: 4 }}>
          <Text style={[s.verdict, { color: ok ? colors.olive : colors.crimson }]}>{ok ? '✔ Isso mesmo!' : `🧭 Era “${r.heard}”.`}</Text>
          <P>{r.group.tip}</P><P style={{ color: colors.muted, fontSize: fs(13) }}>Toque nas duas palavras para comparar os sons.</P>
        </Card>}
      </ScrollView>
      <View style={s.bar}><Btn kind={pick && ok ? 'success' : 'primary'} title="Continuar" disabled={pick === null} onPress={next} /></View>
      {sheet}
    </View>
  );
}

const s = StyleSheet.create({
  pad: { padding: space.md, gap: 20 },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md },
  count: { fontFamily: fonts.sansBold, fontSize: fs(16), color: colors.navy },
  kicker: { fontFamily: fonts.sansBold, fontSize: fs(12), color: colors.gold, letterSpacing: 1 },
  prompt: { fontFamily: fonts.sansBold, fontSize: fs(19), color: colors.navy, marginTop: -10 },
  speaker: { width: 116, height: 104, borderRadius: 24, backgroundColor: colors.navySoft, borderWidth: 2, borderColor: colors.navy, borderBottomWidth: 6, alignItems: 'center', justifyContent: 'center' },
  word: { flex: 1, minHeight: 120, borderRadius: radius.lg, borderWidth: 2, borderBottomWidth: 6, borderColor: colors.line, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', padding: 10, gap: 4 },
  en: { fontFamily: fonts.sansBold, fontSize: fs(23), color: colors.navy },
  pt: { fontFamily: fonts.sans, fontSize: fs(14), color: colors.muted, textAlign: 'center' },
  verdict: { fontFamily: fonts.serif, fontSize: fs(17) },
  score: { fontFamily: fonts.serif, fontSize: 60, lineHeight: 72, color: colors.gold, textAlign: 'center' },
  bar: { padding: space.md, paddingBottom: space.lg + 16, borderTopWidth: 2, borderTopColor: colors.line },
});
