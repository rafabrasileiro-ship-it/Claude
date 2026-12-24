package com.exemplo.galeriaespiral

import android.content.Context
import android.graphics.Bitmap
import android.graphics.drawable.BitmapDrawable
import android.net.Uri
import android.provider.MediaStore
import coil.ImageLoader
import coil.decode.DataSource
import coil.fetch.DrawableResult
import coil.fetch.FetchResult
import coil.fetch.Fetcher
import coil.request.Options
import coil.size.Dimension
import coil.size.Size
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import android.util.Size as PixelSize

// ==========================================
// MINIATURAS DO SISTEMA
//
// Para as fotos pequenas (grades, listas, espirais, globo), o app pede a miniatura que o próprio Android já
// guarda (ContentResolver.loadThumbnail) em vez de abrir o arquivo original: numa foto de 50 megapixels ou num
// vídeo, é muitas vezes mais rápido. Fotos grandes (visualizador, feed) continuam lendo o original.
// ==========================================

/** Acima deste lado (px) o app lê o original: a miniatura do sistema não teria nitidez suficiente. */
internal const val MAX_SYSTEM_THUMBNAIL_PX = 640

/**
 * Lado máximo (px) a pedir ao sistema para um pedido do Coil, ou null se ele é grande demais (ou "original").
 * A folga de 50% garante que o lado MENOR de uma foto 4:3 ainda cubra a célula ao cortar no centro.
 */
internal fun systemThumbnailSide(size: Size): Int? {
    val w = (size.width as? Dimension.Pixels)?.px ?: return null
    val h = (size.height as? Dimension.Pixels)?.px ?: return null
    val target = maxOf(w, h)
    if (target <= 0 || target > MAX_SYSTEM_THUMBNAIL_PX) return null
    return target * 3 / 2
}

/** Só as fotos e vídeos do MediaStore têm miniatura do sistema. */
internal fun hasSystemThumbnail(uri: Uri): Boolean =
    uri.scheme == "content" && uri.authority == MediaStore.AUTHORITY

class SystemThumbnailFetcher(
    private val context: Context,
    private val uri: Uri,
    private val side: Int
) : Fetcher {
    /** null = o sistema não conseguiu gerar: o Coil segue para o carregamento normal. */
    override suspend fun fetch(): FetchResult? {
        val bitmap: Bitmap = withContext(Dispatchers.IO) {
            runCatching { context.contentResolver.loadThumbnail(uri, PixelSize(side, side), null) }.getOrNull()
        } ?: return null
        return DrawableResult(
            drawable = BitmapDrawable(context.resources, bitmap),
            isSampled = true,
            dataSource = DataSource.DISK
        )
    }

    class Factory : Fetcher.Factory<Uri> {
        override fun create(data: Uri, options: Options, imageLoader: ImageLoader): Fetcher? {
            if (!hasSystemThumbnail(data)) return null
            val side = systemThumbnailSide(options.size) ?: return null
            return SystemThumbnailFetcher(options.context, data, side)
        }
    }
}
