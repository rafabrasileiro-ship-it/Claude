import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Text } from '../components/Text';
import { colors, fixed, fonts, fs, radius, space } from '../theme';
import { Btn, Card, H1, P, ProgressBar, TopBar } from '../components/ui';
import { useDialogue } from '../components/Dialogue';
import { SlowToggle } from '../components/SlowToggle';
import { useSpeaking } from '../components/voice';
import ExerciseView from '../components/ExerciseView';
import Bento from '../components/Bento';
import Portrait from '../art/Portrait';
import Confetti from '../art/Confetti';
import { avatarOf } from '../art/looks';
import { useStore } from '../store';
import { lineText, people, readings } from '../engine/content';
import { completeLesson, type LessonResult } from '../engine/progress';
import { stars } from '../engine/game';
import { mulberry32, shuffle } from '../engine/rng';
import { preload, sayTimed } from '../engine/audio';
import { fx } from '../engine/fx';
import type { Exercise, ReadingText } from '../types';

const CEFR = ['A1', 'A2', 'B1', 'B2', 'C1'];
/** Letra da capa conforme a palavra mais longa do título e a largura livre da capa, para nenhuma palavra quebrar no meio. */
const titleSize = (t: string, room: number) => { const n = Math.max(...t.split(/\s+/).map((w) => w.length)); return Math.min(n >= 10 ? 17 : n >= 8 ? 18 : fixed(15), room / (n * 0.6)); };
const COVERS = [['#1F3F77', '#132A52'], ['#8E2A33', '#611820'], ['#2B6B43', '#184329'], ['#6B4380', '#482A58'], ['#8A5A1C', '#5F3C0E'], ['#1F6B75', '#11464D']];

/** Biblioteca Clássica: textos curtos que atravessaram os séculos, lidos em voz alta por um personagem, frase a frase. */
export default function Reading({ onExit }: { onExit: () => void }) {
  const { profile, updateProfile } = useStore();
  const [openId, setOpenId] = useState<string | null>(null); const room = (useWindowDimensions().width - 60) / 2 - 42;
  const [buy, setBuy] = useState<ReadingText | null>(null);
  useEffect(() => { preload('library'); }, []);
  const open = readings.find((r) => r.id === openId);
  if (open) return <Book key={open.id} r={open} onExit={() => setOpenId(null)} />;

  const free = (r: ReadingText) => r.cost === 0 || profile.unlocked.includes(r.id);
  const read = readings.filter((r) => profile.books?.[r.id]).length;
  const rows: ReadingText[][] = [];
  readings.forEach((r, i) => { if (i % 2) rows[rows.length - 1].push(r); else rows.push([r]); });
  return (
    <View style={{ flex: 1 }}>
      <TopBar title="Biblioteca Clássica" onExit={onExit} right={<Text style={s.coins}>🪙 {profile.talents}</Text>} />
      <ScrollView contentContainerStyle={{ padding: space.md, paddingBottom: 60 }}>
        <P>Textos que atravessaram os séculos, lidos pelos personagens. Toque em qualquer trecho para ouvi-lo e ver a tradução.</P>
        <View style={{ gap: 6, marginTop: space.md, marginBottom: space.md }}>
          <Text style={s.count}>{read} de {readings.length} lidos</Text>
          <ProgressBar value={read / readings.length} color={colors.gold} />
        </View>
        {rows.map((row, k) => (
          <View key={k} style={{ marginBottom: 18 }}>
            <View style={s.row}>
              {row.map((r) => {
                const [bg, edge] = COVERS[readings.indexOf(r) % COVERS.length]; const st = profile.books?.[r.id] ?? 0; const ok = free(r);
                return (
                  <Pressable key={r.id} onPress={() => (ok ? setOpenId(r.id) : setBuy(r))} accessibilityRole="button" accessibilityLabel={`${r.title}, ${r.author}. ${ok ? 'Abrir' : `Custa ${r.cost} talentos`}`} style={{ width: '46.5%' }}>
                    {({ pressed }) => (
                      <View style={[s.cover, { backgroundColor: bg, borderLeftColor: edge }, pressed && { transform: [{ translateY: -4 }] }]}>
                        <View style={s.frame}>
                          <View style={s.coverTop}><Text style={{ fontSize: fs(24) }}>{r.icon}</Text><Text style={s.cefr}>{CEFR[r.level - 1]}</Text></View>
                          <Text style={[s.coverT, { fontSize: titleSize(r.title, room), lineHeight: titleSize(r.title, room) * 1.2 }]} numberOfLines={4}>{r.title}</Text>
                          <Text style={s.coverA} numberOfLines={2}>{r.author}</Text>
                          <Text style={s.coverS}>{st ? '⭐'.repeat(st) : ok ? 'Abrir ›' : `🔒 ${r.cost} 🪙`}</Text>
                        </View>
                      </View>
                    )}
                  </Pressable>
                );
              })}
            </View>
            <View style={s.shelf} /><View style={s.shelfEdge} />
          </View>
        ))}
      </ScrollView>
      {buy && (
        <View style={s.sheet}>
          <Text style={s.sheetT}>{buy.icon} {buy.title}</Text>
          <P>{buy.intro}</P>
          {profile.talents < buy.cost && <P style={{ color: colors.crimson }}>Faltam {buy.cost - profile.talents} talentos. Cada lição rende pelo menos 10.</P>}
          <Btn kind="gold" title={`Abrir por ${buy.cost} 🪙`} disabled={profile.talents < buy.cost}
            onPress={() => { const b = buy; updateProfile((p) => ({ ...p, talents: p.talents - b.cost, unlocked: [...p.unlocked, b.id] })); fx('ok'); setBuy(null); setOpenId(b.id); }} />
          <Btn kind="ghost" title="Agora não" onPress={() => setBuy(null)} />
        </View>
      )}
    </View>
  );
}

function Book({ r, onExit }: { r: ReadingText; onExit: () => void }) {
  const { profile, updateProfile } = useStore();
  const [phase, setPhase] = useState<'read' | 'quiz' | 'end'>('read');
  const [slow, setSlow] = useState(false);
  const [gloss, setGloss] = useState(true);
  const [heard, setHeard] = useState(!!profile.books?.[r.id]);
  const [part, setPart] = useState<{ line: number; pair: number; word: number } | null>(null);
  const [i, setI] = useState(0);
  const errors = useRef(0);
  const [result, setResult] = useState<LessonResult | null>(null);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const ys = useRef<number[]>([]);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const talking = useSpeaking(r.reader);
  const lines = useMemo(() => r.lines.map((l) => ({ who: r.reader, en: lineText(l), pt: l.map((p) => p[1]).join(' ') })), [r]);
  const { play, stop, playLine, playAll } = useDialogue(lines, slow, (n) => scroll.current?.scrollTo({ y: Math.max(0, (ys.current[n] ?? 0) - 90), animated: true }), () => setHeard(true));
  const quiz = useMemo<Exercise[]>(() => {
    const rnd = mulberry32(Date.now() & 0xffffff);
    return r.questions.map((q, k) => ({ id: `${r.id}-q${k}`, kind: 'choose', prompt: 'O que você entendeu?', question: q.q, options: shuffle(q.options, rnd), answer: q.answer }));
  }, [r]);

  /** Toca só o trecho tocado, recortado da leitura inteira: a entonação continua natural. */
  const playPart = (line: number, pair: number, from: number, to: number) => {
    stop();
    setPart({ line, pair, word: from });
    sayTimed(lines[line].en, r.reader, slow, (w) => alive.current && setPart({ line, pair, word: w }), () => alive.current && setPart((p) => (p?.line === line && p.pair === pair ? { ...p, word: -1 } : p)), [from, to]);
  };
  const answer = (ok: boolean) => {
    if (!ok) errors.current++;
    if (i + 1 < quiz.length) { setI(i + 1); return; }
    const opts = { type: 'reading' as const, errors: errors.current };
    setResult(completeLesson(profile, opts).r);
    updateProfile((p0) => { const p = completeLesson(p0, opts).p; return { ...p, books: { ...p.books, [r.id]: Math.max(p.books?.[r.id] ?? 0, stars(errors.current)) } }; });
    fx('level'); setPhase('end');
  };

  if (phase === 'end' && result) {
    const next = readings.find((x) => !profile.books?.[x.id] && x.id !== r.id);
    return (
      <View style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={s.pad}>
          <View style={{ alignItems: 'center' }}><Bento mood={errors.current === 0 ? 'celebracao' : 'orgulhoso'} size={150} /></View>
          <H1 style={{ textAlign: 'center' }}>{errors.current === 0 ? 'Leitura perfeita!' : 'Mais um clássico na estante!'}</H1>
          <Card style={{ alignItems: 'center', gap: 4 }}><Text style={{ fontSize: fs(26) }}>{'⭐'.repeat(result.stars)}</Text><P>🪙 +{result.talents} · 🎖️ +{result.xp} XP</P></Card>
          <P style={{ textAlign: 'center', color: colors.muted }}>{next ? `Próximo da estante: “${next.title}”.` : 'Você leu a estante inteira. Poucos podem dizer isso.'}</P>
          <Btn title="Voltar à estante" onPress={onExit} />
          <Btn kind="ghost" title="Ler de novo" onPress={() => { setPhase('read'); setI(0); errors.current = 0; }} />
        </ScrollView>
        {errors.current === 0 && <Confetti />}
      </View>
    );
  }
  if (phase === 'quiz') {
    return (
      <View style={{ flex: 1 }}>
        <TopBar onExit={onExit} title={r.title} right={<View style={{ width: 90 }}><ProgressBar value={i / quiz.length} color={colors.gold} /></View>} />
        <ExerciseView key={quiz[i].id} ex={quiz[i]} onDone={answer} me={avatarOf(profile)} shields={false} />
      </View>
    );
  }
  return (
    <View style={{ flex: 1 }}>
      <TopBar onExit={() => { stop(); onExit(); }} title={r.title} right={<SlowToggle on={slow} onPress={() => setSlow((v) => !v)} />} />
      <View style={s.reader}>
        <Portrait who={r.reader} size={62} talking={talking} ring={talking ? colors.gold : '#fff'} />
        <View style={{ flex: 1 }}><Text style={s.author} numberOfLines={2}>{r.author}</Text><Text style={s.by}>Lido por {people[r.reader].name}</Text></View>
        <Pressable onPress={() => setGloss((v) => !v)} style={[s.toggle, gloss && s.toggleOn]} accessibilityRole="switch" accessibilityState={{ checked: gloss }} accessibilityLabel="Mostrar tradução"><Text style={s.toggleT}>PT</Text></Pressable>
      </View>
      <ScrollView ref={scroll} contentContainerStyle={s.pad}>
        <Card style={{ backgroundColor: colors.goldSoft }}><P>{r.intro}</P></Card>
        {r.lines.map((pairs, n) => {
          const cur = play?.line === n ? play.word : -1; const on = play?.line === n; let k = 0;
          return (
            <View key={n} onLayout={(e) => { ys.current[n] = e.nativeEvent.layout.y; }} style={[s.line, on && s.lineOn, !!play?.seq && !on && { opacity: 0.45 }]}>
              <View style={s.words}>
                {pairs.map(([en, pt], j) => {
                  const ws = en.split(' '); const from = k; k += ws.length; const sel = part?.line === n && part.pair === j;
                  return (
                    <Pressable key={j} onPress={() => playPart(n, j, from, from + ws.length)} accessibilityRole="button" accessibilityLabel={`${en} = ${pt}`} style={[s.pair, sel && s.pairOn]}>
                      <Text style={s.en}>{ws.map((w, x) => <Text key={x} style={(cur === from + x || (sel && part!.word === from + x)) && s.now}>{w}{x < ws.length - 1 ? ' ' : ''}</Text>)}</Text>
                      {(gloss || sel) && <Text style={s.pt}>{pt}</Text>}
                    </Pressable>
                  );
                })}
              </View>
              <Pressable onPress={() => { setPart(null); playLine(n, false); }} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Ouvir a linha ${n + 1}`}><Text style={{ fontSize: fs(18) }}>🔊</Text></Pressable>
            </View>
          );
        })}
        <Text style={s.note}>{r.note}</Text>
      </ScrollView>
      <View style={s.foot}>
        <View style={{ flex: 1 }}>{play ? <Btn kind="ghost" title="⏹ Parar" onPress={stop} /> : <Btn kind={heard ? 'ghost' : 'gold'} title={heard ? '🔁 De novo' : '▶ Ouvir'} onPress={() => { setPart(null); playAll(); }} />}</View>
        <View style={{ flex: 1 }}><Btn title="Responder" disabled={!heard} onPress={() => { stop(); setPhase('quiz'); }} /></View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  pad: { padding: space.md, gap: space.md, paddingBottom: 40 },
  coins: { fontFamily: fonts.sansBold, fontSize: fs(15), color: '#9A6F08' },
  count: { fontFamily: fonts.sansBold, fontSize: fs(13), color: colors.muted },
  row: { flexDirection: 'row', justifyContent: 'space-around', paddingHorizontal: 4 },
  cover: { height: 222, borderTopRightRadius: 10, borderTopLeftRadius: 4, borderBottomRightRadius: 3, borderLeftWidth: 12, padding: 7 },
  frame: { flex: 1, borderWidth: 1.5, borderColor: '#E8C766AA', borderRadius: 4, padding: 9, gap: 3 },
  coverTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  cefr: { fontFamily: fonts.sansBold, fontSize: fs(11), color: '#F3DDA0' },
  coverT: { fontFamily: fonts.serif, fontSize: fixed(15), lineHeight: fixed(15) * 1.2, color: '#FBEFCB' },
  coverA: { fontFamily: fonts.sans, fontSize: fixed(11), color: '#FFFFFFCC', flex: 1 },
  coverS: { fontFamily: fonts.sansBold, fontSize: fs(12), color: '#F3DDA0' },
  shelf: { height: 12, backgroundColor: '#A8743C', borderTopLeftRadius: 3, borderTopRightRadius: 3 },
  shelfEdge: { height: 6, backgroundColor: '#7A4F22', borderBottomLeftRadius: 4, borderBottomRightRadius: 4 },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, borderTopWidth: 3, borderColor: colors.gold, padding: space.lg, paddingBottom: space.lg + 16, gap: space.sm },
  sheetT: { fontFamily: fonts.serif, fontSize: fs(19), color: colors.navy },
  reader: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: space.md, paddingBottom: space.sm, borderBottomWidth: 2, borderBottomColor: colors.line },
  author: { fontFamily: fonts.sansBold, fontSize: fs(14), color: colors.navy },
  by: { fontFamily: fonts.sans, fontSize: fs(12), color: colors.muted },
  toggle: { borderWidth: 2, borderBottomWidth: 4, borderColor: colors.line, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: '#fff' },
  toggleOn: { backgroundColor: colors.goldSoft, borderColor: colors.gold },
  toggleT: { fontFamily: fonts.sansBold, fontSize: fs(13), color: colors.navy },
  line: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#fff', borderRadius: radius.lg, borderWidth: 2, borderColor: colors.line, padding: 10 },
  lineOn: { borderColor: colors.gold },
  words: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', columnGap: 2, rowGap: 6 },
  pair: { paddingHorizontal: 5, paddingVertical: 2, borderRadius: 8, maxWidth: '100%' },
  pairOn: { backgroundColor: colors.goldSoft },
  en: { fontFamily: fonts.serif, fontSize: fs(16), lineHeight: fs(16) * 1.35, color: colors.navy },
  now: { color: '#B07F06', backgroundColor: colors.goldSoft },
  pt: { fontFamily: fonts.sans, fontSize: fs(12), lineHeight: fs(12) * 1.3, color: colors.olive },
  note: { fontFamily: fonts.sans, fontSize: fs(11), color: colors.muted, lineHeight: fs(11) * 1.4 },
  foot: { flexDirection: 'row', gap: space.sm, padding: space.md, paddingBottom: space.lg + 16, borderTopWidth: 2, borderTopColor: colors.line },
});
