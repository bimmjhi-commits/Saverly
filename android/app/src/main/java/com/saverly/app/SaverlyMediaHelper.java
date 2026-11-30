package com.saverly.app;

import android.Manifest;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.content.UriPermission;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.MediaMetadataRetriever;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.DocumentsContract;
import android.provider.Settings;
import android.util.Base64;

import androidx.biometric.BiometricManager;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

public class SaverlyMediaHelper {

    public static boolean isNotificationListenerEnabled(Context context) {
        String flat = Settings.Secure.getString(
            context.getContentResolver(),
            "enabled_notification_listeners"
        );
        return flat != null && flat.contains(context.getPackageName());
    }

    public static boolean hasAllFilesAccess(Context context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            return Environment.isExternalStorageManager();
        }
        return ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.READ_EXTERNAL_STORAGE
        ) == PackageManager.PERMISSION_GRANTED;
    }

    public static boolean hasPostNotificationsPermission(Context context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            return ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED;
        }
        return true;
    }

    public static boolean hasContactsPermission(Context context) {
        return ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.READ_CONTACTS
        ) == PackageManager.PERMISSION_GRANTED;
    }

    public static boolean hasSafStatusesPermission(Context context) {
        String saved = SaverlyNativeStore.getInstance(context).getSafStatusesUri();
        if (saved == null || saved.trim().isEmpty()) return false;
        try {
            List<UriPermission> perms = context.getContentResolver().getPersistedUriPermissions();
            for (UriPermission perm : perms) {
                if (perm.isReadPermission() && saved.equals(perm.getUri().toString())) {
                    return true;
                }
            }
        } catch (Exception ignored) {
        }
        return false;
    }

    public static String getBiometricStatus(Context context) {
        try {
            BiometricManager bm = BiometricManager.from(context);
            int res = bm.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG);
            if (res == BiometricManager.BIOMETRIC_SUCCESS) {
                return "AVAILABLE";
            }
            if (res == BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED) {
                return "NONE_ENROLLED";
            }
        } catch (Exception ignored) {
        }
        return "UNSUPPORTED";
    }

    public static JSONArray scanWhatsAppStatuses(Context context) {
        File root = Environment.getExternalStorageDirectory();
        String[] statusPaths = new String[]{
            "Android/media/com.whatsapp/WhatsApp/Media/.Statuses",
            "WhatsApp/Media/.Statuses",
            "Android/media/com.whatsapp.w4b/WhatsApp Business/Media/.Statuses",
            "WhatsApp Business/Media/.Statuses",
            "Android/media/com.gbwhatsapp/GBWhatsApp/Media/.Statuses",
            "GBWhatsApp/Media/.Statuses"
        };

        List<File> foundFiles = new ArrayList<>();
        Set<String> seenPaths = new HashSet<>();
        Set<String> seenNames = new HashSet<>();

        for (String rel : statusPaths) {
            File dir = new File(root, rel);
            collectFiles(dir, 1, foundFiles, seenPaths, true, null);
        }

        Collections.sort(foundFiles, (a, b) -> Long.compare(b.lastModified(), a.lastModified()));
        JSONArray arr = toJsonArray(foundFiles, true, null);
        for (File f : foundFiles) {
            seenNames.add(f.getName());
        }

        if (context != null && hasSafStatusesPermission(context)) {
            appendSafStatusItems(context, arr, seenNames);
        }
        return arr;
    }

    private static void appendSafStatusItems(Context context, JSONArray out, Set<String> seenNames) {
        String saved = SaverlyNativeStore.getInstance(context).getSafStatusesUri();
        if (saved == null || saved.isEmpty()) return;
        Cursor cursor = null;
        try {
            Uri treeUri = Uri.parse(saved);
            String docId = DocumentsContract.getTreeDocumentId(treeUri);
            Uri childrenUri = DocumentsContract.buildChildDocumentsUriUsingTree(treeUri, docId);
            ContentResolver cr = context.getContentResolver();
            cursor = cr.query(
                childrenUri,
                new String[]{
                    DocumentsContract.Document.COLUMN_DOCUMENT_ID,
                    DocumentsContract.Document.COLUMN_DISPLAY_NAME,
                    DocumentsContract.Document.COLUMN_MIME_TYPE,
                    DocumentsContract.Document.COLUMN_SIZE,
                    DocumentsContract.Document.COLUMN_LAST_MODIFIED
                },
                null,
                null,
                null
            );
            if (cursor != null) {
                while (cursor.moveToNext()) {
                    String childDocId = cursor.getString(0);
                    String name = cursor.getString(1);
                    String mime = cursor.getString(2);
                    long size = cursor.getLong(3);
                    long modified = cursor.getLong(4);
                    if (name == null || name.startsWith(".") || ".nomedia".equalsIgnoreCase(name)) continue;
                    if (seenNames.contains(name)) continue;
                    if (!isStatusMediaFile(name)) continue;

                    Uri docUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, childDocId);
                    String lower = name.toLowerCase(Locale.ROOT);
                    boolean isVideo = (mime != null && mime.startsWith("video/"))
                        || lower.endsWith(".mp4") || lower.endsWith(".3gp")
                        || lower.endsWith(".mkv") || lower.endsWith(".webm");

                    JSONObject obj = new JSONObject();
                    obj.put("id", "saf_" + childDocId.hashCode() + "_" + modified);
                    obj.put("name", name);
                    obj.put("filePath", docUri.toString());
                    obj.put("fileUri", docUri.toString());
                    obj.put("mimeType", mime != null && !mime.isEmpty() ? mime : resolveMimeType(lower, isVideo ? "VIDEO" : "PHOTO"));
                    obj.put("isVideo", isVideo);
                    obj.put("isStatus", true);
                    obj.put("category", isVideo ? "VIDEO" : "PHOTO");
                    obj.put("sizeBytes", size);
                    obj.put("lastModifiedMs", modified > 0 ? modified : System.currentTimeMillis());
                    out.put(obj);
                    seenNames.add(name);
                }
            }
        } catch (Exception ignored) {
        } finally {
            if (cursor != null) {
                cursor.close();
            }
        }
    }

    public static JSONArray scanAllWhatsAppMedia() {
        File root = Environment.getExternalStorageDirectory();
        List<JSONObject> items = new ArrayList<>();
        Set<String> seenPaths = new HashSet<>();

        String[] waBases = new String[]{
            "Android/media/com.whatsapp/WhatsApp/Media",
            "WhatsApp/Media",
            "Android/media/com.whatsapp.w4b/WhatsApp Business/Media",
            "WhatsApp Business/Media",
            "Android/media/com.gbwhatsapp/GBWhatsApp/Media",
            "GBWhatsApp/Media"
        };

        for (String base : waBases) {
            addCategoryFiles(new File(root, base + "/WhatsApp Images"), 2, "PHOTO", items, seenPaths);
            addCategoryFiles(new File(root, base + "/WhatsApp Video"), 2, "VIDEO", items, seenPaths);
            addCategoryFiles(new File(root, base + "/WhatsApp Stickers"), 2, "STICKER", items, seenPaths);
            addCategoryFiles(new File(root, base + "/WhatsApp Animated Gifs"), 2, "GIF", items, seenPaths);
            addCategoryFiles(new File(root, base + "/WhatsApp Audio"), 2, "AUDIO", items, seenPaths);
            addCategoryFiles(new File(root, base + "/WhatsApp Voice Notes"), 3, "VOICE", items, seenPaths);
            addCategoryFiles(new File(root, base + "/WhatsApp Documents"), 2, "DOC", items, seenPaths);
            addCategoryFiles(new File(root, base + "/WhatsApp Profile Photos"), 2, "PROFILE", items, seenPaths);

            // WhatsApp Business & GBWhatsApp folder naming variants
            addCategoryFiles(new File(root, base + "/WhatsApp Business Images"), 2, "PHOTO", items, seenPaths);
            addCategoryFiles(new File(root, base + "/WhatsApp Business Video"), 2, "VIDEO", items, seenPaths);
            addCategoryFiles(new File(root, base + "/WhatsApp Business Stickers"), 2, "STICKER", items, seenPaths);
            addCategoryFiles(new File(root, base + "/WhatsApp Business Animated Gifs"), 2, "GIF", items, seenPaths);
            addCategoryFiles(new File(root, base + "/WhatsApp Business Audio"), 2, "AUDIO", items, seenPaths);
            addCategoryFiles(new File(root, base + "/WhatsApp Business Voice Notes"), 3, "VOICE", items, seenPaths);
            addCategoryFiles(new File(root, base + "/WhatsApp Business Documents"), 2, "DOC", items, seenPaths);
            addCategoryFiles(new File(root, base + "/WhatsApp Business Profile Photos"), 2, "PROFILE", items, seenPaths);
        }

        // Also include saved Saverly Stickers
        File saverlyStickers = new File(
            Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES),
            "Saverly/Stickers"
        );
        addCategoryFiles(saverlyStickers, 1, "STICKER", items, seenPaths);

        // Include saved Saverly Photos & Videos
        File saverlyPics = new File(
            Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES),
            "Saverly"
        );
        addCategoryFiles(saverlyPics, 1, "PHOTO", items, seenPaths);

        File saverlyMovies = new File(
            Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_MOVIES),
            "Saverly"
        );
        addCategoryFiles(saverlyMovies, 1, "VIDEO", items, seenPaths);

        Collections.sort(items, (a, b) -> Long.compare(
            b.optLong("lastModifiedMs", 0L),
            a.optLong("lastModifiedMs", 0L)
        ));

        JSONArray arr = new JSONArray();
        for (JSONObject obj : items) {
            arr.put(obj);
        }
        return arr;
    }

    private static void addCategoryFiles(
        File dir,
        int maxDepth,
        String forcedCategory,
        List<JSONObject> out,
        Set<String> seenPaths
    ) {
        List<File> files = new ArrayList<>();
        collectFiles(dir, maxDepth, files, seenPaths, false, forcedCategory);
        for (File f : files) {
            JSONObject obj = buildFileJson(f, false, forcedCategory);
            if (obj != null) {
                out.add(obj);
            }
        }
    }

    private static void collectFiles(
        File dir,
        int depthRemaining,
        List<File> out,
        Set<String> seenPaths,
        boolean statusOnly,
        String forcedCategory
    ) {
        if (dir == null || !dir.exists() || !dir.isDirectory() || depthRemaining < 0) return;
        File[] children = dir.listFiles();
        if (children == null) return;

        for (File child : children) {
            if (child.isDirectory()) {
                if ("Sent".equalsIgnoreCase(child.getName()) || "Private".equalsIgnoreCase(child.getName())) {
                    continue;
                }
                if (depthRemaining > 0) {
                    collectFiles(child, depthRemaining - 1, out, seenPaths, statusOnly, forcedCategory);
                }
                continue;
            }
            String name = child.getName();
            if (name.startsWith(".") || ".nomedia".equalsIgnoreCase(name)) continue;
            if (child.length() <= 0) continue;

            if (statusOnly && !isStatusMediaFile(name)) continue;
            if (!statusOnly && !matchesCategoryFile(name, forcedCategory)) continue;

            String abs = child.getAbsolutePath();
            if (seenPaths.add(abs)) {
                out.add(child);
            }
        }
    }

    private static boolean isStatusMediaFile(String name) {
        String lower = name.toLowerCase(Locale.ROOT);
        return lower.endsWith(".jpg")
            || lower.endsWith(".jpeg")
            || lower.endsWith(".png")
            || lower.endsWith(".mp4")
            || lower.endsWith(".3gp")
            || lower.endsWith(".mkv")
            || lower.endsWith(".webm");
    }

    private static boolean matchesCategoryFile(String name, String category) {
        String lower = name.toLowerCase(Locale.ROOT);
        if (category == null) return true;
        switch (category) {
            case "PHOTO":
            case "PROFILE":
                return lower.endsWith(".jpg") || lower.endsWith(".jpeg") || lower.endsWith(".png");
            case "VIDEO":
                return lower.endsWith(".mp4") || lower.endsWith(".3gp") || lower.endsWith(".mkv") || lower.endsWith(".webm");
            case "STICKER":
                return lower.endsWith(".webp") || lower.endsWith(".png");
            case "GIF":
                return lower.endsWith(".gif") || lower.endsWith(".mp4");
            case "AUDIO":
                return lower.endsWith(".mp3") || lower.endsWith(".m4a") || lower.endsWith(".aac")
                    || lower.endsWith(".wav") || lower.endsWith(".ogg");
            case "VOICE":
                return lower.endsWith(".opus") || lower.endsWith(".oga") || lower.endsWith(".ogg")
                    || lower.endsWith(".m4a") || lower.endsWith(".amr");
            case "DOC":
                return lower.endsWith(".pdf") || lower.endsWith(".doc") || lower.endsWith(".docx")
                    || lower.endsWith(".txt") || lower.endsWith(".xls") || lower.endsWith(".xlsx")
                    || lower.endsWith(".ppt") || lower.endsWith(".pptx") || lower.endsWith(".zip");
            default:
                return true;
        }
    }

    private static JSONArray toJsonArray(List<File> files, boolean isStatus, String forcedCategory) {
        JSONArray arr = new JSONArray();
        for (File f : files) {
            JSONObject obj = buildFileJson(f, isStatus, forcedCategory);
            if (obj != null) {
                arr.put(obj);
            }
        }
        return arr;
    }

    private static JSONObject buildFileJson(File file, boolean isStatus, String forcedCategory) {
        try {
            String name = file.getName();
            String lower = name.toLowerCase(Locale.ROOT);
            boolean isVideo = "VIDEO".equals(forcedCategory)
                || (forcedCategory == null && (lower.endsWith(".mp4") || lower.endsWith(".3gp") || lower.endsWith(".mkv") || lower.endsWith(".webm")));

            String category = forcedCategory != null ? forcedCategory : (isVideo ? "VIDEO" : "PHOTO");
            String mimeType = resolveMimeType(lower, category);

            JSONObject obj = new JSONObject();
            obj.put("id", (isStatus ? "status_" : "media_") + file.getAbsolutePath().hashCode() + "_" + file.lastModified());
            obj.put("name", name);
            obj.put("filePath", file.getAbsolutePath());
            obj.put("fileUri", Uri.fromFile(file).toString());
            obj.put("mimeType", mimeType);
            obj.put("isVideo", isVideo);
            obj.put("isStatus", isStatus);
            obj.put("category", category);
            obj.put("sizeBytes", file.length());
            obj.put("lastModifiedMs", file.lastModified());

            if (isVideo) {
                double durSec = extractVideoDurationSec(file);
                if (durSec > 0) {
                    obj.put("durationSec", durSec);
                }
            }
            return obj;
        } catch (Exception ignored) {
            return null;
        }
    }

    private static double extractVideoDurationSec(File file) {
        MediaMetadataRetriever retriever = new MediaMetadataRetriever();
        try {
            retriever.setDataSource(file.getAbsolutePath());
            String durMs = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION);
            if (durMs != null) {
                return Long.parseLong(durMs) / 1000.0;
            }
        } catch (Exception ignored) {
        } finally {
            try {
                retriever.release();
            } catch (Exception ignored) {
            }
        }
        return 0;
    }

    private static String resolveMimeType(String lowerName, String category) {
        if (lowerName.endsWith(".mp4") || "VIDEO".equals(category)) return "video/mp4";
        if (lowerName.endsWith(".3gp")) return "video/3gpp";
        if (lowerName.endsWith(".mkv")) return "video/x-matroska";
        if (lowerName.endsWith(".webm")) return "video/webm";
        if (lowerName.endsWith(".gif")) return "image/gif";
        if (lowerName.endsWith(".webp")) return "image/webp";
        if (lowerName.endsWith(".png")) return "image/png";
        if (lowerName.endsWith(".opus") || lowerName.endsWith(".oga") || lowerName.endsWith(".ogg")) return "audio/ogg";
        if (lowerName.endsWith(".mp3")) return "audio/mpeg";
        if (lowerName.endsWith(".m4a")) return "audio/mp4";
        if (lowerName.endsWith(".wav")) return "audio/wav";
        if (lowerName.endsWith(".pdf")) return "application/pdf";
        if (lowerName.endsWith(".txt")) return "text/plain";
        if (lowerName.endsWith(".doc") || lowerName.endsWith(".docx")) return "application/msword";
        return "image/jpeg";
    }

    public static File copyMediaToSaverlyFolder(Context context, String sourcePath, String fileName, boolean isVideo) throws Exception {
        File baseDir = Environment.getExternalStoragePublicDirectory(
            isVideo ? Environment.DIRECTORY_MOVIES : Environment.DIRECTORY_PICTURES
        );
        File targetDir = new File(baseDir, "Saverly");
        if (!targetDir.exists() && !targetDir.mkdirs()) {
            throw new IllegalStateException("Gagal membuat folder Saverly.");
        }

        boolean isContentUri = sourcePath != null && sourcePath.startsWith("content://");
        File src = isContentUri ? null : new File(sourcePath);
        if (!isContentUri && (src == null || !src.exists())) {
            throw new IllegalArgumentException("File sumber tidak ditemukan: " + sourcePath);
        }

        String safeName = (fileName != null && !fileName.trim().isEmpty())
            ? fileName
            : (src != null ? src.getName() : ("media_" + System.currentTimeMillis() + (isVideo ? ".mp4" : ".jpg")));
        File dst = new File(targetDir, "SAVERLY_" + safeName);

        InputStream rawIn = isContentUri
            ? context.getContentResolver().openInputStream(Uri.parse(sourcePath))
            : new FileInputStream(src);
        if (rawIn == null) {
            throw new IllegalStateException("Gagal membuka file sumber.");
        }

        try (InputStream in = rawIn; OutputStream out = new FileOutputStream(dst)) {
            byte[] buf = new byte[8192];
            int len;
            while ((len = in.read(buf)) > 0) {
                out.write(buf, 0, len);
            }
            out.flush();
        }

        MediaScannerConnection.scanFile(
            context,
            new String[]{dst.getAbsolutePath()},
            null,
            null
        );
        return dst;
    }

    public static File saveStickerDataUrl(Context context, String fileName, String dataUrl) throws Exception {
        int commaIdx = dataUrl.indexOf(',');
        String base64 = commaIdx >= 0 ? dataUrl.substring(commaIdx + 1) : dataUrl;
        byte[] bytes = Base64.decode(base64, Base64.DEFAULT);

        File baseDir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES);
        File stickerDir = new File(baseDir, "Saverly/Stickers");
        if (!stickerDir.exists() && !stickerDir.mkdirs()) {
            throw new IllegalStateException("Gagal membuat folder Saverly/Stickers.");
        }

        File dst = new File(stickerDir, fileName);
        try (OutputStream out = new FileOutputStream(dst)) {
            out.write(bytes);
            out.flush();
        }

        MediaScannerConnection.scanFile(
            context,
            new String[]{dst.getAbsolutePath()},
            null,
            null
        );
        return dst;
    }

    public static void shareLocalFile(Context context, String sourcePath, String mimeType) {
        Uri uri;
        if (sourcePath != null && sourcePath.startsWith("content://")) {
            uri = Uri.parse(sourcePath);
        } else {
            File file = new File(sourcePath);
            if (!file.exists()) return;
            uri = FileProvider.getUriForFile(
                context,
                context.getPackageName() + ".fileprovider",
                file
            );
        }
        Intent shareIntent = new Intent(Intent.ACTION_SEND);
        shareIntent.setType(mimeType != null && !mimeType.isEmpty() ? mimeType : "*/*");
        shareIntent.putExtra(Intent.EXTRA_STREAM, uri);
        shareIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        Intent chooser = Intent.createChooser(shareIntent, "Bagikan Media SAVERLY");
        chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        context.startActivity(chooser);
    }

    public static File exportChatText(Context context, String fileName, String content) throws Exception {
        File baseDir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOCUMENTS);
        File targetDir = new File(baseDir, "Saverly");
        if (!targetDir.exists() && !targetDir.mkdirs()) {
            File fallbackBase = context.getExternalFilesDir(Environment.DIRECTORY_DOCUMENTS);
            targetDir = new File(fallbackBase != null ? fallbackBase : context.getFilesDir(), "Saverly");
            if (!targetDir.exists()) {
                targetDir.mkdirs();
            }
        }

        String safeName = (fileName != null && !fileName.trim().isEmpty())
            ? fileName.replaceAll("[^a-zA-Z0-9._-]", "_")
            : ("SAVERLY_CHAT_" + System.currentTimeMillis() + ".txt");
        File dst = new File(targetDir, safeName);
        try (OutputStream out = new FileOutputStream(dst)) {
            out.write(content.getBytes(java.nio.charset.StandardCharsets.UTF_8));
            out.flush();
        }
        MediaScannerConnection.scanFile(
            context,
            new String[]{dst.getAbsolutePath()},
            new String[]{"text/plain"},
            null
        );
        return dst;
    }

    public static void sharePlainText(Context context, String title, String content) {
        Intent shareIntent = new Intent(Intent.ACTION_SEND);
        shareIntent.setType("text/plain");
        shareIntent.putExtra(Intent.EXTRA_SUBJECT, title);
        shareIntent.putExtra(Intent.EXTRA_TEXT, content);
        shareIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        Intent chooser = Intent.createChooser(shareIntent, title);
        chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        context.startActivity(chooser);
    }

    public static synchronized int autoSaveNewWhatsAppStatuses(Context context) {
        if (context == null) return 0;
        SaverlyNativeStore store = SaverlyNativeStore.getInstance(context);
        if (!store.isAutoStatusViewEnabled()) return 0;

        String mediaType = store.getAutoSvMediaType(); // PHOTO | VIDEO | BOTH
        String folderMode = store.getAutoSvFolderMode(); // DEFAULT | CUSTOM
        String customTreeUriStr = store.getAutoSvCustomFolderUri();
        String quality = store.getAutoSvQuality(); // ORIGINAL | COMPRESSED

        JSONArray statuses = scanWhatsAppStatuses(context);
        if (statuses == null || statuses.length() == 0) return 0;

        int savedCount = 0;
        for (int i = 0; i < statuses.length(); i++) {
            JSONObject item = statuses.optJSONObject(i);
            if (item == null) continue;
            boolean isVideo = item.optBoolean("isVideo", false);
            if ("PHOTO".equals(mediaType) && isVideo) continue;
            if ("VIDEO".equals(mediaType) && !isVideo) continue;

            String name = item.optString("name", "");
            long lastModified = item.optLong("lastModifiedMs", 0L);
            String sourcePath = item.optString("filePath", "");
            String mimeType = item.optString("mimeType", isVideo ? "video/mp4" : "image/jpeg");
            if (name.isEmpty() || sourcePath.isEmpty()) continue;

            String sourceId = name + "_" + lastModified;
            if (store.hasAutoSavedSourceId(sourceId)) continue;

            try {
                String outFileName = "AUTOSV_" + name;
                String savedPath = null;
                long savedSize = 0L;

                byte[] compressedBytes = null;
                if (!isVideo && "COMPRESSED".equals(quality)) {
                    compressedBytes = compressImageToJpegBytes(context, sourcePath);
                }

                if ("CUSTOM".equals(folderMode) && customTreeUriStr != null && !customTreeUriStr.isEmpty()) {
                    Uri treeUri = Uri.parse(customTreeUriStr);
                    String treeDocId = DocumentsContract.getTreeDocumentId(treeUri);
                    Uri parentDocUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, treeDocId);
                    Uri createdUri = DocumentsContract.createDocument(
                        context.getContentResolver(),
                        parentDocUri,
                        compressedBytes != null ? "image/jpeg" : mimeType,
                        compressedBytes != null ? replaceExtWithJpg(outFileName) : outFileName
                    );
                    if (createdUri != null) {
                        try (OutputStream out = context.getContentResolver().openOutputStream(createdUri)) {
                            if (out != null) {
                                if (compressedBytes != null) {
                                    out.write(compressedBytes);
                                    savedSize = compressedBytes.length;
                                } else {
                                    savedSize = copySourceToStream(context, sourcePath, out);
                                }
                                out.flush();
                            }
                        }
                        savedPath = createdUri.toString();
                    }
                }

                if (savedPath == null) {
                    File baseDir = Environment.getExternalStoragePublicDirectory(
                        isVideo ? Environment.DIRECTORY_MOVIES : Environment.DIRECTORY_PICTURES
                    );
                    File targetDir = new File(baseDir, "Saverly/AutoSV");
                    if (!targetDir.exists() && !targetDir.mkdirs()) {
                        File fallbackBase = context.getExternalFilesDir(
                            isVideo ? Environment.DIRECTORY_MOVIES : Environment.DIRECTORY_PICTURES
                        );
                        targetDir = new File(fallbackBase != null ? fallbackBase : context.getFilesDir(), "Saverly/AutoSV");
                        if (!targetDir.exists()) targetDir.mkdirs();
                    }
                    String finalName = compressedBytes != null ? replaceExtWithJpg(outFileName) : outFileName;
                    File dst = new File(targetDir, finalName);
                    try (OutputStream out = new FileOutputStream(dst)) {
                        if (compressedBytes != null) {
                            out.write(compressedBytes);
                            savedSize = compressedBytes.length;
                        } else {
                            savedSize = copySourceToStream(context, sourcePath, out);
                        }
                        out.flush();
                    }
                    MediaScannerConnection.scanFile(context, new String[]{dst.getAbsolutePath()}, null, null);
                    savedPath = dst.getAbsolutePath();
                }

                String creatorName = deriveStatusCreatorLabel(sourcePath);
                long savedNow = System.currentTimeMillis();
                String id = "asv_" + Math.abs(sourceId.hashCode()) + "_" + savedNow;
                store.recordAutoSavedStatus(
                    id,
                    sourceId,
                    outFileName,
                    creatorName,
                    isVideo,
                    compressedBytes != null ? "image/jpeg" : mimeType,
                    savedPath,
                    quality,
                    savedSize,
                    savedNow
                );
                savedCount++;
            } catch (Exception ignored) {
            }
        }
        return savedCount;
    }

    private static String deriveStatusCreatorLabel(String sourcePath) {
        if (sourcePath == null) return "Status WhatsApp";
        String lower = sourcePath.toLowerCase(Locale.ROOT);
        if (lower.contains("w4b") || lower.contains("business")) {
            return "Kontak WA Business";
        }
        if (lower.contains("gbwhatsapp")) {
            return "Kontak GBWhatsApp";
        }
        return "Kontak WhatsApp";
    }

    private static String replaceExtWithJpg(String name) {
        int dot = name.lastIndexOf('.');
        if (dot > 0) return name.substring(0, dot) + ".jpg";
        return name + ".jpg";
    }

    private static byte[] compressImageToJpegBytes(Context context, String sourcePath) {
        InputStream in = null;
        try {
            boolean isContentUri = sourcePath.startsWith("content://");
            in = isContentUri
                ? context.getContentResolver().openInputStream(Uri.parse(sourcePath))
                : new FileInputStream(new File(sourcePath));
            if (in == null) return null;
            Bitmap bmp = BitmapFactory.decodeStream(in);
            if (bmp == null) return null;

            int maxEdge = 1280;
            int w = bmp.getWidth();
            int h = bmp.getHeight();
            Bitmap scaled = bmp;
            if (w > maxEdge || h > maxEdge) {
                float ratio = Math.min((float) maxEdge / w, (float) maxEdge / h);
                scaled = Bitmap.createScaledBitmap(
                    bmp,
                    Math.max(1, Math.round(w * ratio)),
                    Math.max(1, Math.round(h * ratio)),
                    true
                );
            }
            ByteArrayOutputStream baos = new ByteArrayOutputStream();
            scaled.compress(Bitmap.CompressFormat.JPEG, 72, baos);
            if (scaled != bmp) scaled.recycle();
            bmp.recycle();
            return baos.toByteArray();
        } catch (Exception ignored) {
            return null;
        } finally {
            try {
                if (in != null) in.close();
            } catch (Exception ignored) {
            }
        }
    }

    private static long copySourceToStream(Context context, String sourcePath, OutputStream out) throws Exception {
        boolean isContentUri = sourcePath.startsWith("content://");
        InputStream in = isContentUri
            ? context.getContentResolver().openInputStream(Uri.parse(sourcePath))
            : new FileInputStream(new File(sourcePath));
        if (in == null) throw new IllegalStateException("Gagal membuka sumber status.");
        long total = 0L;
        try {
            byte[] buf = new byte[8192];
            int len;
            while ((len = in.read(buf)) > 0) {
                out.write(buf, 0, len);
                total += len;
            }
        } finally {
            in.close();
        }
        return total;
    }

    public static void deleteSavedStatusFile(Context context, String savedPath) {
        if (savedPath == null || savedPath.trim().isEmpty()) return;
        try {
            if (savedPath.startsWith("content://")) {
                DocumentsContract.deleteDocument(context.getContentResolver(), Uri.parse(savedPath));
            } else {
                File f = new File(savedPath);
                if (f.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    f.delete();
                }
            }
        } catch (Exception ignored) {
        }
    }
}
