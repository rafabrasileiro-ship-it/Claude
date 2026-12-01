package com.exemplo.galeriaespiral

import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min

// ==========================================
// MATEMÁTICA DO ZOOM DO VISUALIZADOR (sem Compose nem Android: roda na JVM)
//
// A foto "cabe" na área do visualizador (ContentScale.Fit); o zoom é um fator sobre esse tamanho
// (1 = cabendo inteira) mais um deslocamento do centro da foto em relação ao centro da área, em pixels.
// ==========================================

/** Zoom mínimo do teto: mesmo foto pequena amplia pelo menos isto. */
internal const val MIN_MAX_ZOOM = 8f

/** Teto de ampliação: cada pixel da foto pode ocupar até 4 x 4 pixels da tela. */
internal const val PIXEL_MAGNIFICATION = 4f

/** Nenhuma foto passa disto (evita números absurdos nas transformações). */
internal const val ABSOLUTE_MAX_ZOOM = 100f

/** Ampliação do toque duplo. */
internal const val DOUBLE_TAP_ZOOM = 3f

/** Retângulo em pixels (não depende do Android, para testar na JVM). */
internal class PxRect(val left: Float, val top: Float, val right: Float, val bottom: Float) {
    val width: Float get() = right - left
    val height: Float get() = bottom - top
    val isEmpty: Boolean get() = width <= 0f || height <= 0f
}

/** Zoom e deslocamento do centro da foto, em pixels, em relação ao centro da área. */
internal data class ZoomXf(val scale: Float = 1f, val x: Float = 0f, val y: Float = 0f) {

    /** Mantém o zoom na faixa [1, maxScale] e a foto sem deixar vão nas bordas (centrada se menor que a área). */
    fun clamped(viewW: Float, viewH: Float, fitW: Float, fitH: Float, maxScale: Float): ZoomXf {
        val s = scale.coerceIn(1f, max(1f, maxScale))
        val mx = maxPan(fitW * s, viewW)
        val my = maxPan(fitH * s, viewH)
        return ZoomXf(s, x.coerceIn(-mx, mx), y.coerceIn(-my, my))
    }

    /** Novo zoom em torno de um ponto (em pixels a partir do centro da área): o ponto não sai do lugar. */
    fun zoomedAround(newScale: Float, px: Float, py: Float): ZoomXf {
        val f = newScale / scale
        return ZoomXf(newScale, px - (px - x) * f, py - (py - y) * f)
    }
}

/** Quanto a foto pode andar a partir do centro: zero se ela é menor que a área. */
internal fun maxPan(contentPx: Float, viewPx: Float): Float = max(0f, (contentPx - viewPx) / 2f)

/** Tamanho em pixels da foto inteira cabendo numa área, dada a proporção largura/altura. */
internal fun fitSize(viewW: Float, viewH: Float, ratio: Float): Pair<Float, Float> {
    val r = if (ratio > 0f) ratio else 1f
    return if (r >= viewW / viewH) viewW to viewW / r else viewH * r to viewH
}

/**
 * Zoom máximo (em relação a "cabendo na tela") para uma foto com [imagePx] pixels de largura que, cabendo,
 * ocupa [fitPx] pixels da tela: até [PIXEL_MAGNIFICATION] pixels de tela por pixel da foto, e nunca menos
 * que [MIN_MAX_ZOOM] (fotos pequenas ou de tamanho desconhecido).
 */
internal fun maxZoomFor(imagePx: Float, fitPx: Float): Float {
    if (imagePx <= 0f || fitPx <= 0f) return MIN_MAX_ZOOM
    return (PIXEL_MAGNIFICATION * imagePx / fitPx).coerceIn(MIN_MAX_ZOOM, ABSOLUTE_MAX_ZOOM)
}

/**
 * Parte da foto (em pixels da foto, já na orientação certa) que aparece na área, com uma folga de
 * [margin] (fração do tamanho) em volta para a rolagem não mostrar vão enquanto o detalhe recarrega.
 */
internal fun visibleImageRect(
    t: ZoomXf,
    viewW: Float, viewH: Float,
    fitW: Float, fitH: Float,
    imageW: Float, imageH: Float,
    margin: Float = 0f
): PxRect {
    // tela -> foto "cabendo" -> pixels da foto
    fun u(x: Float) = ((x - viewW / 2f - t.x) / t.scale + fitW / 2f) * (imageW / fitW)
    fun v(y: Float) = ((y - viewH / 2f - t.y) / t.scale + fitH / 2f) * (imageH / fitH)
    var l = u(0f)
    var r = u(viewW)
    var top = v(0f)
    var b = v(viewH)
    val dw = (r - l) * margin
    val dh = (b - top) * margin
    l -= dw; r += dw; top -= dh; b += dh
    return PxRect(l.coerceIn(0f, imageW), top.coerceIn(0f, imageH), r.coerceIn(0f, imageW), b.coerceIn(0f, imageH))
}

/** Arredonda o retângulo para pixels inteiros, para fora (cobre tudo o que aparece). */
internal fun PxRect.roundedOut(imageW: Int, imageH: Int) = PxRect(
    floor(left).coerceIn(0f, imageW.toFloat()), floor(top).coerceIn(0f, imageH.toFloat()),
    ceil(right).coerceIn(0f, imageW.toFloat()), ceil(bottom).coerceIn(0f, imageH.toFloat())
)

/**
 * Fator de redução (potência de 2) para decodificar um pedaço da foto: o maior que ainda deixa o pedaço
 * com ao menos ~70% dos pixels da área ([targetPx]); com isso o detalhe fica nítido sem estourar a memória.
 */
internal fun tileSampleSize(regionPx: Float, targetPx: Float): Int {
    var s = 1
    while (s < 64 && regionPx / (s * 2) >= targetPx / 1.41f) s *= 2
    return s
}

/** Rotação (graus, horário) que o EXIF pede para a foto ficar em pé; null para orientações espelhadas. */
internal fun exifRotation(orientation: Int): Int? = when (orientation) {
    0, 1 -> 0       // sem informação / normal
    6 -> 90
    3 -> 180
    8 -> 270
    else -> null    // 2, 4, 5, 7: espelhadas (raras)
}

/**
 * Converte um retângulo em pixels da foto já girada (como aparece) para pixels do arquivo (sem girar),
 * que é onde o decodificador de regiões trabalha. [rotation] vem de [exifRotation]; [rawW] x [rawH] é o
 * tamanho do arquivo.
 */
internal fun orientedToRaw(r: PxRect, rotation: Int, rawW: Int, rawH: Int): PxRect = when (rotation) {
    90 -> PxRect(r.top, rawH - r.right, r.bottom, rawH - r.left)
    180 -> PxRect(rawW - r.right, rawH - r.bottom, rawW - r.left, rawH - r.top)
    270 -> PxRect(rawW - r.bottom, r.left, rawW - r.top, r.right)
    else -> r
}

/** O mesmo que [min] para dois lados da foto, mas devolve (lado maior, lado menor). */
internal fun longShort(w: Int, h: Int) = max(w, h) to min(w, h)
