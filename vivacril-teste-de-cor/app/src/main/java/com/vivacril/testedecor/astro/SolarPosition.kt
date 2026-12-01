package com.vivacril.testedecor.astro

import kotlin.math.*

/** Posição do sol no céu. Azimute em graus a partir do NORTE VERDADEIRO, no sentido horário (N=0, L=90, S=180, O=270). */
data class SunPosition(val azimuthDeg: Double, val elevationDeg: Double) {
    val isUp get() = elevationDeg > 0.0
}

/** Algoritmo NOAA (Meeus), precisão ~0,01° para datas atuais. Puro: sem Android. */
object SolarPosition {
    private fun rad(d: Double) = Math.toRadians(d)
    private fun deg(r: Double) = Math.toDegrees(r)

    /** @param epochMillis instante UTC; @param latDeg norte positivo; @param lonDeg leste positivo. */
    fun compute(epochMillis: Long, latDeg: Double, lonDeg: Double): SunPosition {
        val jd = epochMillis / 86_400_000.0 + 2440587.5
        val t = (jd - 2451545.0) / 36525.0
        val l0 = (280.46646 + t * (36000.76983 + t * 0.0003032)).mod(360.0)
        val m = 357.52911 + t * (35999.05029 - 0.0001537 * t)
        val e = 0.016708634 - t * (0.000042037 + 0.0000001267 * t)
        val c = sin(rad(m)) * (1.914602 - t * (0.004817 + 0.000014 * t)) +
            sin(rad(2 * m)) * (0.019993 - 0.000101 * t) + sin(rad(3 * m)) * 0.000289
        val trueLong = l0 + c
        val omega = 125.04 - 1934.136 * t
        val appLong = trueLong - 0.00569 - 0.00478 * sin(rad(omega))
        val meanObliq = 23.0 + (26.0 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60.0) / 60.0
        val obliq = meanObliq + 0.00256 * cos(rad(omega))
        val decl = asin(sin(rad(obliq)) * sin(rad(appLong)))
        val y = tan(rad(obliq) / 2).pow(2)
        val eqTime = 4.0 * deg(
            y * sin(2 * rad(l0)) - 2 * e * sin(rad(m)) + 4 * e * y * sin(rad(m)) * cos(2 * rad(l0)) -
                0.5 * y * y * sin(4 * rad(l0)) - 1.25 * e * e * sin(2 * rad(m))
        )
        val minutesUtc = ((epochMillis % 86_400_000L) + 86_400_000L) % 86_400_000L / 60_000.0
        val trueSolarTime = (minutesUtc + eqTime + 4.0 * lonDeg).mod(1440.0)
        val hourAngle = rad(trueSolarTime / 4.0 - 180.0)
        val lat = rad(latDeg)
        val cosZ = (sin(lat) * sin(decl) + cos(lat) * cos(decl) * cos(hourAngle)).coerceIn(-1.0, 1.0)
        val zenith = acos(cosZ)
        val az = (deg(atan2(sin(hourAngle), cos(hourAngle) * sin(lat) - tan(decl) * cos(lat))) + 180.0).mod(360.0)
        var elev = 90.0 - deg(zenith)
        elev += refraction(elev)
        return SunPosition(az, elev)
    }

    /** Refração atmosférica (graus), fórmula NOAA. */
    private fun refraction(el: Double): Double {
        if (el > 85.0) return 0.0
        val te = tan(rad(el))
        val sec = when {
            el > 5.0 -> 58.1 / te - 0.07 / te.pow(3) + 0.000086 / te.pow(5)
            el > -0.575 -> 1735.0 + el * (-518.2 + el * (103.4 + el * (-12.79 + el * 0.711)))
            else -> -20.772 / te
        }
        return sec / 3600.0
    }
}
