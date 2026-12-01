package com.saverly.app;

import android.os.Bundle;
import android.view.WindowManager;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(SaverlyPlugin.class);
        super.onCreate(savedInstanceState);
        applySecureFlag(SaverlySecurePrefs.isAppLockActive(this));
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
