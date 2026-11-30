package com.exemplo.galeriaespiral

import android.Manifest
import android.content.ContentUris
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.provider.MediaStore
import android.provider.MediaStore.Files.FileColumns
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

suspend fun loadDeviceMedia(context: Context): List<MediaItem> = withContext(Dispatchers.IO) {
    val list = ArrayList<MediaItem>()
    val collection = MediaStore.Files.getContentUri(MediaStore.VOLUME_EXTERNAL)

    val projection = arrayOf(
        FileColumns._ID,
        FileColumns.DISPLAY_NAME,
        FileColumns.DATE_ADDED,
        FileColumns.DATE_TAKEN,
        FileColumns.BUCKET_DISPLAY_NAME,
        FileColumns.SIZE,
        FileColumns.WIDTH,
        FileColumns.HEIGHT,
        FileColumns.MEDIA_TYPE,
        FileColumns.DURATION
    )
    val selection = "${FileColumns.MEDIA_TYPE}=? OR ${FileColumns.MEDIA_TYPE}=?"
    val selectionArgs = arrayOf(
        FileColumns.MEDIA_TYPE_IMAGE.toString(),
        FileColumns.MEDIA_TYPE_VIDEO.toString()
    )

    try {
        context.contentResolver.query(
            collection, projection, selection, selectionArgs,
            "${FileColumns.DATE_ADDED} DESC"
        )?.use { cursor ->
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

                list.add(
                    MediaItem(
                        id = id,
                        uri = uri,
                        name = cursor.getString(nameCol) ?: "Sem nome",
                        dateMillis = dateMillis,
                        bucketName = cursor.getString(bucketCol) ?: "Interno",
                        sizeBytes = cursor.getLong(sizeCol),
                        width = cursor.getInt(widthCol),
                        height = cursor.getInt(heightCol),
                        isVideo = isVideo,
                        durationMs = if (isVideo) cursor.getLong(durationCol) else 0L
                    )
                )
            }
        }
    } catch (e: SecurityException) {
        // Permissão revogada enquanto o app estava aberto: mostra lista vazia.
    }

    list.sortByDescending { it.dateMillis }
    list
}
