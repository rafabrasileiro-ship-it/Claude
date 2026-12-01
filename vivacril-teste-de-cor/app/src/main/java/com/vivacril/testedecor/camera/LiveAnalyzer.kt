package com.vivacril.testedecor.camera

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Matrix
import android.graphics.Paint
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageProxy
import com.vivacril.testedecor.renderer.WallGLRenderer
import com.vivacril.testedecor.segmentation.LightingEstimator
import com.vivacril.testedecor.segmentation.MaskPipeline
import com.vivacril.testedecor.segmentation.WallSegmenter
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Por frame: copia o RGBA para o [FrameExchange] (o GL desenha ESSE frame) e, a cada ~60 ms,
 * gera a miniatura 512x512 em pé e roda a segmentação em outra thread (15–20 FPS de máscara).
 */
class LiveAnalyzer(
    private val exchange: FrameExchange,
    private val renderer: WallGLRenderer,
    private val segmenter: WallSegmenter,
    private val masks: MaskPipeline,
    private val light: LightingEstimator,
    private val gyro: () -> Float = { 0f },
) : ImageAnalysis.Analyzer {
    @Volatile var paused = false
    private val segExec = Executors.newSingleThreadExecutor()
    private val busy = AtomicBoolean(false)
    private var lastSeg = 0L
    private val thumb = Bitmap.createBitmap(WallSegmenter.SIZE, WallSegmenter.SIZE, Bitmap.Config.ARGB_8888)
    private val thumbPaint = Paint(Paint.FILTER_BITMAP_FLAG)
    private val pixels = IntArray(WallSegmenter.SIZE * WallSegmenter.SIZE)
    private var frameBmp: Bitmap? = null

    override fun analyze(image: ImageProxy) {
        try {
            if (paused) return
            val w = image.width; val h = image.height
            val rot = (image.imageInfo.rotationDegrees / 90) and 3
            val plane = image.planes[0]
            val dst = exchange.acquireForWrite(w, h)
            copyPlane(plane.buffer, plane.rowStride, w, h, dst)
            exchange.publish(rot)
            renderer.invalidate()

            val now = System.nanoTime()
            if (now - lastSeg > 60_000_000L && busy.compareAndSet(false, true)) {
                lastSeg = now
                makeThumb(dst, w, h, rot)
                thumb.getPixels(pixels, 0, WallSegmenter.SIZE, 0, 0, WallSegmenter.SIZE, WallSegmenter.SIZE)
                val snapshot = pixels.copyOf()
                segExec.execute {
                    try {
                        val cls = segmenter.segment(snapshot)
                        val mask = masks.update(cls, gyro())
                        light.update(snapshot, mask)
                        renderer.wallMean = light.wallMeanLuma
                        renderer.setMask(masks.toBytes(mask))
                    } finally { busy.set(false) }
                }
            }
        } finally { image.close() }
    }

    private fun copyPlane(src: java.nio.ByteBuffer, rowStride: Int, w: Int, h: Int, dst: java.nio.ByteBuffer) {
        src.rewind()
        if (rowStride == w * 4) {
            dst.put(src)
        } else {
            val row = ByteArray(w * 4)
            for (y in 0 until h) { src.position(y * rowStride); src.get(row); dst.put(row) }
        }
        dst.rewind()
    }

    private fun makeThumb(buf: java.nio.ByteBuffer, w: Int, h: Int, rot: Int) {
        var bmp = frameBmp
        if (bmp == null || bmp.width != w || bmp.height != h) { bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888); frameBmp = bmp }
        buf.rewind(); bmp!!.copyPixelsFromBuffer(buf); buf.rewind()
        val uw = if (rot % 2 == 1) h else w
        val uh = if (rot % 2 == 1) w else h
        val m = Matrix()
        m.postTranslate(-w / 2f, -h / 2f)
        m.postRotate(rot * 90f)
        m.postTranslate(uw / 2f, uh / 2f)
        m.postScale(WallSegmenter.SIZE.toFloat() / uw, WallSegmenter.SIZE.toFloat() / uh)
        Canvas(thumb).drawBitmap(bmp, m, thumbPaint)
    }

    fun shutdown() { paused = true; segExec.shutdown() }
}
