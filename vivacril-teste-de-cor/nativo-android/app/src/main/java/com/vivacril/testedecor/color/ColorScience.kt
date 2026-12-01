package com.vivacril.testedecor.color

import kotlin.math.pow

/** Conversões e heurísticas de cor (puras, testáveis na JVM). O pipeline pesado roda no shader. */
object ColorScience {
    /** Tabela 8 bits -> linear, curva exata IEC 61966-2-1. */
    val SRGB_TO_LINEAR = FloatArray(256) { srgbToLinear(it / 255f) }

    fun srgbToLinear(c: Float): Float =
        if (c <= 0.04045f) c / 12.92f else ((c + 0.055f) / 1.055f).toDouble().pow(2.4).toFloat()

    fun lumaLinear(r: Float, g: Float, b: Float): Float = 0.2126f * r + 0.7152f * g + 0.0722f * b

    /** "#RRGGBB" -> floats sRGB 0..1. */
    fun hexToRgb(hex: String): FloatArray {
        val h = hex.removePrefix("#")
        require(h.length == 6) { "hex inválido: $hex" }
        val v = h.toInt(16)
        return floatArrayOf(((v shr 16) and 255) / 255f, ((v shr 8) and 255) / 255f, (v and 255) / 255f)
    }

    fun hexToArgb(hex: String): Int = 0xFF000000.toInt() or hex.removePrefix("#").toInt(16)

    /** LRV aproximado = luminância relativa Y (D65) x 100. */
    fun lrvFromHex(hex: String): Int {
        val (r, g, b) = hexToRgb(hex).map { srgbToLinear(it) }
        return Math.round(lumaLinear(r, g, b) * 100f)
    }

    /**
     * Intensidade luminosa estimada do cômodo (0.6..1.3) a partir da luminância linear média da parede
     * vista pela câmera já auto-exposta: parede média (~0.45) => 1.0.
     */
    fun autoExposure(wallMeanLuma: Float): Float =
        (0.6f + (wallMeanLuma - 0.10f) * (0.7f / 0.6f)).coerceIn(0.6f, 1.3f)
}
