package com.exemplo.galeriaespiral

import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.FavoriteBorder
import androidx.compose.material.icons.filled.Info
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.PlayCircleFilled
import androidx.compose.material.icons.filled.Share
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import kotlinx.coroutines.delay

// ==========================================
// VISUALIZADOR EM TELA CHEIA
// Deslize para os lados para trocar de foto; toque para esconder/mostrar as barras.
// ==========================================

private val Danger = Color(0xFFF28B82)

@Composable
fun PhotoViewer(
    items: List<MediaItem>,
    startIndex: Int,
    favorites: Set<Long>,
    onToggleFavorite: (Long) -> Unit,
    onClose: () -> Unit,
    autoPlay: Boolean = false
) {
    val context = LocalContext.current
    val pagerState = rememberPagerState(initialPage = startIndex.coerceIn(0, items.lastIndex)) { items.size }
    var showInfo by rememberSaveable { mutableStateOf(false) }
    // Apresentação de slides: avança sozinha a cada poucos segundos; tocar na tela pausa e mostra as barras.
    var playing by remember { mutableStateOf(autoPlay) }
    var chromeVisible by rememberSaveable { mutableStateOf(!autoPlay) }
    LaunchedEffect(playing, pagerState.currentPage) {
        if (playing && items.size > 1) {
            delay(2800)
            pagerState.animateScrollToPage((pagerState.currentPage + 1) % items.size)
        }
    }
    val current = items[pagerState.currentPage.coerceIn(0, items.lastIndex)]
    val isFavorite = current.id in favorites

    BackHandler {
        if (showInfo) showInfo = false else onClose()
    }

    Box(modifier = Modifier.fillMaxSize().background(Color.Black)) {
        HorizontalPager(
            state = pagerState,
            modifier = Modifier.fillMaxSize(),
            key = { items[it].id }
        ) { page ->
            val media = items[page]
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .clickable(
                        interactionSource = remember { MutableInteractionSource() },
                        indication = null
                    ) {
                        if (playing) {
                            playing = false
                            chromeVisible = true
                        } else {
                            chromeVisible = !chromeVisible
                        }
                    }
            ) {
                AsyncImage(
                    model = media.uri,
                    contentDescription = media.name,
                    contentScale = ContentScale.Fit,
                    modifier = Modifier.fillMaxSize()
                )
                if (media.isVideo) {
                    IconButton(
                        onClick = { playMedia(context, media) },
                        modifier = Modifier.align(Alignment.Center).size(72.dp)
                    ) {
                        Icon(
                            Icons.Default.PlayCircleFilled,
                            contentDescription = "Reproduzir vídeo",
                            tint = Color.White,
                            modifier = Modifier.size(64.dp)
                        )
                    }
                }
            }
        }

        // Barra superior
        AnimatedVisibility(visible = chromeVisible, modifier = Modifier.align(Alignment.TopCenter)) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(Brush.verticalGradient(listOf(Color.Black.copy(alpha = 0.75f), Color.Transparent)))
                    .statusBarsPadding()
                    .padding(horizontal = 4.dp, vertical = 4.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                IconButton(onClick = onClose) {
                    Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Fechar", tint = Color.White)
                }
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = Fmt.dayFull(current.dateMillis),
                        fontSize = 15.sp,
                        fontWeight = FontWeight.Medium,
                        color = Color.White,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    Text(
                        text = "${pagerState.currentPage + 1} de ${items.size} · ${Fmt.time(current.dateMillis)}",
                        fontSize = 12.sp,
                        color = Muted
                    )
                }
                IconButton(onClick = { playing = !playing }) {
                    Icon(
                        imageVector = if (playing) Icons.Default.Pause else Icons.Default.PlayArrow,
                        contentDescription = if (playing) "Pausar apresentação" else "Iniciar apresentação",
                        tint = if (playing) Accent else Color.White
                    )
                }
                IconButton(onClick = { showInfo = !showInfo }) {
                    Icon(
                        Icons.Default.Info,
                        contentDescription = "Detalhes da foto",
                        tint = if (showInfo) Accent else Color.White
                    )
                }
            }
        }

        // Barra inferior: detalhes + ações
        AnimatedVisibility(visible = chromeVisible, modifier = Modifier.align(Alignment.BottomCenter)) {
            Column(modifier = Modifier.fillMaxWidth()) {
                if (showInfo) InfoSheet(current)
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(Color.Black.copy(alpha = 0.8f))
                        .navigationBarsPadding()
                        .padding(horizontal = 8.dp, vertical = 8.dp),
                    horizontalArrangement = Arrangement.SpaceEvenly
                ) {
                    ViewerAction(
                        label = "Compartilhar",
                        icon = Icons.Default.Share,
                        modifier = Modifier.weight(1f)
                    ) { shareMedia(context, current) }
                    ViewerAction(
                        label = "Favoritar",
                        icon = if (isFavorite) Icons.Default.Favorite else Icons.Default.FavoriteBorder,
                        tint = if (isFavorite) Danger else Color(0xFFD0D3D8),
                        modifier = Modifier.weight(1f)
                    ) { onToggleFavorite(current.id) }
                    ViewerAction(
                        label = "Editar",
                        icon = Icons.Default.Edit,
                        modifier = Modifier.weight(1f)
                    ) { editMedia(context, current) }
                }
            }
        }
    }
}

@Composable
private fun ViewerAction(
    label: String,
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    modifier: Modifier = Modifier,
    tint: Color = Color(0xFFD0D3D8),
    onClick: () -> Unit
) {
    Column(
        modifier = modifier
            .clip(RoundedCornerShape(16.dp))
            .clickable(onClick = onClick)
            .padding(vertical = 8.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        Icon(icon, contentDescription = null, tint = tint)
        Text(label, fontSize = 12.sp, color = Color(0xFFD0D3D8))
    }
}

@Composable
private fun InfoSheet(media: MediaItem) {
    val rows = remember(media.id) {
        listOf(
            "Arquivo" to media.name,
            "Data" to "${Fmt.dayFull(media.dateMillis)} · ${Fmt.time(media.dateMillis)}",
            "Resolução" to Fmt.resolution(media),
            "Tamanho" to Fmt.size(media.sizeBytes),
            "Álbum" to media.bucketName
        )
    }
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .background(Color(0xFF1C1C1E), RoundedCornerShape(topStart = 24.dp, topEnd = 24.dp))
            .padding(start = 20.dp, end = 20.dp, top = 16.dp, bottom = 4.dp)
    ) {
        Text("Detalhes", fontSize = 16.sp, fontWeight = FontWeight.Bold, color = Color.White)
        rows.forEach { (label, value) ->
            Row(
                modifier = Modifier.fillMaxWidth().padding(vertical = 10.dp),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text(label, fontSize = 14.sp, color = Muted)
                Text(
                    text = value,
                    fontSize = 14.sp,
                    color = Color.White,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.padding(start = 16.dp)
                )
            }
        }
    }
}
