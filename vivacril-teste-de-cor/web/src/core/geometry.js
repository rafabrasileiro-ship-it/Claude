// Geometria entre a tela e o quadro da câmera. Os quadros do navegador já chegam "em pé"
// (o navegador aplica a rotação do sensor), então aqui só há o recorte central (center-crop).

export const CompareMode = Object.freeze({ PAINTED: 0, CURTAIN: 1, ORIGINAL: 2, SIDE_BY_SIDE: 3 });

/** center-crop do quadro na tela: [scaleX, scaleY, offsetX, offsetY]. */
export function cropFor(viewAspect, frameAspect) {
  if (viewAspect > frameAspect) {
    const sy = frameAspect / viewAspect;
    return [1, sy, 0, (1 - sy) / 2];
  }
  const sx = viewAspect / frameAspect;
  return [sx, 1, (1 - sx) / 2, 0];
}

/** Ponto da tela (0..1) -> ponto do quadro (0..1). O modo lado a lado mostra o trecho central duas vezes. */
export function viewToFrame(nx, ny, crop, compareMode) {
  const sx = compareMode === CompareMode.SIDE_BY_SIDE ? (nx >= 0.5 ? nx - 0.5 : nx) + 0.25 : nx;
  return [crop[2] + sx * crop[0], crop[3] + ny * crop[1]];
}
