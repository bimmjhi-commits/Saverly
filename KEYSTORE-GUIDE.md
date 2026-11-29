# Panduan Membuat Keystore Release untuk SAVERLY Android APK & AAB

Agar APK dan AAB SAVERLY berstatus **Release Signed** (bukan debug, tidak memunculkan peringatan "aplikasi tidak aman/debug", dan bisa di-upload ke Google Play Store), kamu perlu membuat file keystore sekali saja lalu menyimpannya ke **GitHub Secrets**.

---

## 1. Buat File Keystore Release

Pastikan Java JDK sudah terpasang di komputer kamu (atau gunakan terminal Linux/macOS/Windows yang memiliki `keytool`), lalu jalankan perintah ini:

```bash
keytool -genkey -v -keystore saverly-release.keystore -alias saverly -keyalg RSA -keysize 2048 -validity 10000
```

Saat diminta mengisi data:
- **Enter keystore password:** Buat password yang kuat dan catat baik-baik.
- **Re-enter new password:** Ulangi password keystore.
- **First and last name / Organization / City / Country:** Isi sesuai identitas kamu (misal `SAVERLY`, `ID`).
- **Enter key password for `<saverly>`:** Tekan **Enter** (jika ingin disamakan dengan keystore password) atau masukkan password baru lalu catat.

> **Penting:** Simpan file `saverly-release.keystore` di tempat aman (Google Drive pribadi / password manager). **Jangan upload file `.keystore` langsung ke repository GitHub publik.**

---

## 2. Encode Keystore ke Format Base64

### Di Linux / Git Bash / macOS:
```bash
base64 -w 0 saverly-release.keystore > keystore-base64.txt
```
*(Di macOS tanpa flag `-w`, gunakan: `base64 -i saverly-release.keystore | tr -d '\n' > keystore-base64.txt`)*

### Di Windows PowerShell:
```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("saverly-release.keystore")) | Out-File -Encoding ascii keystore-base64.txt
```

Buka file `keystore-base64.txt` dan salin seluruh teks Base64 di dalamnya (satu baris panjang tanpa spasi/enter). Setelah selesai, hapus file `keystore-base64.txt` agar tidak tertinggal.

---

## 3. Simpan ke GitHub Repository Secrets

1. Buka repository SAVERLY kamu di **GitHub**.
2. Klik **Settings** -> di menu kiri pilih **Secrets and variables** -> **Actions**.
3. Klik tombol hijau **New repository secret** dan tambahkan **4 secret** berikut satu per satu:

| Name (Nama Secret) | Value (Isi) |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | Teks Base64 hasil langkah 2 |
| `ANDROID_KEY_ALIAS` | `saverly` |
| `ANDROID_KEYSTORE_PASSWORD` | Password keystore yang kamu buat di langkah 1 |
| `ANDROID_KEY_PASSWORD` | Password key `saverly` (sama dengan keystore password jika tadi tekan Enter) |

---

## 4. Jalankan Build APK & AAB Release

Kamu punya 2 cara untuk menjalankan workflow **Build APK Release SAVERLY**:

### Cara Manual (`workflow_dispatch`):
1. Buka tab **Actions** di GitHub.
2. Pilih **Build APK Release SAVERLY**.
3. Klik **Run workflow** -> pilih branch `main` -> klik **Run workflow**.

### Cara Otomatis dengan Tag Versi (`v*`):
```bash
git tag v1.0.0
git push origin v1.0.0
```

Setelah selesai (centang hijau), scroll ke bagian **Artifacts** di halaman workflow run untuk men-download:
- **`saverly-release.apk`** -> File APK release bertanda tangan digital, siap langsung di-install di HP Android.
- **`saverly-release.aab`** -> File Android App Bundle release bertanda tangan digital, siap di-upload ke Google Play Console.

> **Catatan:** Jika salah satu dari 4 Secrets di atas belum diisi, workflow tetap berjalan dan menghasilkan **`saverly-release-unsigned.apk`** disertai peringatan `BUAT KEYSTORE DULU DI SECRETS`.
