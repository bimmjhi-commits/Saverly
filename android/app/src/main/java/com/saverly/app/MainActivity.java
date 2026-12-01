package com.saverly.app;

import android.os.Bundle;
import android.view.WindowManager;

import androidx.annotation.NonNull;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(SaverlyPlugin.class);
        super.onCreate(savedInstanceState);
        applySecureFlag(SaverlySecurePrefs.isAppLockActive(this));
    }

    @Override
    public void onRequestPermissionsResult(
        int requestCode,
        @NonNull String[] permissions,
        @NonNull int[] grantResults
    ) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        SaverlyPlugin.onPostNotifRequestResult(requestCode);
    }

    @Override
    public void onDestroy() {
        if (isFinishing()) {
            SaverlyExoPlayerPool.getInstance().releaseCompletely();
        }
        super.onDestroy();
    }

    public void applySecureFlag(boolean enabled) {
        runOnUiThread(() -> {
            if (enabled) {
                getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
            } else {
                getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
            }
        });
    }
}
