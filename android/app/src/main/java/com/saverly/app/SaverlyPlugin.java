package com.saverly.app;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.DocumentsContract;
import android.provider.Settings;

import androidx.activity.result.ActivityResult;
import androidx.annotation.NonNull;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;
import androidx.fragment.app.FragmentActivity;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import org.json.JSONArray;

import java.io.File;
import java.lang.ref.WeakReference;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Executor;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;

@CapacitorPlugin(
    name = "SaverlyNative",
    permissions = {
        @Permission(
            strings = { Manifest.permission.READ_CONTACTS },
            alias = "contacts"
        ),
        @Permission(
            strings = { Manifest.permission.POST_NOTIFICATIONS },
            alias = "notifications"
        ),
        @Permission(
            strings = {
                Manifest.permission.READ_EXTERNAL_STORAGE,
                Manifest.permission.WRITE_EXTERNAL_STORAGE
            },
            alias = "legacyStorage"
        )
    }
)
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

    private JSObject buildPermissionsSnapshot() {
        String bioStatus = SaverlyMediaHelper.getBiometricStatus(getContext());
        JSObject ret = new JSObject();
        ret.put("notificationListener", SaverlyMediaHelper.isNotificationListenerEnabled(getContext()));
        ret.put("allFilesAccess", SaverlyMediaHelper.hasAllFilesAccess(getContext()));
        ret.put("postNotifications", SaverlyMediaHelper.hasPostNotificationsPermission(getContext()));
        ret.put("contacts", SaverlyMediaHelper.hasContactsPermission(getContext()));
        ret.put("safFolder", SaverlyMediaHelper.hasSafStatusesPermission(getContext()));
        ret.put("biometricStatus", bioStatus);
        ret.put("biometricSupported", "AVAILABLE".equals(bioStatus));
        return ret;
    }

    @PluginMethod
    public void getPermissionsStatus(PluginCall call) {
        call.resolve(buildPermissionsSnapshot());
    }

    @PluginMethod
    public void openNotificationAccessSettings(PluginCall call) {
        try {
            Intent intent = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS);
            startActivityForResult(call, intent, "onNotificationSettingsResult");
        } catch (Exception e) {
            call.reject("Gagal membuka pengaturan akses notifikasi.", e);
        }
    }

    @ActivityCallback
    private void onNotificationSettingsResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        call.resolve(buildPermissionsSnapshot());
    }

    @PluginMethod
    public void requestNotificationPermissions(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
            && !SaverlyMediaHelper.hasPostNotificationsPermission(getContext())) {
            requestPermissionForAlias("notifications", call, "onPostNotificationsPermResult");
            return;
        }
        proceedToNotificationListenerOrResolve(call);
    }

    @PermissionCallback
    private void onPostNotificationsPermResult(PluginCall call) {
        if (call == null) return;
        proceedToNotificationListenerOrResolve(call);
    }

    private void proceedToNotificationListenerOrResolve(PluginCall call) {
        if (!SaverlyMediaHelper.isNotificationListenerEnabled(getContext())) {
            openNotificationAccessSettings(call);
        } else {
            call.resolve(buildPermissionsSnapshot());
        }
    }

    @PluginMethod
    public void requestAllFilesAccess(PluginCall call) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                Intent intent;
                try {
                    intent = new Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION);
                    intent.setData(Uri.parse("package:" + getContext().getPackageName()));
                } catch (Exception ex) {
                    intent = new Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION);
                }
                startActivityForResult(call, intent, "onAllFilesAccessResult");
            } else {
                if (SaverlyMediaHelper.hasAllFilesAccess(getContext())) {
                    call.resolve(buildPermissionsSnapshot());
                } else {
                    requestPermissionForAlias("legacyStorage", call, "onLegacyStoragePermResult");
                }
            }
        } catch (Exception e) {
            call.reject("Gagal membuka pengaturan izin penyimpanan.", e);
        }
    }

    @ActivityCallback
    private void onAllFilesAccessResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        call.resolve(buildPermissionsSnapshot());
    }

    @PermissionCallback
    private void onLegacyStoragePermResult(PluginCall call) {
        if (call == null) return;
        call.resolve(buildPermissionsSnapshot());
    }

    @PluginMethod
    public void requestPostNotificationsPermission(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            requestPermissionForAlias("notifications", call, "onSimplePostNotifResult");
        } else {
            call.resolve(buildPermissionsSnapshot());
        }
    }

    @PermissionCallback
    private void onSimplePostNotifResult(PluginCall call) {
        if (call == null) return;
        call.resolve(buildPermissionsSnapshot());
    }

    @PluginMethod
    public void requestContactsPermission(PluginCall call) {
        if (SaverlyMediaHelper.hasContactsPermission(getContext())
            || getPermissionState("contacts") == PermissionState.GRANTED) {
            call.resolve(buildPermissionsSnapshot());
            return;
        }
        requestPermissionForAlias("contacts", call, "onContactsPermResult");
    }

    @PermissionCallback
    private void onContactsPermResult(PluginCall call) {
        if (call == null) return;
        call.resolve(buildPermissionsSnapshot());
    }

    @PluginMethod
    public void requestSafStatusesFolder(PluginCall call) {
        try {
            Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
            intent.addFlags(
                Intent.FLAG_GRANT_READ_URI_PERMISSION
                    | Intent.FLAG_GRANT_WRITE_URI_PERMISSION
                    | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION
                    | Intent.FLAG_GRANT_PREFIX_URI_PERMISSION
            );
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                File ext = Environment.getExternalStorageDirectory();
                File wa11 = new File(ext, "Android/media/com.whatsapp/WhatsApp/Media/.Statuses");
                File waLegacy = new File(ext, "WhatsApp/Media/.Statuses");
                String docId;
                if (wa11.exists()) {
                    docId = "primary:Android/media/com.whatsapp/WhatsApp/Media/.Statuses";
                } else if (waLegacy.exists()) {
                    docId = "primary:WhatsApp/Media/.Statuses";
                } else {
                    docId = "primary:Android/media";
                }
                Uri initialUri = DocumentsContract.buildDocumentUri(
                    "com.android.externalstorage.documents",
                    docId
                );
                intent.putExtra(DocumentsContract.EXTRA_INITIAL_URI, initialUri);
            }
            startActivityForResult(call, intent, "onSafFolderResult");
        } catch (Exception e) {
            call.reject("Gagal membuka pemilih folder SAF.", e);
        }
    }

    @ActivityCallback
    private void onSafFolderResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() == Activity.RESULT_OK
            && result.getData() != null
            && result.getData().getData() != null) {
            Uri treeUri = result.getData().getData();
            int takeFlags = result.getData().getFlags()
                & (Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
            if ((takeFlags & Intent.FLAG_GRANT_READ_URI_PERMISSION) == 0) {
                takeFlags |= Intent.FLAG_GRANT_READ_URI_PERMISSION;
            }
            try {
                getContext().getContentResolver().takePersistableUriPermission(treeUri, takeFlags);
            } catch (Exception e) {
                try {
                    getContext().getContentResolver().takePersistableUriPermission(
                        treeUri,
                        Intent.FLAG_GRANT_READ_URI_PERMISSION
                    );
                } catch (Exception ignored) {
                }
            }
            SaverlyNativeStore.getInstance(getContext()).setSafStatusesUri(treeUri.toString());
        }
        call.resolve(buildPermissionsSnapshot());
    }

    @PluginMethod
    public void checkBiometricSupport(PluginCall call) {
        String status = SaverlyMediaHelper.getBiometricStatus(getContext());
        JSObject ret = new JSObject();
        ret.put("status", status);
        ret.put("available", "AVAILABLE".equals(status));
        call.resolve(ret);
    }

    @PluginMethod
    public void authenticateBiometric(PluginCall call) {
        String status = SaverlyMediaHelper.getBiometricStatus(getContext());
        if (!"AVAILABLE".equals(status)) {
            JSObject ret = new JSObject();
            ret.put("ok", false);
            ret.put("lockedOut", false);
            ret.put("status", status);
            ret.put("error", "Perangkat tidak mendukung sidik jari");
            call.resolve(ret);
            return;
        }

        Activity activity = getActivity();
        if (!(activity instanceof FragmentActivity)) {
            JSObject ret = new JSObject();
            ret.put("ok", false);
            ret.put("lockedOut", false);
            ret.put("error", "Aktivitas tidak mendukung BiometricPrompt");
            call.resolve(ret);
            return;
        }

        String title = call.getString("title", "Verifikasi Sidik Jari");
        String subtitle = call.getString("subtitle", "Sentuh sensor sidik jari untuk membuka SAVERLY");
        String negativeText = call.getString("negativeText", "Gunakan PIN / Password");

        activity.runOnUiThread(() -> {
            Executor executor = ContextCompat.getMainExecutor(getContext());
            final AtomicBoolean resolved = new AtomicBoolean(false);
            final AtomicInteger failCount = new AtomicInteger(0);
            final BiometricPrompt[] promptHolder = new BiometricPrompt[1];

            BiometricPrompt prompt = new BiometricPrompt(
                (FragmentActivity) activity,
                executor,
                new BiometricPrompt.AuthenticationCallback() {
                    @Override
                    public void onAuthenticationSucceeded(
                        @NonNull BiometricPrompt.AuthenticationResult result
                    ) {
                        super.onAuthenticationSucceeded(result);
                        if (resolved.compareAndSet(false, true)) {
                            JSObject ret = new JSObject();
                            ret.put("ok", true);
                            ret.put("lockedOut", false);
                            call.resolve(ret);
                        }
                    }

                    @Override
                    public void onAuthenticationFailed() {
                        super.onAuthenticationFailed();
                        int currentFails = failCount.incrementAndGet();
                        if (currentFails >= 3 && resolved.compareAndSet(false, true)) {
                            if (promptHolder[0] != null) {
                                promptHolder[0].cancelAuthentication();
                            }
                            JSObject ret = new JSObject();
                            ret.put("ok", false);
                            ret.put("lockedOut", true);
                            ret.put("failedAttempts", currentFails);
                            ret.put("error", "Sidik jari gagal 3x. Gunakan PIN/Password sebagai cadangan.");
                            call.resolve(ret);
                        }
                    }

                    @Override
                    public void onAuthenticationError(
                        int errorCode,
                        @NonNull CharSequence errString
                    ) {
                        super.onAuthenticationError(errorCode, errString);
                        if (resolved.compareAndSet(false, true)) {
                            boolean isSystemLockout =
                                errorCode == BiometricPrompt.ERROR_LOCKOUT
                                    || errorCode == BiometricPrompt.ERROR_LOCKOUT_PERMANENT;
                            JSObject ret = new JSObject();
                            ret.put("ok", false);
                            ret.put("lockedOut", isSystemLockout);
                            ret.put("failedAttempts", failCount.get());
                            ret.put("error", isSystemLockout
                                ? "Terlalu banyak percobaan gagal. Gunakan PIN/Password."
                                : errString.toString());
                            call.resolve(ret);
                        }
                    }
                }
            );
            promptHolder[0] = prompt;

            BiometricPrompt.PromptInfo promptInfo = new BiometricPrompt.PromptInfo.Builder()
                .setTitle(title)
                .setSubtitle(subtitle)
                .setNegativeButtonText(negativeText)
                .setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG)
                .build();

            prompt.authenticate(promptInfo);
        });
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
    public void deleteThread(PluginCall call) {
        String conversationTitle = call.getString("conversationTitle", "");
        boolean isGroup = Boolean.TRUE.equals(call.getBoolean("isGroup", false));
        SaverlyNativeStore.getInstance(getContext()).deleteThread(conversationTitle, isGroup);
        call.resolve();
    }

    @PluginMethod
    public void exportChatText(PluginCall call) {
        String fileName = call.getString("fileName", "SAVERLY_CHAT.txt");
        String content = call.getString("content", "");
        getBridge().execute(() -> {
            try {
                File saved = SaverlyMediaHelper.exportChatText(getContext(), fileName, content);
                JSObject ret = new JSObject();
                ret.put("savedPath", saved.getAbsolutePath());
                ret.put("message", "Chat diekspor: " + saved.getName());
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("Gagal mengekspor chat.", e);
            }
        });
    }

    @PluginMethod
    public void shareText(PluginCall call) {
        String title = call.getString("title", "Bagikan Chat SAVERLY");
        String content = call.getString("content", "");
        try {
            SaverlyMediaHelper.sharePlainText(getContext(), title, content);
            call.resolve();
        } catch (Exception e) {
            call.reject("Gagal membagikan chat.", e);
        }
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
            if (SaverlyNativeStore.getInstance(getContext()).isAutoStatusViewEnabled()) {
                SaverlyMediaHelper.autoSaveNewWhatsAppStatuses(getContext());
            }
            JSONArray items = SaverlyMediaHelper.scanWhatsAppStatuses(getContext());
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

    @PluginMethod
    public void requestSafAutoSvFolder(PluginCall call) {
        try {
            Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
            intent.addFlags(
                Intent.FLAG_GRANT_READ_URI_PERMISSION
                    | Intent.FLAG_GRANT_WRITE_URI_PERMISSION
                    | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION
                    | Intent.FLAG_GRANT_PREFIX_URI_PERMISSION
            );
            startActivityForResult(call, intent, "onSafAutoSvFolderResult");
        } catch (Exception e) {
            call.reject("Gagal membuka pemilih folder tujuan Auto SV.", e);
        }
    }

    @ActivityCallback
    private void onSafAutoSvFolderResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        SaverlyNativeStore store = SaverlyNativeStore.getInstance(getContext());
        boolean granted = false;
        if (result.getResultCode() == Activity.RESULT_OK
            && result.getData() != null
            && result.getData().getData() != null) {
            Uri treeUri = result.getData().getData();
            int takeFlags = result.getData().getFlags()
                & (Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
            if ((takeFlags & Intent.FLAG_GRANT_WRITE_URI_PERMISSION) == 0) {
                takeFlags |= Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;
            }
            try {
                getContext().getContentResolver().takePersistableUriPermission(treeUri, takeFlags);
            } catch (Exception ignored) {
            }
            String docId = DocumentsContract.getTreeDocumentId(treeUri);
            String label = docId != null && docId.contains(":")
                ? docId.substring(docId.indexOf(':') + 1)
                : treeUri.getLastPathSegment();
            store.setAutoSvCustomFolder(treeUri.toString(), label != null ? label : "Folder Khusus");
            granted = true;
        }
        JSObject ret = new JSObject();
        ret.put("granted", granted);
        ret.put("folderLabel", store.getAutoSvCustomFolderLabel());
        call.resolve(ret);
    }

    @PluginMethod
    public void runAutoSvNow(PluginCall call) {
        getBridge().execute(() -> {
            int savedCount = SaverlyMediaHelper.autoSaveNewWhatsAppStatuses(getContext());
            JSONArray items = SaverlyNativeStore.getInstance(getContext()).getAutoSavedStatusesJson();
            JSObject ret = new JSObject();
            ret.put("savedCount", savedCount);
            try {
                ret.put("items", new JSArray(items.toString()));
            } catch (Exception e) {
                ret.put("items", new JSArray());
            }
            call.resolve(ret);
        });
    }

    @PluginMethod
    public void getAutoSavedStatuses(PluginCall call) {
        getBridge().execute(() -> {
            JSONArray items = SaverlyNativeStore.getInstance(getContext()).getAutoSavedStatusesJson();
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
    public void deleteAutoSavedStatus(PluginCall call) {
        String id = call.getString("id", "");
        getBridge().execute(() -> {
            String savedPath = SaverlyNativeStore.getInstance(getContext()).deleteAutoSavedStatusRecord(id);
            SaverlyMediaHelper.deleteSavedStatusFile(getContext(), savedPath);
            call.resolve();
        });
    }

    @PluginMethod
    public void getAutoResponseHistory(PluginCall call) {
        getBridge().execute(() -> {
            JSONArray items = SaverlyNativeStore.getInstance(getContext()).getAutoResponseHistoryJson();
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
    public void clearAutoResponseHistory(PluginCall call) {
        SaverlyNativeStore.getInstance(getContext()).clearAutoResponseHistoryAndCooldowns();
        call.resolve();
    }
}
