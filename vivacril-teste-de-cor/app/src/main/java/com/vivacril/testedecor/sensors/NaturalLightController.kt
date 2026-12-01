package com.vivacril.testedecor.sensors

import android.content.Context
import android.hardware.GeomagneticField
import android.hardware.SensorManager
import com.vivacril.testedecor.astro.CameraPose
import com.vivacril.testedecor.astro.Daylight
import com.vivacril.testedecor.astro.NaturalLight
import com.vivacril.testedecor.astro.SolarPosition
import com.vivacril.testedecor.astro.SunPosition
import java.time.ZoneId
import java.time.ZonedDateTime
import java.time.format.DateTimeFormatter
import java.util.Locale

/** Junta hora/data, localização e orientação do aparelho para obter a luz natural no momento. */
class NaturalLightController(context: Context) {
    val orientation = OrientationSensor(context)
    val locationProvider = LocationProvider(context)

    /** Aplica a luz natural estimada na cor simulada. */
    @Volatile var apply = false
    /** Minuto do dia (hora local) simulado; null = agora. */
    @Volatile var simMinuteOfDay: Int? = null

    class Snapshot(
        val time: ZonedDateTime, val simulated: Boolean,
        val lat: Double?, val lon: Double?, val locAccuracyM: Float?,
        val sun: SunPosition?, val pose: CameraPose?, val compassWeak: Boolean,
        val daylight: Daylight?,
    )

    fun start() { orientation.start(); locationProvider.start() }
    fun stop() { orientation.stop(); locationProvider.stop() }

    fun snapshot(): Snapshot {
        val zone = ZoneId.systemDefault()
        var t = ZonedDateTime.now(zone)
        val sim = simMinuteOfDay
        if (sim != null) t = t.withHour(sim / 60).withMinute(sim % 60).withSecond(0).withNano(0)
        val loc = locationProvider.location
        val sun = loc?.let { SolarPosition.compute(t.toInstant().toEpochMilli(), it.latitude, it.longitude) }
        val decl = loc?.let { GeomagneticField(it.latitude.toFloat(), it.longitude.toFloat(), it.altitude.toFloat(), t.toInstant().toEpochMilli()).declination.toDouble() } ?: 0.0
        val pose = orientation.pose(decl)
        val weak = orientation.accuracy <= SensorManager.SENSOR_STATUS_ACCURACY_LOW
        val dl = if (sun != null) NaturalLight.daylight(sun, pose) else null
        return Snapshot(t, sim != null, loc?.latitude, loc?.longitude, loc?.takeIf { it.hasAccuracy() }?.accuracy, sun, pose, weak, dl)
    }

    /** Linha curta para o HUD. */
    fun hudLine(s: Snapshot): String {
        val sun = s.sun ?: return "☀ Luz natural: aguardando localização…"
        val sb = StringBuilder("☀ Sol ${sun.azimuthDeg.toInt()}° ${NaturalLight.compass(sun.azimuthDeg)} · elev ${sun.elevationDeg.toInt()}°")
        if (!sun.isUp) sb.append(" (abaixo do horizonte)")
        s.pose?.takeIf { it.lookingAtWall }?.let { sb.append(" · parede ${NaturalLight.compass(it.wallFacingDeg)}") }
        s.daylight?.incidenceDeg?.let { sb.append(" · incidência ${it.toInt()}°") }
        s.daylight?.cctKelvin?.let { sb.append(" · ${it} K") }
        return sb.toString()
    }

    /** Texto completo para o diálogo. */
    fun details(s: Snapshot): String {
        val f = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm", Locale("pt", "BR"))
        val b = StringBuilder()
        b.append("Data e hora: ${f.format(s.time)} (${s.time.zone})${if (s.simulated) " — SIMULADO" else ""}\n")
        if (s.lat == null) b.append("Localização: indisponível (permissão negada, GPS desligado ou sem sinal).\n")
        else b.append(String.format(Locale.US, "Localização: %.3f°, %.3f°%s\n", s.lat, s.lon, s.locAccuracyM?.let { " (±${it.toInt()} m)" } ?: ""))
        val sun = s.sun
        if (sun != null) {
            b.append(String.format(Locale.US, "Sol: azimute %.1f° (%s), elevação %.1f°%s\n", sun.azimuthDeg, NaturalLight.compass(sun.azimuthDeg), sun.elevationDeg, if (sun.isUp) "" else " — abaixo do horizonte"))
        }
        val p = s.pose
        if (p == null) b.append("Orientação: sem leitura do sensor.\n")
        else {
            b.append(String.format(Locale.US, "Câmera: aponta para %.0f° (%s), inclinação %.0f°\n", p.headingTrueDeg, NaturalLight.compass(p.headingTrueDeg), p.pitchDeg))
            if (p.lookingAtWall) b.append("Parede à frente: voltada para ${NaturalLight.compass(p.wallFacingDeg)} (${p.wallFacingDeg.toInt()}°)\n")
            else b.append("Aponte a câmera na horizontal para estimar a parede.\n")
        }
        s.daylight?.let { d ->
            d.cctKelvin?.let { b.append("Temperatura de cor típica da luz natural: $it K\n") }
            if (d.incidenceDeg != null) {
                b.append(String.format(Locale.US, "Sol bate direto na parede, a %.0f° da normal.\n", d.incidenceDeg))
            } else if (sun != null && sun.isUp && p?.lookingAtWall == true) {
                b.append("Sol não bate direto nessa parede agora (só luz do céu).\n")
            }
            Unit
        }
        if (s.compassWeak) b.append("\n⚠ Bússola com baixa precisão: balance o celular desenhando um 8 no ar.")
        b.append("\n\nObs.: a posição do sol é calculada; quanto de luz chega à parede dentro de casa depende de janelas, nuvens e obstruções, que o app não mede.")
        return b.toString()
    }
}
