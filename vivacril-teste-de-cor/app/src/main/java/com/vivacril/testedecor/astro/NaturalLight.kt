package com.vivacril.testedecor.astro

import kotlin.math.*

/** Para onde a câmera aponta (e portanto para onde a parede à frente está voltada). */
data class CameraPose(val headingTrueDeg: Double, val pitchDeg: Double) {
    /** Sentido horário a partir do norte para onde a PAREDE está voltada (a normal dela aponta para o usuário). */
    val wallFacingDeg get() = (headingTrueDeg + 180.0).mod(360.0)
    /** Só faz sentido tratar o que está à frente como parede vertical se a câmera estiver quase na horizontal. */
    val lookingAtWall get() = abs(pitchDeg) < 40.0

    companion object {
        /**
         * @param r matriz de rotação 3x3 (linha a linha) dispositivo->mundo (x=Leste, y=Norte, z=Cima), como
         * SensorManager.getRotationMatrixFromVector. A câmera traseira olha para -Z do aparelho.
         * @param declinationDeg declinação magnética (norte magnético -> verdadeiro).
         */
        fun fromRotationMatrix(r: FloatArray, declinationDeg: Double): CameraPose {
            val fx = -r[2].toDouble(); val fy = -r[5].toDouble(); val fz = -r[8].toDouble()
            val heading = (Math.toDegrees(atan2(fx, fy)) + declinationDeg).mod(360.0)
            val pitch = Math.toDegrees(asin(fz.coerceIn(-1.0, 1.0)))
            return CameraPose(heading, pitch)
        }
    }
}

/** Efeito estimado da luz natural sobre a cor simulada (entra no shader). */
class Daylight(
    /** Cor da luz natural relativa a 6500 K, luma 1, já atenuada (a câmera já faz balanço de branco). */
    val tint: FloatArray,
    /** Fator sobre a exposição estimada do cômodo. */
    val exposureScale: Float,
    val cctKelvin: Int?,
    /** Ângulo entre a normal da parede e o sol, em graus; null se o sol não ilumina diretamente a parede. */
    val incidenceDeg: Double?,
)

object NaturalLight {
    /** Cosseno do ângulo entre a normal da parede (voltada para wallFacingDeg, vertical) e o sol. */
    fun cosIncidence(sun: SunPosition, wallFacingDeg: Double): Double {
        val az = Math.toRadians(sun.azimuthDeg); val el = Math.toRadians(sun.elevationDeg)
        val nz = Math.toRadians(wallFacingDeg)
        return sin(az) * cos(el) * sin(nz) + cos(az) * cos(el) * cos(nz)
    }

    /** Temperatura de cor típica da luz natural (K) em função da elevação do sol: ~2000 K no horizonte -> 6500 K alto. */
    fun cct(elevationDeg: Double): Int? =
        if (elevationDeg <= 0.0) null else (2000.0 + 4500.0 * (1.0 - exp(-elevationDeg / 12.0))).roundToInt()

    /** Aproximação de Tanner Helland (RGB sRGB 0..1) para corpo negro/luz do dia entre 1500 e 8000 K. */
    fun cctToRgb(kelvin: Int): FloatArray {
        val t = kelvin.coerceIn(1500, 8000) / 100.0
        val r = if (t <= 66) 255.0 else 329.698727446 * (t - 60).pow(-0.1332047592)
        val g = if (t <= 66) 99.4708025861 * ln(t) - 161.1195681661 else 288.1221695283 * (t - 60).pow(-0.0755148492)
        val b = if (t >= 66) 255.0 else if (t <= 19) 0.0 else 138.5177312231 * ln(t - 10) - 305.0447927307
        return floatArrayOf((r / 255).coerceIn(0.0, 1.0).toFloat(), (g / 255).coerceIn(0.0, 1.0).toFloat(), (b / 255).coerceIn(0.0, 1.0).toFloat())
    }

    /**
     * @param strength 0..1: quanto da diferença de cor da luz aplicar (a câmera já neutraliza parte dela).
     * Heurística, não medição: a luz que chega à parede dentro de casa depende de janelas, nuvens e obstruções.
     */
    fun daylight(sun: SunPosition, pose: CameraPose?, strength: Float = 0.5f): Daylight {
        val k = cct(sun.elevationDeg)
        if (k == null) return Daylight(floatArrayOf(1f, 1f, 1f), 0.75f, null, null)   // noite: sem luz natural
        val ref = cctToRgb(6500)
        val c = cctToRgb(k)
        val lin = FloatArray(3) { com.vivacril.testedecor.color.ColorScience.srgbToLinear(c[it]) / com.vivacril.testedecor.color.ColorScience.srgbToLinear(ref[it]) }
        val y = com.vivacril.testedecor.color.ColorScience.lumaLinear(lin[0], lin[1], lin[2])
        val tint = FloatArray(3) { 1f + (lin[it] / y - 1f) * strength }
        var cosI: Double? = null
        if (pose != null && pose.lookingAtWall) cosI = cosIncidence(sun, pose.wallFacingDeg).takeIf { it > 0.0 }
        val direct = (cosI ?: 0.0) * min(1.0, sun.elevationDeg / 15.0)
        val scale = (0.9 + 0.3 * direct).toFloat()
        return Daylight(tint, scale, k, cosI?.let { Math.toDegrees(acos(it.coerceIn(-1.0, 1.0))) })
    }

    fun compass(deg: Double): String =
        arrayOf("N", "NE", "L", "SE", "S", "SO", "O", "NO")[((deg.mod(360.0) + 22.5) / 45.0).toInt() % 8]
}
