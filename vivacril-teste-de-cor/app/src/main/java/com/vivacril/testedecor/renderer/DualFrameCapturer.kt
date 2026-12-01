package com.vivacril.testedecor.renderer

import android.graphics.Bitmap
import android.opengl.GLES30
import java.nio.ByteBuffer
import java.nio.ByteOrder

/**
 * Captura dupla sincronizada: tudo acontece num único evento da thread GL, sobre a MESMA textura de
 * câmera e a MESMA máscara => "Original" e "Pintada" coincidem pixel a pixel (zero drift).
 */
class DualFrameCapturer(private val renderer: WallGLRenderer) {
    private val full = floatArrayOf(1f, 1f, 0f, 0f)

    /** Congela o frame atual e entrega (original, pintada). [onDone] roda na thread GL. */
    fun captureDual(onDone: (Bitmap?, Bitmap?) -> Unit) = renderer.runOnGl {
        renderer.syncOnGl()
        val (w, h) = renderer.frameSize()
        if (w == 0) { onDone(null, null); return@runOnGl }
        renderer.frozen = true                   // a partir daqui nenhum frame novo entra na GPU
        val original = render(w, h, CompareMode.ORIGINAL)
        val painted = render(w, h, CompareMode.PAINTED)
        onDone(original, painted)
    }

    /** Nova versão pintada do frame congelado (troca de cor na revisão). */
    fun capturePainted(onDone: (Bitmap?) -> Unit) = renderer.runOnGl {
        val (w, h) = renderer.frameSize()
        onDone(if (w == 0) null else render(w, h, CompareMode.PAINTED))
    }

    private fun render(w: Int, h: Int, mode: Int): Bitmap {
        val tex = IntArray(1); val fbo = IntArray(1)
        GLES30.glGenTextures(1, tex, 0); GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, tex[0])
        GLES30.glTexImage2D(GLES30.GL_TEXTURE_2D, 0, GLES30.GL_RGBA8, w, h, 0, GLES30.GL_RGBA, GLES30.GL_UNSIGNED_BYTE, null)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MIN_FILTER, GLES30.GL_LINEAR)
        GLES30.glGenFramebuffers(1, fbo, 0); GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, fbo[0])
        GLES30.glFramebufferTexture2D(GLES30.GL_FRAMEBUFFER, GLES30.GL_COLOR_ATTACHMENT0, GLES30.GL_TEXTURE_2D, tex[0], 0)
        renderer.draw(fbo[0], w, h, mode, full)
        val buf = ByteBuffer.allocateDirect(w * h * 4).order(ByteOrder.nativeOrder())
        GLES30.glPixelStorei(GLES30.GL_PACK_ALIGNMENT, 4)
        GLES30.glReadPixels(0, 0, w, h, GLES30.GL_RGBA, GLES30.GL_UNSIGNED_BYTE, buf)
        GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, 0)
        GLES30.glDeleteFramebuffers(1, fbo, 0); GLES30.glDeleteTextures(1, tex, 0)
        // glReadPixels devolve de baixo para cima: inverte as linhas.
        val ints = IntArray(w * h)
        buf.rewind(); buf.asIntBuffer().get(ints)
        val flipped = IntArray(w * h)
        for (y in 0 until h) System.arraycopy(ints, (h - 1 - y) * w, flipped, y * w, w)
        val fb = ByteBuffer.allocateDirect(w * h * 4).order(ByteOrder.nativeOrder())
        fb.asIntBuffer().put(flipped)
        return Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888).also { fb.rewind(); it.copyPixelsFromBuffer(fb) }
    }
}
