import { useEffect, useState } from 'react';
import { useStill } from './motion';

const TALK = ['a', 'e', 'o', 'e', 'a', 'm', 'e', 'a', 'm'] as const;
export type Mouth = 'smile' | 'a' | 'e' | 'o' | 'm';

/** Vida do rosto: pisca de tempos em tempos e mexe a boca enquanto fala. */
export function useFace(talking: boolean, live = true): { blink: boolean; mouth: Mouth } {
  const [blink, setBlink] = useState(false);
  const [k, setK] = useState(0);
  const still = useStill();
  useEffect(() => {
    if (!live || still) return;
    let t: ReturnType<typeof setTimeout>;
    const loop = () => { t = setTimeout(() => { setBlink(true); t = setTimeout(() => { setBlink(false); loop(); }, 130); }, 1800 + Math.random() * 3800); };
    loop();
    return () => clearTimeout(t);
  }, [live, still]);
  useEffect(() => {
    if (!talking || still) return;
    const t = setInterval(() => setK((n) => n + 1), 115);
    return () => clearInterval(t);
  }, [talking, still]);
  return { blink: blink && !still, mouth: talking ? TALK[k % TALK.length] : 'smile' };
}
