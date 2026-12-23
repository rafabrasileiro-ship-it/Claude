import React, { memo } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Ellipse, G, Path } from 'react-native-svg';
import { BentoBody, BentoBow, BentoHead } from './BentoArt';
import { useFace, type Mouth } from './face';
import { BODY, LOOKS, outfitTop, type Look, type Outfit, type Shape } from './looks';

export type Mood = 'calm' | 'happy' | 'sad' | 'wow' | 'think';

/** Cabelo curto de quem costuma usar chapéu (chef e agrônomo), quando o traje não tem chapéu. */
const CAP: Shape[] = [{ d: 'M31.2 44C28.4 26 36.6 14.5 50 14.5C63.4 14.5 71.6 26 68.8 44C67.8 37.4 65.8 32 62 28.6C55 31.4 46 30.6 40 26.6C38 29.6 35.8 31.4 34 32.6C32.4 36 31.6 40 31.2 44Z', f: 'hair' }, { d: 'M40 26.6C44.6 20.6 55 19.4 61 23C54.4 22 47 23.6 43 28.4Z', f: 'hi' }];

function Shapes({ list, look }: { list?: Shape[]; look: Look }) {
  const col = (k?: string) => (k === 'hair' ? look.hair : k === 'hi' ? look.hi : k === 'skin' ? look.skin : k === 'shade' ? look.shade : k);
  return <>{list?.map((x, i) => (
    <Path key={i} d={x.d} fill={x.f ? col(x.f) : 'none'} stroke={x.s ? col(x.s) : undefined} strokeWidth={x.w} strokeLinecap="round" strokeLinejoin="round" opacity={x.o ?? 1} />
  ))}</>;
}

/** Desenho puro de um personagem (sem animação própria): rosto, cabelo, roupa, humor e formato da boca. */
export const Bust = memo(function Bust({ who, mood = 'calm', mouth = 'smile', blink = false, outfit }: { who: string; mood?: Mood; mouth?: Mouth; blink?: boolean; outfit?: string }) {
  const L = LOOKS[who];
  if (!L) return null;
  const B = BODY[L.build];
  const adult = L.build === 'man' || L.build === 'woman';
  const female = L.build === 'woman' || !!L.girl;
  const wear = outfit ? outfitTop(L.build, outfit as Outfit, female ? 'F' : 'M') : undefined;
  const hat = wear?.hat ?? (wear ? undefined : L.hat);
  const hairKeep = L.hat && wear && !wear.hat; // chef e agrônomo sem chapéu: completa o topo do cabelo
  const y = B.eyeY; const [rx, ry, ir] = B.er; const my = B.mouthY; const lid = '#33241C';
  const look = mood === 'think' ? [-1.1, -1.4] : [0, 0.1];
  const by = B.browY + (mood === 'wow' ? -2.4 : mood === 'happy' ? -0.7 : 0);
  const bw = L.brow ?? (adult ? 1.7 : 1.6);
  const tilt = mood === 'sad' ? -1.8 : mood === 'think' ? 0.8 : 0; // sobrancelhas: ponta interna sobe na tristeza
  const eye = (sx: 1 | -1) => {
    const x = 50 + sx * B.eyeX;
    if (blink) return <Path key={sx} d={`M${x - rx} ${y + 0.4}C${x - rx / 2} ${y + 2.6} ${x + rx / 2} ${y + 2.6} ${x + rx} ${y + 0.4}`} stroke={lid} strokeWidth={1.5} fill="none" strokeLinecap="round" />;
    if (mood === 'happy' && mouth === 'smile') return <Path key={sx} d={`M${x - rx} ${y + 1.6}C${x - rx / 2} ${y - 2.8} ${x + rx / 2} ${y - 2.8} ${x + rx} ${y + 1.6}`} stroke={lid} strokeWidth={1.8} fill="none" strokeLinecap="round" />;
    const r = mood === 'wow' ? 1.14 : 1;
    return (
      <G key={sx}>
        <Ellipse cx={x} cy={y} rx={rx * r} ry={ry * r} fill="#FFFFFF" />
        <Circle cx={x + look[0]} cy={y + look[1]} r={ir} fill={L.eye} />
        <Circle cx={x + look[0]} cy={y + look[1]} r={ir * 0.52} fill="#17100C" />
        <Circle cx={x + look[0] - ir * 0.34} cy={y + look[1] - ir * 0.42} r={ir * 0.3} fill="#FFFFFF" />
        <Path d={`M${x - rx - 0.2} ${y - 0.4}C${x - rx * 0.6} ${y - ry * 1.42} ${x + rx * 0.6} ${y - ry * 1.42} ${x + rx + 0.2} ${y - 0.4}`} stroke={lid} strokeWidth={female ? 1.7 : 1.2} fill="none" strokeLinecap="round" />
        {female && <Path d={`M${x + sx * (rx + 0.1)} ${y - 0.6}l${sx * 1.9} -1.7`} stroke={lid} strokeWidth={1.2} strokeLinecap="round" />}
      </G>
    );
  };
  const brow = (sx: 1 | -1) => {
    const x = 50 + sx * B.eyeX; const o = rx + 0.7;
    const lift = mood === 'think' && sx === 1 ? -2 : 0;
    return <Path key={`b${sx}`} d={`M${x + sx * o} ${by + 1.4 + lift}C${x + sx * o * 0.4} ${by - 1.2 + lift} ${x - sx * o * 0.4} ${by - 0.9 + lift} ${x - sx * o * 0.9} ${by + 0.7 + tilt + lift}`} stroke={L.hair} strokeWidth={bw} fill="none" strokeLinecap="round" />;
  };
  const mw = adult ? 6 : 5.4; const lip = female ? '#C2565F' : '#9A4A3C';
  const drawMouth = () => {
    if (mouth === 'm') return <Path d={`M${50 - mw * 0.62} ${my + 0.4}C${50 - 2} ${my + 1.4} ${50 + 2} ${my + 1.4} ${50 + mw * 0.62} ${my + 0.4}`} stroke={lip} strokeWidth={1.7} fill="none" strokeLinecap="round" />;
    if (mouth === 'o') return <Ellipse cx={50} cy={my + 1.4} rx={2.7} ry={3.3} fill="#6E1F2A" stroke={lip} strokeWidth={0.9} />;
    if (mouth === 'a' || mouth === 'e' || (mood === 'wow' && mouth === 'smile')) {
      const h = mouth === 'a' ? 7 : 4.6; const w = mw * (mouth === 'a' ? 0.9 : 1);
      return (
        <G>
          <Path d={`M${50 - w} ${my - 0.8}C${50 - w * 0.5} ${my - 1.7} ${50 + w * 0.5} ${my - 1.7} ${50 + w} ${my - 0.8}C${50 + w} ${my + h * 0.75} ${50 + w * 0.5} ${my + h} 50 ${my + h}C${50 - w * 0.5} ${my + h} ${50 - w} ${my + h * 0.75} ${50 - w} ${my - 0.8}Z`} fill="#6E1F2A" stroke={lip} strokeWidth={0.8} />
          <Path d={`M${50 - w * 0.82} ${my - 0.5}C${50 - w * 0.4} ${my - 1.2} ${50 + w * 0.4} ${my - 1.2} ${50 + w * 0.82} ${my - 0.5}L${50 + w * 0.7} ${my + 1.2}C${50 + 2} ${my + 1.9} ${50 - 2} ${my + 1.9} ${50 - w * 0.7} ${my + 1.2}Z`} fill="#FFFFFF" />
          {mouth === 'a' && <Path d={`M${50 - w * 0.55} ${my + h * 0.78}C${50 - 1.6} ${my + h * 0.42} ${50 + 1.6} ${my + h * 0.42} ${50 + w * 0.55} ${my + h * 0.78}C${50 + 1.6} ${my + h * 1.02} ${50 - 1.6} ${my + h * 1.02} ${50 - w * 0.55} ${my + h * 0.78}Z`} fill="#D9737A" />}
        </G>
      );
    }
    if (mood === 'sad') return <Path d={`M${50 - mw * 0.8} ${my + 2.4}C${50 - 2.4} ${my - 0.9} ${50 + 2.4} ${my - 0.9} ${50 + mw * 0.8} ${my + 2.4}`} stroke={lip} strokeWidth={1.8} fill="none" strokeLinecap="round" />;
    if (mood === 'happy') return (
      <G>
        <Path d={`M${50 - mw * 1.08} ${my - 1}C${50 - 2} ${my + 0.2} ${50 + 2} ${my + 0.2} ${50 + mw * 1.08} ${my - 1}C${50 + mw * 0.8} ${my + 6} ${50 - mw * 0.8} ${my + 6} ${50 - mw * 1.08} ${my - 1}Z`} fill="#FFFFFF" stroke={lip} strokeWidth={1.1} strokeLinejoin="round" />
      </G>
    );
    return <Path d={`M${50 - mw} ${my - 0.7}C${50 - mw * 0.5} ${my + 3.4} ${50 + mw * 0.5} ${my + 3.4} ${50 + mw} ${my - 0.7}`} stroke={lip} strokeWidth={1.9} fill="none" strokeLinecap="round" />;
  };
  const [ex, ey, ea, eb] = B.ears;
  const ny = (y + my) / 2 + (adult ? 0.6 : 0.4);
  return (
    <G>
      <Shapes list={L.back} look={L} />
      <Path d={B.neck} fill={L.skin} />
      <Path d={B.chin} fill={L.shade} opacity={0.75} />
      <Shapes list={wear?.top ?? L.top} look={L} />
      <Ellipse cx={ex} cy={ey} rx={ea} ry={eb} fill={L.skin} /><Ellipse cx={100 - ex} cy={ey} rx={ea} ry={eb} fill={L.skin} />
      <Ellipse cx={ex + 0.4} cy={ey + 0.3} rx={ea * 0.5} ry={eb * 0.55} fill={L.shade} opacity={0.7} /><Ellipse cx={99.6 - ex} cy={ey + 0.3} rx={ea * 0.5} ry={eb * 0.55} fill={L.shade} opacity={0.7} />
      <Path d={B.face} fill={L.skin} />
      {L.beard === 'stubble' && <Path d="M32.6 48C35.4 55 40 53.4 44 52.6C48 51.6 52 51.6 56 52.6C60 53.4 64.6 55 67.4 48C67.2 55.6 65 60 62 62C58.5 65.6 54.5 67.6 50 67.6C45.5 67.6 41.5 65.6 38 62C35 60 32.8 55.6 32.6 48Z" fill={L.hair} opacity={0.22} />}
      {L.beard === 'short' && <Path d="M31.8 44C34.4 52.6 38.6 54 42.6 52.8C46.4 51.4 53.6 51.4 57.4 52.8C61.4 54 65.6 52.6 68.2 44C69 55 66 61.6 62.4 65C58.6 69 54.6 70.6 50 70.6C45.4 70.6 41.4 69 37.6 65C34 61.6 31 55 31.8 44ZM43.2 57.2C44 62.4 56 62.4 56.8 57.2C54 54.6 46 54.6 43.2 57.2Z" fill={L.hair} fillRule="evenodd" />}
      <Ellipse cx={50 - B.eyeX - 2.2} cy={my - 3.4} rx={adult ? 3.4 : 4.2} ry={adult ? 2.2 : 2.8} fill="#E8716B" opacity={adult && !female ? 0.16 : 0.3} />
      <Ellipse cx={50 + B.eyeX + 2.2} cy={my - 3.4} rx={adult ? 3.4 : 4.2} ry={adult ? 2.2 : 2.8} fill="#E8716B" opacity={adult && !female ? 0.16 : 0.3} />
      {L.freckles && <G opacity={0.55}>{[[-9, -5.6], [-11.4, -4], [-7.2, -3.8], [9, -5.6], [11.4, -4], [7.2, -3.8]].map(([dx, dy], i) => <Circle key={i} cx={50 + dx} cy={my + dy} r={0.62} fill={L.shade === '#C28860' ? '#8A5530' : '#B9764C'} />)}</G>}
      <Path d={adult ? `M50.6 ${ny - 4.4}C49.4 ${ny - 1} 48 ${ny + 0.6} 49.4 ${ny + 1.4}C50.4 ${ny + 1.9} 51.6 ${ny + 1.6} 52.2 ${ny + 1}` : `M48.6 ${ny}C49.2 ${ny + 1.3} 50.8 ${ny + 1.3} 51.4 ${ny}`} stroke={L.shade} strokeWidth={1.5} fill="none" strokeLinecap="round" />
      {drawMouth()}
      {L.beard === 'mustache' && <Path d={`M50 ${my - 3}C46 ${my - 5.2} 41.4 ${my - 2.6} 39.6 ${my + 0.6}C43.4 ${my + 0.4} 47 ${my + 0.2} 50 ${my - 0.9}C53 ${my + 0.2} 56.6 ${my + 0.4} 60.4 ${my + 0.6}C58.6 ${my - 2.6} 54 ${my - 5.2} 50 ${my - 3}Z`} fill={L.hair} />}
      {eye(-1)}{eye(1)}{brow(-1)}{brow(1)}
      <Shapes list={hairKeep ? CAP : L.front} look={L} />
      {L.glasses && (
        <G fill="#FFFFFF" fillOpacity={0.14} stroke={L.glasses === 'round' ? '#5B3B1A' : '#2A3242'} strokeWidth={1.2}>
          {L.glasses === 'round'
            ? <><Circle cx={50 - B.eyeX} cy={y + 0.2} r={6.2} /><Circle cx={50 + B.eyeX} cy={y + 0.2} r={6.2} /></>
            : <><Path d={`M${50 - B.eyeX - 6.2} ${y - 3.8}h12.2c.8 0 1 .4 .9 1.2l-.8 5.4c-.2 1.2-.9 1.8-2 1.8h-7.2c-1.2 0-2-.6-2.2-1.8l-.9-5.4z`} /><Path d={`M${50 + B.eyeX + 6.2} ${y - 3.8}h-12.2c-.8 0-1 .4-.9 1.2l.8 5.4c.2 1.2.9 1.8 2 1.8h7.2c1.2 0 2-.6 2.2-1.8l.9-5.4z`} /></>}
          <Path d={`M48.4 ${y - 0.8}C49.2 ${y - 1.8} 50.8 ${y - 1.8} 51.6 ${y - 0.8}`} fill="none" />
        </G>
      )}
      <Shapes list={L.acc} look={L} />
      <Shapes list={hat} look={L} />
      <Shapes list={wear ? wear.over : L.over} look={L} />
    </G>
  );
});

/** Retrato animado de qualquer personagem (inclusive o Tio Bento): pisca sozinho e, quando fala, mexe a boca. */
export default function Portrait({ who, size = 56, mood = 'calm', talking = false, live = true, outfit, ring, square }: {
  who: string; size?: number; mood?: Mood; talking?: boolean; live?: boolean; outfit?: string; ring?: string; square?: boolean;
}) {
  const { blink, mouth } = useFace(talking, live);
  const L = LOOKS[who];
  const bento = who === 'bento';
  if (!L && !bento) return null;
  return (
    <View style={{ width: size, height: size, borderRadius: square ? size * 0.22 : size / 2, overflow: 'hidden', backgroundColor: L?.bg ?? '#D8E2F0', borderWidth: ring ? Math.max(2, size * 0.045) : 0, borderColor: ring }}>
      {bento
        ? <Svg width="100%" height="100%" viewBox="36 4 128 128"><BentoBody /><BentoHead mood="incentivador" blink={blink} open={mouth === 'a' || mouth === 'o'} /><BentoBow /></Svg>
        : <Svg width="100%" height="100%" viewBox="0 0 100 100"><Bust who={who} mood={mood} blink={blink} mouth={mouth} outfit={outfit} /></Svg>}
    </View>
  );
}
