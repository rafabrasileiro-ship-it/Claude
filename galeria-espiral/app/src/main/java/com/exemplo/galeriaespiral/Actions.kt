package com.exemplo.galeriaespiral

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.widget.Toast

// ==========================================
// AÇÕES SOBRE UMA FOTO/VÍDEO (apps externos)
// ==========================================

private fun mimeOf(context: Context, media: MediaItem): String =
    context.contentResolver.getType(media.uri) ?: if (media.isVideo) "video/*" else "image/*"

private fun launchSafely(context: Context, intent: Intent, errorMessage: String) {
    try {
        context.startActivity(intent)
    } catch (e: ActivityNotFoundException) {
        Toast.makeText(context, errorMessage, Toast.LENGTH_SHORT).show()
    }
}

fun shareMedia(context: Context, media: MediaItem) {
    val send = Intent(Intent.ACTION_SEND).apply {
        type = mimeOf(context, media)
        putExtra(Intent.EXTRA_STREAM, media.uri)
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    }
    launchSafely(context, Intent.createChooser(send, "Compartilhar"), "Nenhum app para compartilhar")
}

fun editMedia(context: Context, media: MediaItem) {
    val edit = Intent(Intent.ACTION_EDIT).apply {
        setDataAndType(media.uri, mimeOf(context, media))
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
    }
    launchSafely(context, Intent.createChooser(edit, "Editar com"), "Nenhum app de edição encontrado")
}

fun playMedia(context: Context, media: MediaItem) {
    val view = Intent(Intent.ACTION_VIEW).apply {
        setDataAndType(media.uri, mimeOf(context, media))
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    }
    launchSafely(context, view, "Nenhum app para reproduzir o vídeo")
}

/** Abre o app de câmera (o ícone de câmera da barra de ações do TouchWiz). */
fun openCamera(context: Context) {
    launchSafely(
        context,
        Intent(android.provider.MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
        "Nenhum app de câmera encontrado"
    )
}
