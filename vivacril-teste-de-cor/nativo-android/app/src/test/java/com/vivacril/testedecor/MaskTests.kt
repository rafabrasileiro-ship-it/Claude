package com.vivacril.testedecor

import com.vivacril.testedecor.segmentation.MaskPipeline
import com.vivacril.testedecor.segmentation.WallRegionSelector
import org.junit.Assert.*
import org.junit.Test

class MaskTests {
    private val n = 64
    /** Duas paredes (colunas 4..24 e 40..60) separadas por um vão, ocupando as linhas 4..60. */
    private fun twoWalls(): ByteArray = ByteArray(n * n) { i ->
        val x = i % n; val y = i / n
        if (y in 4..60 && (x in 4..24 || x in 40..60)) 1 else 0
    }

    @Test fun selectorPicksOnlyTheTouchedWall() {
        val m = FloatArray(n * n) { twoWalls()[it].toFloat() }
        val sel = WallRegionSelector.select(m, n, 14f / n, 30f / n)!!
        assertTrue(sel[30 * n + 14]); assertFalse(sel[30 * n + 50])
        assertEquals(m.count { it > 0 }, sel.count { it } * 2)             // as duas paredes têm o mesmo tamanho
    }
    @Test fun selectorSnapsToNearbyWallButNotFarAway() {
        val m = FloatArray(n * n) { twoWalls()[it].toFloat() }
        assertNotNull(WallRegionSelector.select(m, n, 28f / n, 30f / n, searchRadius = 6))   // vão de 4 px
        assertNull(WallRegionSelector.select(m, n, 32f / n, 2f / n, searchRadius = 2))      // longe de tudo
    }
    @Test fun pipelineBlursEdgesAndKeepsInterior() {
        val p = MaskPipeline(n)
        val out = p.update(twoWalls())
        assertEquals(1f, out[30 * n + 14], 1e-5f)
        assertTrue(out[30 * n + 3] in 0.05f..0.95f)                          // borda suavizada
        assertEquals(0f, out[30 * n + 32], 1e-5f)
    }
    @Test fun temporalEmaMixes70_30() {
        val p = MaskPipeline(n, blurRadius = 0)
        p.update(ByteArray(n * n) { 0 })                                      // frame 1: nada
        val out = p.update(ByteArray(n * n) { 1 })                            // frame 2: tudo (muda muito => alpha 0.9)
        assertEquals(0.9f, out[100], 1e-4f)
        val p2 = MaskPipeline(n, blurRadius = 0)
        val base = ByteArray(n * n) { if (it % 7 == 0) 1 else 0 }             // mudança pequena => alpha 0.7
        p2.update(base)
        val b2 = base.copyOf().also { it[7] = 0 }
        val o2 = p2.update(b2)
        assertEquals(0.3f, o2[7], 1e-4f)                                      // 0.7*0 + 0.3*1
    }
    @Test fun selectionSurvivesNextFramesAndClears() {
        val p = MaskPipeline(n)
        p.update(twoWalls())
        assertTrue(p.selectAt(14f / n, 30f / n))
        val out = p.update(twoWalls())
        assertEquals(1f, out[30 * n + 14], 1e-5f); assertEquals(0f, out[30 * n + 50], 1e-5f)
        p.clearSelection()
        assertEquals(1f, p.update(twoWalls())[30 * n + 50], 1e-5f)
    }
    @Test fun brushErasesAndRestores() {
        val p = MaskPipeline(n)
        p.update(twoWalls())
        p.brush(14f / n, 30f / n, 0.05f, restore = false)
        assertEquals(0f, p.finalMask()[30 * n + 14], 1e-5f)
        p.brush(32f / n, 30f / n, 0.03f, restore = true)
        assertEquals(1f, p.finalMask()[30 * n + 32], 1e-5f)
        p.clearEdits()
        assertEquals(1f, p.finalMask()[30 * n + 14], 1e-5f)
    }
    @Test fun toBytesRoundsAndClamps() {
        val p = MaskPipeline(4)
        val b = p.toBytes(floatArrayOf(0f, 0.5f, 1f, 2f))
        assertEquals(0, b[0].toInt() and 255); assertEquals(128, b[1].toInt() and 255)
        assertEquals(255, b[2].toInt() and 255); assertEquals(255, b[3].toInt() and 255)
    }
}
