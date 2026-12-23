/**
 * Aparência dos 24 membros das famílias, em formas vetoriais (caixa 100×100).
 * Cada camada é uma lista de formas; as cores 'hair', 'hi', 'skin' e 'shade' vêm do próprio personagem.
 */
export type Shape = { d: string; f?: string; s?: string; w?: number; o?: number };
export type Build = 'man' | 'woman' | 'kid' | 'tot';
export interface Look {
  build: Build; skin: string; shade: string; hair: string; hi: string; eye: string; bg: string;
  back?: Shape[]; front: Shape[]; top: Shape[]; hat?: Shape[];
  /** 'over': detalhes da roupa (somem com outro traje); 'acc': laços, tranças e brincos (ficam sempre). */
  over?: Shape[]; acc?: Shape[];
  beard?: 'stubble' | 'short' | 'mustache'; glasses?: 'round' | 'rect'; freckles?: boolean; brow?: number;
  girl?: boolean;
}
export type Outfit = 'outfit-sunday' | 'outfit-formal' | 'outfit-field';

const c = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
const e = (x: number, y: number, a: number, b: number) => `M${x - a} ${y}a${a} ${b} 0 1 0 ${2 * a} 0a${a} ${b} 0 1 0 ${-2 * a} 0`;
const curls = (list: [number, number, number][], f = 'hair'): Shape => ({ d: list.map(([x, y, r]) => c(x, y, r)).join(''), f });

/** Rosto, pescoço e ombros de cada porte. */
export const BODY: Record<Build, { face: string; ears: [number, number, number, number]; neck: string; chin: string; torso: string; eyeY: number; eyeX: number; er: [number, number, number]; mouthY: number; browY: number }> = {
  man: {
    face: 'M32 41C32 26 40 21 50 21C60 21 68 26 68 41C68 50 66.8 56.5 62 61.5C58.5 65.3 54.5 67.6 50 67.6C45.5 67.6 41.5 65.3 38 61.5C33.2 56.5 32 50 32 41Z',
    ears: [31.8, 46, 3.4, 4.8], neck: 'M41.5 58L41.5 76C43 82 57 82 58.5 76L58.5 58Z', chin: 'M41.5 62.5C45 68.5 55 68.5 58.5 62.5L58.5 69C54 74 46 74 41.5 69Z',
    torso: 'M7 101C8 86 20 80.5 33 77.5L41.5 74.5C45 80 55 80 58.5 74.5L67 77.5C80 80.5 92 86 93 101Z', eyeY: 45.5, eyeX: 7.6, er: [4.2, 3.2, 2.6], mouthY: 57.4, browY: 39.4,
  },
  woman: {
    face: 'M33 42C33 27.5 41 22 50 22C59 22 67 27.5 67 42C67 51 64.2 57.6 59.6 62.2C56.2 65.6 53 67.6 50 67.6C47 67.6 43.8 65.6 40.4 62.2C35.8 57.6 33 51 33 42Z',
    ears: [32.9, 47, 2.8, 4], neck: 'M43.5 58L43.5 77C45 82 55 82 56.5 77L56.5 58Z', chin: 'M43.5 63.5C46.5 68.6 53.5 68.6 56.5 63.5L56.5 69C53 73 47 73 43.5 69Z',
    torso: 'M13 101C14 88.5 24 83 36 80L43.5 77C46 81.5 54 81.5 56.5 77L64 80C76 83 86 88.5 87 101Z', eyeY: 46, eyeX: 7.6, er: [4.3, 3.6, 2.8], mouthY: 58, browY: 39.6,
  },
  kid: {
    face: 'M30.5 46C30.5 31 39 25 50 25C61 25 69.5 31 69.5 46C69.5 58 62 69.4 50 69.4C38 69.4 30.5 58 30.5 46Z',
    ears: [30.4, 51, 3.2, 4.4], neck: 'M44.5 62L44.5 79C46 83 54 83 55.5 79L55.5 62Z', chin: 'M44.5 66.4C47 70.4 53 70.4 55.5 66.4L55.5 71C52.5 74 47.5 74 44.5 71Z',
    torso: 'M19 101C20 90 28 85 38 82L44.5 79C47 83 53 83 55.5 79L62 82C72 85 80 90 81 101Z', eyeY: 50, eyeX: 8.7, er: [4.7, 4.3, 3.2], mouthY: 61, browY: 42.6,
  },
  tot: {
    face: 'M28 49C28 32.5 38 26 50 26C62 26 72 32.5 72 49C72 62.5 63 71.8 50 71.8C37 71.8 28 62.5 28 49Z',
    ears: [28.2, 54, 3.2, 4.2], neck: 'M45 66L45 81C47 84 53 84 55 81L55 66Z', chin: 'M45 69.2C47.5 72.6 52.5 72.6 55 69.2L55 73C52.5 75.6 47.5 75.6 45 73Z',
    torso: 'M23 101C24 91.5 31 87 40 84L45 81C47.5 84.5 52.5 84.5 55 81L60 84C69 87 76 91.5 77 101Z', eyeY: 53, eyeX: 9.6, er: [5, 4.8, 3.6], mouthY: 63.4, browY: 45,
  },
};

const collar = (f: string): Shape => ({ d: 'M41.5 74.5L50 84L44.5 90L36 77.5ZM58.5 74.5L50 84L55.5 90L64 77.5Z', f });
const tie = (f: string, dark: string): Shape[] => [{ d: 'M47.4 84.6L52.6 84.6L53.6 88L55 101L45 101L46.4 88Z', f }, { d: 'M47.2 83.8L52.8 83.8L52 88.4L48 88.4Z', f: dark }];
const lapels = (f: string): Shape => ({ d: 'M35 77L42 75L50 101L36 101L30 88L36 86ZM65 77L58 75L50 101L64 101L70 88L64 86Z', f });
const shirtV = (f: string): Shape => ({ d: 'M40 75.5L50 101L60 75.5C56 80.5 44 80.5 40 75.5Z', f });
const roundNeck = (f: string): Shape => ({ d: 'M43 77.5C45.5 83.4 54.5 83.4 57 77.5L59 78.4C57 87 43 87 41 78.4Z', f });

export const LOOKS: Record<string, Look> = {
  // ── Ayrton & Helena ──
  ayrton: {
    build: 'man', skin: '#EDBE98', shade: '#D79F78', hair: '#3A291F', hi: '#5A4232', eye: '#4A3324', bg: '#C9D6E8', glasses: 'rect', brow: 2.5,
    front: [
      { d: 'M31.2 43C28.6 26 36 14.5 51 14.5C64.5 14.5 71.4 25 68.8 43C68.4 38.5 67.4 35 65.2 32.2C57.5 33 48.5 31 43 26.6C41 30 37 32.6 34.6 33.6C32.6 36.4 31.8 39.6 31.2 43Z', f: 'hair' },
      { d: 'M43 26.6C47 20.5 56 17.5 63.5 21C57.5 19.8 49.5 22 45.4 28.2Z', f: 'hi' },
    ],
    top: [{ d: BODY.man.torso, f: '#23406B' }, shirtV('#F7F8FB'), collar('#FFFFFF'), ...tie('#A62639', '#7F1A2A'), lapels('#1B3358')],
  },
  helena: {
    build: 'woman', skin: '#F2CBAA', shade: '#DDA985', hair: '#6E4026', hi: '#935B39', eye: '#5B7A3A', bg: '#E5D6E0',
    back: [{ d: 'M30.5 44C25.5 22 38 12.5 50 12.5C62 12.5 74.5 22 69.5 44C68.5 56 75 66 72.5 80C67 87 60 85 57 80L43 80C40 85 33 87 27.5 80C25 66 31.5 56 30.5 44Z', f: 'hair' }],
    front: [
      { d: 'M32.2 45C28.8 28 37 16 50.5 16C63.5 16 71 28 67.8 45C66.8 38.5 63 32.4 56.6 28.6C50.5 33.6 41 35.4 36.4 36C34.2 38.4 33 41.6 32.2 45Z', f: 'hair' },
      { d: 'M56.6 28.6C52 24 45 23.4 39.5 26.5C45.5 21 54.5 20.6 60.5 25.8C62.5 27.8 64.4 30.6 65.6 33.6C63.2 31 60.2 29.4 56.6 28.6Z', f: 'hi' },
    ],
    top: [{ d: BODY.woman.torso, f: '#8E2F45' }, { d: 'M36 80L43.5 77C46 84 54 84 56.5 77L64 80C60 91 40 91 36 80Z', f: 'skin' }],
    acc: [{ d: c(33.2, 53.5, 1.7) + c(66.8, 53.5, 1.7), f: '#FFFDF6' }],
    over: [{ d: [38.5, 42, 46, 50, 54, 58, 61.5].map((x, i) => c(x, 81.6 + [0, 2.6, 4.2, 4.8, 4.2, 2.6, 0][i], 1.35)).join(''), f: '#FFFDF6', s: '#D9CFC0', w: 0.3 }],
  },
  miguel: {
    build: 'kid', skin: '#F0C5A2', shade: '#DBA57E', hair: '#4A3022', hi: '#6B4833', eye: '#4F6B38', bg: '#CFE0EE',
    front: [
      { d: 'M30 50C25.5 30 36 18.5 51 18.5C66 18.5 74.5 30 70 50C69.4 44.6 68.2 41 65.6 38C57 38.4 47.5 36 42.5 31.6C40.5 35 36.5 38.2 33.6 39.6C31.4 42.6 30.6 46 30 50Z', f: 'hair' },
      { d: 'M42.5 31.6C47 25.5 57 23 65 27.4C58 26 50 27.8 45 33.2Z', f: 'hi' }, { d: 'M48 19C47 15.6 50 13.6 53 14.4C51.4 15.6 51.2 17.2 52 19Z', f: 'hair' },
    ],
    top: [{ d: BODY.kid.torso, f: '#F4F6FA' }, { d: 'M21 93C35 89.5 65 89.5 79 93L80.4 97C65 93.4 35 93.4 19.6 97ZM30.5 84.8C42 88 58 88 69.5 84.8L74 87.4C60 91 40 91 26 87.4Z', f: '#2F5D9B' }, roundNeck('#2F5D9B')],
  },
  heloisa: {
    build: 'tot', skin: '#F4CFB0', shade: '#E0AF8C', hair: '#7B4A2C', hi: '#A26A44', eye: '#5B7A3A', bg: '#F3D9E0',
    back: [curls([[21.5, 51, 7.5], [18.5, 61, 6.5], [78.5, 51, 7.5], [81.5, 61, 6.5]]), { d: 'M27.5 51C22 28 36 19 50 19C64 19 78 28 72.5 51Z', f: 'hair' }],
    front: [
      { d: 'M27.4 53C23 31 35 20 50 20C65 20 77 31 72.6 53C71.6 45 67.5 39 60 36C52 40.5 40 41.5 33.4 41C30 44 28.4 48 27.4 53Z', f: 'hair' },
      { d: 'M60 36C54 30.5 45 30 38 33.4C45 27.4 56 27.4 63 33C66 35.6 68.6 38.8 70 42.2C67.4 39 64 37 60 36Z', f: 'hi' },
    ],
    top: [{ d: BODY.tot.torso, f: '#E58FA5' }, roundNeck('#FFFFFF')],
    acc: [{ d: 'M25 44L17.5 39.5L18.5 48.5ZM25 44L31 38.6L32 47.4ZM75 44L82.5 39.5L81.5 48.5ZM75 44L69 38.6L68 47.4Z', f: '#D94F70' }, { d: c(25, 44, 2.2) + c(75, 44, 2.2), f: '#B83A5A' }],
  },
  // ── Beto & Clara ──
  beto: {
    build: 'man', skin: '#D9A077', shade: '#BD8158', hair: '#2B201A', hi: '#4A392F', eye: '#3A2417', bg: '#EBDCBF', glasses: 'round', beard: 'short', brow: 2.7,
    front: [curls([[33.5, 36, 4.6], [34.8, 29.5, 5.6], [40.4, 23.6, 6.4], [48, 20.4, 7], [56.4, 20.8, 6.8], [63.4, 25, 6.2], [66.4, 32, 5.2], [67, 37.8, 3.8]]), curls([[42.5, 21, 3], [52, 17.6, 3.2], [61, 22, 2.8]], 'hi')],
    top: [{ d: BODY.man.torso, f: '#8A5A22' }, shirtV('#F4EBD6'), collar('#FBF4E3'), lapels('#74491A'), { d: 'M50 88v13', s: '#C9B48C', w: 0.8 }, { d: c(50, 90, 0.9) + c(50, 95.6, 0.9), f: '#B79B68' }],
  },
  clara: {
    build: 'woman', skin: '#E0AE87', shade: '#C68D65', hair: '#221B1D', hi: '#43383B', eye: '#3A2417', bg: '#CDE3E4',
    back: [{ d: 'M29.5 44C24 22 37 12.5 50 12.5C63 12.5 76 22 70.5 44C74.5 50 72 56 75.5 62C77 70 70.5 76 63 73.5L37 73.5C29.5 76 23 70 24.5 62C28 56 25.5 50 29.5 44Z', f: 'hair' }],
    front: [
      { d: 'M50 24.6C42.5 27 36.6 35 34.4 48C31.6 44 30 38 31.4 31C33.4 21 41 15.6 50 15.6C59 15.6 66.6 21 68.6 31C70 38 68.4 44 65.6 48C63.4 35 57.5 27 50 24.6Z', f: 'hair' },
      { d: 'M50 24.6C44 22 38 25.4 34.6 31C37 23.6 43.4 19.4 50 20.4C56.6 19.4 63 23.6 65.4 31C62 25.4 56 22 50 24.6Z', f: 'hi' },
    ],
    top: [{ d: BODY.woman.torso, f: '#FBFCFE' }, { d: 'M40 78.6L50 97L60 78.6C56 82.8 44 82.8 40 78.6Z', f: '#5FA7B4' }, { d: 'M36 80L41 78L50 101L42 101L33 90L38.6 88.4ZM64 80L59 78L50 101L58 101L67 90L61.4 88.4Z', f: '#E3E8F0' }],
    over: [{ d: 'M39.4 78.4C35 90 40 96 45 96.6M60.6 78.4C65 88 63 92 61 94', s: '#3B4657', w: 1.7 }, { d: c(46.6, 97, 2.4), f: '#9AA6B8', s: '#3B4657', w: 0.8 }],
    acc: [{ d: c(33.2, 53.6, 1.2) + c(66.8, 53.6, 1.2), f: '#E2B33C' }],
  },
  gael: {
    build: 'kid', skin: '#DDA880', shade: '#C28860', hair: '#2E221B', hi: '#4E3C31', eye: '#3A2417', bg: '#F0E1BB', freckles: true,
    front: [curls([[31, 44, 4.4], [31.6, 36.4, 5.8], [37, 29.2, 6.6], [45, 24.6, 7.2], [54.6, 24.4, 7.2], [62.8, 29, 6.6], [68, 36.2, 5.8], [69, 44, 4.4]]), curls([[40, 26, 3], [50, 21.4, 3.2], [60, 25.8, 3]], 'hi')],
    top: [{ d: BODY.kid.torso, f: '#E0A326' }, roundNeck('#B9801A'), { d: 'M46 91h8v3.2h-8z', f: '#FFF3D2' }],
  },
  laura: {
    build: 'tot', skin: '#E6B48E', shade: '#CC946C', hair: '#33251D', hi: '#56433A', eye: '#3A2417', bg: '#FBE6C2',
    back: [curls([[27, 46, 6.6], [26, 56, 5.4], [73, 46, 6.6], [74, 56, 5.4]])],
    front: [curls([[29.6, 42.6, 5.4], [32.6, 34.6, 6.4], [39.6, 28.6, 6.8], [49, 26, 7.2], [58.8, 28, 6.8], [66.6, 34, 6.4], [70.4, 42, 5.4]]), curls([[43, 27, 2.8], [54, 24.6, 2.8]], 'hi')],
    top: [{ d: BODY.tot.torso, f: '#F2C14E' }, roundNeck('#FFFFFF')],
    acc: [{ d: 'M62 27L54.4 20.6L55 31ZM62 27L69.8 21L69 31.4Z', f: '#D9534F' }, { d: c(62, 27, 2.3), f: '#B23A37' }],
  },
  // ── José & Beatriz ──
  jose: {
    build: 'man', skin: '#E8B88F', shade: '#CF986D', hair: '#26262B', hi: '#4C4D55', eye: '#33261C', bg: '#CFE0CF', beard: 'mustache', brow: 2.8,
    front: [
      { d: 'M31.4 42C28.8 25 37 14 50 14C63 14 71.2 25 68.6 42C68 35.6 65.6 30 61.6 27C54.5 24 45.5 24 38.4 27C34.4 30 32 35.6 31.4 42Z', f: 'hair' },
      { d: 'M38.4 27C42.5 21 57.5 21 61.6 27C54.5 24 45.5 24 38.4 27Z', f: 'hi' },
      { d: 'M31.4 46C30.4 39 31.6 33.4 34.8 29.6C34 35 34 40.6 33.6 46ZM68.6 46C69.6 39 68.4 33.4 65.2 29.6C66 35 66 40.6 66.4 46Z', f: '#A7A8AE' },
    ],
    top: [{ d: BODY.man.torso, f: '#F3F5F2' }, { d: 'M12 101C13 90 22 84 32 80.4L40 77.4L50 95L60 77.4L68 80.4C78 84 87 90 88 101Z', f: '#2E6B3E' }, collar('#FFFFFF'), ...tie('#D4A017', '#A97C0C'), { d: 'M32 80.4L40 77.4L50 95L48 101Z M68 80.4L60 77.4L50 95L52 101Z', f: '#255833' }],
  },
  beatriz: {
    build: 'woman', skin: '#F5D3B5', shade: '#E0B08D', hair: '#D7A03E', hi: '#EDC46E', eye: '#3E6E8E', bg: '#DCE6F0', glasses: 'rect',
    back: [{ d: 'M29 43C25 21 38 12.5 50 12.5C62 12.5 75 21 71 43C73.5 52 73 60 71 67.4C66.5 70 61.5 68.6 59 65L41 65C38.5 68.6 33.5 70 29 67.4C27 60 26.5 52 29 43Z', f: 'hair' }],
    front: [
      { d: 'M32.2 45C28.4 27 38 16 50 16C62 16 71.6 27 67.8 45C67 41 65.8 38.4 63.6 36.6C55 38.4 45 38.4 36.4 36.6C34.2 38.4 33 41 32.2 45Z', f: 'hair' },
      { d: 'M36.4 36.6C36 30 41 24 49 23.4C43 27 40.6 31.6 41 37.4ZM52 37.8C52 32 54.6 27 59 25C57 29 57 33 58.6 37.4Z', f: 'hi' },
    ],
    top: [{ d: BODY.woman.torso, f: '#2B3A4E' }, { d: 'M42.5 73L57.5 73L58.6 80C55 84 45 84 41.4 80Z', f: '#3A4C64' }],
    over: [{ d: 'M50 84.5v7', s: '#E2B33C', w: 0.8 }, { d: c(50, 92.6, 1.7), f: '#E2B33C' }],
  },
  arthur: {
    build: 'kid', skin: '#EDC09A', shade: '#D59F77', hair: '#28241F', hi: '#4B453E', eye: '#33261C', bg: '#D3E5D6',
    front: [
      { d: 'M29.8 51C25 30 35.5 19 50 19C64.5 19 75 30 70.2 51C69.6 45.6 68.6 42.6 66.8 40.4C62 41.6 56 39.6 53 35.6C49.5 39.6 40 42 33.4 40.4C31.4 42.8 30.4 46.4 29.8 51Z', f: 'hair' },
      { d: 'M36 31C40 25 48 23.4 54 25C47.6 25.4 41.4 28 38 33.6Z', f: 'hi' },
    ],
    top: [{ d: BODY.kid.torso, f: '#2F7A47' }, { d: 'M43 77.5L50 86L45.4 89L38.4 80.6ZM57 77.5L50 86L54.6 89L61.6 80.6Z', f: '#24613A' }, { d: 'M50 86v7', s: '#24613A', w: 1 }, { d: c(50, 89.6, 0.8) + c(50, 93, 0.8), f: '#F5F5F0' }],
  },
  cecilia: {
    build: 'kid', skin: '#F6D6BA', shade: '#E1B391', hair: '#DDAA48', hi: '#F1CD7D', eye: '#3E7E9E', bg: '#E2ECD2',
    back: [
      { d: 'M29.5 51C24 29 36 18 50 18C64 18 76 29 70.5 51Z', f: 'hair' },
      { d: e(27, 62, 4.6, 4.4) + e(25.4, 69.4, 4.3, 4.2) + e(25, 76.4, 3.9, 3.9) + e(73, 62, 4.6, 4.4) + e(74.6, 69.4, 4.3, 4.2) + e(75, 76.4, 3.9, 3.9), f: 'hair' },
    ],
    front: [
      { d: 'M29.4 53C25 32 36 19 50 19C64 19 75 32 70.6 53C69.6 45 66 38.6 58 35.4C50 41 38 42.4 33 42C31 44.6 30 48.4 29.4 53Z', f: 'hair' },
      { d: 'M58 35.4C53 30.4 45 29.6 38.6 32.6C45 26.8 55 26.6 61.4 31.8C64.4 34.2 66.8 37.4 68.2 41C65.4 37.8 62 36 58 35.4Z', f: 'hi' },
    ],
    top: [{ d: BODY.kid.torso, f: '#9BC26A' }, { d: 'M38 82L44.5 79C47 84 53 84 55.5 79L62 82C58.5 90 41.5 90 38 82Z', f: '#FFFFFF' }],
    acc: [{ d: e(25.2, 81.6, 2.8, 2) + e(74.8, 81.6, 2.8, 2), f: '#D94F70' }, { d: 'M26 58C28.4 60 28.4 60 29 62M24 66C26.4 67.4 27.4 68 28 70M74 58C71.6 60 71.6 60 71 62M76 66C73.6 67.4 72.6 68 72 70', s: 'hi', w: 1 }],
  },
  // ── Alice & Lucas ──
  alice: {
    build: 'woman', skin: '#EBC29E', shade: '#D39F79', hair: '#33211A', hi: '#5A4034', eye: '#4A3324', bg: '#E4D3E2',
    back: [curls([[50, 13.4, 8.4]]), { d: 'M31 46C26.6 25 38 15 50 15C62 15 73.4 25 69 46Z', f: 'hair' }],
    front: [
      { d: 'M32.4 46C28.6 28 38 16.6 50 16.6C62 16.6 71.4 28 67.6 46C66.8 37.6 62.6 30 53.6 27C49.6 32 40.6 35 36.4 36.4C34 39 33 42.4 32.4 46Z', f: 'hair' },
      { d: 'M53.6 27C49 23.4 43 24 38.4 27.4C43 21.6 51.6 20.6 57.6 24.6C61.6 27.4 64.6 31.6 66 36.4C63 31.6 58.8 28.4 53.6 27Z', f: 'hi' }, { d: 'M43.6 10.6C46 7.4 53 7 56 10.4C52 9.4 47 9.6 43.6 10.6Z', f: 'hi' },
    ],
    top: [{ d: BODY.woman.torso, f: '#6B2D5C' }, { d: 'M40 78.6L50 98L60 78.6C56 82.8 44 82.8 40 78.6Z', f: '#FFFFFF' }, { d: 'M36 80L41 78L50 101L38 101L31 89L37.6 87.6ZM64 80L59 78L50 101L62 101L69 89L62.4 87.6Z', f: '#54224A' }],
    acc: [{ d: c(33, 53.4, 1.5) + c(67, 53.4, 1.5), f: '#E2B33C' }],
    over: [{ d: c(37.4, 92.4, 1.6), f: '#E2B33C' }],
  },
  lucas: {
    build: 'man', skin: '#DDA67B', shade: '#C0865B', hair: '#3E2C20', hi: '#5E4735', eye: '#3A2A1C', bg: '#D5DBC5', brow: 2.9,
    front: [
      { d: 'M31.6 41C29.6 25 38 17 50 17C62 17 70.4 25 68.4 41C67.6 35.6 66 32 63.4 29.6C59 28 41 28 36.6 29.6C34 32 32.4 35.6 31.6 41Z', f: 'hair' },
      { d: 'M38 24.4C42 20.6 58 20.6 62 24.4C56 22.6 44 22.6 38 24.4Z', f: 'hi' },
    ],
    top: [{ d: BODY.man.torso, f: '#4C5B3A' }, shirtV('#D9D2B4'), collar('#E6E0C6'), ...tie('#2F3A24', '#232C1A'), lapels('#3F4C30')],
    over: [
      { d: 'M14 86.6L28 80.8L30.6 85L17 91ZM86 86.6L72 80.8L69.4 85L83 91Z', f: '#D4A017' },
      { d: 'M68 92h5v2.6h-5z', f: '#A62639' }, { d: 'M73 92h5v2.6h-5z', f: '#2F5D9B' }, { d: 'M68 94.9h5v2.6h-5z', f: '#D4A017' }, { d: 'M73 94.9h5v2.6h-5z', f: '#F4F4F0' },
    ],
  },
  theo: {
    build: 'kid', skin: '#E4B187', shade: '#CA9067', hair: '#38271D', hi: '#5C4535', eye: '#3A2A1C', bg: '#E3DAEE',
    front: [
      { d: 'M30 49C26 31 36 20 50 20C64 20 74 31 70 49C69.2 43 67.6 39 65 36.4L60.6 38.6L57.6 35L52 38.4L48 34.6L42.6 38.4L39.6 35.4L34.8 38.6C32 41.6 30.8 45 30 49Z', f: 'hair' },
      { d: 'M52 20.4C51 15.4 54.6 12.8 58.6 13.6C56.4 15 56 17.6 57.4 21Z', f: 'hair' }, { d: 'M37 29.6C41 24.8 48 23.2 54 24C48 25 42.6 27.4 39.4 31.6Z', f: 'hi' },
    ],
    top: [{ d: BODY.kid.torso, f: '#B8323F' }, roundNeck('#FFFFFF'), { d: 'M47.4 89.6L51.6 88L51.6 98L48.6 98L48.6 92L47.4 92.4Z', f: '#FFFFFF' }],
  },
  maite: {
    build: 'tot', skin: '#F0C7A4', shade: '#D9A47E', hair: '#4A3022', hi: '#6E4C38', eye: '#4A3324', bg: '#EADCF3',
    front: [
      { d: 'M46.6 27C40 20 39 13.4 42.4 9.4C44.6 12 46.4 13 47.6 11.8C47.4 8.6 49 6 51.6 5C51.6 9 53.6 11 57.6 9.8C60 14.4 58.6 21 53.4 27Z', f: 'hair' },
      { d: 'M27.8 51C24.6 33 36 23 50 23C64 23 75.4 33 72.2 51C70.8 43 66 37 59 34.6C54 38.6 46 38.6 41 34.6C34 37 29.2 43 27.8 51Z', f: 'hair' },
      { d: 'M36 31.6C40 27.6 46 26 50 26.4C45.4 28 41.4 30.4 39 33.6Z', f: 'hi' },
    ],
    top: [{ d: BODY.tot.torso, f: '#B79AD6' }, roundNeck('#FFFFFF'), { d: c(50, 91.6, 1.3) + c(50, 96.6, 1.3), f: '#FFFFFF' }],
    acc: [{ d: e(50, 24.6, 4.4, 2.1), f: '#D94F70' }],
  },
  // ── Maria & Gabriel ──
  maria: {
    build: 'woman', skin: '#F1C6A3', shade: '#D9A37E', hair: '#8F3B1C', hi: '#B85A30', eye: '#5C6B2E', bg: '#F4DAC6',
    back: [curls([[30, 29, 9], [25, 40, 9.4], [25, 52.6, 9.4], [29.6, 64, 9], [70, 29, 9], [75, 40, 9.4], [75, 52.6, 9.4], [70.4, 64, 9], [39.6, 20, 9.4], [50, 16.4, 10], [60.4, 20, 9.4], [36, 71, 6.6], [64, 71, 6.6]])],
    front: [curls([[34.6, 35.6, 4.8], [37.4, 29, 5.6], [44, 25, 5.8], [51.6, 24, 5.8], [58.8, 26.6, 5.6], [64, 32, 5], [66, 38, 3.8]]), curls([[29, 34, 3.2], [41, 21.6, 3.4], [56, 18.4, 3.6], [72, 36, 3.2], [24.4, 48, 3], [75.6, 50, 3]], 'hi')],
    top: [{ d: BODY.woman.torso, f: '#C5562C' }, { d: 'M36 80L43.5 77C46 84 54 84 56.5 77L64 80C59 89.6 41 89.6 36 80Z', f: 'skin' }, { d: 'M37 90h26v11h-26zM31 81.6L36 80L40 90.6L37 91ZM69 81.6L64 80L60 90.6L63 91Z', f: '#FFF6E6' }],
    over: [{ d: c(45, 96, 1.2) + c(50, 94.4, 1.2) + c(55, 96, 1.2), f: '#C5562C' }],
  },
  gabriel: {
    build: 'man', skin: '#E9BB93', shade: '#CF9A70', hair: '#7E4526', hi: '#A2623C', eye: '#4B5B2A', bg: '#F1E3CE', beard: 'short', brow: 2.6,
    front: [{ d: 'M31.6 45C30 36 31.4 30 34.4 27L65.6 27C68.6 30 70 36 68.4 45C67.6 40 66.6 36.6 65 34L35 34C33.4 36.6 32.4 40 31.6 45Z', f: 'hair' }],
    hat: [
      { d: 'M33.6 30.6C22.6 30.6 20 17.6 29.6 13.6C30.4 4.6 42 1.6 50 6C58 1.6 69.6 4.6 70.4 13.6C80 17.6 77.4 30.6 66.4 30.6Z', f: '#FFFFFF' },
      { d: 'M33.4 26.6L66.6 26.6L66 34.4C56 36.4 44 36.4 34 34.4Z', f: '#EEF0F4' }, { d: 'M41 26C40 20.6 38.6 17.6 36.6 15M50 26L50 14.6M59 26C60 20.6 61.4 17.6 63.4 15', s: '#D5DAE3', w: 1.2 },
    ],
    top: [{ d: BODY.man.torso, f: '#FBFCFE' }, { d: 'M41 75.6C45 81.4 55 81.4 59 75.6L62.6 78C57 88.6 43 88.6 37.4 78Z', f: '#C5562C' }, { d: 'M50 86v15M42 88.6h.1M42 94.6h.1M58 88.6h.1M58 94.6h.1', s: '#C2C9D6', w: 1.4 }, { d: c(42.4, 91, 1.1) + c(42.4, 97, 1.1) + c(57.6, 91, 1.1) + c(57.6, 97, 1.1), f: '#8C96A8' }],
  },
  davi: {
    build: 'kid', skin: '#F1C8A6', shade: '#D9A682', hair: '#8A4424', hi: '#B2683E', eye: '#5C6B2E', bg: '#F6DFCB', freckles: true,
    front: [
      { d: 'M30 49C24.6 32 35 19 50 19C65 19 75.4 32 70 49C69 44 67.4 41 65 39C62 40 59.6 38.6 58.4 36C55.6 39.4 50.6 39.8 47.6 37C44.4 40.4 38.4 41 35 39.4C32.4 41.6 30.8 45 30 49Z', f: 'hair' },
      { d: 'M36 31C39.4 25.6 46 23 53 23.8C47 25.4 42 28.4 39.6 33Z M57 25.4C61.4 26.8 64.6 30 66.4 34C63.4 30.8 60.4 29 56.6 28.4Z', f: 'hi' },
    ],
    top: [{ d: BODY.kid.torso, f: '#E27A3A' }, roundNeck('#FFF3E4'), { d: 'M25 88.4C40 92 60 92 75 88.4L77 91.6C60 95.4 40 95.4 23 91.6Z', f: '#FFF3E4' }],
  },
  liz: {
    build: 'tot', skin: '#F6D0B2', shade: '#E0AD8C', hair: '#A14E28', hi: '#C97845', eye: '#5C6B2E', bg: '#FBE0D0', freckles: true,
    back: [curls([[25, 44, 7.6], [22, 55, 7.4], [24, 66, 7], [30, 74, 5.8], [75, 44, 7.6], [78, 55, 7.4], [76, 66, 7], [70, 74, 5.8]]), { d: 'M28 50C24 30 36 20 50 20C64 20 76 30 72 50Z', f: 'hair' }],
    front: [
      { d: 'M27.6 52C24 32 35.6 21.6 50 21.6C64.4 21.6 76 32 72.4 52C71 44.6 67.4 40 62 37.6C58 41 53.4 41 50.6 38C46 42 38 42.4 34 40.6C30.8 43.6 28.8 47.4 27.6 52Z', f: 'hair' },
      { d: 'M38 31C42 28 47 27.4 51 28.6C46 29.6 42.6 31.6 40.6 34.6Z', f: 'hi' },
    ],
    top: [{ d: BODY.tot.torso, f: '#3E8E8B' }, roundNeck('#FFFFFF')],
    acc: [{ d: 'M29 38.6C33 27.4 41 23 50 23C59 23 67 27.4 71 38.6L68.6 40.4C64.6 30.8 58 27 50 27C42 27 35.4 30.8 31.4 40.4Z', f: '#F2C14E' }],
  },
  // ── Flávia & Rafael ──
  flavia: {
    build: 'woman', skin: '#E3B188', shade: '#C98F66', hair: '#59361F', hi: '#7D5234', eye: '#4B6B3A', bg: '#CFE4DC',
    back: [{ d: 'M30.4 46C26 24 38 13.6 50 13.6C62 13.6 74 24 69.6 46C70.4 54 68 62 63 66L40 66C33 62 30.4 54 30.4 46Z', f: 'hair' }],
    front: [
      { d: 'M32.2 46C28.4 28 37.6 16 50 16C62.4 16 71.6 28 67.8 46C67 38 63.4 31.4 45.6 27C42.4 31.4 38.4 34.6 36 36.4C34 39 33 42.4 32.2 46Z', f: 'hair' },
      { d: 'M45.6 27C49.6 22 58 21.6 63.4 27.6C65.4 30 66.8 33 67.4 36.4C63 31 55.6 28.4 45.6 27Z', f: 'hi' },
    ],
    top: [{ d: BODY.woman.torso, f: '#3E7A74' }, { d: 'M43.5 77L50 87L45 92.6L36.4 80ZM56.5 77L50 87L55 92.6L63.6 80Z', f: '#336660' }, { d: 'M50 87v14', s: '#2B5650', w: 0.9 }, { d: c(50, 92, 0.9) + c(50, 97.6, 0.9), f: '#F1E3C0' }],
    acc: [{ d: e(69.4, 60, 4.6, 4.8) + e(71, 68, 4.4, 4.7) + e(71.2, 76, 4.1, 4.5) + e(70, 83.4, 3.7, 4.2) + 'M67.4 87L72.4 87L71.4 93.6L68 93.6Z', f: 'hair' }, { d: 'M66.4 57.4C69 59.4 71.4 60 73.6 60.4M67.6 65.6C70 67.4 72.6 68 75 68.4M67.8 73.6C70 75.4 72.6 76 74.8 76.4', s: 'hi', w: 1.1 }, { d: 'M66.8 86h6.4v2.2h-6.4z', f: '#D4A017' }, { d: c(33.2, 53.6, 1.2), f: '#E2B33C' }],
  },
  rafael: {
    build: 'man', skin: '#D79B6E', shade: '#B97C50', hair: '#3F2B1D', hi: '#604632', eye: '#3A2A1C', bg: '#DDE6C6', beard: 'stubble', brow: 2.7,
    front: [{ d: 'M31.6 46C30 37 31.4 31 34.4 28L65.6 28C68.6 31 70 37 68.4 46C67.6 41 66.6 37.4 65 34.6L35 34.6C33.4 37.4 32.4 41 31.6 46Z', f: 'hair' }],
    hat: [
      { d: e(50, 30, 35, 6.6), f: '#D9B566' }, { d: 'M34 29.6C34 13.6 39.4 8 50 8C60.6 8 66 13.6 66 29.6C58 32.6 42 32.6 34 29.6Z', f: '#EBCB82' },
      { d: 'M34.2 24.4C43 27.6 57 27.6 65.8 24.4L66 29.6C58 32.6 42 32.6 34 29.6Z', f: '#7A4A22' }, { d: 'M40 12.6C44 15.6 56 15.6 60 12.6', s: '#CDA95A', w: 1.1 },
    ],
    top: [{ d: BODY.man.torso, f: '#B5432F' }, { d: 'M20 82.4v18.6M33 78v23M67 78v23M80 82.4v18.6M9 92h82', s: '#7F2A1C', w: 2.4, o: 0.75 }, { d: 'M26.6 80v21M73.4 80v21M8 97h84M14 86.6h72', s: '#F3D9B8', w: 0.9, o: 0.8 }, collar('#C7543E'), { d: 'M50 84v17', s: '#7F2A1C', w: 1 }],
  },
  noah: {
    build: 'kid', skin: '#EBBE96', shade: '#D29D74', hair: '#A9793E', hi: '#CDA066', eye: '#4B6B3A', bg: '#DCEAD0',
    front: [
      { d: 'M30 50C25.4 31 35.6 19 50 19C64.4 19 74.6 31 70 50C69 44.4 67.6 41 65.4 38.6C58 40.6 52 38 49 33.4C46 38 39.6 41 34 40C31.8 42.8 30.6 46.2 30 50Z', f: 'hair' },
      { d: 'M49 33.4C52 27.4 59.4 25.6 65.4 30C60 29.4 55 31.4 52 36ZM37 30.6C40 26 45 23.8 50 24C45.6 26 41.8 29 39.8 33.4Z', f: 'hi' },
    ],
    top: [{ d: BODY.kid.torso, f: '#E9EEF3' }, roundNeck('#C9D3DE'), { d: 'M33 83.6L38 82L40.4 101L34 101Z', f: '#3F6C9C' }, { d: 'M67 83.6L62 82L59.6 101L66 101Z', f: '#3F6C9C' }, { d: 'M37 92h26v9h-26z', f: '#3F6C9C' }, { d: c(37.6, 91.6, 1.4) + c(62.4, 91.6, 1.4), f: '#E2B33C' }],
  },
  antonella: {
    build: 'tot', skin: '#EFC4A0', shade: '#D8A27B', hair: '#7A4E2B', hi: '#A1744A', eye: '#4B6B3A', bg: '#F0E6CB',
    back: [{ d: 'M27 50C21.6 29 36 20 50 20C64 20 78.4 29 73 50C75 58 74 64 71 68.6C66 71 62 69 60 66L40 66C38 69 34 71 29 68.6C26 64 25 58 27 50Z', f: 'hair' }],
    front: [
      { d: 'M27.6 52C23.4 32 35.4 21.4 50 21.4C64.6 21.4 76.6 32 72.4 52C71.4 47 70 44 67.8 42C56 44 44 44 32.2 42C30 44 28.6 47 27.6 52Z', f: 'hair' },
      { d: 'M36.6 42.6C36 36 40.4 30.4 47.6 29.4C42.4 33 40.6 37.4 41.4 43Z', f: 'hi' },
    ],
    top: [{ d: BODY.tot.torso, f: '#F7F4EA' }, { d: 'M37 85.4L41.6 83.4L43.6 101L36.4 101Z', f: '#7FA65A' }, { d: 'M63 85.4L58.4 83.4L56.4 101L63.6 101Z', f: '#7FA65A' }, { d: 'M39.6 93h20.8v8h-20.8z', f: '#7FA65A' }],
    acc: [{ d: [0, 1, 2, 3, 4].map((k) => c(66 + 3.3 * Math.cos(k * 1.2566 - 1.57), 33 + 3.3 * Math.sin(k * 1.2566 - 1.57), 2.4)).join(''), f: '#FFFFFF', s: '#E7DCC0', w: 0.3 }, { d: c(66, 33, 1.9), f: '#F2B632' }],
  },
};

['heloisa', 'laura', 'cecilia', 'maite', 'liz', 'antonella'].forEach((id) => { LOOKS[id].girl = true; });

/** Avatares do aluno: variações próprias, para ninguém se confundir com o elenco. */
const tee = (b: Build, f: string, trim: string): Shape[] => [{ d: BODY[b].torso, f }, roundNeck(trim)];
const polo = (b: Build, f: string, trim: string): Shape[] => [{ d: BODY[b].torso, f }, shirtV(trim), collar(trim)];
const me = (base: string, o: Partial<Look>): Look => ({ ...LOOKS[base], acc: undefined, over: undefined, hat: undefined, beard: undefined, glasses: undefined, freckles: undefined, ...o });
Object.assign(LOOKS, {
  'me-m1': me('ayrton', { skin: '#C98F66', shade: '#AD7349', hair: '#241C18', hi: '#40342D', eye: '#33211A', bg: '#D6E4D2', top: polo('man', '#2F7A50', '#F4F7F2') }),
  'me-m2': me('lucas', { skin: '#F2CDAE', shade: '#DBAA85', hair: '#B5853F', hi: '#D6AC68', eye: '#4B7FA6', bg: '#F3E4C4', top: tee('man', '#2C5C9A', '#1F4577') }),
  'me-m3': me('beto', { skin: '#8E5B3C', shade: '#74462B', hair: '#1D1512', hi: '#372A24', eye: '#2A1A12', bg: '#F0D9C6', top: polo('man', '#D4A017', '#FFF8E4') }),
  'me-m4': me('jose', { skin: '#EDC3A0', shade: '#D49F79', hair: '#B9BBC2', hi: '#E1E3E8', eye: '#4A5A6E', bg: '#D3DDEA', beard: 'mustache', glasses: 'rect', top: polo('man', '#6B7A8F', '#FFFFFF') }),
  'me-f1': me('helena', { skin: '#C98F66', shade: '#AD7349', hair: '#231A1A', hi: '#41302F', eye: '#33211A', bg: '#F6DDD3', top: tee('woman', '#C4553D', '#A23F2A') }),
  'me-f2': me('clara', { skin: '#F6D6BC', shade: '#E2B493', hair: '#C6943F', hi: '#E4BC6E', eye: '#4B7FA6', bg: '#D5E6EE', top: tee('woman', '#2F7F8C', '#FFFFFF') }),
  'me-f3': me('alice', { skin: '#8E5B3C', shade: '#74462B', hair: '#1D1512', hi: '#3B2C25', eye: '#2A1A12', bg: '#F3E6BE', top: tee('woman', '#7A3F7D', '#F3E9F4') }),
  'me-f4': me('beatriz', { skin: '#F0CBAC', shade: '#D9A884', hair: '#C2C4CB', hi: '#E8EAEE', eye: '#5A6B4A', bg: '#E4DCEC', glasses: 'round', top: tee('woman', '#8E2F45', '#FFFFFF') }),
  'me-b1': me('miguel', { skin: '#C98F66', shade: '#AD7349', hair: '#231A16', hi: '#40322B', eye: '#33211A', bg: '#D9EBD6', top: tee('kid', '#D94F3D', '#A83527') }),
  'me-b2': me('noah', { skin: '#8E5B3C', shade: '#74462B', hair: '#1D1512', hi: '#3B2C25', eye: '#2A1A12', bg: '#CFE3F0', top: tee('kid', '#F2B632', '#C98E17') }),
  'me-g1': me('cecilia', { skin: '#C98F66', shade: '#AD7349', hair: '#2A1C17', hi: '#4C362D', eye: '#33211A', bg: '#F7DCE4', girl: true, top: tee('kid', '#7C5BA6', '#FFFFFF') }),
  'me-g2': me('cecilia', { skin: '#F3CDB0', shade: '#DDA986', hair: '#A1532B', hi: '#C97D4C', eye: '#5C7B3A', bg: '#DDEBCB', girl: true, freckles: true, top: tee('kid', '#3E9E8A', '#FFFFFF') }),
} satisfies Record<string, Look>);
/** Avatares oferecidos no começo, conforme quem estuda. */
export const AVATARS = { adult: { M: ['me-m1', 'me-m2', 'me-m3', 'me-m4'], F: ['me-f1', 'me-f2', 'me-f3', 'me-f4'] }, child: { M: ['me-b1', 'me-b2'], F: ['me-g1', 'me-g2'] } } as const;
export const avatarOf = (p: { avatar?: string; isChild: boolean; sex: 'M' | 'F' }) => (p.avatar && LOOKS[p.avatar] ? p.avatar : AVATARS[p.isChild ? 'child' : 'adult'][p.sex][0]);

/** Trajes da Loja de Talentos: trocam a roupa (e o chapéu) de toda a família. */
export function outfitTop(build: Build, outfit: Outfit, sex: 'M' | 'F'): { top: Shape[]; over?: Shape[]; hat?: Shape[] } {
  const b = BODY[build]; const t = b.torso; const adult = build === 'man' || build === 'woman';
  const k = adult ? 0 : 3; // crianças: gola um pouco mais baixa
  const v = (f: string): Shape => ({ d: `M${40 + k} ${75.5 + k}L50 101L${60 - k} ${75.5 + k}C56 ${80.5 + k} 44 ${80.5 + k} ${40 + k} ${75.5 + k}Z`, f });
  const lap = (f: string): Shape => ({ d: `M${35 + k} ${77.5 + k}L${42 + k} ${75 + k}L50 101L38 101L32 ${89 + k}L38 ${87 + k}ZM${65 - k} ${77.5 + k}L${58 - k} ${75 + k}L50 101L62 101L68 ${89 + k}L62 ${87 + k}Z`, f });
  const bow = (f: string, dk: string): Shape[] => [{ d: `M50 ${83 + k}L42.6 ${79.4 + k}L42.6 ${87 + k}ZM50 ${83 + k}L57.4 ${79.4 + k}L57.4 ${87 + k}Z`, f }, { d: c(50, 83 + k, 1.7), f: dk }];
  const pearls = (y: number): Shape => ({ d: [42, 44.6, 47.2, 50, 52.8, 55.4, 58].map((x, i) => c(x, y + [0, 2, 3.2, 3.6, 3.2, 2, 0][i], 1.15)).join(''), f: '#FFFDF6', s: '#D9CFC0', w: 0.3 });
  const straw: Shape[] = [
    { d: e(50, build === 'man' ? 29 : adult ? 28 : 33, adult ? 34 : 35, 6.2), f: '#D9B566' },
    { d: adult ? 'M34 28.6C34 13 39.4 8 50 8C60.6 8 66 13 66 28.6C58 31.6 42 31.6 34 28.6Z' : 'M32.6 33C32.6 18 39 12.6 50 12.6C61 12.6 67.4 18 67.4 33C58.6 36 41.4 36 32.6 33Z', f: '#EBCB82' },
    { d: adult ? 'M34.2 23.4C43 26.6 57 26.6 65.8 23.4L66 28.6C58 31.6 42 31.6 34 28.6Z' : 'M32.8 27.6C42 31 58 31 67.2 27.6L67.4 33C58.6 36 41.4 36 32.6 33Z', f: sex === 'M' ? '#7A4A22' : '#A62639' },
  ];
  if (outfit === 'outfit-sunday') {
    return sex === 'M'
      ? { top: [{ d: t, f: '#3C5F8F' }, v('#FFFFFF'), { d: `M47.4 ${84 + k}L52.6 ${84 + k}L55 101L45 101Z`, f: '#D4A017' }, lap('#2F4C75')] }
      : { top: [{ d: t, f: '#F0C6CF' }, { d: `M${37 + k} ${80 + k / 2}C41 ${90 + k} 59 ${90 + k} ${63 - k} ${80 + k / 2}L56 ${77.5 + k}C53 ${82 + k} 47 ${82 + k} 44 ${77.5 + k}Z`, f: '#FFFFFF' }], over: [pearls(81 + k)] };
  }
  if (outfit === 'outfit-formal') {
    return sex === 'M'
      ? { top: [{ d: t, f: '#1C1F28' }, v('#FFFFFF'), lap('#0F1118'), ...bow('#1C1F28', '#3A3F4E')] }
      : { top: [{ d: t, f: '#1F4E46' }, { d: `M${36 + k} ${80 + k / 2}L44 ${77 + k}C46 ${84 + k} 54 ${84 + k} 56 ${77 + k}L${64 - k} ${80 + k / 2}C59 ${90 + k} 41 ${90 + k} ${36 + k} ${80 + k / 2}Z`, f: 'skin' }], over: [{ d: `M43 ${79 + k}C46 ${86 + k} 54 ${86 + k} 57 ${79 + k}`, s: '#E2B33C', w: 1.1 }, { d: c(50, 86 + k, 2), f: '#E2B33C' }] };
  }
  return {
    top: [{ d: t, f: sex === 'M' ? '#4F7A9E' : '#C98A3C' }, { d: { man: 'M20 83.4v18M33 79v22M67 79v22M80 83.4v18M11 92h78', woman: 'M27 84.4v17M38 81v20M62 81v20M73 84.4v17M18 93h64', kid: 'M29 87v14M39 83.4v18M61 83.4v18M71 87v14M24 94h52', tot: 'M33 88.6v13M41 85.6v16M59 85.6v16M67 88.6v13M28 95h44' }[build], s: '#FFFFFF', w: 1.4, o: 0.45 },
      { d: `M${43.5} ${77 + k}L50 ${87 + k}L45 ${92 + k}L37 ${80 + k}ZM${56.5} ${77 + k}L50 ${87 + k}L55 ${92 + k}L63 ${80 + k}Z`, f: sex === 'M' ? '#3F6484' : '#A9702B' }],
    hat: straw,
  };
}
