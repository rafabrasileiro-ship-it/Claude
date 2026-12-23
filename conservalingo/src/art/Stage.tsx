import React, { memo, useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { Text } from '../components/Text';
import Svg from 'react-native-svg';
import { BentoBody, BentoBow, BentoHead } from './BentoArt';
import { useFace } from './face';
import { LOOKS } from './looks';
import { Bust, type Mood } from './Portrait';
import { Scene } from './Scene';
import type { SceneId } from './place';
import { colors, fonts, fs } from '../theme';
import { people } from '../engine/content';

const SIZE = { man: 0.4, woman: 0.385, kid: 0.33, tot: 0.29 } as const; // fração da largura do palco

const Actor = memo(function Actor({ who, talking, dim, n, outfit, mood }: { who: string; talking: boolean; dim: boolean; n: number; outfit?: string; mood?: Mood }) {
  const { blink, mouth } = useFace(talking);
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.spring(v, { toValue: talking ? 1 : 0, useNativeDriver: true, speed: 18, bounciness: 9 }).start(); }, [talking]);
  const L = LOOKS[who];
  const w = (L ? SIZE[L.build] : 0.4) * (n >= 4 ? 0.78 : n === 3 ? 0.88 : 1);
  return (
    <Animated.View style={{ width: `${w * 100}%`, aspectRatio: 1, opacity: dim ? 0.82 : 1, transformOrigin: '50% 100%', transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.1] }) }], marginHorizontal: n >= 3 ? '-2%' : 0 }}>
      {L
        ? <Svg width="100%" height="100%" viewBox="0 0 100 100"><Bust who={who} blink={blink} mouth={mouth} outfit={outfit} mood={mood} /></Svg>
        : <Svg width="100%" height="100%" viewBox="34 4 132 132"><BentoBody /><BentoHead mood="incentivador" blink={blink} open={mouth === 'a' || mouth === 'o'} /><BentoBow /></Svg>}
    </Animated.View>
  );
});

/** Palco da história: cenário ilustrado com quem participa da conversa; quem fala cresce e mexe a boca. */
export default function Stage({ scene, cast, speaking, outfit, moods, caption, ratio = 1.8 }: {
  scene: SceneId; cast: string[]; speaking?: string | null; outfit?: string; moods?: Record<string, Mood>; caption?: string; ratio?: number;
}) {
  let on = [...new Set(cast)];
  if (on.length > 4) on = speaking && on.indexOf(speaking) > 3 ? [...on.slice(0, 3), speaking] : on.slice(0, 4);
  return (
    <View style={[s.stage, { aspectRatio: ratio }]} accessible accessibilityLabel={`Cena com ${on.map((x) => people[x]?.name).join(', ')}`}>
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" viewBox={`0 0 360 ${360 / ratio}`} preserveAspectRatio="xMidYMin slice"><Scene id={scene} /></Svg>
      <View style={s.row}>
        {on.map((w) => <Actor key={w} who={w} n={on.length} talking={speaking === w} dim={!!speaking && speaking !== w} outfit={outfit} mood={moods?.[w]} />)}
      </View>
      {caption ? <View style={s.cap}><Text style={s.capT} numberOfLines={1}>{caption}</Text></View> : null}
    </View>
  );
}

const s = StyleSheet.create({
  stage: { width: '100%', borderRadius: 20, overflow: 'hidden', borderWidth: 2, borderColor: colors.line, backgroundColor: colors.navySoft },
  row: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-evenly' },
  cap: { position: 'absolute', top: 8, left: 8, backgroundColor: '#1B365DDD', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 3 },
  capT: { color: '#fff', fontFamily: fonts.sansBold, fontSize: fs(11) },
});
