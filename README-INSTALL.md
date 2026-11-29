# SAVERLY — Android Native Kotlin (`com.saverly.app`)

SAVERLY dibangun 100% menggunakan **Android Native Kotlin + Jetpack Compose + Room Database + `NotificationListenerService`** (tanpa WebView, tanpa browser API, tanpa data dummy).

---

## Fitur Utama Native Android
- **Tangkap Pesan Real-Time Offline**: Menggunakan `WhatsAppNotificationListenerService` (`BIND_NOTIFICATION_LISTENER_SERVICE`) untuk membaca notifikasi WhatsApp & WhatsApp Business dan menyimpannya langsung ke **Room Database** lokal.
- **Deteksi Pesan Terhapus**: Menandai pesan sebelumnya sebagai **DIHAPUS** secara otomatis saat pengirim menghapus pesan.
- **Status & Media WhatsApp Asli**: Membaca media perangkat melalui `MediaStore` dan folder `.Statuses` dengan izin Android (`READ_MEDIA_IMAGES`, `READ_MEDIA_VIDEO`, `READ_EXTERNAL_STORAGE`), lengkap dengan fitur simpan ke Galeri & bagikan.
- **Keamanan & Biometrik**: Kunci aplikasi dengan PIN 4/6 digit, Password (hash SHA-256), dan Sidik Jari asli (`BiometricPrompt`).
- **Layanan Latar Belakang**: `SaverlyForegroundService` (`FOREGROUND_SERVICE_DATA_SYNC`) menjaga pemantauan notifikasi tetap stabil.

---

## Cara Build APK Release (`saverly-release-signed.apk`)
1. Push repository ini ke GitHub (`main`).
2. *(Opsional namun disarankan untuk update berkelanjutan)* Isi 4 Secrets keystore release sesuai **`KEYSTORE-GUIDE.md`**. Jika Secrets belum diisi, workflow otomatis membuat keystore RSA-2048 dan menandatangani APK agar tetap langsung bisa di-install.
3. Buka tab **Actions** -> pilih **Build APK Release SAVERLY** -> klik **Run workflow** (atau push tag `v*`).
4. Download artifact **`saverly-release-signed.apk`**, ekstrak file `.zip`-nya, lalu install langsung di HP Android.

---

## Catatan Tentang Google Play Protect (Sideload APK)
APK ini **100% Release Signed** (ditandatangani dengan keystore RSA-2048, dioptimasi dengan ProGuard/R8, bukan APK debug, dan tidak mengandung script berbahaya).

Namun saat meng-install file APK langsung di luar Google Play Store (*sideloading*), Google Play Protect di HP Android secara normal dapat menampilkan dialog konfirmasi *"Aplikasi tidak dikenal"* atau *"Pindai aplikasi"* karena aplikasi tersebut belum didistribusikan melalui listing Play Store. Anda cukup memilih **Tetap install / Pindai** untuk melanjutkan pemasangan dengan aman.
