import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg from 'react-native-svg';
import { BentoBack, BentoBody, BentoBow, BentoHead, BentoWing, type BentoMood } from '../art/BentoArt';
import { useFace } from '../art/face';
import { useStill } from '../art/motion';

export type { BentoMood };
const LABEL: Record<BentoMood, string> = {
  orgulhoso: 'Tio Bento, orgulhoso', incentivador: 'Tio Bento, incentivando', pensativo: 'Tio Bento, pensativo',
  alerta: 'Tio Bento, em alerta de foco', celebracao: 'Tio Bento, celebrando', saudacao: 'Tio Bento, saudando com respeito',
};
/** Ângulos [início, fim] das asas e da cabeça em cada estado; 'front' põe a asa à frente do corpo. */
const POSE: Record<BentoMood, { l: [number, number]; r: [number, number]; head: [number, number]; front?: 'r' | 'both'; sr?: number }> = {
  orgulhoso: { l: [9, 17], r: [-9, -17], head: [0, 0] },
  incentivador: { l: [8, 13], r: [-108, -134], head: [2, 6], front: 'r' },
  pensativo: { l: [5, 8], r: [132, 138], head: [4, 9], front: 'r', sr: 0.7 },
  alerta: { l: [34, 46], r: [-132, -144], head: [-1.5, 1.5], front: 'r' },
  celebracao: { l: [98, 128], r: [-98, -128], head: [-6, 6], front: 'both' },
  saudacao: { l: [4, 6], r: [-40, -146], head: [0, 0], front: 'r', sr: 0.94 },
};
const deg = (v: Animated.Value, [a, b]: [number, number]) => v.interpolate({ inputRange: [0, 1], outputRange: [`${a}deg`, `${b}deg`] });

/** Tio Bento em camadas (cauda, asas, colete, cabeça e gravata), com 6 estados emocionais animados. */
export default function Bento({ mood = 'orgulhoso', size = 96, talking = false }: { mood?: BentoMood; size?: number; talking?: boolean }) {
  const v = useRef(new Animated.Value(0)).current;
  const { blink, mouth } = useFace(talking); const still = useStill();
  useEffect(() => {
    v.setValue(0);
    if (still) { v.setValue(mood === 'saudacao' ? 1 : 0); return; }
    const t = (to: number, duration: number, easing = Easing.inOut(Easing.quad)) => Animated.timing(v, { toValue: to, duration, easing, useNativeDriver: true });
    const anims: Record<BentoMood, () => Animated.CompositeAnimation> = {
      orgulhoso: () => Animated.loop(Animated.sequence([t(1, 1300), t(0, 1300)])),
      incentivador: () => Animated.loop(Animated.sequence([t(1, 280), t(0, 280), t(1, 280), t(0, 280), Animated.delay(1100)])),
      pensativo: () => Animated.loop(Animated.sequence([t(1, 1700), t(0, 1700)])),
      alerta: () => Animated.loop(Animated.sequence([t(1, 110), t(0, 110), t(1, 110), t(0, 110), Animated.delay(1500)])),
      celebracao: () => Animated.loop(Animated.sequence([t(1, 300, Easing.out(Easing.quad)), t(0, 300, Easing.in(Easing.quad))])),
      saudacao: () => t(1, 520, Easing.out(Easing.back(1.4))), // ergue a asa à testa e mantém a continência
    };
    const a = anims[mood]();
    a.start();
    return () => a.stop();
  }, [mood, still]);

  const p = POSE[mood];
  const wing = (side: 'l' | 'r') => (
    <Animated.View key={side} style={[StyleSheet.absoluteFill, { transformOrigin: side === 'l' ? '33% 54%' : '67% 54%', transform: [{ rotate: deg(v, p[side]) }, { scale: side === 'r' ? p.sr ?? 1 : 1 }] }]}>
      <Svg width="100%" height="100%" viewBox="0 0 200 200"><BentoWing right={side === 'r'} /></Svg>
    </Animated.View>
  );
  const body = mood === 'celebracao'
    ? [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -size * 0.1] }) }]
    : mood === 'orgulhoso' ? [{ scaleY: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.018] }) }]
    : mood === 'alerta' ? [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [0, size * 0.02] }) }] : [];
  return (
    <View style={{ width: size * 1.1, height: size * 1.1, alignItems: 'center', justifyContent: 'center' }} accessible accessibilityLabel={LABEL[mood]}>
      <Animated.View style={{ width: size * 1.08, height: size * 1.08, transformOrigin: '50% 100%', transform: body }}>
        <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" viewBox="0 0 200 200"><BentoBack /></Svg>
        {p.front !== 'both' && wing('l')}
        {!p.front && wing('r')}
        <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" viewBox="0 0 200 200"><BentoBody /></Svg>
        {p.front === 'both' && <>{wing('l')}{wing('r')}</>}
        <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: '50% 50%', transform: [{ rotate: deg(v, p.head) }] }]}>
          <Svg width="100%" height="100%" viewBox="0 0 200 200"><BentoHead mood={mood} blink={blink} open={mouth === 'a' || mouth === 'o'} /></Svg>
        </Animated.View>
        <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" viewBox="0 0 200 200"><BentoBow /></Svg>
        {p.front === 'r' && wing('r')}
      </Animated.View>
    </View>
  );
}
