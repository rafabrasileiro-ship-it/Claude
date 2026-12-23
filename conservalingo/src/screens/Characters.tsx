import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Text } from '../components/Text';
import { colors, fonts, radius, space, fs } from '../theme';
import { Btn, Card, H1, P, TopBar } from '../components/ui';
import { families, levelContent, mascot, people } from '../engine/content';
import { AVAILABLE, allItems } from '../engine/levels';
import { preload } from '../engine/audio';
import { useStore } from '../store';
import Bento, { type BentoMood } from '../components/Bento';
import Portrait from '../art/Portrait';
import { AVATARS, avatarOf } from '../art/looks';
import { Karaoke, useKaraoke, useSpeaking } from '../components/voice';
import { fx } from '../engine/fx';

const OUTFITS = [
  { id: 'outfit-sunday', label: 'Traje de domingo', cost: 30 },
  { id: 'outfit-field', label: 'Roupa de campo', cost: 40 },
  { id: 'outfit-formal', label: 'Traje de gala', cost: 60 },
];
const MOODS: [BentoMood, string][] = [['orgulhoso', 'Orgulhoso'], ['incentivador', 'Incentivador'], ['pensativo', 'Pensativo'], ['alerta', 'Alerta de foco'], ['celebracao', 'Celebração épica'], ['saudacao', 'Saudação respeitosa']];

/** Uma fala curta de cada personagem, tirada dos níveis disponíveis (cada um tem a própria voz). */
function sampleOf(who: string): { en: string; pt: string; level: string } | undefined {
  for (const l of AVAILABLE) {
    const it = allItems(levelContent(l.id)!).find((x) => x.who === who && x.en.split(/\s+/).length >= 4);
    if (it) return { en: it.en, pt: it.pt, level: l.id };
  }
  return undefined;
}

function Member({ id, on, onPress, size }: { id: string; on: boolean; onPress: () => void; size: number }) {
  const talking = useSpeaking(id);
  const p = people[id]; const long = Math.max(...p.name.split(' ').map((w) => w.length));
  return (
    <Pressable onPress={onPress} style={{ alignItems: 'center', gap: 2 }} accessibilityRole="button" accessibilityLabel={`Ouvir ${p.name}`}>
      <Portrait who={id} size={size} talking={talking} live={talking} mood={on && !talking ? 'happy' : 'calm'} ring={on ? colors.gold : '#fff'} />
      <View style={{ width: size + 24, marginHorizontal: -12 }}>
        <Text style={[s.nm, { fontSize: Math.min(fs(12), (size + 20) / (long * 0.56)) }]}>{p.name}</Text>
        {/anos$/.test(p.label) && <Text style={s.age}>{p.label}</Text>}
      </View>
    </Pressable>
  );
}
/** Profissão no meio da frase: minúsculas, menos a sigla CEO. */
const low = (t: string) => t.toLowerCase().replace(/\bceo\b/, 'CEO');

export default function Characters({ onClose }: { onClose: () => void }) {
  const { profile, updateProfile } = useStore();
  const { now, speak } = useKaraoke();
  const [who, setWho] = useState<string | null>(null);
  const [mood, setMood] = useState(5);
  const k = Math.min(1, (useWindowDimensions().width - 80) / 280); // telas estreitas: rostos menores, todos dentro do cartão
  const me = avatarOf(profile);
  const faces = AVATARS[profile.isChild ? 'child' : 'adult'][profile.sex];
  const sample = useMemo(() => (who ? sampleOf(who) : undefined), [who]);
  const hear = (id: string) => { setWho(id); const x = sampleOf(id); if (x) { preload(x.level); speak(x.en, id); } };
  const wear = (id?: string) => { fx('ok'); updateProfile((p) => ({ ...p, outfit: id })); };

  return (
    <View style={{ flex: 1 }}>
      <TopBar title="Retratos e trajes" onExit={onClose} right={<Text style={s.coins}>🪙 {profile.talents}</Text>} />
      <ScrollView contentContainerStyle={s.pad}>
        <Card style={{ alignItems: 'center', gap: space.md, backgroundColor: colors.navySoft }}>
          <Portrait who={me} size={150} mood="happy" outfit={profile.outfit} ring={colors.gold} />
          <Text style={s.big}>{profile.name}</Text>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {faces.map((f) => <Pressable key={f} onPress={() => updateProfile((p) => ({ ...p, avatar: f }))} accessibilityRole="button" accessibilityLabel="Escolher este retrato" accessibilityState={{ selected: me === f }}><Portrait who={f} size={62 * k} live={false} ring={me === f ? colors.gold : '#fff'} /></Pressable>)}
          </View>
        </Card>

        <H1>Guarda-roupa</H1>
        <P style={{ marginTop: -8, color: colors.muted }}>O traje veste você e também as famílias, dentro das histórias.</P>
        <View style={s.grid}>
          {[{ id: undefined, label: 'Roupa do dia a dia', cost: 0 }, ...OUTFITS].map((o) => {
            const has = !o.id || profile.unlocked.includes(o.id); const on = (profile.outfit ?? undefined) === o.id;
            return (
              <View key={o.label} style={[s.suit, on && { borderColor: colors.gold, backgroundColor: colors.goldSoft }]}>
                <Portrait who={me} size={96} live={false} outfit={o.id} square />
                <Text style={s.suitT} numberOfLines={2}>{o.label}</Text>
                <View style={{ alignSelf: 'stretch' }}>
                  {on ? <Text style={s.using}>✔ Em uso</Text> : has ? <Btn kind="ghost" style={s.mini} title="Vestir" onPress={() => wear(o.id)} />
                    : <Btn kind="gold" style={s.mini} title={`${o.cost} 🪙`} disabled={profile.talents < o.cost}
                        onPress={() => { fx('level'); updateProfile((p) => (p.talents < o.cost || p.unlocked.includes(o.id!) ? p : { ...p, talents: p.talents - o.cost, unlocked: [...p.unlocked, o.id!], outfit: o.id })); }} />}
                </View>
              </View>
            );
          })}
        </View>

        <H1>As famílias</H1>
        <P style={{ marginTop: -8, color: colors.muted }}>Toque em um rosto para ouvir a voz de cada um.</P>
        {families.map((f) => {
          const ids = [f.id, f.spouse.id, ...f.children.map((c) => c.id)]; const mine = !!who && ids.includes(who);
          return (
            <Card key={f.id} style={{ gap: space.sm }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>{ids.map((id, i) => <Member key={id} id={id} on={who === id} onPress={() => hear(id)} size={(i < 2 ? 76 : 64) * k} />)}</View>
              {mine && sample && <View style={s.say}><Karaoke text={sample.en} now={now} style={s.sayT} /><Text style={s.sayP}>{sample.pt}</Text></View>}
              <Text style={s.prof}><Text style={s.b}>{f.name}</Text>, {low(f.profession)}, e <Text style={s.b}>{f.spouse.name}</Text>, {low(f.spouse.profession)}.</Text>
              <P style={{ fontSize: fs(13), color: colors.muted }}>{f.archetype}</P>
            </Card>
          );
        })}

        <H1>{mascot.name}</H1>
        <Card style={{ alignItems: 'center', gap: space.sm, backgroundColor: colors.goldSoft }}>
          <Bento mood={MOODS[mood][0]} size={180} />
          <Text style={s.big}>{MOODS[mood][1]}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
            {MOODS.map(([m, label], i) => <Pressable key={m} onPress={() => setMood(i)} style={[s.pill, i === mood && { backgroundColor: colors.navy }]} accessibilityRole="button"><Text style={[s.pillT, i === mood && { color: '#fff' }]}>{label}</Text></Pressable>)}
          </View>
          <P style={{ fontSize: fs(13), textAlign: 'center' }}>{mascot.description}</P>
        </Card>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  pad: { padding: space.md, gap: space.md, paddingBottom: 60 },
  coins: { fontFamily: fonts.sansBold, fontSize: fs(15), color: colors.gold },
  big: { fontFamily: fonts.serif, fontSize: fs(18), color: colors.navy },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
  suit: { width: '48.4%', alignItems: 'center', gap: 6, padding: 10, borderRadius: radius.lg, borderWidth: 2, borderBottomWidth: 5, borderColor: colors.line, backgroundColor: '#fff' },
  suitT: { fontFamily: fonts.sansBold, fontSize: fs(13), color: colors.navy, textAlign: 'center' },
  mini: { paddingVertical: 9, paddingHorizontal: 8 },
  using: { textAlign: 'center', paddingVertical: 11, fontFamily: fonts.sansBold, fontSize: fs(14), color: colors.olive },
  nm: { fontFamily: fonts.sansBold, color: colors.navy, textAlign: 'center' },
  age: { fontFamily: fonts.sans, fontSize: fs(10), color: colors.muted, textAlign: 'center' },
  say: { backgroundColor: colors.navySoft, borderRadius: radius.md, padding: 12, gap: 2 },
  sayT: { fontFamily: fonts.sansBold, fontSize: fs(15), color: colors.navy },
  sayP: { fontFamily: fonts.sans, fontSize: fs(13), color: colors.muted },
  prof: { fontFamily: fonts.sans, fontSize: fs(14), color: colors.ink, lineHeight: fs(14) * 1.4 },
  b: { fontFamily: fonts.sansBold, color: colors.navy },
  pill: { paddingVertical: 7, paddingHorizontal: 12, borderRadius: 16, borderWidth: 2, borderColor: colors.navy, backgroundColor: '#fff' },
  pillT: { fontFamily: fonts.sansBold, fontSize: fs(12), color: colors.navy },
});
