package com.exemplo.galeriaespiral

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ChevronRight
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

// ==========================================
// ÁLBUNS COM AJUSTE DE TAMANHO DA PRÉVIA
// level: 0 = pequena (lista), 1 = média (grade 2 colunas), 2 = grande (cartões com mosaico)
// ==========================================

private fun countLabel(count: Int) = if (count == 1) "1 item" else "$count itens"

@Composable
fun AlbumsScreen(albums: List<AlbumItem>, level: Int, onAlbumClick: (AlbumItem) -> Unit) {
    when (level) {
        0 -> LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(12.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            items(albums, key = { it.name }) { album ->
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(14.dp))
                        .background(Color(0xFF181818))
                        .clickable { onAlbumClick(album) }
                        .padding(10.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Thumb(
                        media = album.items.first(),
                        sizePx = 200,
                        modifier = Modifier.size(60.dp).clip(RoundedCornerShape(10.dp)),
                        contentDescription = album.name
                    )
                    Column(modifier = Modifier.weight(1f).padding(horizontal = 14.dp)) {
                        Text(album.name, fontSize = 16.sp, fontWeight = FontWeight.Medium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        Text(countLabel(album.count), fontSize = 13.sp, color = Muted)
                    }
                    Icon(Icons.Default.ChevronRight, contentDescription = null, tint = Muted)
                }
            }
        }

        1 -> LazyVerticalGrid(
            columns = GridCells.Fixed(2),
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(12.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            items(albums, key = { it.name }) { album ->
                Box(
                    modifier = Modifier
                        .aspectRatio(1f)
                        .clip(RoundedCornerShape(18.dp))
                        .clickable { onAlbumClick(album) }
                ) {
                    Thumb(album.items.first(), 480, Modifier.fillMaxSize(), album.name)
                    Box(
                        modifier = Modifier
                            .fillMaxSize()
                            .background(
                                Brush.verticalGradient(
                                    0.4f to Color.Transparent,
                                    1f to Color.Black.copy(alpha = 0.85f)
                                )
                            )
                    )
                    Column(modifier = Modifier.align(Alignment.BottomStart).padding(12.dp)) {
                        Text(album.name, fontSize = 16.sp, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        Text(countLabel(album.count), fontSize = 13.sp, color = Color(0xFFD5D8DC))
                    }
                }
            }
        }

        else -> LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(14.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            items(albums, key = { it.name }) { album ->
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(20.dp))
                        .background(Color(0xFF181818))
                        .clickable { onAlbumClick(album) }
                ) {
                    Row(modifier = Modifier.fillMaxWidth().height(210.dp)) {
                        Thumb(album.items.first(), 640, Modifier.weight(2f).fillMaxHeight(), album.name)
                        if (album.items.size > 1) {
                            Column(
                                modifier = Modifier.weight(1f).fillMaxHeight().padding(start = 2.dp),
                                verticalArrangement = Arrangement.spacedBy(2.dp)
                            ) {
                                album.items.drop(1).take(2).forEach { sub ->
                                    Thumb(sub, 320, Modifier.weight(1f).fillMaxWidth(), null)
                                }
                            }
                        }
                    }
                    Row(
                        modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 14.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            album.name,
                            fontSize = 19.sp,
                            fontWeight = FontWeight.Bold,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.weight(1f)
                        )
                        Spacer(Modifier.width(12.dp))
                        Text(countLabel(album.count), fontSize = 14.sp, fontWeight = FontWeight.Medium, color = Accent)
                    }
                }
            }
        }
    }
}
