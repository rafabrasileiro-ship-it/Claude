package com.vivacril.testedecor.renderer

import com.vivacril.testedecor.color.Calibration

/** Tudo que o shader precisa saber sobre a tinta escolhida. Imutável: troca-se o objeto inteiro. */
data class PaintParams(
    val rgb: FloatArray = floatArrayOf(1f, 1f, 1f),
    val lrv: Float = 0.9f,
    val finishType: Int = 0,
    val patternStrength: Float = 0f,
    val patternScale: Float = 1f,
    val texture: String? = null,
    val calibration: Calibration? = null,
)

object CompareMode { const val PAINTED = 0; const val CURTAIN = 1; const val ORIGINAL = 2; const val SIDE_BY_SIDE = 3 }
