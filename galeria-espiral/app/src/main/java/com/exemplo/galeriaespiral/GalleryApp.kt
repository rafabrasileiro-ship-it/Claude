package com.exemplo.galeriaespiral

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.Settings
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.ViewList
import androidx.compose.material.icons.filled.ArrowDropDown
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Cyclone
import androidx.compose.material.icons.filled.Folder
import androidx.compose.material.icons.filled.Timeline
import androidx.compose.material.icons.filled.Tornado
import androidx.compose.material.icons.filled.GridView
import androidx.compose.material.icons.filled.Layers
import androidx.compose.material.icons.filled.PhotoCamera
import androidx.compose.material.icons.filled.PhotoLibrary
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.PhotoSizeSelectLarge
import androidx.compose.material.icons.filled.PhotoSizeSelectSmall
import androidx.compose.material.icons.filled.ViewAgenda
import androidx.compose.material.icons.filled.ViewComfy
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Slider
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import kotlin.math.roundToInt

// ==========================================
// TELA PRINCIPAL
// ==========================================

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun GalleryApp() {
    val context = LocalContext.current

    var hasPermission by remember { mutableStateOf(checkMediaPermission(context)) }
    var mediaList by remember { mutableStateOf<List<MediaItem>>(emptyList()) }
    var loaded by remember { mutableStateOf(false) }
    var reloadTick by remember { mutableIntStateOf(0) }

    val prefs = remember { context.getSharedPreferences("galeria", Context.MODE_PRIVATE) }
    var favorites by remember {
        mutableStateOf(
            (prefs.getStringSet("favorites", emptySet()) ?: emptySet())
                .mapNotNull { it.toLongOrNull() }.toSet()
        )
    }
    val toggleFavorite: (Long) -> Unit = { id ->
        favorites = if (id in favorites) favorites - id else favorites + id
        prefs.edit().putStringSet("favorites", favorites.map { it.toString() }.toSet()).apply()
    }

    // Estilo visual: TouchWiz (Jelly Bean) por padrão; dá para voltar ao visual moderno pelo menu.
    var style by remember {
        mutableStateOf(
            runCatching { GalleryStyle.valueOf(prefs.getString("style", GalleryStyle.TOUCHWIZ.name) ?: "") }
                .getOrDefault(GalleryStyle.TOUCHWIZ)
        )
    }
    val changeStyle: (GalleryStyle) -> Unit = { newStyle ->
        style = newStyle
        prefs.edit().putString("style", newStyle.name).apply()
    }

    val permissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { hasPermission = checkMediaPermission(context) }

    LaunchedEffect(Unit) {
        if (!hasPermission) permissionLauncher.launch(mediaPermissions())
    }
    // Recarrega ao voltar para o app (fotos novas, edições, mudança de permissão).
    LifecycleEventEffect(Lifecycle.Event.ON_START) {
        hasPermission = checkMediaPermission(context)
        reloadTick++
    }
    LaunchedEffect(hasPermission, reloadTick) {
        if (hasPermission) {
            mediaList = loadDeviceMedia(context)
            loaded = true
        }
    }

    GalleryScreen(
        hasPermission = hasPermission,
        loaded = loaded,
        mediaList = mediaList,
        favorites = favorites,
        onToggleFavorite = toggleFavorite,
        onRequestPermission = { permissionLauncher.launch(mediaPermissions()) },
        style = style,
        onStyleChange = changeStyle
    )
}

/** Toda a interface, sem acesso ao sistema: recebe os dados prontos (facilita testar a tela). */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun GalleryScreen(
    hasPermission: Boolean,
    loaded: Boolean,
    mediaList: List<MediaItem>,
    favorites: Set<Long>,
    onToggleFavorite: (Long) -> Unit,
    onRequestPermission: () -> Unit,
    initialTab: MainTab = MainTab.PHOTOS,
    initialMode: ViewMode = DefaultViewMode,   // o app abre no espiral tornado
    initialColumns: Int = 3,
    initialListSize: ListSize = ListSize.MEDIUM,
    initialAlbumLevel: Int = 1, // 0 = pequena, 1 = média, 2 = grande
    initialAlbumName: String? = null,
    initialViewerId: Long? = null,
    initialSidebarExpanded: Boolean = false,
    style: GalleryStyle = GalleryStyle.MODERN,
    onStyleChange: (GalleryStyle) -> Unit = {},
    initialAlbumPanel: Boolean = false,
    initialSlideshow: Boolean = false
) {
    val context = LocalContext.current
    val tw = style == GalleryStyle.TOUCHWIZ
    var selectedTab by rememberSaveable { mutableStateOf(initialTab) }
    var viewMode by rememberSaveable { mutableStateOf(initialMode) }
    var gridColumns by rememberSaveable { mutableIntStateOf(initialColumns) }
    var listSize by rememberSaveable { mutableStateOf(initialListSize) }
    var albumLevel by rememberSaveable { mutableIntStateOf(initialAlbumLevel) }
    var selectedAlbumName by rememberSaveable { mutableStateOf(initialAlbumName) }
    var viewerId by rememberSaveable { mutableStateOf(initialViewerId) }
    var sidebarExpanded by rememberSaveable { mutableStateOf(initialSidebarExpanded) }
    var albumPanelOpen by rememberSaveable { mutableStateOf(initialAlbumPanel) }
    var tilt3d by rememberSaveable { mutableStateOf(true) }
    var slideshow by rememberSaveable { mutableStateOf(initialSlideshow) }

    val albums = remember(mediaList) {
        mediaList.groupBy { it.bucketName }
            .map { (name, items) ->
                AlbumItem(name = name, coverUri = items.first().uri, count = items.size, items = items)
            }
            .sortedWith(compareByDescending<AlbumItem> { it.count }.thenBy { it.name })
    }
    val selectedAlbum = albums.firstOrNull { it.name == selectedAlbumName }
    val inAlbum = selectedAlbum != null
    val activeItems = selectedAlbum?.items ?: mediaList
    val viewerIndex = viewerId?.let { id -> activeItems.indexOfFirst { it.id == id } } ?: -1
    val showAlbums = selectedTab == MainTab.ALBUMS && !inAlbum

    // Escolher uma pasta (pela barra lateral da grade ou pelo seletor das espirais).
    // "Todas as fotos" volta para a aba de fotos, mesmo se o álbum foi aberto pela aba de álbuns.
    val selectAlbum: (String?) -> Unit = { name ->
        selectedAlbumName = name
        if (name == null) selectedTab = MainTab.PHOTOS
    }

    BackHandler(enabled = sidebarExpanded && viewerIndex < 0) { sidebarExpanded = false }
    BackHandler(enabled = inAlbum && viewerIndex < 0 && !sidebarExpanded) { selectedAlbumName = null }

    Box(modifier = Modifier.fillMaxSize()) {
        Scaffold(
            containerColor = Color.Black,
            topBar = {
                if (tw) {
                    val section = if (showAlbums) TwSection.ALBUMS else when (viewMode) {
                        ViewMode.GRID -> TwSection.PHOTOS
                        ViewMode.LIST -> TwSection.LIST
                        ViewMode.FEED -> TwSection.FEED
                        ViewMode.TIMELINE -> TwSection.TIMELINE
                        ViewMode.SPIRAL_TOP -> TwSection.SPIRAL_TOP
                        ViewMode.SPIRAL_TORNADO -> TwSection.SPIRAL_TORNADO
                        ViewMode.BOARD -> TwSection.BOARD
                    }
                    TwActionBar(
                        title = if (selectedAlbum != null) "${selectedAlbum.name} (${selectedAlbum.count})" else section.label,
                        showBack = inAlbum,
                        onBack = { selectedAlbumName = null },
                        current = if (inAlbum) null else section,
                        onSection = { picked ->
                            when (picked) {
                                TwSection.ALBUMS -> { selectedTab = MainTab.ALBUMS; selectedAlbumName = null }
                                TwSection.PHOTOS -> { selectedTab = MainTab.PHOTOS; viewMode = ViewMode.GRID }
                                TwSection.LIST -> { selectedTab = MainTab.PHOTOS; viewMode = ViewMode.LIST }
                                TwSection.FEED -> { selectedTab = MainTab.PHOTOS; viewMode = ViewMode.FEED }
                                TwSection.TIMELINE -> { selectedTab = MainTab.PHOTOS; viewMode = ViewMode.TIMELINE }
                                TwSection.SPIRAL_TOP -> { selectedTab = MainTab.PHOTOS; viewMode = ViewMode.SPIRAL_TOP }
                                TwSection.SPIRAL_TORNADO -> { selectedTab = MainTab.PHOTOS; viewMode = ViewMode.SPIRAL_TORNADO }
                                TwSection.BOARD -> { selectedTab = MainTab.PHOTOS; viewMode = ViewMode.BOARD }
                            }
                        },
                        onSwitchStyle = { onStyleChange(GalleryStyle.MODERN) }
                    ) {
                        if (hasPermission) {
                            IconButton(onClick = { openCamera(context) }) {
                                Icon(Icons.Default.PhotoCamera, contentDescription = "Abrir câmera", tint = Color.White)
                            }
                            if (showAlbums) {
                                // Liga/desliga o efeito 3D dos álbuns (muro em perspectiva e inclinação ao rolar).
                                IconButton(onClick = { tilt3d = !tilt3d }) {
                                    Icon(
                                        imageVector = if (tilt3d) Icons.Default.GridView else Icons.Default.Layers,
                                        contentDescription = if (tilt3d) "Desativar efeito 3D" else "Ativar efeito 3D",
                                        tint = Color.White
                                    )
                                }
                            } else if (activeItems.isNotEmpty()) {
                                IconButton(onClick = {
                                    viewerId = activeItems.first().id
                                    slideshow = true
                                }) {
                                    Icon(Icons.Default.PlayArrow, contentDescription = "Apresentação de slides", tint = Color.White)
                                }
                                if (viewMode == ViewMode.GRID) {
                                    IconButton(onClick = { albumPanelOpen = !albumPanelOpen }) {
                                        Icon(
                                            imageVector = Icons.Default.Folder,
                                            contentDescription = if (albumPanelOpen) "Ocultar pastas" else "Mostrar pastas",
                                            tint = Color.White
                                        )
                                    }
                                }
                            }
                        }
                    }
                } else TopAppBar(
                    title = {
                        Text(
                            text = when {
                                selectedAlbum != null -> selectedAlbum.name
                                selectedTab == MainTab.PHOTOS -> "Galeria"
                                else -> "Álbuns"
                            },
                            fontSize = 22.sp,
                            fontWeight = FontWeight.Bold,
                            maxLines = 1
                        )
                    },
                    navigationIcon = {
                        if (inAlbum) {
                            IconButton(onClick = { selectedAlbumName = null }) {
                                Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Voltar para álbuns")
                            }
                        }
                    },
                    actions = {
                        if (hasPermission && (selectedTab == MainTab.PHOTOS || inAlbum)) {
                            ViewModeSelector(
                                currentMode = viewMode,
                                onModeSelected = { viewMode = it },
                                onSwitchStyle = { onStyleChange(GalleryStyle.TOUCHWIZ) }
                            )
                            Spacer(Modifier.width(8.dp))
                        }
                    },
                    colors = TopAppBarDefaults.topAppBarColors(
                        containerColor = BarColor,
                        titleContentColor = Color.White,
                        navigationIconContentColor = Color.White,
                        actionIconContentColor = Color.White
                    )
                )
            },
            bottomBar = {
                if (!inAlbum && !tw) {
                    NavigationBar(containerColor = Color(0xFF121212)) {
                        NavigationBarItem(
                            selected = selectedTab == MainTab.PHOTOS,
                            onClick = { selectedTab = MainTab.PHOTOS },
                            icon = { Icon(Icons.Default.PhotoLibrary, contentDescription = null) },
                            label = { Text("Fotos", fontSize = 12.sp) },
                            colors = NavigationBarItemDefaults.colors(
                                indicatorColor = MaterialTheme.colorScheme.secondaryContainer
                            )
                        )
                        NavigationBarItem(
                            selected = selectedTab == MainTab.ALBUMS,
                            onClick = { selectedTab = MainTab.ALBUMS },
                            icon = { Icon(Icons.Default.Folder, contentDescription = null) },
                            label = { Text("Álbuns", fontSize = 12.sp) },
                            colors = NavigationBarItemDefaults.colors(
                                indicatorColor = MaterialTheme.colorScheme.secondaryContainer
                            )
                        )
                    }
                }
            }
        ) { padding ->
            Column(modifier = Modifier.fillMaxSize().padding(padding)) {
                when {
                    !hasPermission -> PermissionPrompt(
                        onRequest = onRequestPermission,
                        modifier = Modifier.weight(1f).fillMaxWidth()
                    )
                    !loaded -> Box(Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.Center) {
                        CircularProgressIndicator()
                    }
                    else -> {
                        // No TouchWiz, álbuns e grade não têm sub-barra (a grade usa pinça para as colunas).
                        if (showAlbums) {
                            if (!tw) AlbumsSubBar(level = albumLevel, onLevelChange = { albumLevel = it })
                        } else if (!(tw && viewMode == ViewMode.GRID)) {
                            PhotosSubBar(
                                count = activeItems.size,
                                viewMode = viewMode,
                                columns = gridColumns,
                                onColumnsChange = { gridColumns = it },
                                listSize = listSize,
                                onListSizeChange = { listSize = it },
                                albums = albums,
                                totalCount = mediaList.size,
                                selectedAlbumName = selectedAlbum?.name,
                                onAlbumSelected = selectAlbum
                            )
                        }
                        Box(modifier = Modifier.weight(1f).fillMaxWidth()) {
                            when {
                                showAlbums && tw -> TwAlbumsScreen(
                                    albums = albums,
                                    tilt3d = tilt3d,
                                    onAlbumClick = { selectedAlbumName = it.name }
                                )
                                showAlbums -> AlbumsScreen(
                                    albums = albums,
                                    level = albumLevel,
                                    onAlbumClick = { selectedAlbumName = it.name }
                                )
                                activeItems.isEmpty() -> Text(
                                    text = "Nenhuma foto ou vídeo encontrado",
                                    color = Muted,
                                    modifier = Modifier.align(Alignment.Center)
                                )
                                else -> when (viewMode) {
                                    ViewMode.GRID -> if (tw) TwPhotoGrid(
                                        items = activeItems,
                                        allItems = mediaList,
                                        albums = albums,
                                        selectedAlbumName = selectedAlbum?.name,
                                        columns = gridColumns,
                                        onColumnsChange = { gridColumns = it },
                                        onItemClick = { viewerId = it.id },
                                        panelOpen = albumPanelOpen,
                                        onAlbumSelected = selectAlbum
                                    ) else GridWithFolderSidebar(
                                        items = activeItems,
                                        allItems = mediaList,
                                        albums = albums,
                                        selectedAlbumName = selectedAlbum?.name,
                                        columns = gridColumns,
                                        onColumnsChange = { gridColumns = it },
                                        onItemClick = { viewerId = it.id },
                                        expanded = sidebarExpanded,
                                        onExpandedChange = { sidebarExpanded = it },
                                        onAlbumSelected = selectAlbum
                                    )
                                    ViewMode.LIST -> MediaListView(
                                        items = activeItems,
                                        size = listSize,
                                        onItemClick = { viewerId = it.id }
                                    )
                                    ViewMode.FEED -> AspectRatioFeedList(
                                        items = activeItems,
                                        onItemClick = { viewerId = it.id }
                                    )
                                    ViewMode.TIMELINE -> TimelineFlowView(
                                        items = activeItems,
                                        onItemClick = { viewerId = it.id }
                                    )
                                    ViewMode.SPIRAL_TOP, ViewMode.SPIRAL_TORNADO -> {
                                        val spiralStyle = if (viewMode == ViewMode.SPIRAL_TOP) SpiralStyle.TOP else SpiralStyle.TORNADO
                                        // TouchWiz: fotos curvas enroladas como rótulo de garrafa; o visual moderno usa cartões.
                                        if (tw) HelixSpiralGallery(
                                            style = spiralStyle,
                                            items = activeItems,
                                            onItemClick = { viewerId = it.id }
                                        ) else SpiralGallery(
                                            style = spiralStyle,
                                            items = activeItems,
                                            onItemClick = { viewerId = it.id }
                                        )
                                    }
                                    ViewMode.BOARD -> BoardGallery(
                                        items = activeItems,
                                        onItemClick = { viewerId = it.id }
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }

        // Visualizador em tela cheia, por cima de tudo (inclusive das barras).
        if (viewerIndex >= 0) {
            PhotoViewer(
                items = activeItems,
                startIndex = viewerIndex,
                favorites = favorites,
                onToggleFavorite = onToggleFavorite,
                onClose = {
                    viewerId = null
                    slideshow = false
                },
                autoPlay = slideshow
            )
        }
    }
}

// ==========================================
// SELETOR DE MODO DE VISUALIZAÇÃO
// ==========================================

fun iconFor(mode: ViewMode): ImageVector = when (mode) {
    ViewMode.GRID -> Icons.Default.GridView
    ViewMode.LIST -> Icons.AutoMirrored.Filled.ViewList
    ViewMode.FEED -> Icons.Default.ViewAgenda
    ViewMode.TIMELINE -> Icons.Default.Timeline
    ViewMode.SPIRAL_TOP -> Icons.Default.Cyclone
    ViewMode.SPIRAL_TORNADO -> Icons.Default.Tornado
    ViewMode.BOARD -> Icons.Default.ViewComfy
}

@Composable
fun ViewModeSelector(
    currentMode: ViewMode,
    onModeSelected: (ViewMode) -> Unit,
    onSwitchStyle: (() -> Unit)? = null
) {
    var expanded by remember { mutableStateOf(false) }

    Box {
        FilledTonalButton(
            onClick = { expanded = true },
            contentPadding = androidx.compose.foundation.layout.PaddingValues(start = 12.dp, end = 8.dp)
        ) {
            Icon(iconFor(currentMode), contentDescription = null, modifier = Modifier.size(20.dp))
            Spacer(Modifier.width(8.dp))
            Text(currentMode.label, fontSize = 14.sp, fontWeight = FontWeight.Medium)
            Icon(Icons.Default.ArrowDropDown, contentDescription = null, modifier = Modifier.size(20.dp))
        }

        DropdownMenu(
            expanded = expanded,
            onDismissRequest = { expanded = false },
            modifier = Modifier.width(284.dp).background(Color(0xFF1F2024))
        ) {
            ViewMode.entries.forEach { mode ->
                DropdownMenuItem(
                    text = {
                        Column {
                            Text(mode.label, fontSize = 16.sp, fontWeight = FontWeight.Medium)
                            Text(mode.description, fontSize = 12.sp, color = Color(0xFFB4B8BF))
                        }
                    },
                    leadingIcon = { Icon(iconFor(mode), contentDescription = null) },
                    trailingIcon = {
                        if (mode == currentMode) {
                            Icon(Icons.Default.Check, contentDescription = "Selecionado", tint = Accent)
                        }
                    },
                    onClick = {
                        onModeSelected(mode)
                        expanded = false
                    }
                )
            }
            if (onSwitchStyle != null) {
                HorizontalDivider(color = Color(0xFF3A3D42))
                DropdownMenuItem(
                    text = { Text("Visual TouchWiz (Jelly Bean)", fontSize = 15.sp, color = Color(0xFFB4B8BF)) },
                    onClick = {
                        expanded = false
                        onSwitchStyle()
                    }
                )
            }
        }
    }
}

// ==========================================
// SUB-BARRAS (contagem + controles de tamanho)
// ==========================================

@Composable
fun PhotosSubBar(
    count: Int,
    viewMode: ViewMode,
    columns: Int,
    onColumnsChange: (Int) -> Unit,
    listSize: ListSize,
    onListSizeChange: (ListSize) -> Unit,
    albums: List<AlbumItem>,
    totalCount: Int,
    selectedAlbumName: String?,
    onAlbumSelected: (String?) -> Unit
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .background(BarColor)
            .height(52.dp)
            .padding(horizontal = 16.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        Text(
            text = if (count == 1) "1 item" else "$count itens",
            fontSize = 14.sp,
            color = Muted
        )
        when (viewMode) {
            ViewMode.GRID -> {
                val options = listOf(2, 3, 4, 5)
                SingleChoiceSegmentedButtonRow {
                    options.forEachIndexed { index, col ->
                        SegmentedButton(
                            selected = columns == col,
                            onClick = { onColumnsChange(col) },
                            shape = SegmentedButtonDefaults.itemShape(index, options.size),
                            icon = {},
                            label = { Text("$col×", fontSize = 14.sp) }
                        )
                    }
                }
            }
            ViewMode.LIST -> {
                val options = ListSize.entries
                SingleChoiceSegmentedButtonRow {
                    options.forEachIndexed { index, size ->
                        SegmentedButton(
                            selected = listSize == size,
                            onClick = { onListSizeChange(size) },
                            shape = SegmentedButtonDefaults.itemShape(index, options.size),
                            icon = {},
                            label = { Text(size.short, fontSize = 14.sp) }
                        )
                    }
                }
            }
            ViewMode.FEED -> Text("Proporção original", fontSize = 13.sp, color = Muted)
            ViewMode.TIMELINE -> Text("Mais recentes primeiro", fontSize = 13.sp, color = Muted)
            // Os dois modos de espiral e o tabuleiro podem ser vistos por álbum.
            ViewMode.SPIRAL_TOP, ViewMode.SPIRAL_TORNADO -> AlbumSelector(
                albums = albums,
                totalCount = totalCount,
                selectedName = selectedAlbumName,
                onSelected = onAlbumSelected
            )
            ViewMode.BOARD -> AlbumSelector(
                albums = albums,
                totalCount = totalCount,
                selectedName = selectedAlbumName,
                onSelected = onAlbumSelected,
                target = "do tabuleiro"
            )
        }
    }
}

/** Escolhe de qual álbum vêm as fotos da espiral ou do tabuleiro ("Todas as fotos" ou um álbum). */
@Composable
fun AlbumSelector(
    albums: List<AlbumItem>,
    totalCount: Int,
    selectedName: String?,
    onSelected: (String?) -> Unit,
    target: String = "da espiral"
) {
    var expanded by remember { mutableStateOf(false) }

    Box {
        OutlinedButton(
            onClick = { expanded = true },
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
            contentPadding = androidx.compose.foundation.layout.PaddingValues(start = 12.dp, end = 8.dp),
            modifier = Modifier.semantics { contentDescription = "Álbum $target: ${selectedName ?: "Todas as fotos"}" }
        ) {
            Icon(Icons.Default.Folder, contentDescription = null, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(8.dp))
            Text(
                text = selectedName ?: "Todas as fotos",
                fontSize = 14.sp,
                fontWeight = FontWeight.Medium,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.widthIn(max = 170.dp)
            )
            Icon(Icons.Default.ArrowDropDown, contentDescription = null, modifier = Modifier.size(20.dp))
        }

        DropdownMenu(
            expanded = expanded,
            onDismissRequest = { expanded = false },
            modifier = Modifier.width(272.dp).background(Color(0xFF1F2024))
        ) {
            DropdownMenuItem(
                text = {
                    Column {
                        Text("Todas as fotos", fontSize = 16.sp, fontWeight = FontWeight.Medium)
                        Text(if (totalCount == 1) "1 item" else "$totalCount itens", fontSize = 12.sp, color = Color(0xFFB4B8BF))
                    }
                },
                leadingIcon = { Icon(Icons.Default.PhotoLibrary, contentDescription = null) },
                trailingIcon = {
                    if (selectedName == null) Icon(Icons.Default.Check, contentDescription = "Selecionado", tint = Accent)
                },
                onClick = {
                    onSelected(null)
                    expanded = false
                }
            )
            albums.forEach { album ->
                DropdownMenuItem(
                    text = {
                        Column {
                            Text(album.name, fontSize = 16.sp, fontWeight = FontWeight.Medium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            Text(if (album.count == 1) "1 item" else "${album.count} itens", fontSize = 12.sp, color = Color(0xFFB4B8BF))
                        }
                    },
                    leadingIcon = { Icon(Icons.Default.Folder, contentDescription = null) },
                    trailingIcon = {
                        if (album.name == selectedName) Icon(Icons.Default.Check, contentDescription = "Selecionado", tint = Accent)
                    },
                    onClick = {
                        onSelected(album.name)
                        expanded = false
                    }
                )
            }
        }
    }
}

@Composable
fun AlbumsSubBar(level: Int, onLevelChange: (Int) -> Unit) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .background(BarColor)
            .height(52.dp)
            .padding(horizontal = 16.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(Icons.Default.PhotoSizeSelectSmall, contentDescription = null, tint = Muted)
        Slider(
            value = level.toFloat(),
            onValueChange = { onLevelChange(it.roundToInt().coerceIn(0, 2)) },
            valueRange = 0f..2f,
            steps = 1,
            modifier = Modifier.weight(1f).padding(horizontal = 12.dp)
        )
        Icon(Icons.Default.PhotoSizeSelectLarge, contentDescription = null, tint = Color.White)
        Text(
            text = AlbumPreviewNames[level.coerceIn(0, 2)],
            fontSize = 13.sp,
            fontWeight = FontWeight.Medium,
            color = Color(0xFFD6E3FF),
            modifier = Modifier.width(64.dp).padding(start = 8.dp)
        )
    }
}

// ==========================================
// PERMISSÃO NEGADA
// ==========================================

@Composable
fun PermissionPrompt(onRequest: () -> Unit, modifier: Modifier = Modifier) {
    val context = LocalContext.current
    Column(
        modifier = modifier.padding(24.dp),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Text("Permissão necessária para exibir suas fotos e vídeos", fontSize = 16.sp)
        Spacer(Modifier.height(16.dp))
        Button(onClick = onRequest) { Text("Conceder acesso") }
        TextButton(onClick = {
            context.startActivity(
                Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", context.packageName, null))
            )
        }) { Text("Abrir configurações do app") }
    }
}
