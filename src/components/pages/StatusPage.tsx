import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  Check,
  Trash2,
  RefreshCw,
  Play,
  X,
  FolderOpen,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
} from 'lucide-react';
import { StatusItem } from '../../types';
import { LangCode, tr } from '../../utils/i18n';

interface StatusPageProps {
  statuses: StatusItem[];
  lang?: LangCode;
  savedStatusCount?: number;
  mediaFolderAccess?: boolean;
  saveMediaEnabled?: boolean;
  folderConnected: boolean;
  folderNeedsPrompt: boolean;
  folderName: string | null;
  expectedFolderPath: string;
  onPickDirectory: () => void;
  onFallbackFolderInput: (files: FileList) => void;
  onReauthorizeDirectory: () => void;
  onSaveStatus: (id: string) => void;
  onSaveAll: () => void;
  onDeleteStatus: (id: string) => void;
  onClearSaved: () => void;
  onRefreshStatuses: () => void;
  onOpenSettings?: () => void;
}

type StatusFilter = 'semua' | 'foto' | 'video';

export const StatusPage: React.FC<StatusPageProps> = ({
  statuses,
  lang = 'id',
  savedStatusCount = 0,
  mediaFolderAccess = true,
  saveMediaEnabled = true,
  folderConnected,
  folderNeedsPrompt,
  folderName,
  expectedFolderPath,
  onPickDirectory,
  onFallbackFolderInput,
  onReauthorizeDirectory,
  onSaveStatus,
  onSaveAll,
  onDeleteStatus,
  onClearSaved,
  onRefreshStatuses,
  onOpenSettings,
}) => {
  const [filter, setFilter] = useState<StatusFilter>('semua');
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const fallbackInputRef = useRef<HTMLInputElement | null>(null);

  const filtered = useMemo(() => {
    if (filter === 'foto') return statuses.filter((s) => s.type === 'photo');
    if (filter === 'video') return statuses.filter((s) => s.type === 'video');
    return statuses;
  }, [statuses, filter]);

  const previewIndex = useMemo(
    () => (previewId ? filtered.findIndex((s) => s.id === previewId) : -1),
    [filtered, previewId]
  );
  const previewItem = previewIndex >= 0 ? filtered[previewIndex] : null;

  useEffect(() => {
    if (previewIndex < 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPreviewId(null);
      } else if (e.key === 'ArrowLeft' && previewIndex > 0) {
        setPreviewId(filtered[previewIndex - 1].id);
      } else if (e.key === 'ArrowRight' && previewIndex < filtered.length - 1) {
        setPreviewId(filtered[previewIndex + 1].id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [previewIndex, filtered]);

  const unsavedCount = useMemo(
    () => filtered.filter((s) => !s.saved).length,
    [filtered]
  );

  const handleRefresh = () => {
    setRefreshing(true);
    onRefreshStatuses();
    setTimeout(() => setRefreshing(false), 450);
  };

  const captureBlockedReason = !mediaFolderAccess
    ? tr(lang, 'status_disabled_access')
    : !saveMediaEnabled
    ? tr(lang, 'status_disabled_capture')
    : null;

  return (
    <div className="pb-24">
      {/* Hidden webkitdirectory fallback input if File System Access API is blocked in an iframe */}
      <input
        ref={fallbackInputRef}
        type="file"
        webkitdirectory=""
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onFallbackFolderInput(e.target.files);
          }
          e.target.value = '';
        }}
      />

      {/* Header */}
      <div className="pt-1 flex items-end justify-between gap-3">
        <div>
          <div className="text-[11px] font-mono tracking-[0.22em] text-[#888888] uppercase">
            {tr(lang, 'status_eyebrow')}
          </div>
          <h1 className="mt-1 text-[26px] font-bold tracking-tight text-white leading-tight">
            {tr(lang, 'status_title')}
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-mono text-[#888888] tabular-nums mr-1">
            {filtered.length} file
            {savedStatusCount > 0 ? ` · ${savedStatusCount} saved` : ''}
          </span>
          <button
            type="button"
            onClick={onClearSaved}
            aria-label="Hapus status tersimpan"
            title="Bersihkan status yang sudah disimpan"
            className="w-9 h-9 rounded-full bg-[#141414] border border-[#222222] hover:border-[#333333] flex items-center justify-center text-white transition-colors"
          >
            <Trash2 size={15} />
          </button>
          <button
            type="button"
            onClick={handleRefresh}
            aria-label="Muat ulang folder"
            title="Pindai ulang folder"
            className="w-9 h-9 rounded-full bg-[#141414] border border-[#222222] hover:border-[#333333] flex items-center justify-center text-white transition-colors"
          >
            <RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {/* Filter Pills + Folder badge */}
      <div className="flex items-center justify-between gap-2 mt-4 mb-4">
        <div className="flex items-center gap-2">
          {(['semua', 'foto', 'video'] as StatusFilter[]).map((key) => {
            const label =
              key === 'semua'
                ? tr(lang, 'status_all')
                : key === 'foto'
                ? tr(lang, 'status_photo')
                : tr(lang, 'status_video');
            const active = filter === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-white text-black'
                    : 'bg-[#141414] border border-[#222222] text-[#888888] hover:text-white'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onPickDirectory}
          className="px-3 py-1.5 rounded-full bg-[#141414] border border-[#222222] hover:border-[#FF6B00] text-[11px] font-mono text-[#D4D4D4] flex items-center gap-1.5 truncate max-w-[160px]"
        >
          <FolderOpen size={12} className="text-[#FF6B00] shrink-0" />
          <span className="truncate">{folderName || tr(lang, 'status_pick_folder')}</span>
        </button>
      </div>

      {/* Settings Disabled Notice */}
      {captureBlockedReason && (
        <div className="mb-4 bg-[#141414] border border-[#FF6B00]/50 rounded-2xl p-3.5 flex items-center justify-between gap-3">
          <p className="text-xs text-[#D4D4D4] leading-relaxed">
            {captureBlockedReason}
          </p>
          {onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="px-3 py-1.5 rounded-xl bg-white text-black text-xs font-semibold shrink-0 inline-flex items-center gap-1.5"
            >
              <SlidersHorizontal size={12} />
              <span>{tr(lang, 'open_settings')}</span>
            </button>
          )}
        </div>
      )}

      {/* Empty State or Real 3-Col Status Grid */}
      {filtered.length === 0 ? (
        <div className="bg-[#141414] border border-[#222222] rounded-2xl p-8 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-[#1B1B1B] border border-[#262626] flex items-center justify-center text-white mx-auto">
            <FolderOpen size={22} />
          </div>
          <div>
            <p className="text-sm font-semibold text-white">
              {tr(lang, 'status_empty_title')}
            </p>
            <p className="text-xs text-[#888888] mt-1 max-w-xs mx-auto leading-relaxed">
              {captureBlockedReason
                ? captureBlockedReason
                : folderNeedsPrompt
                ? 'Izin baca folder sebelumnya perlu diaktifkan ulang untuk memindai file status.'
                : folderConnected
                ? 'Tidak ada file foto/video di folder yang dipilih.'
                : `Pilih folder ${expectedFolderPath} melalui showDirectoryPicker().`}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {captureBlockedReason && onOpenSettings ? (
              <button
                type="button"
                onClick={onOpenSettings}
                className="h-10 px-4 rounded-xl bg-white text-black font-semibold text-xs uppercase tracking-wider inline-flex items-center gap-1.5"
              >
                <SlidersHorizontal size={14} />
                <span>{tr(lang, 'open_settings')}</span>
              </button>
            ) : folderNeedsPrompt ? (
              <button
                type="button"
                onClick={onReauthorizeDirectory}
                className="h-10 px-4 rounded-xl bg-[#FF6B00] text-black font-semibold text-xs uppercase tracking-wider"
              >
                Izinkan Akses Folder
              </button>
            ) : (
              <button
                type="button"
                onClick={onPickDirectory}
                className="h-10 px-4 rounded-xl bg-[#FF6B00] text-black font-semibold text-xs uppercase tracking-wider"
              >
                Pilih Folder Asli
              </button>
            )}
            {!captureBlockedReason && (
              <button
                type="button"
                onClick={() => fallbackInputRef.current?.click()}
                className="h-10 px-4 rounded-xl bg-[#0A0A0A] border border-[#2A2A2A] text-white font-medium text-xs"
              >
                Pilih Folder (Alternatif)
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2">
          {filtered.map((item) => (
            <div
              key={item.id}
              onClick={() => setPreviewId(item.id)}
              className="group relative aspect-[3/4] rounded-xl overflow-hidden bg-[#141414] border border-[#222222] cursor-pointer"
            >
              {item.type === 'video' ? (
                <video
                  src={item.objectUrl}
                  muted
                  playsInline
                  preload="metadata"
                  className="w-full h-full object-cover"
                />
              ) : (
                <img
                  src={item.objectUrl}
                  alt={item.name}
                  className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                />
              )}

              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/25 pointer-events-none" />

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSaveStatus(item.id);
                }}
                aria-label={item.saved ? 'Status tersimpan' : 'Unduh status'}
                className={`absolute top-1.5 right-1.5 w-7 h-7 rounded-full flex items-center justify-center transition-colors ${
                  item.saved
                    ? 'bg-[#FF6B00] text-black'
                    : 'bg-black/70 border border-white/20 text-white hover:border-[#FF6B00]'
                }`}
              >
                {item.saved ? <Check size={13} strokeWidth={2.5} /> : <Download size={13} />}
              </button>

              {item.type === 'video' && (
                <span className="absolute bottom-2 left-2 text-white drop-shadow">
                  <Play size={14} fill="currentColor" />
                </span>
              )}

              <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/80 text-[9px] font-mono text-white tracking-wider tabular-nums">
                {item.hoursLeft !== null ? `${item.hoursLeft}J LAGI` : 'ARSIP'}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Sticky Bottom Save All Button */}
      {filtered.length > 0 && (
        <div className="fixed bottom-[calc(66px+env(safe-area-inset-bottom))] left-0 right-0 z-30 px-4 py-3 bg-gradient-to-t from-[#0A0A0A] via-[#0A0A0A]/95 to-transparent pointer-events-none">
          <div className="max-w-3xl mx-auto pointer-events-auto">
            <button
              type="button"
              onClick={onSaveAll}
              className="w-full h-12 rounded-xl bg-white hover:bg-neutral-200 active:scale-[0.99] text-black font-semibold text-xs tracking-[0.08em] uppercase flex items-center justify-center gap-2 transition-all shadow-lg"
            >
              <Download size={16} />
              <span>
                {unsavedCount > 0
                  ? `SIMPAN SEMUA (${unsavedCount})`
                  : 'SEMUA SUDAH TERSIMPAN'}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Real Media Lightbox Preview with Prev/Next */}
      {previewItem && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
          onClick={() => setPreviewId(null)}
        >
          <div
            className="w-full max-w-sm bg-[#141414] border border-[#222222] rounded-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#222222]">
              <div className="min-w-0 pr-2">
                <div className="text-sm font-semibold text-white truncate">
                  {previewItem.name}
                </div>
                <div className="text-[11px] font-mono text-[#888888] tabular-nums">
                  {previewItem.type === 'video' ? 'Video' : 'Foto'} ·{' '}
                  {(previewItem.sizeBytes / (1024 * 1024)).toFixed(2)} MB ·{' '}
                  {previewIndex + 1}/{filtered.length}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewId(null)}
                className="w-8 h-8 rounded-full bg-[#1C1C1C] flex items-center justify-center text-white shrink-0"
              >
                <X size={16} />
              </button>
            </div>

            <div className="relative aspect-[3/4] bg-[#0A0A0A] flex items-center justify-center">
              {previewItem.type === 'video' ? (
                <video
                  key={previewItem.id}
                  src={previewItem.objectUrl}
                  controls
                  autoPlay
                  className="w-full h-full object-contain"
                />
              ) : (
                <img
                  src={previewItem.objectUrl}
                  alt={previewItem.name}
                  className="w-full h-full object-contain"
                />
              )}

              {previewIndex > 0 && (
                <button
                  type="button"
                  onClick={() => setPreviewId(filtered[previewIndex - 1].id)}
                  aria-label="Sebelumnya"
                  className="absolute left-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/75 border border-white/20 flex items-center justify-center text-white hover:border-white"
                >
                  <ChevronLeft size={18} />
                </button>
              )}

              {previewIndex < filtered.length - 1 && (
                <button
                  type="button"
                  onClick={() => setPreviewId(filtered[previewIndex + 1].id)}
                  aria-label="Berikutnya"
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/75 border border-white/20 flex items-center justify-center text-white hover:border-white"
                >
                  <ChevronRight size={18} />
                </button>
              )}
            </div>

            <div className="p-4 flex items-center gap-2">
              <button
                type="button"
                onClick={() => onSaveStatus(previewItem.id)}
                className={`flex-1 h-10 rounded-xl font-semibold text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-colors ${
                  previewItem.saved
                    ? 'bg-[#FF6B00] text-black'
                    : 'bg-white text-black hover:bg-neutral-200'
                }`}
              >
                {previewItem.saved ? <Check size={15} /> : <Download size={15} />}
                <span>{previewItem.saved ? 'Unduh Lagi' : 'Simpan / Unduh'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const nextTarget =
                    filtered[previewIndex + 1]?.id ??
                    filtered[previewIndex - 1]?.id ??
                    null;
                  onDeleteStatus(previewItem.id);
                  setPreviewId(nextTarget);
                }}
                className="w-10 h-10 rounded-xl bg-[#1C1C1C] border border-[#2A2A2A] hover:border-[#FF6B00] flex items-center justify-center text-[#FF6B00]"
                aria-label="Hapus dari daftar"
              >
                <Trash2 size={15} />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
