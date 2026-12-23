import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../components/Text';
import { colors, fonts, fs, radius, space } from '../theme';
import { Btn, H1, P, TopBar } from '../components/ui';
import Bento from '../components/Bento';
import Confetti from '../art/Confetti';
import { useStore } from '../store';
import { flashDeck } from '../engine/exercises';
import { completeLesson } from '../engine/progress';
import { bump } from '../engine/game';
import { review } from '../engine/srs';
import { mulberry32 } from '../engine/rng';
import { preload, say, stopSpeaking } from '../engine/audio';
import { fx } from '../engine/fx';

const TOTAL = 60; const PENALTY = 3;

/** Desafio Relâmpago: 60 segundos para acertar o máximo de blocos já estudados. Cada erro custa 3 segundos. */
export default function Flash({ onExit }: { onExit: () => void }) {
  const { profile, updateProfile } = useStore();
  const deck = useMemo(() => flashDeck(profile, mulberry32(Date.now() & 0xffffff)), []);
  const [phase, setPhase] = useState<'intro' | 'run' | 'end'>('intro');
  const [i, setI] = useState(0);
  const [hits, setHits] = useState(0);
  const [miss, setMiss] = useState(0);
  const [combo, setCombo] = useState(0);
  const [left, setLeft] = useState(TOTAL);
  const [pick, setPick] = useState<string | null>(null);
  const end = useRef(0);
  const record = useRef(profile.best?.flash ?? 0).current;
  const score = useRef({ hits: 0, miss: 0 });
  useEffect(() => { preload(...deck.map((d) => d.key)); return () => stopSpeaking(); }, []);

  useEffect(() => {
    if (phase !== 'run') return;
    const t = setInterval(() => {
      const s = Math.max(0, (end.current - Date.now()) / 1000);
      setLeft(s);
      if (s > 0) return;
      clearInterval(t); setPhase('end'); fx('level');
      const { hits: h, miss: m } = score.current;
      updateProfile((p0) => {
        const p = completeLesson(p0, { type: 'flash', errors: Math.min(9, m), bonusTalents: Math.floor(h / 2) }).p;
        return { ...p, best: { ...(p.best ?? { flash: 0, ear: 0 }), flash: Math.max(p.best?.flash ?? 0, h) } };
      });
    }, 100);
    return () => clearInterval(t);
  }, [phase]);

  const start = () => { end.current = Date.now() + TOTAL * 1000; setPhase('run'); if (deck[0]?.toPt) say(deck[0].en, deck[0].voice); };
  const answer = (o: string) => {
    const q = deck[i]; const ok = o === q.answer;
    setPick(o);
    updateProfile((p) => { const c = { ...p, srs: { ...p.srs, [q.key]: review(p.srs[q.key], ok) } }; return ok ? bump(c, 'flashHits') : c; });
    if (ok) { score.current.hits++; setHits((n) => n + 1); setCombo((n) => n + 1); if (!q.toPt) say(q.en, q.voice); fx((combo + 1) % 5 === 0 ? 'combo' : 'ok'); }
    else { score.current.miss++; setMiss((n) => n + 1); setCombo(0); end.current -= PENALTY * 1000; fx('bad'); }
    setTimeout(() => { setPick(null); setI((n) => { const k = (n + 1) % deck.length; if (deck[k].toPt) say(deck[k].en, deck[k].voice); return k; }); }, ok ? 260 : 800);
  };

  if (phase === 'intro') {
    return (
      <View style={s.center}>
        <Bento mood="alerta" size={150} />
        <H1 style={{ textAlign: 'center' }}>⚡ Desafio Relâmpago</H1>
        <P style={{ textAlign: 'center' }}>Você tem 60 segundos. Escolha a tradução certa o mais rápido que puder. Cada erro custa 3 segundos.</P>
        <P style={{ textAlign: 'center', color: colors.gold, fontFamily: fonts.sansBold }}>Seu recorde: {record}</P>
        <View style={{ alignSelf: 'stretch', gap: space.sm }}><Btn kind="gold" title="Valendo!" onPress={start} /><Btn kind="ghost" title="Voltar" onPress={onExit} /></View>
      </View>
    );
  }
  if (phase === 'end') {
    const best = hits > record;
    return (
      <View style={{ flex: 1 }}>
        <View style={s.center}>
          <Bento mood={best || hits >= 15 ? 'celebracao' : 'incentivador'} size={150} />
          <Text style={s.score}>{hits}</Text>
          <H1 style={{ textAlign: 'center' }}>{best ? '🏆 Novo recorde!' : hits >= 15 ? 'Que rapidez!' : 'Boa largada!'}</H1>
          <P style={{ textAlign: 'center' }}>{hits} acerto{hits === 1 ? '' : 's'} e {miss} erro{miss === 1 ? '' : 's'} em 60 segundos.{'\n'}Recorde: {Math.max(record, hits)}</P>
          <View style={{ alignSelf: 'stretch' }}><Btn title="Continuar" onPress={onExit} /></View>
        </View>
        {best && <Confetti />}
      </View>
    );
  }
  const q = deck[i];
  return (
    <View style={{ flex: 1 }}>
      <TopBar onExit={onExit} title={`⚡ ${hits}`} right={<Text style={[s.time, left < 10 && { color: colors.crimson }]}>{Math.ceil(left)} s</Text>} />
      <View style={s.track}><View style={[s.fill, { width: `${(left / TOTAL) * 100}%`, backgroundColor: left < 10 ? colors.crimson : colors.gold }]} /></View>
      <View style={s.play}>
        <Text style={s.combo}>{combo >= 3 ? `🔥 ${combo} seguidas` : ' '}</Text>
        <View style={s.card}><Text style={s.dir}>{q.toPt ? 'EM PORTUGUÊS' : 'EM INGLÊS'}</Text><Text style={s.q} adjustsFontSizeToFit numberOfLines={3}>{q.toPt ? q.en : q.pt}</Text></View>
        <View style={{ gap: 12 }}>
          {q.options.map((o) => {
            const good = pick !== null && o === q.answer; const bad = pick === o && o !== q.answer;
            return (
              <Pressable key={o} disabled={pick !== null} onPress={() => answer(o)} accessibilityRole="button"
                style={[s.opt, good && { borderColor: colors.olive, backgroundColor: colors.oliveSoft }, bad && { borderColor: colors.crimson, backgroundColor: colors.crimsonSoft }]}>
                <Text style={[s.optT, good && { color: colors.olive }, bad && { color: colors.crimson }]}>{o}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.lg, gap: space.md },
  score: { fontFamily: fonts.serif, fontSize: 72, lineHeight: 84, color: colors.gold },
  time: { fontFamily: fonts.sansBold, fontSize: fs(20), color: colors.navy },
  track: { height: 14, marginHorizontal: space.md, borderRadius: 7, backgroundColor: colors.line, overflow: 'hidden' },
  fill: { height: 14, borderRadius: 7 },
  play: { flex: 1, padding: space.md, gap: space.md, justifyContent: 'center', paddingBottom: 56 },
  combo: { fontFamily: fonts.sansBold, fontSize: fs(15), color: colors.gold, textAlign: 'center' },
  card: { backgroundColor: colors.navy, borderRadius: 24, minHeight: 150, alignItems: 'center', justifyContent: 'center', padding: space.lg, gap: 8, borderBottomWidth: 6, borderBottomColor: '#0F2142' },
  dir: { fontFamily: fonts.sansBold, fontSize: fs(11), color: colors.gold, letterSpacing: 1.4 },
  q: { fontFamily: fonts.sansBold, fontSize: fs(23), color: '#fff', textAlign: 'center' },
  opt: { padding: 18, borderRadius: radius.lg, borderWidth: 2, borderBottomWidth: 5, borderColor: colors.line, backgroundColor: '#fff' },
  optT: { fontFamily: fonts.sansBold, fontSize: fs(17), color: colors.ink, textAlign: 'center' },
});
