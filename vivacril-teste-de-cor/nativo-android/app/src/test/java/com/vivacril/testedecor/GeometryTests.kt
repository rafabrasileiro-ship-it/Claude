package com.vivacril.testedecor

import com.vivacril.testedecor.camera.FrameExchange
import com.vivacril.testedecor.camera.FrameGeometry
import org.junit.Assert.*
import org.junit.Test

class GeometryTests {
    @Test fun rotationMapsCornersLikeAndroid() {
        // rotationDegrees=90: o canto superior esquerdo "em pé" vem do canto inferior esquerdo do sensor.
        assertEquals(0f to 1f, FrameGeometry.uprightToSrc(1, 0f, 0f))
        assertEquals(1f to 1f, FrameGeometry.uprightToSrc(2, 0f, 0f))
        assertEquals(1f to 0f, FrameGeometry.uprightToSrc(3, 0f, 0f))
        assertEquals(0.3f to 0.7f, FrameGeometry.uprightToSrc(0, 0.3f, 0.7f))
    }
    @Test fun rotationRoundTripsWithForwardRotation() {
        // girar o ponto do sensor 90° horário (s,t)->(1-t,s) e depois mapear de volta deve devolver o ponto.
        for (rot in 0..3) {
            val (s, t) = 0.2f to 0.65f
            var u = s; var v = t
            repeat(rot) { val nu = 1f - v; val nv = u; u = nu; v = nv }
            val (bs, bt) = FrameGeometry.uprightToSrc(rot, u, v)
            assertEquals(s, bs, 1e-6f); assertEquals(t, bt, 1e-6f)
        }
    }
    @Test fun cropIsCenteredAndPreservesAspect() {
        val tall = FrameGeometry.crop(9f / 19.5f, 3f / 4f)       // tela mais alta que o frame: corta as laterais
        assertEquals(1f, tall[1], 1e-6f); assertTrue(tall[0] < 1f); assertEquals((1f - tall[0]) / 2f, tall[2], 1e-6f)
        val wide = FrameGeometry.crop(1f, 3f / 4f)                // tela mais larga: corta em cima/embaixo
        assertEquals(1f, wide[0], 1e-6f); assertTrue(wide[1] < 1f); assertEquals((1f - wide[1]) / 2f, wide[3], 1e-6f)
    }
    @Test fun viewToFrameInvertsCropAndHandlesSideBySide() {
        val crop = FrameGeometry.crop(9f / 19.5f, 3f / 4f)
        val (cx, cy) = FrameGeometry.viewToFrame(0.5f, 0.5f, crop, 0)
        assertEquals(0.5f, cx, 1e-5f); assertEquals(0.5f, cy, 1e-5f)
        val (lx, _) = FrameGeometry.viewToFrame(0.25f, 0.5f, crop, 3)   // meio da metade esquerda = centro do frame
        val (rx, _) = FrameGeometry.viewToFrame(0.75f, 0.5f, crop, 3)   // meio da metade direita = mesmo ponto
        assertEquals(lx, rx, 1e-5f); assertEquals(0.5f, lx, 1e-5f)
    }
    @Test fun exchangeNeverReusesPublishedOrInUseBuffer() {
        val ex = FrameExchange()
        val a = ex.acquireForWrite(4, 4); a.put(1); val fa = ex.publish(0)
        val held = ex.acquireLatest()!!                 // GL está lendo A
        val b = ex.acquireForWrite(4, 4)
        assertNotSame(held.buffer, b)                   // não escreve no buffer lido nem no publicado
        b.put(2); ex.publish(1)
        val c = ex.acquireForWrite(4, 4)
        assertNotSame(held.buffer, c); assertNotSame(ex.peek()!!.buffer, c)
        assertEquals(1L, fa.seq)
    }
    @Test fun sampleLinearAveragesPixelsRespectingRotation() {
        val ex = FrameExchange()
        val w = 8; val h = 4
        val buf = ex.acquireForWrite(w, h)
        for (y in 0 until h) for (x in 0 until w) { val v = if (x < 4) 255 else 0; buf.put(v.toByte()); buf.put(0); buf.put(0); buf.put(-1) }
        ex.publish(1)                                     // 90°: em pé fica 4x8; o ponto (0.5, 0.2) vem do sensor (0.2, 0.5)
        val s = ex.sampleLinear(0.5f, 0.2f, 0)!!
        assertEquals(1f, s[0], 1e-5f)                     // x do sensor = 0.2*8 = 1 => lado vermelho
        val s2 = ex.sampleLinear(0.5f, 0.9f, 0)!!         // x do sensor = 0.9*8 = 7 => lado preto
        assertEquals(0f, s2[0], 1e-5f)
    }
}
