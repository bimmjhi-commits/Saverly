package com.saverly.app;

import android.Manifest;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import androidx.core.content.ContextCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONArray;

import java.io.File;
import java.lang.ref.WeakReference;
import java.util.ArrayList;
import java.util.List;

@CapacitorPlugin(name = "SaverlyNative")
public class SaverlyPlugin extends Plugin {

    private static WeakReference<SaverlyPlugin> activeInstance = new WeakReference<>(null);

    @Override
    public void load() {
        super.load();
        activeInstance = new WeakReference<>(this);
    }

    public static void emitNotificationUpdate() {
        SaverlyPlugin plugin = activeInstance.get();
        if (plugin != null) {
            plugin.notifyListeners("onNotificationSaved", new JSObject());
        }
    }

    @PluginMethod
    public void getPermissionsStatus(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("notificationListener", SaverlyMediaHelper.isNotificationListenerEnabled(getContext()));
        ret.put("allFilesAccess", SaverlyMediaHelper.hasAllFilesAccess(getContext()));
        ret.put("postNotifications", SaverlyMediaHelper.hasPostNotificationsPermission(getContext()));
        call.resolve(ret);
    }

    @PluginMethod
    public void openNotificationAccessSettings(PluginCall call) {
        try {
            Intent intent = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception e) {
            call.reject("Gagal membuka pengaturan akses notifikasi.", e);
        }
    }

    @PluginMethod
    public void requestAllFilesAccess(PluginCall call) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                try {
                    Intent intent = new Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION);
                    intent.setData(Uri.parse("package:" + getContext().getPackageName()));
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    getContext().startActivity(intent);
                } catch (Exception ex) {
                    Intent fallback = new Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION);
                    fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    getContext().startActivity(fallback);
                }
            } else {
                if (getActivity() != null) {
                    getActivity().requestPermissions(
                        new String[]{
                            Manifest.permission.READ_EXTERNAL_STORAGE,
                            Manifest.permission.WRITE_EXTERNAL_STORAGE
                        },
                        2001
                    );
                }
            }
            call.resolve();
        } catch (Exception e) {
            call.reject("Gagal membuka pengaturan izin penyimpanan.", e);
        }
    }

    @PluginMethod
    public void requestPostNotificationsPermission(PluginCall call) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && getActivity() != null) {
                getActivity().requestPermissions(
                    new String[]{Manifest.permission.POST_NOTIFICATIONS},
                    2002
                );
            }
            call.resolve();
        } catch (Exception e) {
            call.reject("Gagal meminta izin notifikasi.", e);
        }
    }

    @PluginMethod
    public void setForegroundService(PluginCall call) {
        boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", false));
        try {
            Intent serviceIntent = new Intent(getContext(), SaverlyForegroundService.class);
            if (enabled) {
                ContextCompat.startForegroundService(getContext(), serviceIntent);
            } else {
                getContext().stopService(serviceIntent);
            }
            call.resolve();
        } catch (Exception e) {
            call.reject("Gagal mengatur layanan latar belakang.", e);
        }
    }

    @PluginMethod
    public void syncSettings(PluginCall call) {
        String settingsJson = call.getString("settingsJson", "{}");
        SaverlyNativeStore.getInstance(getContext()).syncSettingsJson(settingsJson);
        call.resolve();
    }

    @PluginMethod
    public void getMessages(PluginCall call) {
        SaverlyNativeStore store = SaverlyNativeStore.getInstance(getContext());
        JSONArray msgs = store.getMessagesJson();
        JSONArray logs = store.getActivityLogsJson();
        JSObject ret = new JSObject();
        try {
            ret.put("messages", new JSArray(msgs.toString()));
            ret.put("logs", new JSArray(logs.toString()));
        } catch (Exception e) {
            ret.put("messages", new JSArray());
            ret.put("logs", new JSArray());
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void clearConversations(PluginCall call) {
        JSArray arr = call.getArray("senders");
        List<String> senders = new ArrayList<>();
        if (arr != null) {
            for (int i = 0; i < arr.length(); i++) {
                String s = arr.optString(i, "");
                if (!s.isEmpty()) senders.add(s);
            }
        }
        SaverlyNativeStore.getInstance(getContext()).clearSenders(senders);
        call.resolve();
    }

    @PluginMethod
    public void clearAllMessages(PluginCall call) {
        SaverlyNativeStore.getInstance(getContext()).clearAllMessages();
        call.resolve();
    }

    @PluginMethod
    public void clearAllLogs(PluginCall call) {
        SaverlyNativeStore.getInstance(getContext()).clearAllLogs();
        call.resolve();
    }

    @PluginMethod
    public void scanStatuses(PluginCall call) {
        getBridge().execute(() -> {
            JSONArray items = SaverlyMediaHelper.scanWhatsAppStatuses();
            JSObject ret = new JSObject();
            try {
                ret.put("items", new JSArray(items.toString()));
            } catch (Exception e) {
                ret.put("items", new JSArray());
            }
            call.resolve(ret);
        });
    }

    @PluginMethod
    public void scanAllMedia(PluginCall call) {
        getBridge().execute(() -> {
            JSONArray items = SaverlyMediaHelper.scanAllWhatsAppMedia();
            JSObject ret = new JSObject();
            try {
                ret.put("items", new JSArray(items.toString()));
            } catch (Exception e) {
                ret.put("items", new JSArray());
            }
            call.resolve(ret);
        });
    }

    @PluginMethod
    public void saveMediaToSaverly(PluginCall call) {
        String sourcePath = call.getString("sourcePath", "");
        String fileName = call.getString("fileName", "");
        boolean isVideo = Boolean.TRUE.equals(call.getBoolean("isVideo", false));

        getBridge().execute(() -> {
            try {
                File saved = SaverlyMediaHelper.copyMediaToSaverlyFolder(
                    getContext(),
                    sourcePath,
                    fileName,
                    isVideo
                );
                JSObject ret = new JSObject();
                ret.put("savedPath", saved.getAbsolutePath());
                ret.put("message", "Tersimpan di folder Saverly: " + saved.getName());
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("Gagal menyimpan media ke folder Saverly.", e);
            }
        });
    }

    @PluginMethod
    public void saveStickerToStorage(PluginCall call) {
        String fileName = call.getString("fileName", "STK-" + System.currentTimeMillis() + ".webp");
        String dataUrl = call.getString("dataUrl", "");

        getBridge().execute(() -> {
            try {
                File saved = SaverlyMediaHelper.saveStickerDataUrl(getContext(), fileName, dataUrl);
                JSObject ret = new JSObject();
                ret.put("savedPath", saved.getAbsolutePath());
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("Gagal menyimpan stiker ke penyimpanan.", e);
            }
        });
    }

    @PluginMethod
    public void shareLocalFile(PluginCall call) {
        String sourcePath = call.getString("sourcePath", "");
        String mimeType = call.getString("mimeType", "*/*");
        try {
            SaverlyMediaHelper.shareLocalFile(getContext(), sourcePath, mimeType);
            call.resolve();
        } catch (Exception e) {
            call.reject("Gagal membagikan file.", e);
        }
    }
}
