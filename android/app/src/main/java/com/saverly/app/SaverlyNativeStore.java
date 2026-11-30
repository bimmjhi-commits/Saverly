package com.saverly.app;

import android.content.ContentValues;
import android.content.Context;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

public class SaverlyNativeStore extends SQLiteOpenHelper {

    private static final String DB_NAME = "saverly_native.db";
    private static final int DB_VERSION = 2;
    private static final String PREFS_NAME = "saverly_native_prefs";

    private static final String TABLE_MESSAGES = "saved_messages";
    private static final String TABLE_LOGS = "activity_logs";

    private static final Pattern GROUP_COUNT_SUFFIX =
        Pattern.compile("\\s*\\(\\d+\\s+(?:pesan|messages?)\\)\\s*$", Pattern.CASE_INSENSITIVE);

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
                "avatar_path TEXT NOT NULL DEFAULT ''" +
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
    }

    @Override
    public void onUpgrade(SQLiteDatabase db, int oldVersion, int newVersion) {
        ensureAvatarColumn(db);
    }

    @Override
    public void onOpen(SQLiteDatabase db) {
        super.onOpen(db);
        ensureAvatarColumn(db);
    }

    private void ensureAvatarColumn(SQLiteDatabase db) {
        boolean hasCol = false;
        Cursor c = db.rawQuery("PRAGMA table_info(" + TABLE_MESSAGES + ")", null);
        while (c.moveToNext()) {
            String colName = c.getString(c.getColumnIndexOrThrow("name"));
            if ("avatar_path".equals(colName)) {
                hasCol = true;
                break;
            }
        }
        c.close();
        if (!hasCol) {
            db.execSQL("ALTER TABLE " + TABLE_MESSAGES + " ADD COLUMN avatar_path TEXT NOT NULL DEFAULT ''");
        }
    }

    public static String normalizeConversationTitle(String raw) {
        if (raw == null) return "";
        String trimmed = raw.trim();
        return GROUP_COUNT_SUFFIX.matcher(trimmed).replaceAll("").trim();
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

    public synchronized void syncSettingsJson(String rawJson) {
        try {
            JSONObject obj = new JSONObject(rawJson);
            SharedPreferences.Editor editor = getPrefs().edit();
            editor.putString("sourcePackage", obj.optString("sourcePackage", "all"));
            editor.putBoolean("saveMessages", obj.optBoolean("saveMessages", true));
            editor.putBoolean("saveGroupMessages", obj.optBoolean("saveGroupMessages", true));
            editor.putBoolean("listenerEnabled", obj.optBoolean("listenerEnabled", true));
            editor.putBoolean("keywordVibrationEnabled", obj.optBoolean("keywordVibrationEnabled", true));
            editor.putBoolean("autoResponseEnabled", obj.optBoolean("autoResponseEnabled", false));
            editor.putBoolean("autoDeleteOld", obj.optBoolean("autoDeleteOld", false));
            editor.putInt("autoDeleteDays", obj.optInt("autoDeleteDays", 30));

            JSONArray kwArr = obj.optJSONArray("keywordNotifications");
            editor.putString("keywordNotifications", kwArr != null ? kwArr.toString() : "[]");

            JSONArray rulesArr = obj.optJSONArray("autoResponseRules");
            editor.putString("autoResponseRules", rulesArr != null ? rulesArr.toString() : "[]");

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

    public String findAutoResponseReply(String incomingText) {
        if (!getPrefs().getBoolean("autoResponseEnabled", false)) {
            return null;
        }
        if (incomingText == null) return null;
        String lower = incomingText.toLowerCase(Locale.ROOT);
        try {
            String raw = getPrefs().getString("autoResponseRules", "[]");
            JSONArray arr = new JSONArray(raw);
            for (int i = 0; i < arr.length(); i++) {
                JSONObject rule = arr.optJSONObject(i);
                if (rule == null) continue;
                boolean active = rule.optBoolean("active", false);
                String trigger = rule.optString("trigger", "").trim();
                String reply = rule.optString("reply", "").trim();
                if (active && !trigger.isEmpty() && !reply.isEmpty()) {
                    if (lower.contains(trigger.toLowerCase(Locale.ROOT))) {
                        return reply;
                    }
                }
            }
        } catch (Exception ignored) {
        }
        return null;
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

        String sourceFilter = prefs.getString("sourcePackage", "all");
        if (!"all".equals(sourceFilter) && !sourceFilter.equals(packageName)) {
            return result;
        }

        String title = rawTitle != null ? rawTitle.trim() : "";
        String text = rawText != null ? rawText.trim() : "";
        if (title.isEmpty() || text.isEmpty()) {
            return result;
        }

        if (isIgnoredPlaceholder(title, text)) {
            return result;
        }

        String convTitleRaw = conversationTitle != null ? conversationTitle.trim() : "";
        boolean isGroup = isGroupExtra
            || (!convTitleRaw.isEmpty() && !normalizeConversationTitle(convTitleRaw).equals(normalizeConversationTitle(title)))
            || title.contains(":");

        if (isGroup && !prefs.getBoolean("saveGroupMessages", true)) {
            return result;
        }

        String normalizedSender = title;
        String normalizedConversation = normalizeConversationTitle(convTitleRaw.isEmpty() ? title : convTitleRaw);
        if (title.contains(":")) {
            int idx = title.indexOf(':');
            String beforeColon = normalizeConversationTitle(title.substring(0, idx));
            String afterColon = title.substring(idx + 1).trim();
            if (!beforeColon.isEmpty()) {
                if (convTitleRaw.isEmpty()) {
                    normalizedConversation = beforeColon;
                }
                normalizedSender = afterColon.isEmpty() ? normalizedConversation : afterColon;
            }
        }
        if (!isGroup) {
            normalizedSender = normalizeConversationTitle(normalizedSender);
            normalizedConversation = normalizedSender;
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
                "conversation_title = ? AND is_group = ?",
                new String[]{normalizedConversation, isGroup ? "1" : "0"}
            );
        }

        if (isDeletedNotificationText(text)) {
            Cursor cursor = db.query(
                TABLE_MESSAGES,
                new String[]{"id", "text"},
                "sender = ? AND conversation_title = ? AND is_deleted = 0",
                new String[]{normalizedSender, normalizedConversation},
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

        // Deduplicate within 3 seconds
        long recentCutoff = now - 3000L;
        Cursor dupCursor = db.query(
            TABLE_MESSAGES,
            new String[]{"id"},
            "sender = ? AND conversation_title = ? AND text = ? AND timestamp >= ?",
            new String[]{normalizedSender, normalizedConversation, text, String.valueOf(recentCutoff)},
            null,
            null,
            null,
            "1"
        );
        boolean isDup = dupCursor.moveToFirst();
        dupCursor.close();
        if (isDup) {
            return result;
        }

        ContentValues msgValues = new ContentValues();
        msgValues.put("sender", normalizedSender);
        msgValues.put("conversation_title", normalizedConversation);
        msgValues.put("text", text);
        msgValues.put("package_name", normalizePackage(packageName));
        msgValues.put("is_group", isGroup ? 1 : 0);
        msgValues.put("is_deleted", 0);
        msgValues.put("is_pinned", 0);
        msgValues.put("timestamp", now);
        msgValues.put("notification_key", notifKey != null ? notifKey : ("native_" + now));
        msgValues.put("avatar_path", safeAvatar);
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

    public synchronized void recordAutoResponseLog(
        String sender,
        String conversationTitle,
        boolean isGroup,
        String reply,
        String packageName
    ) {
        long now = System.currentTimeMillis();
        String dateKey = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date(now));
        SQLiteDatabase db = getWritableDatabase();

        ContentValues msgValues = new ContentValues();
        msgValues.put("sender", "Anda (Auto Response)");
        msgValues.put("conversation_title", normalizeConversationTitle(conversationTitle));
        msgValues.put("text", reply);
        msgValues.put("package_name", normalizePackage(packageName));
        msgValues.put("is_group", isGroup ? 1 : 0);
        msgValues.put("is_deleted", 0);
        msgValues.put("is_pinned", 0);
        msgValues.put("timestamp", now);
        msgValues.put("notification_key", "auto_" + now);
        msgValues.put("avatar_path", "");
        db.insert(TABLE_MESSAGES, null, msgValues);

        insertLog(db, dateKey, "auto_response", "Auto-response ke " + sender + ": \"" + reply + "\"", now);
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
        if ("whatsapp".equals(lowerTitle) || "whatsapp business".equals(lowerTitle)) {
            if (lowerText.matches("^\\d+\\s+(new\\s+)?messages?(\\s+from\\s+\\d+\\s+chats?)?$")
                || lowerText.matches("^\\d+\\s+pesan(\\s+baru)?(\\s+dari\\s+\\d+\\s+chat)?$")
                || lowerText.contains("checking for new messages")
                || lowerText.contains("memeriksa pesan baru")) {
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
            null,
            null,
            null,
            null,
            "is_pinned DESC, timestamp DESC"
        );
        while (c.moveToNext()) {
            try {
                JSONObject o = new JSONObject();
                o.put("id", c.getLong(c.getColumnIndexOrThrow("id")));
                o.put("sender", c.getString(c.getColumnIndexOrThrow("sender")));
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
                arr.put(o);
            } catch (Exception ignored) {
            }
        }
        c.close();
        return arr;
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
        SQLiteDatabase db = getWritableDatabase();
        for (String sender : senders) {
            String norm = normalizeConversationTitle(sender);
            db.delete(
                TABLE_MESSAGES,
                "sender = ? OR conversation_title = ? OR conversation_title = ? OR conversation_title LIKE ?",
                new String[]{sender, sender, norm, norm + " (%"}
            );
        }
    }

    public synchronized void deleteThread(String conversationTitle, boolean isGroup) {
        if (conversationTitle == null || conversationTitle.trim().isEmpty()) return;
        SQLiteDatabase db = getWritableDatabase();
        String norm = normalizeConversationTitle(conversationTitle);
        db.delete(
            TABLE_MESSAGES,
            "(conversation_title = ? OR conversation_title = ? OR conversation_title LIKE ?) AND is_group = ?",
            new String[]{conversationTitle, norm, norm + " (%", isGroup ? "1" : "0"}
        );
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
