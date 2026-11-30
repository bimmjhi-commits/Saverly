package com.saverly.app;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.media.MediaMetadataRetriever;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.Settings;
import android.util.Base64;

import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;

import org.json.JSONArray;
import org.json.JSONObject;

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

    public static JSONArray scanWhatsAppStatuses() {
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

        for (String rel : statusPaths) {
            File dir = new File(root, rel);
            collectFiles(dir, 1, foundFiles, seenPaths, true, null);
        }

        Collections.sort(foundFiles, (a, b) -> Long.compare(b.lastModified(), a.lastModified()));
        return toJsonArray(foundFiles, true, null);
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
        File src = new File(sourcePath);
        if (!src.exists()) {
            throw new IllegalArgumentException("File sumber tidak ditemukan: " + sourcePath);
        }

        File baseDir = Environment.getExternalStoragePublicDirectory(
            isVideo ? Environment.DIRECTORY_MOVIES : Environment.DIRECTORY_PICTURES
        );
        File targetDir = new File(baseDir, "Saverly");
        if (!targetDir.exists() && !targetDir.mkdirs()) {
            throw new IllegalStateException("Gagal membuat folder Saverly.");
        }

        String safeName = (fileName != null && !fileName.trim().isEmpty()) ? fileName : src.getName();
        File dst = new File(targetDir, "SAVERLY_" + safeName);

        try (InputStream in = new FileInputStream(src); OutputStream out = new FileOutputStream(dst)) {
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
        File file = new File(sourcePath);
        if (!file.exists()) return;
        Uri uri = FileProvider.getUriForFile(
            context,
            context.getPackageName() + ".fileprovider",
            file
        );
        Intent shareIntent = new Intent(Intent.ACTION_SEND);
        shareIntent.setType(mimeType != null && !mimeType.isEmpty() ? mimeType : "*/*");
        shareIntent.putExtra(Intent.EXTRA_STREAM, uri);
        shareIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        Intent chooser = Intent.createChooser(shareIntent, "Bagikan Media SAVERLY");
        chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        context.startActivity(chooser);
    }
}
