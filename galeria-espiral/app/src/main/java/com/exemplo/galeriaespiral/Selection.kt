package com.exemplo.galeriaespiral

import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.FavoriteBorder
import androidx.compose.material.icons.filled.RadioButtonUnchecked
import androidx.compose.material.icons.filled.Share
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.Saver
import androidx.compose.runtime.saveable.listSaver
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.unit.toSize
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.layout.LayoutCoordinates
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.node.Ref
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

// ==========================================
// SELEÇÃO DE VÁRIAS FOTOS
//
// Segurar o dedo numa foto (em qualquer modo, inclusive nas espirais) entra na seleção; a partir daí, o toque
// marca e desmarca. A barra de cima vira "N selecionadas" com compartilhar, favoritar e excluir.
// ==========================================

@Stable
class SelectionState(initial: Set<Long> = emptySet()) {
    var ids by mutableStateOf(initial)
        private set

    val active: Boolean get() = ids.isNotEmpty()
    val count: Int get() = ids.size

    operator fun contains(id: Long): Boolean = id in ids
    fun toggle(id: Long) { ids = if (id in ids) ids - id else ids + id }
    fun clear() { ids = emptySet() }

    /** Esquece o que não existe mais (foto excluída ou fora do álbum mostrado). */
    fun retain(existing: Set<Long>) {
        if (ids.any { it !in existing }) ids = ids.filterTo(HashSet()) { it in existing }
    }

    companion object {
        val Saver: Saver<SelectionState, Any> = listSaver(
            save = { it.ids.toList() },
            restore = { SelectionState(it.toSet()) }
        )
    }
}

val LocalSelection = staticCompositionLocalOf<SelectionState?> { null }

/** Registra este pedaço da tela como o lugar de onde a foto [id] sai (e para onde volta). */
@Composable
fun Modifier.heroTarget(id: Long): Modifier {
    val registry = LocalHero.current ?: return this
    val coords = remember { Ref<LayoutCoordinates>() }
    DisposableEffect(registry, id) {
        val anchor = HeroAnchor { asked ->
            val c = coords.value
            if (asked != id || c == null || !c.isAttached) return@HeroAnchor null
            // Posição e tamanho inteiros (boundsInRoot cortaria uma célula meio fora da tela).
            HeroShape.rect(Rect(c.positionInRoot(), c.size.toSize()))
        }
        registry.register(anchor)
        onDispose { registry.unregister(anchor) }
    }
    return this.onGloballyPositioned { coords.value = it }
}

/**
 * Toque abre; segurar marca; durante a seleção, o toque marca ou desmarca. Para linhas de lista e cartões,
 * em que a foto é só um pedaço da área tocável (use [heroTarget] na miniatura).
 */
@OptIn(ExperimentalFoundationApi::class)
@Composable
fun Modifier.photoRowClickable(media: MediaItem, onOpen: () -> Unit): Modifier {
    val selection = LocalSelection.current
    val haptic = LocalHapticFeedback.current
    return this.combinedClickable(
        onClickLabel = if (selection?.active == true) "Marcar" else "Abrir",
        onLongClickLabel = "Selecionar",
        onClick = { if (selection?.active == true) selection.toggle(media.id) else onOpen() },
        onLongClick = {
            if (selection != null) {
                haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                selection.toggle(media.id)
            }
        }
    )
}

/** Célula de grade: a própria célula é a foto (tocável e lugar de origem da transição). */
@Composable
fun Modifier.photoClickable(media: MediaItem, onOpen: () -> Unit): Modifier =
    heroTarget(media.id).photoRowClickable(media, onOpen)

/** Marca de seleção por cima de uma miniatura (só aparece durante a seleção). */
@Composable
fun BoxScope.SelectionMark(id: Long, modifier: Modifier = Modifier) {
    val selection = LocalSelection.current ?: return
    if (!selection.active) return
    val on = id in selection
    if (on) {
        Box(modifier = Modifier.matchParentSize().background(Accent.copy(alpha = 0.28f)).border(2.dp, Accent))
    }
    Icon(
        imageVector = if (on) Icons.Default.CheckCircle else Icons.Default.RadioButtonUnchecked,
        contentDescription = if (on) "Selecionada" else "Não selecionada",
        tint = if (on) Accent else Color.White.copy(alpha = 0.9f),
        modifier = modifier
            .align(Alignment.TopStart)
            .padding(3.dp)
            .size(22.dp)
            .background(Color.Black.copy(alpha = if (on) 0.55f else 0.25f), CircleShape)
    )
}

/** A barra de cima durante a seleção; no TouchWiz, no azul da barra de ações do Jelly Bean. */
@Composable
fun SelectionBar(
    tw: Boolean,
    count: Int,
    allFavorite: Boolean,
    canTrash: Boolean,
    onClose: () -> Unit,
    onShare: () -> Unit,
    onFavorite: () -> Unit,
    onDelete: () -> Unit
) {
    val background = if (tw) {
        Modifier.background(Brush.verticalGradient(listOf(Color(0xFF3076B3), Color(0xFF1B5089))))
    } else {
        Modifier.background(Color(0xFF1F2A3D))
    }
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .then(background)
            .stableStatusBarsPadding()
            .height(56.dp)
            .drawBehind {
                if (tw) drawLine(Color(0xFF0C3866), Offset(0f, size.height), Offset(size.width, size.height), 2.dp.toPx())
            },
        verticalAlignment = Alignment.CenterVertically
    ) {
        IconButton(onClick = onClose) {
            Icon(Icons.Default.Close, contentDescription = "Cancelar seleção", tint = Color.White)
        }
        Spacer(Modifier.width(4.dp))
        Text(
            text = if (count == 1) "1 selecionada" else "$count selecionadas",
            fontSize = if (tw) 17.sp else 20.sp,
            fontWeight = FontWeight.Bold,
            color = Color.White,
            modifier = Modifier.weight(1f)
        )
        IconButton(onClick = onShare) {
            Icon(Icons.Default.Share, contentDescription = "Compartilhar selecionadas", tint = Color.White)
        }
        IconButton(onClick = onFavorite) {
            Icon(
                imageVector = if (allFavorite) Icons.Default.Favorite else Icons.Default.FavoriteBorder,
                contentDescription = if (allFavorite) "Desfavoritar selecionadas" else "Favoritar selecionadas",
                tint = if (allFavorite) Color(0xFFF28B82) else Color.White
            )
        }
        IconButton(onClick = onDelete) {
            Icon(
                Icons.Default.Delete,
                contentDescription = if (canTrash) "Mover selecionadas para a lixeira" else "Excluir selecionadas",
                tint = Color.White
            )
        }
    }
}
