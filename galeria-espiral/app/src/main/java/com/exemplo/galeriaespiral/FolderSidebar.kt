package com.exemplo.galeriaespiral

import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowLeft
import androidx.compose.material.icons.filled.Menu
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

// ==========================================
// GRADE COM BARRA LATERAL RETRÁTIL DE PASTAS
//
// Recolhida: trilho estreito só com as capas das pastas.
// Expandida: painel com capa, nome e quantidade, por cima da grade.
// Tocar numa pasta troca o conteúdo da grade na hora e recolhe a barra,
// sem precisar voltar ao menu principal.
// ==========================================

private val RailWidth = 56.dp
private val PanelWidth = 204.dp

@Composable
fun GridWithFolderSidebar(
    items: List<MediaItem>,
    allItems: List<MediaItem>,
    albums: List<AlbumItem>,
    selectedAlbumName: String?,
    columns: Int,
    onColumnsChange: (Int) -> Unit,
    onItemClick: (MediaItem) -> Unit,
    expanded: Boolean,
    onExpandedChange: (Boolean) -> Unit,
    onAlbumSelected: (String?) -> Unit
) {
    Box(modifier = Modifier.fillMaxSize()) {
        // A grade fica ao lado do trilho; a barra expandida abre por cima dela.
        Box(modifier = Modifier.fillMaxSize().padding(start = RailWidth)) {
            PinchablePhotoGrid(
                items = items,
                columns = columns,
                onColumnsChange = onColumnsChange,
                onItemClick = onItemClick
            )
        }

        if (expanded) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(Color.Black.copy(alpha = 0.5f))
                    .clickable(
                        interactionSource = remember { MutableInteractionSource() },
                        indication = null
                    ) { onExpandedChange(false) }
                    .semantics { contentDescription = "Fechar barra de pastas" }
            )
        }

        FolderSidebar(
            allItems = allItems,
            albums = albums,
            selectedAlbumName = selectedAlbumName,
            expanded = expanded,
            onToggle = { onExpandedChange(!expanded) },
            onSelect = { name ->
                onAlbumSelected(name)
                onExpandedChange(false)
            },
            modifier = Modifier.align(Alignment.CenterStart)
        )
    }
}

@Composable
fun FolderSidebar(
    allItems: List<MediaItem>,
    albums: List<AlbumItem>,
    selectedAlbumName: String?,
    expanded: Boolean,
    onToggle: () -> Unit,
    onSelect: (String?) -> Unit,
    modifier: Modifier = Modifier
) {
    val width by animateDpAsState(
        targetValue = if (expanded) PanelWidth else RailWidth,
        animationSpec = tween(durationMillis = 220),
        label = "larguraDaBarra"
    )

    Column(
        modifier = modifier
            .fillMaxHeight()
            .width(width)
            .shadow(if (expanded) 12.dp else 0.dp)
            .background(Color(0xFF111215))
    ) {
        IconButton(
            onClick = onToggle,
            modifier = Modifier
                .padding(4.dp)
                .semantics { contentDescription = if (expanded) "Recolher pastas" else "Expandir pastas" }
        ) {
            Icon(
                imageVector = if (expanded) Icons.AutoMirrored.Filled.KeyboardArrowLeft else Icons.Default.Menu,
                contentDescription = null,
                tint = Color.White
            )
        }

        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(bottom = 12.dp)
        ) {
            if (allItems.isNotEmpty()) {
                item(key = "todas") {
                    FolderRow(
                        name = "Todas as fotos",
                        count = allItems.size,
                        cover = allItems.first(),
                        selected = selectedAlbumName == null,
                        expanded = expanded,
                        onClick = { onSelect(null) }
                    )
                }
            }
            items(albums, key = { it.name }) { album ->
                FolderRow(
                    name = album.name,
                    count = album.count,
                    cover = album.items.first(),
                    selected = album.name == selectedAlbumName,
                    expanded = expanded,
                    onClick = { onSelect(album.name) }
                )
            }
        }
    }
}

@Composable
private fun FolderRow(
    name: String,
    count: Int,
    cover: MediaItem,
    selected: Boolean,
    expanded: Boolean,
    onClick: () -> Unit
) {
    val shape = RoundedCornerShape(10.dp)
    val countText = if (count == 1) "1 item" else "$count itens"
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .height(56.dp)
            .background(if (selected) MaterialTheme.colorScheme.secondaryContainer.copy(alpha = 0.55f) else Color.Transparent)
            .clickable(onClick = onClick)
            .padding(horizontal = 8.dp)
            .semantics(mergeDescendants = true) {
                contentDescription = "Pasta $name, $countText" + if (selected) ", selecionada" else ""
            },
        verticalAlignment = Alignment.CenterVertically
    ) {
        Thumb(
            media = cover,
            sizePx = 120,
            modifier = Modifier
                .size(40.dp)
                .clip(shape)
                .border(if (selected) 2.dp else 0.dp, if (selected) Accent else Color.Transparent, shape),
            contentDescription = null
        )
        if (expanded) {
            Column(modifier = Modifier.padding(start = 12.dp)) {
                Text(
                    text = name,
                    fontSize = 14.sp,
                    fontWeight = FontWeight.Medium,
                    color = Color.White,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                Text(text = countText, fontSize = 12.sp, color = Muted, maxLines = 1)
            }
        }
    }
}
