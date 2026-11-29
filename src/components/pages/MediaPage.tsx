import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Image,
  Video,
  FileBadge,
  Repeat,
  Music,
  Mic,
  FileText,
  UserSquare2,
  Crown,
  X,
  Trash2,
  Download,
  FolderOpen,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
} from 'lucide-react';
import { MediaCategoryData, MediaCategoryKey } from '../../types';
import { triggerFileDownload } from '../../utils/filesystem';
import { LangCode, tr } from '../../utils/i18n';

interface MediaPageProps {
  media: Record<MediaCategoryKey, MediaCategoryData>;
  lang?: LangCode;
  mediaFolderAccess?: boolean;
  saveMediaEnabled?: boolean;
  expectedMediaPath: string;
  onOpenStickerMaker: () => void;
  onPickDirectory: () => void;
  onFallbackFolderInput: (files: FileList) => void;
  onDeleteMediaItem: (category: MediaCategoryKey, itemId: string) => void;
  onOpenSettings?: () => void;
  onShowToast: (msg: string) => void;
}

const CATEGORY_ORDER: {
  key: MediaCategoryKey;
  icon: React.ComponentType<{ size?: number }>;
}[] = [
  { key: 'foto', icon: Image },
  { key: 'video', icon: Video },
  { key: 'stiker', icon: FileBadge },
  { key: 'gif', icon: Repeat },
  { key: 'audio', icon: Music },
  { key: 'voice-note', icon: Mic },
  { key: 'dokumen', icon: FileText },
  { key: 'foto-profil', icon: UserSquare2 },
];

export const MediaPage: React.FC<MediaPageProps> = ({
  media,
  lang = 'id',
  mediaFolderAccess = true,
  saveMediaEnabled = true,
  expectedMediaPath,
  onOpenStickerMaker,
  onPickDirectory,
  onFallbackFolderInput,
  onDeleteMediaItem,
  onOpenSettings,
  onShowToast,
}) => {
  const [selectedCat, setSelectedCat] = useState<MediaCategoryKey | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [previewItemId, setPreviewItemId] = useState<string | null>(null);
  const fallbackInputRef = useRef<HTMLInputElement | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressTriggeredRef = useRef(false);
  const activeCategoryData = selectedCat ? media[selectedCat] : null;

  const previewIndex = useMemo(() => {
    if (!activeCategoryData || !previewItemId) return -1;
    return activeCategoryData.items.findIndex((i) => i.id === previewItemId);
  }, [activeCategoryData, previewItemId]);

  const previewItem =
    activeCategoryData && previewIndex >= 0
      ? activeCategoryData.items[previewIndex]
      : null;

  useEffect(() => {
    if (!activeCategoryData || previewIndex < 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPreviewItemId(null);
      } else if (e.key === 'ArrowLeft' && previewIndex > 0) {
        setPreviewItemId(activeCategoryData.items[previewIndex - 1].id);
      } else if (
        e.key === 'ArrowRight' &&
        previewIndex < activeCategoryData.items.length - 1
      ) {
        setPreviewItemId(activeCategoryData.items[previewIndex + 1].id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeCategoryData, previewIndex]);

  const cancelLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const captureBlockedReason = !mediaFolderAccess
    ? tr(lang, 'status_disabled_access')
    : !saveMediaEnabled
    ? tr(lang, 'status_disabled_capture')
    : null;

  return (
    <div className="pb-8 space-y-4">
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
      <div className="pt-1">
        <div className="text-[11px] font-mono tracking-[0.22em] text-[#888888] uppercase">
          {tr(lang, 'media_eyebrow')}
        </div>
        <h1 className="mt-1 text-[26px] font-bold tracking-tight text-white leading-tight">
          {tr(lang, 'media_title')}
        </h1>
        <p className="mt-1 text-[11px] font-mono text-[#666666] truncate">
          {expectedMediaPath}
        </p>
      </div>

      {/* Top CTA: BUAT STICKER */}
      <button
        type="button"
        onClick={onOpenStickerMaker}
        className="w-full bg-[#141414] border border-[#FF6B00]/65 hover:border-[#FF6B00] rounded-2xl px-4 py-3.5 flex items-center justify-between transition-colors"
      >
        <span className="flex items-center gap-3">
          <FileBadge size={18} className="text-[#FF6B00]" />
          <span className="text-xs font-mono font-bold tracking-[0.14em] text-[#FF6B00] uppercase">
            {tr(lang, 'media_make_sticker')}
          </span>
        </span>
        <Crown size={16} className="text-[#FF6B00]" />
      </button>

      {/* Settings Disabled Banner */}
      {captureBlockedReason && (
        <div className="bg-[#141414] border border-[#FF6B00]/50 rounded-2xl p-3.5 flex items-center justify-between gap-3">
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

      {/* 2-Column Category Grid (100% real file counts) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {CATEGORY_ORDER.map(({ key, icon: Icon }) => {
          const cat = media[key];
          const totalCount = cat.items.length;

          return (
            <button
              key={key}
              type="button"
              onClick={() => {
                setConfirmDeleteId(null);
                setPreviewItemId(null);
                setSelectedCat(key);
              }}
              className="bg-[#141414] border border-[#222222] hover:border-[#333333] rounded-2xl p-4 text-left flex flex-col justify-between transition-colors"
            >
              <span className="w-10 h-10 rounded-xl bg-[#1C1C1C] border border-[#262626] flex items-center justify-center text-white mb-5">
                <Icon size={18} />
              </span>
              <div>
                <div className="text-[15px] font-semibold text-white">
                  {cat.label}
                </div>
                <div className="mt-0.5 text-xs font-mono text-[#888888] tabular-nums">
                  {totalCount} file
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Category Detail Browser Modal */}
      {activeCategoryData && selectedCat && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => {
            cancelLongPress();
            setConfirmDeleteId(null);
            setPreviewItemId(null);
            setSelectedCat(null);
          }}
        >
          <div
            className="w-full sm:max-w-md bg-[#141414] border border-[#222222] rounded-t-3xl sm:rounded-2xl max-h-[80vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3.5 border-b border-[#222222] flex items-center justify-between">
              <div>
                <div className="text-base font-semibold text-white">
                  {activeCategoryData.label}
                </div>
                <div className="text-[11px] font-mono text-[#888888] tabular-nums">
                  {activeCategoryData.items.length} file · Ketuk untuk buka · Tahan lama hapus
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  cancelLongPress();
                  setConfirmDeleteId(null);
                  setPreviewItemId(null);
                  setSelectedCat(null);
                }}
                className="w-8 h-8 rounded-full bg-[#1C1C1C] flex items-center justify-center text-white"
              >
                <X size={15} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {activeCategoryData.items.length === 0 ? (
                <div className="text-center py-8 space-y-3">
                  <p className="text-sm font-semibold text-white">
                    {tr(lang, 'status_empty_title')}
                  </p>
                  <p className="text-xs text-[#888888] max-w-xs mx-auto">
                    {captureBlockedReason && selectedCat !== 'stiker'
                      ? captureBlockedReason
                      : selectedCat === 'stiker'
                      ? 'Buat stiker baru lewat tombol BUAT STICKER atau pilih folder WhatsApp Stickers.'
                      : 'Pilih folder WhatsApp dari perangkat kamu untuk menampilkan file asli.'}
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    {captureBlockedReason && selectedCat !== 'stiker' && onOpenSettings ? (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCat(null);
                          onOpenSettings();
                        }}
                        className="h-9 px-3.5 rounded-xl bg-white text-black text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <SlidersHorizontal size={13} />
                        <span>{tr(lang, 'open_settings')}</span>
                      </button>
                    ) : (
                      <>
                        {selectedCat === 'stiker' && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedCat(null);
                              onOpenStickerMaker();
                            }}
                            className="h-9 px-3.5 rounded-xl bg-[#FF6B00] text-black text-xs font-semibold"
                          >
                            Buat Sticker
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedCat(null);
                            onPickDirectory();
                          }}
                          className="h-9 px-3.5 rounded-xl bg-[#0A0A0A] border border-[#2A2A2A] text-white text-xs font-medium inline-flex items-center gap-1.5"
                        >
                          <FolderOpen size={13} />
                          <span>{tr(lang, 'status_pick_folder')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedCat(null);
                            fallbackInputRef.current?.click();
                          }}
                          className="h-9 px-3.5 rounded-xl bg-[#0A0A0A] border border-[#2A2A2A] text-[#D4D4D4] text-xs font-medium inline-flex items-center gap-1.5"
                        >
                          <span>Alternatif</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ) : (
                activeCategoryData.items.map((item) => {
                  const mediaUrl = item.stickerDataUrl || item.objectUrl;
                  const isVisualImage =
                    selectedCat === 'foto' ||
                    selectedCat === 'stiker' ||
                    selectedCat === 'gif' ||
                    selectedCat === 'foto-profil';
                  const isConfirming = confirmDeleteId === item.id;

                  return (
                    <div
                      key={item.id}
                      onPointerDown={() => {
                        cancelLongPress();
                        longPressTriggeredRef.current = false;
                        longPressTimerRef.current = window.setTimeout(() => {
                          longPressTriggeredRef.current = true;
                          setConfirmDeleteId(item.id);
                        }, 480);
                      }}
                      onPointerUp={cancelLongPress}
                      onPointerMove={cancelLongPress}
                      onPointerCancel={cancelLongPress}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        setConfirmDeleteId(item.id);
                      }}
                      onClick={() => {
                        if (longPressTriggeredRef.current) {
                          longPressTriggeredRef.current = false;
                          return;
                        }
                        if (!isConfirming) {
                          setPreviewItemId(item.id);
                        }
                      }}
                      className={`bg-[#0A0A0A] border rounded-xl p-3 space-y-2.5 transition-colors select-none cursor-pointer ${
                        isConfirming ? 'border-[#FF6B00]/80' : 'border-[#222222] hover:border-[#333333]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          {mediaUrl && isVisualImage ? (
                            <img
                              src={mediaUrl}
                              alt={item.name}
                              className="w-10 h-10 rounded-lg object-cover border border-[#222222] shrink-0"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-lg bg-[#1C1C1C] border border-[#222222] flex items-center justify-center text-white shrink-0">
                              {selectedCat === 'video' ? (
                                <Video size={16} />
                              ) : selectedCat === 'audio' ? (
                                <Music size={16} />
                              ) : selectedCat === 'voice-note' ? (
                                <Mic size={16} />
                              ) : (
                                <FileText size={16} />
                              )}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-white truncate">
                              {item.name}
                            </div>
                            <div className="text-[10px] font-mono text-[#888888] tabular-nums">
                              {Math.max(1, Math.round(item.sizeBytes / 1024))} KB · {item.date}
                            </div>
                          </div>
                        </div>

                        <div
                          className="flex items-center gap-1.5 shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {mediaUrl && (
                            <button
                              type="button"
                              onClick={() => {
                                triggerFileDownload(mediaUrl, item.name);
                                onShowToast(`Mengunduh ${item.name}`);
                              }}
                              className="w-8 h-8 rounded-lg bg-[#141414] border border-[#222222] flex items-center justify-center text-white hover:border-[#FF6B00]"
                              aria-label="Unduh file"
                            >
                              <Download size={13} />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteId(null);
                              onDeleteMediaItem(selectedCat, item.id);
                            }}
                            className="w-8 h-8 rounded-lg bg-[#141414] border border-[#222222] flex items-center justify-center text-[#888888] hover:text-[#FF6B00]"
                            aria-label="Hapus file"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>

                      {isConfirming && (
                        <div
                          className="pt-2 border-t border-[#1E1E1E] flex items-center justify-between gap-2"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <span className="text-[11px] font-mono text-[#FF6B00]">
                            Hapus file ini?
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2.5 py-1 rounded-lg bg-[#141414] border border-[#262626] text-[11px] text-white"
                            >
                              Batal
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDeleteId(null);
                                onDeleteMediaItem(selectedCat, item.id);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-[#FF6B00] text-black font-semibold text-[11px]"
                            >
                              Hapus
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Media Lightbox & Player */}
      {previewItem && selectedCat && activeCategoryData && (
        <div
          className="fixed inset-0 z-[60] bg-black/92 flex items-center justify-center p-4"
          onClick={() => setPreviewItemId(null)}
        >
          <div
            className="w-full max-w-sm bg-[#141414] border border-[#262626] rounded-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#222222]">
              <div className="min-w-0 pr-2">
                <div className="text-sm font-semibold text-white truncate">
                  {previewItem.name}
                </div>
                <div className="text-[11px] font-mono text-[#888888] tabular-nums">
                  {activeCategoryData.label} · {Math.max(1, Math.round(previewItem.sizeBytes / 1024))} KB ·{' '}
                  {previewIndex + 1}/{activeCategoryData.items.length}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewItemId(null)}
                className="w-8 h-8 rounded-full bg-[#1C1C1C] flex items-center justify-center text-white shrink-0"
              >
                <X size={16} />
              </button>
            </div>

            <div className="relative aspect-[3/4] bg-[#0A0A0A] flex items-center justify-center p-3">
              {selectedCat === 'video' && previewItem.objectUrl ? (
                <video
                  key={previewItem.id}
                  src={previewItem.objectUrl}
                  controls
                  autoPlay
                  className="w-full h-full object-contain rounded-lg"
                />
              ) : (selectedCat === 'audio' || selectedCat === 'voice-note') &&
                previewItem.objectUrl ? (
                <div className="w-full px-4 flex flex-col items-center justify-center gap-4 text-center">
                  <span className="w-16 h-16 rounded-2xl bg-[#141414] border border-[#262626] flex items-center justify-center text-white">
                    {selectedCat === 'voice-note' ? <Mic size={28} /> : <Music size={28} />}
                  </span>
                  <div className="text-xs font-mono text-[#888888] break-all line-clamp-2">
                    {previewItem.name}
                  </div>
                  <audio
                    key={previewItem.id}
                    src={previewItem.objectUrl}
                    controls
                    autoPlay
                    className="w-full"
                  />
                </div>
              ) : selectedCat === 'dokumen' ? (
                <div className="px-4 flex flex-col items-center justify-center gap-3 text-center">
                  <span className="w-16 h-16 rounded-2xl bg-[#141414] border border-[#262626] flex items-center justify-center text-white">
                    <FileText size={28} />
                  </span>
                  <div className="text-sm font-semibold text-white break-all">
                    {previewItem.name}
                  </div>
                  <div className="text-xs font-mono text-[#888888]">
                    {Math.max(1, Math.round(previewItem.sizeBytes / 1024))} KB · {previewItem.date}
                  </div>
                </div>
              ) : (previewItem.stickerDataUrl || previewItem.objectUrl) ? (
                <img
                  src={previewItem.stickerDataUrl || previewItem.objectUrl}
                  alt={previewItem.name}
                  className="w-full h-full object-contain"
                />
              ) : (
                <div className="text-xs font-mono text-[#888888]">
                  Pratinjau tidak tersedia
                </div>
              )}

              {previewIndex > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setPreviewItemId(activeCategoryData.items[previewIndex - 1].id)
                  }
                  aria-label="Sebelumnya"
                  className="absolute left-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/75 border border-white/20 flex items-center justify-center text-white hover:border-white"
                >
                  <ChevronLeft size={18} />
                </button>
              )}

              {previewIndex < activeCategoryData.items.length - 1 && (
                <button
                  type="button"
                  onClick={() =>
                    setPreviewItemId(activeCategoryData.items[previewIndex + 1].id)
                  }
                  aria-label="Berikutnya"
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/75 border border-white/20 flex items-center justify-center text-white hover:border-white"
                >
                  <ChevronRight size={18} />
                </button>
              )}
            </div>

            <div className="p-4 flex items-center gap-2">
              {(previewItem.stickerDataUrl || previewItem.objectUrl) && (
                <button
                  type="button"
                  onClick={() => {
                    const url = previewItem.stickerDataUrl || previewItem.objectUrl;
                    if (!url) return;
                    triggerFileDownload(url, previewItem.name);
                    onShowToast(`Mengunduh ${previewItem.name}`);
                  }}
                  className="flex-1 h-10 rounded-xl bg-white text-black hover:bg-neutral-200 font-semibold text-xs uppercase tracking-wider flex items-center justify-center gap-2"
                >
                  <Download size={15} />
                  <span>Unduh File</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  const nextId =
                    activeCategoryData.items[previewIndex + 1]?.id ??
                    activeCategoryData.items[previewIndex - 1]?.id ??
                    null;
                  onDeleteMediaItem(selectedCat, previewItem.id);
                  setPreviewItemId(nextId);
                }}
                className="w-10 h-10 rounded-xl bg-[#1C1C1C] border border-[#2A2A2A] hover:border-[#FF6B00] flex items-center justify-center text-[#FF6B00] shrink-0"
                aria-label="Hapus file"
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
