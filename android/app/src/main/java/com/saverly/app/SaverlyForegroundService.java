package com.saverly.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;

import androidx.core.app.NotificationCompat;

import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;

public class SaverlyForegroundService extends Service {

    private static final String CHANNEL_ID = "saverly_foreground_sync";
    private static final int NOTIF_ID = 1042;
    private ScheduledExecutorService autoSvScheduler;

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        createChannel();

        Intent openIntent = new Intent(this, MainActivity.class);
        PendingIntent pi = PendingIntent.getActivity(
            this,
            0,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Notification notif = new NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle("SAVERLY")
            .setContentText("Layanan pemantauan pesan & status aktif")
            .setOngoing(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setContentIntent(pi)
            .build();

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIF_ID, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
        } else {
            startForeground(NOTIF_ID, notif);
        }

        startAutoSvBackgroundWatcher();
        return START_STICKY;
    }

    private void startAutoSvBackgroundWatcher() {
        if (autoSvScheduler != null && !autoSvScheduler.isShutdown()) {
            return;
        }
        autoSvScheduler = Executors.newSingleThreadScheduledExecutor();
        autoSvScheduler.scheduleAtFixedRate(() -> {
            try {
                SaverlyNativeStore store = SaverlyNativeStore.getInstance(getApplicationContext());
                if (store.isAutoStatusViewEnabled() && !store.isAutoSvOnlyWhenWhatsAppActive()) {
                    int saved = SaverlyMediaHelper.autoSaveNewWhatsAppStatuses(getApplicationContext());
                    if (saved > 0) {
                        SaverlyPlugin.emitNotificationUpdate();
                    }
                }
            } catch (Exception ignored) {
            }
        }, 5, 25, TimeUnit.SECONDS);
    }

    private void createChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                "Layanan Latar Belakang Saverly",
                NotificationManager.IMPORTANCE_LOW
            );
            NotificationManager nm = getSystemService(NotificationManager.class);
            if (nm != null) {
                nm.createNotificationChannel(channel);
            }
        }
    }

    @Override
    public void onDestroy() {
        if (autoSvScheduler != null) {
            autoSvScheduler.shutdownNow();
            autoSvScheduler = null;
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
