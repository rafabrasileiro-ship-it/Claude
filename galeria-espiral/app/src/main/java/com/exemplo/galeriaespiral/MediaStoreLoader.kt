package com.exemplo.galeriaespiral

import android.Manifest
import android.content.ContentResolver
import android.content.ContentUris
import android.content.Context
import android.content.pm.PackageManager
import android.database.Cursor
import android.os.Build
import android.os.Bundle
import android.provider.MediaStore
import android.provider.MediaStore.Files.FileColumns
import androidx.annotation.RequiresApi
import androidx.core.content.ContextCompat
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

// ==========================================
// PERMISSÕES E LEITURA DO MEDIASTORE
// ==========================================

fun mediaPermissions(): Array<String> = when {
    Build.VERSION.SDK_INT >= 34 -> arrayOf(
        Manifest.permission.READ_MEDIA_IMAGES,
        Manifest.permission.READ_MEDIA_VIDEO,
        Manifest.permission.READ_MEDIA_VISUAL_USER_SELECTED
    )
    Build.VERSION.SDK_INT >= 33 -> arrayOf(
        Manifest.permission.READ_MEDIA_IMAGES,
        Manifest.permission.READ_MEDIA_VIDEO
    )
    else -> arrayOf(Manifest.permission.READ_EXTERNAL_STORAGE)
}

/** Basta uma das permissões de mídia (imagens, vídeos ou seleção parcial do Android 14). */
fun checkMediaPermission(context: Context): Boolean =
    mediaPermissions().any {
        ContextCompat.checkSelfPermission(context, it) == PackageManager.PERMISSION_GRANTED
    }

private val BaseProjection = arrayOf(
    FileColumns._ID,
    FileColumns.DISPLAY_NAME,
    FileColumns.DATE_ADDED,
    FileColumns.DATE_TAKEN,
    FileColumns.BUCKET_DISPLAY_NAME,
    FileColumns.SIZE,
    FileColumns.WIDTH,
    FileColumns.HEIGHT,
    FileColumns.MEDIA_TYPE,
    FileColumns.DURATION,
    MediaStore.MediaColumns.ORIENTATION
)

private const val MediaSelection = "${FileColumns.MEDIA_TYPE}=? OR ${FileColumns.MEDIA_TYPE}=?"

private val MediaSelectionArgs = arrayOf(
    FileColumns.MEDIA_TYPE_IMAGE.toString(),
    FileColumns.MEDIA_TYPE_VIDEO.toString()
)

/**
 * Largura e altura como a foto aparece na tela. O MediaStore guarda as do arquivo, sem a rotação do EXIF:
 * uma foto tirada em pé costuma vir como 4000 x 3000 com orientação 90.
 */
internal fun displaySize(width: Int, height: Int, orientation: Int): Pair<Int, Int> =
    if (orientation % 180 != 0) height to width else width to height

suspend fun loadDeviceMedia(context: Context): List<MediaItem> = withContext(Dispatchers.IO) {
    val collection = MediaStore.Files.getContentUri(MediaStore.VOLUME_EXTERNAL)
    val list = try {
        context.contentResolver.query(
            collection, BaseProjection, MediaSelection, MediaSelectionArgs,
            "${FileColumns.DATE_ADDED} DESC"
        )?.use(::readMedia)
    } catch (e: SecurityException) {
        null        // permissão revogada enquanto o app estava aberto: mostra lista vazia
    } ?: ArrayList()
    list.sortByDescending { it.dateMillis }
    list
}

/** O que está na lixeira do sistema (Android 11+), com o prazo que falta; primeiro o que vence antes. */
@RequiresApi(Build.VERSION_CODES.R)
suspend fun loadTrashedMedia(context: Context): List<MediaItem> = withContext(Dispatchers.IO) {
    val collection = MediaStore.Files.getContentUri(MediaStore.VOLUME_EXTERNAL)
    val args = Bundle().apply {
        putString(ContentResolver.QUERY_ARG_SQL_SELECTION, MediaSelection)
        putStringArray(ContentResolver.QUERY_ARG_SQL_SELECTION_ARGS, MediaSelectionArgs)
        putInt(MediaStore.QUERY_ARG_MATCH_TRASHED, MediaStore.MATCH_ONLY)
    }
    val list = try {
        context.contentResolver.query(
            collection, BaseProjection + MediaStore.MediaColumns.DATE_EXPIRES, args, null
        )?.use(::readMedia)
    } catch (e: SecurityException) {
        null
    } ?: ArrayList()
    list.sortBy { it.expiresMillis }
    list
}

private fun readMedia(cursor: Cursor): ArrayList<MediaItem> {
    val list = ArrayList<MediaItem>(cursor.count.coerceAtLeast(0))
    val idCol = cursor.getColumnIndexOrThrow(FileColumns._ID)
    val nameCol = cursor.getColumnIndexOrThrow(FileColumns.DISPLAY_NAME)
    val addedCol = cursor.getColumnIndexOrThrow(FileColumns.DATE_ADDED)
    val takenCol = cursor.getColumnIndexOrThrow(FileColumns.DATE_TAKEN)
    val bucketCol = cursor.getColumnIndexOrThrow(FileColumns.BUCKET_DISPLAY_NAME)
    val sizeCol = cursor.getColumnIndexOrThrow(FileColumns.SIZE)
    val widthCol = cursor.getColumnIndexOrThrow(FileColumns.WIDTH)
    val heightCol = cursor.getColumnIndexOrThrow(FileColumns.HEIGHT)
    val typeCol = cursor.getColumnIndexOrThrow(FileColumns.MEDIA_TYPE)
    val durationCol = cursor.getColumnIndexOrThrow(FileColumns.DURATION)
    val orientationCol = cursor.getColumnIndex(MediaStore.MediaColumns.ORIENTATION)
    val expiresCol = cursor.getColumnIndex("date_expires")

    while (cursor.moveToNext()) {
        val id = cursor.getLong(idCol)
        val isVideo = cursor.getInt(typeCol) == FileColumns.MEDIA_TYPE_VIDEO
        val uri = ContentUris.withAppendedId(
            if (isVideo) MediaStore.Video.Media.EXTERNAL_CONTENT_URI
            else MediaStore.Images.Media.EXTERNAL_CONTENT_URI,
            id
        )
        val taken = cursor.getLong(takenCol)
        val dateMillis = if (taken > 0) taken else cursor.getLong(addedCol) * 1000L
        val orientation = if (orientationCol >= 0) cursor.getInt(orientationCol) else 0
        val (width, height) = displaySize(cursor.getInt(widthCol), cursor.getInt(heightCol), orientation)

        list.add(
            MediaItem(
                id = id,
                uri = uri,
                name = cursor.getString(nameCol) ?: "Sem nome",
                dateMillis = dateMillis,
                bucketName = cursor.getString(bucketCol) ?: "Interno",
                sizeBytes = cursor.getLong(sizeCol),
                width = width,
                height = height,
                isVideo = isVideo,
                durationMs = if (isVideo) cursor.getLong(durationCol) else 0L,
                expiresMillis = if (expiresCol >= 0) cursor.getLong(expiresCol) * 1000L else 0L
            )
        )
    }
    return list
}
