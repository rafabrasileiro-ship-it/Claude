package com.exemplo.galeriaespiral

import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.animate
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.gestures.detectVerticalDragGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.FavoriteBorder
import androidx.compose.material.icons.filled.Info
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.PlayCircleFilled
import androidx.compose.material.icons.filled.Share
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.input.pointer.util.VelocityTracker
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import coil.compose.AsyncImage
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

// ==========================================
// VISUALIZADOR EM TELA CHEIA
// Deslize para os lados para trocar de foto, para baixo para fechar; toque para esconder ou mostrar as barras
// (com elas escondidas, o sistema também esconde as dele). Vídeos tocam aqui mesmo.
// ==========================================

private val Danger = Color(0xFFF28B82)

private const val DISMISS_FRACTION = 0.14f       // arrastou mais que isto da altura: fecha
private const val DISMISS_VELOCITY = 1600f       // ou jogou para baixo depressa (px/s)
private const val VIDEO_CONTROLS_MILLIS = 3000L  // tocando, as barras somem depois disto

@Composable
fun PhotoViewer(
    items: List<MediaItem>,
    startIndex: Int,
    favorites: Set<Long>,
    onToggleFavorite: (Long) -> Unit,
    onClose: () -> Unit,
    autoPlay: Boolean = false,
    onCurrentChange: (Int) -> Unit = {},
    onDelete: ((MediaItem) -> Unit)? = null,
    canTrash: Boolean = false,
    /** Fechou arrastando para baixo: tamanho, deslocamento e escurecimento de onde a foto foi solta. */
    onDragDismiss: ((scale: Float, dy: Float, dim: Float) -> Unit)? = null
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val pagerState = rememberPagerState(initialPage = startIndex.coerceIn(0, items.lastIndex)) { items.size }
    var showInfo by rememberSaveable { mutableStateOf(false) }
    // Apresentação de slides: avança sozinha; tocar na tela pausa e mostra as barras.
    var playing by remember { mutableStateOf(autoPlay) }
    var chromeVisible by rememberSaveable { mutableStateOf(!autoPlay) }
    var playingVideo by remember { mutableStateOf<Long?>(null) }
    var zoomedId by remember { mutableStateOf<Long?>(null) }
    var dragY by remember { mutableFloatStateOf(0f) }
    var height by remember { mutableIntStateOf(1) }

    val video = rememberVideoSession(items.firstOrNull { it.id == playingVideo })

    val index = pagerState.currentPage.coerceIn(0, items.lastIndex)
    val current = items[index]
    val isFavorite = current.id in favorites
    val reportCurrent by rememberUpdatedState(onCurrentChange)
    LaunchedEffect(index, current.id) { reportCurrent(index) }
    // Trocar de foto encerra o vídeo que estava tocando.
    LaunchedEffect(current.id) { if (playingVideo != current.id) playingVideo = null }
    // Tocando, as barras somem sozinhas depois de um instante; no fim do vídeo, voltam.
    LaunchedEffect(video, video?.playing, video?.scrubbing, video?.touches, chromeVisible, showInfo) {
        if (video != null && video.playing && !video.scrubbing && chromeVisible && !showInfo) {
            delay(VIDEO_CONTROLS_MILLIS)
            chromeVisible = false
        }
    }
    LaunchedEffect(video, video?.ended) { if (video?.ended == true) chromeVisible = true }

    BackHandler {
        when {
            playingVideo != null -> { playingVideo = null; chromeVisible = true }
            showInfo -> showInfo = false
            else -> onClose()
        }
    }
    SystemBars(visible = chromeVisible)

    // Quanto a foto encolhe e o fundo escurece conforme é arrastada. São funções (e não valores) porque o
    // gesto em andamento precisa do número do instante em que o dedo solta.
    fun dragged() = (dragY / height).coerceIn(0f, 1f)
    fun dim() = (1f - dragged() * 2.2f).coerceIn(0f, 1f)
    fun dragScale() = 1f - dragged() * 0.45f
    val dismiss by rememberUpdatedState(onDragDismiss)
    val close by rememberUpdatedState(onClose)

    fun releaseDrag(velocityY: Float) {
        val far = dragY > height * DISMISS_FRACTION
        val flung = velocityY > DISMISS_VELOCITY && dragY > 40f
        if (far || flung) {
            dismiss?.invoke(dragScale(), dragY, dim()) ?: close()
        } else {
            scope.launch { animate(dragY, 0f) { value, _ -> dragY = value } }
        }
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .onSizeChanged { height = it.height.coerceAtLeast(1) }
            .background(Color.Black.copy(alpha = dim()))
    ) {
        HorizontalPager(
            state = pagerState,
            modifier = Modifier.fillMaxSize(),
            key = { items[it].id }
        ) { page ->
            val media = items[page]
            val isCurrent = page == pagerState.currentPage
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    // Arrastar para baixo (com a foto inteira) fecha; fora daqui, a foto segue o dedo.
                    .pointerInput(media.id) {
                        val tracker = VelocityTracker()
                        detectVerticalDragGestures(
                            onDragStart = { tracker.resetTracking() },
                            onVerticalDrag = { change, amount ->
                                if (zoomedId != media.id) {
                                    tracker.addPosition(change.uptimeMillis, change.position)
                                    dragY = (dragY + amount).coerceAtLeast(0f)
                                    change.consume()
                                }
                            },
                            onDragEnd = { releaseDrag(tracker.calculateVelocity().y) },
                            onDragCancel = { releaseDrag(0f) }
                        )
                    }
            ) {
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .graphicsLayer {
                            if (isCurrent) {
                                translationY = dragY
                                scaleX = dragScale()
                                scaleY = dragScale()
                            }
                        }
                ) {
                    if (video != null && video.mediaId == media.id) {
                        PlayingVideo(video, media, onTap = { chromeVisible = !chromeVisible })
                    } else {
                        // Zoom por pinça e toque duplo; arrastar com a foto inteira continua trocando de foto.
                        ZoomablePhoto(
                            media = media,
                            zoomEnabled = !media.isVideo,
                            onTap = {
                                if (playing) {
                                    playing = false
                                    chromeVisible = true
                                } else {
                                    chromeVisible = !chromeVisible
                                }
                            },
                            onZoomedChange = { zoomed ->
                                if (zoomed) {
                                    playing = false          // ampliar pausa a apresentação
                                    zoomedId = media.id
                                } else if (zoomedId == media.id) {
                                    zoomedId = null
                                }
                            }
                        )
                        if (media.isVideo) {
                            IconButton(
                                onClick = {
                                    playing = false
                                    playingVideo = media.id
                                },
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
            }
        }

        if (playing) {
            CinematicSlideshow(
                items = items,
                startIndex = index,
                onIndex = { i -> scope.launch { pagerState.scrollToPage(i) } },
                onTap = {
                    playing = false
                    chromeVisible = true
                }
            )
        }

        // Barra superior
        AnimatedVisibility(
            visible = chromeVisible && dragY == 0f && !playing,
            enter = fadeIn(),
            exit = fadeOut(),
            modifier = Modifier.align(Alignment.TopCenter)
        ) {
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
                        text = "${index + 1} de ${items.size} · ${Fmt.time(current.dateMillis)}",
                        fontSize = 12.sp,
                        color = Muted
                    )
                }
                IconButton(onClick = {
                    playingVideo = null
                    playing = true
                    chromeVisible = false
                }) {
                    Icon(Icons.Default.PlayArrow, contentDescription = "Iniciar apresentação", tint = Color.White)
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

        // Barra inferior: detalhes, controles do vídeo que está tocando e ações.
        AnimatedVisibility(
            visible = chromeVisible && dragY == 0f && !playing,
            enter = fadeIn(),
            exit = fadeOut(),
            modifier = Modifier.align(Alignment.BottomCenter)
        ) {
            Column(modifier = Modifier.fillMaxWidth()) {
                if (showInfo) InfoSheet(current)
                if (video != null && video.mediaId == current.id) {
                    VideoControls(video, Modifier.background(Color.Black.copy(alpha = 0.8f)))
                }
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(Color.Black.copy(alpha = 0.8f))
                        .navigationBarsPadding()
                        .padding(horizontal = 8.dp, vertical = 8.dp),
                    horizontalArrangement = Arrangement.SpaceEvenly
                ) {
                    ViewerAction(label = "Compartilhar", icon = Icons.Default.Share, modifier = Modifier.weight(1f)) {
                        shareMedia(context, current)
                    }
                    ViewerAction(
                        label = "Favoritar",
                        icon = if (isFavorite) Icons.Default.Favorite else Icons.Default.FavoriteBorder,
                        tint = if (isFavorite) Danger else Color(0xFFD0D3D8),
                        modifier = Modifier.weight(1f)
                    ) { onToggleFavorite(current.id) }
                    ViewerAction(label = "Editar", icon = Icons.Default.Edit, modifier = Modifier.weight(1f)) {
                        editMedia(context, current)
                    }
                    if (onDelete != null) {
                        ViewerAction(
                            label = if (canTrash) "Lixeira" else "Excluir",
                            icon = Icons.Default.Delete,
                            modifier = Modifier.weight(1f)
                        ) { onDelete(current) }
                    }
                }
            }
        }
    }
}

/** O vídeo tocando, por cima do quadro parado (que aparece até o primeiro quadro ficar pronto). */
@Composable
private fun PlayingVideo(video: VideoSession, media: MediaItem, onTap: () -> Unit) {
    val tap by rememberUpdatedState(onTap)
    Box(
        modifier = Modifier
            .fillMaxSize()
            .semantics {
                contentDescription = "Vídeo ${media.name}"
                onClick(label = "Mostrar ou esconder os controles") { tap(); true }
            }
            .pointerInput(Unit) { detectTapGestures { tap() } }
    ) {
        AsyncImage(
            model = media.uri,
            contentDescription = null,
            contentScale = ContentScale.Fit,
            modifier = Modifier.fillMaxSize()
        )
        VideoSurface(video, Modifier.fillMaxSize())
    }
}

/** Com as barras do app escondidas, as do sistema também somem (deslizar da borda as traz de volta). */
@Composable
private fun SystemBars(visible: Boolean) {
    val view = LocalView.current
    val window = remember(view) { view.context.findActivity()?.window } ?: return
    val controller = remember(window) { WindowCompat.getInsetsController(window, view) }
    LaunchedEffect(visible) {
        controller.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        if (visible) controller.show(WindowInsetsCompat.Type.systemBars())
        else controller.hide(WindowInsetsCompat.Type.systemBars())
    }
    DisposableEffect(controller) { onDispose { controller.show(WindowInsetsCompat.Type.systemBars()) } }
}

private fun Context.findActivity(): Activity? = when (this) {
    is Activity -> this
    is ContextWrapper -> baseContext.findActivity()
    else -> null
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
    val context = LocalContext.current
    var camera by remember(media.id) { mutableStateOf<List<Pair<String, String>>>(emptyList()) }
    LaunchedEffect(media.id) { camera = readCameraDetails(context, media) }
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
            .heightIn(max = 380.dp)
            .background(Color(0xFF1C1C1E), RoundedCornerShape(topStart = 24.dp, topEnd = 24.dp))
            .verticalScroll(rememberScrollState())
            .padding(start = 20.dp, end = 20.dp, top = 16.dp, bottom = 4.dp)
    ) {
        Text("Detalhes", fontSize = 16.sp, fontWeight = FontWeight.Bold, color = Color.White)
        (rows + camera).forEach { (label, value) ->
            Row(
                modifier = Modifier.fillMaxWidth().padding(vertical = 10.dp),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text(label, fontSize = 14.sp, color = Muted)
                Text(
                    text = value,
                    fontSize = 14.sp,
                    color = Color.White,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.padding(start = 16.dp)
                )
            }
        }
    }
}
