package com.vivacril.testedecor

import com.vivacril.testedecor.color.ColorScience
import com.vivacril.testedecor.color.WhiteCardCalibrator
import org.junit.Assert.*
import org.junit.Test

class ColorTests {
    @Test fun srgbCurveEndpointsAndMid() {
        assertEquals(0f, ColorScience.srgbToLinear(0f), 1e-6f)
        assertEquals(1f, ColorScience.srgbToLinear(1f), 1e-5f)
        assertEquals(0.2140f, ColorScience.srgbToLinear(0.5f), 1e-3f)   // 50% sRGB = 21.4% linear
        assertEquals(0.0003035f, ColorScience.srgbToLinear(0.0039215f), 1e-5f) // trecho linear (1/255)
    }
    @Test fun hexParsing() {
        val c = ColorScience.hexToRgb("#FF8000")
        assertEquals(1f, c[0], 1e-6f); assertEquals(128 / 255f, c[1], 1e-6f); assertEquals(0f, c[2], 1e-6f)
        assertEquals(0xFF336699.toInt(), ColorScience.hexToArgb("#336699"))
        assertThrows(IllegalArgumentException::class.java) { ColorScience.hexToRgb("#FFF") }
    }
    @Test fun lrvFromHex() {
        assertEquals(100, ColorScience.lrvFromHex("#FFFFFF"))
        assertEquals(0, ColorScience.lrvFromHex("#000000"))
        assertEquals(18, ColorScience.lrvFromHex("#7D766E"))   // Cinza Asfalto (catálogo)
    }
    @Test fun autoExposureIsClampedToHandoffRange() {
        assertEquals(0.6f, ColorScience.autoExposure(0.0f), 1e-6f)
        assertEquals(1.3f, ColorScience.autoExposure(1.0f), 1e-6f)
        assertEquals(1.0f, ColorScience.autoExposure(0.45f), 0.01f)
    }
    @Test fun whiteCardNeutralCardGivesIdentityTint() {
        val cal = WhiteCardCalibrator.calibrate(0.6f, 0.6f, 0.6f)!!
        cal.ambientTint.forEach { assertEquals(1f, it, 1e-5f) }
        cal.whiteCorrection.forEach { assertEquals(1f, it, 1e-5f) }
    }
    @Test fun whiteCardWarmLightHasWarmTintAndInverseCorrection() {
        val cal = WhiteCardCalibrator.calibrate(0.80f, 0.60f, 0.35f)!!     // luz quente 2700K
        assertTrue(cal.ambientTint[0] > 1f && cal.ambientTint[2] < 1f)
        val y = ColorScience.lumaLinear(cal.ambientTint[0], cal.ambientTint[1], cal.ambientTint[2])
        assertEquals(1f, y, 1e-4f)                                           // tint normalizado a luma 1
        // aplicar a correção na folha deixa-a neutra
        val r = 0.80f * cal.whiteCorrection[0]; val g = 0.60f * cal.whiteCorrection[1]; val b = 0.35f * cal.whiteCorrection[2]
        assertEquals(r, g, 0.02f); assertEquals(g, b, 0.02f)
    }
    @Test fun whiteCardRejectsDarkAndBlownSamples() {
        assertNotNull(WhiteCardCalibrator.validate(0.02f, 0.02f, 0.02f))
        assertNotNull(WhiteCardCalibrator.validate(1f, 1f, 1f))
        assertNull(WhiteCardCalibrator.validate(0.7f, 0.7f, 0.7f))
        assertNull(WhiteCardCalibrator.calibrate(0.02f, 0.02f, 0.02f))
    }
}
