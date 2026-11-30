package com.saverly.app;

import android.Manifest;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;
import android.net.Uri;
import android.provider.ContactsContract;

import androidx.core.content.ContextCompat;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

public class SaverlyNativeStore extends SQLiteOpenHelper {

    private static final String DB_NAME = "saverly_native.db";
    private static final int DB_VERSION = 3;
    private static final String PREFS_NAME = "saverly_native_prefs";

    private static final String TABLE_MESSAGES = "saved_messages";
    private static final String TABLE_LOGS = "activity_logs";
    private static final String TABLE_AUTO_SV = "auto_saved_statuses";
    private static final String TABLE_AUTO_RESPONSE_HIST = "auto_response_history";
    private static final String TABLE_AUTO_RESPONSE_COOLDOWN = "auto_response_cooldowns";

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
                "saved_at_ms INTEGER NOT NULL" +
            ")"
        );
        db.execSQL(
            "CREATE TABLE IF NOT EXISTS " + TABLE_AUTO_RESPONSE_HIST + " (" +
                "id TEXT PRIMARY KEY," +
                "recipient TEXT NOT NULL," +
                "incoming_text TEXT NOT NULL," +
                "reply_text TEXT NOT NULL," +
                "matched_keyword TEXT NOT NULL DEFAULT ''," +
                "package_name TEXT NOT NULL," +
                "timestamp INTEGER NOT NULL" +
            ")"
        );
        db.execSQL(
            "CREATE TABLE IF NOT EXISTS " + TABLE_AUTO_RESPONSE_COOLDOWN + " (" +
                "recipient_key TEXT PRIMARY KEY," +
                "last_sent_ms INTEGER NOT NULL" +
            ")"
        );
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
        return getPrefs().getString("autoSvQuality", "ORIGINAL");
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

            // Auto SV settings
            editor.putBoolean("autoStatusViewEnabled", obj.optBoolean("autoStatusViewEnabled", true));
            editor.putString("autoSvMediaType", obj.optString("autoSvMediaType", "BOTH"));
            editor.putString("autoSvFolderMode", obj.optString("autoSvFolderMode", "DEFAULT"));
            editor.putString("autoSvQuality", obj.optString("autoSvQuality", "ORIGINAL"));

            // Auto Response settings
            editor.putBoolean("autoResponseEnabled", obj.optBoolean("autoResponseEnabled", false));
            editor.putString(
                "autoResponseDefaultReply",
                obj.optString("autoResponseDefaultReply", "Maaf, saya sedang sibuk, nanti saya balas ya")
            );
            editor.putString("autoResponseTarget", obj.optString("autoResponseTarget", "ALL"));
            JSONArray specArr = obj.optJSONArray("autoResponseSpecificNumbers");
            editor.putString("autoResponseSpecificNumbers", specArr != null ? specArr.toString() : "[]");
            editor.putBoolean("autoResponseScheduleEnabled", obj.optBoolean("autoResponseScheduleEnabled", false));
            editor.putString("autoResponseStartTime", obj.optString("autoResponseStartTime", "08:00"));
            editor.putString("autoResponseEndTime", obj.optString("autoResponseEndTime", "17:00"));
            JSONArray daysArr = obj.optJSONArray("autoResponseDays");
            editor.putString("autoResponseDays", daysArr != null ? daysArr.toString() : "[1,2,3,4,5,6,7]");
            editor.putInt("autoResponseCooldownMinutes", obj.optInt("autoResponseCooldownMinutes", 10));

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

    public static class AutoReplyDecision {
        public String replyText;
        public String matchedKeyword;
    }

    public synchronized AutoReplyDecision findAutoResponseDecision(
        Context ctx,
        String incomingText,
        String sender,
        String conversationTitle,
        boolean isGroup,
        long nowMs
    ) {
        SharedPreferences prefs = getPrefs();
        if (!prefs.getBoolean("autoResponseEnabled", false)) {
            return null;
        }
        if (incomingText == null) return null;

        if (!isWithinAutoResponseSchedule(prefs, nowMs)) {
            return null;
        }
        if (!matchesAutoResponseTarget(ctx, prefs, sender, conversationTitle, isGroup)) {
            return null;
        }

        String recipientKey = (conversationTitle != null ? conversationTitle : "").toLowerCase(Locale.ROOT)
            + "__" + (sender != null ? sender : "").toLowerCase(Locale.ROOT);
        int cooldownMin = prefs.getInt("autoResponseCooldownMinutes", 10);
        long cooldownMs = (long) Math.max(1, cooldownMin) * 60L * 1000L;

        SQLiteDatabase db = getReadableDatabase();
        Cursor c = db.query(
            TABLE_AUTO_RESPONSE_COOLDOWN,
            new String[]{"last_sent_ms"},
            "recipient_key = ?",
            new String[]{recipientKey},
            null,
            null,
            null
        );
        long lastSent = 0L;
        if (c.moveToFirst()) {
            lastSent = c.getLong(0);
        }
        c.close();
        if (lastSent > 0L && (nowMs - lastSent) < cooldownMs) {
            return null;
        }

        String lower = incomingText.toLowerCase(Locale.ROOT);
        try {
            String raw = prefs.getString("autoResponseRules", "[]");
            JSONArray arr = new JSONArray(raw);
            for (int i = 0; i < arr.length(); i++) {
                JSONObject rule = arr.optJSONObject(i);
                if (rule == null) continue;
                boolean active = rule.optBoolean("active", false);
                String trigger = rule.optString("trigger", "").trim();
                String reply = rule.optString("reply", "").trim();
                if (active && !trigger.isEmpty() && !reply.isEmpty()) {
                    if (lower.contains(trigger.toLowerCase(Locale.ROOT))) {
                        AutoReplyDecision decision = new AutoReplyDecision();
                        decision.replyText = reply;
                        decision.matchedKeyword = trigger;
                        return decision;
                    }
                }
            }
        } catch (Exception ignored) {
        }

        String defaultReply = prefs.getString("autoResponseDefaultReply", "").trim();
        if (!defaultReply.isEmpty()) {
            AutoReplyDecision decision = new AutoReplyDecision();
            decision.replyText = defaultReply;
            decision.matchedKeyword = "";
            return decision;
        }
        return null;
    }

    private boolean isWithinAutoResponseSchedule(SharedPreferences prefs, long nowMs) {
        if (!prefs.getBoolean("autoResponseScheduleEnabled", false)) {
            return true;
        }
        Calendar cal = Calendar.getInstance();
        cal.setTimeInMillis(nowMs);
        int calDay = cal.get(Calendar.DAY_OF_WEEK); // SUNDAY=1 .. SATURDAY=7
        int isoDay = (calDay == Calendar.SUNDAY) ? 7 : (calDay - 1); // 1=Sen .. 7=Min

        boolean dayAllowed = false;
        try {
            JSONArray daysArr = new JSONArray(prefs.getString("autoResponseDays", "[1,2,3,4,5,6,7]"));
            for (int i = 0; i < daysArr.length(); i++) {
                if (daysArr.optInt(i, -1) == isoDay) {
                    dayAllowed = true;
                    break;
                }
            }
        } catch (Exception e) {
            dayAllowed = true;
        }
        if (!dayAllowed) return false;

        int nowMin = cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE);
        int startMin = parseHhMm(prefs.getString("autoResponseStartTime", "08:00"));
        int endMin = parseHhMm(prefs.getString("autoResponseEndTime", "17:00"));
        if (startMin == endMin) return true;
        if (startMin < endMin) {
            return nowMin >= startMin && nowMin <= endMin;
        }
        return nowMin >= startMin || nowMin <= endMin;
    }

    private int parseHhMm(String hhmm) {
        try {
            String[] parts = hhmm.split(":");
            int h = Integer.parseInt(parts[0]);
            int m = Integer.parseInt(parts[1]);
            return Math.max(0, Math.min(1439, h * 60 + m));
        } catch (Exception e) {
            return 0;
        }
    }

    private boolean matchesAutoResponseTarget(
        Context ctx,
        SharedPreferences prefs,
        String sender,
        String conversationTitle,
        boolean isGroup
    ) {
        String target = prefs.getString("autoResponseTarget", "ALL");
        if ("ALL".equals(target)) return true;

        String safeSender = sender != null ? sender.trim() : "";
        String safeConv = conversationTitle != null ? conversationTitle.trim() : safeSender;

        if ("CONTACTS_ONLY".equals(target)) {
            if (isGroup) return false;
            if (ContextCompat.checkSelfPermission(ctx, Manifest.permission.READ_CONTACTS)
                == PackageManager.PERMISSION_GRANTED) {
                return existsInDeviceContacts(ctx, safeSender) || existsInDeviceContacts(ctx, safeConv);
            }
            return !safeSender.matches("^\\+?\\d[\\d\\s\\-()]{5,}$");
        }

        if ("SPECIFIC_NUMBERS".equals(target)) {
            try {
                JSONArray arr = new JSONArray(prefs.getString("autoResponseSpecificNumbers", "[]"));
                if (arr.length() == 0) return false;
                String senderLower = safeSender.toLowerCase(Locale.ROOT);
                String convLower = safeConv.toLowerCase(Locale.ROOT);
                String senderDigits = normalizePhoneDigits(safeSender);
                String convDigits = normalizePhoneDigits(safeConv);

                for (int i = 0; i < arr.length(); i++) {
                    String entry = arr.optString(i, "").trim();
                    if (entry.isEmpty()) continue;
                    String entryLower = entry.toLowerCase(Locale.ROOT);
                    if (senderLower.contains(entryLower) || convLower.contains(entryLower)) {
                        return true;
                    }
                    String entryDigits = normalizePhoneDigits(entry);
                    if (entryDigits.length() >= 6) {
                        if ((!senderDigits.isEmpty() && (senderDigits.endsWith(entryDigits) || entryDigits.endsWith(senderDigits)))
                            || (!convDigits.isEmpty() && (convDigits.endsWith(entryDigits) || entryDigits.endsWith(convDigits)))) {
                            return true;
                        }
                    }
                }
            } catch (Exception ignored) {
            }
            return false;
        }
        return true;
    }

    private String normalizePhoneDigits(String raw) {
        String digits = raw.replaceAll("\\D+", "");
        if (digits.startsWith("62")) {
            return "0" + digits.substring(2);
        }
        return digits;
    }

    private boolean existsInDeviceContacts(Context ctx, String queryNameOrPhone) {
        if (queryNameOrPhone == null || queryNameOrPhone.trim().isEmpty()) return false;
        Cursor cursor = null;
        try {
            ContentResolver cr = ctx.getContentResolver();
            Uri lookupUri = Uri.withAppendedPath(
                ContactsContract.Contacts.CONTENT_FILTER_URI,
                Uri.encode(queryNameOrPhone.trim())
            );
            cursor = cr.query(
                lookupUri,
                new String[]{ContactsContract.Contacts._ID},
                null,
                null,
                null
            );
            if (cursor != null && cursor.moveToFirst()) {
                return true;
            }
        } catch (Exception ignored) {
        } finally {
            if (cursor != null) cursor.close();
        }
        return false;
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

    public synchronized void recordAutoResponseSent(
        String sender,
        String conversationTitle,
        boolean isGroup,
        String incomingText,
        String reply,
        String matchedKeyword,
        String packageName
    ) {
        long now = System.currentTimeMillis();
        String normConv = normalizeConversationTitle(conversationTitle);
        String dateKey = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date(now));
        SQLiteDatabase db = getWritableDatabase();

        String recipientKey = normConv.toLowerCase(Locale.ROOT) + "__" +
            (sender != null ? sender.toLowerCase(Locale.ROOT) : "");
        ContentValues cdCv = new ContentValues();
        cdCv.put("recipient_key", recipientKey);
        cdCv.put("last_sent_ms", now);
        db.insertWithOnConflict(
            TABLE_AUTO_RESPONSE_COOLDOWN,
            null,
            cdCv,
            SQLiteDatabase.CONFLICT_REPLACE
        );

        ContentValues msgValues = new ContentValues();
        msgValues.put("sender", "Anda (Auto Response)");
        msgValues.put("conversation_title", normConv);
        msgValues.put("text", reply);
        msgValues.put("package_name", normalizePackage(packageName));
        msgValues.put("is_group", isGroup ? 1 : 0);
        msgValues.put("is_deleted", 0);
        msgValues.put("is_pinned", 0);
        msgValues.put("timestamp", now);
        msgValues.put("notification_key", "auto_" + now);
        msgValues.put("avatar_path", "");
        db.insert(TABLE_MESSAGES, null, msgValues);

        ContentValues histCv = new ContentValues();
        histCv.put("id", "ar_" + now + "_" + Math.abs(reply.hashCode()));
        histCv.put("recipient", sender != null && !sender.isEmpty() ? sender : normConv);
        histCv.put("incoming_text", incomingText != null ? incomingText : "");
        histCv.put("reply_text", reply);
        histCv.put("matched_keyword", matchedKeyword != null ? matchedKeyword : "");
        histCv.put("package_name", normalizePackage(packageName));
        histCv.put("timestamp", now);
        db.insertWithOnConflict(TABLE_AUTO_RESPONSE_HIST, null, histCv, SQLiteDatabase.CONFLICT_REPLACE);

        insertLog(db, dateKey, "auto_response", "Auto-response ke " + sender + ": \"" + reply + "\"", now);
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
        long savedAtMs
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
                JSONObject o = new JSONObject();
                o.put("id", c.getString(c.getColumnIndexOrThrow("id")));
                o.put("sourceId", c.getString(c.getColumnIndexOrThrow("source_id")));
                o.put("fileName", c.getString(c.getColumnIndexOrThrow("file_name")));
                o.put("creatorName", c.getString(c.getColumnIndexOrThrow("creator_name")));
                o.put("isVideo", c.getInt(c.getColumnIndexOrThrow("is_video")) == 1);
                o.put("mimeType", c.getString(c.getColumnIndexOrThrow("mime_type")));
                o.put("savedPath", savedPath);
                o.put("quality", c.getString(c.getColumnIndexOrThrow("quality")));
                o.put("sizeBytes", c.getLong(c.getColumnIndexOrThrow("size_bytes")));
                o.put("savedAtMs", c.getLong(c.getColumnIndexOrThrow("saved_at_ms")));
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

    public synchronized JSONArray getAutoResponseHistoryJson() {
        JSONArray arr = new JSONArray();
        SQLiteDatabase db = getReadableDatabase();
        Cursor c = db.query(
            TABLE_AUTO_RESPONSE_HIST,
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
                o.put("id", c.getString(c.getColumnIndexOrThrow("id")));
                o.put("recipient", c.getString(c.getColumnIndexOrThrow("recipient")));
                o.put("incomingText", c.getString(c.getColumnIndexOrThrow("incoming_text")));
                o.put("replyText", c.getString(c.getColumnIndexOrThrow("reply_text")));
                o.put("matchedKeyword", c.getString(c.getColumnIndexOrThrow("matched_keyword")));
                o.put("packageName", c.getString(c.getColumnIndexOrThrow("package_name")));
                o.put("timestamp", c.getLong(c.getColumnIndexOrThrow("timestamp")));
                arr.put(o);
            } catch (Exception ignored) {
            }
        }
        c.close();
        return arr;
    }

    public synchronized void clearAutoResponseHistoryAndCooldowns() {
        SQLiteDatabase db = getWritableDatabase();
        db.delete(TABLE_AUTO_RESPONSE_HIST, null, null);
        db.delete(TABLE_AUTO_RESPONSE_COOLDOWN, null, null);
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
