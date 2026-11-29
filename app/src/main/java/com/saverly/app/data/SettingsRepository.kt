package com.saverly.app.data

import android.content.Context
import android.content.SharedPreferences
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import org.json.JSONArray
import org.json.JSONObject
import java.security.MessageDigest

enum class LockMethod {
    NONE,
    PIN4,
    PIN6,
    PASSWORD
}

data class AutoResponseRule(
    val id: String,
    val trigger: String,
    val replyText: String
)

data class SaverlySettingsState(
    val sourcePackage: String = "all", // "all", "com.whatsapp", "com.whatsapp.w4b"
    val saveMessages: Boolean = true,
    val saveGroupMessages: Boolean = true,
    val foregroundServiceEnabled: Boolean = false,
    val autoDeleteOld: Boolean = false,
    val autoDeleteDays: Int = 30,
    val mediaFolderAccess: Boolean = true,
    val highlightWordsEnabled: Boolean = true,
    val highlightedWords: List<String> = emptyList(),
    val keywordAlertEnabled: Boolean = true,
    val keywordVibrationEnabled: Boolean = true,
    val keywordNotifications: List<String> = emptyList(),
    val autoSvEnabled: Boolean = false,
    val autoResponseEnabled: Boolean = false,
    val autoResponseStartHour: Int = 0,
    val autoResponseStartMinute: Int = 0,
    val autoResponseEndHour: Int = 23,
    val autoResponseEndMinute: Int = 59,
    val autoResponseRules: List<AutoResponseRule> = emptyList(),
    val whatsappTreeUri: String = "",
    val lockMethod: LockMethod = LockMethod.NONE,
    val biometricEnabled: Boolean = false,
    val biometricAutoPrompt: Boolean = true
)

class SettingsRepository private constructor(context: Context) {
    private val prefs: SharedPreferences =
        context.applicationContext.getSharedPreferences("saverly_native_prefs", Context.MODE_PRIVATE)

    private val _state = MutableStateFlow(loadState())
    val state: StateFlow<SaverlySettingsState> = _state.asStateFlow()

    private fun loadState(): SaverlySettingsState {
        val methodStr = prefs.getString(KEY_LOCK_METHOD, LockMethod.NONE.name) ?: LockMethod.NONE.name
        val method = runCatching { LockMethod.valueOf(methodStr) }.getOrDefault(LockMethod.NONE)
        return SaverlySettingsState(
            sourcePackage = prefs.getString(KEY_SOURCE_PACKAGE, "all") ?: "all",
            saveMessages = prefs.getBoolean(KEY_SAVE_MESSAGES, true),
            saveGroupMessages = prefs.getBoolean(KEY_SAVE_GROUP_MESSAGES, true),
            foregroundServiceEnabled = prefs.getBoolean(KEY_FOREGROUND_SERVICE, false),
            autoDeleteOld = prefs.getBoolean(KEY_AUTO_DELETE_OLD, false),
            autoDeleteDays = if (prefs.getInt(KEY_AUTO_DELETE_DAYS, 30) == 90) 90 else 30,
            mediaFolderAccess = prefs.getBoolean(KEY_MEDIA_FOLDER_ACCESS, true),
            highlightWordsEnabled = prefs.getBoolean(KEY_HIGHLIGHT_ENABLED, true),
            highlightedWords = readStringList(KEY_HIGHLIGHT_WORDS),
            keywordAlertEnabled = prefs.getBoolean(KEY_KEYWORD_ALERT_ENABLED, true),
            keywordVibrationEnabled = prefs.getBoolean(KEY_KEYWORD_VIBRATION_ENABLED, true),
            keywordNotifications = readStringList(KEY_KEYWORD_NOTIFS),
            autoSvEnabled = prefs.getBoolean(KEY_AUTO_SV_ENABLED, false),
            autoResponseEnabled = prefs.getBoolean(KEY_AUTO_RESPONSE_ENABLED, false),
            autoResponseStartHour = prefs.getInt(KEY_AUTO_RESPONSE_START_HOUR, 0).coerceIn(0, 23),
            autoResponseStartMinute = prefs.getInt(KEY_AUTO_RESPONSE_START_MIN, 0).coerceIn(0, 59),
            autoResponseEndHour = prefs.getInt(KEY_AUTO_RESPONSE_END_HOUR, 23).coerceIn(0, 23),
            autoResponseEndMinute = prefs.getInt(KEY_AUTO_RESPONSE_END_MIN, 59).coerceIn(0, 59),
            autoResponseRules = readAutoResponseRules(),
            whatsappTreeUri = prefs.getString(KEY_WHATSAPP_TREE_URI, "") ?: "",
            lockMethod = method,
            biometricEnabled = prefs.getBoolean(KEY_BIOMETRIC_ENABLED, false),
            biometricAutoPrompt = prefs.getBoolean(KEY_BIOMETRIC_AUTO_PROMPT, true)
        )
    }

    private fun readStringList(key: String): List<String> {
        val raw = prefs.getString(key, "") ?: ""
        if (raw.isBlank()) return emptyList()
        return raw.split("\n").map { it.trim() }.filter { it.isNotEmpty() }.distinct()
    }

    private fun saveStringList(key: String, values: List<String>) {
        prefs.edit().putString(key, values.distinct().joinToString("\n")).apply()
    }

    private fun readAutoResponseRules(): List<AutoResponseRule> {
        val raw = prefs.getString(KEY_AUTO_RESPONSE_RULES, null) ?: return emptyList()
        return runCatching {
            val arr = JSONArray(raw)
            (0 until arr.length()).mapNotNull { idx ->
                val obj = arr.optJSONObject(idx) ?: return@mapNotNull null
                val id = obj.optString("id").ifBlank { "rule_$idx" }
                val trigger = obj.optString("trigger").trim()
                val replyText = obj.optString("replyText").trim()
                if (trigger.isEmpty() || replyText.isEmpty()) null
                else AutoResponseRule(id = id, trigger = trigger, replyText = replyText)
            }
        }.getOrDefault(emptyList())
    }

    private fun saveAutoResponseRules(rules: List<AutoResponseRule>) {
        val arr = JSONArray()
        rules.forEach { rule ->
            arr.put(
                JSONObject().apply {
                    put("id", rule.id)
                    put("trigger", rule.trigger)
                    put("replyText", rule.replyText)
                }
            )
        }
        prefs.edit().putString(KEY_AUTO_RESPONSE_RULES, arr.toString()).apply()
    }

    fun updateSettings(transform: (SaverlySettingsState) -> SaverlySettingsState) {
        val updated = transform(_state.value)
        prefs.edit()
            .putString(KEY_SOURCE_PACKAGE, updated.sourcePackage)
            .putBoolean(KEY_SAVE_MESSAGES, updated.saveMessages)
            .putBoolean(KEY_SAVE_GROUP_MESSAGES, updated.saveGroupMessages)
            .putBoolean(KEY_FOREGROUND_SERVICE, updated.foregroundServiceEnabled)
            .putBoolean(KEY_AUTO_DELETE_OLD, updated.autoDeleteOld)
            .putInt(KEY_AUTO_DELETE_DAYS, updated.autoDeleteDays)
            .putBoolean(KEY_MEDIA_FOLDER_ACCESS, updated.mediaFolderAccess)
            .putBoolean(KEY_HIGHLIGHT_ENABLED, updated.highlightWordsEnabled)
            .putBoolean(KEY_KEYWORD_ALERT_ENABLED, updated.keywordAlertEnabled)
            .putBoolean(KEY_KEYWORD_VIBRATION_ENABLED, updated.keywordVibrationEnabled)
            .putBoolean(KEY_AUTO_SV_ENABLED, updated.autoSvEnabled)
            .putBoolean(KEY_AUTO_RESPONSE_ENABLED, updated.autoResponseEnabled)
            .putInt(KEY_AUTO_RESPONSE_START_HOUR, updated.autoResponseStartHour)
            .putInt(KEY_AUTO_RESPONSE_START_MIN, updated.autoResponseStartMinute)
            .putInt(KEY_AUTO_RESPONSE_END_HOUR, updated.autoResponseEndHour)
            .putInt(KEY_AUTO_RESPONSE_END_MIN, updated.autoResponseEndMinute)
            .putString(KEY_WHATSAPP_TREE_URI, updated.whatsappTreeUri)
            .putString(KEY_LOCK_METHOD, updated.lockMethod.name)
            .putBoolean(KEY_BIOMETRIC_ENABLED, updated.biometricEnabled)
            .putBoolean(KEY_BIOMETRIC_AUTO_PROMPT, updated.biometricAutoPrompt)
            .apply()
        saveStringList(KEY_HIGHLIGHT_WORDS, updated.highlightedWords)
        saveStringList(KEY_KEYWORD_NOTIFS, updated.keywordNotifications)
        saveAutoResponseRules(updated.autoResponseRules)
        _state.value = updated
    }

    fun hasLockConfigured(): Boolean {
        val s = _state.value
        val hasSecret = !prefs.getString(KEY_LOCK_HASH, null).isNullOrBlank()
        return s.lockMethod != LockMethod.NONE && hasSecret
    }

    fun setAppLockSecret(method: LockMethod, rawSecret: String) {
        val hash = sha256(rawSecret)
        prefs.edit()
            .putString(KEY_LOCK_HASH, hash)
            .putString(KEY_LOCK_METHOD, method.name)
            .apply()
        _state.value = _state.value.copy(lockMethod = method)
    }

    fun clearAppLock() {
        prefs.edit()
            .remove(KEY_LOCK_HASH)
            .putString(KEY_LOCK_METHOD, LockMethod.NONE.name)
            .putBoolean(KEY_BIOMETRIC_ENABLED, false)
            .apply()
        _state.value = _state.value.copy(
            lockMethod = LockMethod.NONE,
            biometricEnabled = false
        )
    }

    fun verifyAppLockSecret(rawSecret: String): Boolean {
        val savedHash = prefs.getString(KEY_LOCK_HASH, null) ?: return false
        return savedHash == sha256(rawSecret)
    }

    private fun sha256(input: String): String {
        val digest = MessageDigest.getInstance("SHA-256").digest(input.toByteArray(Charsets.UTF_8))
        return digest.joinToString("") { "%02x".format(it) }
    }

    companion object {
        private const val KEY_SOURCE_PACKAGE = "source_package"
        private const val KEY_SAVE_MESSAGES = "save_messages"
        private const val KEY_SAVE_GROUP_MESSAGES = "save_group_messages"
        private const val KEY_FOREGROUND_SERVICE = "foreground_service"
        private const val KEY_AUTO_DELETE_OLD = "auto_delete_old"
        private const val KEY_AUTO_DELETE_DAYS = "auto_delete_days"
        private const val KEY_MEDIA_FOLDER_ACCESS = "media_folder_access"
        private const val KEY_HIGHLIGHT_ENABLED = "highlight_enabled"
        private const val KEY_HIGHLIGHT_WORDS = "highlight_words"
        private const val KEY_KEYWORD_ALERT_ENABLED = "keyword_alert_enabled"
        private const val KEY_KEYWORD_VIBRATION_ENABLED = "keyword_vibration_enabled"
        private const val KEY_KEYWORD_NOTIFS = "keyword_notifs"
        private const val KEY_AUTO_SV_ENABLED = "auto_sv_enabled"
        private const val KEY_AUTO_RESPONSE_ENABLED = "auto_response_enabled"
        private const val KEY_AUTO_RESPONSE_START_HOUR = "auto_response_start_hour"
        private const val KEY_AUTO_RESPONSE_START_MIN = "auto_response_start_min"
        private const val KEY_AUTO_RESPONSE_END_HOUR = "auto_response_end_hour"
        private const val KEY_AUTO_RESPONSE_END_MIN = "auto_response_end_min"
        private const val KEY_AUTO_RESPONSE_RULES = "auto_response_rules"
        private const val KEY_WHATSAPP_TREE_URI = "whatsapp_tree_uri"
        private const val KEY_LOCK_METHOD = "lock_method"
        private const val KEY_LOCK_HASH = "lock_hash"
        private const val KEY_BIOMETRIC_ENABLED = "biometric_enabled"
        private const val KEY_BIOMETRIC_AUTO_PROMPT = "biometric_auto_prompt"

        @Volatile
        private var INSTANCE: SettingsRepository? = null

        fun getInstance(context: Context): SettingsRepository {
            return INSTANCE ?: synchronized(this) {
                INSTANCE ?: SettingsRepository(context).also { INSTANCE = it }
            }
        }
    }
}
