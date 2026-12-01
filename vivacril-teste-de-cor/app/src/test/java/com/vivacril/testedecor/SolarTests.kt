package com.vivacril.testedecor

import com.vivacril.testedecor.astro.CameraPose
import com.vivacril.testedecor.astro.NaturalLight
import com.vivacril.testedecor.astro.SolarPosition
import com.vivacril.testedecor.astro.SunPosition
import com.vivacril.testedecor.segmentation.MaskPipeline
import org.junit.Assert.*
import org.junit.Test

class SolarTests {
    private class Case(val lat: Double, val lon: Double, val t: Long, val az: Double, val el: Double)

    /** Valores de referência gerados com a biblioteca independente pysolar (azimute a partir do norte, sentido horário). */
    private val cases = listOf(
        Case(-23.55, -46.63, 1742482800000L, 8.555, 66.122),    // São Paulo, equinócio, meio-dia local
        Case(-23.55, -46.63, 1766309400000L, 109.568, 14.646),  // São Paulo, verão, manhã
        Case(-21.79, -48.18, 1750525200000L, 328.877, 38.028),  // Araraquara, inverno, fim de tarde
        Case(51.5, -0.12, 1750503600000L, 150.980, 59.490),     // Londres
        Case(-33.87, 151.21, 1736906400000L, 4.705, 77.195),    // Sydney
        Case(69.65, 18.96, 1750543200000L, 349.422, 3.658),     // Tromsø, sol da meia-noite
        Case(35.68, 139.69, 1756760400000L, 86.262, 8.558),     // Tóquio
    )

    @Test fun matchesIndependentReference() {
        for (c in cases) {
            val s = SolarPosition.compute(c.t, c.lat, c.lon)
            assertEquals("elevação ${c.lat},${c.lon}", c.el, s.elevationDeg, 0.5)       // pysolar não aplica refração
            var d = Math.abs(s.azimuthDeg - c.az); if (d > 180) d = 360 - d
            assertTrue("azimute ${c.lat},${c.lon}: ${s.azimuthDeg} vs ${c.az}", d < 0.5)
        }
    }
    @Test fun equatorNoonIsNearZenith() {
        assertTrue(SolarPosition.compute(1742472000000L, 0.0, 0.0).elevationDeg > 87.0)
    }
    @Test fun sunIsBelowHorizonAtNight() {
        // São Paulo, 03:00 local (06:00 UTC) em junho
        assertFalse(SolarPosition.compute(1750399200000L, -23.55, -46.63).isUp)
    }

    @Test fun cameraPoseFromRotationMatrix() {
        // celular em pé (retrato) com a câmera apontando para o norte: x->Leste, y->Cima, z->Sul
        val north = floatArrayOf(1f, 0f, 0f, 0f, 0f, -1f, 0f, 1f, 0f)
        val p = CameraPose.fromRotationMatrix(north, 0.0)
        assertEquals(0.0, p.headingTrueDeg, 1e-4); assertEquals(0.0, p.pitchDeg, 1e-4)
        assertEquals(180.0, p.wallFacingDeg, 1e-4); assertTrue(p.lookingAtWall)
        // declinação magnética de -20° (Brasil): norte magnético fica 20° a oeste do verdadeiro
        assertEquals(340.0, CameraPose.fromRotationMatrix(north, -20.0).headingTrueDeg, 1e-4)
        // câmera para cima/baixo: celular deitado com a tela para cima aponta a câmera para baixo
        val flat = floatArrayOf(1f, 0f, 0f, 0f, 1f, 0f, 0f, 0f, 1f)
        val pf = CameraPose.fromRotationMatrix(flat, 0.0)
        assertEquals(-90.0, pf.pitchDeg, 1e-4); assertFalse(pf.lookingAtWall)
    }

    @Test fun incidenceGeometry() {
        val sunEast = SunPosition(90.0, 0.0001)
        assertEquals(1.0, NaturalLight.cosIncidence(sunEast, 90.0), 1e-3)     // parede voltada ao sol
        assertEquals(0.0, NaturalLight.cosIncidence(sunEast, 0.0), 1e-3)      // sol rasante
        assertEquals(-1.0, NaturalLight.cosIncidence(sunEast, 270.0), 1e-3)   // sol atrás da parede
        val sun45 = SunPosition(90.0, 45.0)
        assertEquals(Math.cos(Math.toRadians(45.0)), NaturalLight.cosIncidence(sun45, 90.0), 1e-6)
    }

    @Test fun daylightDirectVsShadedVsNight() {
        val sun = SunPosition(90.0, 40.0)
        val facing = NaturalLight.daylight(sun, CameraPose(270.0, 0.0))     // câmera p/ oeste => parede voltada p/ leste
        assertNotNull(facing.incidenceDeg); assertEquals(Math.toDegrees(Math.acos(Math.cos(Math.toRadians(40.0)))), facing.incidenceDeg!!, 0.01)
        assertTrue(facing.exposureScale > 1.0f)
        val shaded = NaturalLight.daylight(sun, CameraPose(90.0, 0.0))      // parede voltada p/ oeste: sol atrás
        assertNull(shaded.incidenceDeg); assertEquals(0.9f, shaded.exposureScale, 1e-6f)
        val night = NaturalLight.daylight(SunPosition(10.0, -20.0), null)
        assertNull(night.cctKelvin); assertEquals(0.75f, night.exposureScale, 1e-6f)
        night.tint.forEach { assertEquals(1f, it, 1e-6f) }
    }

    @Test fun cctAndTint() {
        assertNull(NaturalLight.cct(-1.0))
        assertTrue(NaturalLight.cct(3.0)!! < 3500)                 // sol baixo: quente
        assertTrue(NaturalLight.cct(60.0)!! > 6000)                // sol alto: perto de 6500 K
        val low = NaturalLight.daylight(SunPosition(100.0, 4.0), null)
        assertTrue(low.tint[0] > low.tint[2])                      // quente: mais vermelho que azul
        val noon = NaturalLight.daylight(SunPosition(0.0, 70.0), null)
        assertEquals(1f, noon.tint[0], 0.08f); assertEquals(1f, noon.tint[2], 0.08f)
        assertEquals("N", NaturalLight.compass(5.0)); assertEquals("SO", NaturalLight.compass(225.0)); assertEquals("N", NaturalLight.compass(358.0))
    }

    @Test fun gyroscopeMakesMaskFollowFasterMotion() {
        val n = 16
        val still = MaskPipeline(n, 0); val moving = MaskPipeline(n, 0)
        val a = ByteArray(n * n); val b = a.copyOf().also { it[5] = 1 }   // mudança mínima: não dispara o critério por imagem
        still.update(a); moving.update(a)
        assertEquals(0.7f, still.update(b, 0f)[5], 1e-4f)
        assertEquals(0.9f, moving.update(b, 1.5f)[5], 1e-4f)             // girando rápido: confia mais no quadro atual
    }
}
