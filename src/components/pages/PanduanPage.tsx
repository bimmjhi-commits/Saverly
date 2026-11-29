import React from 'react';
import { X } from 'lucide-react';

interface PanduanPageProps {
  onClose: () => void;
}

const GUIDE_ITEMS: { number: number; title: string; body: string }[] = [
  {
    number: 1,
    title: 'Pilih WhatsApp',
    body: 'Pilih WhatsApp (com.whatsapp) atau WhatsApp Business (com.whatsapp.w4b) saat masuk. Bisa diganti kapan saja lewat card GHOST MODE atau tombol di pojok kanan atas.',
  },
  {
    number: 2,
    title: 'Beri izin',
    body: 'Di Beranda (bagian Persiapan) hubungkan folder WhatsApp lewat pemilih folder browser, aktifkan izin notifikasi, cek izin peramban, dan aktifkan penyimpanan persisten agar data tersimpan aman.',
  },
  {
    number: 3,
    title: 'Pesan tersimpan',
    body: 'Impor file ekspor chat WhatsApp (.txt) atau catat pesan manual di tab Pesan. Pesan yang ditandai pengirim terhapus berstatus DIHAPUS. Ketuk chat untuk membuka, atau tahan lama chat/pesan untuk Sematkan atau Hapus.',
  },
  {
    number: 4,
    title: 'Status dan Media',
    body: 'Hubungkan folder Status/Media WhatsApp untuk melihat foto, video, stiker, GIF, audio, voice note, dokumen, dan foto profil. Ketuk file untuk pratinjau/unduh, atau tahan lama item di Media untuk menghapus.',
  },
  {
    number: 5,
    title: 'Otomatis SV',
    body: 'Saat Otomatis SV aktif, status baru yang terdeteksi saat memindai folder otomatis ditandai tersimpan di IndexedDB dan dicatat ke log aktivitas. Aktifkan lewat Akses Cepat atau Pengaturan.',
  },
  {
    number: 6,
    title: 'Otomatis Balas',
    body: 'Buat aturan kata pemicu dan teks balasan otomatis. Saat pesan masuk/dicatat mengandung kata pemicu dan aturan aktif, SAVERLY mencatat balasan otomatis pada percakapan terkait.',
  },
  {
    number: 7,
    title: 'Sorot Kata',
    body: 'Buat daftar kata penting dengan pilihan warna sorotan (Oranye, Merah, Kuning, atau Putih). Setiap pesan yang memuat kata tersebut akan otomatis disorot sesuai warna pilihannya.',
  },
  {
    number: 8,
    title: 'Buat Sticker',
    body: 'Buat stiker PNG 512x512 dari foto perangkat atau teks custom, lalu simpan ke IndexedDB Stiker dan unduh kapan saja. Akses lewat tab Media, Akses Cepat, atau menu garis tiga.',
  },
  {
    number: 9,
    title: 'Cari Pesan & Kunci Aplikasi',
    body: 'Cari Semua Pesan memfilter isi chat sekaligus. Kunci Aplikasi melindungi SAVERLY dengan Pola 3x3, PIN 4/5/6 digit, Kata Sandi, serta Sidik Jari (WebAuthn) di perangkat yang mendukung.',
  },
];

export const PanduanPage: React.FC<PanduanPageProps> = ({ onClose }) => {
  return (
    <div className="min-h-screen saverly-grid-bg text-white flex flex-col">
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-30 bg-[#0A0A0A]/90 backdrop-blur-md border-b border-[#1A1A1A] px-4 py-3.5">
        <div className="max-w-3xl mx-auto flex items-center gap-3.5">
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Panduan"
            className="w-10 h-10 rounded-full bg-[#141414] border border-[#262626] hover:border-white/40 flex items-center justify-center text-white transition-colors shrink-0"
          >
            <X size={18} />
          </button>
          <h1 className="text-[22px] font-bold tracking-tight text-white">
            Panduan
          </h1>
        </div>
      </header>

      {/* Scrollable Vertical Guide List */}
      <main className="flex-1 w-full max-w-3xl mx-auto px-4 pt-4 pb-12">
        <div className="space-y-3">
          {GUIDE_ITEMS.map((item) => (
            <article
              key={item.number}
              className="bg-[#121212] border border-[#242424] rounded-[16px] p-4 flex items-start gap-3.5"
            >
              <div className="w-8 h-8 rounded-full border border-[#383838] bg-[#181818] flex items-center justify-center text-xs font-mono font-bold text-white shrink-0 mt-0.5 tabular-nums">
                {item.number}
              </div>

              <div className="min-w-0 flex-1">
                <h2 className="text-[17px] font-bold text-white leading-snug">
                  {item.title}
                </h2>
                <p className="mt-1.5 text-[15px] text-[#9A9A9A] leading-relaxed">
                  {item.body}
                </p>
              </div>
            </article>
          ))}
        </div>
      </main>
    </div>
  );
};
