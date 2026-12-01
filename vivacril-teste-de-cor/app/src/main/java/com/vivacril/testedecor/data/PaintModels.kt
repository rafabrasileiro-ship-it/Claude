package com.vivacril.testedecor.data

import com.vivacril.testedecor.color.ColorScience

data class PaintColor(val name: String, val hex: String, val lrv: Int) {
    val rgb: FloatArray get() = ColorScience.hexToRgb(hex)
    val argb: Int get() = ColorScience.hexToArgb(hex)
    /** LRV 0..1 limitado ao intervalo que o shader aceita (0.05..0.95). */
    val lrvFraction: Float get() = (lrv / 100f).coerceIn(0.05f, 0.95f)
}

data class ProductLine(
    val id: String,
    val name: String,
    val category: String,
    val finishType: String,
    /** 0 liso, 1 cimento, 2 pedra/mineral, 3 perolizado, 4 grafiato, 5 rústica (ver shader). */
    val shaderFinish: Int,
    val texture: String?,
    val patternStrength: Float,
    val patternScale: Float,
    val url: String,
    val colors: List<PaintColor>,
) {
    /** Nome curto para o seletor. */
    val shortName: String get() = name.substringBefore(" – ").replace("Hidrorepelente", "").trim()
}
