import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { colors, space } from '../theme';
import { Btn, Card, H1, P, ProgressBar, TopBar } from '../components/ui';
import ExerciseView from '../components/ExerciseView';
import Bento from '../components/Bento';
import { useStore } from '../store';
import { placementProbe, placementSteps } from '../engine/exercises';
import { levelDef } from '../engine/levels';
import { mulberry32 } from '../engine/rng';
import { stopSpeaking } from '../engine/audio';
import { fx } from '../engine/fx';
import { avatarOf } from '../art/looks';
import type { Exercise } from '../types';

/**
 * Teste de Nivelamento: busca adaptativa. Cada rodada faz 2 ou 3 perguntas de um bloco de níveis;
 * com 2 acertos ele sobe, com 2 erros ele desce. No fim, uma rodada extra confirma o último bloco vencido,
 * para que um chute de sorte não leve ninguém longe demais (cerca de 12 perguntas).
 */
export default function Placement({ onExit }: { onExit: () => void }) {
  const { profile, updateProfile } = useStore();
  const rnd = useMemo(() => mulberry32(Date.now() & 0xffffff), []);
  const steps = useMemo(placementSteps, []);
  const range = useRef({ lo: 0, hi: steps.length }); // blocos < lo dominados; bloco hi ainda é difícil
  const [phase, setPhase] = useState<'intro' | 'run' | 'end'>('intro');
  const [round, setRound] = useState(0);
  const [queue, setQueue] = useState<Exercise[]>([]);
  const [i, setI] = useState(0);
  const tally = useRef({ ok: 0, no: 0 });
  const confirming = useRef(false);
  const [asked, setAsked] = useState(0);
  const expected = (Math.ceil(Math.log2(steps.length + 1)) + 1) * 2.4;
  useEffect(() => () => stopSpeaking(), []);

  const probe = (n: number) => {
    const { lo, hi } = range.current;
    if (lo >= hi && (lo === 0 || confirming.current)) { setPhase('end'); fx('level'); return; }
    confirming.current = lo >= hi;
    tally.current = { ok: 0, no: 0 };
    setQueue(placementProbe(steps[confirming.current ? lo - 1 : Math.floor((lo + hi) / 2)].levels, rnd, n)); setI(0); setRound(n);
  };
  const answer = (ok: boolean) => {
    const t = tally.current; if (ok) t.ok++; else t.no++;
    setAsked((n) => n + 1);
    if (t.ok < 2 && t.no < 2 && i + 1 < queue.length) { setI(i + 1); return; }
    const { lo, hi } = range.current; const mid = Math.floor((lo + hi) / 2); const pass = t.ok >= 2;
    range.current = confirming.current ? (pass ? { lo, hi } : { lo: lo - 1, hi: lo - 1 }) : pass ? { lo: mid + 1, hi } : { lo, hi: mid };
    probe(round + 1);
  };

  if (phase === 'intro') {
    return (
      <View style={s.center}>
        <Bento mood="pensativo" size={150} />
        <H1 style={{ textAlign: 'center' }}>Teste de Nivelamento</H1>
        <P style={{ textAlign: 'center' }}>Já sabe um pouco de inglês? Em cerca de 12 perguntas eu descubro onde você deve começar. Errar aqui não custa escudos: se não souber, chute ou passe adiante.</P>
        <View style={{ alignSelf: 'stretch', gap: space.sm }}><Btn title="Começar o teste" onPress={() => { setPhase('run'); probe(0); }} /><Btn kind="ghost" title="Voltar" onPress={onExit} /></View>
      </View>
    );
  }
  if (phase === 'end') {
    const at = steps[Math.min(range.current.lo, steps.length - 1)].first; const def = levelDef(`L${String(at).padStart(3, '0')}`)!;
    const start = (placed: number) => { updateProfile((p) => ({ ...p, placed: Math.max(p.placed ?? 0, placed) })); onExit(); };
    return (
      <View style={s.center}>
        <Bento mood={at > 1 ? 'celebracao' : 'incentivador'} size={150} />
        <H1 style={{ textAlign: 'center' }}>{at > 1 ? `Seu ponto de partida: Nível ${at}` : 'Vamos começar pelo Nível 1'}</H1>
        <Card style={{ alignSelf: 'stretch', gap: 6, backgroundColor: colors.goldSoft }}>
          <P style={{ textAlign: 'center' }}>{at > 1 ? `“${def.title}” (${def.cefr}). Os níveis anteriores ficam abertos para você revisar quando quiser.` : 'O alicerce vem primeiro. Com ele firme, você vai avançar rápido.'}</P>
        </Card>
        <View style={{ alignSelf: 'stretch', gap: space.sm }}>
          <Btn title={at > 1 ? `Começar no Nível ${at}` : 'Começar'} onPress={() => start(at > 1 ? at : 0)} />
          {at > 1 && <Btn kind="ghost" title="Prefiro começar do Nível 1" onPress={onExit} />}
        </View>
      </View>
    );
  }
  const ex = queue[i];
  return (
    <View style={{ flex: 1 }}>
      <TopBar onExit={onExit} title="Nivelamento" right={<View style={{ width: 130 }}><ProgressBar value={Math.min(0.97, asked / expected)} color={colors.gold} /></View>} />
      {ex && <ExerciseView key={ex.id} ex={ex} onDone={answer} asrAllowed={false} me={avatarOf(profile)} shields={false} />}
    </View>
  );
}
const s = StyleSheet.create({ center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.lg, gap: space.md } });
