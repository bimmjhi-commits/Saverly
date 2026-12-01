package com.saverly.app;

import android.Manifest;
import android.app.Activity;
import android.app.KeyguardManager;
import android.content.Context;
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
import androidx.core.app.ActivityCompat;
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
import org.json.JSONObject;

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
        ),
        @Permission(
            strings = {
                Manifest.permission.READ_MEDIA_IMAGES,
                Manifest.permission.READ_MEDIA_VIDEO
            },
            alias = "readMedia"
        )
    }
)
public class SaverlyPlugin extends Plugin {

    public static final int REQ_POST_NOTIFICATIONS = 42013;
    private static WeakReference<SaverlyPlugin> activeInstance = new WeakReference<>(null);
    private static PluginCall pendingPostNotifCall = null;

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

    public static void onPostNotifRequestResult(int requestCode) {
        if (requestCode != REQ_POST_NOTIFICATIONS) return;
        PluginCall call;
        synchronized (SaverlyPlugin.class) {
            call = pendingPostNotifCall;
            pendingPostNotifCall = null;
        }
        SaverlyPlugin plugin = activeInstance.get();
        if (call != null && plugin != null) {
            call.resolve(plugin.buildPermissionsSnapshot());
        }
    }

    private JSObject buildPermissionsSnapshot() {
        String bioStatus = SaverlyMediaHelper.getBiometricStatus(getContext());
        boolean listenerEnabled = SaverlyMediaHelper.isNotificationListenerEnabled(getContext());
        JSObject ret = new JSObject();
        ret.put("notificationListener", listenerEnabled);
        ret.put("listenerConnected", listenerEnabled && SaverlyNotificationService.isListenerConnected());
        ret.put("allFilesAccess", SaverlyMediaHelper.hasAllFilesAccess(getContext()));
        ret.put("readMediaImages", SaverlyMediaHelper.hasReadMediaImagesPermission(getContext()));
        ret.put("readMediaVideo", SaverlyMediaHelper.hasReadMediaVideoPermission(getContext()));
        ret.put("canReadMedia", SaverlyMediaHelper.hasAnyMediaAccess(getContext()));
        ret.put("postNotifications", SaverlyMediaHelper.hasPostNotificationsPermission(getContext()));
        ret.put("contacts", SaverlyMediaHelper.hasContactsPermission(getContext()));
        ret.put("safFolder", SaverlyMediaHelper.hasSafStatusesPermission(getContext()));
        ret.put("biometricStatus", bioStatus);
        ret.put("biometricSupported", "AVAILABLE".equals(bioStatus));
        return ret;
    }

    @PluginMethod
    public void requestReadMediaPermissions(PluginCall call) {
        if (SaverlyMediaHelper.hasReadMediaImagesPermission(getContext())
            && SaverlyMediaHelper.hasReadMediaVideoPermission(getContext())) {
            call.resolve(buildPermissionsSnapshot());
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            requestPermissionForAlias("readMedia", call, "onReadMediaPermResult");
        } else {
            requestPermissionForAlias("legacyStorage", call, "onReadMediaPermResult");
        }
    }

    @PermissionCallback
    private void onReadMediaPermResult(PluginCall call) {
        if (call == null) return;
        call.resolve(buildPermissionsSnapshot());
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
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
            && !SaverlyMediaHelper.hasPostNotificationsPermission(getContext())) {
            Activity activity = getActivity();
            if (activity != null) {
                synchronized (SaverlyPlugin.class) {
                    pendingPostNotifCall = call;
                }
                ActivityCompat.requestPermissions(
                    activity,
                    new String[]{ Manifest.permission.POST_NOTIFICATIONS },
                    REQ_POST_NOTIFICATIONS
                );
                return;
            }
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
    public void setSecureFlag(PluginCall call) {
        boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", false));
        SaverlySecurePrefs.setAppLockEnabledFlag(getContext(), enabled);
        Activity activity = getActivity();
        if (activity instanceof MainActivity) {
            ((MainActivity) activity).applySecureFlag(enabled);
        }
        call.resolve();
    }

    @PluginMethod
    public void saveAppLockPin(PluginCall call) {
        String pin = call.getString("pin", "");
        String lockMethod = call.getString("lockMethod", "PIN");
        String primaryMode = call.getString("primaryMode", "PIN");
        String lockTimeout = call.getString("lockTimeout", "IMMEDIATE");
        try {
            SaverlySecurePrefs.savePin(getContext(), pin, lockMethod, primaryMode, lockTimeout);
            Activity activity = getActivity();
            if (activity instanceof MainActivity) {
                ((MainActivity) activity).applySecureFlag(true);
            }
            JSObject ret = new JSObject();
            ret.put("ok", true);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Gagal menyimpan PIN terenkripsi.", e);
        }
    }

    @PluginMethod
    public void verifyAppLockPin(PluginCall call) {
        String pin = call.getString("pin", "");
        boolean ok = SaverlySecurePrefs.verifyPin(getContext(), pin);
        JSObject ret = new JSObject();
        ret.put("ok", ok);
        call.resolve(ret);
    }

    @PluginMethod
    public void clearAppLockPin(PluginCall call) {
        SaverlySecurePrefs.clearLock(getContext());
        Activity activity = getActivity();
        if (activity instanceof MainActivity) {
            ((MainActivity) activity).applySecureFlag(false);
        }
        call.resolve();
    }

    @PluginMethod
    public void authenticateDeviceCredential(PluginCall call) {
        KeyguardManager km = (KeyguardManager) getContext().getSystemService(Context.KEYGUARD_SERVICE);
        if (km == null || !km.isDeviceSecure()) {
            JSObject ret = new JSObject();
            ret.put("ok", false);
            ret.put("noDeviceLock", true);
            ret.put("error", "Perangkat belum memiliki kunci layar (PIN/Pola/Sidik Jari). Aktifkan kunci layar HP terlebih dahulu.");
            call.resolve(ret);
            return;
        }

        Activity activity = getActivity();
        if (activity == null) {
            JSObject ret = new JSObject();
            ret.put("ok", false);
            ret.put("error", "Activity tidak tersedia.");
            call.resolve(ret);
            return;
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R && activity instanceof FragmentActivity) {
            int authenticators = BiometricManager.Authenticators.BIOMETRIC_STRONG
                | BiometricManager.Authenticators.DEVICE_CREDENTIAL;
            BiometricManager bm = BiometricManager.from(getContext());
            if (bm.canAuthenticate(authenticators) == BiometricManager.BIOMETRIC_SUCCESS) {
                activity.runOnUiThread(() -> {
                    Executor executor = ContextCompat.getMainExecutor(getContext());
                    final AtomicBoolean resolved = new AtomicBoolean(false);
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
                                    call.resolve(ret);
                                }
                            }

                            @Override
                            public void onAuthenticationError(int errorCode, @NonNull CharSequence errString) {
                                super.onAuthenticationError(errorCode, errString);
                                if (resolved.compareAndSet(false, true)) {
                                    JSObject ret = new JSObject();
                                    ret.put("ok", false);
                                    ret.put("error", errString.toString());
                                    call.resolve(ret);
                                }
                            }
                        }
                    );

                    BiometricPrompt.PromptInfo promptInfo = new BiometricPrompt.PromptInfo.Builder()
                        .setTitle("Verifikasi Kunci Layar HP")
                        .setSubtitle("Konfirmasi sidik jari, pola, atau PIN perangkat untuk reset PIN SAVERLY")
                        .setAllowedAuthenticators(authenticators)
                        .build();

                    prompt.authenticate(promptInfo);
                });
                return;
            }
        }

        // Android 7 - 10 fallback via KeyguardManager device credential confirmation screen
        try {
            @SuppressWarnings("deprecation")
            Intent credIntent = km.createConfirmDeviceCredentialIntent(
                "Verifikasi Kunci Layar HP",
                "Konfirmasi kunci layar perangkat untuk mereset PIN SAVERLY"
            );
            if (credIntent == null) {
                JSObject ret = new JSObject();
                ret.put("ok", false);
                ret.put("error", "Verifikasi kunci perangkat tidak tersedia.");
                call.resolve(ret);
                return;
            }
            startActivityForResult(call, credIntent, "onDeviceCredentialResult");
        } catch (Exception e) {
            JSObject ret = new JSObject();
            ret.put("ok", false);
            ret.put("error", "Gagal membuka verifikasi kunci perangkat.");
            call.resolve(ret);
        }
    }

    @ActivityCallback
    private void onDeviceCredentialResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        JSObject ret = new JSObject();
        boolean ok = result.getResultCode() == Activity.RESULT_OK;
        ret.put("ok", ok);
        if (!ok) {
            ret.put("error", "Verifikasi kunci layar dibatalkan.");
        }
        call.resolve(ret);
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
    public void scanStatusesPaged(PluginCall call) {
        int offset = call.getInt("offset", 0);
        int limit = call.getInt("limit", 20);
        getBridge().execute(() -> {
            JSONObject page = SaverlyMediaHelper.scanWhatsAppStatusesPaged(getContext(), offset, limit);
            JSObject ret = new JSObject();
            try {
                ret.put("items", new JSArray(page.optJSONArray("items").toString()));
            } catch (Exception e) {
                ret.put("items", new JSArray());
            }
            ret.put("totalCount", page.optInt("totalCount", 0));
            ret.put("hasMore", page.optBoolean("hasMore", false));
            call.resolve(ret);
        });
    }

    @PluginMethod
    public void scanAllMedia(PluginCall call) {
        getBridge().execute(() -> {
            JSONArray items = SaverlyMediaHelper.scanAllWhatsAppMedia(getContext());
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
    public void attachMediaToMessage(PluginCall call) {
        Long rawLong = call.getLong("messageId");
        Integer rawInt = call.getInt("messageId");
        long messageId = rawLong != null ? rawLong : (rawInt != null ? rawInt.longValue() : 0L);
        String mediaPath = call.getString("mediaPath", "");
        String mediaType = call.getString("mediaType", "");
        SaverlyNativeStore.getInstance(getContext()).attachMediaToMessage(messageId, mediaPath, mediaType);
        call.resolve();
    }

    @PluginMethod
    public void getVideoThumbnail(PluginCall call) {
        String sourcePath = call.getString("sourcePath", "");
        if (sourcePath == null || sourcePath.trim().isEmpty()) {
            JSObject ret = new JSObject();
            ret.put("thumbnailUri", "");
            call.resolve(ret);
            return;
        }
        getBridge().execute(() -> {
            String thumbUri = SaverlyMediaHelper.getOrGenerateVideoThumbnail(getContext(), sourcePath);
            JSObject ret = new JSObject();
            ret.put("thumbnailUri", thumbUri != null ? thumbUri : "");
            call.resolve(ret);
        });
    }

    @PluginMethod
    public void getPhotoThumbnail(PluginCall call) {
        String sourcePath = call.getString("sourcePath", "");
        if (sourcePath == null || sourcePath.trim().isEmpty()) {
            JSObject ret = new JSObject();
            ret.put("thumbnailUri", "");
            call.resolve(ret);
            return;
        }
        getBridge().execute(() -> {
            String thumbUri = SaverlyMediaHelper.getOrGeneratePhotoThumbnail(getContext(), sourcePath);
            JSObject ret = new JSObject();
            ret.put("thumbnailUri", thumbUri != null ? thumbUri : "");
            call.resolve(ret);
        });
    }

    @PluginMethod
    public void precacheStatusVideos(PluginCall call) {
        JSArray arr = call.getArray("paths");
        List<String> paths = new ArrayList<>();
        if (arr != null) {
            int max = Math.min(2, arr.length());
            for (int i = 0; i < max; i++) {
                String p = arr.optString(i, "");
                if (!p.trim().isEmpty()) {
                    paths.add(p.trim());
                }
            }
        }
        SaverlyExoPlayerPool.getInstance().precacheNextTwoVideos(getContext(), paths);
        call.resolve();
    }

    @PluginMethod
    public void openNativeVideoPlayer(PluginCall call) {
        String videoPath = call.getString("videoPath", "");
        String videoName = call.getString("videoName", "Video WhatsApp");
        String thumbPath = call.getString("thumbPath", "");
        if (videoPath == null || videoPath.trim().isEmpty()) {
            call.reject("Path video tidak ditemukan.");
            return;
        }
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("Activity tidak tersedia.");
            return;
        }
        try {
            Intent intent = new Intent(activity, SaverlyVideoPlayerActivity.class);
            intent.putExtra(SaverlyVideoPlayerActivity.EXTRA_VIDEO_PATH, videoPath);
            intent.putExtra(SaverlyVideoPlayerActivity.EXTRA_VIDEO_NAME, videoName);
            if (thumbPath != null && !thumbPath.trim().isEmpty()) {
                intent.putExtra(SaverlyVideoPlayerActivity.EXTRA_THUMB_PATH, thumbPath);
            }
            activity.startActivity(intent);
            JSObject ret = new JSObject();
            ret.put("ok", true);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Gagal membuka pemutar video.", e);
        }
    }

    @PluginMethod
    public void saveMediaToSaverly(PluginCall call) {
        String sourcePath = call.getString("sourcePath", "");
        String fileName = call.getString("fileName", "");
        boolean isVideo = Boolean.TRUE.equals(call.getBoolean("isVideo", false));
        String subFolder = call.getString("subFolder", null);

        getBridge().execute(() -> {
            try {
                File saved = SaverlyMediaHelper.copyMediaToSaverlyFolder(
                    getContext(),
                    sourcePath,
                    fileName,
                    isVideo,
                    subFolder
                );
                JSObject ret = new JSObject();
                ret.put("savedPath", saved.getAbsolutePath());
                ret.put("message", "Berhasil disimpan");
                call.resolve(ret);
            } catch (Exception e) {
                String msg = e.getMessage() != null && e.getMessage().contains("tidak ditemukan")
                    ? "File belum ditemukan, buka WhatsApp dulu agar file ter-download"
                    : ("Gagal menyimpan media: " + (e.getMessage() != null ? e.getMessage() : "Izin penyimpanan diperlukan"));
                call.reject(msg, e);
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
}
