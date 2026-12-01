package com.vivacril.testedecor.color

/** Resultado da calibração por folha branca. */
class Calibration(
    /** Ganho que neutraliza a cor da luz no pixel da câmera (multiplica o RGB linear). */
    val whiteCorrection: FloatArray,
    /** Cor da luz do cômodo, normalizada para luma 1: a tinta nova é reiluminada com ela. */
    val ambientTint: FloatArray,
    /** Intensidade luminosa do cômodo (0.6..1.3). */
    val exposure: Float,
)

object WhiteCardCalibrator {
    private const val TYPICAL_WHITE_Y = 0.72f // luma que a câmera auto-exposta costuma dar a uma folha branca

    /** Mensagem de erro (pt-BR) se a amostra não serve como folha branca; null se serve. */
    fun validate(r: Float, g: Float, b: Float): String? {
        val y = ColorScience.lumaLinear(r, g, b)
        return when {
            y < 0.08f -> "Amostra muito escura. Aponte para a folha branca bem iluminada."
            maxOf(r, g, b) > 0.985f -> "Folha estourada (brilho em excesso). Afaste da luz direta e tente de novo."
            else -> null
        }
    }

    /** @param r,g,b média LINEAR da região da folha branca. */
    fun calibrate(r: Float, g: Float, b: Float): Calibration? {
        if (validate(r, g, b) != null) return null
        val y = ColorScience.lumaLinear(r, g, b)
        val tint = floatArrayOf(r / y, g / y, b / y)
        val corr = floatArrayOf(y / r, y / g, y / b).map { it.coerceIn(0.5f, 2f) }.toFloatArray()
        return Calibration(corr, tint, (y / TYPICAL_WHITE_Y).coerceIn(0.6f, 1.3f))
    }
}
