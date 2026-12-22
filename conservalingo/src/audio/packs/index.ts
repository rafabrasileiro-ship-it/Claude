// GERADO por scripts/generate-audio.py — não editar à mão.
/** [clipe, início (ms) de cada palavra, duração (ms)] */
export type Clip = [number, number[], number];
/** 'voz|texto' → clipe. Cada pacote só é carregado quando o app precisa dele. */
export type Pack = Record<string, Clip>;
export const PACKS: Record<string, () => Pack> = {
  "L001": () => require('./L001').default,
  "L002": () => require('./L002').default,
  "L003": () => require('./L003').default,
  "L004": () => require('./L004').default,
  "L005": () => require('./L005').default,
  "L006": () => require('./L006').default,
  "L007": () => require('./L007').default,
  "L008": () => require('./L008').default,
  "L009": () => require('./L009').default,
  "L010": () => require('./L010').default,
  "L011": () => require('./L011').default,
  "L012": () => require('./L012').default,
  "L013": () => require('./L013').default,
  "L014": () => require('./L014').default,
  "L015": () => require('./L015').default,
  "L016": () => require('./L016').default,
  "L017": () => require('./L017').default,
  "L018": () => require('./L018').default,
  "L019": () => require('./L019').default,
  "L020": () => require('./L020').default,
  "L021": () => require('./L021').default,
  "L022": () => require('./L022').default,
  "L023": () => require('./L023').default,
  "L024": () => require('./L024').default,
  "L025": () => require('./L025').default,
  "L026": () => require('./L026').default,
  "L027": () => require('./L027').default,
  "L053": () => require('./L053').default,
  "L079": () => require('./L079').default,
  "L112": () => require('./L112').default,
  "wisdom": () => require('./wisdom').default,
  "words": () => require('./words').default,
};
