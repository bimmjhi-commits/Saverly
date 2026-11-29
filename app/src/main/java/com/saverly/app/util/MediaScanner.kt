package com.saverly.app.util

import android.content.ContentUris
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import androidx.core.content.FileProvider
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File

data class LocalMediaItem(
    val id: String,
    val name: String,
    val uri: Uri,
    val mimeType: String,
    val isVideo: Boolean,
    val isStatus: Boolean,
    val sizeBytes: Long,
    val lastModifiedMs: Long
)

object MediaScanner {
    suspend fun scanWhatsAppMedia(context: Context): List<LocalMediaItem> =
        withContext(Dispatchers.IO) {
            if (!PermissionHelper.isMediaPermissionGranted(context)) {
                return@withContext emptyList()
            }

            val results = mutableListOf<LocalMediaItem>()
            val seenNames = HashSet<String>()

            // 1. Scan .Statuses directories when accessible
            val extRoot = Environment.getExternalStorageDirectory()
            val statusDirs = listOf(
                File(extRoot, "WhatsApp/Media/.Statuses"),
                File(extRoot, "WhatsApp Business/Media/.Statuses"),
                File(extRoot, "Android/media/com.whatsapp/WhatsApp/Media/.Statuses"),
                File(extRoot, "Android/media/com.whatsapp.w4b/WhatsApp Business/Media/.Statuses")
            )
            for (dir in statusDirs) {
                runCatching {
                    if (dir.exists() && dir.isDirectory) {
                        dir.listFiles()?.forEach { file ->
                            if (file.isFile && !file.name.startsWith(".")) {
                                val lower = file.name.lowercase()
                                val isVid = lower.endsWith(".mp4") || lower.endsWith(".3gp") || lower.endsWith(".mkv")
                                val isImg = lower.endsWith(".jpg") || lower.endsWith(".jpeg") || lower.endsWith(".png") || lower.endsWith(".webp")
                                if ((isVid || isImg) && seenNames.add(file.absolutePath)) {
                                    results.add(
                                        LocalMediaItem(
                                            id = "status_${file.absolutePath.hashCode()}",
                                            name = file.name,
                                            uri = Uri.fromFile(file),
                                            mimeType = if (isVid) "video/mp4" else "image/jpeg",
                                            isVideo = isVid,
                                            isStatus = true,
                                            sizeBytes = file.length(),
                                            lastModifiedMs = file.lastModified()
                                        )
                                    )
                                }
                            }
                        }
                    }
                }
            }

            // 2. Query real MediaStore images and videos from WhatsApp folders
            queryMediaStoreCollection(
                context = context,
                collection = MediaStore.Images.Media.EXTERNAL_CONTENT_URI,
                isVideo = false,
                out = results,
                seenNames = seenNames
            )
            queryMediaStoreCollection(
                context = context,
                collection = MediaStore.Video.Media.EXTERNAL_CONTENT_URI,
                isVideo = true,
                out = results,
                seenNames = seenNames
            )

            results.sortedByDescending { it.lastModifiedMs }
        }

    private fun queryMediaStoreCollection(
        context: Context,
        collection: Uri,
        isVideo: Boolean,
        out: MutableList<LocalMediaItem>,
        seenNames: HashSet<String>
    ) {
        val pathColumn = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            MediaStore.MediaColumns.RELATIVE_PATH
        } else {
            @Suppress("DEPRECATION")
            MediaStore.MediaColumns.DATA
        }

        val projection = arrayOf(
            MediaStore.MediaColumns._ID,
            MediaStore.MediaColumns.DISPLAY_NAME,
            MediaStore.MediaColumns.MIME_TYPE,
            MediaStore.MediaColumns.SIZE,
            MediaStore.MediaColumns.DATE_MODIFIED,
            pathColumn
        )

        val selection = "$pathColumn LIKE ?"
        val selectionArgs = arrayOf("%WhatsApp%")
        val sortOrder = "${MediaStore.MediaColumns.DATE_MODIFIED} DESC"

        runCatching {
            context.contentResolver.query(
                collection,
                projection,
                selection,
                selectionArgs,
                sortOrder
            )?.use { cursor ->
                val idCol = cursor.getColumnIndexOrThrow(MediaStore.MediaColumns._ID)
                val nameCol = cursor.getColumnIndexOrThrow(MediaStore.MediaColumns.DISPLAY_NAME)
                val mimeCol = cursor.getColumnIndexOrThrow(MediaStore.MediaColumns.MIME_TYPE)
                val sizeCol = cursor.getColumnIndexOrThrow(MediaStore.MediaColumns.SIZE)
                val dateCol = cursor.getColumnIndexOrThrow(MediaStore.MediaColumns.DATE_MODIFIED)
                val pathCol = cursor.getColumnIndexOrThrow(pathColumn)

                var count = 0
                while (cursor.moveToNext() && count < 250) {
                    val id = cursor.getLong(idCol)
                    val name = cursor.getString(nameCol) ?: continue
                    val mime = cursor.getString(mimeCol) ?: if (isVideo) "video/mp4" else "image/jpeg"
                    val size = cursor.getLong(sizeCol)
                    val dateSec = cursor.getLong(dateCol)
                    val relPath = cursor.getString(pathCol) ?: ""
                    val contentUri = ContentUris.withAppendedId(collection, id)
                    val key = "${name}_$size"
                    if (seenNames.add(key)) {
                        out.add(
                            LocalMediaItem(
                                id = "ms_${if (isVideo) "v" else "i"}_$id",
                                name = name,
                                uri = contentUri,
                                mimeType = mime,
                                isVideo = isVideo,
                                isStatus = relPath.contains(".Statuses", ignoreCase = true),
                                sizeBytes = size,
                                lastModifiedMs = dateSec * 1000L
                            )
                        )
                        count++
                    }
                }
            }
        }
    }

    suspend fun saveMediaToSaverlyFolder(
        context: Context,
        item: LocalMediaItem
    ): Result<String> = withContext(Dispatchers.IO) {
        runCatching {
            val bytes = readBytes(context, item.uri)
                ?: throw IllegalStateException("Gagal membaca file media sumber.")

            val targetName = "SAVERLY_${System.currentTimeMillis()}_${item.name}"
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                val collection = if (item.isVideo) {
                    MediaStore.Video.Media.EXTERNAL_CONTENT_URI
                } else {
                    MediaStore.Images.Media.EXTERNAL_CONTENT_URI
                }
                val relativeDir = if (item.isVideo) {
                    "${Environment.DIRECTORY_MOVIES}/SAVERLY"
                } else {
                    "${Environment.DIRECTORY_PICTURES}/SAVERLY"
                }
                val values = ContentValues().apply {
                    put(MediaStore.MediaColumns.DISPLAY_NAME, targetName)
                    put(MediaStore.MediaColumns.MIME_TYPE, item.mimeType)
                    put(MediaStore.MediaColumns.RELATIVE_PATH, relativeDir)
                    put(MediaStore.MediaColumns.IS_PENDING, 1)
                }
                val destUri = context.contentResolver.insert(collection, values)
                    ?: throw IllegalStateException("Gagal membuat entri MediaStore.")
                context.contentResolver.openOutputStream(destUri)?.use { out ->
                    out.write(bytes)
                } ?: throw IllegalStateException("Gagal menulis file media.")
                values.clear()
                values.put(MediaStore.MediaColumns.IS_PENDING, 0)
                context.contentResolver.update(destUri, values, null, null)
                "Tersimpan di $relativeDir/$targetName"
            } else {
                val baseDir = Environment.getExternalStoragePublicDirectory(
                    if (item.isVideo) Environment.DIRECTORY_MOVIES else Environment.DIRECTORY_PICTURES
                )
                val targetDir = File(baseDir, "SAVERLY").apply { mkdirs() }
                val destFile = File(targetDir, targetName)
                destFile.writeBytes(bytes)
                "Tersimpan di ${destFile.absolutePath}"
            }
        }
    }

    suspend fun shareMedia(context: Context, item: LocalMediaItem): Result<Unit> =
        withContext(Dispatchers.IO) {
            runCatching {
                val shareUri = if (item.uri.scheme == "content") {
                    item.uri
                } else {
                    val bytes = readBytes(context, item.uri)
                        ?: throw IllegalStateException("File media tidak ditemukan.")
                    val cacheFile = File(context.cacheDir, item.name)
                    cacheFile.writeBytes(bytes)
                    FileProvider.getUriForFile(
                        context,
                        "${context.packageName}.fileprovider",
                        cacheFile
                    )
                }

                withContext(Dispatchers.Main) {
                    val shareIntent = Intent(Intent.ACTION_SEND).apply {
                        type = item.mimeType
                        putExtra(Intent.EXTRA_STREAM, shareUri)
                        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    }
                    val chooser = Intent.createChooser(shareIntent, "Bagikan Media SAVERLY")
                    chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    context.startActivity(chooser)
                }
            }
        }

    private fun readBytes(context: Context, uri: Uri): ByteArray? {
        return if (uri.scheme == "file") {
            uri.path?.let { File(it) }?.takeIf { it.exists() }?.readBytes()
        } else {
            context.contentResolver.openInputStream(uri)?.use { it.readBytes() }
        }
    }
}
