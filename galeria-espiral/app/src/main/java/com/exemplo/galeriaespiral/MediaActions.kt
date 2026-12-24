package com.exemplo.galeriaespiral

import android.app.Activity
import android.app.PendingIntent
import android.app.RecoverableSecurityException
import android.content.Context
import android.net.Uri
import android.os.Build
import android.provider.MediaStore
import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.IntentSenderRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext

// ==========================================
// AÇÕES QUE MEXEM NOS ARQUIVOS
//
// No Android 11+, excluir manda para a lixeira do sistema (dá para recuperar) e quem pergunta "tem certeza?"
// é o próprio Android; restaurar e apagar de vez também. No Android 10 não há lixeira: o app pergunta antes e
// apaga, com a autorização que o sistema pedir para cada arquivo de outro app.
// ==========================================

/** O que a interface pode pedir. Os testes trocam por um registro das chamadas. */
class GalleryActions(
    val canTrash: Boolean = false,                               // existe lixeira (Android 11+)
    val share: (List<MediaItem>) -> Unit = {},
    val delete: (List<MediaItem>) -> Unit = {},                  // para a lixeira; no Android 10, apaga
    val restore: (List<MediaItem>) -> Unit = {},
    val deleteForever: (List<MediaItem>) -> Unit = {},
    val loadTrash: suspend () -> List<MediaItem> = { emptyList() }
)

/** Ações de verdade. [onChanged] é chamado quando algo mudou nos arquivos (com os itens afetados). */
@Composable
fun rememberGalleryActions(onChanged: (List<MediaItem>) -> Unit): GalleryActions {
    val context = LocalContext.current
    val changed by rememberUpdatedState(onChanged)

    // ---- Android 11+: uma única confirmação do sistema para todos os itens ----
    var pending by remember { mutableStateOf<List<MediaItem>>(emptyList()) }
    val systemDialog = rememberLauncherForActivityResult(ActivityResultContracts.StartIntentSenderForResult()) { result ->
        if (result.resultCode == Activity.RESULT_OK) changed(pending)
        pending = emptyList()
    }
    fun ask(items: List<MediaItem>, request: (List<Uri>) -> PendingIntent) {
        if (items.isEmpty()) return
        runCatching {
            pending = items
            systemDialog.launch(IntentSenderRequest.Builder(request(items.map { it.uri }).intentSender).build())
        }.onFailure {
            pending = emptyList()
            Toast.makeText(context, "Não foi possível. Tente com menos itens.", Toast.LENGTH_LONG).show()
        }
    }

    // ---- Android 10: confirma no app e apaga um a um ----
    var confirm by remember { mutableStateOf<List<MediaItem>>(emptyList()) }
    val legacy = remember { LegacyDelete(context) }
    val recover = rememberLauncherForActivityResult(ActivityResultContracts.StartIntentSenderForResult()) { result ->
        legacy.resume(granted = result.resultCode == Activity.RESULT_OK)
    }
    legacy.askPermission = { sender -> recover.launch(IntentSenderRequest.Builder(sender.intentSender).build()) }
    legacy.onDone = { changed(it) }

    if (confirm.isNotEmpty()) {
        val items = confirm
        AlertDialog(
            onDismissRequest = { confirm = emptyList() },
            title = { Text(if (items.size == 1) "Excluir este item?" else "Excluir ${items.size} itens?") },
            text = { Text("O arquivo é apagado do aparelho e não dá para desfazer.") },
            confirmButton = {
                TextButton(onClick = { confirm = emptyList(); legacy.start(items) }) { Text("Excluir") }
            },
            dismissButton = { TextButton(onClick = { confirm = emptyList() }) { Text("Cancelar") } }
        )
    }

    val canTrash = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R
    return remember(context) {
        GalleryActions(
            canTrash = canTrash,
            share = { shareMedia(context, it) },
            delete = { items ->
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    ask(items) { MediaStore.createTrashRequest(context.contentResolver, it, true) }
                } else {
                    confirm = items
                }
            },
            restore = { items ->
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    ask(items) { MediaStore.createTrashRequest(context.contentResolver, it, false) }
                }
            },
            deleteForever = { items ->
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    ask(items) { MediaStore.createDeleteRequest(context.contentResolver, it) }
                }
            },
            loadTrash = {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) loadTrashedMedia(context) else emptyList()
            }
        )
    }
}

/** A fila de exclusão do Android 10, que para sempre que o sistema pede autorização para um arquivo. */
private class LegacyDelete(private val context: Context) {
    var askPermission: (PendingIntent) -> Unit = {}
    var onDone: (List<MediaItem>) -> Unit = {}
    private var queue = emptyList<MediaItem>()
    private val done = ArrayList<MediaItem>()

    fun start(items: List<MediaItem>) {
        queue = items
        done.clear()
        process()
    }

    fun resume(granted: Boolean) {
        if (!granted) queue = queue.drop(1)     // recusado: pula este e segue
        process()
    }

    private fun process() {
        while (queue.isNotEmpty()) {
            val item = queue.first()
            try {
                if (context.contentResolver.delete(item.uri, null, null) > 0) done.add(item)
            } catch (e: SecurityException) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && e is RecoverableSecurityException) {
                    askPermission(e.userAction.actionIntent)
                    return
                }
            }
            queue = queue.drop(1)
        }
        if (done.isNotEmpty()) onDone(done.toList())
        done.clear()
    }
}
