# SAVERLY

SAVERLY adalah aplikasi berbasis **React + TypeScript + Vite + Tailwind CSS** untuk menyimpan pesan masuk dan terhapus, menyorot kata kunci, mengelola status WhatsApp, membuat stiker gratis, serta mengelola 8 kategori media secara lokal di browser (`localStorage` & `IndexedDB`).

## Fitur Utama
- **Beranda & Ghost Mode Service**: Pemilih sumber (`Semua WA`, `WhatsApp`, `WA Business`), ringkasan jumlah pesan tersimpan & terhapus, grafik aktivitas 7 hari terakhir, serta panel izin & penangkapan pesan.
- **Status**: Filter simetris `Foto` dan `Video` dari folder `.Statuses` dengan pemutar video layar penuh.
- **Pesan**: Pencarian teks/pengirim, filter (`Semua`, `Dihapus`), penandaan kata sorotan berwarna oranye, dan pembersihan percakapan.
- **Media**: Halaman `JELAJAH MEDIA` dengan fitur gratis `BUAT STICKER` dan grid 2 kolom untuk 8 kategori (`Foto`, `Video`, `Stiker`, `GIF`, `Audio`, `Voice Note`, `Dokumen`, `Foto Profil`) beserta pemutar video layar penuh.
- **Pengaturan & Kunci Aplikasi**: Pengaturan penangkapan pesan/grup, section khusus `Kata Kunci` (`Sorot Kata` & `Notifikasi Kata Kunci` dengan getar), auto-hapus pesan lama, kunci PIN/Password & WebAuthn biometrik.

## Menjalankan Aplikasi
```bash
npm install
npm run dev
```
Aplikasi berjalan pada `http://0.0.0.0:3000`.

## Build & CI (GitHub Actions)
Workflow GitHub Actions berada di `.github/workflows/ci-build.yml` dan otomatis menjalankan:
```bash
npm ci
npm run lint
npm run build
```
