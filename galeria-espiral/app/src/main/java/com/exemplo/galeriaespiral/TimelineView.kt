package com.exemplo.galeriaespiral

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.snapping.rememberSnapFlingBehavior
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowUpward
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch

// ==========================================
// LINHA DO TEMPO / FLUXO
//
// Os dias descem numa linha contínua, do mais recente para o mais antigo.
// Cada dia é uma faixa que desliza para os lados; quanto mais recente o dia,
// maiores as fotos (o presente em destaque, o passado diminuindo).
// Cada faixa entra deslizando da direita na primeira vez que aparece, e uma
// pílula flutuante mostra o dia atual, com atalho para voltar aos mais recentes.
// ==========================================

private val LineIdle = Color(0xFF3A3D42)

@Composable
fun TimelineFlowView(
    items: List<MediaItem>,
    onItemClick: (MediaItem) -> Unit,
    modifier: Modifier = Modifier
) {
    val groups = remember(items) { groupByDay(items) }
    val listState = rememberLazyListState()
    val scope = rememberCoroutineScope()
    val currentLabel by remember {
        derivedStateOf { groups.getOrNull(listState.firstVisibleItemIndex)?.label ?: "" }
    }
    val scrolled by remember {
        derivedStateOf { listState.firstVisibleItemIndex > 0 || listState.firstVisibleItemScrollOffset > 240 }
    }

    Box(modifier = modifier.fillMaxSize()) {
        LazyColumn(
            state = listState,
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(top = 60.dp, bottom = 32.dp)
        ) {
            itemsIndexed(groups, key = { _, group -> group.dayKey }) { rank, group ->
                TimelineDay(rank = rank, group = group, onItemClick = onItemClick)
            }
        }

        // Pílula flutuante: dia atual + volta rápida aos registros mais recentes.
        Row(
            modifier = Modifier.align(Alignment.TopCenter).padding(top = 10.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = currentLabel,
                fontSize = 14.sp,
                fontWeight = FontWeight.Medium,
                color = Color.White,
                modifier = Modifier
                    .clip(RoundedCornerShape(20.dp))
                    .background(Color(0xE61F2024))
                    .padding(horizontal = 16.dp, vertical = 10.dp)
            )
            AnimatedVisibility(visible = scrolled) {
                FilledTonalButton(
                    onClick = { scope.launch { listState.animateScrollToItem(0) } },
                    contentPadding = PaddingValues(start = 12.dp, end = 16.dp)
                ) {
                    Icon(Icons.Default.ArrowUpward, contentDescription = null, modifier = Modifier.size(18.dp))
                    Text("Mais recentes", fontSize = 14.sp, modifier = Modifier.padding(start = 6.dp))
                }
            }
        }
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun TimelineDay(rank: Int, group: DayGroup, onItemClick: (MediaItem) -> Unit) {
    // A faixa entra deslizando só na primeira vez que o dia aparece.
    var shown by rememberSaveable(group.dayKey) { mutableStateOf(false) }
    LaunchedEffect(group.dayKey) { shown = true }
    val progress by animateFloatAsState(
        targetValue = if (shown) 1f else 0f,
        animationSpec = tween(durationMillis = 480, easing = FastOutSlowInEasing),
        label = "entradaDoDia"
    )

    // Quanto mais antigo o dia, menores as fotos.
    val cardHeight = when {
        rank == 0 -> 220.dp
        rank == 1 -> 170.dp
        rank < 5 -> 132.dp
        else -> 104.dp
    }
    val thumbPx = when {
        rank == 0 -> 560
        rank == 1 -> 440
        else -> 320
    }
    val lineColor = lerp(Accent, LineIdle, (rank / 7f).coerceIn(0f, 1f))
    val countText = if (group.items.size == 1) "1 foto" else "${group.items.size} fotos"

    Box(
        modifier = Modifier
            .fillMaxWidth()
            .graphicsLayer {
                alpha = progress
                translationX = (1f - progress) * 56.dp.toPx()
            }
            .drawBehind {
                // Linha contínua do tempo + marcador do dia.
                val x = 22.dp.toPx()
                drawLine(lineColor, Offset(x, 0f), Offset(x, size.height), strokeWidth = 2.dp.toPx())
                if (rank == 0) drawCircle(lineColor.copy(alpha = 0.25f), 15.dp.toPx(), Offset(x, 24.dp.toPx()))
                drawCircle(Color.Black, 8.dp.toPx(), Offset(x, 24.dp.toPx()))
                drawCircle(lineColor, if (rank == 0) 7.dp.toPx() else 5.dp.toPx(), Offset(x, 24.dp.toPx()))
            }
    ) {
        Column(modifier = Modifier.padding(start = 44.dp, bottom = 22.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth().padding(end = 16.dp).height(48.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = group.label,
                    fontSize = if (rank == 0) 20.sp else 16.sp,
                    fontWeight = FontWeight.Bold,
                    color = Color.White
                )
                if (rank == 0) {
                    Text(
                        text = "Mais recente",
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Medium,
                        color = Color(0xFF062E6F),
                        modifier = Modifier
                            .padding(start = 10.dp)
                            .clip(RoundedCornerShape(10.dp))
                            .background(Accent)
                            .padding(horizontal = 8.dp, vertical = 2.dp)
                    )
                }
                Box(modifier = Modifier.weight(1f))
                Text(text = countText, fontSize = 13.sp, color = Muted)
            }

            val rowState = rememberLazyListState()
            LazyRow(
                state = rowState,
                flingBehavior = rememberSnapFlingBehavior(rowState),
                contentPadding = PaddingValues(end = 16.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                itemsIndexed(group.items, key = { _, media -> media.id }) { index, media ->
                    val shape = RoundedCornerShape(16.dp)
                    val ratio = media.aspectRatio.coerceIn(0.75f, 1.6f)
                    val time = remember(media.id) { Fmt.time(media.dateMillis) }
                    Box(
                        modifier = Modifier
                            .height(cardHeight)
                            .width(cardHeight * ratio)
                            .clip(shape)
                            .then(
                                if (rank == 0 && index == 0) Modifier.border(2.dp, Accent, shape) else Modifier
                            )
                            .photoClickable(media) { onItemClick(media) }
                    ) {
                        Thumb(media, thumbPx, Modifier.fillMaxSize())
                        Text(
                            text = time,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Medium,
                            color = Color.White,
                            modifier = Modifier
                                .align(Alignment.BottomStart)
                                .padding(8.dp)
                                .clip(RoundedCornerShape(10.dp))
                                .background(Color.Black.copy(alpha = 0.55f))
                                .padding(horizontal = 7.dp, vertical = 2.dp)
                        )
                        if (media.isVideo) {
                            VideoBadge(
                                durationMs = media.durationMs,
                                showDuration = rank < 2,
                                modifier = Modifier.align(Alignment.TopEnd).padding(8.dp)
                            )
                        }
                        SelectionMark(media.id)
                    }
                }
            }
        }
    }
}
