package com.exemplo.galeriaespiral

import android.content.Context
import android.net.Uri
import android.view.View
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.media3.common.AudioAttributes
import androidx.media3.common.Player
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.ui.PlayerView

// ==========================================
// VÍDEO DENTRO DO APP (ExoPlayer)
//
// Toca no próprio visualizador, com os controles padrão (tocar/pausar e barra de tempo), pausa quando o app sai
// da frente e libera o decodificador ao trocar de foto.
// ==========================================

/** Como o reprodutor é criado; os testes podem trocar. */
internal object VideoPlayers {
    var create: (Context) -> Player = { context ->
        ExoPlayer.Builder(context)
            .setAudioAttributes(AudioAttributes.DEFAULT, /* handleAudioFocus = */ true)   // pausa em ligações etc.
            .setHandleAudioBecomingNoisy(true)                                           // fone desconectado
            .build()
    }
}

@Composable
internal fun VideoPlayer(
    uri: Uri,
    onControlsVisible: (Boolean) -> Unit,
    modifier: Modifier = Modifier
) {
    val context = LocalContext.current
    val controlsVisible by rememberUpdatedState(onControlsVisible)
    val player = remember(uri) {
        VideoPlayers.create(context).apply {
            setMediaItem(androidx.media3.common.MediaItem.fromUri(uri))
            prepare()
            playWhenReady = true
        }
    }
    DisposableEffect(player) { onDispose { player.release() } }
    LifecycleEventEffect(Lifecycle.Event.ON_PAUSE) { player.pause() }

    AndroidView(
        factory = { ctx ->
            PlayerView(ctx).apply {
                setShowNextButton(false)
                setShowPreviousButton(false)
                keepScreenOn = true
                setControllerVisibilityListener(
                    PlayerView.ControllerVisibilityListener { visibility -> controlsVisible(visibility == View.VISIBLE) }
                )
            }
        },
        update = { view -> view.player = player },
        onRelease = { view -> view.player = null },
        modifier = modifier
    )
}
