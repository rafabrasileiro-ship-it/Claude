package com.vivacril.testedecor

import android.Manifest
import android.content.pm.PackageManager
import android.opengl.GLSurfaceView
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import com.vivacril.testedecor.camera.CameraController
import com.vivacril.testedecor.camera.FrameExchange
import com.vivacril.testedecor.camera.FrameGeometry
import com.vivacril.testedecor.camera.LiveAnalyzer
import com.vivacril.testedecor.color.Calibration
import com.vivacril.testedecor.color.WhiteCardCalibrator
import com.vivacril.testedecor.data.CatalogRepository
import com.vivacril.testedecor.data.PaintColor
import com.vivacril.testedecor.data.ProductLine
import com.vivacril.testedecor.renderer.CompareMode
import com.vivacril.testedecor.renderer.DualFrameCapturer
import com.vivacril.testedecor.renderer.PaintParams
import com.vivacril.testedecor.renderer.WallGLRenderer
import com.vivacril.testedecor.segmentation.LightingEstimator
import com.vivacril.testedecor.segmentation.MaskPipeline
import com.vivacril.testedecor.segmentation.WallSegmenter
import com.vivacril.testedecor.sensors.NaturalLightController
import com.vivacril.testedecor.ui.NaturalLightDialog
import android.widget.HorizontalScrollView
import com.vivacril.testedecor.storage.GallerySaver
import com.vivacril.testedecor.ui.CalibrationDialog
import com.vivacril.testedecor.ui.ComparisonOverlay
import com.vivacril.testedecor.ui.PaintSelector
import com.vivacril.testedecor.ui.ReviewScreen
import com.vivacril.testedecor.ui.Theme
import com.vivacril.testedecor.ui.dp
import com.vivacril.testedecor.ui.pill
import com.vivacril.testedecor.ui.rounded
import com.vivacril.testedecor.ui.setPillStyle
import com.vivacril.testedecor.ui.show

class MainActivity : AppCompatActivity() {
    private val exchange = FrameExchange()
    private val masks = MaskPipeline()
    private val light = LightingEstimator()
    private lateinit var renderer: WallGLRenderer
    private lateinit var glView: GLSurfaceView
    private lateinit var capturer: DualFrameCapturer
    private lateinit var overlay: ComparisonOverlay
    private lateinit var selector: PaintSelector
    private lateinit var review: ReviewScreen
    private lateinit var banner: TextView
    private lateinit var liveBar: LinearLayout
    private lateinit var liveWrap: View
    private lateinit var sunInfo: TextView
    private lateinit var sunBtn: TextView
    private lateinit var naturalLight: NaturalLightController
    private lateinit var shutter: View
    private lateinit var modeBtn: TextView
    private lateinit var calibBtn: TextView
    private lateinit var allWallsBtn: TextView
    private var analyzer: LiveAnalyzer? = null
    private var camera: CameraController? = null
    private var segmenter: WallSegmenter? = null
    private var calibration: Calibration? = null
    private var calibrating = false
    private var inReview = false
    private var liveMode = CompareMode.CURTAIN
    private val ui = Handler(Looper.getMainLooper())
    private val hideBanner = Runnable { banner.show(false) }

    private val locationPermission = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) {
        naturalLight.locationProvider.start()
        openNaturalLight()
    }

    private val cameraPermission = registerForActivityResult(ActivityResultContracts.RequestPermission()) { ok ->
        if (ok) startApp() else showPermissionNeeded()
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) startApp()
        else showPermissionRationale()
    }

    // ---------- permissão ----------
    private fun showPermissionRationale(): Unit = setContentView(messageScreen(
        "Vivacril Teste de Cor",
        "Para mostrar como a tinta ficará na sua parede, o app precisa usar a câmera. As imagens são processadas no próprio aparelho.",
        "Permitir câmera") { cameraPermission.launch(Manifest.permission.CAMERA) })

    private fun showPermissionNeeded(): Unit = setContentView(messageScreen(
        "Câmera necessária",
        "Sem acesso à câmera não é possível visualizar a tinta. Toque abaixo para tentar novamente ou libere em Configurações > Apps > Vivacril Teste de Cor.",
        "Tentar novamente") { cameraPermission.launch(Manifest.permission.CAMERA) })

    private fun messageScreen(title: String, body: String, action: String, onClick: () -> Unit): View =
        LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER
            setBackgroundColor(Theme.SURFACE); setPadding(dp(32), dp(32), dp(32), dp(32))
            addView(TextView(context).apply { text = title; textSize = 22f; setTextColor(Theme.INK); gravity = Gravity.CENTER })
            addView(TextView(context).apply { text = body; textSize = 16f; setTextColor(Theme.INK); gravity = Gravity.CENTER; setPadding(0, dp(16), 0, dp(24)) })
            addView(pill(context, action, Theme.PRIMARY, Theme.TEXT, onClick))
        }

    // ---------- montagem ----------
    private fun startApp(): Unit {
        renderer = WallGLRenderer(this, exchange)
        naturalLight = NaturalLightController(this)
        capturer = DualFrameCapturer(renderer)
        glView = GLSurfaceView(this).apply {
            setEGLContextClientVersion(3)
            setRenderer(renderer)
            renderMode = GLSurfaceView.RENDERMODE_WHEN_DIRTY
        }
        renderer.glView = glView

        overlay = ComparisonOverlay(this)
        selector = PaintSelector(this)
        banner = TextView(this).apply {
            setTextColor(Theme.TEXT); textSize = 14f; setPadding(dp(14), dp(10), dp(14), dp(10))
            background = rounded(Theme.HUD_BG, 12, context); show(false)
            setOnClickListener { show(false) }
        }
        modeBtn = pill(this, "Cortina") { cycleMode() }
        sunBtn = pill(this, "Luz natural") { onSunButton() }
        calibBtn = pill(this, "Calibrar luz") { CalibrationDialog.show(this, calibration != null, ::startCalibration, ::clearCalibration) }
        allWallsBtn = pill(this, "Todas as paredes") { masks.clearSelection(); pushMask(); allWallsBtn.show(false); say("Todas as paredes detectadas.") }.apply { show(false) }
        liveBar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
            setBackgroundColor(Theme.HUD_BG); setPadding(dp(8), dp(4), dp(8), dp(4))
            for (b in listOf(calibBtn, sunBtn, modeBtn, allWallsBtn)) addView(b, LinearLayout.LayoutParams(-2, -2).apply { setMargins(dp(4), 0, dp(4), 0) })
        }
        liveWrap = HorizontalScrollView(this).apply { isHorizontalScrollBarEnabled = false; addView(liveBar) }
        sunInfo = TextView(this).apply {
            setTextColor(Theme.TEXT); textSize = 12f; setPadding(dp(12), dp(6), dp(12), dp(6)); setBackgroundColor(Theme.HUD_BG); show(false)
        }
        shutter = View(this).apply {
            background = rounded(0xFFFFFFFF.toInt(), 40, context, 0xFF18181B.toInt(), dp(4))
            contentDescription = "Tirar foto"
            setOnClickListener { takePhoto() }
        }
        val shutterRow = FrameLayout(this).apply { addView(shutter, FrameLayout.LayoutParams(dp(72), dp(72), Gravity.CENTER)) }

        val catalog = CatalogRepository.load(this)
        selector.onChanged = { p, c -> applyPaint(p, c) }

        review = ReviewScreen(this, renderer, capturer, masks, overlay, GallerySaver(this), { selector.current() }, ::say, ::exitReview)
        review.topBar.show(false); review.actions.show(false)

        val bottom = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL; setBackgroundColor(Theme.HUD_BG)
            addView(selector); addView(shutterRow, LinearLayout.LayoutParams(-1, dp(88))); addView(review.actions)
        }
        val top = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            addView(liveWrap); addView(sunInfo); addView(review.topBar)
            addView(banner, LinearLayout.LayoutParams(-1, -2).apply { setMargins(dp(12), dp(8), dp(12), 0) })
        }
        val root = FrameLayout(this).apply {
            setBackgroundColor(0xFF000000.toInt())
            addView(glView, ViewGroup.LayoutParams(-1, -1))
            addView(this@MainActivity.overlay, ViewGroup.LayoutParams(-1, -1))
            addView(top, FrameLayout.LayoutParams(-1, -2, Gravity.TOP))
            addView(bottom, FrameLayout.LayoutParams(-1, -2, Gravity.BOTTOM))
        }
        setContentView(root)
        root.setOnApplyWindowInsetsListener { v, ins ->
            top.setPadding(0, ins.systemWindowInsetTop, 0, 0); bottom.setPadding(0, 0, 0, ins.systemWindowInsetBottom); ins
        }
        selector.setCatalog(catalog)

        overlay.listener = object : ComparisonOverlay.Listener {
            override fun onSplit(x: Float) { renderer.splitX = x; renderer.invalidate() }
            override fun onTap(nx: Float, ny: Float) = handleTap(nx, ny)
            override fun onHold(active: Boolean) {
                renderer.compareMode = if (active) CompareMode.ORIGINAL else liveMode; renderer.invalidate()
            }
            override fun onBrush(nx: Float, ny: Float) = review.onBrush(nx, ny)
        }
        applyMode()

        try { segmenter = WallSegmenter(this) } catch (t: Throwable) { say("Falha ao carregar o modelo de parede: ${t.message}") }
        segmenter?.let {
            analyzer = LiveAnalyzer(exchange, renderer, it, masks, light) { naturalLight.orientation.motionRadPerSec }
            camera = CameraController(this, analyzer!!).also { c -> c.start { e -> say("Erro na câmera: ${e.message}") } }
        }
        naturalLight.start()
        tickNaturalLight()
        showScreenAdvice()
    }

    // ---------- tinta ----------
    private fun applyPaint(p: ProductLine, c: PaintColor) {
        renderer.params = PaintParams(c.rgb, c.lrvFraction, p.shaderFinish, p.patternStrength, p.patternScale, p.texture, calibration)
        renderer.invalidate()
    }

    private fun reapplyPaint() = selector.current()?.let { applyPaint(it.first, it.second) }

    // ---------- modos de comparação ----------
    private fun cycleMode() {
        liveMode = when (liveMode) { CompareMode.CURTAIN -> CompareMode.PAINTED; CompareMode.PAINTED -> CompareMode.SIDE_BY_SIDE; else -> CompareMode.CURTAIN }
        applyMode()
        say(when (liveMode) {
            CompareMode.CURTAIN -> "Cortina: arraste a alça. À esquerda a parede original, à direita pintada."
            CompareMode.PAINTED -> "Tela cheia: segure o dedo na imagem para ver o original."
            else -> "Lado a lado: original à esquerda, pintada à direita."
        })
    }

    private fun applyMode() {
        renderer.compareMode = liveMode
        overlay.curtainVisible = liveMode == CompareMode.CURTAIN
        overlay.holdToCompare = liveMode == CompareMode.PAINTED
        modeBtn.text = when (liveMode) { CompareMode.CURTAIN -> "Cortina"; CompareMode.PAINTED -> "Tela cheia"; else -> "Lado a lado" }
        renderer.invalidate()
    }

    // ---------- toque ----------
    private fun handleTap(nx: Float, ny: Float) {
        val (fx, fy) = FrameGeometry.viewToFrame(nx, ny, renderer.viewCrop, renderer.compareMode)
        if (calibrating) { finishCalibration(fx, fy); return }
        if (masks.selectAt(fx, fy)) {
            pushMask(); allWallsBtn.show(!inReview); say("Parede selecionada. Só ela será pintada.")
        } else say("Nenhuma parede detectada nesse ponto.")
    }

    private fun pushMask() { renderer.setMask(masks.toBytes(masks.finalMask())) }

    // ---------- calibração ----------
    private fun startCalibration() { calibrating = true; say(CalibrationDialog.INSTRUCTIONS) }

    private fun finishCalibration(fx: Float, fy: Float) {
        calibrating = false
        val s = exchange.sampleLinear(fx, fy)
        val err = s?.let { WhiteCardCalibrator.validate(it[0], it[1], it[2]) } ?: "Sem imagem da câmera ainda."
        val cal = if (err == null) WhiteCardCalibrator.calibrate(s!![0], s[1], s[2]) else null
        if (cal == null) { say(err ?: "Calibração falhou."); return }
        calibration = cal; calibBtn.text = "Luz calibrada ✓"; reapplyPaint()
        say("Luz calibrada com a folha branca.")
    }

    private fun clearCalibration() { calibration = null; calibBtn.text = "Calibrar luz"; reapplyPaint(); say("Calibração removida.") }

    // ---------- foto / revisão ----------
    private fun takePhoto() {
        if (inReview) return
        shutter.isEnabled = false
        analyzer?.paused = true
        capturer.captureDual { orig, painted ->
            runOnUiThread {
                shutter.isEnabled = true
                if (orig == null || painted == null) { analyzer?.paused = false; say("Aguarde a câmera iniciar e tente de novo."); return@runOnUiThread }
                inReview = true; sunInfo.show(false)
                liveWrap.show(false); shutter.parent.let { (it as View).show(false) }
                review.enter(orig, painted)
            }
        }
    }

    private fun exitReview() {
        inReview = false
        renderer.frozen = false
        analyzer?.paused = false
        liveWrap.show(true); (shutter.parent as View).show(true)
        applyMode()
        allWallsBtn.show(masks.hasSelection)
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() { if (inReview) review.close() else @Suppress("DEPRECATION") super.onBackPressed() }

    // ---------- luz natural (data/hora + localização + giroscópio) ----------
    private fun onSunButton() {
        if (!naturalLight.locationProvider.permitted) {
            say("A localização é usada só no aparelho, para calcular a posição do sol. Nada é enviado.")
            locationPermission.launch(arrayOf(Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.ACCESS_FINE_LOCATION))
        } else openNaturalLight()
    }

    private fun openNaturalLight() = NaturalLightDialog.show(this, naturalLight) { updateNaturalLight() }

    private fun updateNaturalLight() {
        val snap = naturalLight.snapshot()
        renderer.daylight = if (naturalLight.apply) snap.daylight else null
        sunInfo.text = naturalLight.hudLine(snap)
        sunInfo.show(naturalLight.apply && !inReview)
        setPillStyle(sunBtn, if (naturalLight.apply) Theme.CHIP_ON else Theme.CHIP_OFF, if (naturalLight.apply) Theme.INK else Theme.TEXT)
        renderer.invalidate()
    }

    private fun tickNaturalLight() {
        if (!::naturalLight.isInitialized) return
        if (naturalLight.apply && !inReview) updateNaturalLight()
        ui.postDelayed({ tickNaturalLight() }, 500)
    }

    // ---------- avisos ----------
    private fun say(msg: String) {
        banner.text = msg; banner.show(true)
        ui.removeCallbacks(hideBanner); ui.postDelayed(hideBanner, 6000)
    }

    /** Brilho baixo ou Luz Noturna distorcem a percepção da cor (handoff 4.1-7). */
    private fun showScreenAdvice() {
        val cr = contentResolver
        val tips = ArrayList<String>()
        try { if (Settings.System.getInt(cr, Settings.System.SCREEN_BRIGHTNESS) < 128) tips += "aumente o brilho da tela para 75% ou mais" } catch (_: Exception) {}
        try { if (Settings.Secure.getInt(cr, "night_display_activated", 0) == 1) tips += "desative a Luz Noturna / filtro de luz azul" } catch (_: Exception) {}
        if (tips.isNotEmpty()) say("Para ver a cor fiel: " + tips.joinToString(" e ") + ".")
    }

    override fun onResume() { super.onResume(); if (::glView.isInitialized) { glView.onResume(); naturalLight.start() } }
    override fun onPause() { if (::glView.isInitialized) { glView.onPause(); naturalLight.stop() }; super.onPause() }
    override fun onDestroy() {
        camera?.stop(); analyzer?.shutdown(); segmenter?.close()
        super.onDestroy()
    }
}
