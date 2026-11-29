# Panduan Install & Build Otomatis SAVERLY lewat GitHub Actions

Panduan ini dibuat khusus untuk pemula. Ikuti langkah demi langkah dari nol sampai kamu bisa men-download file hasil build web (`saverly-build`) dan file installer Android (`saverly-debug.apk`).

---

## 1. Buat Repository Baru di GitHub Bernama `SAVERLY`

1. Buka website **https://github.com** dan login ke akun GitHub kamu.
2. Klik ikon tanda **+** di pojok kanan atas, lalu pilih **New repository**.
3. Pada kolom **Repository name**, ketik:
   ```text
   SAVERLY
   ```
4. Pilih **Public** (disarankan agar GitHub Actions & GitHub Pages gratis tanpa batas menit build).
5. **Jangan** centang *Add a README file*, *.gitignore*, atau *license* (biarkan kosong supaya tidak bentrok saat upload).
6. Klik tombol hijau **Create repository**.

---

## 2. Upload Semua File Project ke Repository `SAVERLY`

Buka terminal / Command Prompt / Git Bash di dalam folder project SAVERLY di komputer kamu, lalu jalankan perintah ini satu per satu (ganti `USERNAME_KAMU` dengan username GitHub kamu):

```bash
git init
git branch -M main
git add .
git commit -m "Upload awal project SAVERLY"
git remote add origin https://github.com/USERNAME_KAMU/SAVERLY.git
git push -u origin main
```

> **Catatan jika diminta login saat `git push`:**
> Gunakan username GitHub dan **Personal Access Token** (bukan password biasa), atau login memakai aplikasi **GitHub Desktop** / VS Code agar lebih mudah.

---

## 3. Aktifkan GitHub Actions

Agar workflow otomatis bisa berjalan di repository kamu:

1. Buka repository `SAVERLY` kamu di GitHub.
2. Klik tab **Settings** (di bagian atas kanan menu repo).
3. Di menu sebelah kiri, klik **Actions** -> **General**.
4. Pada bagian **Actions permissions**, pilih:
   **Allow all actions and reusable workflows**
5. Gulir ke bawah lalu klik tombol **Save**.
6. Di halaman yang sama pada bagian **Workflow permissions**, pastikan **Read and write permissions** (atau default yang sesuai) aktif, lalu klik **Save** jika ada perubahan.

---

## 4. Aktifkan GitHub Pages (Untuk Versi Web Online)

Jika ingin SAVERLY bisa dibuka langsung lewat link web (`https://USERNAME_KAMU.github.io/SAVERLY/`):

1. Masih di tab **Settings** repository `SAVERLY`.
2. Di menu sebelah kiri, klik **Pages**.
3. Pada bagian **Build and deployment** -> **Source**, ubah dari *Deploy from a branch* menjadi:
   **GitHub Actions**
4. Selesai. Setiap kali kamu `push` ke branch `main`, website SAVERLY akan otomatis ter-update.

---

## 5. Cara Klik Tombol `Run workflow` Secara Manual

Kalau kamu ingin menjalankan build secara manual tanpa harus `git push` ulang:

1. Buka repository `SAVERLY` di GitHub.
2. Klik tab **Actions** di bagian atas.
3. Di daftar sebelah kiri, klik **Build SAVERLY**.
4. Di sebelah kanan akan muncul kotak bertuliskan **This workflow has a workflow_dispatch event trigger**. Klik tombol **Run workflow**.
5. Pastikan branch terpilih adalah **`main`**, lalu klik tombol hijau **Run workflow**.
6. Tunggu sekitar 2–5 menit sampai tanda putar kuning berubah menjadi **centang hijau**.

---

## 6. Cara Download Hasil APK / Build dari Tab `Actions -> Artifacts`

Setelah **Build SAVERLY** selesai dengan tanda centang hijau:

1. Klik nama workflow run yang paling atas (yang baru selesai).
2. Gulir ke bagian paling bawah halaman hingga menemukan bagian **Artifacts**.
3. Kamu akan melihat 2 file yang bisa di-download:
   - **`saverly-build`** -> Berisi folder `dist/` hasil build web siap pakai.
   - **`saverly-debug.apk`** -> Berisi file **`saverly-debug.apk`** untuk dipasang di HP Android.
4. Klik **`saverly-debug.apk`** untuk men-download file `.zip`-nya, lalu ekstrak di HP/komputer untuk mendapatkan file `saverly-debug.apk`.
5. Buka file `saverly-debug.apk` di HP Android kamu (izinkan *Install dari sumber tidak dikenal* jika diminta), lalu tekan **Install**.

---

## 7. Cara Mengatasi Error yang Paling Sering Muncul

### A. Error `npm ci` gagal (`The npm ci command can only install with an existing package-lock.json`)
- **Penyebab:** Repository belum memiliki file `package-lock.json`.
- **Solusi:** Di workflow `build.yml` dan `deploy.yml` sudah dibuat pengecekan otomatis: jika `package-lock.json` tidak ada, otomatis memakai `npm install`. Jika kamu tetap ingin lebih cepat, jalankan `npm install` sekali di komputer lalu ikut upload file `package-lock.json` ke GitHub.

### B. Error versi Java (`Unsupported class file major version` atau `Java 17 required`)
- **Penyebab:** Versi Gradle/Capacitor Android tidak cocok dengan versi Java di server build.
- **Solusi:** Workflow `build.yml` sudah menggunakan **Java 17 (`temurin`)** yang dipasangkan dengan Capacitor Android v6 agar langsung cocok. Jika suatu saat kamu meng-upgrade Capacitor ke v7+, ubah `java-version: '17'` di `.github/workflows/build.yml` menjadi `'21'`.

### C. Workflow tidak muncul di tab `Actions`
- **Penyebab:** Folder `.github/workflows/` belum ikut ter-upload (sering terjadi jika upload manual *drag-and-drop* di browser karena folder diawali titik `.`) atau kamu meng-upload ke branch `master` bukan `main`.
- **Solusi:** Pastikan upload dilakukan memakai perintah `git add .` & `git push` (Langkah 2) agar folder `.github/workflows/` ikut ter-upload ke branch `main`.

### D. Error `403` / `Resource not accessible by integration` saat Deploy GitHub Pages
- **Penyebab:** Pengaturan GitHub Pages belum diubah ke **GitHub Actions** atau izin `pages: write` ditolak.
- **Solusi:** Ulangi **Langkah 4** (`Settings -> Pages -> Source: GitHub Actions`) lalu jalankan ulang workflow deploy dari tab **Actions**.

### E. Halaman Web di GitHub Pages tampil kosong / layar hitam saja
- **Penyebab:** Path file JavaScript/CSS salah saat dibuka di sub-folder `/SAVERLY/`.
- **Solusi:** Pastikan `vite.config.ts` dan `.github/workflows/deploy.yml` tetap menggunakan konfigurasi `VITE_BASE_PATH` yang sudah disediakan, lalu tunggu workflow `Deploy SAVERLY ke GitHub Pages` selesai hingga centang hijau.

### F. Error `ERESOLVE unable to resolve dependency tree` saat `npm install`
- **Solusi:** Workflow `build.yml` dan `deploy.yml` sudah otomatis memakai flag `--legacy-peer-deps` sehingga konflik versi peer dependency React/Capacitor tertangani otomatis.
