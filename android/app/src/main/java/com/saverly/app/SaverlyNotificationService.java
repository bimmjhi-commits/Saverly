package com.saverly.app;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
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
        Arrays.asList("com.whatsapp", "com.whatsapp.w4b")
    );
    private static final ExecutorService AUTO_SV_EXECUTOR = Executors.newSingleThreadExecutor();
    private static volatile long lastAutoSvScanMs = 0L;
    private static volatile boolean listenerConnected = false;

    public static boolean isListenerConnected() {
        return listenerConnected;
    }

    @Override
    public void onListenerConnected() {
        super.onListenerConnected();
        listenerConnected = true;
        SaverlyPlugin.emitNotificationUpdate();
    }

    @Override
    public void onListenerDisconnected() {
        super.onListenerDisconnected();
        listenerConnected = false;
        SaverlyPlugin.emitNotificationUpdate();
    }

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        listenerConnected = true;
        if (sbn == null) return;
        String pkg = sbn.getPackageName();
        if (pkg == null || !TARGET_PACKAGES.contains(pkg)) return;

        Notification notification = sbn.getNotification();
        if (notification == null) return;
        if ((notification.flags & Notification.FLAG_GROUP_SUMMARY) != 0) return;
        if ((notification.flags & Notification.FLAG_ONGOING_EVENT) != 0) return;

        String category = notification.category;
        if (Notification.CATEGORY_CALL.equals(category)
            || Notification.CATEGORY_PROGRESS.equals(category)
            || Notification.CATEGORY_SERVICE.equals(category)
            || Notification.CATEGORY_SYSTEM.equals(category)
            || Notification.CATEGORY_TRANSPORT.equals(category)
            || Notification.CATEGORY_STATUS.equals(category)) {
            return;
        }

        Bundle extras = notification.extras;
        if (extras == null) return;

        CharSequence titleCs = extras.getCharSequence(Notification.EXTRA_TITLE);
        CharSequence textCs = extras.getCharSequence(Notification.EXTRA_BIG_TEXT);
        if (textCs == null || textCs.length() == 0) {
            textCs = extras.getCharSequence(Notification.EXTRA_TEXT);
        }
        if (textCs == null || textCs.length() == 0) {
            CharSequence[] textLines = extras.getCharSequenceArray(Notification.EXTRA_TEXT_LINES);
            if (textLines != null && textLines.length > 0) {
                for (int i = textLines.length - 1; i >= 0; i--) {
                    if (textLines[i] != null && textLines[i].length() > 0) {
                        textCs = textLines[i];
                        break;
                    }
                }
            }
        }

        String rawTitle = titleCs != null ? titleCs.toString() : "";
        String rawText = textCs != null ? textCs.toString() : "";

        CharSequence convCs = extras.getCharSequence(Notification.EXTRA_CONVERSATION_TITLE);
        String convTitle = convCs != null ? convCs.toString() : "";
        boolean isGroup = extras.getBoolean("android.isGroupConversation", false);

        // Extract richer conversation/sender/self-user info from MessagingStyle when available
        try {
            NotificationCompat.MessagingStyle style =
                NotificationCompat.MessagingStyle.extractMessagingStyleFromNotification(notification);
            if (style != null) {
                CharSequence styleConv = style.getConversationTitle();
                if (styleConv != null && !styleConv.toString().trim().isEmpty()) {
                    convTitle = styleConv.toString();
                }
                if (style.isGroupConversation()) {
                    isGroup = true;
                }
                List<NotificationCompat.MessagingStyle.Message> msgs = style.getMessages();
                if (msgs != null && !msgs.isEmpty()) {
                    NotificationCompat.MessagingStyle.Message lastMsg = msgs.get(msgs.size() - 1);
                    androidx.core.app.Person lastPerson = lastMsg.getPerson();
                    androidx.core.app.Person selfUser = style.getUser();
                    if (isSamePerson(lastPerson, selfUser)) {
                        return;
                    }
                    String lastSenderName = (lastPerson != null && lastPerson.getName() != null)
                        ? lastPerson.getName().toString().trim()
                        : "";
                    if (SaverlyNativeStore.isOwnAccountSender(lastSenderName)) {
                        return;
                    }
                    if (!lastSenderName.isEmpty()) {
                        if (!convTitle.trim().isEmpty()
                            && !SaverlyNativeStore.normalizeConversationTitle(convTitle)
                                .equalsIgnoreCase(SaverlyNativeStore.normalizeConversationTitle(lastSenderName))) {
                            rawTitle = SaverlyNativeStore.normalizeConversationTitle(convTitle) + ": " + lastSenderName;
                            isGroup = true;
                        } else if (rawTitle.trim().isEmpty()) {
                            rawTitle = lastSenderName;
                        }
                    }
                    CharSequence msgTextCs = lastMsg.getText();
                    if (rawText.trim().isEmpty() && msgTextCs != null && msgTextCs.length() > 0) {
                        rawText = msgTextCs.toString();
                    }
                }
            }
        } catch (Exception ignored) {
        }

        if (rawTitle.trim().isEmpty() || rawText.trim().isEmpty()) return;

        if (convTitle.trim().isEmpty() && SaverlyNativeStore.cleanInvisible(rawTitle).startsWith("~")) {
            CharSequence subCs = extras.getCharSequence(Notification.EXTRA_SUB_TEXT);
            if (subCs != null) {
                String sub = SaverlyNativeStore.normalizeConversationTitle(subCs.toString());
                if (!sub.isEmpty() && !"whatsapp".equalsIgnoreCase(sub) && !"whatsapp business".equalsIgnoreCase(sub)) {
                    convTitle = sub;
                    isGroup = true;
                }
            }
        }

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
        }

        SaverlyPlugin.emitNotificationUpdate();
    }

    private boolean isSamePerson(androidx.core.app.Person a, androidx.core.app.Person b) {
        if (a == null || b == null) return false;
        String keyA = a.getKey();
        String keyB = b.getKey();
        if (keyA != null && !keyA.isEmpty() && keyA.equals(keyB)) {
            return true;
        }
        CharSequence nameA = a.getName();
        CharSequence nameB = b.getName();
        if (nameA != null && nameB != null) {
            String cleanA = SaverlyNativeStore.cleanInvisible(nameA.toString());
            String cleanB = SaverlyNativeStore.cleanInvisible(nameB.toString());
            if (!cleanA.isEmpty() && cleanA.equalsIgnoreCase(cleanB)) {
                return true;
            }
        }
        return false;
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

        if (SaverlyMediaHelper.hasPostNotificationsPermission(this)) {
            nm.notify((int) (System.currentTimeMillis() & 0x7FFFFFFF), builder.build());
        }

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
