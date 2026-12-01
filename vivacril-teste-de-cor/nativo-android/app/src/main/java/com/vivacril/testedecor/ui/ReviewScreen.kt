package com.vivacril.testedecor.ui

import android.graphics.Bitmap
import android.view.Gravity
import android.view.View
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import com.vivacril.testedecor.camera.FrameGeometry
import com.vivacril.testedecor.data.PaintColor
import com.vivacril.testedecor.data.ProductLine
import com.vivacril.testedecor.renderer.CompareMode
import com.vivacril.testedecor.renderer.DualFrameCapturer
import com.vivacril.testedecor.renderer.WallGLRenderer
import com.vivacril.testedecor.segmentation.MaskPipeline
import com.vivacril.testedecor.storage.Contact
import com.vivacril.testedecor.storage.GallerySaver
import com.vivacril.testedecor.storage.ShareHelper
import java.util.concurrent.Executors

/**
 * Revisão pós-foto: o frame original, a máscara e os parâmetros ficam congelados na GPU; o usuário troca de
 * cor/linha (seletor compartilhado), arrasta a cortina Antes/Depois, corrige a máscara com o pincel e
 * exporta/solicita orçamento. Nada aqui tira uma nova foto: tudo sai do MESMO frame.
 */
class ReviewScreen(
    private val activity: AppCompatActivity,
    private val renderer: WallGLRenderer,
    private val capturer: DualFrameCapturer,
    private val masks: MaskPipeline,
    private val overlay: ComparisonOverlay,
    private val saver: GallerySaver,
    private val currentPaint: () -> Pair<ProductLine, PaintColor>?,
    private val say: (String) -> Unit,
    private val onClose: () -> Unit,
) {
    private val io = Executors.newSingleThreadExecutor()
    private var original: Bitmap? = null
    private var stamp = ""
    private var brushOn = false
    private var restore = false
    private var sizeIdx = 1
    private val radii = floatArrayOf(0.012f, 0.026f, 0.05f)
    private val sizeNames = arrayOf("Pincel P", "Pincel M", "Pincel G")

    private val back = pill(activity, "‹ Voltar") { close() }
    private val brushBtn = pill(activity, "Pincel") { toggleBrush() }
    val topBar = row().apply {
        addView(back); addView(View(activity), LinearLayout.LayoutParams(0, 1, 1f)); addView(brushBtn)
        setBackgroundColor(Theme.HUD_BG)
    }
    private val eraseBtn = pill(activity, "Apagar") { setRestore(false) }
    private val restoreBtn = pill(activity, "Restaurar") { setRestore(true) }
    private val sizeBtn: TextView = pill(activity, sizeNames[sizeIdx]) { sizeIdx = (sizeIdx + 1) % 3; updateSizeLabel() }
    private fun updateSizeLabel() { sizeBtn.text = sizeNames[sizeIdx] }
    private val brushRow = row().apply { addView(eraseBtn); addView(restoreBtn); addView(sizeBtn); show(false) }
    val actions = LinearLayout(activity).apply {
        orientation = LinearLayout.VERTICAL
        addView(brushRow)
        addView(row().apply {
            addView(pill(activity, "Salvar nova cor") { saveNewColor() })
            addView(pill(activity, "Salvar Antes/Depois") { saveMontage() })
        })
        addView(row().apply {
            addView(pill(activity, "Orçamento no WhatsApp", Theme.WHATSAPP) { sendQuote(true) },
                LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
            addView(pill(activity, "E-mail") { sendQuote(false) })
        })
    }

    private fun row() = LinearLayout(activity).apply {
        orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER
        setPadding(activity.dp(8), activity.dp(4), activity.dp(8), activity.dp(4))
        // espaçamento uniforme entre botões
        post { for (i in 0 until childCount) (getChildAt(i).layoutParams as? LinearLayout.LayoutParams)?.setMargins(activity.dp(4), 0, activity.dp(4), 0) }
    }

    fun enter(originalBmp: Bitmap, paintedBmp: Bitmap) {
        original = originalBmp
        stamp = GallerySaver.stamp()
        brushOn = false; overlay.brushActive = false; brushRow.show(false)
        renderer.compareMode = CompareMode.CURTAIN
        overlay.curtainVisible = true; overlay.holdToCompare = false; overlay.splitX = 0.5f; renderer.splitX = 0.5f
        topBar.show(true); actions.show(true)
        // Salva o par original/pintada do MESMO frame, como no handoff.
        val p = currentPaint()
        val desc = describe(p)
        io.execute {
            val r1 = saver.save(originalBmp, "Vivacril_${stamp}_ORIGINAL.jpg", "Original – $desc")
            val r2 = saver.save(paintedBmp, "Vivacril_${stamp}_PINTADA_${GallerySaver.safe(p?.second?.name ?: "cor")}.jpg", desc)
            activity.runOnUiThread { say(if (r1 != null && r2 != null) "Fotos salvas na galeria (Pictures/${GallerySaver.ALBUM})" else "Não foi possível salvar na galeria") }
        }
    }

    fun close() {
        brushOn = false; overlay.brushActive = false
        masks.clearEdits()
        original = null
        topBar.show(false); actions.show(false)
        onClose()
    }

    private fun describe(p: Pair<ProductLine, PaintColor>?) =
        if (p == null) "Vivacril Teste de Cor" else "Vivacril – ${p.first.name} – ${p.second.name} (#${p.second.hex.removePrefix("#")}, LRV ${p.second.lrv}%)"

    // ---- pincel ----
    private fun toggleBrush() {
        brushOn = !brushOn
        overlay.brushActive = brushOn
        brushRow.show(brushOn)
        setPillStyle(brushBtn, if (brushOn) Theme.CHIP_ON else Theme.CHIP_OFF, if (brushOn) Theme.INK else Theme.TEXT)
        if (brushOn) { setRestore(false); say("Pincel: arraste sobre a foto para apagar a tinta (ex.: interruptor) ou restaurá-la.") }
    }

    private fun setRestore(r: Boolean) {
        restore = r
        setPillStyle(eraseBtn, if (!r) Theme.CHIP_ON else Theme.CHIP_OFF, if (!r) Theme.INK else Theme.TEXT)
        setPillStyle(restoreBtn, if (r) Theme.CHIP_ON else Theme.CHIP_OFF, if (r) Theme.INK else Theme.TEXT)
    }

    fun onBrush(nx: Float, ny: Float) {
        val (fx, fy) = FrameGeometry.viewToFrame(nx, ny, renderer.viewCrop, renderer.compareMode)
        masks.brush(fx, fy, radii[sizeIdx], restore)
        renderer.setMask(masks.toBytes(masks.finalMask()))
    }

    // ---- exportar ----
    private fun withPainted(block: (Bitmap, Bitmap) -> Unit) {
        val orig = original ?: return
        capturer.capturePainted { painted ->
            if (painted == null) activity.runOnUiThread { say("Falha ao gerar a imagem.") }
            else io.execute { block(orig, painted) }
        }
    }

    private fun saveNewColor() = withPainted { _, painted ->
        val p = currentPaint()
        val uri = saver.save(painted, "Vivacril_${stamp}_PINTADA_${GallerySaver.safe(p?.second?.name ?: "cor")}.jpg", describe(p))
        activity.runOnUiThread { say(if (uri != null) "Nova cor salva. O original continua pareado." else "Não foi possível salvar.") }
    }

    private fun saveMontage() = withPainted { orig, painted ->
        val p = currentPaint()
        val m = saver.beforeAfter(orig, painted, p?.second?.name ?: "")
        val uri = saver.save(m, "Vivacril_${stamp}_ANTES_DEPOIS_${GallerySaver.safe(p?.second?.name ?: "cor")}.jpg", describe(p))
        activity.runOnUiThread { say(if (uri != null) "Antes/Depois salvo na galeria." else "Não foi possível salvar.") }
    }

    private fun sendQuote(whatsapp: Boolean) = withPainted { orig, painted ->
        val p = currentPaint()
        val m = saver.beforeAfter(orig, painted, p?.second?.name ?: "")
        val uri = ShareHelper.toShareUri(activity, m, "Vivacril_${stamp}_ANTES_DEPOIS.jpg")
        val text = Contact.message(p?.second?.name ?: "", p?.first?.name ?: "")
        activity.runOnUiThread {
            try { if (whatsapp) ShareHelper.whatsapp(activity, uri, text) else ShareHelper.email(activity, uri, text) }
            catch (e: Exception) { Toast.makeText(activity, "Não foi possível abrir o aplicativo de envio.", Toast.LENGTH_LONG).show() }
        }
    }
}
