import { Dimensions } from 'react-native';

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

// Escala tipográfica para leitura confortável em telas de ~6" (+30%, mínimo 14). Com menos de 360 pontos de largura (aparelho
// pequeno ou "zoom da tela" do Android no máximo), a letra acompanha a largura e a página mantém a mesma forma.
const { width, height } = Dimensions.get('window');
const FIT = Math.min(1, (Math.min(width, height) || 360) / 360);
export const FONT_SCALE = 1.3 * FIT;
export const fs = (n: number) => Math.max(14 * FIT, Math.round(n * FONT_SCALE));
