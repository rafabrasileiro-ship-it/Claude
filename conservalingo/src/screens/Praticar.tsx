import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../components/Text';
import { colors, fit, fonts, fs, radius, SCREEN, space } from '../theme';
import { Btn, FitText, H1, P } from '../components/ui';
import Bento from '../components/Bento';
import Portrait from '../art/Portrait';
import { useStore } from '../store';
import { curriculum, radio, readings } from '../engine/content';
import { AVAILABLE, levelUnlocked } from '../engine/levels';
import { dueKeys } from '../engine/srs';
import { weakWords } from '../engine/pron';
import type { LessonRef } from '../nav';

const FACES = SCREEN < 350 ? 2 : 3; // rostos no cartão da rádio
const lid = (n: number) => `L${String(n).padStart(3, '0')}`;

/** Aba Praticar: treinos curtos que não gastam escudos. O destaque muda conforme o que o aluno mais precisa. */
export default function Praticar({ onStart }: { onStart: (r: LessonRef) => void }) {
  const { profile } = useStore();
  const due = dueKeys(profile.srs).length; const weak = weakWords(profile, 99).length;
  const studied = Object.keys(profile.srs).length > 0;
  const ready = new Set(AVAILABLE.map((l) => l.n));
  const eps = radio.map((e) => {
    const from = curriculum.blocks[e.block].from;
    return { e, from, state: !ready.has(from) ? 'soon' as const : levelUnlocked(profile, lid(from)) ? 'open' as const : 'locked' as const };
  });
  const fresh = eps.find((x) => x.state === 'open' && !profile.radio?.[x.e.id]);
  const hero: { icon: string; title: string; text: string; cta: string; go: LessonRef } = due > 0
    ? { icon: '🧠', title: 'Hora de revisar', text: `${due} ite${due === 1 ? 'm está' : 'ns estão'} começando a escapar da memória. Dois minutos resolvem.`, cta: 'Revisar agora', go: { kind: 'practice' } }
    : fresh
      ? { icon: '📻', title: 'Programa novo no ar', text: `“${fresh.e.title}”. ${fresh.e.intro}`, cta: 'Ouvir agora', go: { kind: 'radio', id: fresh.e.id } }
      : { icon: '⚡', title: 'Um minuto livre?', text: `Tente bater o seu recorde de ${profile.best?.flash ?? 0} acertos no Desafio Relâmpago.`, cta: 'Aceito o desafio', go: { kind: 'flash' } };

  const tiles: { icon: string; title: string; sub: string; bg: string; edge: string; go: LessonRef }[] = [
    { icon: '⚡', title: 'Desafio Relâmpago', sub: profile.best?.flash ? `Recorde: ${profile.best.flash}` : '60 segundos', bg: '#C98A12', edge: '#8A5E08', go: { kind: 'flash' } },
    { icon: '👂', title: 'Ouvido Afiado', sub: profile.best?.ear ? `Recorde: ${profile.best.ear}/12` : 'Ship ou sheep?', bg: '#2F7F8C', edge: '#1D5660', go: { kind: 'ear' } },
    { icon: '🔗', title: 'Ligue os Pares', sub: 'Junte as duplas', bg: '#7A4E8C', edge: '#533062', go: { kind: 'pairs' } },
    { icon: '🧠', title: 'Revisão', sub: due ? `${due} para hoje` : studied ? 'Em dia ✔' : 'Comece a trilha', bg: colors.cobalt, edge: '#142C52', go: { kind: 'practice' } },
    { icon: '🗣️', title: 'Pronúncia', sub: weak ? `${weak} palavra${weak > 1 ? 's' : ''}` : 'Sons difíceis', bg: '#B24A3A', edge: '#7C2F23', go: { kind: 'phon' } },
    { icon: '📖', title: 'Biblioteca Clássica', sub: `${Object.keys(profile.books ?? {}).length} de ${readings.length} lidos`, bg: colors.olive, edge: '#134226', go: { kind: 'reading' } },
  ];

  return (
    <ScrollView contentContainerStyle={s.pad}>
      <View style={s.hero}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={s.heroK}>{hero.icon} DICA DO TIO BENTO</Text>
            <Text style={s.heroT}>{hero.title}</Text>
            <Text style={s.heroP}>{hero.text}</Text>
          </View>
          <Bento mood={due > 0 ? 'alerta' : 'incentivador'} size={104} />
        </View>
        <Btn kind="gold" title={hero.cta} onPress={() => onStart(hero.go)} />
      </View>
      <P style={{ color: colors.muted, textAlign: 'center' }}>🛡️ Aqui o erro não gasta escudos.</P>
      <View style={s.grid}>
        {tiles.map((t) => (
          <Pressable key={t.title} onPress={() => onStart(t.go)} accessibilityRole="button" accessibilityLabel={`${t.title}. ${t.sub}`} style={{ width: '48.4%' }}>
            {({ pressed }) => (
              <View style={[s.tile, { flexGrow: 1, backgroundColor: t.bg, borderBottomColor: t.edge }, pressed && { borderBottomWidth: 2, marginTop: 4 }]}>
                <Text style={{ fontSize: fs(30) }}>{t.icon}</Text>
                <FitText text={t.title} size={fs(15)} style={s.tileT} lines={3} />
                <Text style={s.tileS} numberOfLines={2}>{t.sub}</Text>
              </View>
            )}
          </Pressable>
        ))}
      </View>
      <H1>📻 Rádio True Lingo</H1>
      <P style={{ color: colors.muted, marginTop: -8 }}>Um programa de um minuto para cada etapa da trilha.</P>
      {eps.map(({ e, from, state }) => {
        const st = profile.radio?.[e.id] ?? 0; const open = state === 'open';
        const cast = [...new Set(e.lines.map((l) => l.who))].slice(0, FACES);
        return (
          <Pressable key={e.id} disabled={!open} onPress={() => onStart({ kind: 'radio', id: e.id })} accessibilityRole="button" accessibilityState={{ disabled: !open }} accessibilityLabel={`Programa ${e.block + 1}: ${e.title}`}
            style={[s.ep, !open && { opacity: 0.55 }]}>
            <Text style={{ fontSize: fs(26) }}>{open ? e.icon : '🔒'}</Text>
            <View style={{ flex: 1 }}>
              <Text style={[s.epT, { fontSize: fit(e.title, fs(15), SCREEN - 104 - 26 * FACES - 1.3 * fs(26)) }]} numberOfLines={3}>{e.title}</Text>
              <Text style={s.epS}>{state === 'soon' ? 'Em preparação' : state === 'locked' ? `Abre no Nível ${from}` : st ? '⭐'.repeat(st) : 'Novo programa'}</Text>
            </View>
            {open && <View style={{ flexDirection: 'row' }}>{cast.map((w, k) => <View key={w} style={{ marginLeft: k ? -16 : 0 }}><Portrait who={w} size={42} live={false} ring="#fff" /></View>)}</View>}
          </Pressable>
        );
      })}
      <View style={s.place}>
        <Text style={s.epT}>🧭 Teste de Nivelamento</Text>
        <P>{profile.placed ? `Seu ponto de partida: Nível ${profile.placed}. Refaça quando quiser.` : 'Já sabe um pouco de inglês? Descubra em que nível começar.'}</P>
        <Btn kind="ghost" title={profile.placed ? 'Refazer o teste' : 'Fazer o teste'} onPress={() => onStart({ kind: 'placement' })} />
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  pad: { padding: space.md, gap: space.md, paddingBottom: 60 },
  hero: { backgroundColor: colors.navy, borderRadius: 22, padding: space.md, gap: space.md, borderBottomWidth: 6, borderBottomColor: '#0F2142' },
  heroK: { color: colors.gold, fontFamily: fonts.sansBold, fontSize: fs(11), letterSpacing: 0.8 },
  heroT: { color: '#fff', fontFamily: fonts.serif, fontSize: fs(19) },
  heroP: { color: '#D5DEEC', fontFamily: fonts.sans, fontSize: fs(13), lineHeight: fs(13) * 1.4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
  tile: { borderRadius: 20, padding: 14, minHeight: 142, justifyContent: 'space-between', borderBottomWidth: 6, gap: 4 },
  tileT: { color: '#fff', fontFamily: fonts.sansBold, fontSize: fs(15) },
  tileS: { color: '#FFFFFFDD', fontFamily: fonts.sansMedium, fontSize: fs(12) },
  ep: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#fff', borderRadius: radius.lg, borderWidth: 2, borderBottomWidth: 5, borderColor: colors.line, padding: 14 },
  epT: { fontFamily: fonts.sansBold, fontSize: fs(15), color: colors.navy },
  epS: { fontFamily: fonts.sansMedium, fontSize: fs(12), color: colors.muted },
  place: { backgroundColor: colors.goldSoft, borderRadius: radius.lg, padding: space.md, gap: space.sm, marginTop: space.sm },
});
