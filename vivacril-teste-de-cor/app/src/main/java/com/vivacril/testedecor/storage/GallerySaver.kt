package com.vivacril.testedecor.storage

import android.content.ContentValues
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Rect
import android.graphics.Typeface
import android.net.Uri
import android.os.Environment
import android.provider.MediaStore
import androidx.exifinterface.media.ExifInterface
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/** Salva em Pictures/Vivacril Teste de Cor via MediaStore (Scoped Storage, Android 10+ sem permissão) + EXIF. */
class GallerySaver(private val context: Context) {
    companion object {
        const val ALBUM = "Vivacril Teste de Cor"
        const val SOFTWARE = "Vivacril Teste de Cor"
        fun stamp(): String = SimpleDateFormat("yyyyMMdd_HHmmss", Locale.US).format(Date())
        fun safe(s: String): String = s.replace(Regex("[^A-Za-z0-9À-ÿ]+"), "-").trim('-')
    }

    /** Salva o JPEG e grava linha/cor no EXIF. Retorna a Uri na galeria. */
    fun save(bitmap: Bitmap, fileName: String, description: String): Uri? {
        val tmp = File(context.cacheDir, "save_$fileName")
        try {
            tmp.outputStream().use { bitmap.compress(Bitmap.CompressFormat.JPEG, 95, it) }
            ExifInterface(tmp.absolutePath).apply {
                setAttribute(ExifInterface.TAG_IMAGE_DESCRIPTION, description)
                setAttribute(ExifInterface.TAG_USER_COMMENT, description)
                setAttribute(ExifInterface.TAG_SOFTWARE, SOFTWARE)
                saveAttributes()
            }
            val values = ContentValues().apply {
                put(MediaStore.Images.Media.DISPLAY_NAME, fileName)
                put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg")
                put(MediaStore.Images.Media.RELATIVE_PATH, "${Environment.DIRECTORY_PICTURES}/$ALBUM")
                put(MediaStore.Images.Media.IS_PENDING, 1)
            }
            val resolver = context.contentResolver
            val uri = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values) ?: return null
            resolver.openOutputStream(uri)?.use { out -> tmp.inputStream().use { it.copyTo(out) } }
            values.clear(); values.put(MediaStore.Images.Media.IS_PENDING, 0)
            resolver.update(uri, values, null, null)
            return uri
        } finally { tmp.delete() }
    }

    /** Montagem Antes | Depois com selo discreto da cor Vivacril (faixa neutra na base). */
    fun beforeAfter(original: Bitmap, painted: Bitmap, label: String): Bitmap {
        val h = minOf(original.height, 1280)
        val sc = h.toFloat() / original.height
        val w = (original.width * sc).toInt()
        val band = (h * 0.075f).toInt().coerceAtLeast(56)
        val out = Bitmap.createBitmap(w * 2, h + band, Bitmap.Config.ARGB_8888)
        val c = Canvas(out)
        val p = Paint(Paint.FILTER_BITMAP_FLAG)
        c.drawBitmap(original, null, Rect(0, 0, w, h), p)
        c.drawBitmap(painted, null, Rect(w, 0, w * 2, h), p)
        p.color = Color.parseColor("#18181B"); c.drawRect(0f, h.toFloat(), (w * 2).toFloat(), (h + band).toFloat(), p)
        val t = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.WHITE; textSize = band * 0.42f; typeface = Typeface.DEFAULT_BOLD }
        val y = h + band * 0.64f
        c.drawText("ANTES", band * 0.3f, y, t)
        c.drawText("DEPOIS  •  $label", w + band * 0.3f, y, t)
        t.textAlign = Paint.Align.RIGHT; t.typeface = Typeface.DEFAULT
        c.drawText("Vivacril Teste de Cor", (w * 2) - band * 0.3f, y, t)
        return out
    }
}
