import React, { useEffect, useState } from 'react';
import { BackHandler, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
// Importa só as variações usadas (o índice do pacote embute todas e infla o APK).
import { Merriweather_400Regular } from '@expo-google-fonts/merriweather/400Regular';
import { Merriweather_700Bold } from '@expo-google-fonts/merriweather/700Bold';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { colors, fonts, fs } from './theme';
import { StoreProvider, useStore } from './store';
import Home from './screens/Home';
import LevelScreen from './screens/Level';
import LessonScreen from './screens/Lesson';
import Reading from './screens/Reading';
import Characters from './screens/Characters';
import Family from './screens/Family';
import Honra from './screens/Honra';
import Caderno from './screens/Caderno';
import Onboarding from './screens/Onboarding';
import Praticar from './screens/Praticar';
import Radio from './screens/Radio';
import Flash from './screens/Flash';
import Ear from './screens/Ear';
import Placement from './screens/Placement';
import Portrait from './art/Portrait';
import { avatarOf } from './art/looks';
import { ensureDaily, settleLeague, dayKey } from './engine/game';
import { AVAILABLE, isDone, lessonUnlocked } from './engine/levels';
import { dueKeys } from './engine/srs';
import type { LessonRef } from './nav';

type Tab = 'trilha' | 'praticar' | 'caderno' | 'honra' | 'familia';
const TABS: { id: Tab; icon: string; label: string }[] = [
  { id: 'trilha', icon: '🧭', label: 'Trilha' },
  { id: 'praticar', icon: '🎯', label: 'Praticar' },
  { id: 'caderno', icon: '📓', label: 'Caderno' },
  { id: 'honra', icon: '🎖️', label: 'Honra' },
  { id: 'familia', icon: '🏡', label: 'Família' },
];

function Shell() {
  const [tab, setTab] = useState<Tab>('trilha');
  const [levelId, setLevelId] = useState<string | null>(null);
  const [lesson, setLesson] = useState<LessonRef | null>(null);
  const [cast, setCast] = useState(false);
  const { profile, state, setState } = useStore();

  // Ao abrir o app (ou virar o dia): fecha a liga da semana anterior e sorteia as 3 missões do dia.
  useEffect(() => {
    setState((st) => ({
      ...st,
      profiles: st.profiles.map((p0) => {
        const p = settleLeague(p0);
        const chronicleAvailable = AVAILABLE.some((l) => lessonUnlocked(p, l.id, 8) && !isDone(p, l.id, 8));
        return ensureDaily(p, { chronicleAvailable, hasDue: dueKeys(p.srs).length > 0, hour: new Date().getHours() });
      }),
    }));
  }, [dayKey(), state.activeProfileId]);

  // Botão "voltar" do Android: fecha a camada aberta antes de sair do app.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (lesson) { setLesson(null); return true; }
      if (cast) { setCast(false); return true; }
      if (levelId && tab === 'trilha') { setLevelId(null); return true; }
      if (tab !== 'trilha') { setTab('trilha'); return true; }
      return false;
    });
    return () => sub.remove();
  }, [lesson, cast, levelId, tab]);

  if (profile.anchor === undefined) {
    return <SafeAreaView style={s.root}><Onboarding onPlacement={() => setLesson({ kind: 'placement' })} /></SafeAreaView>;
  }
  if (lesson) {
    const exit = () => setLesson(null);
    return (
      <SafeAreaView style={s.root}>
        {lesson.kind === 'radio' ? <Radio id={lesson.id} onExit={exit} />
          : lesson.kind === 'flash' ? <Flash onExit={exit} />
          : lesson.kind === 'ear' ? <Ear onExit={exit} />
          : lesson.kind === 'placement' ? <Placement onExit={exit} />
          : lesson.kind === 'reading' ? <Reading onExit={exit} />
          : <LessonScreen key={JSON.stringify(lesson)} target={lesson} onExit={exit} />}
      </SafeAreaView>
    );
  }
  if (cast) return <SafeAreaView style={s.root}><Characters onClose={() => setCast(false)} /></SafeAreaView>;

  return (
    <SafeAreaView style={s.root}>
      <View style={s.header}>
        <Text style={s.brand}>TRUE LINGO</Text>
        <Pressable onPress={() => setCast(true)} hitSlop={8} style={s.me} accessibilityRole="button" accessibilityLabel={`${profile.name}: retrato, trajes e personagens`}>
          <Text style={s.who} numberOfLines={1}>{profile.name}</Text>
          <Portrait who={avatarOf(profile)} size={40} live={false} outfit={profile.outfit} ring={colors.gold} />
        </Pressable>
      </View>
      <View style={{ flex: 1 }}>
        {tab === 'trilha' && (levelId
          ? <LevelScreen key={levelId} levelId={levelId} onStart={setLesson} onBack={() => setLevelId(null)} onOpenLevel={setLevelId} />
          : <Home onOpenLevel={setLevelId} onStart={setLesson} />)}
        {tab === 'caderno' && <Caderno onStart={setLesson} />}
        {tab === 'praticar' && <Praticar onStart={setLesson} />}
        {tab === 'honra' && <Honra onOpenCast={() => setCast(true)} />}
        {tab === 'familia' && <Family />}
      </View>
      <View style={s.tabs}>
        {TABS.map((t) => (
          <Pressable key={t.id} style={s.tab} onPress={() => { setTab(t.id); if (t.id === 'trilha' && tab === 'trilha') setLevelId(null); }}
            accessibilityRole="tab" accessibilityState={{ selected: tab === t.id }}>
            <Text style={{ fontSize: fs(20) }}>{t.icon}</Text>
            <Text style={[s.tabLabel, tab === t.id && { color: colors.navy, fontFamily: fonts.sansBold }]}>{t.label}</Text>
          </Pressable>
        ))}
      </View>
    </SafeAreaView>
  );
}

// Só no APK de teste do CI; no app normal a condição é falsa na compilação e o autoteste fica de fora.
if (process.env.EXPO_PUBLIC_SELFTEST === '1') Linking.getInitialURL().then((u) => { if (u?.includes('autoteste')) require('./engine/selfTest').run(); });

export default function App() {
  const [loaded] = useFonts({ Merriweather_400Regular, Merriweather_700Bold, Inter_400Regular, Inter_500Medium, Inter_700Bold });
  if (!loaded) return null;
  return (
    <SafeAreaProvider>
    <StoreProvider>
      <StatusBar style="light" />
      <Shell />
    </StoreProvider>
    </SafeAreaProvider>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.ivory },
  header: { backgroundColor: colors.navy, paddingTop: 8, paddingBottom: 8, paddingHorizontal: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  brand: { color: colors.gold, fontFamily: fonts.serif, fontSize: fs(18), letterSpacing: 2 },
  me: { flexDirection: 'row', alignItems: 'center', gap: 8, maxWidth: '50%' },
  who: { color: '#fff', fontFamily: fonts.sansMedium, fontSize: fs(12), flexShrink: 1 },
  tabs: { flexDirection: 'row', borderTopWidth: 2, borderTopColor: colors.line, backgroundColor: colors.card },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 8 },
  tabLabel: { fontFamily: fonts.sans, fontSize: fs(11), color: colors.muted },
});
