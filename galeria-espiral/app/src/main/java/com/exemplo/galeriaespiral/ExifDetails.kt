package com.exemplo.galeriaespiral

import android.content.Context
import android.media.ExifInterface
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.util.Locale
import kotlin.math.roundToInt

// ==========================================
// DADOS DA CÂMERA (EXIF) para os detalhes da foto
// ==========================================

private val ptBr: Locale = Locale.forLanguageTag("pt-BR")

private fun decimal(value: Double): String =
    if (value % 1.0 == 0.0) value.toInt().toString() else String.format(ptBr, "%.1f", value)

/** Tempo de exposição como os fotógrafos escrevem: frações para os rápidos ("1/120 s"), "0,5 s", "2 s". */
internal fun formatExposure(seconds: Double): String = when {
    seconds <= 0.0 -> ""
    seconds < 0.3 -> "1/${(1.0 / seconds).roundToInt()} s"
    else -> "${decimal(seconds)} s"
}

internal fun formatAperture(f: Double): String = if (f <= 0.0) "" else "f/${decimal(f)}"

internal fun formatFocal(mm: Double): String = if (mm <= 0.0) "" else "${decimal(mm)} mm"

/** "samsung" + "SM-G991B" -> "Samsung SM-G991B"; não repete a marca se o modelo já começa com ela. */
internal fun cameraName(make: String?, model: String?): String {
    val m = make?.trim().orEmpty()
    val n = model?.trim().orEmpty()
    return when {
        n.isEmpty() -> m.replaceFirstChar { it.titlecase(ptBr) }
        m.isEmpty() || n.startsWith(m, ignoreCase = true) -> n
        else -> "${m.replaceFirstChar { it.titlecase(ptBr) }} $n"
    }
}

/** Linhas extras dos detalhes; vazio para vídeos ou fotos sem EXIF. */
suspend fun readCameraDetails(context: Context, media: MediaItem): List<Pair<String, String>> =
    if (media.isVideo) {
        if (media.durationMs > 0) listOf("Duração" to Fmt.duration(media.durationMs)) else emptyList()
    } else withContext(Dispatchers.IO) {
        runCatching {
            context.contentResolver.openInputStream(media.uri)?.use { stream ->
                val exif = ExifInterface(stream)
                val camera = cameraName(exif.getAttribute(ExifInterface.TAG_MAKE), exif.getAttribute(ExifInterface.TAG_MODEL))
                val iso = exif.getAttributeInt("PhotographicSensitivity", 0).takeIf { it > 0 }
                    ?: exif.getAttributeInt("ISOSpeedRatings", 0)
                val exposure = listOf(
                    formatAperture(exif.getAttributeDouble(ExifInterface.TAG_F_NUMBER, 0.0)),
                    formatExposure(exif.getAttributeDouble(ExifInterface.TAG_EXPOSURE_TIME, 0.0)),
                    if (iso > 0) "ISO $iso" else "",
                    formatFocal(exif.getAttributeDouble(ExifInterface.TAG_FOCAL_LENGTH, 0.0))
                ).filter { it.isNotEmpty() }.joinToString(" · ")
                buildList {
                    if (camera.isNotEmpty()) add("Câmera" to camera)
                    if (exposure.isNotEmpty()) add("Exposição" to exposure)
                }
            }
        }.getOrNull().orEmpty()
    }
