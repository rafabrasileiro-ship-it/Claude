package com.vivacril.testedecor.segmentation

import com.vivacril.testedecor.color.ColorScience

/** Luminância linear média da parede detectada (suavizada). Alimenta o sombreamento e a exposição estimada. */
class LightingEstimator {
    @Volatile var wallMeanLuma = 0.30f
        private set
    private var primed = false

    /** @param argb pixels 512x512 em pé; @param mask máscara 0..1 de mesmo tamanho. */
    fun update(argb: IntArray, mask: FloatArray) {
        var sum = 0.0; var n = 0
        val lut = ColorScience.SRGB_TO_LINEAR
        for (i in argb.indices step 3) {
            if (mask[i] > 0.6f) {
                val p = argb[i]
                sum += ColorScience.lumaLinear(lut[(p shr 16) and 255], lut[(p shr 8) and 255], lut[p and 255])
                n++
            }
        }
        if (n < 400) return // parede quase ausente: mantém o último valor
        val m = (sum / n).toFloat()
        wallMeanLuma = if (primed) 0.85f * wallMeanLuma + 0.15f * m else m
        primed = true
    }
}
