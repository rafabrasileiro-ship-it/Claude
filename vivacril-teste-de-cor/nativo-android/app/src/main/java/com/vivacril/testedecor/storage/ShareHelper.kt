package com.vivacril.testedecor.storage

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.net.Uri
import androidx.core.content.FileProvider
import java.io.File

object Contact {
    const val WHATSAPP_NUMBER = "5516993018137"      // (16) 99301-8137
    const val EMAIL = "vendas@amx.ind.br"
    fun message(color: String, line: String) =
        "Olá Vivacril! Testei a cor $color da linha $line na minha parede pelo app Vivacril Teste de Cor e gostaria de um orçamento."
}

object ShareHelper {
    /** Grava o JPEG num cache compartilhável (FileProvider) e devolve a Uri de conteúdo. */
    fun toShareUri(context: Context, bitmap: Bitmap, name: String): Uri {
        val dir = File(context.cacheDir, "shared").apply { mkdirs() }
        dir.listFiles()?.forEach { it.delete() }
        val f = File(dir, name)
        f.outputStream().use { bitmap.compress(Bitmap.CompressFormat.JPEG, 92, it) }
        return FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", f)
    }

    /** Abre o WhatsApp direto na conversa da Vivacril com a imagem e o texto; se não houver WhatsApp, abre o seletor. */
    fun whatsapp(context: Context, image: Uri, text: String) {
        val base = Intent(Intent.ACTION_SEND).apply {
            type = "image/jpeg"
            putExtra(Intent.EXTRA_STREAM, image)
            putExtra(Intent.EXTRA_TEXT, text)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        val direct = Intent(base).apply {
            putExtra("jid", "${Contact.WHATSAPP_NUMBER}@s.whatsapp.net")
            setPackage("com.whatsapp")
        }
        try { context.startActivity(direct) }
        catch (e: ActivityNotFoundException) {
            try { context.startActivity(Intent(base).setPackage("com.whatsapp.w4b")) }
            catch (e2: ActivityNotFoundException) { context.startActivity(Intent.createChooser(base, "Enviar orçamento")) }
        }
    }

    fun email(context: Context, image: Uri, text: String) {
        val i = Intent(Intent.ACTION_SEND).apply {
            type = "image/jpeg"
            putExtra(Intent.EXTRA_EMAIL, arrayOf(Contact.EMAIL))
            putExtra(Intent.EXTRA_SUBJECT, "Orçamento – Vivacril Teste de Cor")
            putExtra(Intent.EXTRA_TEXT, text)
            putExtra(Intent.EXTRA_STREAM, image)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        context.startActivity(Intent.createChooser(i, "Enviar por e-mail"))
    }
}
