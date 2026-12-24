package com.exemplo.galeriaespiral

import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animate
import androidx.compose.animation.core.spring
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowLeft
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.input.pointer.util.VelocityTracker
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.LayoutCoordinates
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.node.Ref
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.zIndex
import coil.compose.AsyncImage
import coil.request.ImageRequest
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.floor
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin

// ==========================================
// MODOS DE ESPIRAL
//
// TOP     "Espiral por cima": a foto em foco fica embaixo, grande. As seguintes giram para
//         dentro da tela numa espiral logarítmica, menores e mais apagadas.
// TORNADO "Espiral tornado": hélice vertical. As fotos sobem de baixo para cima girando em
//         volta de um eixo, num funil que alarga no alto; as de trás ficam menores e escuras.
//
// A geometria é medida em "dp de projeto" (palco de 390 x 644) e escalada para o tamanho real.
// Cada foto tem um deslocamento t = índice - posição (t = 0 é a foto em foco).
// ==========================================

enum class SpiralStyle { TOP, TORNADO }

private const val TILE_DP = 165f
internal const val DESIGN_W = 390f
internal const val DESIGN_H = 644f

private data class TileGeo(
    val x: Float,              // deslocamento do centro em relação à âncora, em dp de projeto
    val y: Float,
    val scale: Float,
    val squeeze: Float = 1f,   // achatamento horizontal (foto de lado no tornado)
    val tilt: Float = 0f,      // graus
    val alpha: Float,
    val brightness: Float,
    val z: Float
)

private class SpiralSpec(
    val anchorY: Float,        // posição vertical da âncora, como fração da altura do palco
    val tMin: Float,           // faixa de t desenhada
    val tMax: Float,
    val dragDpPerItem: Float,  // quanto o dedo precisa andar para avançar uma foto
    val hint: String,
    val geo: (Float) -> TileGeo
)

private fun topGeo(d: Float): TileGeo {
    if (d >= 0f) {
        val th = d * 0.8f
        val radius = 141f * exp(-0.095f * d)
        val fade = ((11.5f - d) / 1.5f).coerceIn(0f, 1f)
        return TileGeo(
            x = sin(th) * radius * 0.95f,
            y = cos(th) * radius * 1.15f,
            scale = 1.2f * exp(-0.15f * d),
            tilt = sin(th) * 6f,
            alpha = maxOf(0.14f, 1f - d * 0.075f) * fade,
            brightness = (1f - d * 0.045f).coerceIn(0.5f, 1f),
            z = 120f - (d * 10f).roundToInt()
        )
    }
    // Foto que já passou: desce e some, vindo na direção de quem olha.
    val u = -d
    return TileGeo(
        x = 0f, y = 162f + u * 190f, scale = 1.2f + u * 0.6f,
        alpha = (1f - u / 1.2f).coerceIn(0f, 1f), brightness = 1f, z = 130f
    )
}

private fun tornadoGeo(t: Float): TileGeo {
    val th = t * 0.62f                              // ~10 fotos por volta
    val radius = 112f - 9f * t                      // funil: estreito embaixo (t > 0), largo no alto
    val c = cos(th)
    val depth = (c + 1f) / 2f                       // 1 = na frente, 0 = atrás
    val base = if (t >= 0f) 1f - 0.045f * t else 1f + 0.03f * -t
    val fadeTop = ((t + 5f) / 1.5f).coerceIn(0f, 1f)        // some ao sair pelo topo
    val fadeBottom = ((6.8f - t) / 1.5f).coerceIn(0f, 1f)   // surge pela ponta de baixo
    return TileGeo(
        x = sin(th) * radius,
        y = t * 46f - c * radius * 0.10f,           // as de trás ficam um pouco mais altas (visão levemente de cima)
        scale = 0.9f * base * (0.55f + 0.45f * depth),
        squeeze = 0.32f + 0.68f * abs(c),
        alpha = (0.4f + 0.6f * depth) * fadeTop * fadeBottom,
        brightness = 0.4f + 0.6f * depth,
        z = depth * 100f
    )
}

private val TopSpec = SpiralSpec(
    anchorY = 0.36f, tMin = -1.4f, tMax = 11.5f, dragDpPerItem = 70f,
    hint = "Arraste para girar · toque para abrir", geo = ::topGeo
)

private val TornadoSpec = SpiralSpec(
    anchorY = 0.43f, tMin = -5f, tMax = 6.8f, dragDpPerItem = 50f,
    hint = "Arraste para cima ou para baixo · toque para abrir", geo = ::tornadoGeo
)

@Composable
fun SpiralGallery(
    style: SpiralStyle,
    items: List<MediaItem>,
    onItemClick: (MediaItem) -> Unit,
    modifier: Modifier = Modifier
) {
    if (items.isEmpty()) return

    val spec = if (style == SpiralStyle.TOP) TopSpec else TornadoSpec
    val haptic = LocalHapticFeedback.current
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    val density = LocalDensity.current.density
    val lastIndex = items.size - 1

    // Fase do "flutuar": as fotos oscilam de leve, como pairando no espaço. Fica parado se o usuário desativou
    // as animações do Android ou enquanto o visualizador cobre a tela. Só é lido na camada de desenho.
    val floatPhase = rememberFloatPhase(enabled = rememberMotionEnabled(), paused = LocalGalleryCovered.current)

    val currentItems by rememberUpdatedState(items)   // os gestos sempre abrem a foto da lista atual
    val selection = LocalSelection.current
    var position by remember { mutableFloatStateOf(0f) }
    var lastHaptic by remember { mutableIntStateOf(0) }
    var focusId by remember { mutableStateOf<Long?>(null) }
    var animJob by remember { mutableStateOf<Job?>(null) }
    // A lista mudou (foto nova ou excluída): a mesma foto continua em foco. No começo, mostra as mais novas.
    LaunchedEffect(items) {
        val index = focusId?.let { id -> items.indexOfFirst { it.id == id } } ?: -1
        position = if (index > 0 && position > 0.5f) index.toFloat() else position.coerceIn(0f, lastIndex.toFloat())
    }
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

    /** Índices que podem aparecer na posição atual. */
    fun visibleIndices(): IntRange {
        val lo = floor(position + spec.tMin).toInt().coerceAtLeast(0)
        val hi = ceil(position + spec.tMax).toInt().coerceAtMost(lastIndex)
        return lo..hi
    }

    BoxWithConstraints(
        modifier = modifier
            .fillMaxSize()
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
        val cx = widthPx / 2f
        val cy = heightPx * spec.anchorY
        val halfTilePx = TILE_DP * density / 2f
        val focusItemId = items[position.roundToInt().coerceIn(0, lastIndex)].id
        LaunchedEffect(focusItemId) { focusId = focusItemId }

        // Onde cada foto está agora, para a transição de abrir e fechar.
        val canvasCoords = remember { Ref<LayoutCoordinates>() }
        HeroAnchorEffect { id ->
            val origin = canvasCoords.value?.takeIf { it.isAttached }?.positionInRoot() ?: return@HeroAnchorEffect null
            val i = currentItems.indexOfFirst { it.id == id }
            val t = i - position
            if (i < 0 || t < spec.tMin || t > spec.tMax) return@HeroAnchorEffect null
            val g = spec.geo(t)
            if (g.alpha < 0.3f) return@HeroAnchorEffect null
            val halfH = halfTilePx * g.scale * k
            val halfW = halfH * g.squeeze
            val center = origin + Offset(cx + g.x * unit, cy + g.y * unit)
            val rect = Rect(center.x - halfW, center.y - halfH, center.x + halfW, center.y + halfH)
            HeroShape(
                mesh = floatArrayOf(rect.left, rect.top, rect.left, rect.bottom, rect.right, rect.top, rect.right, rect.bottom),
                cropAspect = 1f,          // o cartão é um quadrado (depois achatado)
                shade = floatArrayOf(g.brightness, g.brightness),
                bitmap = HeroBitmaps.get(id)
            )
        }

        // Fio-guia: o caminho que as fotos percorrem.
        Canvas(modifier = Modifier.fillMaxSize()) {
            val path = Path()
            var t = if (style == SpiralStyle.TOP) 0f else spec.tMin + 0.5f
            val end = if (style == SpiralStyle.TOP) spec.tMax else spec.tMax - 0.8f
            var first = true
            while (t <= end) {
                val g = spec.geo(t)
                val px = cx + g.x * unit
                val py = cy + g.y * unit
                if (first) { path.moveTo(px, py); first = false } else path.lineTo(px, py)
                t += 0.2f
            }
            drawPath(
                path = path,
                color = Color(0x4D8AB4F8),
                style = Stroke(
                    width = 1.5.dp.toPx(),
                    cap = StrokeCap.Round,
                    pathEffect = PathEffect.dashPathEffect(floatArrayOf(6.dp.toPx(), 12.dp.toPx()))
                )
            )
        }

        Box(
            modifier = Modifier
                .fillMaxSize()
                .onGloballyPositioned { canvasCoords.value = it }
                .pointerInput(style, items.size, unit, cx, cy, selection) {
                    fun photoAt(tap: Offset): MediaItem? {
                        // Vale a mais à frente sob o dedo; se o dedo caiu num vão, a mais à frente num raio
                        // de ~12 dp (as fotos de trás são pequenas).
                        val slop = 12.dp.toPx()
                        fun frontmostAt(extra: Float): Int {
                            var best = -1
                            var bestZ = -Float.MAX_VALUE
                            for (i in visibleIndices()) {
                                val t = i - position
                                if (t < spec.tMin || t > spec.tMax) continue
                                val g = spec.geo(t)
                                if (g.alpha < 0.3f) continue
                                val halfH = halfTilePx * g.scale * k
                                val halfW = halfH * g.squeeze
                                val tx = cx + g.x * unit
                                val ty = cy + g.y * unit
                                if (abs(tap.x - tx) <= halfW + extra && abs(tap.y - ty) <= halfH + extra && g.z > bestZ) {
                                    best = i
                                    bestZ = g.z
                                }
                            }
                            return best
                        }
                        val hit = frontmostAt(0f).takeIf { it >= 0 } ?: frontmostAt(slop)
                        return if (hit >= 0) currentItems[hit] else null
                    }
                    detectTapGestures(
                        onPress = { animJob?.cancel() },
                        onLongPress = { point ->
                            val media = photoAt(point) ?: return@detectTapGestures
                            if (selection != null) {
                                haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                                selection.toggle(media.id)
                            }
                        },
                        onTap = { point ->
                            val media = photoAt(point) ?: return@detectTapGestures
                            if (selection?.active == true) selection.toggle(media.id) else onItemClick(media)
                        }
                    )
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
                            // Arrastar para cima (ou para a esquerda) avança na espiral.
                            setPosition(position - (drag.y + drag.x * 0.6f) / (spec.dragDpPerItem * unit))
                        },
                        onDragEnd = {
                            val v = velocity.calculateVelocity()
                            val itemsPerSecond = (v.y + v.x * 0.6f) / (spec.dragDpPerItem * unit)
                            val target = position - (itemsPerSecond * 0.25f).coerceIn(-6f, 6f)
                            animateTo(target.roundToInt().toFloat())
                        },
                        onDragCancel = { animateTo(position.roundToInt().toFloat()) }
                    )
                }
        ) {
            for (i in visibleIndices()) {
                val t = i - position
                if (t < spec.tMin || t > spec.tMax) continue
                val g = spec.geo(t)
                val media = items[i]
                key(media.id) {
                    val focused = abs(t) < 0.5f
                    val shape = RoundedCornerShape(14.dp)
                    val request = remember(media.uri) {
                        ImageRequest.Builder(context).data(media.uri).size(400).build()
                    }
                    Box(
                        modifier = Modifier
                            .size(TILE_DP.dp)
                            .zIndex(g.z)
                            .graphicsLayer {
                                val phase = floatPhase.value + i * 0.9f
                                val amplitude = g.scale * k * density            // as de trás flutuam menos
                                translationX = cx + g.x * unit - halfTilePx + cos(phase) * 1.8f * amplitude
                                translationY = cy + g.y * unit - halfTilePx + sin(phase) * 3.5f * amplitude
                                scaleX = g.scale * k * g.squeeze
                                scaleY = g.scale * k
                                alpha = g.alpha
                                rotationZ = g.tilt
                            }
                            .clip(shape)
                            .background(Color(0xFF1E1E1E))
                    ) {
                        AsyncImage(
                            model = request,
                            contentDescription = media.name,
                            contentScale = ContentScale.Crop,
                            modifier = Modifier.fillMaxSize(),
                            onSuccess = { HeroBitmaps.put(media.id, it.result.drawable) }
                        )
                        if (g.brightness < 0.99f) {
                            Box(Modifier.fillMaxSize().background(Color.Black.copy(alpha = 1f - g.brightness)))
                        }
                        Box(
                            Modifier
                                .fillMaxSize()
                                .border(
                                    width = if (focused) 3.dp else 1.dp,
                                    color = if (focused) Accent else Color.White.copy(alpha = 0.25f),
                                    shape = shape
                                )
                        )
                        if (media.isVideo) VideoBadge(media.durationMs, Modifier.align(Alignment.Center))
                        SelectionMark(media.id)
                    }
                }
            }
        }

        Text(
            text = spec.hint,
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

/** Cartão inferior das espirais: data da foto em foco + posição + navegação passo a passo. */
@Composable
internal fun SpiralInfoCard(
    items: List<MediaItem>,
    focusIndex: Int,
    onStep: (Int) -> Unit,
    modifier: Modifier = Modifier
) {
    val focusItem = items[focusIndex]
    Row(
        modifier = modifier
            .fillMaxWidth()
            .padding(16.dp)
            .clip(RoundedCornerShape(24.dp))
            .background(Color(0xE6161616))
            .border(1.dp, Color(0xFF2A2C31), RoundedCornerShape(24.dp))
            .padding(4.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        IconButton(onClick = { onStep(-1) }) {
            Icon(Icons.AutoMirrored.Filled.KeyboardArrowLeft, contentDescription = "Foto anterior", tint = Color.White)
        }
        Column(
            modifier = Modifier.weight(1f),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Text(
                text = Fmt.dayFull(focusItem.dateMillis),
                fontSize = 17.sp,
                fontWeight = FontWeight.Bold,
                color = Color.White,
                maxLines = 1
            )
            Text(
                text = "${focusIndex + 1} de ${items.size} · ${focusItem.bucketName}",
                fontSize = 13.sp,
                color = Accent,
                maxLines = 1
            )
        }
        IconButton(onClick = { onStep(1) }) {
            Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, contentDescription = "Próxima foto", tint = Color.White)
        }
    }
}
