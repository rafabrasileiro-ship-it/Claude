import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Dimensions, Keyboard, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text, TextInput } from './Text';
import type { Exercise } from '../types';
import { colors, fitted, fonts, radius, space, fs, HIDDEN, SCREEN } from '../theme';
import { Btn, P } from './ui';
import WordFeedback from './WordFeedback';
import MatchView from './MatchView';
import Speaker from './Speaker';
import { Karaoke, useKaraoke } from './voice';
import { ENGLISH_INPUT, useTyping } from './useTyping';
import Bento from './Bento';
import Portrait, { type Mood } from '../art/Portrait';
import { say, stopSpeaking } from '../engine/audio';
import { people } from '../engine/content';
import { checkAnswer, compare, spelling } from '../engine/exercises';
import { asrAvailable, listen } from '../engine/speech';
import { bestMatch, cleanWord, scoreWords, tipById, type ScoredWord } from '../engine/pron';
import { fx } from '../engine/fx';
import { reframe } from '../engine/pnl';

interface Props {
  ex: Exercise; onDone: (correct: boolean) => void;
  onSpeakScore?: (accuracy: number, words: ScoredWord[]) => void;
  onPairs?: (r: { key: string; ok: boolean }[]) => void;
  asrAllowed?: boolean; // os pais podem desligar o microfone no Painel Familiar
  me?: string;          // avatar do aluno (aparece nas conversas)
  shields?: boolean;    // falso nos treinos: o erro não custa escudo
}

type SpeakState = { status: 'idle' | 'listening' | 'done' | 'error'; text: string; conf: number; uri: string | null; err?: string };
const CHEER = ['✔ Muito bem!', '✔ Isso mesmo!', '✔ Excelente!', '✔ Perfeito!', '✔ Na mosca!', '✔ Que firmeza!'];

/** Par de botões "Ouvir" e "Devagar". */
function Listen({ onNormal, onSlow }: { onNormal: () => void; onSlow: () => void }) {
  return (
    <View style={{ flexDirection: 'row', gap: space.sm }}>
      <View style={{ flex: 1 }}><Btn kind="ghost" title="🔊 Ouvir" onPress={onNormal} /></View>
      <View style={{ flex: 1 }}><Btn kind="ghost" title="🐢 Devagar" onPress={onSlow} /></View>
    </View>
  );
}

export default function ExerciseView({ ex, onDone, onSpeakScore, onPairs, asrAllowed = true, me = 'me-m1', shields = true }: Props) {
  const [chosen, setChosen] = useState<string | null>(null);
  const [built, setBuilt] = useState<number[]>([]);
  const [typed, setTyped] = useState('');
  const [idea, setIdea] = useState(false);
  const [checked, setChecked] = useState<null | boolean>(null);
  const [sp, setSp] = useState<SpeakState>({ status: 'idle', text: '', conf: -1, uri: null });
  const stopRef = useRef<() => void>(() => {});
  const slide = useRef(new Animated.Value(0)).current;
  const page = useRef<React.ComponentRef<typeof ScrollView>>(null);   // na montagem da frase, a página rola até a resposta a cada palavra tocada
  const { now, speak } = useKaraoke();
  const typing = useTyping();
  const voice = ex.voice;
  const asr = useMemo(() => asrAllowed && asrAvailable(), [asrAllowed]);
  const cheer = useMemo(() => CHEER[Math.floor(Math.random() * CHEER.length)], [ex.id]);
  const reads = ex.question === ex.speak; // o enunciado é a própria frase em inglês

  useEffect(() => {
    setChosen(null); setBuilt([]); setTyped(''); setIdea(false); setChecked(null); setSp({ status: 'idle', text: '', conf: -1, uri: null });
    if (ex.cue) speak(ex.cue.en, ex.cue.voice);
    else if (ex.kind === 'listen' || ex.kind === 'dictation' || ex.kind === 'roleplay' || ex.kind === 'learn' || (reads && ex.kind !== 'speak')) speak(ex.speak ?? ex.question, voice);
    return () => { stopRef.current(); stopSpeaking(); };
  }, [ex.id]);
  useEffect(() => { if (checked !== null) { slide.setValue(0); Animated.spring(slide, { toValue: 1, useNativeDriver: true, speed: 16, bounciness: 5 }).start(); } }, [checked]);

  const isBank = ex.kind === 'bank_en' || ex.kind === 'bank_pt';
  const answerText = isBank ? built.map((i) => ex.bank![i]).join(' ') : ex.kind === 'dictation' || ex.kind === 'write' ? typed : chosen ?? '';
  const check = () => {
    if (!answerText.trim() || checked !== null) return;
    Keyboard.dismiss(); // libera a tela para a correção
    const ok = checkAnswer(ex, answerText);
    setChecked(ok);
    fx(ok ? 'ok' : 'bad');
    if (ex.speak) speak(ex.speak, voice); // ouve a frase correta em inglês
  };

  const fix = useMemo(() => (checked === false && (isBank || ex.kind === 'write' || ex.kind === 'dictation') ? compare(ex, answerText) : null), [checked]);
  const slip = useMemo(() => (checked ? spelling(ex, answerText) : null), [checked]);
  const speakable = ex.kind === 'speak' || ex.kind === 'roleplay';
  const target = ex.kind === 'roleplay' ? ex.answer : ex.speak ?? ex.answer;

  const startListening = async () => {
    stopSpeaking();
    setSp({ status: 'listening', text: '', conf: -1, uri: null });
    const contextual = target.split(/\s+/).map(cleanWord);
    stopRef.current = await listen({
      onResult: (text, conf) => setSp((s) => ({ ...s, text, conf })),
      onEnd: (uri) => setSp((s) => ({ ...s, status: s.text.trim() ? 'done' : 'error', uri, err: s.text.trim() ? undefined : 'silence' })),
      onError: (code) => setSp((s) => ({ ...s, status: 'error', err: code })),
    }, contextual);
  };

  // Resultado da fala (pontuação palavra por palavra)
  const result = useMemo(() => {
    if (!speakable) return null;
    const heard = sp.text;
    if (sp.status !== 'done' && !(ex.kind === 'roleplay' && checked !== null)) return null;
    if (ex.kind === 'roleplay') {
      const bm = bestMatch(heard, ex.accept ?? [ex.answer]);
      const sc = scoreWords(bm.model, heard, sp.conf);
      return { words: sc.words as ScoredWord[], accuracy: sc.accuracy, ok: bm.f1 >= 0.75, model: bm.model };
    }
    const sc = scoreWords(target, heard, sp.conf);
    return { words: sc.words, accuracy: sc.accuracy, ok: sc.accuracy >= 0.9, model: target };
  }, [sp.status, sp.text, sp.conf, checked]);

  const reported = useRef<string>('');
  useEffect(() => {
    if (!result || sp.status !== 'done' || reported.current === ex.id + sp.text) return;
    reported.current = ex.id + sp.text;
    if (ex.kind === 'speak') onSpeakScore?.(result.accuracy, result.words);
    fx(result.ok ? 'ok' : 'bad');
  }, [result]);

  if (ex.kind === 'match') return <MatchView ex={ex} onDone={() => onDone(true)} onPairs={onPairs} />;

  if (ex.kind === 'learn') {
    return (
      <View style={s.root}>
        <ScrollView contentContainerStyle={s.body}>
          <Text style={s.prompt}>✨ {ex.prompt}</Text>
          <Pressable onPress={() => speak(ex.speak!, voice)} style={s.learnCard} accessibilityRole="button" accessibilityLabel={`Ouvir: ${ex.question}`}>
            <Karaoke text={ex.question} now={now} style={[s.hero, fitted(ex.question, fs(26), SCREEN - 70, 1.25)]} />
            <Text style={s.learnPt}>{ex.answer}</Text>
            {ex.hint ? <Text style={s.learnNote}>💡 {ex.hint}</Text> : null}
          </Pressable>
          <Listen onNormal={() => speak(ex.speak!, voice)} onSlow={() => speak(ex.speak!, voice, true)} />
        </ScrollView>
        <View style={s.bar}><Btn title="Continuar" onPress={() => onDone(true)} /></View>
      </View>
    );
  }

  if (ex.kind === 'note' && ex.note) {
    const tip = ex.note.tip ? tipById(ex.note.tip) : undefined;
    return (
      <View style={s.root}>
        <ScrollView contentContainerStyle={s.body}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
            <Bento mood="incentivador" size={92} />
            <Text style={[s.prompt, { flex: 1 }]}>{ex.note.title}</Text>
          </View>
          <View style={s.noteCard}>{ex.note.body.split('\n').map((ln, i) => <Text key={i} style={s.noteLine}>{ln}</Text>)}</View>
          {ex.note.examples.map((e, i) => (
            <Pressable key={i} onPress={() => speak(e.en, e.voice)} style={s.example} accessibilityRole="button" accessibilityLabel={`Ouvir: ${e.en}`}>
              {people[e.voice] && <Portrait who={e.voice} size={48} live={false} />}
              <View style={{ flex: 1, gap: 2 }}>
                <Karaoke text={e.en} now={now} style={s.exampleEn} after="  🔊" />
                <Text style={s.examplePt}>{e.pt}</Text>
              </View>
            </Pressable>
          ))}
          {tip && (
            <View style={[s.noteCard, { backgroundColor: colors.goldSoft, borderColor: colors.gold }]}>
              <Text style={[s.noteLine, { fontFamily: fonts.sansBold }]}>🗣️ {tip.title}</Text>
              <Text style={s.noteLine}>{tip.tip}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>
                {tip.words.slice(0, 4).map((w) => <Pressable key={w} onPress={() => say(w)} style={s.chip}><Text style={s.chipText}>🔊 {w}</Text></Pressable>)}
              </View>
            </View>
          )}
        </ScrollView>
        <View style={s.bar}><Btn title="Entendi" onPress={() => onDone(true)} /></View>
      </View>
    );
  }

  if (speakable) {
    const spoken = sp.status === 'done';
    const listening = sp.status === 'listening';
    const talk = ex.kind === 'roleplay';
    const canType = talk && (!asr || sp.status === 'error');
    const verdict = spoken || (talk && checked !== null);
    const mood: Mood = verdict && result ? (result.ok ? 'happy' : 'calm') : 'calm';
    return (
      <View style={s.root}>
        <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Text style={[s.prompt, { flex: 1 }]}>{ex.prompt}</Text>
            {ex.turn && ex.turn[1] > 1 && <View style={s.turn}><Text style={s.turnT}>{ex.turn[0]}/{ex.turn[1]}</Text></View>}
          </View>
          {talk ? (
            <>
              {(ex.history ?? []).slice(-2).map((h, i) => (
                <View key={i} style={[s.past, !h.who && { alignSelf: 'flex-end', backgroundColor: colors.goldSoft }]}>
                  <Text style={s.pastT}>{h.en}</Text>
                </View>
              ))}
              <Speaker who={ex.who ?? 'bento'} mood={mood} onPress={() => speak(ex.speak!, voice)} label="Ouvir a pergunta">
                <Karaoke text={ex.speak!} now={now} style={said(ex.speak!)} after="  🔊" />
                <Text style={saidPt(ex.question)}>{ex.question}</Text>
              </Speaker>
            </>
          ) : result ? <WordFeedback words={result.words} uri={sp.uri} /> : ex.who ? (
            <Speaker who={ex.who} onPress={() => speak(ex.speak!, voice)} label="Ouvir o modelo">
              <Karaoke text={ex.question} now={now} style={said(ex.question)} />
              {ex.hint ? <Text style={saidPt(ex.hint)}>{ex.hint}</Text> : null}
            </Speaker>
          ) : (
            <View style={{ gap: 6 }}>
              <Karaoke text={ex.question} now={now} style={big(ex.question)} />
              {ex.hint ? <Text style={s.hintLine}>{ex.word ? `Dica: ${ex.hint}` : ex.hint}</Text> : null}
            </View>
          )}
          {!(talk && verdict) && <Listen onNormal={() => speak(ex.speak!, voice)} onSlow={() => speak(ex.speak!, voice, true)} />}
          {talk && !verdict && (
            <Pressable style={s.help} onPress={() => setIdea((v) => !v)} accessibilityRole="button">
              <Text style={s.helpT}>{idea ? `💡 Diga em inglês: “${ex.hint}”` : '💡 Preciso de uma ideia'}</Text>
            </Pressable>
          )}
          {listening && <View style={s.hear}><Text style={s.hearT}>🎙️ {sp.text ? `“${sp.text}”` : 'Ouvindo… fale agora'}</Text></View>}
          {sp.status === 'error' && asr && <P style={{ textAlign: 'center', color: colors.crimson }}>{sp.err === 'not-allowed' ? 'Permita o microfone para treinar a pronúncia.' : 'Não consegui ouvir. Fale mais perto do microfone e tente de novo.'}</P>}
          {!asr && <P style={{ textAlign: 'center', color: colors.muted }}>{asrAllowed ? 'Reconhecimento de fala indisponível neste aparelho.' : 'Microfone desligado no Painel Familiar.'} {talk ? 'Digite a resposta.' : 'Repita em voz alta e avalie você mesmo.'}</P>}
          {canType && checked === null && (
            <TextInput value={typed} onChangeText={setTyped} placeholder="Digite sua resposta em inglês" placeholderTextColor={colors.muted} {...ENGLISH_INPUT} returnKeyType="done" style={s.input} />
          )}
          {talk && verdict && (
            <>
              <Speaker who={me} right name="Você">
                <Text style={said(sp.text)}>{sp.text || '…'}</Text>
              </Speaker>
              <P style={{ textAlign: 'center', fontFamily: fonts.sansBold, color: result?.ok ? colors.olive : colors.crimson }}>{result?.ok ? '✔ Resposta adequada!' : '🧭 Ajuste de Rota. Compare com o modelo:'}</P>
              <View style={s.noteCard}><Text style={s.exampleEn}>{ex.answer}</Text><Text style={s.examplePt}>{ex.hint}</Text></View>
            </>
          )}
          {!talk && spoken && result && (
            <P style={{ textAlign: 'center', fontFamily: fonts.sansBold, color: result.ok ? colors.olive : colors.crimson }}>Precisão: {Math.round(result.accuracy * 100)}%{result.ok ? ' ✔' : ''}</P>
          )}
        </ScrollView>
        <View style={[s.bar, typing && s.barTyping]}>
          {asr && !listening && sp.status !== 'done' && checked === null && <Btn title="🎙️ Falar" onPress={startListening} />}
          {asr && listening && <Btn kind="danger" title="⏹ Parar" onPress={() => stopRef.current()} />}
          {spoken && <Btn kind="ghost" title="🎙️ Tentar de novo" onPress={startListening} />}
          {canType && checked === null && <Btn title="Verificar" disabled={!typed.trim()} onPress={() => { Keyboard.dismiss(); setSp((x) => ({ ...x, text: typed })); setChecked(true); }} />}
          {(spoken || checked !== null) && <Btn kind="success" title="Continuar" onPress={() => onDone(true)} />}
          {!asr && ex.kind === 'speak' && <Btn title="Falei!" onPress={() => onDone(true)} />}
          {asr && !spoken && !listening && checked === null && <Btn kind="ghost" title="Pular" onPress={() => onDone(true)} />}
        </View>
      </View>
    );
  }

  // ─────────────── Perguntas com resposta certa ───────────────
  const face = checked !== null && voice && people[voice] ? voice : ex.who; // depois da resposta, aparece quem fala a frase certa
  const mood: Mood = checked === null ? 'calm' : checked ? 'happy' : 'sad';
  const hear = () => speak(ex.speak!, voice);
  const ears = (
    <View style={{ flexDirection: 'row', gap: space.sm, justifyContent: 'center' }}>
      <Pressable onPress={hear} style={s.speaker} accessibilityRole="button" accessibilityLabel="Ouvir"><Text style={{ fontSize: fs(32) }}>🔊</Text></Pressable>
      <Pressable onPress={() => speak(ex.speak!, voice, true)} style={[s.speaker, s.turtle]} accessibilityRole="button" accessibilityLabel="Ouvir devagar"><Text style={{ fontSize: fs(32) }}>🐢</Text></Pressable>
    </View>
  );
  const tapQuestion = checked !== null && ex.speak ? hear : ex.cue ? () => speak(ex.cue!.en, ex.cue!.voice) : reads ? hear : undefined;
  const english = reads || !!ex.cue;
  const heard = ex.kind === 'listen' || ex.kind === 'dictation';
  const body = heard ? (checked === null ? ears : <Karaoke text={ex.speak!} now={now} style={said(ex.speak!)} after="  🔊" />) : (
    <>
      {ex.cue && checked !== null ? <Karaoke text={ex.answer} now={now} style={said(ex.answer)} after="  🔊" />
        : english ? <Karaoke text={ex.question} now={now} style={(face ? said : big)(ex.question)} after="  🔊" /> : <Text style={(face ? said : big)(ex.question)}>{ex.question}</Text>}
      {ex.hint ? <Text style={face ? saidPt(ex.hint) : s.hintLine} accessibilityLabel={ex.kind === 'write' ? 'Dica com as primeiras letras' : undefined}>{ex.hint}</Text> : null}
    </>
  );

  return (
    <View style={s.root}>
      <ScrollView ref={page} contentContainerStyle={[s.body, isBank && { gap: 10, paddingBottom: 10 }]} keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => { if (built.length) page.current?.scrollToEnd({ animated: true }); }}>
        <Text style={s.prompt}>{ex.prompt}</Text>
        {face
          ? <Speaker who={face} mood={mood} onPress={tapQuestion} label="Enunciado">{body}</Speaker>
          : <Pressable onPress={tapQuestion} disabled={!tapQuestion} accessibilityRole="button" accessibilityLabel="Enunciado" style={{ gap: 6 }}>{body}</Pressable>}

        {ex.kind === 'dictation' || ex.kind === 'write' ? (
          <TextInput value={typed} onChangeText={setTyped} editable={checked === null} placeholder={ex.kind === 'write' ? 'Escreva em inglês' : 'Escreva o que você ouviu'} placeholderTextColor={colors.muted} {...ENGLISH_INPUT}
            multiline returnKeyType="done" submitBehavior="blurAndSubmit" onSubmitEditing={check} style={[s.input, checked !== null && { borderColor: checked ? colors.olive : colors.crimson }]} />
        ) : isBank ? (
          <>
            <View style={s.answerBox}>
              {built.map((bi, i) => (
                <Pressable key={i} disabled={checked !== null} onPress={() => setBuilt(built.filter((_, k) => k !== i))} style={[s.chip, s.bankChip, checked !== null && { borderColor: checked ? colors.olive : colors.crimson }]}
                  accessibilityRole="button" accessibilityLabel={`Remover ${ex.bank![bi]}`}>
                  <Text style={[s.chipText, s.bankText]}>{ex.bank![bi]}</Text>
                </Pressable>
              ))}
            </View>
          </>
        ) : (
          <View style={{ gap: space.sm }}>
            {ex.options!.map((o) => {
              const sel = chosen === o;
              const show = checked !== null;
              const good = show && o === ex.answer;
              const bad = show && sel && !good;
              return (
                <Pressable key={o} disabled={show} onPress={() => { setChosen(o); if (ex.kind === 'listen') say(o, voice); }} accessibilityRole="button"
                  style={[s.opt, sel && s.optSel, good && s.optGood, bad && s.optBad]}>
                  <Text style={[s.optText, sel && { color: colors.navy }, good && { color: colors.olive }, bad && { color: colors.crimson }]}>{o}</Text>
                </Pressable>
              );
            })}
          </View>
        )}
      </ScrollView>

      {/* As palavras ficam fora da rolagem da frase: com letra grande, continuam à vista. */}
      {isBank && checked === null && (
        <ScrollView style={{ flexGrow: 0, maxHeight: Dimensions.get('window').height * 0.34 }} contentContainerStyle={{ paddingHorizontal: space.md, paddingVertical: 8 }}>
          <View style={s.bank}>
            {ex.bank!.map((w, i) => {
              const used = built.includes(i);
              return (
                <Pressable key={i} disabled={used || checked !== null} onPress={() => { setBuilt([...built, i]); setTimeout(() => page.current?.scrollToEnd({ animated: true }), 60); }}
                  accessibilityRole="button" accessibilityState={{ disabled: used || checked !== null }} style={[s.chip, s.bankChip, used && s.used]}>
                  <Text style={[s.chipText, s.bankText, used && { color: HIDDEN }]}>{w}</Text>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>
      )}

      {checked === null ? (
        <View style={[s.bar, typing && s.barTyping]}><Btn title="Verificar" disabled={!answerText.trim()} onPress={check} /></View>
      ) : (
        <Animated.View style={[s.bar, { backgroundColor: checked ? colors.oliveSoft : colors.crimsonSoft, borderTopColor: checked ? '#B7D3BF' : '#E3B9C0', opacity: slide, transform: [{ translateY: slide.interpolate({ inputRange: [0, 1], outputRange: [46, 0] }) }] }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Text style={[s.fbTitle, { flex: 1, color: checked ? colors.olive : colors.crimson }]}>{checked ? (slip ? '✔ Isso mesmo!' : cheer) : '🧭 Ajuste de Rota'}</Text>
            {!checked && shields && <Text style={s.lost} accessibilityLabel="Menos um escudo">−1 🛡️</Text>}
          </View>
          {/* A explicação rola se for preciso: o CONTINUAR nunca sai da tela. */}
          <ScrollView style={{ flexGrow: 0, maxHeight: Dimensions.get('window').height * 0.32 }} contentContainerStyle={{ gap: 6 }}>
          {slip && <P style={{ color: colors.ink }}>✍️ Só um detalhe de grafia: <Marked words={slip} /></P>}
          {checked && ex.meaning ? <P style={{ color: colors.olive }}>{ex.meaning}</P> : null}
          {!checked && (
            <>
              <P style={{ color: colors.ink }}>{fix
                ? <Marked words={fix} />
                : <Text style={{ fontFamily: fonts.sansBold }}>{ex.answer}</Text>}</P>
              {ex.explain ? <P style={{ color: colors.ink, fontSize: fs(13) }}>{ex.explain}</P> : null}
              <P style={{ color: colors.muted, fontSize: fs(12) }}>{fix?.some((x) => !x.ok) ? 'Em destaque, o que faltou. ' : ''}{reframe(ex.id)}</P>
            </>
          )}
          </ScrollView>
          <Btn kind={checked ? 'success' : 'danger'} title="Continuar" onPress={() => onDone(checked)} />
        </Animated.View>
      )}
    </View>
  );
}

/** Frase em negrito com as palavras de atenção sublinhadas. */
function Marked({ words }: { words: { w: string; ok: boolean }[] }) {
  return <Text style={{ fontFamily: fonts.sansBold }}>{words.map((x, i) => <Text key={i}>{i ? ' ' : ''}{x.ok ? x.w : <Text style={s.miss}>{x.w}</Text>}</Text>)}</Text>;
}

/** Texto do balão, ao lado do retrato, e da frase solta: a letra só diminui se houver palavra que não caiba na linha. */
const said = (t: string) => [s.said, fitted(t, fs(17), SCREEN - 176, 1.4)];
const saidPt = (t: string) => [s.saidPt, fitted(t, fs(14), SCREEN - 176, 1.4)];
const big = (t: string) => [s.big, fitted(t, fs(22), SCREEN - 34, 1.35)];
const s = StyleSheet.create({
  root: { flex: 1 },
  body: { padding: space.md, gap: 20, paddingBottom: space.xl },
  prompt: { fontFamily: fonts.sansBold, fontSize: fs(17), color: colors.navy },
  big: { fontFamily: fonts.sansBold, fontSize: fs(22), color: colors.navy, textAlign: 'center', lineHeight: fs(22) * 1.35 },
  hero: { fontFamily: fonts.sansBold, fontSize: fs(26), color: colors.navy, textAlign: 'center', lineHeight: fs(26) * 1.25 },
  said: { fontFamily: fonts.sansBold, fontSize: fs(17), color: colors.navy, lineHeight: fs(17) * 1.4 },
  saidPt: { fontFamily: fonts.sans, fontSize: fs(14), color: colors.muted, lineHeight: fs(14) * 1.4 },
  hintLine: { fontFamily: fonts.sansMedium, fontSize: fs(16), color: colors.muted, textAlign: 'center', letterSpacing: 1 },
  learnCard: { backgroundColor: '#fff', borderRadius: radius.lg, borderWidth: 2, borderColor: colors.line, borderBottomWidth: 6, paddingVertical: 34, paddingHorizontal: space.md, gap: space.sm, alignItems: 'center' },
  learnPt: { fontFamily: fonts.sansMedium, fontSize: fs(18), color: colors.olive, textAlign: 'center' },
  learnNote: { fontFamily: fonts.sans, fontSize: fs(14), color: colors.muted, textAlign: 'center' },
  noteCard: { backgroundColor: colors.navySoft, borderRadius: radius.lg, padding: space.md, gap: 6, borderWidth: 1, borderColor: colors.line },
  noteLine: { fontFamily: fonts.sansMedium, fontSize: fs(15), color: colors.ink, lineHeight: fs(15) * 1.45 },
  example: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: radius.md, borderWidth: 2, borderColor: colors.line, borderBottomWidth: 4, padding: 12, gap: 12 },
  exampleEn: { fontFamily: fonts.sansBold, fontSize: fs(16), color: colors.navy, lineHeight: fs(16) * 1.35 },
  examplePt: { fontFamily: fonts.sans, fontSize: fs(14), color: colors.muted },
  turn: { backgroundColor: colors.navy, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 4 },
  turnT: { color: '#fff', fontFamily: fonts.sansBold, fontSize: fs(12) },
  past: { alignSelf: 'flex-start', maxWidth: '86%', backgroundColor: colors.navySoft, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8 },
  pastT: { fontFamily: fonts.sansMedium, fontSize: fs(13), color: colors.navy },
  help: { alignSelf: 'center', paddingVertical: 6, paddingHorizontal: 12 },
  helpT: { fontFamily: fonts.sansMedium, fontSize: fs(14), color: colors.cobalt, textAlign: 'center' },
  hear: { alignSelf: 'center', backgroundColor: colors.navySoft, borderRadius: 20, paddingVertical: 10, paddingHorizontal: 18 },
  hearT: { fontFamily: fonts.sansBold, fontSize: fs(15), color: colors.cobalt, textAlign: 'center' },
  input: { borderWidth: 2, borderColor: colors.line, borderRadius: radius.lg, padding: space.md, minHeight: 90, fontFamily: fonts.sansMedium, fontSize: fs(18), color: colors.ink, backgroundColor: '#fff', textAlignVertical: 'top' },
  speaker: { width: 88, flexShrink: 1, height: 78, borderRadius: radius.lg, backgroundColor: colors.navySoft, borderWidth: 2, borderColor: colors.navy, borderBottomWidth: 5, alignItems: 'center', justifyContent: 'center' },
  turtle: { backgroundColor: colors.goldSoft, borderColor: colors.gold },
  opt: { padding: space.md, borderRadius: radius.lg, borderWidth: 2, borderBottomWidth: 5, borderColor: colors.line, backgroundColor: '#fff' },
  optSel: { borderColor: colors.cobalt, backgroundColor: colors.navySoft },
  optGood: { borderColor: colors.olive, backgroundColor: colors.oliveSoft },
  optBad: { borderColor: colors.crimson, backgroundColor: colors.crimsonSoft },
  optText: { fontFamily: fonts.sansMedium, fontSize: fs(17), color: colors.ink },
  answerBox: { minHeight: 70, flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingVertical: 8, borderTopWidth: 2, borderBottomWidth: 2, borderColor: colors.line },
  bank: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'center' },
  chip: { paddingVertical: 10, paddingHorizontal: 14, borderRadius: radius.md, borderWidth: 2, borderBottomWidth: 4, borderColor: colors.line, backgroundColor: '#fff' },
  used: { backgroundColor: colors.line, borderColor: colors.line },
  chipText: { fontFamily: fonts.sansMedium, fontSize: fs(17), color: colors.ink },
  bankChip: { paddingVertical: 7, paddingHorizontal: 11 },
  bankText: { fontSize: fs(15) },
  bar: { padding: space.md, paddingBottom: space.lg + 16, gap: space.sm, borderTopWidth: 2, borderTopColor: colors.line },
  barTyping: { paddingBottom: 12, paddingTop: 12 },
  lost: { fontFamily: fonts.sansBold, fontSize: fs(14), color: colors.crimson },
  miss: { backgroundColor: colors.goldSoft, color: '#7A5A08', textDecorationLine: 'underline' },
  fbTitle: { fontFamily: fonts.serif, fontSize: fs(18) },
});
