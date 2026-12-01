package com.saverly.app;

import android.Manifest;
import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.Context;
import android.content.Intent;
import android.content.UriPermission;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.MediaMetadataRetriever;
import android.media.MediaScannerConnection;
import android.media.ThumbnailUtils;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.DocumentsContract;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Size;

import androidx.biometric.BiometricManager;
import androidx.core.app.NotificationManagerCompat;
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

    private static final int GRID_THUMB_MAX_EDGE = 300;

    public static boolean isNotificationListenerEnabled(Context context) {
        if (context == null) return false;
        try {
            Set<String> pkgs = NotificationManagerCompat.getEnabledListenerPackages(context);
            if (pkgs != null && pkgs.contains(context.getPackageName())) {
                return true;
            }
        } catch (Exception ignored) {
        }
        try {
            String flat = Settings.Secure.getString(
                context.getContentResolver(),
                "enabled_notification_listeners"
            );
            return flat != null && flat.contains(context.getPackageName());
        } catch (Exception ignored) {
            return false;
        }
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

    public static boolean hasReadMediaImagesPermission(Context context) {
        if (hasAllFilesAccess(context)) return true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            return ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.READ_MEDIA_IMAGES
            ) == PackageManager.PERMISSION_GRANTED;
        }
        return ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.READ_EXTERNAL_STORAGE
        ) == PackageManager.PERMISSION_GRANTED;
    }

    public static boolean hasReadMediaVideoPermission(Context context) {
        if (hasAllFilesAccess(context)) return true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            return ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.READ_MEDIA_VIDEO
            ) == PackageManager.PERMISSION_GRANTED;
        }
        return ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.READ_EXTERNAL_STORAGE
        ) == PackageManager.PERMISSION_GRANTED;
    }

    public static boolean hasAnyMediaAccess(Context context) {
        return hasAllFilesAccess(context)
            || hasReadMediaImagesPermission(context)
            || hasReadMediaVideoPermission(context);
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
        List<JSONObject> allItems = collectAllStatusJson(context);
        JSONArray arr = new JSONArray();
        for (JSONObject item : allItems) {
            arr.put(item);
        }
        return arr;
    }

    public static JSONObject scanWhatsAppStatusesPaged(Context context, int offset, int limit) {
        JSONObject result = new JSONObject();
        try {
            List<JSONObject> allItems = collectAllStatusJson(context);
            int total = allItems.size();
            int safeOffset = Math.max(0, Math.min(offset, total));
            int safeLimit = Math.max(1, Math.min(limit, 50));
            int end = Math.min(total, safeOffset + safeLimit);

            JSONArray pageArr = new JSONArray();
            for (int i = safeOffset; i < end; i++) {
                pageArr.put(allItems.get(i));
            }
            result.put("items", pageArr);
            result.put("totalCount", total);
            result.put("hasMore", end < total);
        } catch (Exception ignored) {
            try {
                result.put("items", new JSONArray());
                result.put("totalCount", 0);
                result.put("hasMore", false);
            } catch (Exception ignored2) {
            }
        }
        return result;
    }

    private static List<JSONObject> collectAllStatusJson(Context context) {
        File root = Environment.getExternalStorageDirectory();
        String[] statusPaths = new String[]{
            "Android/media/com.whatsapp/WhatsApp/Media/.Statuses",
            "WhatsApp/Media/.Statuses",
            "Android/media/com.whatsapp.w4b/WhatsApp Business/Media/.Statuses",
            "WhatsApp Business/Media/.Statuses"
        };

        List<File> foundFiles = new ArrayList<>();
        Set<String> seenPaths = new HashSet<>();
        Set<String> seenNames = new HashSet<>();

        for (String rel : statusPaths) {
            File dir = new File(root, rel);
            collectFiles(dir, 1, foundFiles, seenPaths, true, null);
        }

        List<JSONObject> items = new ArrayList<>(foundFiles.size());
        for (File f : foundFiles) {
            seenNames.add(f.getName());
            JSONObject obj = buildFileJson(context, f, true, null);
            if (obj != null) {
                items.add(obj);
            }
        }

        if (context != null && hasSafStatusesPermission(context)) {
            JSONArray safArr = new JSONArray();
            appendSafStatusItems(context, safArr, seenNames);
            for (int i = 0; i < safArr.length(); i++) {
                JSONObject safObj = safArr.optJSONObject(i);
                if (safObj != null) {
                    items.add(safObj);
                }
            }
        }

        Collections.sort(items, (a, b) -> Long.compare(
            b.optLong("lastModifiedMs", 0L),
            a.optLong("lastModifiedMs", 0L)
        ));
        return items;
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
                    String cachedThumb = isVideo
                        ? findCachedVideoThumbnailUri(context, docUri.toString())
                        : findCachedPhotoThumbnailUri(context, docUri.toString());
                    if (cachedThumb != null) {
                        obj.put("thumbnailUri", cachedThumb);
                    }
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
        return scanAllWhatsAppMedia(null);
    }

    public static JSONArray scanAllWhatsAppMedia(Context context) {
        File root = Environment.getExternalStorageDirectory();
        List<JSONObject> items = new ArrayList<>();
        Set<String> seenPaths = new HashSet<>();

        String[] waBases = new String[]{
            "Android/media/com.whatsapp/WhatsApp/Media",
            "WhatsApp/Media",
            "Android/media/com.whatsapp.w4b/WhatsApp Business/Media",
            "WhatsApp Business/Media"
        };

        for (String base : waBases) {
            addCategoryFiles(context, new File(root, base + "/WhatsApp Images"), 2, "PHOTO", items, seenPaths);
            addCategoryFiles(context, new File(root, base + "/WhatsApp Video"), 2, "VIDEO", items, seenPaths);
            addCategoryFiles(context, new File(root, base + "/WhatsApp Stickers"), 2, "STICKER", items, seenPaths);
            addCategoryFiles(context, new File(root, base + "/.Stickers"), 2, "STICKER", items, seenPaths);
            addCategoryFiles(context, new File(root, base + "/WhatsApp Animated Gifs"), 2, "GIF", items, seenPaths);
            addCategoryFiles(context, new File(root, base + "/WhatsApp Audio"), 2, "AUDIO", items, seenPaths);
            addCategoryFiles(context, new File(root, base + "/WhatsApp Voice Notes"), 3, "VOICE", items, seenPaths);
            addCategoryFiles(context, new File(root, base + "/WhatsApp Documents"), 2, "DOC", items, seenPaths);
            addCategoryFiles(context, new File(root, base + "/WhatsApp Profile Photos"), 2, "PROFILE", items, seenPaths);

            // WhatsApp Business & GBWhatsApp folder naming variants
            addCategoryFiles(context, new File(root, base + "/WhatsApp Business Images"), 2, "PHOTO", items, seenPaths);
            addCategoryFiles(context, new File(root, base + "/WhatsApp Business Video"), 2, "VIDEO", items, seenPaths);
            addCategoryFiles(context, new File(root, base + "/WhatsApp Business Stickers"), 2, "STICKER", items, seenPaths);
            addCategoryFiles(context, new File(root, base + "/WhatsApp Business Animated Gifs"), 2, "GIF", items, seenPaths);
            addCategoryFiles(context, new File(root, base + "/WhatsApp Business Audio"), 2, "AUDIO", items, seenPaths);
            addCategoryFiles(context, new File(root, base + "/WhatsApp Business Voice Notes"), 3, "VOICE", items, seenPaths);
            addCategoryFiles(context, new File(root, base + "/WhatsApp Business Documents"), 2, "DOC", items, seenPaths);
            addCategoryFiles(context, new File(root, base + "/WhatsApp Business Profile Photos"), 2, "PROFILE", items, seenPaths);
        }

        // Also query Android MediaStore API for Scoped Storage (Android 11+)
        if (context != null) {
            if (hasReadMediaImagesPermission(context)) {
                queryMediaStoreWhatsApp(context, MediaStore.Images.Media.EXTERNAL_CONTENT_URI, false, items, seenPaths);
            }
            if (hasReadMediaVideoPermission(context)) {
                queryMediaStoreWhatsApp(context, MediaStore.Video.Media.EXTERNAL_CONTENT_URI, true, items, seenPaths);
            }
        }

        // Also include saved Saverly Stickers before general Saverly photos
        File saverlyStickers = new File(
            Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES),
            "Saverly/Stickers"
        );
        addCategoryFiles(context, saverlyStickers, 1, "STICKER", items, seenPaths);

        File saverlyStickersUpper = new File(
            Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES),
            "SAVERLY/Stickers"
        );
        addCategoryFiles(context, saverlyStickersUpper, 1, "STICKER", items, seenPaths);

        // Include saved Saverly Photos & Chat Photos & Videos
        File saverlyPics = new File(
            Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES),
            "Saverly"
        );
        addCategoryFiles(context, saverlyPics, 2, "PHOTO", items, seenPaths);

        File saverlyPicsUpper = new File(
            Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES),
            "SAVERLY"
        );
        addCategoryFiles(context, saverlyPicsUpper, 2, "PHOTO", items, seenPaths);

        File saverlyMovies = new File(
            Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_MOVIES),
            "Saverly"
        );
        addCategoryFiles(context, saverlyMovies, 2, "VIDEO", items, seenPaths);

        File saverlyMoviesUpper = new File(
            Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_MOVIES),
            "SAVERLY"
        );
        addCategoryFiles(context, saverlyMoviesUpper, 2, "VIDEO", items, seenPaths);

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

    private static void queryMediaStoreWhatsApp(
        Context context,
        Uri collectionUri,
        boolean isVideoQuery,
        List<JSONObject> out,
        Set<String> seenPaths
    ) {
        Cursor cursor = null;
        try {
            ContentResolver cr = context.getContentResolver();
            List<String> proj = new ArrayList<>();
            proj.add(MediaStore.MediaColumns._ID);
            proj.add(MediaStore.MediaColumns.DISPLAY_NAME);
            proj.add(MediaStore.MediaColumns.MIME_TYPE);
            proj.add(MediaStore.MediaColumns.SIZE);
            proj.add(MediaStore.MediaColumns.DATE_ADDED);
            proj.add(MediaStore.MediaColumns.DATE_MODIFIED);
            proj.add(MediaStore.MediaColumns.DATA);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                proj.add(MediaStore.MediaColumns.RELATIVE_PATH);
            }
            if (isVideoQuery) {
                proj.add(MediaStore.Video.VideoColumns.DURATION);
            }

            cursor = cr.query(
                collectionUri,
                proj.toArray(new String[0]),
                null,
                null,
                MediaStore.MediaColumns.DATE_MODIFIED + " DESC"
            );
            if (cursor == null) return;

            int idCol = cursor.getColumnIndex(MediaStore.MediaColumns._ID);
            int nameCol = cursor.getColumnIndex(MediaStore.MediaColumns.DISPLAY_NAME);
            int mimeCol = cursor.getColumnIndex(MediaStore.MediaColumns.MIME_TYPE);
            int sizeCol = cursor.getColumnIndex(MediaStore.MediaColumns.SIZE);
            int addedCol = cursor.getColumnIndex(MediaStore.MediaColumns.DATE_ADDED);
            int modCol = cursor.getColumnIndex(MediaStore.MediaColumns.DATE_MODIFIED);
            int dataCol = cursor.getColumnIndex(MediaStore.MediaColumns.DATA);
            int relCol = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
                ? cursor.getColumnIndex(MediaStore.MediaColumns.RELATIVE_PATH)
                : -1;
            int durCol = isVideoQuery ? cursor.getColumnIndex(MediaStore.Video.VideoColumns.DURATION) : -1;

            int scanned = 0;
            while (cursor.moveToNext() && scanned < 600) {
                long id = idCol >= 0 ? cursor.getLong(idCol) : -1L;
                String name = nameCol >= 0 ? cursor.getString(nameCol) : null;
                String mime = mimeCol >= 0 ? cursor.getString(mimeCol) : null;
                long size = sizeCol >= 0 ? cursor.getLong(sizeCol) : 0L;
                long dateAddedSec = addedCol >= 0 ? cursor.getLong(addedCol) : 0L;
                long dateModSec = modCol >= 0 ? cursor.getLong(modCol) : 0L;
                String dataPath = dataCol >= 0 ? cursor.getString(dataCol) : null;
                String relPath = relCol >= 0 ? cursor.getString(relCol) : "";

                if (name == null || name.startsWith(".") || ".nomedia".equalsIgnoreCase(name)) continue;
                String combinedPath = ((relPath != null ? relPath : "") + " " + (dataPath != null ? dataPath : ""))
                    .toLowerCase(Locale.ROOT);

                boolean isWhatsAppOrSaverly =
                    combinedPath.contains("whatsapp images")
                        || combinedPath.contains("whatsapp business images")
                        || combinedPath.contains("whatsapp video")
                        || combinedPath.contains("whatsapp business video")
                        || combinedPath.contains("whatsapp stickers")
                        || combinedPath.contains("whatsapp business stickers")
                        || combinedPath.contains(".stickers")
                        || combinedPath.contains("/saverly")
                        || combinedPath.startsWith("saverly");
                if (!isWhatsAppOrSaverly) continue;
                if (combinedPath.contains("/sent/") || combinedPath.endsWith("/sent")) continue;

                scanned++;

                File directFile = (dataPath != null && !dataPath.isEmpty()) ? new File(dataPath) : null;
                boolean canReadDirect = directFile != null && directFile.exists() && directFile.canRead();
                String dedupeKey = canReadDirect
                    ? directFile.getAbsolutePath()
                    : ("ms_" + id + "_" + name + "_" + size);
                if (!seenPaths.add(dedupeKey)) continue;

                Uri contentUri = ContentUris.withAppendedId(collectionUri, id);
                String lower = name.toLowerCase(Locale.ROOT);
                String lowerMime = mime != null ? mime.toLowerCase(Locale.ROOT) : "";
                boolean isSticker = combinedPath.contains("sticker") || lower.endsWith(".webp") || lowerMime.contains("webp");
                String category = isVideoQuery ? "VIDEO" : (isSticker ? "STICKER" : "PHOTO");
                long tsMs = canReadDirect
                    ? directFile.lastModified()
                    : Math.max(dateModSec * 1000L, dateAddedSec * 1000L);
                if (tsMs <= 0L) tsMs = System.currentTimeMillis();

                String filePathStr = canReadDirect ? directFile.getAbsolutePath() : contentUri.toString();
                JSONObject obj = new JSONObject();
                obj.put("id", "ms_" + id + "_" + tsMs);
                obj.put("name", name);
                obj.put("filePath", filePathStr);
                obj.put("fileUri", canReadDirect ? Uri.fromFile(directFile).toString() : contentUri.toString());
                obj.put("mimeType", mime != null && !mime.isEmpty() ? mime : resolveMimeType(lower, category));
                obj.put("isVideo", isVideoQuery);
                obj.put("isStatus", false);
                obj.put("category", category);
                obj.put("sizeBytes", canReadDirect ? directFile.length() : size);
                obj.put("lastModifiedMs", tsMs);
                if (isVideoQuery && durCol >= 0) {
                    long durMs = cursor.getLong(durCol);
                    if (durMs > 0) {
                        obj.put("durationSec", durMs / 1000.0);
                    }
                }
                if (isVideoQuery) {
                    String cachedThumb = findCachedVideoThumbnailUri(context, filePathStr);
                    if (cachedThumb != null) {
                        obj.put("thumbnailUri", cachedThumb);
                    }
                }
                out.add(obj);
            }
        } catch (Exception ignored) {
        } finally {
            if (cursor != null) {
                cursor.close();
            }
        }
    }

    private static void addCategoryFiles(
        Context context,
        File dir,
        int maxDepth,
        String forcedCategory,
        List<JSONObject> out,
        Set<String> seenPaths
    ) {
        List<File> files = new ArrayList<>();
        collectFiles(dir, maxDepth, files, seenPaths, false, forcedCategory);
        for (File f : files) {
            JSONObject obj = buildFileJson(context, f, false, forcedCategory);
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
                String dirName = child.getName();
                if ("Sent".equalsIgnoreCase(dirName)) {
                    continue;
                }
                if ("PHOTO".equals(forcedCategory)
                    && ("Stickers".equalsIgnoreCase(dirName) || ".Stickers".equalsIgnoreCase(dirName))) {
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

    private static JSONArray toJsonArray(Context context, List<File> files, boolean isStatus, String forcedCategory) {
        JSONArray arr = new JSONArray();
        for (File f : files) {
            JSONObject obj = buildFileJson(context, f, isStatus, forcedCategory);
            if (obj != null) {
                arr.put(obj);
            }
        }
        return arr;
    }

    private static JSONObject buildFileJson(Context context, File file, boolean isStatus, String forcedCategory) {
        try {
            String name = file.getName();
            String lower = name.toLowerCase(Locale.ROOT);
            String absLower = file.getAbsolutePath().toLowerCase(Locale.ROOT);
            boolean isVideo = "VIDEO".equals(forcedCategory)
                || (forcedCategory == null && (lower.endsWith(".mp4") || lower.endsWith(".3gp") || lower.endsWith(".mkv") || lower.endsWith(".webm")));
            boolean isStickerFile = !isStatus && !isVideo && (
                "STICKER".equals(forcedCategory)
                    || lower.endsWith(".webp")
                    || absLower.contains("whatsapp stickers")
                    || absLower.contains("whatsapp business stickers")
                    || absLower.contains(".stickers")
                    || absLower.contains("/stickers/")
            );

            String category = isStickerFile
                ? "STICKER"
                : (forcedCategory != null ? forcedCategory : (isVideo ? "VIDEO" : "PHOTO"));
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
                String cachedThumb = findCachedVideoThumbnailUri(context, file.getAbsolutePath());
                if (cachedThumb != null) {
                    obj.put("thumbnailUri", cachedThumb);
                }
            } else if ("PHOTO".equals(category) || "PROFILE".equals(category)) {
                String cachedPhotoThumb = findCachedPhotoThumbnailUri(context, file.getAbsolutePath());
                if (cachedPhotoThumb != null) {
                    obj.put("thumbnailUri", cachedPhotoThumb);
                }
            }
            return obj;
        } catch (Exception ignored) {
            return null;
        }
    }

    private static String normalizeLocalPath(String sourcePath) {
        if (sourcePath == null) return "";
        String normalizedPath = sourcePath.trim();
        if (normalizedPath.startsWith("file://")) {
            String p = Uri.parse(normalizedPath).getPath();
            if (p != null && !p.isEmpty()) return p;
        }
        return normalizedPath;
    }

    private static File getVideoThumbCacheFile(Context context, String sourcePath) {
        String normalized = normalizeLocalPath(sourcePath);
        if (context == null || normalized.isEmpty()) return null;
        File dir = new File(context.getCacheDir(), "video_thumbs");
        if (!dir.exists()) {
            //noinspection ResultOfMethodCallIgnored
            dir.mkdirs();
        }
        String cleanKey = Integer.toHexString(normalized.hashCode()) + "_" + normalized.length();
        return new File(dir, "vt300_" + cleanKey + ".jpg");
    }

    private static File getPhotoThumbCacheFile(Context context, String sourcePath) {
        String normalized = normalizeLocalPath(sourcePath);
        if (context == null || normalized.isEmpty()) return null;
        File dir = new File(context.getCacheDir(), "photo_thumbs");
        if (!dir.exists()) {
            //noinspection ResultOfMethodCallIgnored
            dir.mkdirs();
        }
        String cleanKey = Integer.toHexString(normalized.hashCode()) + "_" + normalized.length();
        return new File(dir, "pt300_" + cleanKey + ".jpg");
    }

    public static String findCachedVideoThumbnailUri(Context context, String sourcePath) {
        File thumb = getVideoThumbCacheFile(context, sourcePath);
        if (thumb != null && thumb.exists() && thumb.length() > 0) {
            return Uri.fromFile(thumb).toString();
        }
        return null;
    }

    public static String findCachedPhotoThumbnailUri(Context context, String sourcePath) {
        File thumb = getPhotoThumbCacheFile(context, sourcePath);
        if (thumb != null && thumb.exists() && thumb.length() > 0) {
            return Uri.fromFile(thumb).toString();
        }
        return null;
    }

    public static String getOrGeneratePhotoThumbnail(Context context, String sourcePath) {
        String normalizedPath = normalizeLocalPath(sourcePath);
        if (context == null || normalizedPath.isEmpty()) return null;

        File thumbFile = getPhotoThumbCacheFile(context, normalizedPath);
        if (thumbFile != null && thumbFile.exists() && thumbFile.length() > 0) {
            return Uri.fromFile(thumbFile).toString();
        }

        try {
            BitmapFactory.Options boundsOpts = new BitmapFactory.Options();
            boundsOpts.inJustDecodeBounds = true;
            if (normalizedPath.startsWith("content://")) {
                try (InputStream is = context.getContentResolver().openInputStream(Uri.parse(normalizedPath))) {
                    if (is == null) return null;
                    BitmapFactory.decodeStream(is, null, boundsOpts);
                }
            } else {
                File f = new File(normalizedPath);
                if (!f.exists()) return null;
                BitmapFactory.decodeFile(f.getAbsolutePath(), boundsOpts);
            }

            int inSampleSize = 1;
            int w = boundsOpts.outWidth;
            int h = boundsOpts.outHeight;
            if (w > GRID_THUMB_MAX_EDGE || h > GRID_THUMB_MAX_EDGE) {
                int halfW = w / 2;
                int halfH = h / 2;
                while ((halfW / inSampleSize) >= GRID_THUMB_MAX_EDGE
                    && (halfH / inSampleSize) >= GRID_THUMB_MAX_EDGE) {
                    inSampleSize *= 2;
                }
            }

            BitmapFactory.Options decodeOpts = new BitmapFactory.Options();
            decodeOpts.inSampleSize = Math.max(1, inSampleSize);
            decodeOpts.inPreferredConfig = Bitmap.Config.RGB_565;

            Bitmap decoded;
            if (normalizedPath.startsWith("content://")) {
                try (InputStream is = context.getContentResolver().openInputStream(Uri.parse(normalizedPath))) {
                    if (is == null) return null;
                    decoded = BitmapFactory.decodeStream(is, null, decodeOpts);
                }
            } else {
                decoded = BitmapFactory.decodeFile(normalizedPath, decodeOpts);
            }
            if (decoded == null || thumbFile == null) return null;

            Bitmap scaled = decoded;
            int dw = decoded.getWidth();
            int dh = decoded.getHeight();
            if (dw > GRID_THUMB_MAX_EDGE || dh > GRID_THUMB_MAX_EDGE) {
                float ratio = Math.min((float) GRID_THUMB_MAX_EDGE / dw, (float) GRID_THUMB_MAX_EDGE / dh);
                scaled = Bitmap.createScaledBitmap(
                    decoded,
                    Math.max(1, Math.round(dw * ratio)),
                    Math.max(1, Math.round(dh * ratio)),
                    true
                );
            }
            try (FileOutputStream out = new FileOutputStream(thumbFile)) {
                scaled.compress(Bitmap.CompressFormat.JPEG, 78, out);
                out.flush();
            }
            if (scaled != decoded) scaled.recycle();
            decoded.recycle();
            return Uri.fromFile(thumbFile).toString();
        } catch (Exception ignored) {
            return null;
        }
    }

    public static String getOrGenerateVideoThumbnail(Context context, String sourcePath) {
        String normalizedPath = normalizeLocalPath(sourcePath);
        if (context == null || normalizedPath.isEmpty()) return null;

        File thumbFile = getVideoThumbCacheFile(context, normalizedPath);
        if (thumbFile != null && thumbFile.exists() && thumbFile.length() > 0) {
            return Uri.fromFile(thumbFile).toString();
        }

        Bitmap frame = null;
        MediaMetadataRetriever retriever = new MediaMetadataRetriever();
        try {
            if (normalizedPath.startsWith("content://")) {
                retriever.setDataSource(context, Uri.parse(normalizedPath));
            } else {
                File f = new File(normalizedPath);
                if (!f.exists()) return null;
                retriever.setDataSource(f.getAbsolutePath());
            }
            frame = retriever.getFrameAtTime(1_000_000L, MediaMetadataRetriever.OPTION_CLOSEST_SYNC);
            if (frame == null) {
                frame = retriever.getFrameAtTime(0L, MediaMetadataRetriever.OPTION_CLOSEST_SYNC);
            }
        } catch (Exception ignored) {
        } finally {
            try {
                retriever.release();
            } catch (Exception ignored) {
            }
        }

        if (frame == null) {
            try {
                if (normalizedPath.startsWith("content://") && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    frame = context.getContentResolver().loadThumbnail(
                        Uri.parse(normalizedPath),
                        new Size(GRID_THUMB_MAX_EDGE, GRID_THUMB_MAX_EDGE),
                        null
                    );
                } else if (!normalizedPath.startsWith("content://")) {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                        frame = ThumbnailUtils.createVideoThumbnail(
                            new File(normalizedPath),
                            new Size(GRID_THUMB_MAX_EDGE, GRID_THUMB_MAX_EDGE),
                            null
                        );
                    } else {
                        @SuppressWarnings("deprecation")
                        Bitmap legacy = ThumbnailUtils.createVideoThumbnail(
                            normalizedPath,
                            MediaStore.Video.Thumbnails.MINI_KIND
                        );
                        frame = legacy;
                    }
                }
            } catch (Exception ignored) {
            }
        }

        if (frame == null || thumbFile == null) return null;

        try {
            int maxEdge = GRID_THUMB_MAX_EDGE;
            int w = frame.getWidth();
            int h = frame.getHeight();
            Bitmap scaled = frame;
            if (w > maxEdge || h > maxEdge) {
                float ratio = Math.min((float) maxEdge / w, (float) maxEdge / h);
                scaled = Bitmap.createScaledBitmap(
                    frame,
                    Math.max(1, Math.round(w * ratio)),
                    Math.max(1, Math.round(h * ratio)),
                    true
                );
            }
            try (FileOutputStream out = new FileOutputStream(thumbFile)) {
                scaled.compress(Bitmap.CompressFormat.JPEG, 78, out);
                out.flush();
            }
            if (scaled != frame) scaled.recycle();
            frame.recycle();
            return Uri.fromFile(thumbFile).toString();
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
        return copyMediaToSaverlyFolder(context, sourcePath, fileName, isVideo, null);
    }

    public static File copyMediaToSaverlyFolder(Context context, String sourcePath, String fileName, boolean isVideo, String subFolder) throws Exception {
        String cleanSource = sourcePath != null ? sourcePath.trim() : "";
        if (cleanSource.startsWith("file://")) {
            String p = Uri.parse(cleanSource).getPath();
            if (p != null && !p.isEmpty()) cleanSource = p;
        }

        boolean saveToMovies = isVideo && (
            subFolder == null
                || subFolder.trim().isEmpty()
                || subFolder.toLowerCase(Locale.ROOT).contains("video")
        );
        File baseDir = Environment.getExternalStoragePublicDirectory(
            saveToMovies ? Environment.DIRECTORY_MOVIES : Environment.DIRECTORY_PICTURES
        );
        String lowerFile = fileName != null ? fileName.toLowerCase(Locale.ROOT) : "";
        String lowerCleanSrc = cleanSource.toLowerCase(Locale.ROOT);
        boolean looksLikeSticker = lowerFile.endsWith(".webp")
            || lowerCleanSrc.endsWith(".webp")
            || lowerCleanSrc.contains("whatsapp stickers")
            || lowerCleanSrc.contains("whatsapp business stickers")
            || lowerCleanSrc.contains(".stickers");
        String defaultFolder = isVideo
            ? "SAVERLY/Video"
            : (looksLikeSticker ? "SAVERLY/Stickers" : "SAVERLY/Foto");
        String folderName = (subFolder != null && !subFolder.trim().isEmpty()) ? subFolder.trim() : defaultFolder;
        File targetDir = new File(baseDir, folderName);

        boolean isContentUri = cleanSource.startsWith("content://");
        File src = isContentUri ? null : new File(cleanSource);
        if (!isContentUri && (src == null || !src.exists())) {
            throw new IllegalArgumentException("File sumber tidak ditemukan: " + cleanSource);
        }

        String safeName = (fileName != null && !fileName.trim().isEmpty())
            ? fileName
            : (src != null ? src.getName() : ("media_" + System.currentTimeMillis() + (isVideo ? ".mp4" : ".jpg")));
        String destName = safeName.startsWith("SAVERLY_") ? safeName : ("SAVERLY_" + safeName);
        File dst = new File(targetDir, destName);
        if (dst.exists() && src != null && dst.length() == src.length()) {
            return dst;
        }

        try {
            if (!targetDir.exists() && !targetDir.mkdirs()) {
                throw new IllegalStateException("Gagal membuat folder " + folderName + ".");
            }
            InputStream rawIn = isContentUri
                ? context.getContentResolver().openInputStream(Uri.parse(cleanSource))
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
        } catch (Exception directError) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                String rootDir = saveToMovies
                    ? Environment.DIRECTORY_MOVIES
                    : Environment.DIRECTORY_PICTURES;
                String relPath = rootDir + "/" + folderName + "/";
                String lower = destName.toLowerCase(Locale.ROOT);
                String mime = resolveMimeType(lower, isVideo ? "VIDEO" : "PHOTO");
                Uri collection = isVideo
                    ? MediaStore.Video.Media.EXTERNAL_CONTENT_URI
                    : MediaStore.Images.Media.EXTERNAL_CONTENT_URI;

                android.content.ContentValues values = new android.content.ContentValues();
                values.put(MediaStore.MediaColumns.DISPLAY_NAME, destName);
                values.put(MediaStore.MediaColumns.MIME_TYPE, mime);
                values.put(MediaStore.MediaColumns.RELATIVE_PATH, relPath);

                ContentResolver cr = context.getContentResolver();
                Uri inserted = cr.insert(collection, values);
                if (inserted != null) {
                    InputStream rawIn = isContentUri
                        ? cr.openInputStream(Uri.parse(cleanSource))
                        : new FileInputStream(src);
                    if (rawIn == null) {
                        throw directError;
                    }
                    try (InputStream in = rawIn; OutputStream out = cr.openOutputStream(inserted)) {
                        if (out == null) {
                            throw directError;
                        }
                        byte[] buf = new byte[8192];
                        int len;
                        while ((len = in.read(buf)) > 0) {
                            out.write(buf, 0, len);
                        }
                        out.flush();
                    }
                    return new File(targetDir, destName);
                }
            }
            throw directError;
        }
    }

    public static void shareLocalFile(Context context, String sourcePath, String mimeType) {
        String cleanPath = normalizeLocalPath(sourcePath);
        if (cleanPath.isEmpty()) return;
        Uri uri;
        if (cleanPath.startsWith("content://")) {
            uri = Uri.parse(cleanPath);
        } else {
            File file = new File(cleanPath);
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

        JSONArray statuses = scanWhatsAppStatuses(context);
        if (statuses == null || statuses.length() == 0) return 0;

        int savedCount = 0;
        java.text.SimpleDateFormat dateFmt = new java.text.SimpleDateFormat("yyyy-MM-dd", Locale.US);
        java.text.SimpleDateFormat hhmmFmt = new java.text.SimpleDateFormat("HHmm", Locale.US);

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
            long sizeBytes = item.optLong("sizeBytes", 0L);
            if (name.isEmpty() || sourcePath.isEmpty() || sizeBytes <= 0L) continue;

            String creatorName = deriveStatusCreatorLabel(sourcePath);
            if (store.isAutoSvCreatorExcluded(creatorName)) continue;

            String sourceId = name + "_" + lastModified;
            if (store.hasAutoSavedSourceId(sourceId)) continue;

            String contentHash = computeSha256Hex(context, sourcePath);
            if (!contentHash.isEmpty() && store.hasAutoSavedContentHash(contentHash)) continue;

            try {
                long tsForName = lastModified > 0L ? lastModified : System.currentTimeMillis();
                java.util.Date statusDate = new java.util.Date(tsForName);
                String safeCreator = sanitizeCreatorForFilename(creatorName);
                String ext = extractExtension(name, isVideo ? ".mp4" : ".jpg");
                String baseFileName = "SAVERLY_" + dateFmt.format(statusDate) + "_" + safeCreator + "_" + hhmmFmt.format(statusDate);
                String outFileName = baseFileName + ext;

                File baseDir = Environment.getExternalStoragePublicDirectory(
                    isVideo ? Environment.DIRECTORY_MOVIES : Environment.DIRECTORY_PICTURES
                );
                File targetDir = new File(baseDir, "SAVERLY/AutoSV");
                if (!targetDir.exists() && !targetDir.mkdirs()) {
                    File fallbackBase = context.getExternalFilesDir(
                        isVideo ? Environment.DIRECTORY_MOVIES : Environment.DIRECTORY_PICTURES
                    );
                    targetDir = new File(fallbackBase != null ? fallbackBase : context.getFilesDir(), "SAVERLY/AutoSV");
                    if (!targetDir.exists()) targetDir.mkdirs();
                }

                File dst = new File(targetDir, outFileName);
                int suffixIdx = 2;
                while (dst.exists()) {
                    String existingHash = computeSha256Hex(context, dst.getAbsolutePath());
                    if (!contentHash.isEmpty() && contentHash.equals(existingHash)) {
                        dst = null;
                        break;
                    }
                    outFileName = baseFileName + "_" + suffixIdx + ext;
                    dst = new File(targetDir, outFileName);
                    suffixIdx++;
                }
                if (dst == null) continue;

                String savedPath = null;
                long savedSize = 0L;
                try {
                    try (OutputStream out = new FileOutputStream(dst)) {
                        savedSize = copySourceToStream(context, sourcePath, out);
                        out.flush();
                    }
                    MediaScannerConnection.scanFile(context, new String[]{dst.getAbsolutePath()}, null, null);
                    savedPath = dst.getAbsolutePath();
                } catch (Exception directWriteErr) {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                        String rootDir = isVideo ? Environment.DIRECTORY_MOVIES : Environment.DIRECTORY_PICTURES;
                        String relPath = rootDir + "/SAVERLY/AutoSV/";
                        Uri collection = isVideo
                            ? MediaStore.Video.Media.EXTERNAL_CONTENT_URI
                            : MediaStore.Images.Media.EXTERNAL_CONTENT_URI;
                        android.content.ContentValues values = new android.content.ContentValues();
                        values.put(MediaStore.MediaColumns.DISPLAY_NAME, outFileName);
                        values.put(MediaStore.MediaColumns.MIME_TYPE, mimeType);
                        values.put(MediaStore.MediaColumns.RELATIVE_PATH, relPath);
                        ContentResolver cr = context.getContentResolver();
                        Uri inserted = cr.insert(collection, values);
                        if (inserted != null) {
                            try (OutputStream out = cr.openOutputStream(inserted)) {
                                if (out != null) {
                                    savedSize = copySourceToStream(context, sourcePath, out);
                                    out.flush();
                                    savedPath = inserted.toString();
                                }
                            }
                        }
                    }
                    if (savedPath == null) {
                        throw directWriteErr;
                    }
                }

                if (isVideo) {
                    getOrGenerateVideoThumbnail(context, savedPath);
                }

                long savedNow = System.currentTimeMillis();
                String id = "asv_" + Math.abs(sourceId.hashCode()) + "_" + savedNow;
                store.recordAutoSavedStatus(
                    id,
                    sourceId,
                    outFileName,
                    creatorName,
                    isVideo,
                    mimeType,
                    savedPath,
                    "ORIGINAL",
                    savedSize,
                    savedNow,
                    contentHash
                );
                savedCount++;
            } catch (Exception ignored) {
            }
        }
        return savedCount;
    }

    private static String sanitizeCreatorForFilename(String creator) {
        if (creator == null || creator.trim().isEmpty()) return "WhatsApp";
        String clean = creator.trim().replaceAll("\\s+", "_").replaceAll("[^a-zA-Z0-9_-]", "");
        return clean.isEmpty() ? "WhatsApp" : clean;
    }

    private static String extractExtension(String name, String fallback) {
        if (name != null) {
            int dot = name.lastIndexOf('.');
            if (dot >= 0 && dot < name.length() - 1) {
                String ext = name.substring(dot).toLowerCase(Locale.ROOT);
                if (ext.length() <= 6) return ext;
            }
        }
        return fallback;
    }

    private static String computeSha256Hex(Context context, String sourcePath) {
        InputStream in = null;
        try {
            boolean isContentUri = sourcePath.startsWith("content://");
            in = isContentUri
                ? context.getContentResolver().openInputStream(Uri.parse(sourcePath))
                : new FileInputStream(new File(sourcePath));
            if (in == null) return "";
            java.security.MessageDigest md = java.security.MessageDigest.getInstance("SHA-256");
            byte[] buf = new byte[8192];
            int len;
            while ((len = in.read(buf)) > 0) {
                md.update(buf, 0, len);
            }
            byte[] digest = md.digest();
            StringBuilder sb = new StringBuilder();
            for (byte b : digest) {
                sb.append(String.format(Locale.US, "%02x", b));
            }
            return sb.toString();
        } catch (Exception ignored) {
            return "";
        } finally {
            try {
                if (in != null) in.close();
            } catch (Exception ignored) {
            }
        }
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
