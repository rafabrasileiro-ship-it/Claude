package com.vivacril.testedecor.camera

/** Geometria entre tela, frame "em pé" (upright) e buffer do sensor. Espelha exatamente o shader. */
object FrameGeometry {
    /** Coordenada em pé (u,v em 0..1, y para baixo) -> coordenada no buffer do sensor, para rotation 0..3 (x90° horário). */
    fun uprightToSrc(rotation: Int, u: Float, v: Float): Pair<Float, Float> = when (rotation) {
        1 -> v to (1f - u)
        2 -> (1f - u) to (1f - v)
        3 -> (1f - v) to u
        else -> u to v
    }

    /** center-crop do frame em pé na tela: [scaleX, scaleY, offsetX, offsetY]. */
    fun crop(viewAspect: Float, frameAspect: Float): FloatArray =
        if (viewAspect > frameAspect) {
            val sy = frameAspect / viewAspect
            floatArrayOf(1f, sy, 0f, (1f - sy) / 2f)
        } else {
            val sx = viewAspect / frameAspect
            floatArrayOf(sx, 1f, (1f - sx) / 2f, 0f)
        }

    /** Ponto da tela (0..1) -> ponto do frame em pé (0..1). compareMode 3 mostra o trecho central duas vezes. */
    fun viewToFrame(nx: Float, ny: Float, crop: FloatArray, compareMode: Int): Pair<Float, Float> {
        val sx = if (compareMode == 3) (if (nx >= 0.5f) nx - 0.5f else nx) + 0.25f else nx
        return (crop[2] + sx * crop[0]) to (crop[3] + ny * crop[1])
    }
}
