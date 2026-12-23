/** Palavra que está sendo dita no milissegundo `ms` da gravação (−1 antes da primeira). Num trecho [a, b), só as dele contam. */
export function wordAt(ms: number, ts: number[], [a, b] = [0, ts.length]) {
  let i = -1;
  for (let j = a; j < b && ts[j] <= ms; j++) i = j;
  return i;
}

/**
 * Em que milissegundo da gravação a voz está agora.
 *
 * Quem marca o compasso é o relógio do celular; a posição que o player informa acerta a partida e denuncia paradas.
 * Só seguir o player não basta: há aparelhos em que essa posição vai ficando para trás da voz (no emulador do Android 11,
 * mais de meio segundo numa frase longa), e as palavras apareceriam depois de ditas.
 */
export function beat(rate: number, from = 0) {
  let base = -1; let at = 0; let start = 0; let asked = 0; let heard = 0; let heardAt = 0;
  const now = (t: number) => (base < 0 ? -1 : base + (t - at) * rate);
  return {
    /** Posição da voz (ms na gravação) no instante t; −1 se ainda não começou. */
    now,
    /** É hora de consultar o player? Até começar, sempre; depois, a cada 200 ms. */
    due: (t: number) => base < 0 || t - asked >= 200,
    /** O player disse, no instante t, que está em `pos`. */
    hear(pos: number, t: number) {
      asked = t;
      if (pos <= 0 || pos < from - 150) return;                                   // não começou, ou ainda informa a posição de antes do salto
      const pace = base < 0 ? 0 : (pos - heard) / Math.max(1, (t - heardAt) * rate);   // 1 = no ritmo; perto de 0 = a voz parou
      if (base < 0) start = t;
      if (base < 0 || t - start < 1200 || pace < 0.7 || pos > now(t) + 60) { base = pos; at = t; }
      heard = pos; heardAt = t;
    },
  };
}
