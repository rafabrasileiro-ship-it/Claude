package com.exemplo.galeriaespiral

import androidx.compose.animation.core.animate
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.calculateCentroid
import androidx.compose.foundation.gestures.calculateCentroidSize
import androidx.compose.foundation.gestures.calculatePan
import androidx.compose.foundation.gestures.calculateZoom
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.FilterQuality
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.positionChanged
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import coil.request.ImageRequest
import kotlinx.coroutines.FlowPreview
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.debounce
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import java.util.Locale
import kotlin.math.abs
import kotlin.math.pow
import kotlin.math.roundToInt

// ==========================================
// FOTO COM ZOOM
//
// Pinça para ampliar e reduzir (em torno dos dedos), arrastar para andar pela foto ampliada, toque duplo para
// ir e voltar do zoom. O teto é alto: até cada pixel da foto ocupar 4 x 4 pixels da tela (ver ZoomMath.kt).
// Ao ampliar, o original é aberto e só o pedaço que aparece é decodificado na resolução da tela (ver
// ZoomTiles.kt), então a nitidez vai até o último pixel.
//
// Com a foto inteira na tela, arrastar com um dedo continua trocando de foto no pager. Ampliada, o dedo anda
// pela foto; ao chegar na borda, o gesto passa para o pager e troca de foto.
// ==========================================

private class ZoomGeo(
    val viewW: Float, val viewH: Float,
    val fitW: Float, val fitH: Float,
    val maxZoom: Float
)

private val ptBr: Locale = Locale.forLanguageTag("pt-BR")

@OptIn(FlowPreview::class)
@Composable
fun ZoomablePhoto(
    media: MediaItem,
    zoomEnabled: Boolean,
    onTap: () -> Unit,
    onZoomedChange: (Boolean) -> Unit,
    modifier: Modifier = Modifier
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val currentOnTap by rememberUpdatedState(onTap)
    val currentZoomedChange by rememberUpdatedState(onZoomedChange)

    BoxWithConstraints(modifier = modifier.fillMaxSize().clipToBounds()) {
        val viewW = constraints.maxWidth.toFloat()
        val viewH = constraints.maxHeight.toFloat()

        // Tamanho da foto decodificada (já na orientação certa): dá a proporção real, mesmo que o MediaStore erre.
        var natural by remember(media.id) { mutableStateOf<IntSize?>(null) }
        var source by remember(media.id) { mutableStateOf<TileSource?>(null) }
        var tile by remember(media.id) { mutableStateOf<Tile?>(null) }
        var xf by remember(media.id) { mutableStateOf(ZoomXf()) }
        var animJob by remember(media.id) { mutableStateOf<Job?>(null) }
        // Enquanto a foto grande carrega, mostra a miniatura já vista (sem piscar preto).
        val placeholder = remember(media.id) { HeroBitmaps.get(media.id)?.asImageBitmap() }
        val request = remember(media.uri) { ImageRequest.Builder(context).data(media.uri).crossfade(false).build() }

        val ratio = natural?.let { it.width.toFloat() / it.height } ?: media.aspectRatio
        val (fitW, fitH) = if (viewW > 0f && viewH > 0f) fitSize(viewW, viewH, ratio) else (0f to 0f)
        // Pixels da foto na orientação certa: o original, se aberto; senão o que o MediaStore diz (lado maior
        // no eixo maior da foto exibida); senão o tamanho da miniatura.
        val (longPx, shortPx) = longShort(media.width, media.height)
        val imageW = source?.width?.toFloat()
            ?: if (longPx > 0) (if (ratio >= 1f) longPx else shortPx).toFloat() else natural?.width?.toFloat() ?: 0f
        val maxZoom = if (fitW > 0f) maxZoomFor(imageW, fitW) else MIN_MAX_ZOOM
        val geo by rememberUpdatedState(ZoomGeo(viewW, viewH, fitW, fitH, maxZoom))

        val zoomed by remember(media.id) { derivedStateOf { xf.scale > 1.01f } }
        LaunchedEffect(zoomed) { currentZoomedChange(zoomed) }

        DisposableEffect(media.id) { onDispose { source?.close() } }

        // Só abre o original quando a foto é ampliada de verdade.
        LaunchedEffect(media.id, zoomEnabled) {
            if (!zoomEnabled) return@LaunchedEffect
            snapshotFlow { xf.scale > 1.15f }.first { it }
            source = TileSourceFactory.open(context, media.uri)
        }
        // Com o original aberto, decodifica o pedaço que aparece assim que a foto para de se mexer.
        LaunchedEffect(source) {
            val src = source ?: return@LaunchedEffect
            snapshotFlow { xf }.debounce(120).collectLatest { t ->
                val g = geo
                if (t.scale < 1.15f) {
                    tile = null
                    return@collectLatest
                }
                val region = visibleImageRect(
                    t, g.viewW, g.viewH, g.fitW, g.fitH, src.width.toFloat(), src.height.toFloat(), margin = 0.15f
                )
                if (region.isEmpty) return@collectLatest
                src.decode(region, tileSampleSize(region.width, g.viewW * 1.3f))?.let { tile = it }
            }
        }

        fun toggleZoom(tap: Offset) {
            val g = geo
            val cur = xf
            val target = if (cur.scale > 1.05f) {
                ZoomXf()
            } else {
                cur.zoomedAround(DOUBLE_TAP_ZOOM.coerceAtMost(g.maxZoom), tap.x - g.viewW / 2f, tap.y - g.viewH / 2f)
                    .clamped(g.viewW, g.viewH, g.fitW, g.fitH, g.maxZoom)
            }
            animJob?.cancel()
            animJob = scope.launch {
                animate(0f, 1f, animationSpec = tween(260)) { t, _ ->
                    val s = cur.scale * (target.scale / cur.scale).pow(t)
                    xf = ZoomXf(s, cur.x + (target.x - cur.x) * t, cur.y + (target.y - cur.y) * t)
                        .clamped(g.viewW, g.viewH, g.fitW, g.fitH, g.maxZoom)
                }
            }
        }

        // Toque (barras) e toque duplo (zoom). Sem zoom (vídeo) o toque é imediato, sem esperar o segundo.
        val tapModifier = Modifier.pointerInput(media.id, zoomEnabled) {
            detectTapGestures(
                onTap = { currentOnTap() },
                onDoubleTap = if (zoomEnabled) { tap -> toggleZoom(tap) } else null
            )
        }
        // Pinça e arrastar. Só consome o gesto quando a foto de fato anda; do contrário o pager troca de foto.
        val transformModifier = if (!zoomEnabled) Modifier else Modifier.pointerInput(media.id) {
            awaitEachGesture {
                awaitFirstDown(requireUnconsumed = false)
                animJob?.cancel()
                var zoomAccum = 1f
                var panAccum = Offset.Zero
                var pastSlop = false
                do {
                    val event = awaitPointerEvent()
                    val canceled = event.changes.any { it.isConsumed }
                    if (!canceled) {
                        val zoomChange = event.calculateZoom()
                        val panChange = event.calculatePan()
                        if (!pastSlop) {
                            zoomAccum *= zoomChange
                            panAccum += panChange
                            val centroidSize = event.calculateCentroidSize(useCurrent = false)
                            val zoomMotion = abs(1f - zoomAccum) * centroidSize
                            if (zoomMotion > viewConfiguration.touchSlop || panAccum.getDistance() > viewConfiguration.touchSlop) {
                                pastSlop = true
                            }
                        }
                        if (pastSlop && (zoomChange != 1f || panChange != Offset.Zero)) {
                            val g = geo
                            val cur = xf
                            val fingers = event.changes.count { it.pressed }
                            val centroid = event.calculateCentroid(useCurrent = false)
                            val around = cur.zoomedAround(
                                (cur.scale * zoomChange).coerceIn(1f, g.maxZoom),
                                centroid.x - g.viewW / 2f, centroid.y - g.viewH / 2f
                            )
                            val next = ZoomXf(around.scale, around.x + panChange.x, around.y + panChange.y)
                                .clamped(g.viewW, g.viewH, g.fitW, g.fitH, g.maxZoom)
                            val consume = when {
                                fingers > 1 -> true
                                cur.scale <= 1.001f -> false                       // foto inteira: quem arrasta é o pager
                                abs(panChange.x) > abs(panChange.y) -> next.x != cur.x   // na borda, passa para o pager
                                else -> next != cur
                            }
                            if (next != cur) xf = next
                            if (consume) event.changes.forEach { if (it.positionChanged()) it.consume() }
                        }
                    }
                } while (!canceled && event.changes.any { it.pressed })
            }
        }

        Box(
            modifier = Modifier
                .fillMaxSize()
                .semantics { onClick(label = "Mostrar ou esconder as barras") { currentOnTap(); true } }
                .then(tapModifier)
                .then(transformModifier)
        ) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .graphicsLayer {
                        val t = xf
                        scaleX = t.scale
                        scaleY = t.scale
                        translationX = t.x
                        translationY = t.y
                    }
            ) {
                if (natural == null && placeholder != null) {
                    Image(
                        bitmap = placeholder,
                        contentDescription = null,
                        contentScale = ContentScale.Fit,
                        modifier = Modifier.fillMaxSize()
                    )
                }
                AsyncImage(
                    model = request,
                    contentDescription = media.name,
                    contentScale = ContentScale.Fit,
                    modifier = Modifier.fillMaxSize(),
                    onSuccess = { state ->
                        val d = state.result.drawable
                        if (d.intrinsicWidth > 0 && d.intrinsicHeight > 0) natural = IntSize(d.intrinsicWidth, d.intrinsicHeight)
                    }
                )
                // Detalhe real do pedaço que aparece, por cima da miniatura.
                Canvas(Modifier.fillMaxSize()) {
                    val t = tile ?: return@Canvas
                    val src = source ?: return@Canvas
                    if (fitW <= 0f || src.width <= 0 || src.height <= 0) return@Canvas
                    val kx = fitW / src.width
                    val ky = fitH / src.height
                    drawImage(
                        image = t.bitmap.asImageBitmap(),
                        dstOffset = IntOffset(
                            ((size.width - fitW) / 2f + t.region.left * kx).roundToInt(),
                            ((size.height - fitH) / 2f + t.region.top * ky).roundToInt()
                        ),
                        dstSize = IntSize((t.region.width * kx).roundToInt(), (t.region.height * ky).roundToInt()),
                        filterQuality = FilterQuality.Medium
                    )
                }
            }
        }

        // Indicador de zoom (some com a foto inteira); avisa quando chega ao máximo.
        val label by remember(media.id) {
            derivedStateOf {
                val s = xf.scale
                when {
                    s <= 1.01f -> null
                    s >= geo.maxZoom - 0.05f -> "Zoom máximo · ${String.format(ptBr, "%.1f", s)}×"
                    else -> "Zoom ${String.format(ptBr, "%.1f", s)}×"
                }
            }
        }
        label?.let {
            Text(
                text = it,
                fontSize = 13.sp,
                color = Color.White,
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .navigationBarsPadding()
                    .padding(bottom = 108.dp)
                    .clip(RoundedCornerShape(16.dp))
                    .background(Color(0xB3000000))
                    .padding(horizontal = 12.dp, vertical = 6.dp)
            )
        }
    }
}
