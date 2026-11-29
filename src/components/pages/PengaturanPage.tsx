import React, { useRef, useState } from 'react';
import {
  X,
  Lock,
  Search,
  Zap,
  Highlighter,
  Star,
  BarChart3,
  BellRing,
  DatabaseBackup,
  Globe,
  Play,
  Square,
  Plus,
  Download,
  Upload,
  ShieldAlert,
  Check,
  Fingerprint,
} from 'lucide-react';
import { SaverlySettings } from '../../types';
import { tr } from '../../utils/i18n';
import {
  isAppLockEnabled,
  isBiometricSupported,
  readLockStatus,
  verifyBiometricCredential,
} from '../../utils/appLock';

interface PengaturanPageProps {
  settings: SaverlySettings;
  onClose: () => void;
  onUpdateSettings: (updater: (prev: SaverlySettings) => SaverlySettings) => void;
  onOpenAppLock: () => void;
  onOpenSearchPesan: () => void;
  onOpenSorotKata: () => void;
  onOpenBuatSticker: () => void;
  onOpenStatistik: () => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => Promise<void>;
  onDeleteAllMessages: () => void;
  onDeleteAllSavedMedia: () => Promise<void>;
  onDeleteAllProfilePhotos: () => void;
  onShowToast: (msg: string) => void;
}

type SubSheet =
  | null
  | 'premium-info'
  | 'auto-sv-config'
  | 'keyword-notif'
  | 'backup-restore'
  | 'language'
  | 'delete-messages'
  | 'delete-media'
  | 'delete-profile';

interface ToggleProps {
  checked: boolean;
  onChange: () => void;
  label: string;
}

const SmoothToggle: React.FC<ToggleProps> = ({ checked, onChange, label }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    onClick={onChange}
    className={`relative w-11 h-6 rounded-full shrink-0 transition-colors duration-200 ${
      checked ? 'bg-white' : 'bg-[#2A2A2A]'
    }`}
  >
    <span
      className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full transition-transform duration-200 ${
        checked ? 'translate-x-5 bg-[#0A0A0A]' : 'translate-x-0 bg-[#888888]'
      }`}
    />
  </button>
);

export const PengaturanPage: React.FC<PengaturanPageProps> = ({
  settings,
  onClose,
  onUpdateSettings,
  onOpenAppLock,
  onOpenSearchPesan,
  onOpenSorotKata,
  onOpenBuatSticker,
  onOpenStatistik,
  onExportBackup,
  onImportBackup,
  onDeleteAllMessages,
  onDeleteAllSavedMedia,
  onDeleteAllProfilePhotos,
  onShowToast,
}) => {
  const [subSheet, setSubSheet] = useState<SubSheet>(null);
  const [deleteStep, setDeleteStep] = useState<1 | 2>(1);
  const [keywordInput, setKeywordInput] = useState('');
  const [svPrefix, setSvPrefix] = useState(settings.autoSavePrefix || 'Kontak');
  const [svTarget, setSvTarget] = useState<'all' | 'regular' | 'business'>(
    settings.autoSaveTarget || 'all'
  );
  const [bioCheckingDelete, setBioCheckingDelete] = useState(false);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);

  const handlePremiumToggle = (
    key:
      | 'premiumFastReply'
      | 'premiumNotifReminder'
      | 'premiumAnti24hStatus'
      | 'premiumDeletedNotif'
  ) => {
    if (!settings.isPremium) {
      setSubSheet('premium-info');
      return;
    }
    onUpdateSettings((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const openDeleteConfirm = (target: 'delete-messages' | 'delete-media' | 'delete-profile') => {
    setDeleteStep(1);
    setSubSheet(target);
  };

  const languageLabel = settings.language === 'en' ? 'ENGLISH' : 'INDONESIA';

  return (
    <div className="min-h-screen bg-[#0A0A0A] saverly-grid-bg text-white flex flex-col">
      {/* Hidden Backup Restore File Input */}
      <input
        ref={restoreInputRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          if (file) {
            await onImportBackup(file);
            setSubSheet(null);
          }
          e.target.value = '';
        }}
      />

      {/* Sticky Header: Tombol X kiri atas + judul "Pengaturan" bold putih 22px */}
      <header className="sticky top-0 z-30 bg-[#0A0A0A]/90 backdrop-blur-md border-b border-[#1A1A1A] px-4 py-3.5">
        <div className="max-w-3xl mx-auto flex items-center gap-3.5">
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Pengaturan"
            className="w-10 h-10 rounded-full bg-[#121212] border border-[#262626] hover:border-white/40 flex items-center justify-center text-white transition-colors shrink-0"
          >
            <X size={18} />
          </button>
          <h1 className="text-[22px] font-bold tracking-tight text-white">
            {tr(settings.language, 'settings_title')}
          </h1>
        </div>
      </header>

      <main className="flex-1 w-full max-w-3xl mx-auto px-4 pt-5 pb-14 space-y-6">
        {/* SECTION PENANGKAPAN */}
        <section className="space-y-2.5">
          <div className="text-[11px] font-mono text-[#888888] tracking-[0.2em] uppercase">
            PENANGKAPAN
          </div>

          <div className="space-y-2.5">
            <div className="bg-[#121212] border border-[#262626] rounded-[14px] p-[14px] flex items-center justify-between gap-3">
              <span className="text-sm font-medium text-white">Simpan pesan</span>
              <SmoothToggle
                label="Simpan pesan"
                checked={settings.saveMessages}
                onChange={() => {
                  onUpdateSettings((prev) => {
                    const next = !prev.saveMessages;
                    onShowToast(
                      next ? 'Simpan pesan diaktifkan.' : 'Simpan pesan dimatikan.'
                    );
                    return { ...prev, saveMessages: next };
                  });
                }}
              />
            </div>

            <div className="bg-[#121212] border border-[#262626] rounded-[14px] p-[14px] flex items-center justify-between gap-3">
              <span className="text-sm font-medium text-white">
                Simpan foto, video, stiker, audio
              </span>
              <SmoothToggle
                label="Simpan foto, video, stiker, audio"
                checked={settings.saveMedia}
                onChange={() => {
                  onUpdateSettings((prev) => {
                    const next = !prev.saveMedia;
                    onShowToast(
                      next
                        ? 'Simpan media diaktifkan.'
                        : 'Simpan media dimatikan.'
                    );
                    return { ...prev, saveMedia: next };
                  });
                }}
              />
            </div>

            <div className="bg-[#121212] border border-[#262626] rounded-[14px] p-[14px] flex items-center justify-between gap-3">
              <span className="text-sm font-medium text-white">Simpan foto profil</span>
              <SmoothToggle
                label="Simpan foto profil"
                checked={settings.saveProfilePhotos}
                onChange={() => {
                  onUpdateSettings((prev) => ({
                    ...prev,
                    saveProfilePhotos: !prev.saveProfilePhotos,
                  }));
                }}
              />
            </div>

            <div className="bg-[#121212] border border-[#262626] rounded-[14px] p-[14px] flex items-center justify-between gap-3">
              <span className="text-sm font-medium text-white">Simpan pesan grup</span>
              <SmoothToggle
                label="Simpan pesan grup"
                checked={settings.saveGroupMessages}
                onChange={() => {
                  onUpdateSettings((prev) => ({
                    ...prev,
                    saveGroupMessages: !prev.saveGroupMessages,
                  }));
                }}
              />
            </div>
          </div>
        </section>

        {/* SECTION FITUR PREMIUM */}
        <section className="space-y-2.5">
          <div className="text-[11px] font-mono text-[#888888] tracking-[0.2em] uppercase">
            FITUR PREMIUM
          </div>

          <div className="space-y-2.5">
            {(
              [
                { key: 'premiumFastReply', label: 'Fast Respon Pesan' },
                { key: 'premiumNotifReminder', label: 'Pengingat Notifikasi' },
                { key: 'premiumAnti24hStatus', label: 'Status Anti 24 Jam' },
                { key: 'premiumDeletedNotif', label: 'Notifikasi pesan dihapus' },
              ] as const
            ).map((item) => (
              <div
                key={item.key}
                className="bg-[#121212] border border-[#262626] rounded-[14px] p-[14px] flex items-center justify-between gap-3"
              >
                <span className="flex items-center gap-2 text-sm font-medium text-white min-w-0">
                  <span className="truncate">{item.label}</span>
                  <Lock size={13} className="text-[#888888] shrink-0" />
                </span>
                <SmoothToggle
                  label={item.label}
                  checked={settings.isPremium && settings[item.key]}
                  onChange={() => handlePremiumToggle(item.key)}
                />
              </div>
            ))}
          </div>
        </section>

        {/* SECTION TOMBOL BESAR */}
        <section className="space-y-2.5">
          {/* KUNCI APLIKASI */}
          <button
            type="button"
            onClick={onOpenAppLock}
            className="w-full bg-[#121212] border border-[#262626] hover:border-white/40 rounded-[14px] p-[14px] flex items-center gap-3 text-left transition-colors"
          >
            <Lock size={18} className="text-white shrink-0" />
            <span className="text-sm font-bold tracking-wide text-white uppercase">
              KUNCI APLIKASI (PIN / SIDIK JARI)
            </span>
          </button>

          {/* CARI DI SEMUA PESAN */}
          <button
            type="button"
            onClick={onOpenSearchPesan}
            className="w-full bg-[#121212] border border-[#262626] hover:border-white/40 rounded-[14px] p-[14px] flex items-center gap-3 text-left transition-colors"
          >
            <Search size={18} className="text-white shrink-0" />
            <span className="text-sm font-bold tracking-wide text-white uppercase">
              CARI DI SEMUA PESAN
            </span>
          </button>

          {/* OTOMATIS SV - Card khusus */}
          <div className="bg-[#121212] border border-[#262626] rounded-[14px] p-[14px] space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Zap size={18} className="text-white shrink-0" />
                <div>
                  <div className="text-sm font-bold text-white">Otomatis SV</div>
                  <div
                    className={`text-xs font-mono mt-0.5 ${
                      settings.autoSaveEnabled ? 'text-white' : 'text-[#888888]'
                    }`}
                  >
                    {settings.autoSaveEnabled ? 'Berjalan' : 'Berhenti'}
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  onUpdateSettings((prev) => {
                    const next = !prev.autoSaveEnabled;
                    onShowToast(
                      next ? 'Otomatis SV berjalan.' : 'Otomatis SV dihentikan.'
                    );
                    return { ...prev, autoSaveEnabled: next };
                  });
                }}
                className="h-10 rounded-xl bg-white hover:bg-neutral-200 text-black font-bold text-xs tracking-wider uppercase flex items-center justify-center gap-1.5 transition-colors"
              >
                {settings.autoSaveEnabled ? (
                  <>
                    <Square size={12} fill="currentColor" />
                    <span>BERHENTI</span>
                  </>
                ) : (
                  <>
                    <Play size={12} fill="currentColor" />
                    <span>MULAI</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setSvPrefix(settings.autoSavePrefix || 'Kontak');
                  setSvTarget(settings.autoSaveTarget || 'all');
                  setSubSheet('auto-sv-config');
                }}
                className="h-10 rounded-xl bg-transparent border border-[#333333] hover:border-white/50 text-white font-bold text-xs tracking-wider uppercase transition-colors"
              >
                ATUR
              </button>
            </div>
          </div>

          {/* SOROT KATA */}
          <button
            type="button"
            onClick={onOpenSorotKata}
            className="w-full bg-[#121212] border border-[#262626] hover:border-white/40 rounded-[14px] p-[14px] flex items-center gap-3 text-left transition-colors"
          >
            <Highlighter size={18} className="text-white shrink-0" />
            <span className="text-sm font-bold tracking-wide text-white uppercase">
              SOROT KATA
            </span>
          </button>

          {/* BUAT STICKER */}
          <button
            type="button"
            onClick={onOpenBuatSticker}
            className="w-full bg-[#121212] border border-[#262626] hover:border-white/40 rounded-[14px] p-[14px] flex items-center gap-3 text-left transition-colors"
          >
            <Star size={18} className="text-white shrink-0" />
            <span className="text-sm font-bold tracking-wide text-white uppercase">
              BUAT STICKER
            </span>
          </button>
        </section>

        {/* SECTION FITUR BARU */}
        <section className="space-y-2.5">
          <div className="text-[11px] font-mono text-[#888888] tracking-[0.2em] uppercase">
            FITUR BARU
          </div>

          {/* STATISTIK - PUTIH SOLID */}
          <button
            type="button"
            onClick={onOpenStatistik}
            className="w-full bg-white hover:bg-neutral-200 rounded-[14px] p-[14px] flex items-center gap-3 text-left transition-colors"
          >
            <BarChart3 size={18} className="text-black shrink-0" />
            <span className="text-sm font-bold tracking-wide text-black uppercase">
              STATISTIK
            </span>
          </button>

          {/* NOTIFIKASI KATA KUNCI */}
          <button
            type="button"
            onClick={() => setSubSheet('keyword-notif')}
            className="w-full bg-[#121212] border border-[#262626] hover:border-white/40 rounded-[14px] p-[14px] flex items-center gap-3 text-left transition-colors"
          >
            <BellRing size={18} className="text-white shrink-0" />
            <span className="text-sm font-bold tracking-wide text-white uppercase">
              NOTIFIKASI KATA KUNCI
            </span>
          </button>

          {/* CADANGKAN DAN PULIHKAN */}
          <button
            type="button"
            onClick={() => setSubSheet('backup-restore')}
            className="w-full bg-[#121212] border border-[#262626] hover:border-white/40 rounded-[14px] p-[14px] flex items-center gap-3 text-left transition-colors"
          >
            <DatabaseBackup size={18} className="text-white shrink-0" />
            <span className="text-sm font-bold tracking-wide text-white uppercase">
              CADANGKAN DAN PULIHKAN
            </span>
          </button>

          {/* BAHASA */}
          <button
            type="button"
            onClick={() => setSubSheet('language')}
            className="w-full bg-[#121212] border border-[#262626] hover:border-white/40 rounded-[14px] p-[14px] flex items-center gap-3 text-left transition-colors"
          >
            <Globe size={18} className="text-white shrink-0" />
            <span className="text-sm font-bold tracking-wide text-white uppercase">
              BAHASA: {languageLabel}
            </span>
          </button>
        </section>

        {/* SECTION APLIKASI */}
        <section className="space-y-2.5">
          <div className="text-[11px] font-mono text-[#888888] tracking-[0.2em] uppercase">
            APLIKASI
          </div>

          <div className="bg-[#121212] border border-[#262626] rounded-[14px] p-[14px] space-y-3">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-medium text-white">
                Hapus pesan lama otomatis
              </span>
              <SmoothToggle
                label="Hapus pesan lama otomatis"
                checked={settings.autoDeleteOld}
                onChange={() => {
                  onUpdateSettings((prev) => ({
                    ...prev,
                    autoDeleteOld: !prev.autoDeleteOld,
                  }));
                }}
              />
            </div>

            {settings.autoDeleteOld && (
              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#222222]">
                {([30, 90] as const).map((days) => {
                  const active = settings.autoDeleteDays === days;
                  return (
                    <button
                      key={days}
                      type="button"
                      onClick={() => {
                        onUpdateSettings((prev) => ({
                          ...prev,
                          autoDeleteDays: days,
                        }));
                        onShowToast(`Pesan lebih dari ${days} hari akan dihapus otomatis.`);
                      }}
                      className={`h-9 rounded-xl text-xs font-mono font-bold border transition-colors ${
                        active
                          ? 'bg-white text-black border-white'
                          : 'bg-[#0A0A0A] text-[#888888] border-[#262626] hover:text-white'
                      }`}
                    >
                      {days} hari
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="bg-[#121212] border border-[#262626] rounded-[14px] p-[14px] flex items-center justify-between gap-3">
            <span className="text-sm font-medium text-white">Akses folder media</span>
            <SmoothToggle
              label="Akses folder media"
              checked={settings.mediaFolderAccess}
              onChange={() => {
                onUpdateSettings((prev) => {
                  const next = !prev.mediaFolderAccess;
                  onShowToast(
                    next
                      ? 'Akses folder media diaktifkan.'
                      : 'Akses folder media dinonaktifkan.'
                  );
                  return { ...prev, mediaFolderAccess: next };
                });
              }}
            />
          </div>
        </section>

        {/* SECTION HAPUS DATA */}
        <section className="space-y-2.5">
          <div className="text-[11px] font-mono text-[#888888] tracking-[0.2em] uppercase">
            HAPUS DATA
          </div>

          <button
            type="button"
            onClick={() => openDeleteConfirm('delete-messages')}
            className="w-full bg-[#121212] border border-[#EF4444]/35 hover:border-[#EF4444]/70 rounded-[14px] p-[14px] text-center text-xs font-mono font-bold tracking-wider text-[#F87171] uppercase transition-colors"
          >
            HAPUS SEMUA PESAN
          </button>

          <button
            type="button"
            onClick={() => openDeleteConfirm('delete-media')}
            className="w-full bg-[#121212] border border-[#EF4444]/35 hover:border-[#EF4444]/70 rounded-[14px] p-[14px] text-center text-xs font-mono font-bold tracking-wider text-[#F87171] uppercase transition-colors"
          >
            HAPUS SEMUA MEDIA TERSIMPAN
          </button>

          <button
            type="button"
            onClick={() => openDeleteConfirm('delete-profile')}
            className="w-full bg-[#121212] border border-[#EF4444]/35 hover:border-[#EF4444]/70 rounded-[14px] p-[14px] text-center text-xs font-mono font-bold tracking-wider text-[#F87171] uppercase transition-colors"
          >
            HAPUS SEMUA FOTO PROFIL
          </button>
        </section>
      </main>

      {/* SUB-SHEETS / BOTTOM SHEETS */}
      {subSheet && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setSubSheet(null)}
        >
          <div
            className="w-full sm:max-w-md bg-[#121212] border border-[#262626] rounded-t-3xl sm:rounded-2xl p-5 space-y-4 max-h-[85vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* 1. Bottom Sheet: Fitur Premium */}
            {subSheet === 'premium-info' && (
              <>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <Lock size={18} className="text-white" />
                    <h2 className="text-base font-bold text-white">Fitur Premium</h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSubSheet(null)}
                    className="w-8 h-8 rounded-full bg-[#1A1A1A] flex items-center justify-center text-white"
                  >
                    <X size={15} />
                  </button>
                </div>
                <p className="text-sm text-[#A3A3A3] leading-relaxed">
                  Fitur Premium - Hubungi Support untuk aktivasi
                </p>
                <button
                  type="button"
                  onClick={() => setSubSheet(null)}
                  className="w-full h-11 rounded-xl bg-white text-black font-bold text-xs uppercase tracking-wider"
                >
                  Mengerti
                </button>
              </>
            )}

            {/* 2. Bottom Sheet: Atur Otomatis SV */}
            {subSheet === 'auto-sv-config' && (
              <>
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-white">Atur Otomatis SV</h2>
                  <button
                    type="button"
                    onClick={() => setSubSheet(null)}
                    className="w-8 h-8 rounded-full bg-[#1A1A1A] flex items-center justify-center text-white"
                  >
                    <X size={15} />
                  </button>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-[11px] font-mono text-[#888888] uppercase mb-1.5">
                      Awalan Nama Simpanan
                    </label>
                    <input
                      type="text"
                      value={svPrefix}
                      onChange={(e) => setSvPrefix(e.target.value)}
                      placeholder="Contoh: Pelanggan"
                      className="w-full h-10 px-3 rounded-xl bg-[#0A0A0A] border border-[#262626] text-sm text-white focus:outline-none focus:border-white"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-mono text-[#888888] uppercase mb-1.5">
                      Sumber WhatsApp
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { id: 'all', label: 'Semua' },
                          { id: 'regular', label: 'Biasa' },
                          { id: 'business', label: 'Business' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setSvTarget(opt.id)}
                          className={`h-9 rounded-xl text-xs font-semibold border transition-colors ${
                            svTarget === opt.id
                              ? 'bg-white text-black border-white'
                              : 'bg-[#0A0A0A] text-[#888888] border-[#262626]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onUpdateSettings((prev) => ({
                      ...prev,
                      autoSavePrefix: svPrefix.trim() || 'Kontak',
                      autoSaveTarget: svTarget,
                    }));
                    onShowToast('Pengaturan Otomatis SV disimpan.');
                    setSubSheet(null);
                  }}
                  className="w-full h-11 rounded-xl bg-white text-black font-bold text-xs uppercase tracking-wider"
                >
                  Simpan Pengaturan
                </button>
              </>
            )}

            {/* 3. Bottom Sheet: Notifikasi Kata Kunci */}
            {subSheet === 'keyword-notif' && (
              <>
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-white">
                    Notifikasi Kata Kunci
                  </h2>
                  <button
                    type="button"
                    onClick={() => setSubSheet(null)}
                    className="w-8 h-8 rounded-full bg-[#1A1A1A] flex items-center justify-center text-white"
                  >
                    <X size={15} />
                  </button>
                </div>

                <p className="text-xs text-[#888888] leading-relaxed">
                  Jika pesan baru mengandung kata kunci di bawah, SAVERLY akan memicu peringatan notifikasi browser.
                </p>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const word = keywordInput.trim();
                    if (!word) return;
                    onUpdateSettings((prev) => {
                      if (
                        prev.keywordNotifications.some(
                          (k) => k.toLowerCase() === word.toLowerCase()
                        )
                      ) {
                        return prev;
                      }
                      return {
                        ...prev,
                        keywordNotifications: [...prev.keywordNotifications, word],
                      };
                    });
                    setKeywordInput('');
                    onShowToast(`Kata kunci "${word}" ditambahkan.`);
                  }}
                  className="flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={keywordInput}
                    onChange={(e) => setKeywordInput(e.target.value)}
                    placeholder="Tambah kata kunci..."
                    className="flex-1 h-10 px-3 rounded-xl bg-[#0A0A0A] border border-[#262626] text-sm text-white placeholder:text-[#666666] focus:outline-none focus:border-white"
                  />
                  <button
                    type="submit"
                    className="h-10 px-3.5 rounded-xl bg-white text-black font-bold text-xs flex items-center gap-1"
                  >
                    <Plus size={14} />
                    <span>Tambah</span>
                  </button>
                </form>

                {settings.keywordNotifications.length === 0 ? (
                  <div className="py-5 text-center text-xs text-[#888888] border border-dashed border-[#262626] rounded-xl">
                    Belum ada kata kunci notifikasi.
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {settings.keywordNotifications.map((kw) => (
                      <span
                        key={kw}
                        className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#0A0A0A] border border-[#262626] text-xs font-mono text-white"
                      >
                        <span>{kw}</span>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateSettings((prev) => ({
                              ...prev,
                              keywordNotifications: prev.keywordNotifications.filter(
                                (w) => w !== kw
                              ),
                            }))
                          }
                          className="text-[#888888] hover:text-white"
                        >
                          <X size={12} />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </>
            )}

            {/* 4. Bottom Sheet: Cadangkan dan Pulihkan */}
            {subSheet === 'backup-restore' && (
              <>
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-white">
                    Cadangkan &amp; Pulihkan
                  </h2>
                  <button
                    type="button"
                    onClick={() => setSubSheet(null)}
                    className="w-8 h-8 rounded-full bg-[#1A1A1A] flex items-center justify-center text-white"
                  >
                    <X size={15} />
                  </button>
                </div>

                <p className="text-xs text-[#888888] leading-relaxed">
                  Ekspor seluruh pesan, log aktivitas, dan pengaturan SAVERLY ke file JSON, atau pulihkan dari file cadangan sebelumnya.
                </p>

                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      onExportBackup();
                      setSubSheet(null);
                    }}
                    className="w-full h-11 rounded-xl bg-white text-black font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2"
                  >
                    <Download size={15} />
                    <span>Cadangkan (Export JSON)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => restoreInputRef.current?.click()}
                    className="w-full h-11 rounded-xl bg-[#0A0A0A] border border-[#262626] hover:border-white/50 text-white font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2"
                  >
                    <Upload size={15} />
                    <span>Pulihkan (Import JSON)</span>
                  </button>
                </div>
              </>
            )}

            {/* 5. Bottom Sheet: Bahasa */}
            {subSheet === 'language' && (
              <>
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-white">Pilih Bahasa</h2>
                  <button
                    type="button"
                    onClick={() => setSubSheet(null)}
                    className="w-8 h-8 rounded-full bg-[#1A1A1A] flex items-center justify-center text-white"
                  >
                    <X size={15} />
                  </button>
                </div>

                <div className="space-y-2">
                  {(
                    [
                      { code: 'id', name: 'Indonesia' },
                      { code: 'en', name: 'English' },
                    ] as const
                  ).map((lang) => {
                    const active = settings.language === lang.code;
                    return (
                      <button
                        key={lang.code}
                        type="button"
                        onClick={() => {
                          onUpdateSettings((prev) => ({
                            ...prev,
                            language: lang.code,
                          }));
                          onShowToast(`Bahasa diatur ke ${lang.name}.`);
                          setSubSheet(null);
                        }}
                        className={`w-full rounded-xl p-3.5 border flex items-center justify-between text-left ${
                          active
                            ? 'bg-[#1A1A1A] border-white text-white'
                            : 'bg-[#0A0A0A] border-[#262626] text-[#888888] hover:text-white'
                        }`}
                      >
                        <span className="text-sm font-semibold">{lang.name}</span>
                        {active && <Check size={16} className="text-white" />}
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {/* 6. 2-Step Confirmation Dialogs for HAPUS DATA */}
            {(subSheet === 'delete-messages' ||
              subSheet === 'delete-media' ||
              subSheet === 'delete-profile') && (
              <>
                <div className="flex items-center gap-3">
                  <span className="w-10 h-10 rounded-xl bg-[#1A1A1A] border border-[#EF4444]/40 flex items-center justify-center text-[#F87171] shrink-0">
                    <ShieldAlert size={20} />
                  </span>
                  <div>
                    <div className="text-[11px] font-mono text-[#F87171] uppercase">
                      KONFIRMASI {deleteStep} / 2
                    </div>
                    <h2 className="text-base font-bold text-white">
                      {subSheet === 'delete-messages'
                        ? 'Hapus Semua Pesan'
                        : subSheet === 'delete-media'
                        ? 'Hapus Semua Media Tersimpan'
                        : 'Hapus Semua Foto Profil'}
                    </h2>
                  </div>
                </div>

                <p className="text-xs text-[#D4D4D4] leading-relaxed">
                  {deleteStep === 1
                    ? subSheet === 'delete-messages'
                      ? 'Yakin hapus semua pesan? Tidak bisa dikembalikan.'
                      : subSheet === 'delete-media'
                      ? 'Yakin hapus semua media & stiker tersimpan di IndexedDB? Tidak bisa dikembalikan.'
                      : 'Yakin hapus semua foto profil tersimpan? Tidak bisa dikembalikan.'
                    : 'Konfirmasi terakhir: Tekan HAPUS PERMANEN untuk melanjutkan penghapusan.'}
                </p>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={bioCheckingDelete}
                    onClick={() => setSubSheet(null)}
                    className="h-11 rounded-xl bg-[#0A0A0A] border border-[#262626] text-xs font-semibold text-white"
                  >
                    Batal
                  </button>
                  {deleteStep === 1 ? (
                    <button
                      type="button"
                      onClick={() => setDeleteStep(2)}
                      className="h-11 rounded-xl bg-[#EF4444] text-white font-bold text-xs uppercase tracking-wider"
                    >
                      Lanjutkan
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={bioCheckingDelete}
                      onClick={async () => {
                        const lockActiveWithBio =
                          isAppLockEnabled() &&
                          readLockStatus().hasBiometric &&
                          (await isBiometricSupported());
                        if (lockActiveWithBio) {
                          setBioCheckingDelete(true);
                          try {
                            const bio = await verifyBiometricCredential();
                            if (!bio.ok) {
                              onShowToast(
                                bio.message ||
                                  'Verifikasi sidik jari gagal atau dibatalkan.'
                              );
                              return;
                            }
                          } finally {
                            setBioCheckingDelete(false);
                          }
                        }

                        if (subSheet === 'delete-messages') {
                          onDeleteAllMessages();
                        } else if (subSheet === 'delete-media') {
                          await onDeleteAllSavedMedia();
                        } else {
                          onDeleteAllProfilePhotos();
                        }
                        setSubSheet(null);
                      }}
                      className="h-11 rounded-xl bg-[#EF4444] disabled:opacity-50 text-white font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-1.5"
                    >
                      {isAppLockEnabled() && readLockStatus().hasBiometric && (
                        <Fingerprint size={14} />
                      )}
                      <span>
                        {bioCheckingDelete ? 'Memindai...' : 'Hapus Permanen'}
                      </span>
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
