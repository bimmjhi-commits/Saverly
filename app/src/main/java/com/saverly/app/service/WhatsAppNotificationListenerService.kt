package com.saverly.app.service

import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.os.Build
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import com.saverly.app.R
import com.saverly.app.data.ActivityLogEntity
import com.saverly.app.data.SavedMessageEntity
import com.saverly.app.data.SaverlyDatabase
import com.saverly.app.data.SettingsRepository
import com.saverly.app.util.PermissionHelper
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class WhatsAppNotificationListenerService : NotificationListenerService() {

    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        if (sbn == null) return
        val pkg = sbn.packageName ?: return
        if (pkg != PKG_WHATSAPP && pkg != PKG_WA_BUSINESS) return

        val notification = sbn.notification ?: return
        if ((notification.flags and Notification.FLAG_GROUP_SUMMARY) != 0) return
        if ((notification.flags and Notification.FLAG_ONGOING_EVENT) != 0) return

        val settingsRepo = SettingsRepository.getInstance(applicationContext)
        val settings = settingsRepo.state.value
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
                        body = "$normalizedSender: ${existing.text}"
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
            logDao.insert(
                ActivityLogEntity(
                    dateKey = dateKey,
                    actionType = "pesan",
                    detail = "Pesan tersimpan dari $normalizedSender",
                    timestamp = now
                )
            )

            val matchedKeyword = settings.keywordNotifications.firstOrNull { kw ->
                kw.isNotBlank() && rawText.contains(kw, ignoreCase = true)
            }
            if (matchedKeyword != null) {
                maybeNotifyLocalAlert(
                    title = "Kata Kunci: $matchedKeyword",
                    body = "$normalizedSender: $rawText"
                )
            }
        }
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
    private fun maybeNotifyLocalAlert(title: String, body: String) {
        if (!PermissionHelper.isPostNotificationsGranted(applicationContext)) return
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val mgr = getSystemService(NotificationManager::class.java)
            val channel = NotificationChannel(
                ALERT_CHANNEL_ID,
                "Peringatan Kata Kunci & Pesan Terhapus",
                NotificationManager.IMPORTANCE_DEFAULT
            )
            mgr?.createNotificationChannel(channel)
        }
        val notif = NotificationCompat.Builder(applicationContext, ALERT_CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setAutoCancel(true)
            .build()
        runCatching {
            NotificationManagerCompat.from(applicationContext)
                .notify((System.currentTimeMillis() % 100000).toInt(), notif)
        }
    }

    private fun saveLargeIconIfPresent(notification: Notification, conversationKey: String) {
        runCatching {
            val largeIcon = notification.getLargeIcon() ?: return
            val drawable = largeIcon.loadDrawable(applicationContext) ?: return
            val width = drawable.intrinsicWidth.takeIf { it > 0 } ?: 128
            val height = drawable.intrinsicHeight.takeIf { it > 0 } ?: 128
            val bitmap = android.graphics.Bitmap.createBitmap(
                width,
                height,
                android.graphics.Bitmap.Config.ARGB_8888
            )
            val canvas = android.graphics.Canvas(bitmap)
            drawable.setBounds(0, 0, canvas.width, canvas.height)
            drawable.draw(canvas)

            val dir = java.io.File(applicationContext.filesDir, "avatars").apply { mkdirs() }
            val safeName = conversationKey.trim().lowercase(Locale.ROOT).hashCode().toString()
            val outFile = java.io.File(dir, "$safeName.png")
            java.io.FileOutputStream(outFile).use { out ->
                bitmap.compress(android.graphics.Bitmap.CompressFormat.PNG, 90, out)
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
    }
}
