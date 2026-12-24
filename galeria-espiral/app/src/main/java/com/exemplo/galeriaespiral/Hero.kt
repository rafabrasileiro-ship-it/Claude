package com.exemplo.galeriaespiral

import android.graphics.Bitmap
import android.graphics.BitmapShader
import android.graphics.Paint
import android.graphics.Shader
import android.graphics.drawable.BitmapDrawable
import android.graphics.drawable.Drawable
import android.util.LruCache
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.platform.LocalContext
import coil.imageLoader
import coil.request.ImageRequest
import coil.request.SuccessResult
import kotlin.math.roundToInt

// ==========================================
// TRANSIÇÃO "HERÓI"
//
// A foto sai do lugar onde foi tocada (miniatura, carta do tabuleiro, rótulo curvo da espiral, pedaço do globo)
// e se abre até a tela cheia; ao fechar, volta para o mesmo lugar. A origem é uma faixa de triângulos, como as
// que o app já desenha: cada vértice vai em linha reta até o lugar dele no retângulo final, e a imagem passa do
// recorte da miniatura para a foto inteira. Uma foto curva "desenrola"; uma de costas "vira" no caminho.
// ==========================================

internal const val HERO_MILLIS = 340

/** Onde uma foto está agora na tela, como faixa de triângulos em coordenadas da raiz da composição. */
internal class HeroShape(
    val mesh: FloatArray,           // x, y: topo e base da fatia 0, topo e base da fatia 1, ...
    val cropAspect: Float,          // largura/altura do recorte central da imagem que aparece na origem
    val shade: FloatArray? = null,  // brilho 0..1 de cada fatia (null = claridade total)
    val bitmap: Bitmap? = null      // a imagem já desenhada ali, se a tela tiver uma
) {
    val slices: Int get() = mesh.size / 4 - 1

    companion object {
        /** Um retângulo (miniatura de grade, lista etc.): uma fatia só. */
        fun rect(r: Rect, bitmap: Bitmap? = null): HeroShape = HeroShape(
            mesh = floatArrayOf(r.left, r.top, r.left, r.bottom, r.right, r.top, r.right, r.bottom),
            cropAspect = if (r.height > 0f) r.width / r.height else 1f,
            bitmap = bitmap
        )
    }
}

/** Quem sabe onde uma foto está: cada miniatura tocável e cada tela desenhada à mão. */
internal fun interface HeroAnchor {
    fun shapeFor(id: Long): HeroShape?
}

/** Os lugares de onde as fotos podem sair. O último registrado vale primeiro (está por cima). */
@Stable
internal class HeroRegistry {
    private val anchors = LinkedHashSet<HeroAnchor>()

    fun register(anchor: HeroAnchor) { anchors.add(anchor) }
    fun unregister(anchor: HeroAnchor) { anchors.remove(anchor) }

    fun shapeFor(id: Long): HeroShape? {
        // Não usar reversed() direto no conjunto: compilando para o Android 15, vira o método novo do Java,
        // que não existe nos Android anteriores.
        for (anchor in anchors.toList().asReversed()) anchor.shapeFor(id)?.let { return it }
        return null
    }
}

internal val LocalHero = staticCompositionLocalOf<HeroRegistry?> { null }

/** Registra um lugar de origem enquanto esta parte da tela existir. [shapeFor] sempre usa o estado atual. */
@Composable
internal fun HeroAnchorEffect(shapeFor: (Long) -> HeroShape?) {
    val registry = LocalHero.current ?: return
    val current by rememberUpdatedState(shapeFor)
    DisposableEffect(registry) {
        val anchor = HeroAnchor { id -> current(id) }
        registry.register(anchor)
        onDispose { registry.unregister(anchor) }
    }
}

/** Miniaturas já desenhadas, para a transição começar na hora, sem carregar de novo. */
internal object HeroBitmaps {
    private val cache = object : LruCache<Long, Bitmap>(24 * 1024 * 1024) {
        override fun sizeOf(key: Long, value: Bitmap) = value.allocationByteCount
    }

    fun put(id: Long, drawable: Drawable) {
        (drawable as? BitmapDrawable)?.bitmap?.let { cache.put(id, it) }
    }

    fun get(id: Long): Bitmap? = cache.get(id)

    fun clear() = cache.evictAll()
}

// ---------- matemática da transição (pura: testada na JVM) ----------

/** Vértices entre a origem (p = 0) e o retângulo de destino (p = 1), na ordem da faixa de triângulos. */
internal fun lerpStrip(from: FloatArray, left: Float, top: Float, width: Float, height: Float, p: Float): FloatArray {
    val slices = from.size / 4 - 1
    val out = FloatArray(from.size)
    for (c in 0..slices) for (row in 0..1) {
        val k = (2 * c + row) * 2
        val x = left + width * c / slices
        val y = top + height * row
        out[k] = from[k] + (x - from[k]) * p
        out[k + 1] = from[k + 1] + (y - from[k + 1]) * p
    }
    return out
}

/** Recorte central com proporção [aspect] de uma imagem [w] x [h]: [esquerda, topo, direita, base]. */
internal fun centerCropRect(w: Float, h: Float, aspect: Float): FloatArray {
    val a = if (aspect > 0f) aspect else 1f
    val cropW: Float
    val cropH: Float
    if (w / h > a) { cropH = h; cropW = h * a } else { cropW = w; cropH = w / a }
    val l = (w - cropW) / 2f
    val t = (h - cropH) / 2f
    return floatArrayOf(l, t, l + cropW, t + cropH)
}

/** Coordenadas de textura: do recorte da origem (p = 0) para a imagem inteira (p = 1). */
internal fun lerpTexs(crop: FloatArray, w: Float, h: Float, slices: Int, p: Float): FloatArray {
    val out = FloatArray(4 * (slices + 1))
    for (c in 0..slices) for (row in 0..1) {
        val k = (2 * c + row) * 2
        val f = c / slices.toFloat()
        val u0 = crop[0] + (crop[2] - crop[0]) * f
        val v0 = if (row == 0) crop[1] else crop[3]
        val u1 = w * f
        val v1 = h * row
        out[k] = u0 + (u1 - u0) * p
        out[k + 1] = v0 + (v1 - v0) * p
    }
    return out
}

/** Retângulo [left, top, width, height] de uma foto [aspect] inteira centralizada numa área. */
internal fun fitRect(areaW: Float, areaH: Float, aspect: Float): FloatArray {
    val (w, h) = fitSize(areaW, areaH, aspect)
    return floatArrayOf((areaW - w) / 2f, (areaH - h) / 2f, w, h)
}

// ---------- o desenho ----------

/** Uma transição em curso. [dragScale] e [dragY]: a posição em que a foto foi solta ao fechar arrastando. */
internal class HeroTransition(
    val media: MediaItem,
    val shape: HeroShape,
    val opening: Boolean,
    val dragScale: Float = 1f,
    val dragY: Float = 0f,
    val startDim: Float = 1f
)

@Composable
internal fun HeroOverlay(transition: HeroTransition, onFinished: () -> Unit) {
    val context = LocalContext.current
    val finished by rememberUpdatedState(onFinished)
    var bitmap by remember(transition) {
        mutableStateOf(transition.shape.bitmap ?: HeroBitmaps.get(transition.media.id))
    }
    val progress = remember(transition) { Animatable(if (transition.opening) 0f else 1f) }

    LaunchedEffect(transition) {
        if (bitmap == null) {
            val request = ImageRequest.Builder(context).data(transition.media.uri).size(640).allowHardware(false).build()
            bitmap = ((context.imageLoader.execute(request) as? SuccessResult)?.drawable as? BitmapDrawable)?.bitmap
        }
        if (bitmap != null) {
            progress.animateTo(if (transition.opening) 1f else 0f, tween(HERO_MILLIS, easing = FastOutSlowInEasing))
        }
        finished()
    }

    // Bitmaps de hardware (o padrão do Coil) não desenham em telas de software: faz uma cópia comum.
    val usable = remember(bitmap) {
        bitmap?.let { if (it.config == Bitmap.Config.HARDWARE) it.copy(Bitmap.Config.ARGB_8888, false) else it }
    }
    val paint = remember(usable) {
        usable?.let {
            Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG).apply {
                shader = BitmapShader(it, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP)
            }
        }
    }

    Canvas(Modifier.fillMaxSize()) {
        val bmp = usable ?: return@Canvas
        val p = progress.value
        // Escurece o que está por trás (ao fechar arrastando, parte do escuro que o gesto já deixou).
        val dim = if (transition.opening) p else transition.startDim * p
        drawRect(Color.Black, alpha = dim.coerceIn(0f, 1f))

        val bw = bmp.width.toFloat()
        val bh = bmp.height.toFloat()
        val fit = fitRect(size.width, size.height, bw / bh)
        // O destino de partida ao fechar arrastando: encolhido em torno do centro e deslocado.
        val s = transition.dragScale
        val width = fit[2] * s
        val height = fit[3] * s
        val left = size.width / 2f - width / 2f
        val top = size.height / 2f - height / 2f + transition.dragY

        val shape = transition.shape
        val slices = shape.slices
        val verts = lerpStrip(shape.mesh, left, top, width, height, p)
        val texs = lerpTexs(centerCropRect(bw, bh, shape.cropAspect), bw, bh, slices, p)
        val colors = IntArray(2 * (slices + 1))
        for (c in 0..slices) {
            val from = shape.shade?.getOrNull(c.coerceAtMost((shape.shade.size) - 1)) ?: 1f
            val g = ((from + (1f - from) * p) * 255f).roundToInt().coerceIn(0, 255)
            val color = 0xFF000000.toInt() or (g shl 16) or (g shl 8) or g
            colors[2 * c] = color
            colors[2 * c + 1] = color
        }
        drawIntoCanvas { canvas ->
            canvas.nativeCanvas.drawVertices(
                android.graphics.Canvas.VertexMode.TRIANGLE_STRIP,
                verts.size, verts, 0, texs, 0, colors, 0, null, 0, 0, paint!!
            )
        }
    }
}
