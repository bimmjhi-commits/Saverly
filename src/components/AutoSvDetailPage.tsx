import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Eye,
  Image as ImageIcon,
  Play,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import {
  AutoSavedStatusRecord,
  AutoSvMediaType,
  AutoSvTargetMode,
  LocalMediaItem,
  SaverlySettingsState,
} from '../types/saverly';
import {
  deleteNativeAutoSavedStatus,
  fetchNativeAutoSavedStatuses,
  isNativeAndroid,
  openNativeVideoPlayer,
  runNativeAutoSvNow,
} from '../services/nativeBridge';
import { VideoThumbnail } from './VideoThumbnail';
import { VideoPlayerModal } from './VideoPlayerModal';
import { ZoomableImage } from './ZoomableImage';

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

function isSameLocalDay(ms: number, nowMs: number): boolean {
  const d1 = new Date(ms);
  const d2 = new Date(nowMs);
  return (
    d1.getFullYear() === d2.getFullYear() &&
    d1.getMonth() === d2.getMonth() &&
    d1.getDate() === d2.getDate()
  );
}

function toLocalMediaItem(record: AutoSavedStatusRecord): LocalMediaItem {
  return {
    id: record.id,
    name: record.fileName,
    dataUrl: record.dataUrl,
    filePath: record.savedPath,
    thumbnailUrl: record.thumbnailUrl,
    mimeType: record.mimeType || (record.isVideo ? 'video/mp4' : 'image/jpeg'),
    isVideo: record.isVideo,
    isStatus: true,
    category: record.isVideo ? 'VIDEO' : 'PHOTO',
    sizeBytes: record.sizeBytes,
    lastModifiedMs: record.savedAtMs,
  };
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
  const [previewPhoto, setPreviewPhoto] = useState<AutoSavedStatusRecord | null>(null);
  const [previewVideo, setPreviewVideo] = useState<LocalMediaItem | null>(null);

  useEffect(() => {
    if (!isNativeAndroid()) return;
    void fetchNativeAutoSavedStatuses().then((items) => {
      if (items) onSyncSavedStatuses(items);
    });
  }, [onSyncSavedStatuses]);

  const savedTodayCount = useMemo(() => {
    const now = Date.now();
    return savedStatuses.filter((item) => isSameLocalDay(item.savedAtMs, now)).length;
  }, [savedStatuses]);

  const handleRunScanNow = async () => {
    if (scanning) return;
    setScanning(true);
    try {
      if (isNativeAndroid()) {
        const res = await runNativeAutoSvNow();
        if (res) {
          onSyncSavedStatuses(res.items);
          onShowToast(
            res.savedCount > 0
              ? `Berhasil menyimpan ${res.savedCount} status baru.`
              : 'Semua status yang ditonton sudah tersimpan.'
          );
        }
      } else {
        const count = await onRunAutoSvWeb();
        onShowToast(
          count > 0
            ? `Berhasil menyimpan ${count} status baru.`
            : 'Semua status sudah tersimpan.'
        );
      }
    } finally {
      setScanning(false);
    }
  };

  const handlePreviewItem = async (record: AutoSavedStatusRecord) => {
    if (record.isVideo) {
      if (isNativeAndroid() && record.savedPath) {
        const opened = await openNativeVideoPlayer(record.savedPath, record.fileName);
        if (opened) return;
      }
      setPreviewVideo(toLocalMediaItem(record));
      return;
    }
    setPreviewPhoto(record);
  };

  const handleRemoveExcluded = (name: string) => {
    onUpdateSettings((prev) => ({
      ...prev,
      autoSvExcludedNames: prev.autoSvExcludedNames.filter((item) => item !== name),
    }));
    onShowToast(`${name} dihapus dari pengecualian.`);
  };

  return (
    <div className="min-h-screen w-full bg-[#0A0A0A] text-white">
      <div className="max-w-3xl mx-auto px-4 py-4 space-y-5 pb-12">
        {/* Top Bar + Toggle Utama */}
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
                Auto SV (Auto Save Status)
              </h1>
              <p className="text-[11px] font-mono text-[#888888]">
                {settings.autoStatusViewEnabled ? 'STATUS: ON · KUALITAS ASLI' : 'STATUS: OFF'}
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

        {/* Info singkat */}
        <div className="rounded-[14px] bg-[#121212] border border-[#262626] p-3.5 flex items-start gap-3">
          <Eye className="w-4 h-4 text-[#FF6B00] shrink-0 mt-0.5" />
          <p className="text-xs text-[#CCCCCC] leading-relaxed">
            Otomatis menyimpan status WhatsApp dengan kualitas asli 100% ke folder SAVERLY/AutoSV tanpa memberi tahu pembuat status.
          </p>
        </div>

        {/* 1. MAU NYIMPEN APA? */}
        <section className="space-y-2">
          <h2 className="text-[11px] font-mono text-[#888888] tracking-[0.18em]">
            1. MAU NYIMPEN APA?
          </h2>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                ['BOTH', 'Foto & Video'],
                ['PHOTO', 'Foto aja'],
                ['VIDEO', 'Video aja'],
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

        {/* 2. NYIMPEN PUNYA SIAPA? */}
        <section className="space-y-2.5">
          <h2 className="text-[11px] font-mono text-[#888888] tracking-[0.18em]">
            2. NYIMPEN PUNYA SIAPA?
          </h2>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                ['ALL', 'Semua orang'],
                ['EXCEPT_HIDDEN', 'Kecuali yang saya sembunyiin'],
              ] as [AutoSvTargetMode, string][]
            ).map(([mode, label]) => {
              const active = settings.autoSvTargetMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() =>
                    onUpdateSettings((prev) => ({ ...prev, autoSvTargetMode: mode }))
                  }
                  className={`min-h-[46px] px-3 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer text-center ${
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

          {(settings.autoSvTargetMode === 'EXCEPT_HIDDEN' ||
            settings.autoSvExcludedNames.length > 0) && (
            <div className="rounded-[14px] bg-[#121212] border border-[#262626] p-3.5 space-y-2.5">
              <p className="text-[11px] text-[#888888] leading-relaxed">
                Tekan lama kartu status di halaman Status lalu pilih &ldquo;Jangan Auto-Save orang ini&rdquo; untuk menambahkan pengecualian.
              </p>
              {settings.autoSvExcludedNames.length === 0 ? (
                <p className="text-xs text-[#666666] font-mono">
                  Belum ada kontak yang dikecualikan.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {settings.autoSvExcludedNames.map((name) => (
                    <span
                      key={name}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0A0A0A] border border-[#262626] text-xs text-white"
                    >
                      <span>{name}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveExcluded(name)}
                        aria-label={`Hapus ${name}`}
                        className="text-[#EF4444] hover:text-red-400 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>

        {/* 3. KAPAN AKTIF? */}
        <section className="space-y-2">
          <h2 className="text-[11px] font-mono text-[#888888] tracking-[0.18em]">
            3. KAPAN AKTIF?
          </h2>
          <div className="rounded-[14px] bg-[#121212] border border-[#262626] p-3.5 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-sm font-medium text-white">
                Aktif saat saya buka WhatsApp saja
              </p>
              <p className="text-[11px] text-[#888888] mt-0.5">
                Hemat baterai — tidak memindai terus-menerus di latar belakang
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.autoSvOnlyWhenWhatsAppActive}
              onClick={() =>
                onUpdateSettings((prev) => ({
                  ...prev,
                  autoSvOnlyWhenWhatsAppActive: !prev.autoSvOnlyWhenWhatsAppActive,
                }))
              }
              className={`w-12 h-7 rounded-full p-1 transition-colors cursor-pointer shrink-0 border ${
                settings.autoSvOnlyWhenWhatsAppActive
                  ? 'bg-white border-white'
                  : 'bg-[#0A0A0A] border-[#262626]'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full transition-transform ${
                  settings.autoSvOnlyWhenWhatsAppActive
                    ? 'translate-x-5 bg-black'
                    : 'translate-x-0 bg-[#888888]'
                }`}
              />
            </button>
          </div>
        </section>

        {/* 4. HASILNYA */}
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-[11px] font-mono text-[#888888] tracking-[0.18em]">
                4. HASILNYA
              </h2>
              <p className="text-sm font-bold text-white mt-0.5">
                Tersimpan hari ini: {savedTodayCount} status
              </p>
            </div>

            <button
              type="button"
              disabled={scanning || !settings.autoStatusViewEnabled}
              onClick={() => void handleRunScanNow()}
              className="h-10 px-3.5 rounded-xl bg-white text-black font-bold text-xs flex items-center gap-1.5 hover:bg-neutral-200 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${scanning ? 'animate-spin' : ''}`} />
              <span>{scanning ? 'Menyimpan...' : 'Cek Status Sekarang'}</span>
            </button>
          </div>

          {savedStatuses.length === 0 ? (
            <div className="rounded-[14px] bg-[#121212] border border-[#262626] p-6 text-center space-y-1">
              <p className="text-sm font-semibold text-white">
                Belum ada status tersimpan otomatis
              </p>
              <p className="text-xs text-[#888888]">
                Saat Auto SV aktif dan Anda menonton status WhatsApp, file otomatis muncul di sini.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {savedStatuses.map((item) => {
                const mediaItem = toLocalMediaItem(item);
                return (
                  <div
                    key={item.id}
                    className="rounded-[14px] bg-[#121212] border border-[#262626] p-3 flex items-center gap-3"
                  >
                    <div
                      onClick={() => void handlePreviewItem(item)}
                      className="relative w-12 h-12 rounded-xl bg-[#0A0A0A] border border-[#262626] overflow-hidden flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      {item.isVideo ? (
                        <>
                          <VideoThumbnail
                            item={mediaItem}
                            className="w-full h-full object-cover"
                          />
                          <div className="absolute inset-0 bg-black/35 flex items-center justify-center">
                            <Play className="w-4 h-4 text-white fill-white" />
                          </div>
                        </>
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
                        {formatDateTime(item.savedAtMs)} · {item.isVideo ? 'Video' : 'Foto'}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handlePreviewItem(item)}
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
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Video Player Modal */}
      {previewVideo && (
        <VideoPlayerModal
          item={previewVideo}
          onClose={() => setPreviewVideo(null)}
          onShowToast={onShowToast}
        />
      )}

      {/* Zoomable Photo Lightbox */}
      {previewPhoto && (
        <div className="fixed inset-0 z-50 bg-black/95 flex flex-col">
          <div className="flex items-center justify-between px-4 py-3 border-b border-[#262626]">
            <div className="min-w-0">
              <p className="text-sm font-bold text-white truncate">
                {previewPhoto.creatorName}
              </p>
              <p className="text-[11px] font-mono text-[#888888] truncate">
                {previewPhoto.fileName} · {formatDateTime(previewPhoto.savedAtMs)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPreviewPhoto(null)}
              aria-label="Tutup"
              className="w-10 h-10 rounded-full bg-[#121212] border border-[#262626] flex items-center justify-center text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="flex-1 flex items-center justify-center p-4 overflow-hidden">
            <ZoomableImage src={previewPhoto.dataUrl} alt={previewPhoto.fileName} />
          </div>
        </div>
      )}
    </div>
  );
};
