import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Eye,
  FolderOpen,
  Image as ImageIcon,
  RefreshCw,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import {
  AutoSavedStatusRecord,
  AutoSvFolderMode,
  AutoSvMediaType,
  AutoSvQuality,
  SaverlySettingsState,
} from '../types/saverly';
import {
  deleteNativeAutoSavedStatus,
  fetchNativeAutoSavedStatuses,
  isNativeAndroid,
  requestNativeAutoSvCustomFolder,
  runNativeAutoSvNow,
} from '../services/nativeBridge';

interface AutoSvDetailPageProps {
  settings: SaverlySettingsState;
  savedStatuses: AutoSavedStatusRecord[];
  onBack: () => void;
  onUpdateSettings: (
    updater: (prev: SaverlySettingsState) => SaverlySettingsState
  ) => void;
  onSyncSavedStatuses: (items: AutoSavedStatusRecord[]) => void;
  onRunAutoSvWeb: () => Promise<number>;
  onDeleteSavedStatus: (id: string) => Promise<void>;
  onShowToast: (msg: string) => void;
}

function formatDateTime(ms: number): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ms));
  } catch {
    return '';
  }
}

function formatSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '-';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const AutoSvDetailPage: React.FC<AutoSvDetailPageProps> = ({
  settings,
  savedStatuses,
  onBack,
  onUpdateSettings,
  onSyncSavedStatuses,
  onRunAutoSvWeb,
  onDeleteSavedStatus,
  onShowToast,
}) => {
  const [scanning, setScanning] = useState(false);
  const [previewItem, setPreviewItem] = useState<AutoSavedStatusRecord | null>(null);
  const webDirInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isNativeAndroid()) return;
    void fetchNativeAutoSavedStatuses().then((items) => {
      if (items) onSyncSavedStatuses(items);
    });
  }, [onSyncSavedStatuses]);

  const handleChooseCustomFolder = async () => {
    if (isNativeAndroid()) {
      const res = await requestNativeAutoSvCustomFolder();
      if (res?.granted) {
        onUpdateSettings((prev) => ({
          ...prev,
          autoSvFolderMode: 'CUSTOM',
          autoSvCustomFolderLabel: res.folderLabel || 'Folder Pilihan',
        }));
        onShowToast(`Folder simpan diubah ke: ${res.folderLabel || 'Folder Pilihan'}`);
      } else {
        onShowToast('Pemilihan folder dibatalkan.');
      }
      return;
    }
    webDirInputRef.current?.click();
  };

  const handleRunScanNow = async () => {
    setScanning(true);
    try {
      if (isNativeAndroid()) {
        const res = await runNativeAutoSvNow();
        if (res) {
          onSyncSavedStatuses(res.items);
          onShowToast(
            res.savedCount > 0
              ? `Auto SV menyimpan ${res.savedCount} status baru.`
              : 'Semua status yang dilihat sudah tersimpan.'
          );
        }
      } else {
        const count = await onRunAutoSvWeb();
        onShowToast(
          count > 0
            ? `Auto SV menyimpan ${count} status baru.`
            : 'Tidak ada status baru yang perlu disimpan saat ini.'
        );
      }
    } finally {
      setScanning(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#0A0A0A] text-white">
      <input
        ref={webDirInputRef}
        type="file"
        webkitdirectory=""
        onChange={(e) => {
          const files = e.target.files;
          const firstRel = files?.[0]?.webkitRelativePath || '';
          const folderName = firstRel.split('/')[0] || 'Folder Pilihan';
          onUpdateSettings((prev) => ({
            ...prev,
            autoSvFolderMode: 'CUSTOM',
            autoSvCustomFolderLabel: folderName,
          }));
          onShowToast(`Folder simpan diatur ke: ${folderName}`);
          e.target.value = '';
        }}
        className="hidden"
      />

      <div className="max-w-3xl mx-auto px-4 py-4 space-y-5 pb-10">
        {/* Top Bar */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              aria-label="Kembali"
              className="w-10 h-10 rounded-full bg-[#121212] border border-[#262626] flex items-center justify-center text-white hover:bg-[#181818] cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-[18px] h-[18px]" />
            </button>
            <div className="min-w-0">
              <h1 className="text-lg font-bold text-white truncate">
                Auto SV (Auto View &amp; Save)
              </h1>
              <p className="text-[11px] font-mono text-[#888888]">
                {settings.autoStatusViewEnabled ? 'STATUS: AKTIF' : 'STATUS: NONAKTIF'}
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={settings.autoStatusViewEnabled}
            onClick={() =>
              onUpdateSettings((prev) => ({
                ...prev,
                autoStatusViewEnabled: !prev.autoStatusViewEnabled,
              }))
            }
            className={`w-12 h-7 rounded-full p-1 transition-colors cursor-pointer shrink-0 border ${
              settings.autoStatusViewEnabled
                ? 'bg-white border-white'
                : 'bg-[#0A0A0A] border-[#262626]'
            }`}
          >
            <span
              className={`block w-5 h-5 rounded-full transition-transform ${
                settings.autoStatusViewEnabled
                  ? 'translate-x-5 bg-black'
                  : 'translate-x-0 bg-[#888888]'
              }`}
            />
          </button>
        </div>

        {/* Penjelasan singkat */}
        <div className="rounded-[14px] bg-[#121212] border border-[#262626] p-3.5 flex items-start gap-3">
          <Eye className="w-4 h-4 text-[#FF6B00] shrink-0 mt-0.5" />
          <p className="text-xs text-[#CCCCCC] leading-relaxed">
            Auto SV akan otomatis menyimpan status WhatsApp yang dilihat tanpa memberi tahu pembuat status.
          </p>
        </div>

        {/* Jenis Media yang Disimpan */}
        <section className="space-y-2">
          <h2 className="text-[11px] font-mono text-[#888888] tracking-[0.18em]">
            JENIS YANG DISIMPAN
          </h2>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                ['PHOTO', 'Foto saja'],
                ['VIDEO', 'Video saja'],
                ['BOTH', 'Foto & Video'],
              ] as [AutoSvMediaType, string][]
            ).map(([val, label]) => {
              const active = settings.autoSvMediaType === val;
              return (
                <button
                  key={val}
                  type="button"
                  onClick={() =>
                    onUpdateSettings((prev) => ({ ...prev, autoSvMediaType: val }))
                  }
                  className={`h-11 px-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-white text-black border-white font-bold'
                      : 'bg-[#121212] text-[#CCCCCC] border-[#262626] hover:border-[#444444]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </section>

        {/* Folder Simpan */}
        <section className="space-y-2">
          <h2 className="text-[11px] font-mono text-[#888888] tracking-[0.18em]">
            FOLDER SIMPAN
          </h2>
          <div className="rounded-[14px] bg-[#121212] border border-[#262626] p-3 space-y-2.5">
            {(
              [
                [
                  'DEFAULT',
                  'Folder SAVERLY default',
                  'Pictures/Saverly/AutoSV & Movies/Saverly/AutoSV',
                ],
                [
                  'CUSTOM',
                  'Pilih folder sendiri',
                  settings.autoSvCustomFolderLabel
                    ? `Folder terpilih: ${settings.autoSvCustomFolderLabel}`
                    : 'Ketuk Pilih Folder untuk menentukan lokasi penyimpanan',
                ],
              ] as [AutoSvFolderMode, string, string][]
            ).map(([mode, title, desc]) => {
              const active = settings.autoSvFolderMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => {
                    if (mode === 'DEFAULT') {
                      onUpdateSettings((prev) => ({
                        ...prev,
                        autoSvFolderMode: 'DEFAULT',
                      }));
                    } else {
                      void handleChooseCustomFolder();
                    }
                  }}
                  className={`w-full text-left rounded-xl border p-3 flex items-center justify-between gap-3 cursor-pointer ${
                    active
                      ? 'bg-[#0A0A0A] border-white'
                      : 'bg-[#0A0A0A]/50 border-[#262626] hover:border-[#444444]'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-[13px] font-bold text-white">{title}</p>
                    <p className="text-[11px] text-[#888888] truncate">{desc}</p>
                  </div>
                  <div className="shrink-0">
                    {mode === 'CUSTOM' ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#1A1A1A] border border-[#333333] text-[11px] font-semibold text-white">
                        <FolderOpen className="w-3.5 h-3.5" />
                        Pilih Folder
                      </span>
                    ) : active ? (
                      <Check className="w-4 h-4 text-white" />
                    ) : null}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Kualitas Simpan */}
        <section className="space-y-2">
          <h2 className="text-[11px] font-mono text-[#888888] tracking-[0.18em]">
            KUALITAS SIMPAN
          </h2>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                ['ORIGINAL', 'Kualitas asli', 'Ukuran file 100% penuh'],
                ['COMPRESSED', 'Hemat penyimpanan', 'Kompresi foto otomatis'],
              ] as [AutoSvQuality, string, string][]
            ).map(([val, title, sub]) => {
              const active = settings.autoSvQuality === val;
              return (
                <button
                  key={val}
                  type="button"
                  onClick={() =>
                    onUpdateSettings((prev) => ({ ...prev, autoSvQuality: val }))
                  }
                  className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-white text-black border-white'
                      : 'bg-[#121212] text-white border-[#262626] hover:border-[#444444]'
                  }`}
                >
                  <p className="text-xs font-bold">{title}</p>
                  <p
                    className={`text-[10px] mt-0.5 ${
                      active ? 'text-neutral-700' : 'text-[#888888]'
                    }`}
                  >
                    {sub}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        {/* Manual trigger button */}
        <button
          type="button"
          disabled={scanning || !settings.autoStatusViewEnabled}
          onClick={() => void handleRunScanNow()}
          className="w-full h-11 rounded-xl bg-white text-black font-bold text-xs flex items-center justify-center gap-2 hover:bg-neutral-200 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
        >
          <RefreshCw className={`w-4 h-4 ${scanning ? 'animate-spin' : ''}`} />
          <span>
            {scanning
              ? 'Menyimpan Status...'
              : settings.autoStatusViewEnabled
                ? 'Scan & Simpan Status Sekarang'
                : 'Aktifkan Auto SV Terlebih Dahulu'}
          </span>
        </button>

        {/* Daftar Status Tersimpan Otomatis */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-[11px] font-mono text-[#888888] tracking-[0.18em]">
              STATUS TERSIMPAN OTOMATIS ({savedStatuses.length})
            </h2>
          </div>

          {savedStatuses.length === 0 ? (
            <div className="rounded-[14px] bg-[#121212] border border-[#262626] p-6 text-center space-y-1">
              <p className="text-sm font-semibold text-white">
                Belum ada status tersimpan otomatis
              </p>
              <p className="text-xs text-[#888888]">
                Saat Auto SV aktif dan Anda melihat status WhatsApp, file akan otomatis tersimpan di sini.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {savedStatuses.map((item) => (
                <div
                  key={item.id}
                  className="rounded-[14px] bg-[#121212] border border-[#262626] p-3 flex items-center gap-3"
                >
                  <div className="w-12 h-12 rounded-xl bg-[#0A0A0A] border border-[#262626] overflow-hidden flex items-center justify-center shrink-0">
                    {item.isVideo ? (
                      <Video className="w-5 h-5 text-[#FF6B00]" />
                    ) : item.dataUrl ? (
                      <img
                        src={item.dataUrl}
                        alt={item.fileName}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <ImageIcon className="w-5 h-5 text-[#888888]" />
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <p className="text-[13px] font-bold text-white truncate">
                      {item.creatorName || 'Kontak WhatsApp'}
                    </p>
                    <p className="text-[11px] text-[#AAAAAA] truncate">
                      {item.fileName}
                    </p>
                    <p className="text-[10px] font-mono text-[#888888] mt-0.5">
                      {formatDateTime(item.savedAtMs)} · {item.isVideo ? 'Video' : 'Foto'} ·{' '}
                      {item.quality === 'COMPRESSED' ? 'Hemat' : 'Asli'} ({formatSize(item.sizeBytes)})
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setPreviewItem(item)}
                      className="h-9 px-3 rounded-lg bg-[#0A0A0A] border border-[#262626] text-[11px] font-semibold text-white hover:bg-[#1D1D1D] cursor-pointer"
                    >
                      Lihat
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        if (isNativeAndroid()) {
                          await deleteNativeAutoSavedStatus(item.id);
                        }
                        await onDeleteSavedStatus(item.id);
                        onShowToast('Status tersimpan dihapus.');
                      }}
                      aria-label="Hapus status"
                      className="w-9 h-9 rounded-lg bg-[#0A0A0A] border border-[#EF4444]/40 text-[#EF4444] hover:bg-[#EF4444]/10 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Preview Modal */}
      {previewItem && (
        <div className="fixed inset-0 z-50 bg-black/95 flex flex-col">
          <div className="flex items-center justify-between px-4 py-3 border-b border-[#262626]">
            <div className="min-w-0">
              <p className="text-sm font-bold text-white truncate">
                {previewItem.creatorName}
              </p>
              <p className="text-[11px] font-mono text-[#888888] truncate">
                {previewItem.fileName} · {formatDateTime(previewItem.savedAtMs)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPreviewItem(null)}
              className="w-10 h-10 rounded-full bg-[#121212] border border-[#262626] flex items-center justify-center text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="flex-1 flex items-center justify-center p-4 overflow-hidden">
            {previewItem.isVideo ? (
              <video
                src={previewItem.dataUrl}
                controls
                autoPlay
                className="max-w-full max-h-full rounded-xl bg-black"
              />
            ) : (
              <img
                src={previewItem.dataUrl}
                alt={previewItem.fileName}
                className="max-w-full max-h-full object-contain rounded-xl"
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
};
