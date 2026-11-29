export type LangCode = 'id' | 'en';

const DICT = {
  id: {
    nav_beranda: 'Beranda',
    nav_status: 'Status',
    nav_pesan: 'Pesan',
    nav_media: 'Media',

    panduan_btn: 'Panduan',
    hero_eyebrow: 'GHOST MODE',
    hero_title: 'Simpan yang hilang.',
    hero_sub_empty: 'Ketuk untuk mulai atau ubah',
    stat_saved: 'PESAN TERSIMPAN',
    stat_deleted: 'TERHAPUS',
    section_device: 'INFORMASI PERANGKAT',
    section_prep: 'PERSIAPAN',
    section_quick: 'AKSES CEPAT',

    act_title: 'AKTIVITAS',
    act_today: 'Hari Ini',
    act_none: 'Tidak ada aktivitas',
    act_empty_today: 'Belum ada aktivitas hari ini',
    act_empty_other: 'Belum ada aktivitas pada tanggal ini',

    status_eyebrow: 'STATUS WHATSAPP',
    status_title: 'Status',
    status_all: 'Semua',
    status_photo: 'Foto',
    status_video: 'Video',
    status_pick_folder: 'Pilih Folder',
    status_empty_title: 'Belum ada data',
    status_disabled_access: 'Akses folder media sedang dimatikan di Pengaturan.',
    status_disabled_capture: 'Penangkapan foto/video/media sedang dimatikan di Pengaturan.',
    open_settings: 'Buka Pengaturan',

    pesan_title: 'Pesan',
    pesan_search_placeholder: 'Cari pesan atau nama...',
    pesan_all: 'Semua',
    pesan_deleted: 'Dihapus',
    pesan_pinned: 'Disematkan',
    pesan_empty_title: 'Belum ada data',

    media_eyebrow: 'JELAJAH MEDIA',
    media_title: 'Media',
    media_make_sticker: 'BUAT STICKER',

    drawer_standard: 'Mode Standar',
    drawer_premium: 'Premium aktif',
    drawer_guide: 'Panduan',
    drawer_settings: 'Pengaturan',
    drawer_quick: 'AKSES CEPAT',

    settings_title: 'Pengaturan',
  },
  en: {
    nav_beranda: 'Home',
    nav_status: 'Status',
    nav_pesan: 'Messages',
    nav_media: 'Media',

    panduan_btn: 'Guide',
    hero_eyebrow: 'GHOST MODE',
    hero_title: 'Save what disappeared.',
    hero_sub_empty: 'Tap to start or change',
    stat_saved: 'SAVED MESSAGES',
    stat_deleted: 'DELETED',
    section_device: 'DEVICE INFORMATION',
    section_prep: 'PREPARATION',
    section_quick: 'QUICK ACCESS',

    act_title: 'ACTIVITY',
    act_today: 'Today',
    act_none: 'No activity',
    act_empty_today: 'No activity today',
    act_empty_other: 'No activity on this date',

    status_eyebrow: 'WHATSAPP STATUS',
    status_title: 'Status',
    status_all: 'All',
    status_photo: 'Photos',
    status_video: 'Videos',
    status_pick_folder: 'Pick Folder',
    status_empty_title: 'No data yet',
    status_disabled_access: 'Media folder access is turned off in Settings.',
    status_disabled_capture: 'Photo/video/media capture is turned off in Settings.',
    open_settings: 'Open Settings',

    pesan_title: 'Messages',
    pesan_search_placeholder: 'Search messages or contact...',
    pesan_all: 'All',
    pesan_deleted: 'Deleted',
    pesan_pinned: 'Pinned',
    pesan_empty_title: 'No data yet',

    media_eyebrow: 'MEDIA BROWSER',
    media_title: 'Media',
    media_make_sticker: 'CREATE STICKER',

    drawer_standard: 'Standard Mode',
    drawer_premium: 'Premium active',
    drawer_guide: 'Guide',
    drawer_settings: 'Settings',
    drawer_quick: 'QUICK ACCESS',

    settings_title: 'Settings',
  },
} as const;

export type I18nKey = keyof typeof DICT.id;

export function tr(lang: LangCode, key: I18nKey): string {
  return DICT[lang][key] ?? DICT.id[key];
}
