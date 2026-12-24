import { Dimensions, PixelRatio } from 'react-native';

// Heritage & Classic UI — paleta oficial do handoff.
export const colors = {
  navy: '#1B365D',
  cobalt: '#244B82',
  gold: '#D4A017',
  olive: '#236B3B',
  ivory: '#FAF9F5',
  crimson: '#A62639',
  ink: '#1F2430',
  muted: '#6B7280',
  line: '#DCE1E7',
  card: '#FFFFFF',
  navySoft: '#E8ECF3',
  oliveSoft: '#E4EEE6',
  crimsonSoft: '#F4E4E7',
  goldSoft: '#F6EDD3',
} as const;

/** Texto presente, mas invisível. Não use 'transparent': no Android essa cor vale zero, é ignorada dentro de outro texto e a palavra aparece. */
export const HIDDEN = '#FFFFFF01';

export const fonts = {
  serif: 'TLSerifBold',
  serifRegular: 'TLSerif',
  sans: 'TLSans',
  sansMedium: 'TLSansMedium',
  sansBold: 'TLSansBold',
} as const;

export const radius = { sm: 8, md: 12, lg: 18 } as const;
export const space = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 } as const;

// Letras: 50% maiores que o padrão (mínimo 16), para ler com conforto em telas de 6" ou mais.
// - A letra acompanha a largura da tela: cresce até mais 10% nos celulares largos (396 pontos ou mais) e encolhe
//   abaixo de 360 (aparelho pequeno ou "zoom da tela" no máximo), para a página manter a forma.
// - O aumento de letra do celular vale até 15%: daí em diante palavras se partiam e rótulos ficavam cortados.
const { width, height } = Dimensions.get('window');
const FIT = Math.min(1.1, (Math.min(width, height) || 360) / 360);
const ZOOM = Math.min(1.15, Math.max(1, PixelRatio.getFontScale() || 1));
/** Para lugares de tamanho fixo (botões, abas, trilha, capas): não cresce com a letra do celular. */
export const fixed = (n: number) => Math.round(Math.max(16, n * 1.5) * FIT);
/** Tamanho normal de letra do app. */
export const fs = (n: number) => Math.round(fixed(n) * ZOOM);
/** Largura da tela em pontos. */
export const SCREEN = width || 360;
/** Largura aproximada de uma palavra em negrito, medida em alturas de letra. */
const span = (w: string) => [...w].reduce((n, c) => n + (/[ijlíI’'.,:;!]/.test(c) ? 0.35 : /[frt()1-]/.test(c) ? 0.44 : /[mwMW—…]/.test(c) ? 0.97 : /[A-ZÀ-Ý]/.test(c) ? 0.75 : 0.62), 0);
/** Letra de tamanho `size`; menor só quando a palavra mais comprida não caberia em `room` pontos (o Android a partiria no meio). */
export const fit = (text: string, size: number, room: number) => Math.min(size, Math.floor((room * 0.98) / Math.max(...text.split(/\s+/).map(span), 1)));
/** O mesmo, já com a altura da linha. */
export const fitted = (text: string, size: number, room: number, line: number) => { const fontSize = fit(text, size, room); return { fontSize, lineHeight: fontSize * line }; };
