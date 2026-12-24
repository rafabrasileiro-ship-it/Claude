package com.exemplo.galeriaespiral

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapShader
import android.graphics.Shader
import androidx.core.graphics.drawable.toBitmap
import coil.imageLoader
import coil.request.ImageRequest
import coil.request.SuccessResult
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

// ==========================================
// MINIATURA COMO TEXTURA
//
// As fotos da espiral curva e do tabuleiro são desenhadas como faixas de triângulos (drawVertices) com a
// imagem de textura. Aqui a miniatura é carregada e preparada: um shader da imagem e as coordenadas de
// textura de cada vértice, já com o recorte central na proporção da foto.
// ==========================================

internal const val TEXTURE_PX = 320     // lado máximo da miniatura carregada

internal class PhotoTexture(val shader: BitmapShader, val texs: FloatArray, val bitmap: Bitmap)

/**
 * Carrega a miniatura de [media]. [aspect] é a proporção largura/altura da foto na tela (o recorte
 * central usa isso) e [slices] o número de fatias verticais da faixa de triângulos: 1 para um quadrilátero.
 * Os vértices seguem a ordem da faixa: topo da fatia 0, base da fatia 0, topo da fatia 1, ...
 */
internal suspend fun loadPhotoTexture(context: Context, media: MediaItem, aspect: Float, slices: Int): PhotoTexture? {
    val request = ImageRequest.Builder(context)
        .data(media.uri)
        .size(TEXTURE_PX)
        .allowHardware(false)      // o shader precisa de um bitmap em memória
        .build()
    val result = context.imageLoader.execute(request) as? SuccessResult ?: return null
    return withContext(Dispatchers.Default) {
        val bitmap = result.drawable.toBitmap(config = Bitmap.Config.ARGB_8888)
        val bw = bitmap.width.toFloat()
        val bh = bitmap.height.toFloat()
        if (bw < 1f || bh < 1f) return@withContext null
        // Recorte central com a proporção que a foto tem na tela.
        val cropW: Float
        val cropH: Float
        if (bw / bh > aspect) { cropH = bh; cropW = bh * aspect } else { cropW = bw; cropH = bw / aspect }
        val left = (bw - cropW) / 2f
        val top = (bh - cropH) / 2f
        val texs = FloatArray(4 * (slices + 1))
        for (c in 0..slices) {
            val u = left + cropW * c / slices
            for (row in 0..1) {
                val v = (2 * c + row) * 2
                texs[v] = u
                texs[v + 1] = top + cropH * row
            }
        }
        PhotoTexture(BitmapShader(bitmap, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP), texs, bitmap)
    }
}
