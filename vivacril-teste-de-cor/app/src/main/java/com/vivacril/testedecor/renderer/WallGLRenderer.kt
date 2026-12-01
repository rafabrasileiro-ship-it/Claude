package com.vivacril.testedecor.renderer

import android.content.Context
import android.graphics.BitmapFactory
import android.opengl.GLES30
import android.opengl.GLSurfaceView
import android.opengl.GLUtils
import com.vivacril.testedecor.R
import com.vivacril.testedecor.camera.FrameData
import com.vivacril.testedecor.camera.FrameExchange
import com.vivacril.testedecor.camera.FrameGeometry
import com.vivacril.testedecor.color.ColorScience
import java.nio.ByteBuffer
import java.nio.ByteOrder
import javax.microedition.khronos.egl.EGLConfig
import javax.microedition.khronos.opengles.GL10

/**
 * Pipeline OpenGL ES 3.0 de uma passada: câmera + máscara + textura -> shader colorimétrico.
 * Renderiza sob demanda (RENDERMODE_WHEN_DIRTY): a cada frame novo, máscara nova ou mudança de parâmetro.
 */
class WallGLRenderer(private val context: Context, private val exchange: FrameExchange) : GLSurfaceView.Renderer {
    @Volatile var params = PaintParams()
    @Volatile var compareMode = CompareMode.CURTAIN
    @Volatile var splitX = 0.5f
    @Volatile var wallMean = 0.30f
    @Volatile var refineEdges = true
    /** Luz natural estimada (sol + orientação); a calibração por folha branca, se houver, tem prioridade. */
    @Volatile var daylight: com.vivacril.testedecor.astro.Daylight? = null
    /** Congelado: não envia frames novos para a GPU (foto parada na tela de revisão). */
    @Volatile var frozen = false
    @Volatile var viewCrop = floatArrayOf(1f, 1f, 0f, 0f); private set

    var glView: GLSurfaceView? = null
    fun invalidate() { glView?.requestRender() }

    private var program = 0
    private var vbo = 0
    private var camTex = 0; private var maskTex = 0; private var patTex = 0
    private var camW = 0; private var camH = 0; private var uploadedSeq = -1L
    private var loadedPattern: String? = "<none>"
    private var viewW = 1; private var viewH = 1
    private var frameAspect = 4f / 3f
    private var rotation = 0
    private var hasFrame = false
    private val maskLock = Any()
    private var pendingMask: ByteArray? = null
    private val locs = HashMap<String, Int>()

    private var lastMask: ByteArray? = null
    fun setMask(bytes: ByteArray) { synchronized(maskLock) { pendingMask = bytes; lastMask = bytes }; invalidate() }
    fun runOnGl(block: () -> Unit) { glView?.queueEvent(block); invalidate() }

    override fun onSurfaceCreated(gl: GL10?, config: EGLConfig?) {
        program = GlUtil.program(GlUtil.readRaw(context, R.raw.passthrough_vert), GlUtil.readRaw(context, R.raw.wall_paint_frag))
        locs.clear()
        val q = floatArrayOf(-1f, -1f, 1f, -1f, -1f, 1f, 1f, 1f)
        val buf = ByteBuffer.allocateDirect(q.size * 4).order(ByteOrder.nativeOrder()).apply { asFloatBuffer().put(q) }
        val b = IntArray(1); GLES30.glGenBuffers(1, b, 0); vbo = b[0]
        GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, vbo)
        GLES30.glBufferData(GLES30.GL_ARRAY_BUFFER, q.size * 4, buf, GLES30.GL_STATIC_DRAW)
        GLES30.glActiveTexture(GLES30.GL_TEXTURE0); camTex = GlUtil.newTexture()
        GLES30.glActiveTexture(GLES30.GL_TEXTURE1); maskTex = GlUtil.newTexture()
        GLES30.glPixelStorei(GLES30.GL_UNPACK_ALIGNMENT, 1)
        GLES30.glTexImage2D(GLES30.GL_TEXTURE_2D, 0, GLES30.GL_R8, 1, 1, 0, GLES30.GL_RED, GLES30.GL_UNSIGNED_BYTE, ByteBuffer.allocateDirect(1))
        GLES30.glActiveTexture(GLES30.GL_TEXTURE2); patTex = GlUtil.newTexture(GLES30.GL_LINEAR_MIPMAP_LINEAR, GLES30.GL_REPEAT)
        loadedPattern = "<none>"; camW = 0; camH = 0; uploadedSeq = -1; hasFrame = false
        synchronized(maskLock) { pendingMask = lastMask }  // contexto novo (app voltou do segundo plano): reenvia a máscara
    }

    override fun onSurfaceChanged(gl: GL10?, width: Int, height: Int) {
        viewW = width; viewH = height
        GLES30.glViewport(0, 0, width, height)
    }

    override fun onDrawFrame(gl: GL10?) {
        upload()
        GLES30.glClearColor(0f, 0f, 0f, 1f); GLES30.glClear(GLES30.GL_COLOR_BUFFER_BIT)
        if (!hasFrame) return
        viewCrop = FrameGeometry.crop(viewW.toFloat() / viewH, frameAspect)
        draw(0, viewW, viewH, compareMode, viewCrop)
    }

    /** Envia frame, máscara e textura de acabamento pendentes para a GPU (sempre na thread GL). */
    private fun upload() {
        if (!frozen || camW == 0) {
            val f: FrameData? = exchange.acquireLatest()
            try { if (f != null && f.seq != uploadedSeq) uploadFrame(f) } finally { exchange.release() }
        }
        val m = synchronized(maskLock) { pendingMask.also { pendingMask = null } }
        if (m != null) {
            val n = Math.round(Math.sqrt(m.size.toDouble())).toInt()
            GLES30.glActiveTexture(GLES30.GL_TEXTURE1); GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, maskTex)
            GLES30.glPixelStorei(GLES30.GL_UNPACK_ALIGNMENT, 1)
            GLES30.glTexImage2D(GLES30.GL_TEXTURE_2D, 0, GLES30.GL_R8, n, n, 0, GLES30.GL_RED, GLES30.GL_UNSIGNED_BYTE,
                ByteBuffer.allocateDirect(m.size).apply { put(m); rewind() })
            maskSize = n
        }
        ensurePattern(params.texture)
    }
    private var maskSize = 512

    private fun uploadFrame(f: FrameData) {
        GLES30.glActiveTexture(GLES30.GL_TEXTURE0); GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, camTex)
        GLES30.glPixelStorei(GLES30.GL_UNPACK_ALIGNMENT, 4)
        f.buffer.rewind()
        if (f.width != camW || f.height != camH) {
            GLES30.glTexImage2D(GLES30.GL_TEXTURE_2D, 0, GLES30.GL_RGBA8, f.width, f.height, 0, GLES30.GL_RGBA, GLES30.GL_UNSIGNED_BYTE, f.buffer)
            camW = f.width; camH = f.height
        } else {
            GLES30.glTexSubImage2D(GLES30.GL_TEXTURE_2D, 0, 0, 0, f.width, f.height, GLES30.GL_RGBA, GLES30.GL_UNSIGNED_BYTE, f.buffer)
        }
        uploadedSeq = f.seq; rotation = f.rotation; frameAspect = f.uprightAspect; hasFrame = true
    }

    private fun ensurePattern(name: String?) {
        if (name == loadedPattern) return
        GLES30.glActiveTexture(GLES30.GL_TEXTURE2); GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, patTex)
        if (name == null) {
            GLES30.glPixelStorei(GLES30.GL_UNPACK_ALIGNMENT, 1)
            GLES30.glTexImage2D(GLES30.GL_TEXTURE_2D, 0, GLES30.GL_R8, 1, 1, 0, GLES30.GL_RED, GLES30.GL_UNSIGNED_BYTE,
                ByteBuffer.allocateDirect(1).apply { put(127.toByte()); rewind() })
        } else {
            val bmp = context.assets.open("textures/$name").use { BitmapFactory.decodeStream(it) }
            GLUtils.texImage2D(GLES30.GL_TEXTURE_2D, 0, bmp, 0)
            GLES30.glGenerateMipmap(GLES30.GL_TEXTURE_2D)
            bmp.recycle()
        }
        loadedPattern = name
    }

    private fun loc(n: String) = locs.getOrPut(n) { GLES30.glGetUniformLocation(program, n) }

    /** Desenha no framebuffer [fbo] (0 = tela). Mesma função serve tela e captura => mesmo resultado. */
    fun draw(fbo: Int, w: Int, h: Int, mode: Int, crop: FloatArray) {
        val p = params
        GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, fbo)
        GLES30.glViewport(0, 0, w, h)
        GLES30.glUseProgram(program)
        GLES30.glActiveTexture(GLES30.GL_TEXTURE0); GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, camTex)
        GLES30.glActiveTexture(GLES30.GL_TEXTURE1); GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, maskTex)
        GLES30.glActiveTexture(GLES30.GL_TEXTURE2); GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, patTex)
        GLES30.glUniform1i(loc("uCameraTex"), 0); GLES30.glUniform1i(loc("uWallMaskTex"), 1); GLES30.glUniform1i(loc("uFinishPatternTex"), 2)
        GLES30.glUniform1i(loc("uRotation"), rotation)
        GLES30.glUniform2f(loc("uCropScale"), crop[0], crop[1]); GLES30.glUniform2f(loc("uCropOffset"), crop[2], crop[3])
        GLES30.glUniform1f(loc("uFrameAspect"), frameAspect)
        GLES30.glUniform2f(loc("uMaskTexel"), 1f / maskSize, 1f / maskSize)
        GLES30.glUniform1i(loc("uRefine"), if (refineEdges) 1 else 0)
        GLES30.glUniform3f(loc("uTargetColorSRGB"), p.rgb[0], p.rgb[1], p.rgb[2])
        GLES30.glUniform1f(loc("uTargetLRV"), p.lrv)
        GLES30.glUniform1f(loc("uWallMeanLuma"), wallMean)
        val cal = p.calibration
        val dl = daylight
        val tint = cal?.ambientTint ?: dl?.tint ?: floatArrayOf(1f, 1f, 1f)
        val corr = cal?.whiteCorrection ?: floatArrayOf(1f, 1f, 1f)
        GLES30.glUniform3f(loc("uAmbientLightTint"), tint[0], tint[1], tint[2])
        GLES30.glUniform3f(loc("uWhiteCardCorrection"), corr[0], corr[1], corr[2])
        GLES30.glUniform1f(loc("uAmbientExposure"), cal?.exposure ?: (ColorScience.autoExposure(wallMean) * (dl?.exposureScale ?: 1f)).coerceIn(0.6f, 1.3f))
        GLES30.glUniform1i(loc("uFinishType"), p.finishType)
        GLES30.glUniform1f(loc("uPatternStrength"), p.patternStrength)
        GLES30.glUniform1f(loc("uPatternScale"), p.patternScale)
        GLES30.glUniform1i(loc("uCompareMode"), mode)
        GLES30.glUniform1f(loc("uSplitX"), splitX)
        GLES30.glUniform1f(loc("uPaintOpacity"), 1f)
        GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, vbo)
        GLES30.glEnableVertexAttribArray(0)
        GLES30.glVertexAttribPointer(0, 2, GLES30.GL_FLOAT, false, 0, 0)
        GLES30.glDrawArrays(GLES30.GL_TRIANGLE_STRIP, 0, 4)
    }

    /** Tamanho do frame em pé atualmente na GPU (0 se ainda não há frame). */
    fun frameSize(): Pair<Int, Int> =
        if (!hasFrame) 0 to 0 else (if (rotation % 2 == 1) camH to camW else camW to camH)

    /** Só na thread GL: sincroniza GPU com os dados mais novos (frame + máscara). */
    fun syncOnGl() = upload()
}
