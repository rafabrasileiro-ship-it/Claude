import React, { memo } from 'react';
import { Circle, Ellipse, G, Path } from 'react-native-svg';

/** Os 6 estados emocionais do Tio Bento (águia-real mentora). */
export type BentoMood = 'orgulhoso' | 'incentivador' | 'pensativo' | 'alerta' | 'celebracao' | 'saudacao';

const C = { deep: '#4A2E16', body: '#6E4522', mid: '#8A5A2C', gold: '#C98F3C', cream: '#F0D29A', navy: '#1B365D', navyHi: '#34598F', navyLo: '#12264A', bow: '#E0AC22', bowLo: '#A97C0C', beak: '#F4BC38', beakLo: '#D2901A', tip: '#4A4148', foot: '#EFB233', ink: '#2A1B10' };

/** Cauda, pernas e garras (camada de trás). Caixa 200×200, a mesma de todas as camadas. */
export const BentoBack = memo(function BentoBack() {
  return (
    <G>
      <Path d="M82 158L70 190L85 186L92 195L100 187L108 195L115 186L130 190L118 158Z" fill={C.deep} />
      <Path d="M74 179.6L70 190L85 186L92 195L100 187L108 195L115 186L130 190L126 179.6L114.4 177L107.4 184.6L100 177.6L92.6 184.6L85.6 177Z" fill={C.cream} opacity={0.85} />
      <Path d="M72 156C70 172 76 182 86 182C95 182 98 172 97 158ZM128 156C130 172 124 182 114 182C105 182 102 172 103 158Z" fill={C.body} />
      <Path d="M80 180C74 180 69 184 68 188.6C71.4 190.4 74.6 189.4 76.4 187.4C77.4 191 82.6 191.6 84.6 188.4C86.6 191.4 92.4 190.6 93 186.6C92.4 182.4 87.6 180 83.6 180ZM120 180C126 180 131 184 132 188.6C128.6 190.4 125.4 189.4 123.6 187.4C122.6 191 117.4 191.6 115.4 188.4C113.4 191.4 107.6 190.6 107 186.6C107.6 182.4 112.4 180 116.4 180Z" fill={C.foot} />
      <Path d="M68 188.6C67.6 190.4 68.4 191.6 69.6 192C70.6 191.2 71.2 190.4 71.4 189.6ZM78.6 190.2C78.8 192 80 192.8 81.2 192.6C81.8 191.6 81.8 190.8 81.6 190ZM132 188.6C132.4 190.4 131.6 191.6 130.4 192C129.4 191.2 128.8 190.4 128.6 189.6ZM121.4 190.2C121.2 192 120 192.8 118.8 192.6C118.2 191.6 118.2 190.8 118.4 190Z" fill={C.ink} />
    </G>
  );
});

/** Tronco com camisa, colete de tweed azul-marinho e corrente de relógio. */
export const BentoBody = memo(function BentoBody() {
  const tweed: string[] = [];
  for (let r = 0; r < 9; r++) for (let k = 0; k < 9; k++) {
    const x = 62 + k * 9.6 + (r % 2 ? 4.8 : 0); const y = 106 + r * 7;
    const dx = Math.abs(x - 100); const open = Math.max(0, (136 - y) * 0.62);
    if (dx > open + 6 && dx < 41 - Math.max(0, (y - 140) * 0.55) - Math.max(0, (112 - y) * 1.1)) tweed.push(`M${x.toFixed(1)} ${y}l2.2 -2.2l2.2 2.2`);
  }
  return (
    <G>
      <Path d="M100 86C126 86 145 104 146 131C147 156 128 172 100 172C72 172 53 156 54 131C55 104 74 86 100 86Z" fill={C.body} />
      <Path d="M76 92L100 138L124 92C117 86 83 86 76 92Z" fill="#FBF7EC" />
      <Path d="M100 104L100 136" stroke="#DDD3BC" strokeWidth={1.4} />
      <Path d="M77 91.4C61.6 98 54 113 54 131C54.4 152 71 169.4 94 171.6L100 163L106 171.6C129 169.4 145.6 152 146 131C146 113 138.4 98 123 91.4L100 137Z" fill={C.navy} />
      <Path d={tweed.join('')} stroke={C.navyHi} strokeWidth={1.3} fill="none" strokeLinecap="round" strokeLinejoin="round" opacity={0.75} />
      <Path d="M77 91.4L100 137L123 91.4L128.4 94L101.4 146L100 163L98.6 146L71.6 94Z" fill={C.navyLo} />
      <Path d="M66 142C71 144.4 78 145 84 144L83.4 148.4C77.4 149.4 70.6 148.8 65.6 146.4ZM134 142C129 144.4 122 145 116 144L116.6 148.4C122.6 149.4 129.4 148.8 134.4 146.4Z" fill={C.navyLo} />
      <Path d="M101 150C108 158 120 157 125 146" stroke={C.bow} strokeWidth={1.8} fill="none" strokeDasharray="3 1.6" />
      <Circle cx={100} cy={149} r={2.6} fill={C.bow} /><Circle cx={100} cy={158.4} r={2.6} fill={C.bow} />
    </G>
  );
});

/** Asa esquerda em repouso (o ombro fica em 66,106). A direita é a mesma, espelhada. */
export const BentoWing = memo(function BentoWing({ right }: { right?: boolean }) {
  return (
    <G transform={right ? 'translate(200 0) scale(-1 1)' : undefined}>
      <Path d="M70 98C52 98 38 114 34 140C32.6 150 34 158 38.6 157.4C40 157.2 41.2 155.6 41.8 153.4C41.6 159.6 44 163.4 47.6 162.2C50 161.4 51.4 158.6 52 155.6C52.6 161 55.4 163 58.6 161C61.4 159.2 62.6 155.6 63.2 152C68 145 75 130 77 114C77.6 104 75.4 98 70 98Z" fill={C.deep} />
      <Path d="M70 98C54 98 41.6 111 37.4 131C41 134.6 45.4 134 47.6 130.6C49.4 135.4 55 136 58 132C60.4 136 66 135.6 68.6 131C73 124 76.4 117 77 110C77 102 74.6 98 70 98Z" fill={C.mid} />
      <Path d="M69 99.6C57 101 48.6 109 45 119.4C48.6 121.6 52.4 120.4 54 117.4C56.4 121 61 121 63.6 117.6C66.4 120 71 119 73 115C76.4 107 74.6 99.6 69 99.6Z" fill={C.gold} opacity={0.85} />
    </G>
  );
});

/** Gravata-borboleta dourada, por cima da plumagem do pescoço. */
export const BentoBow = memo(function BentoBow() {
  return (
    <G>
      <G transform="translate(0 3)"><Path d="M100 105C92 97 81 94.6 77.6 98.4C74.8 102.4 75.4 112 78.8 114.8C83 117 93 112.4 100 105ZM100 105C108 97 119 94.6 122.4 98.4C125.2 102.4 124.6 112 121.2 114.8C117 117 107 112.4 100 105Z" fill={C.bow} />
      <Path d="M81.6 100.6C86.4 101.2 92 103 96 105.4C92 108 86.6 110.4 82 111.4M118.4 100.6C113.6 101.2 108 103 104 105.4C108 108 113.4 110.4 118 111.4" stroke={C.bowLo} strokeWidth={1.5} fill="none" strokeLinecap="round" />
      <Path d="M95 100.4C98 99 102 99 105 100.4C106.6 103.6 106.6 106.8 105 110C102 111.2 98 111.2 95 110C93.4 106.8 93.4 103.6 95 100.4Z" fill={C.bowLo} /></G>
    </G>
  );
});

/** Cabeça de águia-real: plumagem dourada, testa marcada e bico em gancho, conforme o humor. */
export const BentoHead = memo(function BentoHead({ mood = 'orgulhoso', blink = false, open = false }: { mood?: BentoMood; blink?: boolean; open?: boolean }) {
  const joy = mood === 'celebracao';
  const wide = mood === 'alerta';
  const beakOpen = open || joy;
  const gaze = mood === 'pensativo' ? [1.8, -2.4] : [0, 0.8];
  const [bh, bt] = { orgulhoso: [0, 0], incentivador: [-3.4, -4], pensativo: [-1, -1.4], alerta: [-1.6, 2.4], celebracao: [-4.4, -5], saudacao: [-0.4, 1] }[mood]; // [altura, inclinação]
  const eye = (sx: 1 | -1) => {
    const x = 100 + sx * 18; const y = 54;
    if (joy && !blink) return <Path key={sx} d={`M${x - 8} ${y + 3}C${x - 4.4} ${y - 5.6} ${x + 4.4} ${y - 5.6} ${x + 8} ${y + 3}`} stroke={C.ink} strokeWidth={3.8} fill="none" strokeLinecap="round" />;
    if (blink) return <Path key={sx} d={`M${x - 8} ${y + 1}C${x - 4.4} ${y + 5.4} ${x + 4.4} ${y + 5.4} ${x + 8} ${y + 1}`} stroke={C.ink} strokeWidth={3.2} fill="none" strokeLinecap="round" />;
    const r = wide ? 9.4 : 8.4;
    return (
      <G key={sx}>
        <Circle cx={x} cy={y} r={r + 1.6} fill={C.deep} />
        <Circle cx={x} cy={y} r={r} fill="#FFFDF7" />
        <Circle cx={x + gaze[0]} cy={y + gaze[1]} r={wide ? 5.4 : 6} fill="#E09A1F" />
        <Circle cx={x + gaze[0]} cy={y + gaze[1]} r={wide ? 2.6 : 3.4} fill={C.ink} />
        <Circle cx={x + gaze[0] - 2} cy={y + gaze[1] - 2.3} r={1.7} fill="#FFFFFF" />
      </G>
    );
  };
  return (
    <G>
      {/* manto de penas da nuca, em pontas, sobre o colarinho */}
      <Path d="M100 11C123 11 138.6 27 140 50C141 66 147 77 156 87L144.6 87.6L151 98.6L138 95L139 107L126.6 100L121 109L112 100L88 100L79 109L73.4 100L61 107L62 95L49 98.6L55.4 87.6L44 87C53 77 59 66 60 50C61.4 27 77 11 100 11Z" fill={C.mid} />
      <Path d="M100 9C122 9 136.6 24.6 138 48C139 62 143 72 149 80.6L138.4 79.6L141 90.6L129.4 85.6L127 95.6C122 90 118 88 112 88L88 88C82 88 78 90 73 95.6L70.6 85.6L59 90.6L61.6 79.6L51 80.6C57 72 61 62 62 48C63.4 24.6 78 9 100 9Z" fill={C.gold} />
      {/* topete */}
      <Path d="M72 25C76 13.6 85 6.6 94.6 5.4C93 8.6 93.6 10.6 96 11.8C99.4 6 105.6 2.4 113 3C110.4 5.8 110.6 8.6 113.4 10.4C122 12 129 18.4 132.4 27.4C124 20.6 113 17.6 102 17.6C90 17.6 80 20 72 25Z" fill="#DDAA55" />
      {/* face clara junto aos olhos e ao bico */}
      <Path d="M100 40C109 33.6 127.4 37 130.4 52C133 68 120 83.6 100 83.6C80 83.6 67 68 69.6 52C72.6 37 91 33.6 100 40Z" fill={C.cream} />
      {eye(-1)}{eye(1)}
      {/* testa marcada: a firmeza da águia */}
      {([-1, 1] as const).map((sx) => {
        const up = mood === 'pensativo' && sx === 1 ? -4 : 0;
        const X = (v: number) => 100 + sx * v; const y = 45 + bh + up;
        return <Path key={`b${sx}`} d={`M${X(3)} ${y + 6.6 + bt}C${X(9)} ${y - 2.6 + bt * 0.5} ${X(22)} ${y - 8} ${X(37)} ${y - 1.6 - bt * 0.4}C${X(29)} ${y - 0.4} ${X(17)} ${y + 1.4 + bt * 0.3} ${X(6)} ${y + 11.4 + bt}Z`} fill={C.deep} />;
      })}
      {/* bico em gancho */}
      {beakOpen && <Path d="M84.6 74C85 92 92 104 100 104C108 104 115 92 115.4 74Z" fill="#7A2630" />}
      {beakOpen && <Ellipse cx={100} cy={95} rx={5.6} ry={4.4} fill="#E0737C" />}
      {beakOpen && <Path d="M86.4 87C89 99.6 95 106.6 100 106.6C105 106.6 111 99.6 113.6 87C110.4 96.6 105 100.8 100 100.8C95 100.8 89.6 96.6 86.4 87Z" fill={C.beakLo} />}
      <G transform={beakOpen ? 'translate(0 -4)' : undefined}>
        <Path d="M100 50.6C113.6 50.6 121.6 60.6 120.6 72C119.6 80 111.6 83.4 107.4 87C104.6 89.6 103 93.6 100 97.4C97 93.6 95.4 89.6 92.6 87C88.4 83.4 80.4 80 79.4 72C78.4 60.6 86.4 50.6 100 50.6Z" fill={C.beak} />
        <Path d="M94.4 88.8C96.4 91.2 97.8 94.6 100 97.4C102.2 94.6 103.6 91.2 105.6 88.8C102.4 90 97.6 90 94.4 88.8Z" fill={C.tip} />
        <Path d="M75.6 70C80 76.4 89 79.6 100 79.6C111 79.6 120 76.4 124.4 70" stroke={C.beakLo} strokeWidth={2.4} fill="none" strokeLinecap="round" />
        <Path d="M90.4 62C91.8 60.6 94 60.8 94.8 62.6M109.6 62C108.2 60.6 106 60.8 105.2 62.6" stroke={C.beakLo} strokeWidth={2.1} fill="none" strokeLinecap="round" />
        <Path d="M94 54.6C97 53.2 103 53.2 106 54.6" stroke="#FBE3A2" strokeWidth={2.2} fill="none" strokeLinecap="round" />
      </G>
    </G>
  );
});
