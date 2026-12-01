package com.vivacril.testedecor.segmentation

import kotlin.math.abs

/**
 * Pós-processamento da máscara de parede (puro, sem Android):
 * suavização de borda -> estabilização temporal (EMA) -> seleção de uma parede -> edições do pincel.
 */
class MaskPipeline(val size: Int = 512, private val blurRadius: Int = 2) {
    private var smoothed: FloatArray? = null          // todas as paredes, suavizada no tempo
    private var seed: Pair<Float, Float>? = null      // toque que escolheu uma parede (null = todas)
    private val edits = ByteArray(size * size)        // pincel: +1 restaurar, -1 apagar
    private var selection: BooleanArray? = null

    val hasSelection get() = seed != null

    /** @param gyroRadPerSec velocidade angular do aparelho (giroscópio). @param wallClass 1 onde o modelo disse "parede", 0 no resto (size*size). Retorna a máscara final 0..1. */
    fun update(wallClass: ByteArray, gyroRadPerSec: Float = 0f): FloatArray {
        val cur = blur(wallClass)
        val prev = smoothed
        if (prev == null) {
            smoothed = cur
        } else {
            // EMA 70% atual / 30% anterior; se a cena mudou muito (câmera em movimento), confia mais no atual.
            var diff = 0f
            for (i in cur.indices step 7) diff += abs(cur[i] - prev[i])
            val moving = diff / (cur.size / 7f) > 0.10f || gyroRadPerSec > 0.4f   // giroscópio: celular girando
            val a = if (moving) 0.9f else 0.7f
            for (i in cur.indices) prev[i] = a * cur[i] + (1f - a) * prev[i]
        }
        if (seed != null) recomputeSelection()
        return finalMask()
    }

    /** Seleciona só a parede tocada. Retorna false se não há parede perto do toque. */
    fun selectAt(nx: Float, ny: Float): Boolean {
        val base = smoothed ?: return false
        val sel = WallRegionSelector.select(base, size, nx, ny) ?: return false
        seed = nx to ny; selection = sel
        return true
    }

    fun clearSelection() { seed = null; selection = null }

    fun clearEdits() = edits.fill(0)

    /** Pincel circular em coordenadas normalizadas. restore=true restaura pintura; false apaga. */
    fun brush(nx: Float, ny: Float, radiusNorm: Float, restore: Boolean) {
        val cx = nx * size; val cy = ny * size; val r = radiusNorm * size
        val v: Byte = if (restore) 1 else -1
        for (y in maxOf(0, (cy - r).toInt())..minOf(size - 1, (cy + r).toInt()))
            for (x in maxOf(0, (cx - r).toInt())..minOf(size - 1, (cx + r).toInt()))
                if ((x - cx) * (x - cx) + (y - cy) * (y - cy) <= r * r) edits[y * size + x] = v
    }

    private fun recomputeSelection() {
        val s = seed ?: return
        val base = smoothed ?: return
        selection = WallRegionSelector.select(base, size, s.first, s.second) ?: selection
    }

    fun finalMask(): FloatArray {
        val base = smoothed ?: return FloatArray(size * size)
        val sel = selection
        val out = FloatArray(base.size)
        for (i in out.indices) {
            var v = if (sel != null && !sel[i]) 0f else base[i]
            when (edits[i].toInt()) { 1 -> v = 1f; -1 -> v = 0f }
            out[i] = v
        }
        return out
    }

    fun toBytes(mask: FloatArray): ByteArray = ByteArray(mask.size) { (mask[it].coerceIn(0f, 1f) * 255f + 0.5f).toInt().toByte() }

    /** Caixa separável (soma deslizante). */
    private fun blur(src: ByteArray): FloatArray {
        val r = blurRadius
        val tmp = FloatArray(src.size)
        val out = FloatArray(src.size)
        val k = 1f / (2 * r + 1)
        for (y in 0 until size) {
            val row = y * size
            for (x in 0 until size) {
                var s = 0f
                for (d in -r..r) s += src[row + (x + d).coerceIn(0, size - 1)]
                tmp[row + x] = s * k
            }
        }
        for (x in 0 until size) for (y in 0 until size) {
            var s = 0f
            for (d in -r..r) s += tmp[(y + d).coerceIn(0, size - 1) * size + x]
            out[y * size + x] = s * k
        }
        return out
    }
}
