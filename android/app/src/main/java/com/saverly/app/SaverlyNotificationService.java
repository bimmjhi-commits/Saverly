package com.saverly.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.RemoteInput;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;

import androidx.core.app.NotificationCompat;

import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;

public class SaverlyNotificationService extends NotificationListenerService {

    private static final String CHANNEL_ALERT_ID = "saverly_keyword_alerts";
    private static final Set<String> TARGET_PACKAGES = new HashSet<>(
        Arrays.asList("com.whatsapp", "com.whatsapp.w4b", "com.gbwhatsapp")
    );

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        if (sbn == null) return;
        String pkg = sbn.getPackageName();
        if (pkg == null || !TARGET_PACKAGES.contains(pkg)) return;

        Notification notification = sbn.getNotification();
        if (notification == null) return;
        if ((notification.flags & Notification.FLAG_GROUP_SUMMARY) != 0) return;

        Bundle extras = notification.extras;
        if (extras == null) return;

        CharSequence titleCs = extras.getCharSequence(Notification.EXTRA_TITLE);
        CharSequence textCs = extras.getCharSequence(Notification.EXTRA_BIG_TEXT);
        if (textCs == null || textCs.length() == 0) {
            textCs = extras.getCharSequence(Notification.EXTRA_TEXT);
        }

        String rawTitle = titleCs != null ? titleCs.toString() : "";
        String rawText = textCs != null ? textCs.toString() : "";
        if (rawTitle.trim().isEmpty() || rawText.trim().isEmpty()) return;

        CharSequence convCs = extras.getCharSequence(Notification.EXTRA_CONVERSATION_TITLE);
        String convTitle = convCs != null ? convCs.toString() : "";
        boolean isGroup = extras.getBoolean("android.isGroupConversation", false);

        SaverlyNativeStore store = SaverlyNativeStore.getInstance(getApplicationContext());
        SaverlyNativeStore.ProcessResult res = store.processNotification(
            rawTitle,
            rawText,
            pkg,
            convTitle,
            isGroup,
            sbn.getPostTime(),
            sbn.getKey()
        );

        if (!res.savedOrUpdated) return;

        if (res.markedDeleted) {
            showAlertNotification(
                "Pesan Dihapus Terdeteksi",
                res.sender + ": " + (res.deletedOriginalText != null ? res.deletedOriginalText : ""),
                false
            );
        } else if (res.matchedKeyword != null) {
            showAlertNotification(
                "Kata Kunci: " + res.matchedKeyword,
                res.sender + ": " + res.text,
                store.isKeywordVibrationEnabled()
            );
        } else {
            // Check Auto-Response via Android Notification Reply Action
            String autoReply = store.findAutoResponseReply(res.text);
            if (autoReply != null) {
                if (sendReplyAction(notification, autoReply)) {
                    store.recordAutoResponseLog(
                        res.sender,
                        convTitle.isEmpty() ? res.sender : convTitle,
                        autoReply,
                        pkg
                    );
                }
            }
        }

        SaverlyPlugin.emitNotificationUpdate();
    }

    private boolean sendReplyAction(Notification notification, String replyText) {
        if (notification.actions == null) return false;
        for (Notification.Action action : notification.actions) {
            if (action.getRemoteInputs() == null || action.getRemoteInputs().length == 0) {
                continue;
            }
            RemoteInput[] remoteInputs = action.getRemoteInputs();
            Intent intent = new Intent();
            Bundle bundle = new Bundle();
            for (RemoteInput ri : remoteInputs) {
                bundle.putCharSequence(ri.getResultKey(), replyText);
            }
            RemoteInput.addResultsToIntent(remoteInputs, intent, bundle);
            try {
                action.actionIntent.send(getApplicationContext(), 0, intent);
                return true;
            } catch (PendingIntent.CanceledException ignored) {
                return false;
            }
        }
        return false;
    }

    private void showAlertNotification(String title, String body, boolean vibrate) {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                CHANNEL_ALERT_ID,
                "Notifikasi Kata Kunci & Pesan Dihapus",
                NotificationManager.IMPORTANCE_HIGH
            );
            channel.enableVibration(true);
            nm.createNotificationChannel(channel);
        }

        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(
            this,
            0,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CHANNEL_ALERT_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(pi);

        nm.notify((int) (System.currentTimeMillis() & 0x7FFFFFFF), builder.build());

        if (vibrate) {
            triggerVibration();
        }
    }

    @SuppressWarnings("deprecation")
    private void triggerVibration() {
        try {
            Vibrator vibrator = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
            if (vibrator == null || !vibrator.hasVibrator()) return;
            long[] pattern = new long[]{0, 220, 120, 220, 120, 420};
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                vibrator.vibrate(VibrationEffect.createWaveform(pattern, -1));
            } else {
                vibrator.vibrate(pattern, -1);
            }
        } catch (Exception ignored) {
        }
    }
}
