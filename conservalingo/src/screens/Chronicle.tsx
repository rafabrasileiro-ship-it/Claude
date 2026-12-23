import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../components/Text';
import { colors, fonts, radius, space, fs } from '../theme';
import { Btn, Card, H1, P, ProgressBar } from '../components/ui';
import { Bubbles, speakerOf, useDialogue, useFollow } from '../components/Dialogue';
import { SlowToggle } from '../components/SlowToggle';
import { useLeave } from '../components/Leave';
import Bento from '../components/Bento';
import Portrait from '../art/Portrait';
import Stage from '../art/Stage';
import Confetti from '../art/Confetti';
import { chroniclePlaces, type SceneId } from '../art/place';
import { useStore } from '../store';
import { levelContent, people, wisdom } from '../engine/content';
import { lessonId, levelDef } from '../engine/levels';
import { completeLesson, type LessonResult } from '../engine/progress';
import { dayKey, hash } from '../engine/game';
import { fx } from '../engine/fx';
import { hasClip, preload, say } from '../engine/audio';
import { identityLine, seedOf } from '../engine/pnl';
import { mulberry32, shuffle } from '../engine/rng';
import type { ChronicleData } from '../types';

const KIND = { deduce: '🔎 Deduza o desfecho', moral: '⚖️ Escolha a atitude certa', complete: '✍️ Complete a fala' } as const;
type Seg = ChronicleData['segments'][number];

/** Uma cena da crônica: palco ilustrado, falas que aparecem palavra por palavra e, no fim, o ponto de parada. */
function ScenePage({ seg, scene, slow, answered, seed, outfit, onAnswer, footer }: {
  seg: Seg; scene: SceneId; slow: boolean; answered: string | null; seed: number; outfit?: string; onAnswer: (ok: boolean, pick: string) => void; footer: React.ReactNode;
}) {
  const [heard, setHeard] = useState(false);
  const follow = useFollow(12); const { scroll } = follow;
  const pop = useRef(new Animated.Value(0)).current;
  const reveal = () => { setHeard(true); Animated.spring(pop, { toValue: 1, useNativeDriver: true, speed: 14, bounciness: 6 }).start(); setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 180); };
  const { play, stop, playLine, playAll } = useDialogue(seg.lines, slow, follow.focus, () => { if (!heard) reveal(); });
  useEffect(() => { const t = setTimeout(playAll, 450); return () => clearTimeout(t); }, []);
  const st = seg.stop;
  const options = useMemo(() => shuffle(st.options, mulberry32(seed)), [seed]);
  const right = answered === st.answer;
  const mood = answered === null ? undefined : right ? 'happy' as const : 'sad' as const;
  const cast = seg.lines.map((l) => l.who);
  return (
    <View style={{ flex: 1 }}>
      <View style={{ paddingHorizontal: space.md, paddingTop: 4 }}>
        <Stage scene={scene} cast={cast} speaking={speakerOf(seg.lines, play)} outfit={outfit} moods={mood && Object.fromEntries(cast.map((c) => [c, mood]))} ratio={1.95} />
      </View>
      <ScrollView ref={scroll} contentContainerStyle={s.pad}>
        <Bubbles lines={seg.lines} play={play} onTap={(i) => playLine(i, false)} onLayoutLine={follow.layout} />
        {!heard ? <Btn kind="ghost" title="Pular para a pergunta" onPress={() => { stop(); reveal(); }} />
          : play ? <Btn kind="ghost" title="⏹ Parar" onPress={stop} /> : <Btn kind="ghost" title="🔁 Ouvir a cena de novo" onPress={playAll} />}
        {heard && (
          <Animated.View style={{ opacity: pop, transform: [{ translateY: pop.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) }] }}>
            <Card style={{ gap: 10, borderColor: colors.gold, borderWidth: 2 }}>
              <Text style={s.kicker}>{KIND[st.kind]}</Text>
              <Text style={s.q}>{st.q}</Text>
              {options.map((o) => {
                const picked = answered === o; const show = answered !== null;
                const good = show && o === st.answer; const bad = show && picked && !good;
                return (
                  <Pressable key={o} disabled={show} onPress={() => { stop(); onAnswer(o === st.answer, o); if (st.lang !== 'pt' && hasClip(o)) say(o); setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 150); }}
                    accessibilityRole="button" style={[s.opt, good && { borderColor: colors.olive, backgroundColor: colors.oliveSoft }, bad && { borderColor: colors.crimson, backgroundColor: colors.crimsonSoft }]}>
                    <Text style={[s.optT, good && { color: colors.olive }, bad && { color: colors.crimson }]}>{o}</Text>
                  </Pressable>
                );
              })}
              {answered !== null && <P style={{ color: right ? colors.olive : colors.crimson }}>{right ? '✔ Muito bem! ' : '🧭 Ajuste de Rota. '}{st.why}</P>}
            </Card>
          </Animated.View>
        )}
        {answered !== null && footer}
      </ScrollView>
    </View>
  );
}

/** Lição 8 de cada nível: Crônica Interativa em 4 cenas, cada uma com o seu ponto de parada. */
export default function ChronicleScreen({ levelId, onExit }: { levelId: string; onExit: () => void }) {
  const lv = levelContent(levelId)!;
  const c = lv.chronicle;
  const def = levelDef(levelId)!;
  const id = lessonId(levelId, 8);
  const { profile, updateProfile } = useStore();
  const [seg, setSeg] = useState(-1); // -1 = abertura
  const [answers, setAnswers] = useState<(string | null)[]>(c.segments.map(() => null));
  const [errors, setErrors] = useState(0);
  const [slow, setSlow] = useState(false);
  const [result, setResult] = useState<LessonResult | null>(null);
  const baseSeed = useMemo(() => Date.now() & 0xffff, []);
  useEffect(() => { preload(levelId); }, []);
  const scenes = useMemo(() => chroniclePlaces(def.n, c), []);

  const rest = c.segments.length - seg - (answers[seg] ? 1 : 0);
  const { leave, sheet } = useLeave(!result && (seg > 0 || !!answers[0]) ? `${rest > 1 ? `Faltam ${rest} cenas` : rest === 1 ? 'Falta só 1 cena' : 'Falta só tocar em “Concluir a crônica”'}. Se sair agora, a crônica recomeça do início.` : null,
    'Continuar a crônica', onExit);

  const finish = () => {
    fx('level');
    const wid = wisdom[(hash(id + dayKey()) >>> 0) % wisdom.length].id;
    const opts = { lessonId: id, type: 'cronica' as const, errors, wisdomId: wid };
    setResult(completeLesson(profile, opts).r);
    updateProfile((p0) => completeLesson(p0, opts).p);
  };

  if (result) {
    return (
      <View style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={s.pad}>
          <Stage scene={scenes[scenes.length - 1]} cast={c.cast} outfit={profile.outfit} moods={Object.fromEntries(c.cast.map((x) => [x, 'happy' as const]))} />
          <H1 style={{ textAlign: 'center' }}>{c.icon} Crônica concluída!</H1>
          <Card style={{ alignItems: 'center', gap: 4 }}>
            <Text style={{ fontSize: fs(26) }}>{'⭐'.repeat(result.stars)}</Text>
            <P>🪙 +{result.talents} · 🎖️ +{result.xp} XP{errors ? ` · ${errors} ajuste${errors === 1 ? '' : 's'} de rota` : ''}</P>
          </Card>
          <Card style={{ backgroundColor: colors.goldSoft, gap: space.sm }}>
            <Text style={s.kicker}>QUEM VOCÊ ESTÁ SE TORNANDO</Text>
            <P style={{ fontFamily: fonts.serif, color: colors.navy }}>{identityLine(seedOf(id + profile.xp))}</P>
            {profile.anchor ? <P>⚓ Sua âncora: <Text style={{ fontFamily: fonts.sansBold }}>{profile.anchor}</Text></P> : null}
          </Card>
          <Btn title="Continuar" onPress={onExit} />
        </ScrollView>
        <Confetti />
      </View>
    );
  }

  if (seg < 0) {
    return (
      <ScrollView contentContainerStyle={[s.pad, { paddingTop: space.lg }]}>
        <Text style={s.kickerC}>NÍVEL {def.n} · LIÇÃO 8 · 📜 CRÔNICA</Text>
        <Stage scene={scenes[0]} cast={c.cast} outfit={profile.outfit} />
        <H1 style={{ textAlign: 'center' }}>{c.icon} {c.title}</H1>
        <P style={{ textAlign: 'center' }}>{c.intro}</P>
        <View style={s.cast}>
          {c.cast.map((x) => <View key={x} style={s.castChip}><Portrait who={x} size={34} live={false} /><Text style={s.castT}>{people[x]?.name}</Text></View>)}
        </View>
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: colors.goldSoft }}>
          <Bento mood="saudacao" size={76} />
          <P style={{ flex: 1, color: colors.navy }}>{lv.lessons[7]?.intro}</P>
        </Card>
        <Btn title="Começar a crônica" onPress={() => setSeg(0)} />
        <Btn kind="ghost" title="Voltar" onPress={onExit} />
      </ScrollView>
    );
  }

  const last = seg === c.segments.length - 1;
  return (
    <View style={{ flex: 1 }}>
      <View style={s.top}>
        <Pressable onPress={leave} hitSlop={12} accessibilityRole="button" accessibilityLabel="Sair da crônica"><Text style={{ fontSize: fs(24), color: colors.muted }}>✕</Text></Pressable>
        <View style={{ flex: 1 }}><ProgressBar value={(seg + (answers[seg] !== null ? 1 : 0)) / c.segments.length} color={colors.gold} /></View>
        <SlowToggle on={slow} onPress={() => setSlow((v) => !v)} />
      </View>
      <ScenePage key={seg} seg={c.segments[seg]} scene={scenes[seg]} slow={slow} answered={answers[seg]} seed={baseSeed + seg} outfit={profile.outfit}
        onAnswer={(ok, pick) => { setAnswers((a) => a.map((x, k) => (k === seg ? pick : x))); fx(ok ? 'ok' : 'bad'); if (!ok) setErrors((e) => e + 1); }}
        footer={last ? <Btn kind="success" title="Concluir a crônica" onPress={finish} /> : <Btn title="Próxima cena" onPress={() => setSeg(seg + 1)} />} />
      {sheet}
    </View>
  );
}

const s = StyleSheet.create({
  pad: { padding: space.md, gap: space.md, paddingBottom: 70 },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.md, paddingVertical: 10 },
  kicker: { fontFamily: fonts.sansBold, fontSize: fs(12), color: colors.muted, letterSpacing: 0.6 },
  kickerC: { fontFamily: fonts.sansBold, fontSize: fs(12), color: colors.muted, letterSpacing: 1.2, textAlign: 'center' },
  q: { fontFamily: fonts.sansBold, fontSize: fs(17), color: colors.navy },
  opt: { padding: 14, borderRadius: radius.lg, borderWidth: 2, borderBottomWidth: 4, borderColor: colors.line, backgroundColor: '#fff' },
  optT: { fontFamily: fonts.sansMedium, fontSize: fs(16), color: colors.ink },
  cast: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  castChip: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.navySoft, borderRadius: 20, paddingRight: 12 },
  castT: { fontFamily: fonts.sansBold, fontSize: fs(13), color: colors.navy },
});
