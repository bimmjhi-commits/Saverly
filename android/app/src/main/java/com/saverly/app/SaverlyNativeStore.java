package com.saverly.app;

import android.content.ContentValues;
import android.content.Context;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

public class SaverlyNativeStore extends SQLiteOpenHelper {

    private static final String DB_NAME = "saverly_native.db";
    private static final int DB_VERSION = 6;
    private static final String PREFS_NAME = "saverly_native_prefs";

    private static final String TABLE_MESSAGES = "saved_messages";
    private static final String TABLE_LOGS = "activity_logs";
    private static final String TABLE_AUTO_SV = "auto_saved_statuses";

    private static final Pattern GROUP_COUNT_SUFFIX =
        Pattern.compile("\\s*\\(\\d+\\s+(?:pesan|messages?)\\)\\s*$", Pattern.CASE_INSENSITIVE);
    private static final Pattern INVISIBLE_CHARS =
        Pattern.compile("[\\u200B-\\u200F\\u202A-\\u202E\\u2060-\\u206F\\uFEFF]");
    private static final Pattern GROUP_TEXT_SENDER_PREFIX =
        Pattern.compile("^~([^:\\r\\n]{1,60}):\\s*(.+)$", Pattern.DOTALL);
    private static final Pattern COLON_TILDE_GROUP_TITLE =
        Pattern.compile("^(.+?):\\s*~.+$");

    private static SaverlyNativeStore instance;
    private final Context appContext;

    public static synchronized SaverlyNativeStore getInstance(Context context) {
        if (instance == null) {
            instance = new SaverlyNativeStore(context.getApplicationContext());
        }
        return instance;
    }

    private SaverlyNativeStore(Context context) {
        super(context, DB_NAME, null, DB_VERSION);
        this.appContext = context;
    }

    @Override
    public void onCreate(SQLiteDatabase db) {
        db.execSQL(
            "CREATE TABLE IF NOT EXISTS " + TABLE_MESSAGES + " (" +
                "id INTEGER PRIMARY KEY AUTOINCREMENT," +
                "sender TEXT NOT NULL," +
                "conversation_title TEXT NOT NULL," +
                "text TEXT NOT NULL," +
                "package_name TEXT NOT NULL," +
                "is_group INTEGER NOT NULL DEFAULT 0," +
                "is_deleted INTEGER NOT NULL DEFAULT 0," +
                "is_pinned INTEGER NOT NULL DEFAULT 0," +
                "timestamp INTEGER NOT NULL," +
                "notification_key TEXT NOT NULL," +
                "avatar_path TEXT NOT NULL DEFAULT ''," +
                "media_path TEXT NOT NULL DEFAULT ''," +
                "media_type TEXT NOT NULL DEFAULT ''" +
            ")"
        );
        db.execSQL(
            "CREATE TABLE IF NOT EXISTS " + TABLE_LOGS + " (" +
                "id INTEGER PRIMARY KEY AUTOINCREMENT," +
                "date_key TEXT NOT NULL," +
                "action_type TEXT NOT NULL," +
                "detail TEXT NOT NULL," +
                "timestamp INTEGER NOT NULL" +
            ")"
        );
        ensureExtraTables(db);
    }

    @Override
    public void onUpgrade(SQLiteDatabase db, int oldVersion, int newVersion) {
        ensureAvatarColumn(db);
        ensureExtraTables(db);
    }

    @Override
    public void onOpen(SQLiteDatabase db) {
        super.onOpen(db);
        ensureAvatarColumn(db);
        ensureExtraTables(db);
    }

    private void ensureAvatarColumn(SQLiteDatabase db) {
        boolean hasAvatar = false;
        boolean hasMediaPath = false;
        boolean hasMediaType = false;
        Cursor c = db.rawQuery("PRAGMA table_info(" + TABLE_MESSAGES + ")", null);
        while (c.moveToNext()) {
            String colName = c.getString(c.getColumnIndexOrThrow("name"));
            if ("avatar_path".equals(colName)) {
                hasAvatar = true;
            } else if ("media_path".equals(colName)) {
                hasMediaPath = true;
            } else if ("media_type".equals(colName)) {
                hasMediaType = true;
            }
        }
        c.close();
        if (!hasAvatar) {
            db.execSQL("ALTER TABLE " + TABLE_MESSAGES + " ADD COLUMN avatar_path TEXT NOT NULL DEFAULT ''");
        }
        if (!hasMediaPath) {
            db.execSQL("ALTER TABLE " + TABLE_MESSAGES + " ADD COLUMN media_path TEXT NOT NULL DEFAULT ''");
        }
        if (!hasMediaType) {
            db.execSQL("ALTER TABLE " + TABLE_MESSAGES + " ADD COLUMN media_type TEXT NOT NULL DEFAULT ''");
        }
    }

    private void ensureExtraTables(SQLiteDatabase db) {
        db.execSQL(
            "CREATE TABLE IF NOT EXISTS " + TABLE_AUTO_SV + " (" +
                "id TEXT PRIMARY KEY," +
                "source_id TEXT NOT NULL," +
                "file_name TEXT NOT NULL," +
                "creator_name TEXT NOT NULL," +
                "is_video INTEGER NOT NULL DEFAULT 0," +
                "mime_type TEXT NOT NULL," +
                "saved_path TEXT NOT NULL," +
                "quality TEXT NOT NULL DEFAULT 'ORIGINAL'," +
                "size_bytes INTEGER NOT NULL DEFAULT 0," +
                "saved_at_ms INTEGER NOT NULL," +
                "content_hash TEXT NOT NULL DEFAULT ''" +
            ")"
        );
        boolean hasContentHash = false;
        Cursor ac = db.rawQuery("PRAGMA table_info(" + TABLE_AUTO_SV + ")", null);
        while (ac.moveToNext()) {
            if ("content_hash".equals(ac.getString(ac.getColumnIndexOrThrow("name")))) {
                hasContentHash = true;
                break;
            }
        }
        ac.close();
        if (!hasContentHash) {
            db.execSQL("ALTER TABLE " + TABLE_AUTO_SV + " ADD COLUMN content_hash TEXT NOT NULL DEFAULT ''");
        }
        db.execSQL("DROP TABLE IF EXISTS auto_response_history");
        db.execSQL("DROP TABLE IF EXISTS auto_response_cooldowns");
        db.delete(TABLE_LOGS, "action_type = ?", new String[]{"auto_response"});
        db.delete(TABLE_MESSAGES, "sender = ?", new String[]{"Anda (Auto Response)"});
        db.delete(TABLE_MESSAGES, "package_name NOT IN ('com.whatsapp', 'com.whatsapp.w4b')", null);
        db.delete(
            TABLE_MESSAGES,
            "LOWER(TRIM(sender)) IN ('anda', 'you', 'me', 'saya', 'anda (auto response)')",
            null
        );
    }

    public static String cleanInvisible(String raw) {
        if (raw == null) return "";
        return INVISIBLE_CHARS.matcher(raw).replaceAll("").replaceAll("\\s+", " ").trim();
    }

    public static String normalizeConversationTitle(String raw) {
        if (raw == null) return "";
        String cleaned = cleanInvisible(raw);
        String withoutCount = GROUP_COUNT_SUFFIX.matcher(cleaned).replaceAll("").trim();
        java.util.regex.Matcher tildeMatcher = COLON_TILDE_GROUP_TITLE.matcher(withoutCount);
        if (tildeMatcher.matches()) {
            String before = tildeMatcher.group(1);
            if (before != null && !before.trim().isEmpty()) {
                return before.trim();
            }
        }
        return withoutCount;
    }

    public static String normalizeThreadKey(String raw) {
        String normalized = normalizeConversationTitle(raw);
        if (normalized.isEmpty()) return "";
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < normalized.length(); ) {
            int cp = normalized.codePointAt(i);
            int charCount = Character.charCount(cp);
            int type = Character.getType(cp);
            boolean isEmojiOrJoiner =
                cp == 0x200D
                    || cp == 0xFE0E
                    || cp == 0xFE0F
                    || type == Character.OTHER_SYMBOL
                    || (cp >= 0x1F000 && cp <= 0x1FAFF);
            if (!isEmojiOrJoiner) {
                sb.appendCodePoint(cp);
            }
            i += charCount;
        }
        String noEmoji = sb.toString().replaceAll("\\s+", " ").trim();
        String base = noEmoji.isEmpty() ? normalized : noEmoji;
        return base.toLowerCase(Locale.ROOT);
    }

    public static boolean isAllowedWhatsAppPackage(String pkg) {
        return "com.whatsapp".equals(pkg) || "com.whatsapp.w4b".equals(pkg);
    }

    public static boolean isOwnAccountSender(String sender) {
        if (sender == null) return false;
        String clean = cleanInvisible(sender);
        if (clean.startsWith("~")) {
            clean = clean.substring(1).trim();
        }
        String lower = clean.toLowerCase(Locale.ROOT);
        return "anda".equals(lower)
            || "you".equals(lower)
            || "me".equals(lower)
            || "saya".equals(lower)
            || "anda (auto response)".equals(lower);
    }

    public SharedPreferences getPrefs() {
        return appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    public String getSafStatusesUri() {
        return getPrefs().getString("safStatusesTreeUri", "");
    }

    public void setSafStatusesUri(String uriStr) {
        getPrefs().edit().putString("safStatusesTreeUri", uriStr != null ? uriStr : "").apply();
    }

    public String getAutoSvCustomFolderUri() {
        return getPrefs().getString("autoSvCustomFolderUri", "");
    }

    public String getAutoSvCustomFolderLabel() {
        return getPrefs().getString("autoSvCustomFolderLabel", "");
    }

    public void setAutoSvCustomFolder(String uriStr, String label) {
        getPrefs().edit()
            .putString("autoSvCustomFolderUri", uriStr != null ? uriStr : "")
            .putString("autoSvCustomFolderLabel", label != null ? label : "")
            .apply();
    }

    public boolean isAutoStatusViewEnabled() {
        return getPrefs().getBoolean("autoStatusViewEnabled", true);
    }

    public String getAutoSvMediaType() {
        return getPrefs().getString("autoSvMediaType", "BOTH");
    }

    public String getAutoSvFolderMode() {
        return getPrefs().getString("autoSvFolderMode", "DEFAULT");
    }

    public String getAutoSvQuality() {
        return "ORIGINAL";
    }

    public String getAutoSvTargetMode() {
        String mode = getPrefs().getString("autoSvTargetMode", "ALL");
        return "EXCEPT_HIDDEN".equals(mode) ? "EXCEPT_HIDDEN" : "ALL";
    }

    public boolean isAutoSvOnlyWhenWhatsAppActive() {
        return getPrefs().getBoolean("autoSvOnlyWhenWhatsAppActive", true);
    }

    public List<String> getAutoSvExcludedNames() {
        List<String> list = new ArrayList<>();
        try {
            String raw = getPrefs().getString("autoSvExcludedNames", "[]");
            JSONArray arr = new JSONArray(raw);
            for (int i = 0; i < arr.length(); i++) {
                String n = cleanInvisible(arr.optString(i, ""));
                if (!n.isEmpty()) list.add(n);
            }
        } catch (Exception ignored) {
        }
        return list;
    }

    public boolean isAutoSvCreatorExcluded(String creatorName) {
        if (!"EXCEPT_HIDDEN".equals(getAutoSvTargetMode())) return false;
        String target = normalizeThreadKey(creatorName);
        if (target.isEmpty()) return false;
        for (String excluded : getAutoSvExcludedNames()) {
            if (normalizeThreadKey(excluded).equals(target)) {
                return true;
            }
        }
        return false;
    }

    public synchronized void syncSettingsJson(String rawJson) {
        try {
            JSONObject obj = new JSONObject(rawJson);
            SharedPreferences.Editor editor = getPrefs().edit();
            editor.putString("sourcePackage", obj.optString("sourcePackage", "all"));
            editor.putBoolean("saveMessages", obj.optBoolean("saveMessages", true));
            editor.putBoolean("saveGroupMessages", obj.optBoolean("saveGroupMessages", true));
            editor.putBoolean("listenerEnabled", obj.optBoolean("listenerEnabled", true));
            editor.putBoolean("keywordVibrationEnabled", obj.optBoolean("keywordVibrationEnabled", true));
            editor.putBoolean("autoDeleteOld", obj.optBoolean("autoDeleteOld", false));
            editor.putInt("autoDeleteDays", obj.optInt("autoDeleteDays", 30));

            // Auto SV settings (always ORIGINAL quality & DEFAULT SAVERLY folder under the hood)
            editor.putBoolean("autoStatusViewEnabled", obj.optBoolean("autoStatusViewEnabled", true));
            editor.putString("autoSvMediaType", obj.optString("autoSvMediaType", "BOTH"));
            editor.putString("autoSvFolderMode", "DEFAULT");
            editor.putString("autoSvQuality", "ORIGINAL");
            editor.putString("autoSvTargetMode", obj.optString("autoSvTargetMode", "ALL"));
            editor.putBoolean("autoSvOnlyWhenWhatsAppActive", obj.optBoolean("autoSvOnlyWhenWhatsAppActive", true));
            JSONArray exclArr = obj.optJSONArray("autoSvExcludedNames");
            editor.putString("autoSvExcludedNames", exclArr != null ? exclArr.toString() : "[]");

            JSONArray kwArr = obj.optJSONArray("keywordNotifications");
            editor.putString("keywordNotifications", kwArr != null ? kwArr.toString() : "[]");

            editor.remove("autoResponseEnabled");
            editor.remove("autoResponseDefaultReply");
            editor.remove("autoResponseTarget");
            editor.remove("autoResponseSpecificNumbers");
            editor.remove("autoResponseScheduleEnabled");
            editor.remove("autoResponseStartTime");
            editor.remove("autoResponseEndTime");
            editor.remove("autoResponseDays");
            editor.remove("autoResponseCooldownMinutes");
            editor.remove("autoResponseRules");

            editor.apply();
        } catch (Exception ignored) {
        }
    }

    public List<String> getKeywordNotifications() {
        List<String> list = new ArrayList<>();
        try {
            String raw = getPrefs().getString("keywordNotifications", "[]");
            JSONArray arr = new JSONArray(raw);
            for (int i = 0; i < arr.length(); i++) {
                String kw = arr.optString(i, "").trim();
                if (!kw.isEmpty()) {
                    list.add(kw);
                }
            }
        } catch (Exception ignored) {
        }
        return list;
    }

    public boolean isKeywordVibrationEnabled() {
        return getPrefs().getBoolean("keywordVibrationEnabled", true);
    }

    public static class ProcessResult {
        public boolean savedOrUpdated;
        public boolean markedDeleted;
        public String deletedOriginalText;
        public String matchedKeyword;
        public String sender;
        public String conversationTitle;
        public boolean isGroup;
        public String text;
    }

    public synchronized ProcessResult processNotification(
        String rawTitle,
        String rawText,
        String packageName,
        String conversationTitle,
        boolean isGroupExtra,
        long postTimeMs,
        String notifKey,
        String avatarPath
    ) {
        ProcessResult result = new ProcessResult();
        SharedPreferences prefs = getPrefs();

        if (!prefs.getBoolean("listenerEnabled", true) || !prefs.getBoolean("saveMessages", true)) {
            return result;
        }

        if (!isAllowedWhatsAppPackage(packageName)) {
            return result;
        }

        String sourceFilter = prefs.getString("sourcePackage", "all");
        if (!"all".equals(sourceFilter) && !sourceFilter.equals(packageName)) {
            return result;
        }

        String title = cleanInvisible(rawTitle);
        String text = cleanInvisible(rawText);
        if (title.isEmpty() || text.isEmpty()) {
            return result;
        }

        if (isIgnoredPlaceholder(title, text)) {
            return result;
        }

        String convTitleRaw = normalizeConversationTitle(conversationTitle);
        boolean isGroup = isGroupExtra
            || (!convTitleRaw.isEmpty() && !normalizeThreadKey(convTitleRaw).equals(normalizeThreadKey(title)))
            || title.contains(":");

        String normalizedSender = title;
        String normalizedConversation = convTitleRaw.isEmpty() ? normalizeConversationTitle(title) : convTitleRaw;
        if (title.contains(":")) {
            int idx = title.indexOf(':');
            String beforeColon = normalizeConversationTitle(title.substring(0, idx));
            String afterColon = cleanInvisible(title.substring(idx + 1));
            boolean isSameAsConv = !convTitleRaw.isEmpty()
                && normalizeThreadKey(convTitleRaw).equals(normalizeThreadKey(title))
                && !afterColon.startsWith("~");
            if (!beforeColon.isEmpty() && !isSameAsConv) {
                if (convTitleRaw.isEmpty()) {
                    normalizedConversation = beforeColon;
                }
                normalizedSender = afterColon.isEmpty() ? normalizedConversation : afterColon;
                isGroup = true;
            }
        }

        // Handle group text formatted as "~Fahmi: N11" while title is group name
        java.util.regex.Matcher groupTextMatcher = GROUP_TEXT_SENDER_PREFIX.matcher(text);
        if (groupTextMatcher.matches()) {
            String embeddedSender = cleanInvisible(groupTextMatcher.group(1));
            String embeddedBody = cleanInvisible(groupTextMatcher.group(2));
            if (!embeddedSender.isEmpty()
                && !embeddedSender.toLowerCase(Locale.ROOT).startsWith("http")
                && !embeddedBody.isEmpty()) {
                isGroup = true;
                if (convTitleRaw.isEmpty()) {
                    normalizedConversation = normalizeConversationTitle(title);
                } else {
                    normalizedConversation = convTitleRaw;
                }
                normalizedSender = "~" + embeddedSender;
                text = embeddedBody;
            }
        }

        if (!isGroup) {
            normalizedSender = normalizeConversationTitle(normalizedSender);
            normalizedConversation = normalizedSender;
        } else if (normalizedConversation.isEmpty()) {
            normalizedConversation = normalizeConversationTitle(normalizedSender);
        }

        if (isGroup && !prefs.getBoolean("saveGroupMessages", true)) {
            return result;
        }

        // Ignore outgoing/self notifications cleanly without filtering incoming messages that contain "Anda"
        if (isOwnAccountSender(normalizedSender) || isOwnAccountSender(title)) {
            return result;
        }

        long now = postTimeMs > 0 ? postTimeMs : System.currentTimeMillis();
        String dateKey = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date(now));

        SQLiteDatabase db = getWritableDatabase();

        if (prefs.getBoolean("autoDeleteOld", false)) {
            int days = prefs.getInt("autoDeleteDays", 30);
            long cutoff = now - (long) days * 24L * 60L * 60L * 1000L;
            db.delete(TABLE_MESSAGES, "timestamp < ?", new String[]{String.valueOf(cutoff)});
        }

        String safeAvatar = avatarPath != null ? avatarPath : "";
        if (!safeAvatar.isEmpty()) {
            ContentValues avatarUpdate = new ContentValues();
            avatarUpdate.put("avatar_path", safeAvatar);
            db.update(
                TABLE_MESSAGES,
                avatarUpdate,
                "LOWER(conversation_title) = ?",
                new String[]{normalizedConversation.toLowerCase(Locale.ROOT)}
            );
        }

        if (isDeletedNotificationText(text)) {
            Cursor cursor = db.query(
                TABLE_MESSAGES,
                new String[]{"id", "text"},
                "LOWER(sender) = ? AND LOWER(conversation_title) = ? AND is_deleted = 0",
                new String[]{
                    normalizedSender.toLowerCase(Locale.ROOT),
                    normalizedConversation.toLowerCase(Locale.ROOT)
                },
                null,
                null,
                "timestamp DESC",
                "1"
            );
            long targetId = -1;
            String originalText = null;
            if (cursor.moveToFirst()) {
                targetId = cursor.getLong(0);
                originalText = cursor.getString(1);
            }
            cursor.close();

            if (targetId == -1) {
                return result;
            }

            ContentValues cv = new ContentValues();
            cv.put("is_deleted", 1);
            db.update(TABLE_MESSAGES, cv, "id = ?", new String[]{String.valueOf(targetId)});

            insertLog(db, dateKey, "dihapus", "Pesan dari " + normalizedSender + " dihapus", now);

            result.savedOrUpdated = true;
            result.markedDeleted = true;
            result.deletedOriginalText = originalText;
            result.sender = normalizedSender;
            result.conversationTitle = normalizedConversation;
            result.isGroup = isGroup;
            result.text = originalText;
            return result;
        }

        // Deduplicate identical notification re-posts (same timestamp or within 5 seconds in same normalized conversation)
        long recentCutoff = now - 5000L;
        String normConvKey = normalizeThreadKey(normalizedConversation);
        Cursor dupCursor = db.query(
            TABLE_MESSAGES,
            new String[]{"id", "conversation_title", "sender", "timestamp"},
            "text = ? AND (timestamp = ? OR timestamp >= ?)",
            new String[]{text, String.valueOf(now), String.valueOf(recentCutoff)},
            null,
            null,
            null
        );
        boolean isDup = false;
        String normSenderKey = normalizeThreadKey(normalizedSender);
        while (dupCursor.moveToNext()) {
            String rowConvKey = normalizeThreadKey(dupCursor.getString(1));
            String rowSenderKey = normalizeThreadKey(dupCursor.getString(2));
            long rowTs = dupCursor.getLong(3);
            if (rowConvKey.equals(normConvKey)
                && (rowTs == now || rowSenderKey.equals(normSenderKey))) {
                isDup = true;
                break;
            }
        }
        dupCursor.close();
        if (isDup) {
            return result;
        }

        ContentValues msgValues = new ContentValues();
        msgValues.put("sender", normalizedSender);
        msgValues.put("conversation_title", normalizedConversation);
        msgValues.put("text", text);
        msgValues.put("package_name", packageName);
        msgValues.put("is_group", isGroup ? 1 : 0);
        msgValues.put("is_deleted", 0);
        msgValues.put("is_pinned", 0);
        msgValues.put("timestamp", now);
        msgValues.put("notification_key", notifKey != null ? notifKey : ("native_" + now));
        msgValues.put("avatar_path", safeAvatar);
        msgValues.put("media_path", "");
        msgValues.put("media_type", "");
        db.insert(TABLE_MESSAGES, null, msgValues);

        insertLog(db, dateKey, "pesan", "Pesan tersimpan dari " + normalizedSender, now);

        String lowerText = text.toLowerCase(Locale.ROOT);
        for (String kw : getKeywordNotifications()) {
            if (lowerText.contains(kw.toLowerCase(Locale.ROOT))) {
                result.matchedKeyword = kw;
                break;
            }
        }

        result.savedOrUpdated = true;
        result.sender = normalizedSender;
        result.conversationTitle = normalizedConversation;
        result.isGroup = isGroup;
        result.text = text;
        return result;
    }

    public synchronized boolean hasAutoSavedSourceId(String sourceId) {
        if (sourceId == null || sourceId.isEmpty()) return false;
        SQLiteDatabase db = getReadableDatabase();
        Cursor c = db.query(
            TABLE_AUTO_SV,
            new String[]{"id"},
            "source_id = ?",
            new String[]{sourceId},
            null,
            null,
            null,
            "1"
        );
        boolean exists = c.moveToFirst();
        c.close();
        return exists;
    }

    public synchronized boolean hasAutoSavedContentHash(String contentHash) {
        if (contentHash == null || contentHash.isEmpty()) return false;
        SQLiteDatabase db = getReadableDatabase();
        Cursor c = db.query(
            TABLE_AUTO_SV,
            new String[]{"id"},
            "content_hash = ?",
            new String[]{contentHash},
            null,
            null,
            null,
            "1"
        );
        boolean exists = c.moveToFirst();
        c.close();
        return exists;
    }

    public synchronized boolean hasAutoSavedFileName(String fileName) {
        if (fileName == null || fileName.isEmpty()) return false;
        SQLiteDatabase db = getReadableDatabase();
        Cursor c = db.query(
            TABLE_AUTO_SV,
            new String[]{"id"},
            "file_name = ?",
            new String[]{fileName},
            null,
            null,
            null,
            "1"
        );
        boolean exists = c.moveToFirst();
        c.close();
        return exists;
    }

    public synchronized void recordAutoSavedStatus(
        String id,
        String sourceId,
        String fileName,
        String creatorName,
        boolean isVideo,
        String mimeType,
        String savedPath,
        String quality,
        long sizeBytes,
        long savedAtMs,
        String contentHash
    ) {
        SQLiteDatabase db = getWritableDatabase();
        ContentValues cv = new ContentValues();
        cv.put("id", id);
        cv.put("source_id", sourceId);
        cv.put("file_name", fileName);
        cv.put("creator_name", creatorName);
        cv.put("is_video", isVideo ? 1 : 0);
        cv.put("mime_type", mimeType);
        cv.put("saved_path", savedPath);
        cv.put("quality", quality);
        cv.put("size_bytes", sizeBytes);
        cv.put("saved_at_ms", savedAtMs);
        cv.put("content_hash", contentHash != null ? contentHash : "");
        db.insertWithOnConflict(TABLE_AUTO_SV, null, cv, SQLiteDatabase.CONFLICT_REPLACE);

        String dateKey = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date(savedAtMs));
        insertLog(
            db,
            dateKey,
            "auto_status",
            "Auto SV menyimpan " + (isVideo ? "video" : "foto") + ": " + fileName,
            savedAtMs
        );
    }

    public synchronized JSONArray getAutoSavedStatusesJson() {
        JSONArray arr = new JSONArray();
        SQLiteDatabase db = getReadableDatabase();
        Cursor c = db.query(
            TABLE_AUTO_SV,
            null,
            null,
            null,
            null,
            null,
            "saved_at_ms DESC"
        );
        while (c.moveToNext()) {
            try {
                String savedPath = c.getString(c.getColumnIndexOrThrow("saved_path"));
                if (savedPath != null && !savedPath.startsWith("content://")) {
                    File f = new File(savedPath);
                    if (!f.exists()) continue;
                }
                boolean isVideo = c.getInt(c.getColumnIndexOrThrow("is_video")) == 1;
                JSONObject o = new JSONObject();
                o.put("id", c.getString(c.getColumnIndexOrThrow("id")));
                o.put("sourceId", c.getString(c.getColumnIndexOrThrow("source_id")));
                o.put("fileName", c.getString(c.getColumnIndexOrThrow("file_name")));
                o.put("creatorName", c.getString(c.getColumnIndexOrThrow("creator_name")));
                o.put("isVideo", isVideo);
                o.put("mimeType", c.getString(c.getColumnIndexOrThrow("mime_type")));
                o.put("savedPath", savedPath);
                o.put("quality", c.getString(c.getColumnIndexOrThrow("quality")));
                o.put("sizeBytes", c.getLong(c.getColumnIndexOrThrow("size_bytes")));
                o.put("savedAtMs", c.getLong(c.getColumnIndexOrThrow("saved_at_ms")));
                int hashIdx = c.getColumnIndex("content_hash");
                if (hashIdx >= 0) {
                    o.put("contentHash", c.getString(hashIdx));
                }
                if (isVideo && savedPath != null && !savedPath.isEmpty()) {
                    String thumb = SaverlyMediaHelper.findCachedVideoThumbnailUri(appContext, savedPath);
                    if (thumb == null) {
                        thumb = SaverlyMediaHelper.getOrGenerateVideoThumbnail(appContext, savedPath);
                    }
                    if (thumb != null) {
                        o.put("thumbnailUri", thumb);
                    }
                }
                arr.put(o);
            } catch (Exception ignored) {
            }
        }
        c.close();
        return arr;
    }

    public synchronized String deleteAutoSavedStatusRecord(String id) {
        if (id == null || id.isEmpty()) return null;
        SQLiteDatabase db = getWritableDatabase();
        Cursor c = db.query(
            TABLE_AUTO_SV,
            new String[]{"saved_path"},
            "id = ?",
            new String[]{id},
            null,
            null,
            null
        );
        String savedPath = null;
        if (c.moveToFirst()) {
            savedPath = c.getString(0);
        }
        c.close();
        db.delete(TABLE_AUTO_SV, "id = ?", new String[]{id});
        return savedPath;
    }

    private void insertLog(SQLiteDatabase db, String dateKey, String actionType, String detail, long timestamp) {
        ContentValues logValues = new ContentValues();
        logValues.put("date_key", dateKey);
        logValues.put("action_type", actionType);
        logValues.put("detail", detail);
        logValues.put("timestamp", timestamp);
        db.insert(TABLE_LOGS, null, logValues);
    }

    private String normalizePackage(String pkg) {
        if ("com.whatsapp.w4b".equals(pkg)) return "com.whatsapp.w4b";
        return "com.whatsapp";
    }

    private boolean isDeletedNotificationText(String text) {
        String lower = text.toLowerCase(Locale.ROOT);
        return lower.contains("pesan ini telah dihapus")
            || lower.contains("this message was deleted")
            || lower.contains("you deleted this message")
            || lower.contains("anda menghapus pesan ini");
    }

    private boolean isIgnoredPlaceholder(String title, String text) {
        String lowerTitle = title.toLowerCase(Locale.ROOT);
        String lowerText = text.toLowerCase(Locale.ROOT);
        if ("whatsapp".equals(lowerTitle)
            || "whatsapp business".equals(lowerTitle)
            || "whatsapp web".equals(lowerTitle)) {
            if (lowerText.matches("^\\d+\\s+(new\\s+)?messages?(\\s+from\\s+\\d+\\s+chats?)?$")
                || lowerText.matches("^\\d+\\s+pesan(\\s+baru)?(\\s+dari\\s+\\d+\\s+chat)?$")
                || lowerText.contains("checking for new messages")
                || lowerText.contains("memeriksa pesan baru")
                || lowerText.contains("backing up")
                || lowerText.contains("mencadangkan")
                || lowerText.contains("cadangan")
                || lowerText.contains("restoring")
                || lowerText.contains("memulihkan")
                || lowerText.contains("currently active")
                || lowerText.contains("sedang aktif")
                || lowerText.contains("perangkat tertaut")
                || lowerText.contains("linked devices")) {
                return true;
            }
        }
        return false;
    }

    public synchronized JSONArray getMessagesJson() {
        JSONArray arr = new JSONArray();
        SQLiteDatabase db = getReadableDatabase();
        Cursor c = db.query(
            TABLE_MESSAGES,
            null,
            "package_name IN ('com.whatsapp', 'com.whatsapp.w4b')",
            null,
            null,
            null,
            "is_pinned DESC, timestamp DESC"
        );
        while (c.moveToNext()) {
            try {
                String sender = c.getString(c.getColumnIndexOrThrow("sender"));
                if (isOwnAccountSender(sender)) continue;
                JSONObject o = new JSONObject();
                o.put("id", c.getLong(c.getColumnIndexOrThrow("id")));
                o.put("sender", sender);
                o.put("conversationTitle", normalizeConversationTitle(c.getString(c.getColumnIndexOrThrow("conversation_title"))));
                o.put("text", c.getString(c.getColumnIndexOrThrow("text")));
                o.put("packageName", c.getString(c.getColumnIndexOrThrow("package_name")));
                o.put("isGroup", c.getInt(c.getColumnIndexOrThrow("is_group")) == 1);
                o.put("isDeleted", c.getInt(c.getColumnIndexOrThrow("is_deleted")) == 1);
                o.put("isPinned", c.getInt(c.getColumnIndexOrThrow("is_pinned")) == 1);
                o.put("timestamp", c.getLong(c.getColumnIndexOrThrow("timestamp")));
                o.put("notificationKey", c.getString(c.getColumnIndexOrThrow("notification_key")));
                int avatarIdx = c.getColumnIndex("avatar_path");
                o.put("avatarPath", avatarIdx >= 0 ? c.getString(avatarIdx) : "");
                int mediaPathIdx = c.getColumnIndex("media_path");
                o.put("mediaPath", mediaPathIdx >= 0 ? c.getString(mediaPathIdx) : "");
                int mediaTypeIdx = c.getColumnIndex("media_type");
                o.put("mediaType", mediaTypeIdx >= 0 ? c.getString(mediaTypeIdx) : "");
                arr.put(o);
            } catch (Exception ignored) {
            }
        }
        c.close();
        return arr;
    }

    public synchronized void attachMediaToMessage(long messageId, String mediaPath, String mediaType) {
        if (messageId <= 0 || mediaPath == null || mediaPath.trim().isEmpty()) return;
        SQLiteDatabase db = getWritableDatabase();
        ContentValues cv = new ContentValues();
        cv.put("media_path", mediaPath.trim());
        cv.put("media_type", mediaType != null ? mediaType.trim() : "");
        db.update(TABLE_MESSAGES, cv, "id = ?", new String[]{String.valueOf(messageId)});
    }

    public synchronized JSONArray getActivityLogsJson() {
        JSONArray arr = new JSONArray();
        SQLiteDatabase db = getReadableDatabase();
        Cursor c = db.query(
            TABLE_LOGS,
            null,
            null,
            null,
            null,
            null,
            "timestamp DESC"
        );
        while (c.moveToNext()) {
            try {
                JSONObject o = new JSONObject();
                o.put("id", c.getLong(c.getColumnIndexOrThrow("id")));
                o.put("dateKey", c.getString(c.getColumnIndexOrThrow("date_key")));
                o.put("actionType", c.getString(c.getColumnIndexOrThrow("action_type")));
                o.put("detail", c.getString(c.getColumnIndexOrThrow("detail")));
                o.put("timestamp", c.getLong(c.getColumnIndexOrThrow("timestamp")));
                arr.put(o);
            } catch (Exception ignored) {
            }
        }
        c.close();
        return arr;
    }

    public synchronized void clearSenders(List<String> senders) {
        if (senders == null || senders.isEmpty()) return;
        java.util.Set<String> targetKeys = new java.util.HashSet<>();
        for (String sender : senders) {
            String key = normalizeThreadKey(sender);
            if (!key.isEmpty()) targetKeys.add(key);
        }
        if (targetKeys.isEmpty()) return;
        SQLiteDatabase db = getWritableDatabase();
        List<Long> idsToDelete = new ArrayList<>();
        Cursor c = db.query(TABLE_MESSAGES, new String[]{"id", "conversation_title", "sender"}, null, null, null, null, null);
        while (c.moveToNext()) {
            String convKey = normalizeThreadKey(c.getString(1));
            String senderKey = normalizeThreadKey(c.getString(2));
            if (targetKeys.contains(convKey) || targetKeys.contains(senderKey)) {
                idsToDelete.add(c.getLong(0));
            }
        }
        c.close();
        for (Long id : idsToDelete) {
            db.delete(TABLE_MESSAGES, "id = ?", new String[]{String.valueOf(id)});
        }
    }

    public synchronized void deleteThread(String conversationTitle, boolean isGroup) {
        String targetKey = normalizeThreadKey(conversationTitle);
        if (targetKey.isEmpty()) return;
        SQLiteDatabase db = getWritableDatabase();
        List<Long> idsToDelete = new ArrayList<>();
        Cursor c = db.query(TABLE_MESSAGES, new String[]{"id", "conversation_title", "sender"}, null, null, null, null, null);
        while (c.moveToNext()) {
            String convKey = normalizeThreadKey(c.getString(1));
            String senderKey = normalizeThreadKey(c.getString(2));
            if (targetKey.equals(convKey) || (convKey.isEmpty() && targetKey.equals(senderKey))) {
                idsToDelete.add(c.getLong(0));
            }
        }
        c.close();
        for (Long id : idsToDelete) {
            db.delete(TABLE_MESSAGES, "id = ?", new String[]{String.valueOf(id)});
        }
    }

    public synchronized void clearAllMessages() {
        SQLiteDatabase db = getWritableDatabase();
        db.delete(TABLE_MESSAGES, null, null);
    }

    public synchronized void clearAllLogs() {
        SQLiteDatabase db = getWritableDatabase();
        db.delete(TABLE_LOGS, null, null);
    }
}
