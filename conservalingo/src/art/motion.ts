import { useSyncExternalStore } from 'react';
import { AccessibilityInfo } from 'react-native';

/** O aluno desligou as animações no celular (Android: "Remover animações"; iPhone: "Reduzir movimento")? O app obedece. */
let still = false;
const watchers = new Set<() => void>();
const set = (v: boolean) => { if (v !== still) { still = v; watchers.forEach((f) => f()); } };
AccessibilityInfo.isReduceMotionEnabled().then(set).catch(() => {});
AccessibilityInfo.addEventListener('reduceMotionChanged', set);
const watch = (f: () => void) => { watchers.add(f); return () => { watchers.delete(f); }; };

export const useStill = (): boolean => useSyncExternalStore(watch, () => still, () => false);
