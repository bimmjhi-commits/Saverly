# Panduan Install & Build Otomatis SAVERLY lewat GitHub Actions

Panduan ini berisi langkah setup GitHub Actions, GitHub Pages, serta build **APK Release (`saverly-release.apk`)** dan **AAB Release (`saverly-release.aab`)**.

---

## 1. Buat & Upload Repository `SAVERLY` di GitHub

```bash
git init
git branch -M main
git add .
git commit -m "Upload project SAVERLY"
git remote add origin https://github.com/USERNAME_KAMU/SAVERLY.git
git push -u origin main
```

---

## 2. Aktifkan Izin GitHub Actions & GitHub Pages (Wajib Manual)

1. Buka repository `SAVERLY` di GitHub -> **Settings**.
2. Klik **Actions** -> **General**:
   - **Actions permissions**: pilih **Allow all actions and reusable workflows** -> **Save**.
   - **Workflow permissions**: pilih **Read and write permissions** -> **Save**.
3. Klik **Pages** di menu kiri:
   - **Build and deployment -> Source**: ubah menjadi **GitHub Actions**.

---

## 3. Setup Keystore untuk APK & AAB Release

Ikuti panduan lengkap di file **`KEYSTORE-GUIDE.md`** untuk membuat `saverly-release.keystore` dan mengisi 4 GitHub Secrets:
- `ANDROID_KEYSTORE_BASE64`
- `ANDROID_KEY_ALIAS` (`saverly`)
- `ANDROID_KEYSTORE_PASSWORD`
- `ANDROID_KEY_PASSWORD`

---

## 4. Cara Build & Download APK / AAB Release

1. Buka tab **Actions** di GitHub.
2. Pilih **Build APK Release SAVERLY**.
3. Klik **Run workflow** (atau push tag versi baru misalnya `git tag v1.0.0 && git push origin v1.0.0`).
4. Setelah selesai, buka run terbaru dan download di bagian **Artifacts**:
   - **`saverly-release.apk`** -> Install langsung di HP Android.
   - **`saverly-release.aab`** -> Upload ke Google Play Store.
