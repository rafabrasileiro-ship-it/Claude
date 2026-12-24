package com.exemplo.galeriaespiral

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.calculateZoom
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.PlayCircleFilled
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.State
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.util.fastAny
import coil.compose.AsyncImage
import coil.request.ImageRequest

// ==========================================
// MINIATURA REUTILIZÁVEL
// ==========================================

@Composable
fun Thumb(
    media: MediaItem,
    sizePx: Int,
    modifier: Modifier = Modifier,
    contentDescription: String? = media.name
) {
    val context = LocalContext.current
    val request = remember(media.uri, sizePx) {
        ImageRequest.Builder(context).data(media.uri).size(sizePx).crossfade(true).build()
    }
    AsyncImage(
        model = request,
        contentDescription = contentDescription,
        contentScale = ContentScale.Crop,
        modifier = modifier.background(Color(0xFF1E1E1E)),
        onSuccess = { HeroBitmaps.put(media.id, it.result.drawable) }
    )
}

@Composable
fun VideoBadge(durationMs: Long, modifier: Modifier = Modifier, showDuration: Boolean = false) {
    Row(
        modifier = modifier
            .clip(RoundedCornerShape(12.dp))
            .background(Color.Black.copy(alpha = 0.55f))
            .padding(horizontal = 4.dp, vertical = 2.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            imageVector = Icons.Default.PlayCircleFilled,
            contentDescription = "Vídeo",
            tint = Color.White,
            modifier = Modifier.size(18.dp)
        )
        if (showDuration && durationMs > 0) {
            Text(
                text = Fmt.duration(durationMs),
                fontSize = 11.sp,
                color = Color.White,
                modifier = Modifier.padding(start = 3.dp, end = 3.dp)
            )
        }
    }
}

// ==========================================
// MODO A: GRADE POR DIA, COM GESTO DE PINÇA
// ==========================================

/** Detecta o pinçar com dois dedos sem consumir o gesto, para a rolagem continuar funcionando. */
internal fun Modifier.pinchToChangeColumns(
    columns: State<Int>,
    onChange: State<(Int) -> Unit>
): Modifier = pointerInput(Unit) {
    awaitEachGesture {
        awaitFirstDown(requireUnconsumed = false, pass = PointerEventPass.Initial)
        var accumulated = 1f
        do {
            val event = awaitPointerEvent(PointerEventPass.Initial)
            if (event.changes.size >= 2) {
                accumulated *= event.calculateZoom()
                val current = columns.value
                if (accumulated > 1.2f && current > 2) {
                    onChange.value(current - 1)
                    accumulated = 1f
                } else if (accumulated < 0.8f && current < 5) {
                    onChange.value(current + 1)
                    accumulated = 1f
                }
            }
        } while (event.changes.fastAny { it.pressed })
    }
}

@Composable
fun PinchablePhotoGrid(
    items: List<MediaItem>,
    columns: Int,
    onColumnsChange: (Int) -> Unit,
    onItemClick: (MediaItem) -> Unit
) {
    val groups = remember(items) { groupByDay(items) }
    val columnsState = rememberUpdatedState(columns)
    val changeState = rememberUpdatedState(onColumnsChange)
    val thumbPx = if (columns <= 2) 540 else 360

    LazyVerticalGrid(
        columns = GridCells.Fixed(columns),
        modifier = Modifier.fillMaxSize().pinchToChangeColumns(columnsState, changeState),
        contentPadding = PaddingValues(2.dp),
        horizontalArrangement = Arrangement.spacedBy(2.dp),
        verticalArrangement = Arrangement.spacedBy(2.dp)
    ) {
        groups.forEachIndexed { index, group ->
            item(key = "dia_$index", span = { GridItemSpan(maxLineSpan) }, contentType = "cabecalho") {
                Text(
                    text = group.label,
                    fontSize = 14.sp,
                    fontWeight = FontWeight.Medium,
                    color = Color(0xFFE3E3E3),
                    modifier = Modifier.padding(start = 14.dp, top = 12.dp, bottom = 6.dp)
                )
            }
            items(group.items, key = { it.id }, contentType = { "foto" }) { media ->
                Box(
                    modifier = Modifier
                        .aspectRatio(1f)
                        .photoClickable(media) { onItemClick(media) }
                ) {
                    Thumb(media, thumbPx, Modifier.fillMaxSize())
                    if (media.isVideo) {
                        VideoBadge(
                            durationMs = media.durationMs,
                            showDuration = columns <= 3,
                            modifier = Modifier.align(Alignment.BottomEnd).padding(5.dp)
                        )
                    }
                    SelectionMark(media.id)
                }
            }
        }
    }
}

// ==========================================
// MODO B: LISTAS EM TRÊS TAMANHOS (P / M / G)
// ==========================================

@Composable
fun MediaListView(items: List<MediaItem>, size: ListSize, onItemClick: (MediaItem) -> Unit) {
    when (size) {
        ListSize.SMALL -> LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(vertical = 4.dp)
        ) {
            items(items, key = { it.id }) { media -> SmallRow(media, onItemClick) }
        }
        ListSize.MEDIUM -> LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(vertical = 4.dp)
        ) {
            items(items, key = { it.id }) { media -> MediumRow(media, onItemClick) }
        }
        ListSize.LARGE -> LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(12.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            items(items, key = { it.id }) { media -> LargeCard(media, onItemClick) }
        }
    }
}

@Composable
private fun SmallRow(media: MediaItem, onClick: (MediaItem) -> Unit) {
    val sub = remember(media.id) { "${Fmt.dayCompact(media.dateMillis)} · ${Fmt.time(media.dateMillis)}" }
    val size = remember(media.id) { Fmt.size(media.sizeBytes) }
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .heightIn(min = 56.dp)
            .photoRowClickable(media) { onClick(media) }
            .padding(horizontal = 16.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Box(Modifier.heroTarget(media.id)) {
            Thumb(media, 160, Modifier.size(40.dp).clip(RoundedCornerShape(6.dp)))
            SelectionMark(media.id)
        }
        Column(modifier = Modifier.weight(1f).padding(horizontal = 14.dp)) {
            Text(media.name, fontSize = 14.sp, fontWeight = FontWeight.Medium, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(sub, fontSize = 12.sp, color = Muted, maxLines = 1)
        }
        Text(size, fontSize = 12.sp, color = Muted)
    }
}

@Composable
private fun MediumRow(media: MediaItem, onClick: (MediaItem) -> Unit) {
    val date = remember(media.id) { "${Fmt.dayFull(media.dateMillis)} · ${Fmt.time(media.dateMillis)}" }
    val meta = remember(media.id) { "${Fmt.resolution(media)} · ${Fmt.size(media.sizeBytes)}" }
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .photoRowClickable(media) { onClick(media) }
            .padding(horizontal = 16.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Box(Modifier.heroTarget(media.id)) {
            Thumb(media, 240, Modifier.size(72.dp).clip(RoundedCornerShape(10.dp)))
            if (media.isVideo) {
                VideoBadge(media.durationMs, Modifier.align(Alignment.BottomEnd).padding(3.dp))
            }
            SelectionMark(media.id)
        }
        Column(modifier = Modifier.weight(1f).padding(start = 14.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(media.name, fontSize = 15.sp, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(date, fontSize = 13.sp, color = Muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(meta, fontSize = 12.sp, color = Accent, maxLines = 1)
        }
    }
}

@Composable
private fun LargeCard(media: MediaItem, onClick: (MediaItem) -> Unit) {
    val date = remember(media.id) { "${Fmt.dayFull(media.dateMillis)} · ${Fmt.time(media.dateMillis)}" }
    val meta = remember(media.id) { "${Fmt.resolution(media)} · ${Fmt.size(media.sizeBytes)}" }
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(16.dp))
            .background(Panel)
            .photoRowClickable(media) { onClick(media) }
            .padding(10.dp)
    ) {
        Box(Modifier.heroTarget(media.id)) {
            Thumb(media, 400, Modifier.size(116.dp).clip(RoundedCornerShape(12.dp)))
            if (media.isVideo) {
                VideoBadge(media.durationMs, Modifier.align(Alignment.BottomEnd).padding(4.dp), showDuration = true)
            }
            SelectionMark(media.id)
        }
        Column(
            modifier = Modifier.weight(1f).padding(start = 14.dp).fillMaxHeight(),
            verticalArrangement = Arrangement.spacedBy(4.dp, Alignment.CenterVertically)
        ) {
            Text(media.name, fontSize = 16.sp, fontWeight = FontWeight.Bold, maxLines = 2, overflow = TextOverflow.Ellipsis)
            Text(date, fontSize = 13.sp, color = Muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(meta, fontSize = 12.sp, color = Accent, maxLines = 1)
            Text(
                text = media.bucketName,
                fontSize = 12.sp,
                fontWeight = FontWeight.Medium,
                color = Color(0xFFBCD3FA),
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier
                    .clip(RoundedCornerShape(12.dp))
                    .background(Color(0xFF1F2A3D))
                    .padding(horizontal = 10.dp, vertical = 3.dp)
            )
        }
    }
}

// ==========================================
// MODO C: FEED EM PROPORÇÃO REAL (1 COLUNA)
// ==========================================

@Composable
fun AspectRatioFeedList(items: List<MediaItem>, onItemClick: (MediaItem) -> Unit) {
    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(12.dp),
        verticalArrangement = Arrangement.spacedBy(20.dp)
    ) {
        items(items, key = { it.id }) { media ->
            val ratio = media.aspectRatio.coerceIn(0.6f, 2.2f)
            val date = remember(media.id) { Fmt.dayFull(media.dateMillis) }
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(16.dp))
                    .background(Panel)
                    .photoRowClickable(media) { onItemClick(media) }
            ) {
                Box(Modifier.heroTarget(media.id)) {
                    AsyncImage(
                        model = media.uri,
                        contentDescription = media.name,
                        contentScale = ContentScale.Crop,
                        modifier = Modifier.fillMaxWidth().aspectRatio(ratio).background(Color(0xFF1E1E1E)),
                        onSuccess = { HeroBitmaps.put(media.id, it.result.drawable) }
                    )
                    if (media.isVideo) {
                        VideoBadge(media.durationMs, Modifier.align(Alignment.BottomEnd).padding(8.dp), showDuration = true)
                    }
                    SelectionMark(media.id)
                }
                Row(
                    modifier = Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 12.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = date,
                        fontSize = 15.sp,
                        fontWeight = FontWeight.Medium,
                        modifier = Modifier.weight(1f),
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    Spacer(Modifier.width(12.dp))
                    Text(media.bucketName, fontSize = 13.sp, color = Muted, maxLines = 1)
                }
            }
        }
    }
}
