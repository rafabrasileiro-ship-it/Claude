package com.exemplo.galeriaespiral

import android.graphics.Paint
import android.graphics.Path
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animate
import androidx.compose.animation.core.spring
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
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.input.pointer.util.VelocityTracker
import androidx.compose.ui.layout.LayoutCoordinates
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.node.Ref
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.Job
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit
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

private const val TEXTURE_CACHE = 90   // miniaturas mantidas na memória

private val FocusFrame = 0xFF33B5E5.toInt()   // azul "holo" do Jelly Bean

// "Flutuar": giro e sobe e desce suaves do conjunto, em função da fase da animação.
private fun helixSpin(phase: Float) = sin(phase) * 0.03f      // periódico: sem solavanco quando a fase recomeça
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
    val currentItems by rememberUpdatedState(items)
    val selection = LocalSelection.current

    // "Flutuar": o conjunto balança de leve. Fica parado se o usuário desativou as animações ou enquanto o
    // visualizador cobre a tela.
    val floatPhase = rememberFloatPhase(enabled = rememberMotionEnabled(), paused = LocalGalleryCovered.current)

    var position by remember { mutableFloatStateOf(0f) }
    var lastHaptic by remember { mutableIntStateOf(0) }
    var focusId by remember { mutableStateOf<Long?>(null) }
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

    // A lista mudou (foto nova ou excluída): a mesma foto continua em foco. No começo, mostra as mais novas.
    LaunchedEffect(items) {
        val index = focusId?.let { id -> items.indexOfFirst { it.id == id } } ?: -1
        position = if (index > 0 && position > 0.5f) index.toFloat() else position.coerceIn(0f, lastIndex.toFloat())
    }

    // Miniaturas já carregadas (por id). Ler daqui na hora de desenhar refaz o desenho quando chega uma nova.
    val textures = remember(style) { mutableStateMapOf<Long, PhotoTexture>() }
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
                            val texture = loadPhotoTexture(context, media, spec.tileAspect, HELIX_COLUMNS) ?: return@withPermit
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
        val glyph = remember { Paint(Paint.ANTI_ALIAS_FLAG) }

        val focusItem = items[position.roundToInt().coerceIn(0, lastIndex)]
        LaunchedEffect(focusItem.id) { focusId = focusItem.id }

        // Onde cada foto está agora, para a transição de abrir e fechar.
        val canvasCoords = remember { Ref<LayoutCoordinates>() }
        HeroAnchorEffect { id ->
            val origin = canvasCoords.value?.takeIf { it.isAttached }?.positionInRoot() ?: return@HeroAnchorEffect null
            val phase = floatPhase.value
            val list = currentItems
            val tile = helixTiles(spec, position, list.size, widthPx, heightPx, unit, helixSpin(phase), helixBob(phase, unit))
                .lastOrNull { list[it.index].id == id } ?: return@HeroAnchorEffect null
            HeroShape(
                mesh = tile.verts.translated(origin.x, origin.y),
                cropAspect = spec.tileAspect,
                shade = tile.shade,
                bitmap = textures[id]?.bitmap
            )
        }

        Box(
            modifier = Modifier
                .fillMaxSize()
                .onGloballyPositioned { canvasCoords.value = it }
                .semantics {
                    contentDescription = "Espiral de fotos, em foco: ${focusItem.name}"
                    onClick(label = "Abrir foto em foco") { onItemClick(focusItem); true }
                }
                .pointerInput(style, items.size, unit, widthPx, heightPx, selection) {
                    // A foto sob o dedo (a mais à frente), no mesmo quadro que está desenhado.
                    fun photoAt(point: Offset): MediaItem? {
                        val phase = floatPhase.value
                        val list = currentItems
                        val hit = helixTiles(
                            spec, position, list.size, widthPx, heightPx, unit,
                            spin = helixSpin(phase), bobPx = helixBob(phase, unit)
                        ).hit(point.x, point.y, slop = 12.dp.toPx())
                        return hit?.let { list[it.index] }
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
                val selected = selection?.ids.orEmpty()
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
                        val marked = items[tile.index].id in selected
                        frame.color = when {
                            marked -> Accent.toArgb()
                            focused -> FocusFrame
                            else -> 0xFF000000.toInt() or (g shl 16) or (g shl 8) or g
                        }
                        frame.strokeWidth = (if (marked) 4f else if (focused) 3f else 1.5f) * density
                        nc.drawPath(outline, frame)
                        // Vídeos levam o "play", nas fotos viradas para a frente em que ele cabe.
                        if (items[tile.index].isVideo && tile.facing > 0f) {
                            val middle = slices / 2
                            val side = min(tile.y(middle, 1) - tile.y(middle, 0), abs(tile.x(slices - 1, 0) - tile.x(0, 0)))
                            if (side > 28f * density) {
                                drawPlayGlyph(nc, glyph, tile.centerX, tile.centerY, side * 0.2f, g, density)
                            }
                        }
                        if (marked) drawCheckGlyph(nc, glyph, tile.centerX, tile.centerY, 12f * density)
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
