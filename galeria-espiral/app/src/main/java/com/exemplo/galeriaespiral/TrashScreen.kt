package com.exemplo.galeriaespiral

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.DeleteForever
import androidx.compose.material.icons.filled.RestoreFromTrash
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlin.math.ceil

// ==========================================
// LIXEIRA (Android 11+)
// ==========================================

/** "vence hoje", "1 dia", "12 dias": quanto falta para o Android apagar de vez. */
internal fun daysLeftLabel(expiresMillis: Long, now: Long = System.currentTimeMillis()): String {
    if (expiresMillis <= 0L) return ""
    val days = ceil((expiresMillis - now) / 86_400_000.0).toInt()
    return when {
        days <= 0 -> "vence hoje"
        days == 1 -> "1 dia"
        else -> "$days dias"
    }
}

@Composable
fun TrashScreen(actions: GalleryActions, version: Int, onClose: () -> Unit) {
    var items by remember { mutableStateOf<List<MediaItem>?>(null) }
    LaunchedEffect(version) { items = actions.loadTrash() }
    val selection = rememberSaveable(saver = SelectionState.Saver) { SelectionState() }
    LaunchedEffect(items) { items?.let { list -> selection.retain(list.mapTo(HashSet()) { it.id }) } }
    BackHandler { if (selection.active) selection.clear() else onClose() }

    CompositionLocalProvider(LocalSelection provides selection, LocalHero provides null) {
        Column(modifier = Modifier.fillMaxSize().background(Color.Black)) {
            Row(
                modifier = Modifier.fillMaxWidth().background(BarColor).statusBarsPadding().height(56.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                IconButton(onClick = onClose) {
                    Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Fechar lixeira", tint = Color.White)
                }
                Text(
                    text = if (selection.active) "${selection.count} de ${items?.size ?: 0}" else "Lixeira",
                    fontSize = 20.sp,
                    fontWeight = FontWeight.Bold,
                    color = Color.White,
                    modifier = Modifier.weight(1f).padding(start = 4.dp)
                )
                val list = items.orEmpty()
                if (list.isNotEmpty()) {
                    TextButton(onClick = {
                        if (selection.count == list.size) selection.clear()
                        else list.filter { it.id !in selection }.forEach { selection.toggle(it.id) }
                    }) { Text(if (selection.count == list.size) "Limpar" else "Selecionar tudo") }
                }
            }

            val list = items
            when {
                list == null -> Box(Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator()
                }
                list.isEmpty() -> Box(Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.Center) {
                    Text("A lixeira está vazia", color = Muted)
                }
                else -> {
                    Text(
                        text = "Toque para marcar. Passado o prazo, o Android apaga o item de vez.",
                        fontSize = 13.sp,
                        color = Muted,
                        modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp)
                    )
                    LazyVerticalGrid(
                        columns = GridCells.Fixed(3),
                        modifier = Modifier.weight(1f).fillMaxWidth(),
                        contentPadding = PaddingValues(2.dp),
                        horizontalArrangement = Arrangement.spacedBy(2.dp),
                        verticalArrangement = Arrangement.spacedBy(2.dp)
                    ) {
                        items(list, key = { it.id }) { media ->
                            Box(
                                modifier = Modifier
                                    .aspectRatio(1f)
                                    .photoClickable(media) { selection.toggle(media.id) }
                            ) {
                                Thumb(media, 360, Modifier.fillMaxSize())
                                Text(
                                    text = daysLeftLabel(media.expiresMillis),
                                    fontSize = 11.sp,
                                    color = Color.White,
                                    modifier = Modifier
                                        .align(Alignment.BottomStart)
                                        .padding(4.dp)
                                        .clip(RoundedCornerShape(8.dp))
                                        .background(Color.Black.copy(alpha = 0.65f))
                                        .padding(horizontal = 6.dp, vertical = 2.dp)
                                )
                                if (media.isVideo) {
                                    VideoBadge(media.durationMs, Modifier.align(Alignment.BottomEnd).padding(4.dp))
                                }
                                SelectionMark(media.id)
                            }
                        }
                    }
                }
            }

            if (selection.active) {
                val chosen = items.orEmpty().filter { it.id in selection }
                Row(
                    modifier = Modifier.fillMaxWidth().background(BarColor).navigationBarsPadding().padding(8.dp),
                    horizontalArrangement = Arrangement.SpaceEvenly
                ) {
                    TextButton(
                        onClick = { actions.restore(chosen) },
                        modifier = Modifier.semantics { contentDescription = "Restaurar selecionadas" }
                    ) {
                        Icon(Icons.Default.RestoreFromTrash, contentDescription = null)
                        Text("  Restaurar (${chosen.size})")
                    }
                    TextButton(
                        onClick = { actions.deleteForever(chosen) },
                        modifier = Modifier.semantics { contentDescription = "Excluir definitivamente" }
                    ) {
                        Icon(Icons.Default.DeleteForever, contentDescription = null, tint = Color(0xFFF28B82))
                        Text("  Apagar de vez", color = Color(0xFFF28B82))
                    }
                }
            }
        }
    }
}
