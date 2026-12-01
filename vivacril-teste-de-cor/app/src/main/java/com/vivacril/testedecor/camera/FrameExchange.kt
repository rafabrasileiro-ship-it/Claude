package com.vivacril.testedecor.camera

import com.vivacril.testedecor.color.ColorScience
import java.nio.ByteBuffer
import java.nio.ByteOrder

/** Um frame RGBA da câmera (orientação do sensor) + quanto girar para ficar em pé. */
class FrameData(val buffer: ByteBuffer, val width: Int, val height: Int, val rotation: Int, val seq: Long) {
    val uprightW get() = if (rotation % 2 == 1) height else width
    val uprightH get() = if (rotation % 2 == 1) width else height
    val uprightAspect get() = uprightW.toFloat() / uprightH
}

/**
 * Passa frames da thread de análise para a thread GL sem alocar a cada quadro:
 * 3 buffers diretos; nunca se escreve no que foi publicado nem no que o GL está lendo.
 */
class FrameExchange {
    private val lock = Any()
    private var buffers = arrayOfNulls<ByteBuffer>(3)
    private var bufW = 0
    private var bufH = 0
    private var published = -1
    private var inUse = -1
    private var latest: FrameData? = null
    private var seq = 0L

    fun acquireForWrite(w: Int, h: Int): ByteBuffer = synchronized(lock) {
        if (w != bufW || h != bufH) {
            buffers = Array(3) { ByteBuffer.allocateDirect(w * h * 4).order(ByteOrder.nativeOrder()) }
            bufW = w; bufH = h; published = -1; inUse = -1; latest = null
        }
        var idx = 0
        while (idx == published || idx == inUse) idx++
        writing = idx
        buffers[idx]!!.also { it.clear() }
    }
    private var writing = 0

    fun publish(rotation: Int): FrameData = synchronized(lock) {
        val f = FrameData(buffers[writing]!!, bufW, bufH, rotation, ++seq)
        published = writing; latest = f
        f
    }

    /** Pega o frame mais recente para o GL ler (marca em uso até [release]). */
    fun acquireLatest(): FrameData? = synchronized(lock) { inUse = published; latest }
    fun release() = synchronized(lock) { inUse = -1 }
    fun peek(): FrameData? = synchronized(lock) { latest }

    /**
     * Média LINEAR RGB de uma janela (raio em pixels do sensor) em torno do ponto (nx,ny) do frame em pé.
     * Usado pela calibração com folha branca.
     */
    fun sampleLinear(nx: Float, ny: Float, radius: Int = 10): FloatArray? = synchronized(lock) {
        val f = latest ?: return null
        val (s, t) = FrameGeometry.uprightToSrc(f.rotation, nx, ny)
        val cx = (s * f.width).toInt().coerceIn(0, f.width - 1)
        val cy = (t * f.height).toInt().coerceIn(0, f.height - 1)
        val b = f.buffer
        var r = 0f; var g = 0f; var bl = 0f; var n = 0
        for (y in maxOf(0, cy - radius)..minOf(f.height - 1, cy + radius))
            for (x in maxOf(0, cx - radius)..minOf(f.width - 1, cx + radius)) {
                val o = (y * f.width + x) * 4
                r += ColorScience.SRGB_TO_LINEAR[b.get(o).toInt() and 255]
                g += ColorScience.SRGB_TO_LINEAR[b.get(o + 1).toInt() and 255]
                bl += ColorScience.SRGB_TO_LINEAR[b.get(o + 2).toInt() and 255]
                n++
            }
        if (n == 0) null else floatArrayOf(r / n, g / n, bl / n)
    }
}
