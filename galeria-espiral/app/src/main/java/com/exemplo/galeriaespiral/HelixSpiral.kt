package com.exemplo.galeriaespiral

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapShader
import android.graphics.Paint
import android.graphics.Path
import android.graphics.Shader
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animate
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.State
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.input.pointer.util.VelocityTracker
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.graphics.drawable.toBitmap
import coil.imageLoader
import coil.request.ImageRequest
import coil.request.SuccessResult
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit
import kotlinx.coroutines.withContext
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin

// ==========================================
// ESPIRAL CURVA DO TOUCHWIZ
//
// Desenhada à mão numa Canvas: cada foto vira uma faixa de triângulos com a imagem como
// textura, projetada em perspectiva sobre a hélice (ver HelixGeometry.kt). As fotos acompanham a
// curva do cilindro e, na face de trás, aparecem espelhadas, como um rótulo de garrafa visto
// através do vidro.
// ==========================================

private const val TEXTURE_PX = 320     // lado máximo da miniatura carregada
private const val TEXTURE_CACHE = 90   // miniaturas mantidas na memória

private class HelixTexture(val shader: BitmapShader, val texs: FloatArray)

private val FocusFrame = 0xFF33B5E5.toInt()   // azul "holo" do Jelly Bean

// "Flutuar": giro e sobe e desce suaves do conjunto, em função da fase da animação.
private fun helixSpin(phase: Float) = sin(phase * 0.7f) * 0.03f
private fun helixBob(phase: Float, unit: Float) = sin(phase) * 3.5f * unit

@Composable
fun HelixSpiralGallery(
    style: SpiralStyle,
    items: List<MediaItem>,
    onItemClick: (MediaItem) -> Unit,
    modifier: Modifier = Modifier
) {
    if (items.isEmpty()) return

    val spec = helixSpecFor(style)
    val haptic = LocalHapticFeedback.current
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    val density = LocalDensity.current.density
    val lastIndex = items.size - 1

    // "Flutuar": o conjunto balança de leve. Fica parado se o usuário desativou as animações.
    val motion = rememberMotionEnabled()
    val floatPhase: State<Float> = if (motion) {
        rememberInfiniteTransition(label = "flutuar").animateFloat(
            initialValue = 0f,
            targetValue = (2 * PI).toFloat(),
            animationSpec = infiniteRepeatable(tween(durationMillis = 7000, easing = LinearEasing)),
            label = "faseDoFlutuar"
        )
    } else {
        remember { mutableFloatStateOf(0f) }
    }

    val listKey = remember(items) { items.size to items.first().id }
    var position by remember(listKey) { mutableFloatStateOf(0f) }
    var lastHaptic by remember(listKey) { mutableIntStateOf(0) }
    var animJob by remember { mutableStateOf<Job?>(null) }
    val velocity = remember { VelocityTracker() }

    fun setPosition(value: Float) {
        position = value.coerceIn(0f, lastIndex.toFloat())
        val rounded = position.roundToInt()
        if (rounded != lastHaptic) {
            lastHaptic = rounded
            haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
        }
    }

    fun animateTo(target: Float) {
        animJob?.cancel()
        animJob = scope.launch {
            animate(
                initialValue = position,
                targetValue = target.coerceIn(0f, lastIndex.toFloat()),
                animationSpec = spring(dampingRatio = 0.85f, stiffness = Spring.StiffnessMediumLow)
            ) { value, _ -> setPosition(value) }
        }
    }

    // Miniaturas já carregadas (por id). Ler daqui na hora de desenhar refaz o desenho quando chega uma nova.
    val textures = remember(style) { mutableStateMapOf<Long, HelixTexture>() }
    val indexById = remember(items) { items.withIndex().associate { it.value.id to it.index } }

    BoxWithConstraints(
        modifier = modifier
            .fillMaxSize()
            .clipToBounds()          // a hélice sai pelas bordas da tela: não pode invadir as barras
            .background(
                Brush.radialGradient(
                    0f to Color(0xFF1D2C47),
                    0.58f to Color(0xFF0C121D),
                    1f to Color.Black
                )
            )
    ) {
        val widthPx = constraints.maxWidth.toFloat()
        val heightPx = constraints.maxHeight.toFloat()
        val k = min(widthPx / (DESIGN_W * density), heightPx / (DESIGN_H * density)).coerceIn(0.6f, 1.5f)
        val unit = density * k            // pixels por dp de projeto

        // Carrega as miniaturas das fotos que aparecem (e de algumas vizinhas), da mais perto para a mais longe.
        val center = position.roundToInt().coerceIn(0, lastIndex)
        LaunchedEffect(textures, items, center, widthPx, heightPx, unit) {
            val onScreen = helixTiles(spec, center.toFloat(), items.size, widthPx, heightPx, unit).map { it.index }
            if (onScreen.isEmpty()) return@LaunchedEffect
            val from = (onScreen.min() - 3).coerceAtLeast(0)
            val to = (onScreen.max() + 3).coerceAtMost(lastIndex)
            val wanted = (from..to).sortedBy { abs(it - center) }
            val gate = Semaphore(4)
            coroutineScope {
                for (i in wanted) {
                    val media = items[i]
                    if (textures.containsKey(media.id)) continue
                    launch {
                        gate.withPermit {
                            val texture = loadHelixTexture(context, media, spec.tileAspect) ?: return@withPermit
                            textures[media.id] = texture
                            while (textures.size > TEXTURE_CACHE) {
                                val farthest = textures.keys.maxByOrNull { id ->
                                    abs((indexById[id] ?: (Int.MAX_VALUE / 2)) - center)
                                } ?: break
                                textures.remove(farthest)
                            }
                        }
                    }
                }
            }
        }

        val fill = remember { Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG) }
        val frame = remember { Paint(Paint.ANTI_ALIAS_FLAG).apply { this.style = Paint.Style.STROKE } }
        val outline = remember { Path() }

        val focusItem = items[position.roundToInt().coerceIn(0, lastIndex)]
        Box(
            modifier = Modifier
                .fillMaxSize()
                .semantics {
                    contentDescription = "Espiral de fotos, em foco: ${focusItem.name}"
                    onClick(label = "Abrir foto em foco") { onItemClick(focusItem); true }
                }
                .pointerInput(style, items.size, unit, widthPx, heightPx) {
                    detectTapGestures { tap ->
                        // Abre a foto tocada (a mais à frente sob o dedo), no mesmo quadro que está desenhado.
                        val phase = floatPhase.value
                        val hit = helixTiles(
                            spec, position, items.size, widthPx, heightPx, unit,
                            spin = helixSpin(phase), bobPx = helixBob(phase, unit)
                        ).hit(tap.x, tap.y, slop = 12.dp.toPx())
                        if (hit != null) onItemClick(items[hit.index])
                    }
                }
                .pointerInput(style, items.size, unit) {
                    detectDragGestures(
                        onDragStart = {
                            animJob?.cancel()
                            velocity.resetTracking()
                        },
                        onDrag = { change, drag ->
                            change.consume()
                            velocity.addPosition(change.uptimeMillis, change.position)
                            // Para cima ou para a esquerda avança. A foto da frente acompanha o dedo na horizontal.
                            setPosition(
                                position - drag.y / (spec.dragDpPerItemY * unit) - drag.x / (spec.dragDpPerItemX * unit)
                            )
                        },
                        onDragEnd = {
                            val v = velocity.calculateVelocity()
                            val itemsPerSecond = v.y / (spec.dragDpPerItemY * unit) + v.x / (spec.dragDpPerItemX * unit)
                            val target = position - (itemsPerSecond * 0.25f).coerceIn(-8f, 8f)
                            animateTo(target.roundToInt().toFloat())
                        },
                        onDragCancel = { animateTo(position.roundToInt().toFloat()) }
                    )
                }
        ) {
            Canvas(Modifier.fillMaxSize()) {
                val phase = floatPhase.value
                val tiles = helixTiles(
                    spec = spec, position = position, itemCount = items.size,
                    widthPx = size.width, heightPx = size.height, unit = unit,
                    spin = helixSpin(phase),
                    bobPx = helixBob(phase, unit)
                )
                drawIntoCanvas { canvas ->
                    val nc = canvas.nativeCanvas
                    for (tile in tiles) {
                        val slices = tile.columns
                        val colors = IntArray(2 * slices)
                        val texture = textures[items[tile.index].id]
                        var average = 0f
                        for (c in 0 until slices) {
                            val b = tile.shade[c]
                            average += b / slices
                            val g = (b * 255f).roundToInt()
                            // Sem a miniatura ainda: cinza-azulado no mesmo brilho, para a curva já aparecer.
                            val rgb = if (texture != null) {
                                (g shl 16) or (g shl 8) or g
                            } else {
                                ((0x3A * b).roundToInt() shl 16) or ((0x3D * b).roundToInt() shl 8) or (0x44 * b).roundToInt()
                            }
                            colors[2 * c] = 0xFF000000.toInt() or rgb
                            colors[2 * c + 1] = colors[2 * c]
                        }
                        fill.shader = texture?.shader
                        nc.drawVertices(
                            android.graphics.Canvas.VertexMode.TRIANGLE_STRIP,
                            tile.verts.size, tile.verts, 0,
                            texture?.texs, 0, colors, 0, null, 0, 0, fill
                        )

                        // Moldura branca (azul na foto em foco) que segue a curva da foto.
                        outline.reset()
                        outline.moveTo(tile.x(0, 0), tile.y(0, 0))
                        for (c in 1 until slices) outline.lineTo(tile.x(c, 0), tile.y(c, 0))
                        for (c in slices - 1 downTo 0) outline.lineTo(tile.x(c, 1), tile.y(c, 1))
                        outline.close()
                        val focused = abs(tile.offset) < 0.5f
                        val g = (average * 255f).roundToInt()
                        frame.color = if (focused) FocusFrame else (0xFF000000.toInt() or (g shl 16) or (g shl 8) or g)
                        frame.strokeWidth = (if (focused) 3f else 1.5f) * density
                        nc.drawPath(outline, frame)
                    }
                }
            }
        }

        Text(
            text = "Arraste para girar · toque para abrir",
            fontSize = 13.sp,
            color = Muted,
            modifier = Modifier.align(Alignment.TopCenter).padding(top = 12.dp)
        )

        SpiralInfoCard(
            items = items,
            focusIndex = position.roundToInt().coerceIn(0, lastIndex),
            onStep = { animateTo(position.roundToInt() + it.toFloat()) },
            modifier = Modifier.align(Alignment.BottomCenter)
        )
    }
}

/**
 * Carrega a miniatura e a prepara para a faixa de triângulos: um shader da imagem e as
 * coordenadas de textura de cada vértice, já com o recorte central na proporção da foto.
 */
private suspend fun loadHelixTexture(context: Context, media: MediaItem, aspect: Float): HelixTexture? {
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
        // Recorte central com a proporção que a foto tem sobre o cilindro.
        val cropW: Float
        val cropH: Float
        if (bw / bh > aspect) { cropH = bh; cropW = bh * aspect } else { cropW = bw; cropH = bw / aspect }
        val left = (bw - cropW) / 2f
        val top = (bh - cropH) / 2f
        val slices = HELIX_COLUMNS
        val texs = FloatArray(4 * (slices + 1))
        for (c in 0..slices) {
            val u = left + cropW * c / slices
            for (row in 0..1) {
                val v = (2 * c + row) * 2
                texs[v] = u
                texs[v + 1] = top + cropH * row
            }
        }
        HelixTexture(BitmapShader(bitmap, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP), texs)
    }
}
