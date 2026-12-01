# Keep Capacitor core & bridge reflection
-keep class com.getcapacitor.** { *; }
-keep @com.getcapacitor.annotation.CapacitorPlugin class * { *; }
-keepclassmembers class * {
    @com.getcapacitor.PluginMethod <methods>;
    @com.getcapacitor.annotation.PermissionCallback <methods>;
    @com.getcapacitor.annotation.ActivityCallback <methods>;
}

# Keep SAVERLY native classes & plugin reflection
-keep class com.saverly.app.** { *; }
-keepattributes *Annotation*

# Keep AndroidX BiometricPrompt & Security classes
-keep class androidx.biometric.** { *; }

# Keep Media3 ExoPlayer classes used at runtime
-keep class androidx.media3.** { *; }
-dontwarn androidx.media3.**

# WebView JS bridge safety
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
