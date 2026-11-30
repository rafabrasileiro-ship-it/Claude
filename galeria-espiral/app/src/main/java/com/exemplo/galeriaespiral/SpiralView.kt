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
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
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
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin

// ==========================================
// MODO D: ESPIRAL 3D (TRIBUTO AO GALAXY S3)
//
// A foto em foco fica embaixo, grande. As seguintes giram para dentro da tela
// numa espiral logarítmica, menores e mais apagadas. A geometria é medida em
// "dp de projeto" (tela de 390 x 644) e escalada para o tamanho real.
// ==========================================

private const val TILE_DP = 165f
private const val DESIGN_W = 390f
private const val DESIGN_H = 644f
private const val DRAG_DP_PER_ITEM = 70f

private data class TileGeo(
    val x: Float,          // deslocamento do centro, em dp de projeto
    val y: Float,
    val scale: Float,
    val tilt: Float,       // graus
    val alpha: Float,
    val brightness: Float,
    val z: Float
)

private fun spiralGeo(d: Float): TileGeo {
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
    return TileGeo(0f, 162f + u * 190f, 1.2f + u * 0.6f, 0f, (1f - u / 1.2f).coerceIn(0f, 1f), 1f, 130f)
}

@Composable
fun GalaxyS3SpiralView(
    items: List<MediaItem>,
    onItemClick: (MediaItem) -> Unit,
    modifier: Modifier = Modifier
) {
    if (items.isEmpty()) return

    val haptic = LocalHapticFeedback.current
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    val density = LocalDensity.current.density
    val lastIndex = items.size - 1

    var position by remember { mutableFloatStateOf(0f) }
    var lastHaptic by remember { mutableIntStateOf(0) }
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
        val cy = heightPx * 0.36f
        val halfTilePx = TILE_DP * density / 2f

        // Fio-guia: o caminho que as fotos percorrem.
        Canvas(modifier = Modifier.fillMaxSize()) {
            val path = Path()
            var d = 0f
            while (d <= 11.5f) {
                val g = spiralGeo(d)
                val px = cx + g.x * unit
                val py = cy + g.y * unit
                if (d == 0f) path.moveTo(px, py) else path.lineTo(px, py)
                d += 0.25f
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
                .pointerInput(items.size, unit, cx, cy) {
                    detectTapGestures { tap ->
                        // Toca na foto mais à frente sob o dedo: em foco abre, senão traz para a frente.
                        val first = (position.toInt() - 2).coerceAtLeast(0)
                        val last = (position.toInt() + 12).coerceAtMost(lastIndex)
                        for (i in first..last) {
                            val d = i - position
                            if (d < -1.4f || d > 11.5f) continue
                            val g = spiralGeo(d)
                            if (g.alpha < 0.3f) continue
                            val half = halfTilePx * g.scale * k
                            val tx = cx + g.x * unit
                            val ty = cy + g.y * unit
                            if (abs(tap.x - tx) <= half && abs(tap.y - ty) <= half) {
                                if (abs(d) < 0.5f) onItemClick(items[i]) else animateTo(i.toFloat())
                                break
                            }
                        }
                    }
                }
                .pointerInput(items.size, unit) {
                    detectDragGestures(
                        onDragStart = {
                            animJob?.cancel()
                            velocity.resetTracking()
                        },
                        onDrag = { change, drag ->
                            change.consume()
                            velocity.addPosition(change.uptimeMillis, change.position)
                            // Arrastar para cima (ou para a esquerda) avança na espiral.
                            setPosition(position - (drag.y + drag.x * 0.6f) / (DRAG_DP_PER_ITEM * unit))
                        },
                        onDragEnd = {
                            val v = velocity.calculateVelocity()
                            val itemsPerSecond = (v.y + v.x * 0.6f) / (DRAG_DP_PER_ITEM * unit)
                            val target = position - (itemsPerSecond * 0.25f).coerceIn(-6f, 6f)
                            animateTo(target.roundToInt().toFloat())
                        },
                        onDragCancel = { animateTo(position.roundToInt().toFloat()) }
                    )
                }
        ) {
            val first = (position.toInt() - 2).coerceAtLeast(0)
            val last = (position.toInt() + 12).coerceAtMost(lastIndex)
            // Desenha das mais distantes para as mais próximas.
            for (i in last downTo first) {
                val d = i - position
                if (d < -1.4f || d > 11.5f) continue
                val g = spiralGeo(d)
                val media = items[i]
                key(media.id) {
                    val focused = abs(d) < 0.5f
                    val shape = RoundedCornerShape(14.dp)
                    val request = remember(media.uri) {
                        ImageRequest.Builder(context).data(media.uri).size(400).build()
                    }
                    Box(
                        modifier = Modifier
                            .size(TILE_DP.dp)
                            .zIndex(g.z)
                            .graphicsLayer {
                                translationX = cx + g.x * unit - halfTilePx
                                translationY = cy + g.y * unit - halfTilePx
                                scaleX = g.scale * k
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
                            modifier = Modifier.fillMaxSize()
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

        // Cartão inferior: data da foto em foco + posição + navegação passo a passo.
        val focusIndex = position.roundToInt().coerceIn(0, lastIndex)
        val focusItem = items[focusIndex]
        Row(
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .fillMaxWidth()
                .padding(16.dp)
                .clip(RoundedCornerShape(24.dp))
                .background(Color(0xE6161616))
                .border(1.dp, Color(0xFF2A2C31), RoundedCornerShape(24.dp))
                .padding(4.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            IconButton(onClick = { animateTo(position.roundToInt() - 1f) }) {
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
            IconButton(onClick = { animateTo(position.roundToInt() + 1f) }) {
                Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, contentDescription = "Próxima foto", tint = Color.White)
            }
        }
    }
}
