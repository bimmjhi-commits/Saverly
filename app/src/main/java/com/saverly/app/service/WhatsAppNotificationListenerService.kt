package com.saverly.app.service

import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.RemoteInput
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import com.saverly.app.R
import com.saverly.app.data.ActivityLogEntity
import com.saverly.app.data.AutoResponseRule
import com.saverly.app.data.SavedMessageEntity
import com.saverly.app.data.SaverlyDatabase
import com.saverly.app.data.SaverlySettingsState
import com.saverly.app.data.SettingsRepository
import com.saverly.app.util.MediaCategory
import com.saverly.app.util.MediaScanner
import com.saverly.app.util.PermissionHelper
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import java.io.File
import java.io.FileOutputStream
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import java.util.concurrent.ConcurrentHashMap

class WhatsAppNotificationListenerService : NotificationListenerService() {

    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val autoReplyCooldowns = ConcurrentHashMap<String, Long>()
    @Volatile
    private var lastAutoSvScanMs = 0L

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        if (sbn == null) return
        val pkg = sbn.packageName ?: return
        if (pkg != PKG_WHATSAPP && pkg != PKG_WA_BUSINESS) return

        val notification = sbn.notification ?: return
        if ((notification.flags and Notification.FLAG_GROUP_SUMMARY) != 0) return
        if ((notification.flags and Notification.FLAG_ONGOING_EVENT) != 0) return

        val settingsRepo = SettingsRepository.getInstance(applicationContext)
        val settings = settingsRepo.state.value

        if (settings.autoSvEnabled) {
            val nowScan = System.currentTimeMillis()
            if (nowScan - lastAutoSvScanMs > 45_000L) {
                lastAutoSvScanMs = nowScan
                serviceScope.launch { MediaScanner.runAutoSvScan(applicationContext) }
            }
        }

        if (!settings.saveMessages) return
        if (settings.sourcePackage != "all" && settings.sourcePackage != pkg) return

        val extras = notification.extras ?: return
        val rawTitle = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim().orEmpty()
        val rawText = (
            extras.getCharSequence(Notification.EXTRA_BIG_TEXT)
                ?: extras.getCharSequence(Notification.EXTRA_TEXT)
            )?.toString()?.trim().orEmpty()

        if (rawTitle.isBlank() || rawText.isBlank()) return
        if (isIgnoredPlaceholder(rawTitle, rawText)) return

        val convTitle = extras.getCharSequence(Notification.EXTRA_CONVERSATION_TITLE)
            ?.toString()?.trim().orEmpty()
        val isGroupExtra = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            extras.getBoolean(Notification.EXTRA_IS_GROUP_CONVERSATION, false)
        } else {
            false
        }
        val isGroup = isGroupExtra || (convTitle.isNotEmpty() && convTitle != rawTitle) || rawTitle.contains(":")

        if (isGroup && !settings.saveGroupMessages) return

        val normalizedSender: String
        val normalizedConversation: String
        if (rawTitle.contains(":") && convTitle.isEmpty()) {
            val parts = rawTitle.split(":", limit = 2)
            normalizedConversation = parts[0].trim()
            normalizedSender = parts[1].trim().ifEmpty { normalizedConversation }
        } else {
            normalizedConversation = convTitle.ifEmpty { rawTitle }
            normalizedSender = rawTitle
        }

        val now = if (sbn.postTime > 0L) sbn.postTime else System.currentTimeMillis()
        val db = SaverlyDatabase.getInstance(applicationContext)
        val messageDao = db.savedMessageDao()
        val logDao = db.activityLogDao()
        val dateKey = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date(now))

        serviceScope.launch {
            if (settings.autoDeleteOld) {
                val cutoff = now - settings.autoDeleteDays.toLong() * 24L * 60L * 60L * 1000L
                messageDao.deleteOlderThan(cutoff)
            }

            if (isDeletedNotificationText(rawText)) {
                val existing = messageDao.findLatestNonDeleted(normalizedSender, normalizedConversation)
                if (existing != null) {
                    messageDao.markAsDeleted(existing.id)
                    logDao.insert(
                        ActivityLogEntity(
                            dateKey = dateKey,
                            actionType = "dihapus",
                            detail = "Pesan dari $normalizedSender dihapus",
                            timestamp = now
                        )
                    )
                    maybeNotifyLocalAlert(
                        title = "Pesan Dihapus Terdeteksi",
                        body = "$normalizedSender: ${existing.text}",
                        isKeywordAlarm = false,
                        vibrationEnabled = false
                    )
                }
                return@launch
            }

            val duplicate = messageDao.findDuplicateRecent(
                sender = normalizedSender,
                text = rawText,
                sinceTs = now - 3000L
            )
            if (duplicate != null) return@launch

            messageDao.insert(
                SavedMessageEntity(
                    sender = normalizedSender,
                    conversationTitle = normalizedConversation,
                    text = rawText,
                    packageName = pkg,
                    isGroup = isGroup,
                    isDeleted = false,
                    isPinned = false,
                    timestamp = now,
                    notificationKey = sbn.key ?: ""
                )
            )

            val avatarKey = if (isGroup && normalizedConversation.isNotBlank()) normalizedConversation else normalizedSender
            saveLargeIconIfPresent(notification, avatarKey)
            extractNotificationMedia(extras, now, dateKey, logDao)

            logDao.insert(
                ActivityLogEntity(
                    dateKey = dateKey,
                    actionType = "pesan",
                    detail = "Pesan tersimpan dari $normalizedSender",
                    timestamp = now
                )
            )

            if (settings.keywordAlertEnabled) {
                val matchedKeyword = settings.keywordNotifications.firstOrNull { kw ->
                    kw.isNotBlank() && rawText.contains(kw, ignoreCase = true)
                }
                if (matchedKeyword != null) {
                    maybeNotifyLocalAlert(
                        title = "Alarm Kata Kunci: $matchedKeyword",
                        body = "$normalizedSender: $rawText",
                        isKeywordAlarm = true,
                        vibrationEnabled = settings.keywordVibrationEnabled
                    )
                }
            }

            if (settings.autoResponseEnabled && !isGroup) {
                maybeAutoRespond(
                    notification = notification,
                    sender = normalizedSender,
                    conversationKey = "$pkg::$normalizedConversation",
                    incomingText = rawText,
                    settings = settings,
                    now = now,
                    dateKey = dateKey,
                    logDao = logDao
                )
            }
        }
    }

    private suspend fun maybeAutoRespond(
        notification: Notification,
        sender: String,
        conversationKey: String,
        incomingText: String,
        settings: SaverlySettingsState,
        now: Long,
        dateKey: String,
        logDao: com.saverly.app.data.ActivityLogDao
    ) {
        if (!isWithinActiveWindow(now, settings)) return
        val matchedRule = findMatchingRule(incomingText, settings.autoResponseRules) ?: return

        val lastReply = autoReplyCooldowns[conversationKey] ?: 0L
        if (now - lastReply < 30_000L) return

        val actions = notification.actions ?: return
        val replyAction = actions.firstOrNull { action ->
            action.remoteInputs != null && action.remoteInputs.isNotEmpty() && action.actionIntent != null
        } ?: return

        val remoteInputs = replyAction.remoteInputs ?: return
        val replyIntent = Intent()
        val bundle = Bundle()
        for (input in remoteInputs) {
            bundle.putCharSequence(input.resultKey, matchedRule.replyText)
        }
        RemoteInput.addResultsToIntent(remoteInputs, replyIntent, bundle)

        val sent = runCatching {
            replyAction.actionIntent.send(applicationContext, 0, replyIntent)
            true
        }.getOrDefault(false)

        if (sent) {
            autoReplyCooldowns[conversationKey] = now
            logDao.insert(
                ActivityLogEntity(
                    dateKey = dateKey,
                    actionType = "auto_reply",
                    detail = "Balas otomatis ke $sender (${matchedRule.trigger}): ${matchedRule.replyText}",
                    timestamp = now
                )
            )
        }
    }

    private fun findMatchingRule(
        incomingText: String,
        rules: List<AutoResponseRule>
    ): AutoResponseRule? {
        val trimmedText = incomingText.trim()
        for (rule in rules) {
            val trigger = rule.trigger.trim()
            if (trigger.isEmpty() || rule.replyText.isBlank()) continue
            val matched = if (trigger.length <= 2) {
                trimmedText.equals(trigger, ignoreCase = true)
            } else {
                trimmedText.contains(trigger, ignoreCase = true)
            }
            if (matched) return rule
        }
        return null
    }

    private fun isWithinActiveWindow(nowMs: Long, settings: SaverlySettingsState): Boolean {
        val cal = Calendar.getInstance().apply { timeInMillis = nowMs }
        val currentMinutes = cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE)
        val startMinutes = settings.autoResponseStartHour * 60 + settings.autoResponseStartMinute
        val endMinutes = settings.autoResponseEndHour * 60 + settings.autoResponseEndMinute

        return if (startMinutes <= endMinutes) {
            currentMinutes in startMinutes..endMinutes
        } else {
            currentMinutes >= startMinutes || currentMinutes <= endMinutes
        }
    }

    @Suppress("DEPRECATION")
    private suspend fun extractNotificationMedia(
        extras: Bundle,
        now: Long,
        dateKey: String,
        logDao: com.saverly.app.data.ActivityLogDao
    ) {
        runCatching {
            val messageBundles = extras.getParcelableArray(Notification.EXTRA_MESSAGES)
            if (messageBundles != null) {
                for (rawObj in messageBundles) {
                    val msgBundle = rawObj as? Bundle ?: continue
                    val dataUri = msgBundle.getParcelable<Uri>("uri") ?: continue
                    val mime = msgBundle.getString("type").orEmpty()
                    val cat = MediaScanner.inferCategory(
                        fileName = dataUri.lastPathSegment ?: "media",
                        path = dataUri.toString(),
                        mimeType = mime
                    ) ?: continue
                    saveCapturedUri(dataUri, mime, cat, now, dateKey, logDao)
                }
            }

            val picture = extras.getParcelable<Bitmap>(Notification.EXTRA_PICTURE)
            if (picture != null) {
                val outDir = File(applicationContext.filesDir, "captured_media/${MediaCategory.PHOTO.name.lowercase(Locale.ROOT)}")
                    .apply { mkdirs() }
                val outFile = File(outDir, "WA_NOTIF_${now}.jpg")
                FileOutputStream(outFile).use { out ->
                    picture.compress(Bitmap.CompressFormat.JPEG, 92, out)
                }
                logDao.insert(
                    ActivityLogEntity(
                        dateKey = dateKey,
                        actionType = "media",
                        detail = "Foto notifikasi tersimpan: ${outFile.name}",
                        timestamp = now
                    )
                )
            }
        }
    }

    private suspend fun saveCapturedUri(
        uri: Uri,
        mimeType: String,
        category: MediaCategory,
        now: Long,
        dateKey: String,
        logDao: com.saverly.app.data.ActivityLogDao
    ) {
        val bytes = applicationContext.contentResolver.openInputStream(uri)?.use { it.readBytes() } ?: return
        if (bytes.isEmpty()) return

        val ext = when {
            mimeType.contains("webp", ignoreCase = true) -> "webp"
            mimeType.contains("gif", ignoreCase = true) -> "gif"
            mimeType.contains("png", ignoreCase = true) -> "png"
            mimeType.contains("mp4", ignoreCase = true) -> "mp4"
            mimeType.contains("ogg", ignoreCase = true) || mimeType.contains("opus", ignoreCase = true) -> "ogg"
            mimeType.contains("mpeg", ignoreCase = true) -> "mp3"
            mimeType.contains("pdf", ignoreCase = true) -> "pdf"
            category == MediaCategory.STICKER -> "webp"
            category == MediaCategory.GIF -> "gif"
            category == MediaCategory.VIDEO -> "mp4"
            category == MediaCategory.VOICE_NOTE || category == MediaCategory.AUDIO -> "ogg"
            category == MediaCategory.DOCUMENT -> "bin"
            else -> "jpg"
        }

        val outDir = File(applicationContext.filesDir, "captured_media/${category.name.lowercase(Locale.ROOT)}")
            .apply { mkdirs() }
        val fileName = "WA_${category.name}_${now}.$ext"
        val outFile = File(outDir, fileName)
        outFile.writeBytes(bytes)

        logDao.insert(
            ActivityLogEntity(
                dateKey = dateKey,
                actionType = "media",
                detail = "${category.name} dari notifikasi tersimpan: $fileName",
                timestamp = now
            )
        )
    }

    private fun isDeletedNotificationText(text: String): Boolean {
        val lower = text.lowercase(Locale.ROOT)
        return lower.contains("pesan ini telah dihapus") ||
            lower.contains("this message was deleted") ||
            lower.contains("you deleted this message") ||
            lower.contains("anda menghapus pesan ini")
    }

    private fun isIgnoredPlaceholder(title: String, text: String): Boolean {
        val lowerText = text.lowercase(Locale.ROOT)
        val lowerTitle = title.lowercase(Locale.ROOT)
        if (lowerTitle == "whatsapp" || lowerTitle == "whatsapp business") {
            if (Regex("""^\d+\s+(new\s+)?messages?(\s+from\s+\d+\s+chats?)?$""").matches(lowerText) ||
                Regex("""^\d+\s+pesan(\s+baru)?(\s+dari\s+\d+\s+chat)?$""").matches(lowerText) ||
                lowerText.contains("checking for new messages") ||
                lowerText.contains("memeriksa pesan baru")
            ) {
                return true
            }
        }
        return false
    }

    @SuppressLint("MissingPermission")
    private fun maybeNotifyLocalAlert(
        title: String,
        body: String,
        isKeywordAlarm: Boolean,
        vibrationEnabled: Boolean
    ) {
        if (isKeywordAlarm && vibrationEnabled) {
            triggerLongVibration()
        }

        if (!PermissionHelper.isPostNotificationsGranted(applicationContext)) return

        val alarmSound = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM)
            ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
        val channelId = when {
            isKeywordAlarm && vibrationEnabled -> KEYWORD_ALARM_VIB_CHANNEL_ID
            isKeywordAlarm -> KEYWORD_ALARM_QUIET_CHANNEL_ID
            else -> ALERT_CHANNEL_ID
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val mgr = getSystemService(NotificationManager::class.java)
            if (isKeywordAlarm) {
                val attrs = AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_NOTIFICATION_EVENT)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build()
                val channel = NotificationChannel(
                    channelId,
                    if (vibrationEnabled) "Alarm Kata Kunci (Getar & Suara)" else "Alarm Kata Kunci (Suara)",
                    NotificationManager.IMPORTANCE_HIGH
                ).apply {
                    description = "Peringatan alarm saat kata kunci WhatsApp terdeteksi"
                    enableLights(true)
                    lightColor = 0xFFFF6B00.toInt()
                    setSound(alarmSound, attrs)
                    if (vibrationEnabled) {
                        enableVibration(true)
                        vibrationPattern = LONG_VIBRATION_PATTERN
                    } else {
                        enableVibration(false)
                    }
                }
                mgr?.createNotificationChannel(channel)
            } else {
                val channel = NotificationChannel(
                    ALERT_CHANNEL_ID,
                    "Peringatan Pesan Terhapus",
                    NotificationManager.IMPORTANCE_DEFAULT
                )
                mgr?.createNotificationChannel(channel)
            }
        }

        val builder = NotificationCompat.Builder(applicationContext, channelId)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setAutoCancel(true)

        if (isKeywordAlarm) {
            builder
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setCategory(NotificationCompat.CATEGORY_ALARM)
                .setSound(alarmSound)
                .setLights(0xFFFF6B00.toInt(), 600, 300)
            if (vibrationEnabled) {
                builder.setVibrate(LONG_VIBRATION_PATTERN)
            }
        }

        runCatching {
            NotificationManagerCompat.from(applicationContext)
                .notify((System.currentTimeMillis() % 100000).toInt(), builder.build())
        }
    }

    @Suppress("DEPRECATION")
    private fun triggerLongVibration() {
        runCatching {
            val vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                val mgr = getSystemService(VibratorManager::class.java)
                mgr?.defaultVibrator
            } else {
                getSystemService(Vibrator::class.java)
            } ?: return

            if (!vibrator.hasVibrator()) return
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                vibrator.vibrate(
                    VibrationEffect.createWaveform(LONG_VIBRATION_PATTERN, -1)
                )
            } else {
                vibrator.vibrate(LONG_VIBRATION_PATTERN, -1)
            }
        }
    }

    private fun saveLargeIconIfPresent(notification: Notification, conversationKey: String) {
        runCatching {
            val largeIcon = notification.getLargeIcon() ?: return
            val drawable = largeIcon.loadDrawable(applicationContext) ?: return
            val width = drawable.intrinsicWidth.takeIf { it > 0 } ?: 128
            val height = drawable.intrinsicHeight.takeIf { it > 0 } ?: 128
            val bitmap = Bitmap.createBitmap(
                width,
                height,
                Bitmap.Config.ARGB_8888
            )
            val canvas = Canvas(bitmap)
            drawable.setBounds(0, 0, canvas.width, canvas.height)
            drawable.draw(canvas)

            val dir = File(applicationContext.filesDir, "avatars").apply { mkdirs() }
            val safeName = conversationKey.trim().lowercase(Locale.ROOT).hashCode().toString()
            val outFile = File(dir, "$safeName.png")
            FileOutputStream(outFile).use { out ->
                bitmap.compress(Bitmap.CompressFormat.PNG, 90, out)
            }
        }
    }

    override fun onDestroy() {
        super.onDestroy()
        serviceScope.cancel()
    }

    companion object {
        const val PKG_WHATSAPP = "com.whatsapp"
        const val PKG_WA_BUSINESS = "com.whatsapp.w4b"
        private const val ALERT_CHANNEL_ID = "saverly_alerts_channel"
        private const val KEYWORD_ALARM_VIB_CHANNEL_ID = "saverly_keyword_alarm_vib_v2"
        private const val KEYWORD_ALARM_QUIET_CHANNEL_ID = "saverly_keyword_alarm_quiet_v2"
        private val LONG_VIBRATION_PATTERN = longArrayOf(0L, 500L, 180L, 650L, 180L, 850L)
    }
}
