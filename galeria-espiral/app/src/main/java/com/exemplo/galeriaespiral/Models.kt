package com.exemplo.galeriaespiral

import android.net.Uri
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

// ==========================================
// MODELOS DE DADOS E ENUMS
// ==========================================

data class MediaItem(
    val id: Long,
    val uri: Uri,
    val name: String,
    val dateMillis: Long,
    val bucketName: String,
    val sizeBytes: Long,
    val width: Int,
    val height: Int,
    val isVideo: Boolean,
    val durationMs: Long,
    /** Só para itens da lixeira: quando o Android vai apagá-los de vez (0 = não está na lixeira). */
    val expiresMillis: Long = 0L
) {
    val aspectRatio: Float
        get() = if (width > 0 && height > 0) width.toFloat() / height.toFloat() else 1.333f
}

data class AlbumItem(
    val name: String,
    val coverUri: Uri,
    val count: Int,
    val items: List<MediaItem>
)

data class DayGroup(
    val label: String,
    val items: List<MediaItem>,
    val dayKey: Long = 0L
)

enum class ViewMode(val label: String, val description: String) {
    GRID("Grade", "2 a 5 colunas · barra de pastas à esquerda"),
    LIST("Lista", "Pequena, média ou grande"),
    FEED("Feed", "1 coluna · proporção original"),
    TIMELINE("Linha do tempo", "Fluxo cronológico · recentes em destaque"),
    SPIRAL_TOP("Espiral por cima", "Fotos giram para dentro da tela · por álbum"),
    SPIRAL_TORNADO("Espiral tornado", "Fotos sobem girando como um tornado · por álbum"),
    BOARD("Tabuleiro", "Cartas em pé, em fileiras de 3 que somem ao fundo · por álbum"),
    GLOBE("Globo", "Esfera de fotos que gira com o dedo · por álbum");

    val isSpiral: Boolean get() = this == SPIRAL_TOP || this == SPIRAL_TORNADO
}

/** Álbum virtual com as fotos favoritas: aparece em todos os modos, como um álbum qualquer. */
const val FAVORITES_ALBUM = "★ Favoritos"

/** Modo em que o app abre. */
val DefaultViewMode = ViewMode.SPIRAL_TORNADO

enum class ListSize(val short: String, val description: String) {
    SMALL("P", "Lista pequena"),
    MEDIUM("M", "Lista média"),
    LARGE("G", "Lista grande")
}

enum class MainTab { PHOTOS, ALBUMS }

val AlbumPreviewNames = listOf("Pequena", "Média", "Grande")

// ==========================================
// FORMATAÇÃO (pt-BR) — usada só na thread principal
// ==========================================

object Fmt {
    private val locale: Locale = Locale.forLanguageTag("pt-BR")
    private val dayShortFmt = SimpleDateFormat("EEE, d 'de' MMM", locale)
    private val dayFullFmt = SimpleDateFormat("EEE, d 'de' MMM 'de' yyyy", locale)
    private val timeFmt = SimpleDateFormat("HH:mm", locale)

    fun dayIndex(millis: Long): Long {
        val offset = TimeZone.getDefault().getOffset(millis)
        return Math.floorDiv(millis + offset, 86_400_000L)
    }

    fun dayLabel(millis: Long): String {
        val diff = dayIndex(System.currentTimeMillis()) - dayIndex(millis)
        return when (diff) {
            0L -> "Hoje"
            1L -> "Ontem"
            else -> dayShortFmt.format(Date(millis))
        }
    }

    /** "Hoje", "Ontem" ou "25 nov." — para listas compactas. */
    fun dayCompact(millis: Long): String {
        val diff = dayIndex(System.currentTimeMillis()) - dayIndex(millis)
        return when (diff) {
            0L -> "Hoje"
            1L -> "Ontem"
            else -> SimpleDateFormat("d MMM", locale).format(Date(millis))
        }
    }

    fun dayFull(millis: Long): String = dayFullFmt.format(Date(millis))

    fun time(millis: Long): String = timeFmt.format(Date(millis))

    fun size(bytes: Long): String {
        val mb = bytes / (1024.0 * 1024.0)
        return if (mb >= 1.0) String.format(locale, "%.1f MB", mb)
        else String.format(locale, "%d KB", bytes / 1024)
    }

    fun resolution(item: MediaItem): String =
        if (item.width > 0 && item.height > 0) "${item.width}×${item.height}" else "—"

    fun duration(ms: Long): String {
        val total = ms / 1000
        return String.format(locale, "%d:%02d", total / 60, total % 60)
    }
}

fun groupByDay(items: List<MediaItem>): List<DayGroup> {
    val result = ArrayList<DayGroup>()
    var currentKey = Long.MIN_VALUE
    var currentLabel = ""
    var bucket = ArrayList<MediaItem>()
    for (media in items) {
        val key = Fmt.dayIndex(media.dateMillis)
        if (key != currentKey) {
            if (bucket.isNotEmpty()) result.add(DayGroup(currentLabel, bucket, currentKey))
            bucket = ArrayList()
            currentKey = key
            currentLabel = Fmt.dayLabel(media.dateMillis)
        }
        bucket.add(media)
    }
    if (bucket.isNotEmpty()) result.add(DayGroup(currentLabel, bucket, currentKey))
    return result
}
