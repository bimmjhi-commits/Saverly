package com.saverly.app.util

import android.content.ContentUris
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.DocumentsContract
import android.provider.MediaStore
import androidx.core.content.FileProvider
import com.saverly.app.data.ActivityLogEntity
import com.saverly.app.data.SaverlyDatabase
import com.saverly.app.data.SettingsRepository
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

enum class MediaCategory {
    PHOTO,
    VIDEO,
    STICKER,
    GIF,
    AUDIO,
    VOICE_NOTE,
    DOCUMENT
}

data class LocalMediaItem(
    val id: String,
    val name: String,
    val uri: Uri,
    val mimeType: String,
    val category: MediaCategory,
    val isVideo: Boolean,
    val isStatus: Boolean,
    val sizeBytes: Long,
    val lastModifiedMs: Long,
    val durationMs: Long = 0L
)

object MediaScanner {
    suspend fun scanWhatsAppMedia(context: Context): List<LocalMediaItem> =
        withContext(Dispatchers.IO) {
            val results = mutableListOf<LocalMediaItem>()
            val seenKeys = HashSet<String>()

            // 1. Always load media captured directly from WhatsApp notifications + Auto SV local folder
            scanAppLocalCapturedDir(context, "captured_media", isStatusDir = false, out = results, seenKeys = seenKeys)
            scanAppLocalCapturedDir(context, "auto_sv_statuses", isStatusDir = true, out = results, seenKeys = seenKeys)

            // 1b. Scan persisted SAF WhatsApp folder if granted (works on Android 11-14 Scoped Storage)
            val treeUriStr = SettingsRepository.getInstance(context).state.value.whatsappTreeUri
            if (PermissionHelper.hasPersistedWhatsAppTree(context, treeUriStr)) {
                runCatching {
                    val treeUri = Uri.parse(treeUriStr)
                    val rootDocId = DocumentsContract.getTreeDocumentId(treeUri)
                    val counter = intArrayOf(0)
                    scanSafDocumentTree(
                        context = context,
                        treeUri = treeUri,
                        parentDocId = rootDocId,
                        parentPath = rootDocId,
                        maxDepth = 4,
                        counter = counter,
                        out = results,
                        seenKeys = seenKeys
                    )
                }
            }

            if (!PermissionHelper.isMediaPermissionGranted(context)) {
                return@withContext results.sortedByDescending { it.lastModifiedMs }
            }

            // 2. Scan WhatsApp .Statuses directories
            val extRoot = Environment.getExternalStorageDirectory()
            val statusDirs = listOf(
                File(extRoot, "WhatsApp/Media/.Statuses"),
                File(extRoot, "WhatsApp Business/Media/.Statuses"),
                File(extRoot, "Android/media/com.whatsapp/WhatsApp/Media/.Statuses"),
                File(extRoot, "Android/media/com.whatsapp.w4b/WhatsApp Business/Media/.Statuses")
            )
            for (dir in statusDirs) {
                scanDirectoryFiles(
                    dir = dir,
                    forcedCategory = null,
                    isStatus = true,
                    maxDepth = 1,
                    out = results,
                    seenKeys = seenKeys
                )
            }

            // 3. Scan WhatsApp category directories (Images, Video, Stickers, Animated Gifs, Audio, Voice Notes, Documents)
            val waRoots = listOf(
                File(extRoot, "WhatsApp/Media"),
                File(extRoot, "WhatsApp Business/Media"),
                File(extRoot, "Android/media/com.whatsapp/WhatsApp/Media"),
                File(extRoot, "Android/media/com.whatsapp.w4b/WhatsApp Business/Media")
            )
            val subFolders = listOf(
                "WhatsApp Images" to MediaCategory.PHOTO,
                "WhatsApp Business Images" to MediaCategory.PHOTO,
                "WhatsApp Video" to MediaCategory.VIDEO,
                "WhatsApp Business Video" to MediaCategory.VIDEO,
                "WhatsApp Stickers" to MediaCategory.STICKER,
                "WhatsApp Business Stickers" to MediaCategory.STICKER,
                "WhatsApp Animated Gifs" to MediaCategory.GIF,
                "WhatsApp Business Animated Gifs" to MediaCategory.GIF,
                "WhatsApp Audio" to MediaCategory.AUDIO,
                "WhatsApp Business Audio" to MediaCategory.AUDIO,
                "WhatsApp Voice Notes" to MediaCategory.VOICE_NOTE,
                "WhatsApp Business Voice Notes" to MediaCategory.VOICE_NOTE,
                "WhatsApp Documents" to MediaCategory.DOCUMENT,
                "WhatsApp Business Documents" to MediaCategory.DOCUMENT
            )
            for (root in waRoots) {
                for ((subName, cat) in subFolders) {
                    val dir = File(root, subName)
                    scanDirectoryFiles(
                        dir = dir,
                        forcedCategory = cat,
                        isStatus = false,
                        maxDepth = 3,
                        out = results,
                        seenKeys = seenKeys
                    )
                }
            }

            // 4. Query MediaStore collections for WhatsApp folders
            queryMediaStoreCollection(
                context = context,
                collection = MediaStore.Images.Media.EXTERNAL_CONTENT_URI,
                defaultCategory = MediaCategory.PHOTO,
                out = results,
                seenKeys = seenKeys
            )
            queryMediaStoreCollection(
                context = context,
                collection = MediaStore.Video.Media.EXTERNAL_CONTENT_URI,
                defaultCategory = MediaCategory.VIDEO,
                out = results,
                seenKeys = seenKeys
            )
            queryMediaStoreCollection(
                context = context,
                collection = MediaStore.Audio.Media.EXTERNAL_CONTENT_URI,
                defaultCategory = MediaCategory.AUDIO,
                out = results,
                seenKeys = seenKeys
            )
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                queryMediaStoreCollection(
                    context = context,
                    collection = MediaStore.Files.getContentUri("external"),
                    defaultCategory = MediaCategory.DOCUMENT,
                    out = results,
                    seenKeys = seenKeys
                )
            }

            results.sortedByDescending { it.lastModifiedMs }
        }

    suspend fun runAutoSvScan(context: Context): Int = withContext(Dispatchers.IO) {
        val treeUriStr = SettingsRepository.getInstance(context).state.value.whatsappTreeUri
        val hasSaf = PermissionHelper.hasPersistedWhatsAppTree(context, treeUriStr)
        val hasMediaPerm = PermissionHelper.isMediaPermissionGranted(context)
        if (!hasSaf && !hasMediaPerm) return@withContext 0

        val saveDir = File(context.filesDir, "auto_sv_statuses").apply { mkdirs() }
        val db = SaverlyDatabase.getInstance(context)
        val logDao = db.activityLogDao()
        val dateFmt = SimpleDateFormat("yyyy-MM-dd", Locale.US)
        var newlySaved = 0

        // 1. Scan SAF .Statuses folder if user granted WhatsApp folder access
        if (hasSaf) {
            runCatching {
                val treeUri = Uri.parse(treeUriStr)
                val rootDocId = DocumentsContract.getTreeDocumentId(treeUri)
                newlySaved += scanSafAutoSvStatuses(
                    context = context,
                    treeUri = treeUri,
                    docId = rootDocId,
                    docName = rootDocId,
                    maxDepth = 4,
                    saveDir = saveDir,
                    logDao = logDao,
                    dateFmt = dateFmt
                )
            }
        }

        // 2. Scan legacy / direct .Statuses directories if storage permission is granted
        if (hasMediaPerm) {
            val extRoot = Environment.getExternalStorageDirectory()
            val statusDirs = listOf(
                File(extRoot, "WhatsApp/Media/.Statuses"),
                File(extRoot, "WhatsApp Business/Media/.Statuses"),
                File(extRoot, "Android/media/com.whatsapp/WhatsApp/Media/.Statuses"),
                File(extRoot, "Android/media/com.whatsapp.w4b/WhatsApp Business/Media/.Statuses")
            )

            for (dir in statusDirs) {
                runCatching {
                    if (!dir.exists() || !dir.isDirectory) return@runCatching
                    dir.listFiles()?.forEach { file ->
                        if (!file.isFile || file.name.startsWith(".")) return@forEach
                        val lower = file.name.lowercase(Locale.ROOT)
                        val isVid = lower.endsWith(".mp4") || lower.endsWith(".3gp") || lower.endsWith(".mkv")
                        val isImg = lower.endsWith(".jpg") || lower.endsWith(".jpeg") || lower.endsWith(".png") || lower.endsWith(".webp")
                        if (!isVid && !isImg) return@forEach

                        val destFile = File(saveDir, file.name)
                        if (!destFile.exists() || destFile.length() != file.length()) {
                            file.copyTo(destFile, overwrite = true)
                            recordAutoSvSavedFile(context, destFile, isVid, logDao, dateFmt)
                            newlySaved++
                        }
                    }
                }
            }
        }
        newlySaved
    }

    private suspend fun recordAutoSvSavedFile(
        context: Context,
        destFile: File,
        isVid: Boolean,
        logDao: com.saverly.app.data.ActivityLogDao,
        dateFmt: SimpleDateFormat
    ) {
        val now = System.currentTimeMillis()
        val item = LocalMediaItem(
            id = "autosv_${destFile.name}",
            name = destFile.name,
            uri = Uri.fromFile(destFile),
            mimeType = if (isVid) "video/mp4" else "image/jpeg",
            category = if (isVid) MediaCategory.VIDEO else MediaCategory.PHOTO,
            isVideo = isVid,
            isStatus = true,
            sizeBytes = destFile.length(),
            lastModifiedMs = now
        )
        saveMediaToSaverlyFolder(context, item)
        logDao.insert(
            ActivityLogEntity(
                dateKey = dateFmt.format(Date(now)),
                actionType = "auto_sv",
                detail = "Auto SV menyimpan status: ${destFile.name}",
                timestamp = now
            )
        )
    }

    private suspend fun scanSafAutoSvStatuses(
        context: Context,
        treeUri: Uri,
        docId: String,
        docName: String,
        maxDepth: Int,
        saveDir: File,
        logDao: com.saverly.app.data.ActivityLogDao,
        dateFmt: SimpleDateFormat
    ): Int {
        if (maxDepth < 0) return 0
        var count = 0
        val inStatusesFolder = docName.equals(".Statuses", ignoreCase = true) ||
            docId.endsWith("/.Statuses", ignoreCase = true) ||
            docId.endsWith(":.Statuses", ignoreCase = true)

        val childrenUri = DocumentsContract.buildChildDocumentsUriUsingTree(treeUri, docId)
        val projection = arrayOf(
            DocumentsContract.Document.COLUMN_DOCUMENT_ID,
            DocumentsContract.Document.COLUMN_DISPLAY_NAME,
            DocumentsContract.Document.COLUMN_MIME_TYPE,
            DocumentsContract.Document.COLUMN_SIZE
        )

        runCatching {
            context.contentResolver.query(childrenUri, projection, null, null, null)?.use { cursor ->
                val idIdx = cursor.getColumnIndexOrThrow(DocumentsContract.Document.COLUMN_DOCUMENT_ID)
                val nameIdx = cursor.getColumnIndexOrThrow(DocumentsContract.Document.COLUMN_DISPLAY_NAME)
                val mimeIdx = cursor.getColumnIndexOrThrow(DocumentsContract.Document.COLUMN_MIME_TYPE)
                val sizeIdx = cursor.getColumnIndexOrThrow(DocumentsContract.Document.COLUMN_SIZE)

                while (cursor.moveToNext()) {
                    val childId = cursor.getString(idIdx) ?: continue
                    val childName = cursor.getString(nameIdx) ?: continue
                    val childMime = cursor.getString(mimeIdx) ?: ""
                    val childSize = cursor.getLong(sizeIdx)

                    if (childMime == DocumentsContract.Document.MIME_TYPE_DIR) {
                        if (childName == ".Statuses" || !childName.startsWith(".")) {
                            count += scanSafAutoSvStatuses(
                                context, treeUri, childId, childName, maxDepth - 1, saveDir, logDao, dateFmt
                            )
                        }
                    } else if (inStatusesFolder && !childName.startsWith(".")) {
                        val lower = childName.lowercase(Locale.ROOT)
                        val isVid = childMime.startsWith("video/") || lower.endsWith(".mp4") || lower.endsWith(".3gp") || lower.endsWith(".mkv")
                        val isImg = childMime.startsWith("image/") || lower.endsWith(".jpg") || lower.endsWith(".jpeg") || lower.endsWith(".png") || lower.endsWith(".webp")
                        if (!isVid && !isImg) continue

                        val destFile = File(saveDir, childName)
                        if (!destFile.exists() || (childSize > 0 && destFile.length() != childSize)) {
                            val docUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, childId)
                            context.contentResolver.openInputStream(docUri)?.use { input ->
                                destFile.outputStream().use { output -> input.copyTo(output) }
                            }
                            if (destFile.exists() && destFile.length() > 0L) {
                                recordAutoSvSavedFile(context, destFile, isVid, logDao, dateFmt)
                                count++
                            }
                        }
                    }
                }
            }
        }
        return count
    }

    private fun scanSafDocumentTree(
        context: Context,
        treeUri: Uri,
        parentDocId: String,
        parentPath: String,
        maxDepth: Int,
        counter: IntArray,
        out: MutableList<LocalMediaItem>,
        seenKeys: HashSet<String>
    ) {
        if (maxDepth < 0 || counter[0] >= 500) return
        val childrenUri = DocumentsContract.buildChildDocumentsUriUsingTree(treeUri, parentDocId)
        val projection = arrayOf(
            DocumentsContract.Document.COLUMN_DOCUMENT_ID,
            DocumentsContract.Document.COLUMN_DISPLAY_NAME,
            DocumentsContract.Document.COLUMN_MIME_TYPE,
            DocumentsContract.Document.COLUMN_SIZE,
            DocumentsContract.Document.COLUMN_LAST_MODIFIED
        )
        val isStatusFolder = parentPath.contains(".Statuses", ignoreCase = true)

        runCatching {
            context.contentResolver.query(childrenUri, projection, null, null, null)?.use { cursor ->
                val idIdx = cursor.getColumnIndexOrThrow(DocumentsContract.Document.COLUMN_DOCUMENT_ID)
                val nameIdx = cursor.getColumnIndexOrThrow(DocumentsContract.Document.COLUMN_DISPLAY_NAME)
                val mimeIdx = cursor.getColumnIndexOrThrow(DocumentsContract.Document.COLUMN_MIME_TYPE)
                val sizeIdx = cursor.getColumnIndexOrThrow(DocumentsContract.Document.COLUMN_SIZE)
                val modIdx = cursor.getColumnIndexOrThrow(DocumentsContract.Document.COLUMN_LAST_MODIFIED)

                while (cursor.moveToNext() && counter[0] < 500) {
                    val childId = cursor.getString(idIdx) ?: continue
                    val childName = cursor.getString(nameIdx) ?: continue
                    val childMime = cursor.getString(mimeIdx) ?: ""
                    val childSize = cursor.getLong(sizeIdx)
                    val childMod = cursor.getLong(modIdx)

                    if (childMime == DocumentsContract.Document.MIME_TYPE_DIR) {
                        val skip = childName.equals("Sent", ignoreCase = true) ||
                            childName.equals("Private", ignoreCase = true) ||
                            (childName.startsWith(".") && !childName.equals(".Statuses", ignoreCase = true))
                        if (!skip) {
                            scanSafDocumentTree(
                                context = context,
                                treeUri = treeUri,
                                parentDocId = childId,
                                parentPath = "$parentPath/$childName",
                                maxDepth = maxDepth - 1,
                                counter = counter,
                                out = out,
                                seenKeys = seenKeys
                            )
                        }
                    } else if (!childName.startsWith(".") && childName != ".nomedia") {
                        val cat = inferCategory(childName, parentPath, childMime) ?: continue
                        val resolvedMime = childMime.ifBlank { inferMimeType(childName, cat) }
                        val isVid = cat == MediaCategory.VIDEO || (cat == MediaCategory.GIF && resolvedMime.startsWith("video/"))
                        val key = "${cat.name}_${childName}_$childSize"
                        if (seenKeys.add(key)) {
                            val docUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, childId)
                            out.add(
                                LocalMediaItem(
                                    id = "saf_${childId.hashCode()}",
                                    name = childName,
                                    uri = docUri,
                                    mimeType = resolvedMime,
                                    category = cat,
                                    isVideo = isVid,
                                    isStatus = isStatusFolder,
                                    sizeBytes = childSize,
                                    lastModifiedMs = if (childMod > 0L) childMod else System.currentTimeMillis()
                                )
                            )
                            counter[0]++
                        }
                    }
                }
            }
        }
    }

    private fun scanAppLocalCapturedDir(
        context: Context,
        rootDirName: String,
        isStatusDir: Boolean,
        out: MutableList<LocalMediaItem>,
        seenKeys: HashSet<String>
    ) {
        val baseDir = File(context.filesDir, rootDirName)
        if (!baseDir.exists() || !baseDir.isDirectory) return
        if (isStatusDir) {
            scanDirectoryFiles(baseDir, null, isStatus = true, maxDepth = 1, out = out, seenKeys = seenKeys)
            return
        }
        MediaCategory.entries.forEach { cat ->
            val sub = File(baseDir, cat.name.lowercase(Locale.ROOT))
            scanDirectoryFiles(sub, cat, isStatus = false, maxDepth = 2, out = out, seenKeys = seenKeys)
        }
    }

    private fun scanDirectoryFiles(
        dir: File,
        forcedCategory: MediaCategory?,
        isStatus: Boolean,
        maxDepth: Int,
        out: MutableList<LocalMediaItem>,
        seenKeys: HashSet<String>
    ) {
        if (maxDepth < 0) return
        runCatching {
            if (!dir.exists() || !dir.isDirectory) return
            dir.listFiles()?.forEach { file ->
                if (file.isDirectory) {
                    if (!file.name.startsWith(".") && file.name != "Sent" && file.name != "Private") {
                        scanDirectoryFiles(file, forcedCategory, isStatus, maxDepth - 1, out, seenKeys)
                    }
                } else if (file.isFile && !file.name.startsWith(".") && file.name != ".nomedia") {
                    val lowerName = file.name.lowercase(Locale.ROOT)
                    if (lowerName.endsWith(".tmp") || lowerName.startsWith("thumb_")) return@forEach
                    val extCat = inferCategory(file.name, "", null)
                    if (forcedCategory == MediaCategory.VIDEO && extCat != MediaCategory.VIDEO) return@forEach
                    if (forcedCategory == MediaCategory.PHOTO && extCat != MediaCategory.PHOTO) return@forEach
                    if (forcedCategory == MediaCategory.GIF && extCat != MediaCategory.GIF && extCat != MediaCategory.VIDEO) return@forEach
                    val cat = forcedCategory ?: inferCategory(file.name, dir.absolutePath, null) ?: return@forEach
                    val key = "${cat.name}_${file.name}_${file.length()}"
                    if (seenKeys.add(key)) {
                        val isVid = cat == MediaCategory.VIDEO || (cat == MediaCategory.GIF && lowerName.endsWith(".mp4"))
                        out.add(
                            LocalMediaItem(
                                id = "file_${file.absolutePath.hashCode()}",
                                name = file.name,
                                uri = Uri.fromFile(file),
                                mimeType = inferMimeType(file.name, cat),
                                category = cat,
                                isVideo = isVid,
                                isStatus = isStatus,
                                sizeBytes = file.length(),
                                lastModifiedMs = file.lastModified()
                            )
                        )
                    }
                }
            }
        }
    }

    private fun queryMediaStoreCollection(
        context: Context,
        collection: Uri,
        defaultCategory: MediaCategory,
        out: MutableList<LocalMediaItem>,
        seenKeys: HashSet<String>
    ) {
        val pathColumn = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            MediaStore.MediaColumns.RELATIVE_PATH
        } else {
            @Suppress("DEPRECATION")
            MediaStore.MediaColumns.DATA
        }

        val isVideoCollection = collection == MediaStore.Video.Media.EXTERNAL_CONTENT_URI
        val baseProjection = mutableListOf(
            MediaStore.MediaColumns._ID,
            MediaStore.MediaColumns.DISPLAY_NAME,
            MediaStore.MediaColumns.MIME_TYPE,
            MediaStore.MediaColumns.SIZE,
            MediaStore.MediaColumns.DATE_MODIFIED,
            pathColumn
        )
        if (isVideoCollection) {
            baseProjection.add(MediaStore.Video.VideoColumns.DURATION)
        }
        val projection = baseProjection.toTypedArray()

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
                val durCol = if (isVideoCollection) cursor.getColumnIndex(MediaStore.Video.VideoColumns.DURATION) else -1

                var count = 0
                while (cursor.moveToNext() && count < 300) {
                    val id = cursor.getLong(idCol)
                    val name = cursor.getString(nameCol) ?: continue
                    val mime = cursor.getString(mimeCol) ?: ""
                    val size = cursor.getLong(sizeCol)
                    val dateSec = cursor.getLong(dateCol)
                    val relPath = cursor.getString(pathCol) ?: ""
                    val durMs = if (durCol >= 0) cursor.getLong(durCol).coerceAtLeast(0L) else 0L
                    val cat = inferCategory(name, relPath, mime) ?: defaultCategory
                    val resolvedMime = mime.ifBlank { inferMimeType(name, cat) }
                    val isVid = cat == MediaCategory.VIDEO || (cat == MediaCategory.GIF && resolvedMime.startsWith("video/"))
                    val contentUri = ContentUris.withAppendedId(collection, id)
                    val key = "${cat.name}_${name}_$size"
                    if (seenKeys.add(key)) {
                        out.add(
                            LocalMediaItem(
                                id = "ms_${cat.name}_$id",
                                name = name,
                                uri = contentUri,
                                mimeType = resolvedMime,
                                category = cat,
                                isVideo = isVid,
                                isStatus = relPath.contains(".Statuses", ignoreCase = true),
                                sizeBytes = size,
                                lastModifiedMs = dateSec * 1000L,
                                durationMs = durMs
                            )
                        )
                        count++
                    }
                }
            }
        }
    }

    suspend fun readVideoDurationMs(context: Context, uri: Uri): Long = withContext(Dispatchers.IO) {
        val retriever = MediaMetadataRetriever()
        try {
            if (uri.scheme == "file" && uri.path != null) {
                retriever.setDataSource(uri.path)
            } else {
                retriever.setDataSource(context, uri)
            }
            retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull() ?: 0L
        } catch (_: Throwable) {
            0L
        } finally {
            runCatching { retriever.release() }
        }
    }

    fun inferCategory(fileName: String, path: String, mimeType: String?): MediaCategory? {
        val lowerName = fileName.lowercase(Locale.ROOT)
        val lowerPath = path.lowercase(Locale.ROOT)
        val lowerMime = mimeType?.lowercase(Locale.ROOT).orEmpty()

        return when {
            lowerPath.contains("sticker") || lowerName.endsWith(".webp") || lowerMime == "image/webp" -> MediaCategory.STICKER
            lowerPath.contains("animated gif") || lowerName.endsWith(".gif") || lowerMime == "image/gif" -> MediaCategory.GIF
            lowerPath.contains("voice note") || lowerName.startsWith("ptt-") || lowerName.endsWith(".opus") -> MediaCategory.VOICE_NOTE
            lowerPath.contains("audio") || lowerMime.startsWith("audio/") ||
                lowerName.endsWith(".mp3") || lowerName.endsWith(".m4a") ||
                lowerName.endsWith(".aac") || lowerName.endsWith(".ogg") || lowerName.endsWith(".wav") -> MediaCategory.AUDIO
            lowerPath.contains("document") || lowerMime.startsWith("application/") || lowerMime.startsWith("text/") ||
                lowerName.endsWith(".pdf") || lowerName.endsWith(".doc") || lowerName.endsWith(".docx") ||
                lowerName.endsWith(".xls") || lowerName.endsWith(".xlsx") || lowerName.endsWith(".ppt") ||
                lowerName.endsWith(".pptx") || lowerName.endsWith(".txt") || lowerName.endsWith(".zip") ||
                lowerName.endsWith(".rar") -> MediaCategory.DOCUMENT
            lowerMime.startsWith("video/") || lowerName.endsWith(".mp4") ||
                lowerName.endsWith(".3gp") || lowerName.endsWith(".mkv") -> MediaCategory.VIDEO
            lowerMime.startsWith("image/") || lowerName.endsWith(".jpg") ||
                lowerName.endsWith(".jpeg") || lowerName.endsWith(".png") -> MediaCategory.PHOTO
            else -> null
        }
    }

    fun inferMimeType(fileName: String, category: MediaCategory): String {
        val lower = fileName.lowercase(Locale.ROOT)
        return when {
            lower.endsWith(".pdf") -> "application/pdf"
            lower.endsWith(".txt") -> "text/plain"
            lower.endsWith(".webp") -> "image/webp"
            lower.endsWith(".gif") -> "image/gif"
            lower.endsWith(".png") -> "image/png"
            lower.endsWith(".mp4") -> "video/mp4"
            lower.endsWith(".mp3") -> "audio/mpeg"
            lower.endsWith(".m4a") -> "audio/mp4"
            lower.endsWith(".ogg") || lower.endsWith(".opus") -> "audio/ogg"
            category == MediaCategory.VIDEO -> "video/mp4"
            category == MediaCategory.AUDIO || category == MediaCategory.VOICE_NOTE -> "audio/*"
            category == MediaCategory.DOCUMENT -> "application/octet-stream"
            category == MediaCategory.STICKER -> "image/webp"
            category == MediaCategory.GIF -> "image/gif"
            else -> "image/jpeg"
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
                val collection = when {
                    item.isVideo -> MediaStore.Video.Media.EXTERNAL_CONTENT_URI
                    item.category == MediaCategory.AUDIO || item.category == MediaCategory.VOICE_NOTE ->
                        MediaStore.Audio.Media.EXTERNAL_CONTENT_URI
                    item.category == MediaCategory.DOCUMENT ->
                        MediaStore.Downloads.EXTERNAL_CONTENT_URI
                    else -> MediaStore.Images.Media.EXTERNAL_CONTENT_URI
                }
                val relativeDir = when {
                    item.isVideo -> "${Environment.DIRECTORY_MOVIES}/SAVERLY"
                    item.category == MediaCategory.AUDIO || item.category == MediaCategory.VOICE_NOTE ->
                        "${Environment.DIRECTORY_MUSIC}/SAVERLY"
                    item.category == MediaCategory.DOCUMENT ->
                        "${Environment.DIRECTORY_DOWNLOADS}/SAVERLY"
                    else -> "${Environment.DIRECTORY_PICTURES}/SAVERLY"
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
                    when {
                        item.isVideo -> Environment.DIRECTORY_MOVIES
                        item.category == MediaCategory.AUDIO || item.category == MediaCategory.VOICE_NOTE ->
                            Environment.DIRECTORY_MUSIC
                        item.category == MediaCategory.DOCUMENT ->
                            Environment.DIRECTORY_DOWNLOADS
                        else -> Environment.DIRECTORY_PICTURES
                    }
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
