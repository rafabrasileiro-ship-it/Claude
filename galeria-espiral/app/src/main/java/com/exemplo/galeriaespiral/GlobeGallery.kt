package com.exemplo.galeriaespiral

import android.graphics.Paint
import android.graphics.Path
import androidx.compose.animation.core.AnimationState
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animate
import androidx.compose.animation.core.animateDecay
import androidx.compose.animation.core.exponentialDecay
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.withInfiniteAnimationFrameMillis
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
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sqrt

// ==========================================
// GLOBO DE FOTOS
//
// Uma esfera de fotos curvas que gira com o dedo (e inclina para ver em cima e embaixo), continua girando no
// embalo e encaixa na coluna da frente. Parada, gira bem devagar. Ver GlobeGeometry.kt.
// ==========================================

private const val GLOBE_TEXTURE_CACHE = 120
private const val DEFAULT_TILT = 0.16f
private const val MAX_TILT = 0.85f
private const val IDLE_COLUMNS_PER_SECOND = 0.09f

private val GlobeFocusFrame = 0xFF33B5E5.toInt()
private val SelectedFrame = 0xFF8AB4F8.toInt()

@Composable
internal fun GlobeGallery(
    items: List<MediaItem>,
    onItemClick: (MediaItem) -> Unit,
    modifier: Modifier = Modifier
) {
    if (items.isEmpty()) return

    val spec = GlobeDefault
    val layout = remember(items.size) { globeLayout(items.size, spec) }
    val haptic = LocalHapticFeedback.current
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    val density = LocalDensity.current.density
    val selection = LocalSelection.current
    val currentItems by rememberUpdatedState(items)
    val currentLayout by rememberUpdatedState(layout)
    val motion = rememberMotionEnabled()
    val covered = LocalGalleryCovered.current       // atrás do visualizador ou da lixeira, fica parado

    var spin by remember { mutableFloatStateOf(0f) }
    var tilt by remember { mutableFloatStateOf(DEFAULT_TILT) }
    var focusId by remember { mutableStateOf<Long?>(null) }
    var touches by remember { mutableIntStateOf(0) }
    var dragging by remember { mutableStateOf(false) }
    val open by rememberUpdatedState(onItemClick)
    var animJob by remember { mutableStateOf<Job?>(null) }
    val velocity = remember { VelocityTracker() }

    // A lista mudou (foto nova ou excluída): continua mostrando a mesma foto de frente.
    LaunchedEffect(items) {
        val id = focusId ?: return@LaunchedEffect
        val index = items.indexOfFirst { it.id == id }
        if (index > 0) spin = globeSpinFor(layout, index, spin)
    }

    val textures = remember { mutableStateMapOf<Long, PhotoTexture>() }
    val loading = remember { HashSet<Long>() }
    val wantedNow = remember { HashSet<Long>() }
    val gate = remember { Semaphore(4) }

    BoxWithConstraints(
        modifier = modifier
            .fillMaxSize()
            .clipToBounds()
            .background(
                Brush.radialGradient(
                    0f to Color(0xFF1B2A45),
                    0.6f to Color(0xFF0A0F19),
                    1f to Color.Black
                )
            )
    ) {
        val widthPx = constraints.maxWidth.toFloat()
        val heightPx = constraints.maxHeight.toFloat()
        val k = min(widthPx / (DESIGN_W * density), heightPx / (DESIGN_H * density)).coerceIn(0.6f, 1.5f)
        val unit = density * k
        val pxPerRadian = spec.radius * unit * spec.cameraRadii / (spec.cameraRadii - 1f)   // superfície da frente

        fun current() = globeTiles(spec, currentLayout, spin, tilt, widthPx, heightPx, unit)

        val focusIndex by remember(layout, items.size) {
            derivedStateOf { globeFocusIndex(layout, spin).coerceIn(0, items.lastIndex) }
        }
        val column by remember { derivedStateOf { spin.roundToInt() } }
        val selecting = selection?.active == true

        LaunchedEffect(items, focusIndex) { focusId = items.getOrNull(focusIndex)?.id }

        // Giro lento quando ninguém está mexendo (só com as animações do Android ligadas).
        LaunchedEffect(motion, touches, covered, dragging, selecting) {
            if (!motion || covered || dragging || selecting) return@LaunchedEffect
            delay(if (touches == 0) 1500L else 6000L)
            var previous = 0L
            while (true) {
                withInfiniteAnimationFrameMillis { now ->
                    if (previous != 0L && animJob?.isActive != true) {
                        spin += (now - previous) * IDLE_COLUMNS_PER_SECOND / 1000f
                    }
                    previous = now
                }
            }
        }

        // Miniaturas das fotos à vista, as da frente primeiro.
        LaunchedEffect(items, column, widthPx, heightPx, unit) {
            val wanted = globeTiles(spec, layout, column.toFloat(), tilt, widthPx, heightPx, unit)
                .asReversed().mapNotNull { items.getOrNull(it.index) }
            wantedNow.clear()
            wanted.forEach { wantedNow.add(it.id) }
            for (media in wanted) {
                if (textures.containsKey(media.id) || !loading.add(media.id)) continue
                // No escopo da tela (e não deste efeito): girar não interrompe o que já está carregando.
                scope.launch {
                    try {
                        gate.withPermit {
                            if (media.id !in wantedNow) return@withPermit      // já saiu de vista
                            val texture = loadPhotoTexture(context, media, 1f, slices = 1) ?: return@withPermit
                            textures[media.id] = texture
                            while (textures.size > GLOBE_TEXTURE_CACHE) {
                                val victim = textures.keys.firstOrNull { it !in wantedNow } ?: break
                                textures.remove(victim)
                            }
                        }
                    } finally {
                        loading.remove(media.id)
                    }
                }
            }
        }

        fun rotateBy(columns: Float) {
            val before = spin.roundToInt()
            spin += columns
            if (spin.roundToInt() != before) haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
        }

        fun animateTo(target: Float) {
            animJob?.cancel()
            animJob = scope.launch {
                animate(spin, target, animationSpec = spring(dampingRatio = 0.85f, stiffness = Spring.StiffnessMediumLow)) { value, _ ->
                    spin = value
                }
            }
        }

        // Onde cada foto está agora, para a transição de abrir e fechar.
        val canvasCoords = remember { Ref<LayoutCoordinates>() }
        HeroAnchorEffect { id ->
            val origin = canvasCoords.value?.takeIf { it.isAttached }?.positionInRoot() ?: return@HeroAnchorEffect null
            val tile = current().lastOrNull { it.front && currentItems.getOrNull(it.index)?.id == id }
                ?: return@HeroAnchorEffect null
            val n = GLOBE_SUBDIVISIONS
            val mesh = FloatArray(4 * (n + 1))
            for (a in 0..n) {
                mesh[4 * a] = origin.x + tile.x(a, 0)
                mesh[4 * a + 1] = origin.y + tile.y(a, 0)
                mesh[4 * a + 2] = origin.x + tile.x(a, n)
                mesh[4 * a + 3] = origin.y + tile.y(a, n)
            }
            HeroShape(mesh, cropAspect = tile.aspect, shade = FloatArray(n + 1) { tile.shade }, bitmap = textures[id]?.bitmap)
        }

        val fill = remember { Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG) }
        val frame = remember { Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE } }
        val glyph = remember { Paint(Paint.ANTI_ALIAS_FLAG) }
        val outline = remember { Path() }
        val indices = remember { gridIndices(GLOBE_SUBDIVISIONS) }

        val focusItem = items[focusIndex]
        Box(
            modifier = Modifier
                .fillMaxSize()
                .onGloballyPositioned { canvasCoords.value = it }
                .semantics {
                    contentDescription = "Globo de fotos, em foco: ${focusItem.name}"
                    onClick(label = "Abrir foto em foco") { open(focusItem); true }
                }
                .pointerInput(unit, widthPx, heightPx, selection) {
                    detectTapGestures(
                        onPress = { animJob?.cancel(); touches++ },
                        onLongPress = { point ->
                            val hit = current().globeHit(point.x, point.y, slop = 10.dp.toPx()) ?: return@detectTapGestures
                            val media = currentItems.getOrNull(hit.index) ?: return@detectTapGestures
                            if (selection != null) {
                                haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                                selection.toggle(media.id)
                            }
                        },
                        onTap = { point ->
                            val hit = current().globeHit(point.x, point.y, slop = 10.dp.toPx()) ?: return@detectTapGestures
                            val media = currentItems.getOrNull(hit.index) ?: return@detectTapGestures
                            if (selection?.active == true) selection.toggle(media.id) else open(media)
                        }
                    )
                }
                .pointerInput(unit) {
                    detectDragGestures(
                        onDragStart = {
                            animJob?.cancel()
                            touches++
                            dragging = true
                            velocity.resetTracking()
                        },
                        onDrag = { change, drag ->
                            change.consume()
                            velocity.addPosition(change.uptimeMillis, change.position)
                            // A superfície da frente acompanha o dedo, para os lados e para cima/baixo.
                            rotateBy(-drag.x / (pxPerRadian * currentLayout.stepRad))
                            tilt = (tilt + drag.y / pxPerRadian).coerceIn(-MAX_TILT, MAX_TILT)
                        },
                        onDragEnd = {
                            dragging = false
                            val speed = -velocity.calculateVelocity().x / (pxPerRadian * currentLayout.stepRad)
                            animJob = scope.launch {
                                var last = spin
                                AnimationState(initialValue = spin, initialVelocity = speed.coerceIn(-24f, 24f))
                                    .animateDecay(exponentialDecay(frictionMultiplier = 1.1f)) {
                                        rotateBy(value - last)
                                        last = value
                                    }
                                // Encaixa na coluna mais próxima.
                                animate(spin, spin.roundToInt().toFloat(), animationSpec = spring(0.85f, Spring.StiffnessMediumLow)) { v, _ ->
                                    spin = v
                                }
                            }
                        },
                        onDragCancel = {
                            dragging = false
                            animateTo(spin.roundToInt().toFloat())
                        }
                    )
                }
        ) {
            Canvas(Modifier.fillMaxSize()) {
                val tiles = globeTiles(spec, layout, spin, tilt, size.width, size.height, unit)
                val selected = selection?.ids.orEmpty()
                val n = GLOBE_SUBDIVISIONS
                val vertexCount = (n + 1) * (n + 1)

                // Uma "atmosfera" no contorno: dá forma de planeta ao globo, mesmo com poucas fotos.
                val camera = spec.cameraRadii
                val rim = spec.radius * camera / sqrt(camera * camera - 1f) * unit      // contorno projetado
                val center = Offset(size.width / 2f, size.height * spec.anchorY)
                drawCircle(
                    brush = Brush.radialGradient(
                        0.55f to Color.Transparent,
                        0.74f to Color(0x144C8DFF),
                        0.835f to Color(0x4D5B9BFF),
                        1f to Color.Transparent,
                        center = center, radius = rim * 1.2f
                    ),
                    radius = rim * 1.2f, center = center
                )

                drawIntoCanvas { canvas ->
                    val nc = canvas.nativeCanvas
                    val texs = FloatArray(2 * vertexCount)
                    val colors = IntArray(vertexCount)
                    for (tile in tiles) {
                        val media = items.getOrNull(tile.index) ?: continue
                        val texture = textures[media.id]
                        val b = tile.shade
                        val g = (b * 255f).roundToInt()
                        val rgb = if (texture != null) {
                            (g shl 16) or (g shl 8) or g
                        } else {
                            ((0x3A * b).roundToInt() shl 16) or ((0x3D * b).roundToInt() shl 8) or (0x44 * b).roundToInt()
                        }
                        colors.fill(0xFF000000.toInt() or rgb)
                        fill.shader = texture?.shader
                        if (texture != null) {
                            val bw = texture.bitmap.width.toFloat()
                            val bh = texture.bitmap.height.toFloat()
                            val crop = centerCropRect(bw, bh, tile.aspect)
                            for (row in 0..n) for (col in 0..n) {
                                val i = (row * (n + 1) + col) * 2
                                texs[i] = crop[0] + (crop[2] - crop[0]) * col / n
                                texs[i + 1] = crop[1] + (crop[3] - crop[1]) * row / n
                            }
                        }
                        nc.drawVertices(
                            android.graphics.Canvas.VertexMode.TRIANGLES,
                            2 * vertexCount, tile.verts, 0,
                            if (texture != null) texs else null, 0,
                            colors, 0,
                            indices, 0, indices.size,
                            fill
                        )
                        if (!tile.front) continue

                        val o = tile.outline()
                        outline.reset()
                        outline.moveTo(o[0], o[1])
                        for (i in 1 until o.size / 2) outline.lineTo(o[2 * i], o[2 * i + 1])
                        outline.close()
                        val focused = tile.index == focusIndex
                        val marked = media.id in selected
                        frame.color = when {
                            marked -> SelectedFrame
                            focused -> GlobeFocusFrame
                            else -> 0xFF000000.toInt() or (g shl 16) or (g shl 8) or g
                        }
                        frame.strokeWidth = (if (marked) 4f else if (focused) 2.6f else 1.1f) * density
                        nc.drawPath(outline, frame)

                        if (media.isVideo) {
                            val width = tile.x(n, n / 2) - tile.x(0, n / 2)
                            val height = tile.y(n / 2, n) - tile.y(n / 2, 0)
                            // Fotos quase de perfil não levam o símbolo: ele não caberia dentro delas.
                            if (min(width, height) > 20f * density) {
                                drawPlayGlyph(nc, glyph, tile.visualX, tile.visualY, min(width, height) * 0.24f, g, density)
                            }
                        }
                        if (marked) drawCheckGlyph(nc, glyph, tile.visualX, tile.visualY, 11f * density)
                    }
                }
            }
        }

        Text(
            text = "Gire com o dedo · toque para abrir",
            fontSize = 13.sp,
            color = Muted,
            modifier = Modifier.align(Alignment.TopCenter).padding(top = 12.dp)
        )
        SpiralInfoCard(
            items = items,
            focusIndex = focusIndex,
            onStep = { touches++; animateTo(spin.roundToInt() + it.toFloat()) },
            modifier = Modifier.align(Alignment.BottomCenter)
        )
    }
}

/** Índices dos triângulos de uma malha [n] x [n] (dois por quadro). */
internal fun gridIndices(n: Int): ShortArray {
    val out = ShortArray(n * n * 6)
    var k = 0
    for (b in 0 until n) for (a in 0 until n) {
        val v00 = (b * (n + 1) + a).toShort()
        val v10 = (b * (n + 1) + a + 1).toShort()
        val v01 = ((b + 1) * (n + 1) + a).toShort()
        val v11 = ((b + 1) * (n + 1) + a + 1).toShort()
        out[k++] = v00; out[k++] = v10; out[k++] = v01
        out[k++] = v10; out[k++] = v11; out[k++] = v01
    }
    return out
}

/** Um "visto" num círculo azul, para as fotos marcadas nas telas desenhadas à mão. */
internal fun drawCheckGlyph(nc: android.graphics.Canvas, paint: Paint, cx: Float, cy: Float, radius: Float) {
    paint.style = Paint.Style.FILL
    paint.color = SelectedFrame
    nc.drawCircle(cx, cy, radius, paint)
    paint.style = Paint.Style.STROKE
    paint.strokeWidth = radius * 0.22f
    paint.color = 0xFF0B1F44.toInt()
    val path = Path().apply {
        moveTo(cx - radius * 0.45f, cy + radius * 0.05f)
        lineTo(cx - radius * 0.1f, cy + radius * 0.4f)
        lineTo(cx + radius * 0.5f, cy - radius * 0.32f)
    }
    nc.drawPath(path, paint)
}
