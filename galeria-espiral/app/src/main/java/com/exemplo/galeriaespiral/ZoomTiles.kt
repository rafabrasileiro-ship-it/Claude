package com.exemplo.galeriaespiral

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.BitmapRegionDecoder
import android.graphics.Matrix
import android.graphics.Rect
import android.media.ExifInterface
import android.net.Uri
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

// ==========================================
// DETALHE REAL AO AMPLIAR
//
// A foto que enche a tela é uma miniatura do tamanho da tela: ampliada, ela só borra. Aqui o arquivo original
// é aberto com um decodificador de regiões: só o pedaço que aparece é decodificado, na resolução da tela, e
// desenhado por cima da miniatura. Assim a nitidez vai até o último pixel da foto, qualquer que seja o
// tamanho (50 ou 200 megapixels) e sem estourar a memória.
// ==========================================

/** Um pedaço decodificado: [region] são os pixels da foto (já na orientação certa) que ele cobre. */
internal class Tile(val bitmap: Bitmap, val region: PxRect)

/** O que o zoom precisa de um decodificador de regiões (o do Android, ou um falso nos testes). */
internal interface RegionSource {
    val width: Int
    val height: Int
    val isRecycled: Boolean
    fun decodeRegion(rect: Rect, sample: Int): Bitmap?
    fun recycle()
}

private class AndroidRegionSource(private val decoder: BitmapRegionDecoder) : RegionSource {
    override val width: Int get() = decoder.width
    override val height: Int get() = decoder.height
    override val isRecycled: Boolean get() = decoder.isRecycled
    override fun decodeRegion(rect: Rect, sample: Int): Bitmap? =
        decoder.decodeRegion(rect, BitmapFactory.Options().apply { inSampleSize = sample })
    override fun recycle() = decoder.recycle()
}

internal class TileSource internal constructor(
    private val decoder: RegionSource,
    private val rotation: Int
) {
    /** Tamanho da foto na orientação certa (o do arquivo, trocado se ela estiver deitada no EXIF). */
    val width: Int = if (rotation % 180 == 0) decoder.width else decoder.height
    val height: Int = if (rotation % 180 == 0) decoder.height else decoder.width

    /**
     * Decodifica [region] (pixels da foto na orientação certa) reduzida por [sample]. Devolve null se algo
     * falhar ou se o decodificador já foi fechado.
     */
    suspend fun decode(region: PxRect, sample: Int): Tile? = withContext(Dispatchers.IO) {
        synchronized(this@TileSource) {
            if (decoder.isRecycled) return@synchronized null
            runCatching {
                val oriented = region.roundedOut(width, height)
                if (oriented.isEmpty) return@runCatching null
                val raw = orientedToRaw(oriented, rotation, decoder.width, decoder.height)
                val rect = Rect(raw.left.toInt(), raw.top.toInt(), raw.right.toInt(), raw.bottom.toInt())
                val decoded = decoder.decodeRegion(rect, sample.coerceAtLeast(1)) ?: return@runCatching null
                val upright = if (rotation == 0) decoded else {
                    Bitmap.createBitmap(decoded, 0, 0, decoded.width, decoded.height, Matrix().apply { postRotate(rotation.toFloat()) }, true)
                        .also { if (it !== decoded) decoded.recycle() }
                }
                Tile(upright, oriented)
            }.getOrNull()
        }
    }

    @Synchronized
    fun close() {
        if (!decoder.isRecycled) decoder.recycle()
    }

    companion object {
        /** Abre o original; null se o formato não for suportado, a orientação for espelhada ou o arquivo sumiu. */
        suspend fun open(context: Context, uri: Uri): TileSource? = withContext(Dispatchers.IO) {
            runCatching {
                val orientation = context.contentResolver.openInputStream(uri)?.use {
                    ExifInterface(it).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)
                } ?: return@runCatching null
                val rotation = exifRotation(orientation) ?: return@runCatching null
                val decoder = context.contentResolver.openInputStream(uri)?.use {
                    @Suppress("DEPRECATION")
                    BitmapRegionDecoder.newInstance(it, false)
                } ?: return@runCatching null
                if (decoder.width <= 0 || decoder.height <= 0) return@runCatching null
                TileSource(AndroidRegionSource(decoder), rotation)
            }.getOrNull()
        }
    }
}

/** Como o zoom abre o original; os testes trocam por um decodificador falso. */
internal object TileSourceFactory {
    var open: suspend (Context, Uri) -> TileSource? = { context, uri -> TileSource.open(context, uri) }
}
