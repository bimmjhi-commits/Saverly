package com.saverly.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.security.MessageDigest;
import java.security.SecureRandom;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

public final class SaverlySecurePrefs {

    private static final String PREFS_NAME = "saverly_encrypted_lock_prefs";
    private static final String KEY_ALIAS = "SaverlyAppLockAesKey";
    private static final String KEYSTORE_PROVIDER = "AndroidKeyStore";
    private static final String TRANSFORMATION = "AES/GCM/NoPadding";
    private static final int GCM_TAG_BITS = 128;

    private static final String KEY_ENABLED = "lock_enabled";
    private static final String KEY_METHOD = "lock_method";
    private static final String KEY_PIN_LENGTH = "lock_pin_length";
    private static final String KEY_PRIMARY_MODE = "lock_primary_mode";
    private static final String KEY_TIMEOUT = "lock_timeout";
    private static final String KEY_ENC_PIN = "enc_pin_b64";
    private static final String KEY_ENC_IV = "enc_iv_b64";
    private static final String KEY_SALT = "pin_salt_b64";
    private static final String KEY_HASH = "pin_sha256";

    private SaverlySecurePrefs() {}

    private static SharedPreferences prefs(Context context) {
        return context.getApplicationContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    private static SecretKey getOrCreateSecretKey() throws Exception {
        KeyStore ks = KeyStore.getInstance(KEYSTORE_PROVIDER);
        ks.load(null);
        if (ks.containsAlias(KEY_ALIAS)) {
            KeyStore.Entry entry = ks.getEntry(KEY_ALIAS, null);
            if (entry instanceof KeyStore.SecretKeyEntry) {
                return ((KeyStore.SecretKeyEntry) entry).getSecretKey();
            }
        }
        KeyGenerator keyGen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE_PROVIDER);
        KeyGenParameterSpec spec = new KeyGenParameterSpec.Builder(
            KEY_ALIAS,
            KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .build();
        keyGen.init(spec);
        return keyGen.generateKey();
    }

    private static String sha256Salted(String saltB64, String rawPin) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        md.update(saltB64.getBytes(StandardCharsets.UTF_8));
        md.update((":" + rawPin).getBytes(StandardCharsets.UTF_8));
        byte[] digest = md.digest();
        StringBuilder sb = new StringBuilder();
        for (byte b : digest) {
            sb.append(String.format("%02x", b));
        }
        return sb.toString();
    }

    private static boolean constantTimeEquals(String a, String b) {
        if (a == null || b == null || a.length() != b.length()) return false;
        int diff = 0;
        for (int i = 0; i < a.length(); i++) {
            diff |= a.charAt(i) ^ b.charAt(i);
        }
        return diff == 0;
    }

    public static synchronized void savePin(
        Context context,
        String rawPin,
        String lockMethod,
        String primaryMode,
        String lockTimeout
    ) throws Exception {
        if (context == null || rawPin == null || rawPin.trim().isEmpty()) {
            throw new IllegalArgumentException("PIN tidak valid");
        }
        String cleanPin = rawPin.trim();

        byte[] saltBytes = new byte[16];
        new SecureRandom().nextBytes(saltBytes);
        String saltB64 = Base64.encodeToString(saltBytes, Base64.NO_WRAP);
        String hashHex = sha256Salted(saltB64, cleanPin);

        SharedPreferences.Editor editor = prefs(context).edit();
        editor.putBoolean(KEY_ENABLED, true);
        editor.putString(KEY_METHOD, lockMethod != null ? lockMethod : "PIN");
        editor.putInt(KEY_PIN_LENGTH, cleanPin.length());
        editor.putString(KEY_PRIMARY_MODE, primaryMode != null ? primaryMode : "PIN");
        editor.putString(KEY_TIMEOUT, lockTimeout != null ? lockTimeout : "IMMEDIATE");
        editor.putString(KEY_SALT, saltB64);
        editor.putString(KEY_HASH, hashHex);

        try {
            SecretKey key = getOrCreateSecretKey();
            Cipher cipher = Cipher.getInstance(TRANSFORMATION);
            cipher.init(Cipher.ENCRYPT_MODE, key);
            byte[] iv = cipher.getIV();
            byte[] encrypted = cipher.doFinal(cleanPin.getBytes(StandardCharsets.UTF_8));
            editor.putString(KEY_ENC_IV, Base64.encodeToString(iv, Base64.NO_WRAP));
            editor.putString(KEY_ENC_PIN, Base64.encodeToString(encrypted, Base64.NO_WRAP));
        } catch (Exception ignored) {
            // Salted SHA-256 hash is always stored if hardware Keystore cipher fails; never store plaintext
            editor.remove(KEY_ENC_IV);
            editor.remove(KEY_ENC_PIN);
        }

        editor.apply();
    }

    public static synchronized boolean verifyPin(Context context, String candidatePin) {
        if (context == null || candidatePin == null) return false;
        SharedPreferences p = prefs(context);
        if (!p.getBoolean(KEY_ENABLED, false)) return false;

        String cleanCandidate = candidatePin.trim();
        String encPinB64 = p.getString(KEY_ENC_PIN, "");
        String encIvB64 = p.getString(KEY_ENC_IV, "");

        if (!encPinB64.isEmpty() && !encIvB64.isEmpty()) {
            try {
                SecretKey key = getOrCreateSecretKey();
                Cipher cipher = Cipher.getInstance(TRANSFORMATION);
                byte[] iv = Base64.decode(encIvB64, Base64.NO_WRAP);
                byte[] encrypted = Base64.decode(encPinB64, Base64.NO_WRAP);
                cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(GCM_TAG_BITS, iv));
                String decrypted = new String(cipher.doFinal(encrypted), StandardCharsets.UTF_8);
                return constantTimeEquals(decrypted, cleanCandidate);
            } catch (Exception ignored) {
            }
        }

        String saltB64 = p.getString(KEY_SALT, "");
        String savedHash = p.getString(KEY_HASH, "");
        if (saltB64.isEmpty() || savedHash.isEmpty()) return false;
        try {
            String candidateHash = sha256Salted(saltB64, cleanCandidate);
            return constantTimeEquals(savedHash, candidateHash);
        } catch (Exception e) {
            return false;
        }
    }

    public static synchronized void clearLock(Context context) {
        if (context == null) return;
        prefs(context).edit()
            .putBoolean(KEY_ENABLED, false)
            .putString(KEY_METHOD, "NONE")
            .remove(KEY_ENC_PIN)
            .remove(KEY_ENC_IV)
            .remove(KEY_SALT)
            .remove(KEY_HASH)
            .apply();
    }

    public static synchronized void setAppLockEnabledFlag(Context context, boolean enabled) {
        if (context == null) return;
        prefs(context).edit().putBoolean(KEY_ENABLED, enabled).apply();
    }

    public static synchronized boolean isAppLockActive(Context context) {
        if (context == null) return false;
        SharedPreferences p = prefs(context);
        return p.getBoolean(KEY_ENABLED, false) && (!p.getString(KEY_HASH, "").isEmpty() || !p.getString(KEY_ENC_PIN, "").isEmpty());
    }
}
