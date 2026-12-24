package com.exemplo.galeriaespiral

import android.content.Context
import android.view.LayoutInflater
import android.widget.FrameLayout
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.VolumeOff
import androidx.compose.material.icons.automirrored.filled.VolumeUp
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Replay
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.media3.common.AudioAttributes
import androidx.media3.common.Player
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.ui.PlayerView
import kotlinx.coroutines.delay
import kotlin.math.max

// ==========================================
// VÍDEO DENTRO DO APP (ExoPlayer)
//
// Toca no próprio visualizador, com controles do app: tocar/pausar, linha do tempo e som. A imagem deixa os
// toques passarem, então deslizar continua trocando de foto e arrastar para baixo continua fechando. Pausa
// quando o app sai da frente e libera o decodificador ao trocar de foto.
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

/** Um vídeo tocando: o reprodutor e o que os controles mostram. */
@Stable
internal class VideoSession(val mediaId: Long, val player: Player, private val listedDurationMs: Long) {
    var playing by mutableStateOf(true)
        private set
    var ended by mutableStateOf(false)
        private set
    var positionMs by mutableLongStateOf(0L)
        private set
    var durationMs by mutableLongStateOf(listedDurationMs)
        private set
    var muted by mutableStateOf(false)
        private set
    var scrubbing by mutableStateOf(false)
        private set
    /** Conta os toques nos controles: enquanto o usuário mexe, eles não somem. */
    var touches by mutableIntStateOf(0)
        private set

    fun sync() {
        ended = player.playbackState == Player.STATE_ENDED
        playing = player.playWhenReady && !ended
        if (!scrubbing) positionMs = player.currentPosition.coerceAtLeast(0L)
        val duration = player.duration
        durationMs = if (duration > 0L) duration else listedDurationMs      // "ainda não sei" é negativo
    }

    fun toggle() {
        touches++
        when {
            player.playbackState == Player.STATE_ENDED -> { player.seekTo(0L); player.play() }
            player.playWhenReady -> player.pause()
            else -> player.play()
        }
        sync()
    }

    fun toggleSound() {
        touches++
        muted = !muted
        player.volume = if (muted) 0f else 1f
    }

    /** Arrastando a linha do tempo: o quadro acompanha o dedo. */
    fun scrub(toMs: Long) {
        scrubbing = true
        positionMs = toMs
        player.seekTo(toMs)
    }

    fun endScrub() {
        scrubbing = false
        touches++
        sync()
    }

    fun pause() {
        player.pause()
        sync()
    }
}

/** A sessão do vídeo [media] (null = nenhum tocando). O reprodutor é liberado quando ela muda ou some. */
@Composable
internal fun rememberVideoSession(media: MediaItem?): VideoSession? {
    if (media == null) return null
    val context = LocalContext.current
    val session = remember(media.id, media.uri) {
        val player = VideoPlayers.create(context).apply {
            setMediaItem(androidx.media3.common.MediaItem.fromUri(media.uri))
            prepare()
            playWhenReady = true
        }
        VideoSession(media.id, player, media.durationMs)
    }
    DisposableEffect(session) {
        val listener = object : Player.Listener {
            override fun onEvents(player: Player, events: Player.Events) = session.sync()
        }
        session.player.addListener(listener)
        onDispose {
            session.player.removeListener(listener)
            session.player.release()
        }
    }
    LifecycleEventEffect(Lifecycle.Event.ON_PAUSE) { session.pause() }
    // A posição anda sozinha: acompanha enquanto toca.
    LaunchedEffect(session, session.playing) {
        while (session.playing) {
            session.sync()
            delay(250)
        }
    }
    return session
}

/** Só a imagem do vídeo. */
@Composable
internal fun VideoSurface(session: VideoSession, modifier: Modifier = Modifier) {
    AndroidView(
        factory = { context ->
            (LayoutInflater.from(context).inflate(R.layout.video_surface, null) as PlayerView).apply {
                layoutParams = FrameLayout.LayoutParams(
                    FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT
                )
                isClickable = false
                isFocusable = false
            }
        },
        update = { view ->
            view.player = session.player
            view.keepScreenOn = session.playing
        },
        onRelease = { view -> view.player = null },
        modifier = modifier
    )
}

/** Tocar/pausar, linha do tempo e som. Fica logo acima dos botões do visualizador. */
@Composable
internal fun VideoControls(session: VideoSession, modifier: Modifier = Modifier) {
    Row(
        modifier = modifier.fillMaxWidth().padding(horizontal = 4.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        IconButton(onClick = session::toggle) {
            Icon(
                imageVector = when {
                    session.ended -> Icons.Default.Replay
                    session.playing -> Icons.Default.Pause
                    else -> Icons.Default.PlayArrow
                },
                contentDescription = when {
                    session.ended -> "Ver de novo"
                    session.playing -> "Pausar vídeo"
                    else -> "Continuar vídeo"
                },
                tint = Color.White
            )
        }
        Text(Fmt.duration(session.positionMs), fontSize = 12.sp, color = Color.White)
        val length = max(1L, session.durationMs).toFloat()
        Slider(
            value = session.positionMs.toFloat().coerceIn(0f, length),
            onValueChange = { session.scrub(it.toLong()) },
            onValueChangeFinished = session::endScrub,
            valueRange = 0f..length,
            colors = SliderDefaults.colors(thumbColor = Accent, activeTrackColor = Accent),
            modifier = Modifier
                .weight(1f)
                .padding(horizontal = 10.dp)
                .semantics { contentDescription = "Posição do vídeo" }
        )
        Text(Fmt.duration(session.durationMs), fontSize = 12.sp, color = Color.White)
        IconButton(onClick = session::toggleSound) {
            Icon(
                imageVector = if (session.muted) Icons.AutoMirrored.Filled.VolumeOff else Icons.AutoMirrored.Filled.VolumeUp,
                contentDescription = if (session.muted) "Ativar som" else "Silenciar",
                tint = Color.White
            )
        }
    }
}
