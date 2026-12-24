package com.exemplo.galeriaespiral

import android.graphics.Paint
import android.graphics.Path
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animate
import androidx.compose.animation.core.spring
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.gestures.detectVerticalDragGestures
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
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

// ==========================================
// TABULEIRO COM CARTAS EM PÉ
//
// Fileiras de 3 fotos em perspectiva, como na entrada da Galeria do Galaxy S3 (ver BoardGeometry.kt):
// a fileira de baixo é a maior; as de cima encolhem e somem no escuro. Arrastar para cima rola o
// tabuleiro (as fileiras vêm de baixo e se afastam); tocar numa carta abre a foto em tela cheia.
// Desenhado à mão numa Canvas, como a espiral curva: cada carta é um quadrilátero com a foto de textura.
// ==========================================

private const val BOARD_TEXTURE_CACHE = 60   // miniaturas mantidas na memória

@Composable
fun BoardGallery(
    items: List<MediaItem>,
    onItemClick: (MediaItem) -> Unit,
    modifier: Modifier = Modifier
) {
    if (items.isEmpty()) return

    val spec = BoardDefault
    val haptic = LocalHapticFeedback.current
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    val density = LocalDensity.current.density
    val currentItems by rememberUpdatedState(items)
    val selection = LocalSelection.current

    val velocity = remember { VelocityTracker() }
    var animJob by remember { mutableStateOf<Job?>(null) }
    // Miniaturas já carregadas (por id). Ler daqui na hora de desenhar refaz o desenho quando chega uma nova.
    val textures = remember { mutableStateMapOf<Long, PhotoTexture>() }
    val indexById = remember(items) { items.withIndex().associate { it.value.id to it.index } }
    // Foto do começo da fileira de cima: se a lista mudar (foto nova ou excluída), o tabuleiro fica onde estava.
    var topId by remember { mutableStateOf<Long?>(null) }

    BoxWithConstraints(
        modifier = modifier
            .fillMaxSize()
            .clipToBounds()
            .background(Brush.verticalGradient(0f to Color.Black, 1f to Color(0xFF0A0E15)))
    ) {
        val widthPx = constraints.maxWidth.toFloat()
        val heightPx = constraints.maxHeight.toFloat()
        val k = min(widthPx / (DESIGN_W * density), heightPx / (DESIGN_H * density)).coerceIn(0.6f, 1.5f)
        val unit = density * k            // pixels por dp de projeto
        val slots = spec.slotsFor(heightPx, unit)    // fileiras acima da de baixo: telas altas mostram mais
        val range = boardRange(items.size, slots, spec)

        var position by remember { mutableFloatStateOf(range.start) }
        var lastHaptic by remember { mutableIntStateOf(range.start.roundToInt()) }
        LaunchedEffect(items) {
            val index = topId?.let { id -> items.indexOfFirst { it.id == id } } ?: -1
            if (index >= spec.columns && position > range.start + 0.5f) position = (index / spec.columns).toFloat()
            position = position.coerceIn(range.start, range.endInclusive)
        }
        // Girar a tela muda o número de fileiras: a posição não pode ficar fora da nova faixa.
        LaunchedEffect(range) { position = position.coerceIn(range.start, range.endInclusive) }

        fun setPosition(value: Float) {
            position = value.coerceIn(range.start, range.endInclusive)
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
                    targetValue = target.coerceIn(range.start, range.endInclusive),
                    animationSpec = spring(dampingRatio = 0.85f, stiffness = Spring.StiffnessMediumLow)
                ) { value, _ -> setPosition(value) }
            }
        }

        // Só muda a cada fileira (não a cada quadro da rolagem): evita refazer a composição o tempo todo.
        val topRow by remember { derivedStateOf { position.roundToInt() } }
        val firstShown = (topRow * spec.columns).coerceIn(0, items.size - 1) + 1
        val lastShown = ((topRow + slots + 1) * spec.columns).coerceIn(1, items.size)
        val frontIndex = ((topRow + slots) * spec.columns + spec.columns / 2).coerceIn(0, items.size - 1)

        LaunchedEffect(items, topRow) { topId = items.getOrNull((topRow * spec.columns).coerceIn(0, items.size - 1))?.id }

        // Onde cada foto está agora, para a transição de abrir e fechar.
        val canvasCoords = remember { Ref<LayoutCoordinates>() }
        HeroAnchorEffect { id ->
            val origin = canvasCoords.value?.takeIf { it.isAttached }?.positionInRoot() ?: return@HeroAnchorEffect null
            val tile = boardTiles(spec, position, currentItems.size, widthPx, heightPx, unit)
                .lastOrNull { currentItems[it.index].id == id && it.shade[0] > 0.2f } ?: return@HeroAnchorEffect null
            HeroShape(
                mesh = tile.verts.translated(origin.x, origin.y),
                cropAspect = spec.cardAspect,
                shade = tile.shade,
                bitmap = textures[id]?.bitmap
            )
        }

        // Carrega as miniaturas das cartas que aparecem (e as da fileira seguinte), da mais perto para a mais longe.
        LaunchedEffect(textures, items, topRow, widthPx, heightPx, unit) {
            val onScreen = boardTiles(spec, topRow.toFloat(), items.size, widthPx, heightPx, unit).map { it.index }
            if (onScreen.isEmpty()) return@LaunchedEffect
            val from = (onScreen.min() - spec.columns).coerceAtLeast(0)
            val to = (onScreen.max() + spec.columns).coerceAtMost(items.size - 1)
            val wanted = (from..to).sortedBy { abs(it - frontIndex) }
            val gate = Semaphore(4)
            coroutineScope {
                for (i in wanted) {
                    val media = items[i]
                    if (textures.containsKey(media.id)) continue
                    launch {
                        gate.withPermit {
                            val texture = loadPhotoTexture(context, media, spec.cardAspect, slices = 1) ?: return@withPermit
                            textures[media.id] = texture
                            while (textures.size > BOARD_TEXTURE_CACHE) {
                                val farthest = textures.keys.maxByOrNull { id ->
                                    abs((indexById[id] ?: (Int.MAX_VALUE / 2)) - frontIndex)
                                } ?: break
                                textures.remove(farthest)
                            }
                        }
                    }
                }
            }
        }

        val fill = remember { Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG) }
        val frame = remember { Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE } }
        val glyph = remember { Paint(Paint.ANTI_ALIAS_FLAG) }
        val outline = remember { Path() }

        Box(
            modifier = Modifier
                .fillMaxSize()
                .onGloballyPositioned { canvasCoords.value = it }
                .semantics {
                    contentDescription = "Tabuleiro de fotos, mostrando de $firstShown a $lastShown de ${items.size}"
                    onClick(label = "Abrir a foto da frente") { onItemClick(items[frontIndex]); true }
                }
                .pointerInput(widthPx, heightPx, unit, selection) {
                    // A carta sob o dedo (a mais à frente), no mesmo quadro que está desenhado.
                    fun cardAt(point: Offset): MediaItem? {
                        val list = currentItems
                        val hit = boardTiles(spec, position, list.size, widthPx, heightPx, unit)
                            .hit(point.x, point.y, slop = 12.dp.toPx())
                        return hit?.let { list[it.index] }
                    }
                    detectTapGestures(
                        onPress = { animJob?.cancel() },
                        onLongPress = { point ->
                            val media = cardAt(point) ?: return@detectTapGestures
                            if (selection != null) {
                                haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                                selection.toggle(media.id)
                            }
                        },
                        onTap = { point ->
                            val media = cardAt(point) ?: return@detectTapGestures
                            if (selection?.active == true) selection.toggle(media.id) else onItemClick(media)
                        }
                    )
                }
                .pointerInput(unit) {
                    detectVerticalDragGestures(
                        onDragStart = {
                            animJob?.cancel()
                            velocity.resetTracking()
                        },
                        onVerticalDrag = { change, dragY ->
                            change.consume()
                            velocity.addPosition(change.uptimeMillis, change.position)
                            // Arrastar para cima empurra o tabuleiro para o fundo: as fileiras seguintes sobem.
                            setPosition(position - dragY / (spec.dragDpPerRow * unit))
                        },
                        onDragEnd = {
                            val rowsPerSecond = -velocity.calculateVelocity().y / (spec.dragDpPerRow * unit)
                            val target = position + (rowsPerSecond * 0.3f).coerceIn(-14f, 14f)
                            animateTo(target.roundToInt().toFloat())
                        },
                        onDragCancel = { animateTo(position.roundToInt().toFloat()) }
                    )
                }
        ) {
            Canvas(Modifier.fillMaxSize()) {
                val tiles = boardTiles(spec, position, items.size, size.width, size.height, unit)
                val selected = selection?.ids.orEmpty()
                drawIntoCanvas { canvas ->
                    val nc = canvas.nativeCanvas
                    for (tile in tiles) {
                        val media = items[tile.index]
                        val b = tile.shade[0]
                        val g = (b * 255f).roundToInt()
                        val texture = textures[media.id]
                        // Sem a miniatura ainda: cinza-azulado no mesmo brilho, para a carta já aparecer.
                        val rgb = if (texture != null) {
                            (g shl 16) or (g shl 8) or g
                        } else {
                            ((0x3A * b).roundToInt() shl 16) or ((0x3D * b).roundToInt() shl 8) or (0x44 * b).roundToInt()
                        }
                        val colors = IntArray(4) { 0xFF000000.toInt() or rgb }
                        fill.shader = texture?.shader
                        nc.drawVertices(
                            android.graphics.Canvas.VertexMode.TRIANGLE_STRIP,
                            tile.verts.size, tile.verts, 0,
                            texture?.texs, 0, colors, 0, null, 0, 0, fill
                        )

                        // Moldura branca fina, do tamanho da carta (some junto com a neblina).
                        val width = tile.x(1, 1) - tile.x(0, 1)
                        val height = tile.y(0, 1) - tile.y(0, 0)
                        val scale = (width / (spec.cardWidth * unit)).coerceIn(0.4f, 1.2f)
                        outline.reset()
                        outline.moveTo(tile.x(0, 0), tile.y(0, 0))
                        outline.lineTo(tile.x(1, 0), tile.y(1, 0))
                        outline.lineTo(tile.x(1, 1), tile.y(1, 1))
                        outline.lineTo(tile.x(0, 1), tile.y(0, 1))
                        outline.close()
                        val marked = media.id in selected
                        frame.color = if (marked) Accent.toArgb() else 0xFF000000.toInt() or (g shl 16) or (g shl 8) or g
                        frame.strokeWidth = (if (marked) 3.5f else (1.6f * scale).coerceAtLeast(0.9f)) * density
                        nc.drawPath(outline, frame)

                        if (media.isVideo) drawPlayGlyph(nc, glyph, tile.centerX, tile.centerY, min(width, height) * 0.30f, g, density * scale)
                        if (marked) drawCheckGlyph(nc, glyph, tile.centerX, tile.centerY, 12f * density * scale)
                    }
                }
            }
        }

        Text(
            text = "Deslize para rolar · toque para abrir",
            fontSize = 13.sp,
            color = Muted,
            modifier = Modifier.align(Alignment.TopCenter).padding(top = 12.dp)
        )
        Text(
            text = "$firstShown–$lastShown de ${items.size}",
            fontSize = 12.sp,
            color = Muted,
            modifier = Modifier.align(Alignment.BottomCenter).padding(bottom = 10.dp)
        )
    }
}

/** Os mesmos vértices deslocados (da área do desenho para as coordenadas da tela inteira). */
internal fun FloatArray.translated(dx: Float, dy: Float): FloatArray =
    FloatArray(size) { i -> this[i] + if (i % 2 == 0) dx else dy }

/** Vídeos levam um "play" dentro de um círculo, como na Galeria do S3. */
internal fun drawPlayGlyph(
    nc: android.graphics.Canvas,
    paint: Paint,
    cx: Float,
    cy: Float,
    radius: Float,
    gray: Int,
    strokeScale: Float
) {
    val color = 0xFF000000.toInt() or (gray shl 16) or (gray shl 8) or gray
    paint.color = color
    paint.style = Paint.Style.STROKE
    paint.strokeWidth = 1.6f * strokeScale
    nc.drawCircle(cx, cy, radius, paint)
    paint.style = Paint.Style.FILL
    val tri = Path().apply {
        moveTo(cx - radius * 0.28f, cy - radius * 0.46f)
        lineTo(cx + radius * 0.52f, cy)
        lineTo(cx - radius * 0.28f, cy + radius * 0.46f)
        close()
    }
    nc.drawPath(tri, paint)
}
