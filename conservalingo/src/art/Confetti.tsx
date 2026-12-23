import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useStill } from './motion';

const COLORS = ['#D4A017', '#A62639', '#236B3B', '#244B82', '#F2C14E', '#FFFFFF'];

/** Chuva de confete (uma vez) sobre a tela de conquista. */
export default function Confetti({ count = 34 }: { count?: number }) {
  const { width, height } = useWindowDimensions();
  const v = useRef(new Animated.Value(0)).current; const still = useStill();
  useEffect(() => { Animated.timing(v, { toValue: 1, duration: 2900, easing: Easing.out(Easing.quad), useNativeDriver: true }).start(); }, []);
  const bits = useMemo(() => Array.from({ length: count }, (_, i) => ({
    x: Math.random() * width, d: (Math.random() - 0.5) * 120, r: 240 + Math.random() * 620, w: 7 + Math.random() * 7, c: COLORS[i % COLORS.length], y: -30 - Math.random() * 220,
  })), []);
  if (still) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {bits.map((b, i) => (
        <Animated.View key={i} style={{ position: 'absolute', left: b.x, top: b.y, width: b.w, height: b.w * (i % 3 ? 0.55 : 1), borderRadius: i % 3 ? 2 : b.w, backgroundColor: b.c,
          opacity: v.interpolate({ inputRange: [0, 0.8, 1], outputRange: [1, 1, 0] }),
          transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, height * 0.95 - b.y] }) }, { translateX: v.interpolate({ inputRange: [0, 1], outputRange: [0, b.d] }) },
            { rotate: v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${b.r}deg`] }) }] }} />
      ))}
    </View>
  );
}
