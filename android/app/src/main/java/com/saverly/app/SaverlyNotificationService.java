package com.saverly.app;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.RemoteInput;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.drawable.BitmapDrawable;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.Icon;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Parcelable;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.ContactsContract;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;

import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import androidx.core.graphics.drawable.IconCompat;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class SaverlyNotificationService extends NotificationListenerService {

    private static final String CHANNEL_ALERT_ID = "saverly_keyword_alerts";
    private static final Set<String> TARGET_PACKAGES = new HashSet<>(
        Arrays.asList("com.whatsapp", "com.whatsapp.w4b", "com.gbwhatsapp")
    );
    private static final ExecutorService AUTO_SV_EXECUTOR = Executors.newSingleThreadExecutor();
    private static volatile long lastAutoSvScanMs = 0L;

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

        // Determine thread key for caching real profile photo
        String threadTitle = SaverlyNativeStore.normalizeConversationTitle(
            !convTitle.trim().isEmpty()
                ? convTitle
                : (rawTitle.contains(":") ? rawTitle.substring(0, rawTitle.indexOf(':')) : rawTitle)
        );
        String avatarUri = resolveAndSaveAvatar(notification, extras, threadTitle);

        SaverlyNativeStore store = SaverlyNativeStore.getInstance(getApplicationContext());
        SaverlyNativeStore.ProcessResult res = store.processNotification(
            rawTitle,
            rawText,
            pkg,
            convTitle,
            isGroup,
            sbn.getPostTime(),
            sbn.getKey(),
            avatarUri
        );

        // Debounced background Auto SV check whenever active
        long now = System.currentTimeMillis();
        if (store.isAutoStatusViewEnabled() && (now - lastAutoSvScanMs) >= 15000L) {
            lastAutoSvScanMs = now;
            AUTO_SV_EXECUTOR.execute(() -> {
                try {
                    int count = SaverlyMediaHelper.autoSaveNewWhatsAppStatuses(getApplicationContext());
                    if (count > 0) {
                        SaverlyPlugin.emitNotificationUpdate();
                    }
                } catch (Exception ignored) {
                }
            });
        }

        if (!res.savedOrUpdated) return;

        if (res.markedDeleted) {
            showAlertNotification(
                "Pesan Dihapus Terdeteksi",
                res.sender + ": " + (res.deletedOriginalText != null ? res.deletedOriginalText : ""),
                false
            );
        } else {
            if (res.matchedKeyword != null) {
                showAlertNotification(
                    "Kata Kunci: " + res.matchedKeyword,
                    res.sender + ": " + res.text,
                    store.isKeywordVibrationEnabled()
                );
            }
            SaverlyNativeStore.AutoReplyDecision decision = store.findAutoResponseDecision(
                getApplicationContext(),
                res.text,
                res.sender,
                res.conversationTitle != null ? res.conversationTitle : res.sender,
                res.isGroup,
                now
            );
            if (decision != null && decision.replyText != null && !decision.replyText.isEmpty()) {
                if (sendReplyAction(notification, decision.replyText)) {
                    store.recordAutoResponseSent(
                        res.sender,
                        res.conversationTitle != null ? res.conversationTitle : res.sender,
                        res.isGroup,
                        res.text,
                        decision.replyText,
                        decision.matchedKeyword,
                        pkg
                    );
                }
            }
        }

        SaverlyPlugin.emitNotificationUpdate();
    }

    private String resolveAndSaveAvatar(Notification notification, Bundle extras, String threadTitle) {
        if (threadTitle == null || threadTitle.isEmpty()) return "";
        Bitmap bitmap = extractAvatarFromNotification(notification, extras);
        if (bitmap == null) {
            bitmap = lookupContactPhotoBitmap(threadTitle);
        }

        File avatarDir = new File(getFilesDir(), "avatars");
        if (!avatarDir.exists()) {
            avatarDir.mkdirs();
        }
        String fileName = "av_" + Integer.toHexString(threadTitle.hashCode()) + ".png";
        File outFile = new File(avatarDir, fileName);

        if (bitmap != null) {
            try {
                Bitmap scaled = bitmap;
                if (bitmap.getWidth() > 256 || bitmap.getHeight() > 256) {
                    scaled = Bitmap.createScaledBitmap(bitmap, 256, 256, true);
                }
                try (FileOutputStream fos = new FileOutputStream(outFile)) {
                    scaled.compress(Bitmap.CompressFormat.PNG, 92, fos);
                    fos.flush();
                }
                return Uri.fromFile(outFile).toString();
            } catch (Exception ignored) {
            }
        } else if (outFile.exists() && outFile.length() > 0) {
            return Uri.fromFile(outFile).toString();
        }
        return "";
    }

    private Bitmap extractAvatarFromNotification(Notification notification, Bundle extras) {
        try {
            Icon largeIcon = notification.getLargeIcon();
            if (largeIcon != null) {
                Drawable d = largeIcon.loadDrawable(this);
                Bitmap bmp = drawableToBitmap(d);
                if (bmp != null) return bmp;
            }
        } catch (Exception ignored) {
        }

        try {
            @SuppressWarnings("deprecation")
            Parcelable p = extras.getParcelable(Notification.EXTRA_LARGE_ICON);
            if (p instanceof Bitmap) {
                return (Bitmap) p;
            }
            if (p instanceof Icon) {
                Drawable d = ((Icon) p).loadDrawable(this);
                Bitmap bmp = drawableToBitmap(d);
                if (bmp != null) return bmp;
            }
        } catch (Exception ignored) {
        }

        try {
            NotificationCompat.MessagingStyle style =
                NotificationCompat.MessagingStyle.extractMessagingStyleFromNotification(notification);
            if (style != null) {
                List<NotificationCompat.MessagingStyle.Message> msgs = style.getMessages();
                for (int i = msgs.size() - 1; i >= 0; i--) {
                    NotificationCompat.MessagingStyle.Message msg = msgs.get(i);
                    if (msg.getPerson() != null && msg.getPerson().getIcon() != null) {
                        IconCompat iconCompat = msg.getPerson().getIcon();
                        Drawable drawable = iconCompat.loadDrawable(this);
                        Bitmap bmp = drawableToBitmap(drawable);
                        if (bmp != null) return bmp;
                    }
                }
            }
        } catch (Exception ignored) {
        }

        return null;
    }

    private Bitmap lookupContactPhotoBitmap(String displayName) {
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.READ_CONTACTS)
            != PackageManager.PERMISSION_GRANTED) {
            return null;
        }
        Cursor cursor = null;
        try {
            ContentResolver cr = getContentResolver();
            Uri lookupUri = Uri.withAppendedPath(
                ContactsContract.Contacts.CONTENT_FILTER_URI,
                Uri.encode(displayName)
            );
            cursor = cr.query(
                lookupUri,
                new String[]{ContactsContract.Contacts._ID},
                null,
                null,
                null
            );
            if (cursor != null && cursor.moveToFirst()) {
                long contactId = cursor.getLong(0);
                Uri contactUri = Uri.withAppendedPath(
                    ContactsContract.Contacts.CONTENT_URI,
                    String.valueOf(contactId)
                );
                try (InputStream is = ContactsContract.Contacts.openContactPhotoInputStream(cr, contactUri, true)) {
                    if (is != null) {
                        return BitmapFactory.decodeStream(is);
                    }
                }
            }
        } catch (Exception ignored) {
        } finally {
            if (cursor != null) {
                cursor.close();
            }
        }
        return null;
    }

    private Bitmap drawableToBitmap(Drawable drawable) {
        if (drawable == null) return null;
        if (drawable instanceof BitmapDrawable) {
            Bitmap b = ((BitmapDrawable) drawable).getBitmap();
            if (b != null) return b;
        }
        int width = Math.max(drawable.getIntrinsicWidth(), 96);
        int height = Math.max(drawable.getIntrinsicHeight(), 96);
        Bitmap bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bitmap);
        drawable.setBounds(0, 0, canvas.getWidth(), canvas.getHeight());
        drawable.draw(canvas);
        return bitmap;
    }

    private boolean sendReplyAction(Notification notification, String replyText) {
        if (notification.actions != null) {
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
                }
            }
        }

        // Fallback: WearableExtender reply action if standard notification actions did not carry RemoteInput
        try {
            NotificationCompat.WearableExtender extender = new NotificationCompat.WearableExtender(notification);
            for (NotificationCompat.Action compatAction : extender.getActions()) {
                androidx.core.app.RemoteInput[] inputs = compatAction.getRemoteInputs();
                if (inputs == null || inputs.length == 0 || compatAction.getActionIntent() == null) {
                    continue;
                }
                Intent intent = new Intent();
                Bundle bundle = new Bundle();
                for (androidx.core.app.RemoteInput ri : inputs) {
                    bundle.putCharSequence(ri.getResultKey(), replyText);
                }
                androidx.core.app.RemoteInput.addResultsToIntent(inputs, intent, bundle);
                compatAction.getActionIntent().send(getApplicationContext(), 0, intent);
                return true;
            }
        } catch (Exception ignored) {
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
