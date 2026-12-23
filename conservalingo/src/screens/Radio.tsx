import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors, fonts, fs, space } from '../theme';
import { Btn, Card, H1, P, ProgressBar, TopBar } from '../components/ui';
import { Bubbles, speakerOf, useDialogue } from '../components/Dialogue';
import { SlowToggle } from '../components/SlowToggle';
import ExerciseView from '../components/ExerciseView';
import Bento from '../components/Bento';
import Stage from '../art/Stage';
import Confetti from '../art/Confetti';
import { sceneFor } from '../art/place';
import { avatarOf } from '../art/looks';
import { useStore } from '../store';
import { radio } from '../engine/content';
import { completeLesson, type LessonResult } from '../engine/progress';
import { stars } from '../engine/game';
import { mulberry32, shuffle } from '../engine/rng';
import { preload } from '../engine/audio';
import { fx } from '../engine/fx';
import type { Exercise } from '../types';

/** Rádio True Lingo: um programa de ~1 minuto. Ouve-se sem texto (ou com texto, se quiser) e respondem-se 3 perguntas. */
export default function Radio({ id, onExit }: { id: string; onExit: () => void }) {
  const ep = radio.find((e) => e.id === id)!;
  const { profile, updateProfile } = useStore();
  const [phase, setPhase] = useState<'play' | 'quiz' | 'end'>('play');
  const [text, setText] = useState(false);
  const [slow, setSlow] = useState(false);
  const [heard, setHeard] = useState(false);
  const [i, setI] = useState(0);
  const errors = useRef(0);
  const [result, setResult] = useState<LessonResult | null>(null);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const ys = useRef<number[]>([]);
  useEffect(() => { preload(id); }, [id]);
  const { play, stop, playLine, playAll } = useDialogue(ep.lines, slow, (n) => { if (text) scroll.current?.scrollTo({ y: Math.max(0, (ys.current[n] ?? 0) - 60), animated: true }); }, () => setHeard(true));
  const scene = useMemo(() => sceneFor(ep.lines.map((l) => l.en).join(' '), '', ep.intro), [id]);
  const quiz = useMemo<Exercise[]>(() => {
    const rnd = mulberry32(Date.now() & 0xffffff);
    return ep.questions.map((q, k) => ({ id: `${id}-q${k}`, kind: 'choose', prompt: 'O que você entendeu?', question: q.q, options: shuffle(q.options, rnd), answer: q.answer }));
  }, [id]);

  const answer = (ok: boolean) => {
    if (!ok) errors.current++;
    if (i + 1 < quiz.length) { setI(i + 1); return; }
    const opts = { type: 'radio' as const, errors: errors.current };
    setResult(completeLesson(profile, opts).r);
    updateProfile((p0) => { const p = completeLesson(p0, opts).p; return { ...p, radio: { ...p.radio, [id]: Math.max(p.radio?.[id] ?? 0, stars(errors.current)) } }; });
    fx('level'); setPhase('end');
  };

  if (phase === 'end' && result) {
    return (
      <View style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={s.pad}>
          <View style={{ alignItems: 'center' }}><Bento mood={errors.current === 0 ? 'celebracao' : 'orgulhoso'} size={150} /></View>
          <H1 style={{ textAlign: 'center' }}>{errors.current === 0 ? 'Ouvinte de primeira!' : 'Programa concluído!'}</H1>
          <Card style={{ alignItems: 'center', gap: 4 }}><Text style={{ fontSize: fs(26) }}>{'⭐'.repeat(result.stars)}</Text><P>🪙 +{result.talents} · 🎖️ +{result.xp} XP</P></Card>
          <P style={{ textAlign: 'center', color: colors.muted }}>Quer fixar? Ouça de novo com o texto aberto e repita as falas junto com os personagens.</P>
          <Btn title="Continuar" onPress={onExit} />
          <Btn kind="ghost" title="Ouvir com o texto" onPress={() => { setText(true); setPhase('play'); setI(0); errors.current = 0; }} />
        </ScrollView>
        {errors.current === 0 && <Confetti />}
      </View>
    );
  }
  if (phase === 'quiz') {
    return (
      <View style={{ flex: 1 }}>
        <TopBar onExit={onExit} title={ep.title} right={<View style={{ width: 90 }}><ProgressBar value={i / quiz.length} color={colors.gold} /></View>} />
        <ExerciseView key={quiz[i].id} ex={quiz[i]} onDone={answer} me={avatarOf(profile)} shields={false} />
      </View>
    );
  }
  const who = speakerOf(ep.lines, play);
  return (
    <View style={{ flex: 1 }}>
      <TopBar onExit={() => { stop(); onExit(); }} title={ep.title} right={<SlowToggle on={slow} onPress={() => setSlow((v) => !v)} />} />
      <View style={{ paddingHorizontal: space.md }}>
        <Stage scene={scene} cast={ep.lines.map((l) => l.who)} speaking={who} outfit={profile.outfit} caption={play ? '● AO VIVO' : `${ep.icon} RÁDIO TRUE LINGO`} ratio={text ? 1.95 : 1.5} />
      </View>
      <View style={s.dots}>{ep.lines.map((_, k) => <View key={k} style={[s.dot, (play?.seq ? k <= play.line : heard) && { backgroundColor: colors.gold }]} />)}</View>
      <ScrollView ref={scroll} contentContainerStyle={s.pad}>
        {text
          ? <Bubbles lines={ep.lines} play={play} onTap={(n) => playLine(n, false)} onLayoutLine={(n, y) => { ys.current[n] = y; }} />
          : <P style={{ textAlign: 'center' }}>{ep.intro}</P>}
        <Pressable onPress={() => setText((v) => !v)} style={s.toggle} accessibilityRole="switch" accessibilityState={{ checked: text }}>
          <Text style={s.toggleT}>{text ? '🙈 Esconder o texto' : '👀 Acompanhar com o texto'}</Text>
        </Pressable>
      </ScrollView>
      <View style={s.foot}>
        <View style={{ flex: 1 }}>{play ? <Btn kind="ghost" title="⏹ Parar" onPress={stop} /> : <Btn kind={heard ? 'ghost' : 'gold'} title={heard ? '🔁 De novo' : '▶ Ouvir'} onPress={playAll} />}</View>
        <View style={{ flex: 1 }}><Btn title="Responder" disabled={!heard} onPress={() => { stop(); setPhase('quiz'); }} /></View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  pad: { padding: space.md, gap: space.md, paddingBottom: 40 },
  dots: { flexDirection: 'row', gap: 6, justifyContent: 'center', paddingTop: 12 },
  dot: { width: 11, height: 11, borderRadius: 6, backgroundColor: colors.line },
  toggle: { alignSelf: 'center', paddingVertical: 8, paddingHorizontal: 16, borderRadius: 18, borderWidth: 2, borderColor: colors.line, backgroundColor: '#fff' },
  toggleT: { fontFamily: fonts.sansBold, fontSize: fs(13), color: colors.navy },
  foot: { flexDirection: 'row', gap: space.sm, padding: space.md, paddingBottom: space.lg + 16, borderTopWidth: 2, borderTopColor: colors.line },
});
