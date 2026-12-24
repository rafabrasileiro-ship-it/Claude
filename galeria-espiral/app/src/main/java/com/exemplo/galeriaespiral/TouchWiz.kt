package com.exemplo.galeriaespiral

import android.provider.Settings
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items as gridItems
import androidx.compose.foundation.lazy.grid.itemsIndexed
import androidx.compose.foundation.lazy.grid.rememberLazyGridState
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowLeft
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Folder
import androidx.compose.material.icons.filled.PlayCircleOutline
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.State
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin
import androidx.compose.animation.core.withInfiniteAnimationFrameMillis
import androidx.compose.runtime.mutableFloatStateOf

// ==========================================
// ESTILO TOUCHWIZ (Samsung, Android 4.1.2 Jelly Bean)
//
// Reproduz a Galeria do Galaxy S3 vista nas capturas de tela do vídeo:
//  - barra de ações azul com ícone do app, título como menu suspenso ("Albums ▾"), câmera e botão de layout;
//  - álbuns em grade de 3 colunas sobre fundo preto, capa com moldura branca fina, ícone de pasta no
//    canto e rótulo "Nome(n)";
//  - efeito 3D: a grade entra como um "muro" em perspectiva (fileiras do fundo menores) e, ao rolar,
//    as capas das laterais se inclinam como num carrossel;
//  - dentro do álbum: grade de 3 colunas com moldura branca, vídeos com play em círculo, apresentação de
//    slides e barra lateral de pastas (capas com rótulo) que se recolhe.
//
// Medido com a matriz real da camada (RenderNode): rotationX positivo afasta a borda de CIMA;
// rotationY positivo afasta a borda DIREITA.
// ==========================================

enum class GalleryStyle { MODERN, TOUCHWIZ }

/** Entradas do menu suspenso do título (o "spinner" do Jelly Bean). */
enum class TwSection(val label: String) {
    ALBUMS("Álbuns"),
    PHOTOS("Fotos"),
    LIST("Lista"),
    FEED("Feed"),
    TIMELINE("Linha do tempo"),
    SPIRAL_TOP("Espiral por cima"),
    SPIRAL_TORNADO("Espiral tornado"),
    BOARD("Tabuleiro"),
    GLOBE("Globo"),
    TRASH("Lixeira")
}

private val TwBlueTop = Color(0xFF3076B3)
private val TwBlueBottom = Color(0xFF1B5089)
private val TwBlueEdge = Color(0xFF0C3866)
private val TwMenuBg = Color(0xFF2B2B2B)

/** Falso quando o usuário desativou as animações do Android: os efeitos 3D ficam estáticos. */
@Composable
fun rememberMotionEnabled(): Boolean {
    val context = LocalContext.current
    return remember {
        Settings.Global.getFloat(context.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) > 0f
    }
}

/**
 * Fase do "flutuar" das espirais: de 0 a 2π, em laço de 7 s. Com [paused] ela congela onde está (o visualizador
 * cobre a tela) e depois continua do mesmo ponto, para a transição achar a foto onde a deixou.
 */
@Composable
internal fun rememberFloatPhase(enabled: Boolean, paused: Boolean): State<Float> {
    val phase = remember { mutableFloatStateOf(0f) }
    LaunchedEffect(enabled, paused) {
        if (!enabled || paused) return@LaunchedEffect
        val turn = (2 * PI).toFloat()
        var last = -1L
        while (true) {
            withInfiniteAnimationFrameMillis { now ->
                if (last >= 0L) phase.floatValue = (phase.floatValue + (now - last) * turn / 7000f) % turn
                last = now
            }
        }
    }
    return phase
}

// ---------- barra de ações ----------

@Composable
private fun TwAppIcon(modifier: Modifier = Modifier) {
    Canvas(modifier) {
        val corner = size.minDimension * 0.18f
        drawRoundRect(
            brush = Brush.linearGradient(listOf(Color(0xFFF2E52B), Color(0xFF8FC23A))),
            cornerRadius = CornerRadius(corner, corner)
        )
        val petal = size.minDimension * 0.095f
        val ring = size.minDimension * 0.19f
        for (k in 0 until 8) {
            val a = k * (PI / 4).toFloat()
            drawCircle(Color.White.copy(alpha = 0.92f), petal, Offset(center.x + cos(a) * ring, center.y + sin(a) * ring))
        }
        drawCircle(Color(0xFFF6A800), size.minDimension * 0.11f, center)
    }
}

@Composable
private fun TwSpinnerTriangle(modifier: Modifier = Modifier) {
    Canvas(modifier) {
        val path = Path().apply {
            moveTo(size.width, 0f)
            lineTo(size.width, size.height)
            lineTo(0f, size.height)
            close()
        }
        drawPath(path, Color.White.copy(alpha = 0.85f))
    }
}

@Composable
fun TwActionBar(
    title: String,
    showBack: Boolean,
    onBack: () -> Unit,
    current: TwSection?,
    onSection: (TwSection) -> Unit,
    onSwitchStyle: () -> Unit,
    sections: List<TwSection> = TwSection.entries,
    actions: @Composable RowScope.() -> Unit
) {
    var menuOpen by remember { mutableStateOf(false) }

    Row(
        modifier = Modifier
            .fillMaxWidth()
            .background(Brush.verticalGradient(listOf(TwBlueTop, TwBlueBottom)))
            .stableStatusBarsPadding()
            .height(56.dp)
            .drawBehind {
                drawLine(TwBlueEdge, Offset(0f, size.height), Offset(size.width, size.height), 2.dp.toPx())
            },
        verticalAlignment = Alignment.CenterVertically
    ) {
        if (showBack) {
            IconButton(onClick = onBack, modifier = Modifier.size(40.dp)) {
                Icon(Icons.AutoMirrored.Filled.KeyboardArrowLeft, contentDescription = "Voltar", tint = Color.White)
            }
        } else {
            Spacer(Modifier.width(10.dp))
        }
        TwAppIcon(Modifier.size(32.dp))
        Spacer(Modifier.width(8.dp))

        Box(
            modifier = Modifier
                .weight(1f)
                .fillMaxHeight()
                .then(if (current != null) Modifier.clickable { menuOpen = true } else Modifier),
            contentAlignment = Alignment.CenterStart
        ) {
            Box {
                Text(
                    text = title,
                    fontSize = 17.sp,
                    fontWeight = FontWeight.Bold,
                    color = Color.White,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.padding(start = 4.dp, end = 18.dp)
                )
                if (current != null) {
                    TwSpinnerTriangle(Modifier.align(Alignment.BottomEnd).padding(bottom = 1.dp).size(8.dp))
                }
            }
            DropdownMenu(
                expanded = menuOpen,
                onDismissRequest = { menuOpen = false },
                modifier = Modifier.width(232.dp).background(TwMenuBg)
            ) {
                sections.forEach { section ->
                    DropdownMenuItem(
                        text = {
                            Text(
                                text = section.label,
                                fontSize = 16.sp,
                                fontWeight = if (section == current) FontWeight.Bold else FontWeight.Normal,
                                color = Color.White
                            )
                        },
                        trailingIcon = {
                            if (section == current) Icon(Icons.Default.Check, contentDescription = "Selecionado", tint = Color(0xFF33B5E5))
                        },
                        onClick = {
                            menuOpen = false
                            onSection(section)
                        }
                    )
                }
                HorizontalDivider(color = Color(0xFF444444))
                DropdownMenuItem(
                    text = { Text("Visual moderno", fontSize = 15.sp, color = Color(0xFFB4B8BF)) },
                    onClick = {
                        menuOpen = false
                        onSwitchStyle()
                    }
                )
            }
        }
        actions()
    }
}

// ---------- efeito 3D: "muro" em perspectiva ----------

/** Plano inclinado para trás: as fileiras do fundo ficam menores, como na entrada da Galeria do S3. */
fun Modifier.twWall(enter: State<Float>): Modifier = graphicsLayer {
    val p = enter.value
    if (p < 1f) {
        rotationX = 58f * (1f - p)            // positivo afasta a borda de cima
        val s = 0.8f + 0.2f * p
        scaleX = s
        scaleY = s
        alpha = 0.2f + 0.8f * p
        cameraDistance = 8f
        transformOrigin = TransformOrigin(0.5f, 1f)   // pivô na borda de baixo
    }
}

// ---------- álbuns ----------

@Composable
fun TwAlbumsScreen(albums: List<AlbumItem>, tilt3d: Boolean, onAlbumClick: (AlbumItem) -> Unit) {
    val motion = rememberMotionEnabled() && tilt3d
    val gridState = rememberLazyGridState()
    var shown by remember { mutableStateOf(!motion) }
    LaunchedEffect(Unit) { shown = true }
    val enter = animateFloatAsState(
        targetValue = if (shown) 1f else 0f,
        animationSpec = tween(durationMillis = if (motion) 750 else 0, easing = FastOutSlowInEasing),
        label = "entradaDoMuro"
    )
    // As capas das laterais se inclinam enquanto a lista rola e relaxam quando para.
    val lean = animateFloatAsState(
        targetValue = if (motion && gridState.isScrollInProgress) 1f else 0f,
        animationSpec = spring(dampingRatio = 0.55f, stiffness = Spring.StiffnessLow),
        label = "inclinacao"
    )

    LazyVerticalGrid(
        columns = GridCells.Fixed(3),
        state = gridState,
        modifier = Modifier.fillMaxSize().twWall(enter),
        contentPadding = PaddingValues(start = 20.dp, end = 20.dp, top = 40.dp, bottom = 40.dp),
        horizontalArrangement = Arrangement.spacedBy(16.dp),
        // Poucos álbuns ficam centralizados na vertical, como na Galeria do S3.
        verticalArrangement = Arrangement.spacedBy(20.dp, Alignment.CenterVertically)
    ) {
        itemsIndexed(albums, key = { _, album -> album.name }) { index, album ->
            val colOffset = (index % 3) - 1          // -1, 0, +1
            Column(
                modifier = Modifier
                    .graphicsLayer {
                        // Carrossel convexo: as bordas de fora recuam (direita: positivo, esquerda: negativo).
                        rotationY = colOffset * (30f * lean.value + 55f * (1f - enter.value))
                        cameraDistance = 12f
                    }
                    .clickable { onAlbumClick(album) }
            ) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .aspectRatio(1.2f)
                        .border(1.5.dp, Color.White)
                ) {
                    Thumb(album.items.first(), 360, Modifier.fillMaxSize(), album.name)
                    Icon(
                        imageVector = Icons.Default.Folder,
                        contentDescription = null,
                        tint = Color.White,
                        modifier = Modifier.align(Alignment.BottomStart).padding(4.dp).size(14.dp)
                    )
                }
                Text(
                    text = "${album.name}(${album.count})",
                    fontSize = 10.sp,
                    fontWeight = FontWeight.Medium,
                    color = Color.White,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.padding(top = 3.dp)
                )
            }
        }
    }
}

// ---------- fotos de um álbum, com a barra lateral de pastas ----------

@Composable
fun TwPhotoGrid(
    items: List<MediaItem>,
    allItems: List<MediaItem>,
    albums: List<AlbumItem>,
    selectedAlbumName: String?,
    columns: Int,
    onColumnsChange: (Int) -> Unit,
    onItemClick: (MediaItem) -> Unit,
    panelOpen: Boolean,
    onAlbumSelected: (String?) -> Unit
) {
    val motion = rememberMotionEnabled()
    var shown by remember(selectedAlbumName) { mutableStateOf(!motion) }
    LaunchedEffect(selectedAlbumName) { shown = true }
    val enter = animateFloatAsState(
        targetValue = if (shown) 1f else 0f,
        animationSpec = tween(durationMillis = if (motion) 650 else 0, easing = FastOutSlowInEasing),
        label = "entradaDoMuro"
    )
    val columnsState = rememberUpdatedState(columns)
    val changeState = rememberUpdatedState(onColumnsChange)
    val thumbPx = if (columns <= 2) 540 else 360

    Row(modifier = Modifier.fillMaxSize()) {
        AnimatedVisibility(
            visible = panelOpen,
            enter = slideInHorizontally { -it } + fadeIn(),
            exit = slideOutHorizontally { -it } + fadeOut()
        ) {
            TwAlbumPanel(
                allItems = allItems,
                albums = albums,
                selectedAlbumName = selectedAlbumName,
                onSelect = onAlbumSelected
            )
        }
        LazyVerticalGrid(
            columns = GridCells.Fixed(columns),
            modifier = Modifier
                .weight(1f)
                .fillMaxHeight()
                .pinchToChangeColumns(columnsState, changeState)
                .twWall(enter),
            contentPadding = PaddingValues(3.dp),
            horizontalArrangement = Arrangement.spacedBy(3.dp),
            verticalArrangement = Arrangement.spacedBy(3.dp)
        ) {
            gridItems(items, key = { it.id }, contentType = { "foto" }) { media ->
                Box(
                    modifier = Modifier
                        .aspectRatio(1.1f)
                        .border(1.dp, Color.White.copy(alpha = 0.92f))
                        .photoClickable(media) { onItemClick(media) }
                ) {
                    Thumb(media, thumbPx, Modifier.fillMaxSize())
                    if (media.isVideo) {
                        Icon(
                            imageVector = Icons.Default.PlayCircleOutline,
                            contentDescription = "Vídeo",
                            tint = Color.White,
                            modifier = Modifier.align(Alignment.Center).size(40.dp)
                        )
                    }
                    SelectionMark(media.id)
                }
            }
        }
    }
}

@Composable
private fun TwAlbumPanel(
    allItems: List<MediaItem>,
    albums: List<AlbumItem>,
    selectedAlbumName: String?,
    onSelect: (String?) -> Unit
) {
    LazyColumn(
        modifier = Modifier
            .width(88.dp)
            .fillMaxHeight()
            .background(Brush.verticalGradient(listOf(Color(0xFF232B35), Color(0xFF151A20)))),
        contentPadding = PaddingValues(vertical = 10.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        if (allItems.isNotEmpty()) {
            item(key = "todas") {
                TwPanelEntry("Todas", allItems.size, allItems.first(), selectedAlbumName == null) { onSelect(null) }
            }
        }
        items(albums, key = { it.name }) { album ->
            TwPanelEntry(album.name, album.count, album.items.first(), album.name == selectedAlbumName) {
                onSelect(album.name)
            }
        }
    }
}

@Composable
private fun TwPanelEntry(name: String, count: Int, cover: MediaItem, selected: Boolean, onClick: () -> Unit) {
    val countText = if (count == 1) "1 item" else "$count itens"
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(onClick = onClick)
            .semantics(mergeDescendants = true) {
                contentDescription = "Álbum $name, $countText" + if (selected) ", selecionado" else ""
            }
    ) {
        Column(
            modifier = Modifier.fillMaxWidth().padding(horizontal = 10.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Box(Modifier.size(width = 62.dp, height = 50.dp).border(if (selected) 2.dp else 1.dp, Color.White)) {
                Thumb(cover, 200, Modifier.fillMaxSize(), null)
            }
            Text(
                text = "$name($count)",
                fontSize = 9.sp,
                color = Color.White,
                textAlign = TextAlign.Center,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.padding(top = 3.dp)
            )
        }
        if (selected) {
            // Setinha na borda direita apontando para o álbum aberto.
            Canvas(Modifier.align(Alignment.CenterEnd).size(width = 6.dp, height = 12.dp)) {
                val tri = Path().apply {
                    moveTo(size.width, 0f)
                    lineTo(0f, size.height / 2f)
                    lineTo(size.width, size.height)
                    close()
                }
                drawPath(tri, Color.Black)
            }
        }
    }
}
