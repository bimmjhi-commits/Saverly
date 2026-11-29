# SAVERLY (React Web Edition)

SAVERLY adalah aplikasi web berbasis **React + TypeScript + Vite + Tailwind CSS** untuk menyimpan pesan masuk/terhapus, menyorot kata kunci, mengelola status serta media WhatsApp secara lokal di browser (`localStorage` & `IndexedDB`).

## Fitur Utama
- **Beranda & Ghost Mode Service**: Pemilih sumber (`Semua WA`, `WhatsApp`, `WA Business`), ringkasan jumlah pesan tersimpan & terhapus, grafik aktivitas 7 hari terakhir, serta panel izin & penangkapan pesan.
- **Pesan**: Pencarian teks/pengirim, filter (`Semua`, `Dihapus`, `Disematkan`), sorot kata kunci otomatis, salin, sematkan, hapus, dan ekspor ke file `.txt`.
- **Status & Media**: Galeri foto & video lokal tersimpan di `IndexedDB` dengan filter `Semua`, `Foto`, `Video`, penampil layar penuh, unduh ke perangkat, dan bagikan via Web Share API.
- **Pengaturan & Kunci Aplikasi**: Pengaturan penangkapan pesan/grup, hapus pesan lama otomatis (30/90 hari), daftar kata sorotan & notifikasi kata kunci (Web Notifications), serta kunci aplikasi (PIN 4/6 digit atau Password dengan hash SHA-256 dan dukungan WebAuthn biometrik bila tersedia di perangkat).

## Menjalankan Aplikasi
```bash
npm install
npm run dev
```
Aplikasi berjalan pada `http://0.0.0.0:3000`.

## Build Produksi
```bash
npm run lint
npm run build
```
