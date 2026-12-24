package com.exemplo.galeriaespiral

import android.content.Context
import androidx.compose.animation.Crossfade
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.size
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.PlayCircleOutline
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.blur
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import coil.imageLoader
import coil.request.ImageRequest
import coil.size.Scale
import kotlinx.coroutines.delay
import kotlin.random.Random

// ==========================================
// APRESENTAÇÃO DE SLIDES "CINEMA"
//
// Cada foto entra com uma fusão, se aproxima (ou se afasta) devagar, deslizando um pouco, sobre um fundo da
// própria foto escurecido e desfocado. A tela fica acesa. Tocar pausa na foto atual.
// ==========================================

internal const val SLIDE_MILLIS = 4500
internal const val VIDEO_SLIDE_MILLIS = 3000
private const val FADE_MILLIS = 900

/** Movimento de câmera de um slide: escala e deslocamento (em fração da tela) do começo ao fim. */
internal data class KenBurns(
    val fromScale: Float, val toScale: Float,
    val fromX: Float, val toX: Float,
    val fromY: Float, val toY: Float
)

/** Sempre o mesmo movimento para a mesma foto; alterna entre aproximar e afastar. */
internal fun kenBurnsFor(id: Long): KenBurns {
    val r = Random(id * 2654435761L)
    val near = 1f + r.nextFloat() * 0.03f
    val far = near + 0.07f + r.nextFloat() * 0.05f
    val dx = (r.nextFloat() - 0.5f) * 0.05f
    val dy = (r.nextFloat() - 0.5f) * 0.04f
    return if (r.nextBoolean()) KenBurns(near, far, -dx, dx, -dy, dy)
    else KenBurns(far, near, dx, -dx, dy, -dy)
}

@Composable
fun CinematicSlideshow(
    items: List<MediaItem>,
    startIndex: Int,
    onIndex: (Int) -> Unit,
    onTap: () -> Unit
) {
    var index by remember { mutableIntStateOf(startIndex.coerceIn(0, items.lastIndex)) }
    val report by rememberUpdatedState(onIndex)
    val tap by rememberUpdatedState(onTap)
    val motion = rememberMotionEnabled()
    val view = LocalView.current
    DisposableEffect(view) {
        view.keepScreenOn = true
        onDispose { view.keepScreenOn = false }
    }
    // Adianta a foto seguinte, para a fusão já começar com ela nítida (e não só com o fundo).
    val context = LocalContext.current
    LaunchedEffect(index, items.size) {
        if (items.size < 2) return@LaunchedEffect
        val next = items[(index.coerceIn(0, items.lastIndex) + 1) % items.size]
        context.imageLoader.enqueue(slideRequest(context, next))
        context.imageLoader.enqueue(backdropRequest(context, next))
    }
    LaunchedEffect(index, items.size) {
        val i = index.coerceIn(0, items.lastIndex)
        report(i)
        delay((if (items[i].isVideo) VIDEO_SLIDE_MILLIS else SLIDE_MILLIS).toLong())
        if (items.size > 1) index = (i + 1) % items.size
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(Color.Black)
            .semantics { contentDescription = "Apresentação em andamento, toque para pausar" }
            .pointerInput(Unit) { detectTapGestures { tap() } }
    ) {
        Crossfade(
            targetState = index.coerceIn(0, items.lastIndex),
            animationSpec = tween(if (motion) FADE_MILLIS else 0),
            label = "fusaoDosSlides"
        ) { i ->
            Slide(items[i], motion)
        }
    }
}

// Os mesmos pedidos na hora de adiantar e na hora de mostrar, para o segundo aproveitar o primeiro.
private fun slideRequest(context: Context, media: MediaItem): ImageRequest {
    val screen = context.resources.displayMetrics
    return ImageRequest.Builder(context).data(media.uri)
        .size(screen.widthPixels, screen.heightPixels).scale(Scale.FIT).crossfade(false).build()
}

private fun backdropRequest(context: Context, media: MediaItem): ImageRequest =
    ImageRequest.Builder(context).data(media.uri).size(320).build()

@Composable
private fun Slide(media: MediaItem, motion: Boolean) {
    val context = LocalContext.current
    val moves = remember(media.id) { kenBurnsFor(media.id) }
    val t = remember(media.id) { Animatable(0f) }
    LaunchedEffect(media.id) {
        if (motion) t.animateTo(1f, tween(SLIDE_MILLIS + FADE_MILLIS, easing = LinearEasing))
    }
    val request = remember(media.uri) { slideRequest(context, media) }
    Box(modifier = Modifier.fillMaxSize().clipToBounds()) {
        AsyncImage(
            model = remember(media.uri) { backdropRequest(context, media) },
            contentDescription = null,
            contentScale = ContentScale.Crop,
            modifier = Modifier.fillMaxSize().alpha(0.32f).blur(28.dp)
        )
        AsyncImage(
            model = request,
            contentDescription = media.name,
            contentScale = ContentScale.Fit,
            modifier = Modifier.fillMaxSize().graphicsLayer {
                val p = t.value
                val s = moves.fromScale + (moves.toScale - moves.fromScale) * p
                scaleX = s
                scaleY = s
                translationX = (moves.fromX + (moves.toX - moves.fromX) * p) * size.width
                translationY = (moves.fromY + (moves.toY - moves.fromY) * p) * size.height
            }
        )
        if (media.isVideo) {
            Icon(
                Icons.Default.PlayCircleOutline,
                contentDescription = null,
                tint = Color.White.copy(alpha = 0.85f),
                modifier = Modifier.align(Alignment.Center).size(64.dp)
            )
        }
    }
}
