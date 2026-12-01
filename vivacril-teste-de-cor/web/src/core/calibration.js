// Calibração por folha branca: mede a cor e a intensidade da luz do cômodo.
import { lumaLinear } from './color.js';

const TYPICAL_WHITE_Y = 0.72; // luma que a câmera auto-exposta costuma dar a uma folha branca

/** Mensagem de erro (pt-BR) se a amostra não serve como folha branca; null se serve. */
export function validateWhiteCard(r, g, b) {
  const y = lumaLinear(r, g, b);
  if (y < 0.08) return 'Amostra muito escura. Aponte para a folha branca bem iluminada.';
  if (Math.max(r, g, b) > 0.985) return 'Folha estourada (brilho em excesso). Afaste da luz direta e tente de novo.';
  return null;
}

/**
 * @param r,g,b média LINEAR da região da folha branca.
 * @returns {{whiteCorrection:number[], ambientTint:number[], exposure:number}|null}
 */
export function calibrateWhiteCard(r, g, b) {
  if (validateWhiteCard(r, g, b) !== null) return null;
  const y = lumaLinear(r, g, b);
  const clamp = (v) => Math.min(2, Math.max(0.5, v));
  return {
    // ganho que neutraliza a cor da luz no pixel da câmera
    whiteCorrection: [clamp(y / r), clamp(y / g), clamp(y / b)],
    // cor da luz do cômodo normalizada para luma 1: a tinta nova é reiluminada com ela
    ambientTint: [r / y, g / y, b / y],
    exposure: Math.min(1.3, Math.max(0.6, y / TYPICAL_WHITE_Y)),
  };
}
