import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Download,
  EyeOff,
  FolderPlus,
  Play,
  RefreshCw,
  Share2,
  X,
} from 'lucide-react';
import { LocalMediaItem } from '../types/saverly';
import { saveMediaItemResult, shareMediaItem } from '../utils/mediaStore';
import {
  isNativeAndroid,
  openNativeVideoPlayer,
  precacheNativeStatusVideos,
  requestNativeAllFilesAccess,
} from '../services/nativeBridge';
import { VideoPlayerModal } from './VideoPlayerModal';
import { PhotoThumbnail, VideoThumbnail } from './VideoThumbnail';
import { ZoomableImage } from './ZoomableImage';

type StatusFilter = 'ALL' | 'PHOTO' | 'VIDEO';

const STATUS_PAGE_SIZE = 20;

interface StatusScreenProps {
  items: LocalMediaItem[];
  totalCount?: number;
  hasMore?: boolean;
  loadingMore?: boolean;
  mediaPermGranted: boolean;
  mediaFolderEnabled: boolean;
  onFilesSelected: (files: FileList, isStatus?: boolean) => void;
  onRefresh: () => Promise<number | void> | void;
  onLoadMore?: () => Promise<void> | void;
  onExcludeAutoSvCreator?: (creatorName: string) => void;
  onShowToast: (msg: string) => void;
}

function formatThumbnailDuration(seconds?: number): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds <= 0) return 'VIDEO';
  const totalSecs = Math.floor(seconds);
  const mins = Math.floor(totalSecs / 60);
  const secs = totalSecs % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function formatIndonesianTimestamp(timestamp: number): string {
  try {
    const d = new Date(timestamp);
    const day = d.getDate();
    const months = [
      'Jan',
      'Feb',
      'Mar',
      'Apr',
      'Mei',
      'Jun',
      'Jul',
      'Ags',
      'Sep',
      'Okt',
      'Nov',
      'Des',
    ];
    const month = months[d.getMonth()] || '';
    const hours = String(d.getHours()).padStart(2, '0');
    const mins = String(d.getMinutes()).padStart(2, '0');
    return `${day} ${month}, ${hours}:${mins}`;
  } catch {
    return '';
  }
}

function deriveStatusCreatorName(item: LocalMediaItem): string {
  const pathLower = (item.filePath || '').toLowerCase();
  if (pathLower.includes('w4b') || pathLower.includes('business')) {
    return 'Kontak WA Business';
  }
  return 'Kontak WhatsApp';
}

export const StatusScreen: React.FC<StatusScreenProps> = ({
  items,
  totalCount,
  hasMore = false,
  loadingMore = false,
  mediaPermGranted,
  mediaFolderEnabled,
  onFilesSelected,
  onRefresh,
  onLoadMore,
  onExcludeAutoSvCreator,
  onShowToast,
}) => {
  const [filter, setFilter] = useState<StatusFilter>('ALL');
  const [visibleLimit, setVisibleLimit] = useState<number>(STATUS_PAGE_SIZE);
  const [selectedItem, setSelectedItem] = useState<LocalMediaItem | null>(null);
  const [durationsById, setDurationsById] = useState<Record<string, number>>({});
  const [savingAll, setSavingAll] = useState(false);
  const [savingProgress, setSavingProgress] = useState<string | null>(null);
  const [allSaved, setAllSaved] = useState(false);
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});
  const [savingIds, setSavingIds] = useState<Record<string, boolean>>({});
  const [refreshing, setRefreshing] = useState(false);
  const [contextItem, setContextItem] = useState<LocalMediaItem | null>(null);

  const folderInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const loadMoreSentinelRef = useRef<HTMLDivElement>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const suppressNextClickRef = useRef(false);

  const filtered = useMemo(() => {
    return items.filter((item) => {
      if (filter === 'PHOTO') return !item.isVideo;
      if (filter === 'VIDEO') return item.isVideo;
      return true;
    });
  }, [items, filter]);

  const visibleItems = useMemo(
    () => filtered.slice(0, visibleLimit),
    [filtered, visibleLimit]
  );

  const hasMoreClientItems = visibleLimit < filtered.length;
  const canLoadMore = hasMoreClientItems || hasMore;

  // Reset pagination to 20 when filter changes or items reset
  useEffect(() => {
    setVisibleLimit(STATUS_PAGE_SIZE);
  }, [filter]);

  // Pre-cache ONLY the next 2 unseen video statuses for instant playback
  useEffect(() => {
    if (!isNativeAndroid() || visibleItems.length === 0) return;
    const nextTwoVideos = visibleItems
      .filter((item) => item.isVideo && item.sizeBytes > 0 && item.filePath)
      .slice(0, 2)
      .map((item) => item.filePath as string);
    if (nextTwoVideos.length > 0) {
      void precacheNativeStatusVideos(nextTwoVideos);
    }
  }, [visibleItems]);

  // Lazy load next 20 items when scrolling near bottom
  useEffect(() => {
    const sentinel = loadMoreSentinelRef.current;
    if (!sentinel || !canLoadMore) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries[0]?.isIntersecting) return;
        if (hasMoreClientItems) {
          setVisibleLimit((prev) => prev + STATUS_PAGE_SIZE);
        } else if (hasMore && onLoadMore && !loadingMore) {
          setVisibleLimit((prev) => prev + STATUS_PAGE_SIZE);
          void onLoadMore();
        }
      },
      { rootMargin: '200px' }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [canLoadMore, hasMoreClientItems, hasMore, onLoadMore, loadingMore]);

  const handleManualRefresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    setVisibleLimit(STATUS_PAGE_SIZE);
    try {
      const count = await onRefresh();
      onShowToast(
        typeof count === 'number'
          ? `Status diperbarui (${count} file)`
          : 'Status diperbarui'
      );
    } catch {
      onShowToast('Gagal memuat ulang daftar status.');
    } finally {
      setRefreshing(false);
    }
  };

  const handleTriggerFolderPicker = () => {
    if (isNativeAndroid()) {
      void requestNativeAllFilesAccess();
      return;
    }
    folderInputRef.current?.click();
  };

  const handleOpenWhatsApp = () => {
    try {
      window.location.href = 'whatsapp://';
      setTimeout(() => {
        window.open('https://wa.me', '_blank');
      }, 500);
    } catch {
      window.open('https://wa.me', '_blank');
    }
  };

  const handleOpenStatusItem = async (item: LocalMediaItem) => {
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }
    if (item.sizeBytes <= 0 || (!item.dataUrl && !item.filePath)) {
      onShowToast('Tonton status di WhatsApp sampai habis agar bisa tersimpan');
      return;
    }
    if (item.isVideo && isNativeAndroid()) {
      const nativePath = item.filePath || item.dataUrl;
      if (nativePath) {
        const opened = await openNativeVideoPlayer(
          nativePath,
          item.name,
          item.thumbnailUrl
        );
        if (opened) return;
      }
    }
    setSelectedItem(item);
  };

  const handleSaveSingle = async (item: LocalMediaItem, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (savingIds[item.id]) return;
    if (item.sizeBytes <= 0 || (!item.dataUrl && !item.filePath)) {
      onShowToast('Tonton status di WhatsApp sampai habis agar bisa tersimpan');
      return;
    }
    setSavingIds((prev) => ({ ...prev, [item.id]: true }));
    try {
      const res = await saveMediaItemResult(
        item,
        item.isVideo ? 'SAVERLY/Video' : 'SAVERLY/Foto'
      );
      if (res.ok) {
        setSavedIds((prev) => ({ ...prev, [item.id]: true }));
        onShowToast('Berhasil disimpan');
      } else {
        onShowToast(res.message);
      }
    } finally {
      setSavingIds((prev) => ({ ...prev, [item.id]: false }));
    }
  };

  const handleSaveAll = async () => {
    if (filtered.length === 0) return;
    setSavingAll(true);
    let count = 0;
    for (let i = 0; i < filtered.length; i++) {
      const item = filtered[i];
      if (item.sizeBytes <= 0) continue;
      setSavingProgress(`Menyimpan ${i + 1}/${filtered.length}...`);
      const res = await saveMediaItemResult(
        item,
        item.isVideo ? 'SAVERLY/Video' : 'SAVERLY/Foto'
      );
      if (res.ok) {
        setSavedIds((prev) => ({ ...prev, [item.id]: true }));
        count++;
      }
    }
    setSavingAll(false);
    setSavingProgress(null);
    if (count > 0) {
      setAllSaved(true);
      onShowToast(`Berhasil menyimpan ${count} file.`);
    } else {
      onShowToast('Tonton status di WhatsApp sampai habis agar bisa tersimpan');
    }
  };

  const startLongPress = (item: LocalMediaItem) => {
    if (!onExcludeAutoSvCreator) return;
    if (longPressTimerRef.current) {
      window.clearTimeout(longPressTimerRef.current);
    }
    longPressTimerRef.current = window.setTimeout(() => {
      suppressNextClickRef.current = true;
      setContextItem(item);
    }, 520);
  };

  const cancelLongPress = () => {
    if (longPressTimerRef.current) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const displayTotal =
    filter === 'ALL' && typeof totalCount === 'number' && totalCount > filtered.length
      ? totalCount
      : filtered.length;

  return (
    <div className="space-y-4 min-h-[75vh] pb-16 bg-[#000000] text-white">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,video/*"
        multiple
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onFilesSelected(e.target.files, true);
          }
          e.target.value = '';
        }}
        className="hidden"
      />

      <input
        ref={folderInputRef}
        type="file"
        {...({ webkitdirectory: '' } as React.HTMLAttributes<HTMLInputElement>)}
        multiple
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onFilesSelected(e.target.files, true);
            onShowToast('Folder status berhasil dipindai.');
          }
          e.target.value = '';
        }}
        className="hidden"
      />

      {/* Top Bar / Header */}
      <div className="flex items-center justify-between gap-3 border-b border-[#222222] pb-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-white text-black font-extrabold flex items-center justify-center text-sm tracking-tight">
            S
          </div>
          <span className="text-base font-extrabold tracking-wide text-white">
            SAVERLY
          </span>
        </div>

        <button
          type="button"
          onClick={handleOpenWhatsApp}
          className="h-9 px-4 rounded-full bg-white text-black font-bold text-xs hover:bg-neutral-200 transition-colors cursor-pointer whitespace-nowrap"
        >
          Buka WhatsApp
        </button>
      </div>

      {/* Section Title & Count & Refresh */}
      <div className="flex items-center justify-between gap-3 pt-1">
        <div>
          <h1 className="text-2xl font-bold text-white">Status</h1>
          <p className="text-xs font-mono text-[#888888] mt-0.5">
            Total {displayTotal} file {filter === 'PHOTO' ? 'Foto' : filter === 'VIDEO' ? 'Video' : 'Media'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleTriggerFolderPicker}
            className="h-10 px-3 rounded-xl bg-[#121212] border border-[#262626] flex items-center gap-1.5 text-xs font-semibold text-white hover:bg-[#1a1a1a] cursor-pointer whitespace-nowrap"
          >
            <FolderPlus className="w-4 h-4" />
            <span className="hidden sm:inline">Pilih Folder</span>
          </button>

          <button
            type="button"
            onClick={() => void handleManualRefresh()}
            aria-label="Refresh"
            title="Refresh"
            className="w-10 h-10 rounded-xl bg-[#121212] border border-[#262626] flex items-center justify-center text-[#888888] hover:text-white cursor-pointer shrink-0"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin text-white' : ''}`} />
          </button>
        </div>
      </div>

      {/* 3 Filters: Semua, Foto, Video */}
      <div className="grid grid-cols-3 gap-2 w-full pt-1">
        {(
          [
            { key: 'ALL', label: 'Semua' },
            { key: 'PHOTO', label: 'Foto' },
            { key: 'VIDEO', label: 'Video' },
          ] as const
        ).map((tab) => {
          const active = filter === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                setFilter(tab.key);
                setAllSaved(false);
              }}
              className={`h-10 rounded-full text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                active
                  ? 'bg-white text-black font-bold'
                  : 'bg-[#1A1A1A] text-[#888888] hover:text-white border border-[#262626]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Content / Grid */}
      {!mediaPermGranted ? (
        <div className="rounded-[20px] bg-[#0A0A0A] border border-[#262626] p-8 text-center flex flex-col items-center justify-center min-h-[300px] space-y-3">
          <p className="text-base font-bold text-white">
            Izin Akses Penyimpanan Diperlukan
          </p>
          <p className="text-xs text-[#888888] max-w-sm leading-relaxed">
            SAVERLY membutuhkan izin akses folder .Statuses WhatsApp untuk memindai dan menyimpan status dengan kualitas asli tanpa kompres.
          </p>
          <button
            type="button"
            onClick={handleTriggerFolderPicker}
            className="h-11 px-6 rounded-xl bg-white text-black font-bold text-xs hover:bg-neutral-200 cursor-pointer"
          >
            BERI IZIN &amp; PILIH FOLDER
          </button>
        </div>
      ) : !mediaFolderEnabled ? (
        <div className="rounded-[20px] bg-[#0A0A0A] border border-[#262626] p-8 text-center flex items-center justify-center min-h-[280px]">
          <p className="text-xs text-[#888888]">
            Akses folder media sedang dinonaktifkan di Pengaturan.
          </p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-[20px] bg-[#0A0A0A] border border-[#262626] p-10 text-center flex flex-col items-center justify-center min-h-[320px] space-y-4">
          <div className="w-14 h-14 rounded-full bg-[#181818] border border-[#262626] flex items-center justify-center text-[#888888]">
            <FolderPlus className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <p className="text-base font-bold text-white">Belum ada status</p>
            <p className="text-xs text-[#888888] max-w-xs leading-relaxed">
              Tonton status di WhatsApp sampai habis agar bisa tersimpan, lalu kembali ke sini dan ketuk Refresh.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
            <button
              type="button"
              onClick={handleOpenWhatsApp}
              className="h-10 px-4 rounded-xl bg-white text-black font-bold text-xs hover:bg-neutral-200 cursor-pointer"
            >
              Buka WhatsApp
            </button>
            <button
              type="button"
              onClick={() => void handleManualRefresh()}
              className="h-10 px-4 rounded-xl bg-[#181818] border border-[#262626] text-white font-semibold text-xs hover:bg-[#222222] cursor-pointer"
            >
              Refresh Status
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* SIMPAN SEMUA / TERSIMPAN SEMUA Button */}
          <button
            type="button"
            disabled={savingAll}
            onClick={handleSaveAll}
            className={`w-full h-12 rounded-xl font-bold text-xs tracking-wide flex items-center justify-center gap-2 transition-colors cursor-pointer ${
              allSaved
                ? 'bg-emerald-600 text-white'
                : 'bg-white text-black hover:bg-neutral-200'
            }`}
          >
            {allSaved ? <Check className="w-4 h-4" /> : <Download className="w-4 h-4" />}
            <span>
              {savingAll
                ? savingProgress || 'Menyimpan...'
                : allSaved
                  ? 'TERSIMPAN SEMUA ✓'
                  : 'SIMPAN SEMUA'}
            </span>
          </button>

          {/* 3-Column Grid (Paginated 20 items at a time, lightweight cached 300px thumbnails only) */}
          <div className="grid grid-cols-3 gap-2.5">
            {visibleItems.map((item) => {
              const rawDuration = item.durationSec ?? durationsById[item.id];
              const durationText = formatThumbnailDuration(rawDuration);
              const isSaved = Boolean(savedIds[item.id]);
              const isSaving = Boolean(savingIds[item.id]);
              const isIncomplete = item.sizeBytes <= 0;

              return (
                <div
                  key={item.id}
                  onClick={() => void handleOpenStatusItem(item)}
                  onContextMenu={(e) => {
                    if (!onExcludeAutoSvCreator) return;
                    e.preventDefault();
                    setContextItem(item);
                  }}
                  onTouchStart={() => startLongPress(item)}
                  onTouchEnd={cancelLongPress}
                  onTouchCancel={cancelLongPress}
                  onTouchMove={cancelLongPress}
                  onMouseDown={() => startLongPress(item)}
                  onMouseUp={cancelLongPress}
                  onMouseLeave={cancelLongPress}
                  className="relative group rounded-[12px] bg-[#121212] border border-[#222222] overflow-hidden aspect-[3/4] hover:border-[#444444] transition-colors cursor-pointer flex flex-col justify-between select-none"
                >
                  <div className="absolute inset-0 bg-[#0A0A0A] flex items-center justify-center overflow-hidden pointer-events-none">
                    {isIncomplete ? (
                      <div className="p-2 text-center">
                        <p className="text-[10px] text-[#AAAAAA] leading-snug">
                          Tonton status di WhatsApp sampai habis agar bisa tersimpan
                        </p>
                      </div>
                    ) : item.isVideo ? (
                      <VideoThumbnail
                        item={item}
                        className="w-full h-full object-cover pointer-events-none"
                        onDurationDetected={(dur) => {
                          if (
                            Number.isFinite(dur) &&
                            dur > 0 &&
                            item.durationSec == null &&
                            durationsById[item.id] == null
                          ) {
                            setDurationsById((prev) => ({ ...prev, [item.id]: dur }));
                          }
                        }}
                      />
                    ) : (
                      <PhotoThumbnail
                        item={item}
                        className="w-full h-full object-cover pointer-events-none"
                      />
                    )}
                  </div>

                  {/* Top-Right Download Button (solid bg, zero blur) */}
                  <div className="absolute top-2 right-2 z-10">
                    <button
                      type="button"
                      disabled={isSaving}
                      aria-label={isSaved ? 'Tersimpan' : 'Unduh'}
                      onClick={(e) => void handleSaveSingle(item, e)}
                      className={`w-8 h-8 rounded-full border flex items-center justify-center cursor-pointer ${
                        isSaved
                          ? 'bg-emerald-600 border-emerald-400 text-white'
                          : 'bg-[#0A0A0A]/90 border-[#333333] text-white hover:bg-[#1A1A1A]'
                      }`}
                    >
                      {isSaved ? <Check className="w-4 h-4" /> : <Download className="w-4 h-4" />}
                    </button>
                  </div>

                  {/* Video overlays or bottom badges (solid bg, zero blur) */}
                  {item.isVideo ? (
                    <>
                      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                        <div className="w-9 h-9 rounded-full bg-[#0A0A0A]/85 border border-white/30 flex items-center justify-center text-white">
                          <Play className="w-4 h-4 fill-white ml-0.5" />
                        </div>
                      </div>
                      <div className="absolute bottom-2 left-2 z-10">
                        <span className="px-1.5 py-0.5 rounded bg-[#0A0A0A]/90 text-[9px] font-mono font-bold text-white tracking-wide">
                          VIDEO
                        </span>
                      </div>
                      <div className="absolute bottom-2 right-2 z-10">
                        <span className="px-1.5 py-0.5 rounded bg-[#0A0A0A]/90 text-[9px] font-mono font-bold text-white tracking-wider">
                          {durationText}
                        </span>
                      </div>
                    </>
                  ) : (
                    <div className="absolute bottom-2 left-2 z-10">
                      <span className="px-1.5 py-0.5 rounded bg-[#0A0A0A]/90 text-[9px] font-mono font-bold text-white tracking-wide">
                        FOTO
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Pagination Sentinel / Load More */}
          {canLoadMore && (
            <div ref={loadMoreSentinelRef} className="pt-2 flex justify-center">
              <button
                type="button"
                disabled={loadingMore}
                onClick={() => {
                  if (hasMoreClientItems) {
                    setVisibleLimit((prev) => prev + STATUS_PAGE_SIZE);
                  } else if (hasMore && onLoadMore) {
                    setVisibleLimit((prev) => prev + STATUS_PAGE_SIZE);
                    void onLoadMore();
                  }
                }}
                className="h-10 px-5 rounded-xl bg-[#121212] border border-[#262626] text-xs font-semibold text-white hover:bg-[#1A1A1A] cursor-pointer disabled:opacity-50"
              >
                {loadingMore ? 'Memuat status lainnya...' : 'Muat lebih banyak'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Long-press Action Dialog: Jangan Auto-Save orang ini */}
      {contextItem && onExcludeAutoSvCreator && (
        <div
          onClick={() => setContextItem(null)}
          className="fixed inset-0 z-50 bg-black/85 flex items-end sm:items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-[20px] bg-[#121212] border border-[#262626] p-5 space-y-4"
          >
            <div>
              <p className="text-[11px] font-mono text-[#888888] tracking-wider">
                OPSI AUTO SV STATUS
              </p>
              <h2 className="text-base font-bold text-white mt-0.5 truncate">
                {deriveStatusCreatorName(contextItem)}
              </h2>
            </div>

            <button
              type="button"
              onClick={() => {
                const creator = deriveStatusCreatorName(contextItem);
                onExcludeAutoSvCreator(creator);
                setContextItem(null);
                onShowToast(`Auto SV tidak akan menyimpan status ${creator}`);
              }}
              className="w-full h-12 rounded-xl bg-[#0A0A0A] border border-[#FF6B00]/45 text-[#FF6B00] text-xs font-bold flex items-center justify-center gap-2 hover:bg-[#FF6B00]/10 cursor-pointer"
            >
              <EyeOff className="w-4 h-4" />
              <span>Jangan Auto-Save orang ini</span>
            </button>

            <button
              type="button"
              onClick={() => setContextItem(null)}
              className="w-full h-10 rounded-xl text-xs font-semibold text-[#AAAAAA] hover:bg-[#1A1A1A] cursor-pointer"
            >
              Tutup
            </button>
          </div>
        </div>
      )}

      {/* Fullscreen Video Player Modal */}
      {selectedItem && selectedItem.isVideo && (
        <VideoPlayerModal
          item={selectedItem}
          onClose={() => setSelectedItem(null)}
          onShowToast={onShowToast}
        />
      )}

      {/* Fullscreen Zoomable Photo Lightbox (Full resolution loads ONLY when opened) */}
      {selectedItem && !selectedItem.isVideo && (
        <div className="fixed inset-0 z-50 bg-[#0A0A0A] flex flex-col justify-between p-4">
          <div className="flex items-center justify-between border-b border-[#222222] pb-3">
            <div className="min-w-0">
              <p className="text-sm font-bold text-white truncate">
                {selectedItem.name}
              </p>
              <p className="text-[11px] font-mono text-[#888888]">
                {formatIndonesianTimestamp(selectedItem.lastModifiedMs)} · {Math.round(selectedItem.sizeBytes / 1024)} KB
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedItem(null)}
              aria-label="Tutup"
              className="w-10 h-10 rounded-full bg-[#121212] border border-[#262626] flex items-center justify-center text-white hover:bg-[#181818] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 flex items-center justify-center overflow-hidden my-4">
            <ZoomableImage src={selectedItem.dataUrl} alt={selectedItem.name} />
          </div>

          <div className="w-full max-w-lg mx-auto grid grid-cols-2 gap-3 pt-2">
            <button
              type="button"
              disabled={Boolean(savingIds[selectedItem.id])}
              onClick={() => void handleSaveSingle(selectedItem)}
              className={`h-12 rounded-xl font-bold text-xs flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap transition-colors ${
                savedIds[selectedItem.id]
                  ? 'bg-emerald-600 text-white'
                  : 'bg-white text-black hover:bg-neutral-200'
              }`}
            >
              <Download className="w-4 h-4" />
              <span>
                {savingIds[selectedItem.id]
                  ? 'MENYIMPAN...'
                  : savedIds[selectedItem.id]
                    ? 'TERSIMPAN ✓'
                    : 'SIMPAN'}
              </span>
            </button>

            <button
              type="button"
              onClick={async () => {
                const res = await shareMediaItem(selectedItem);
                onShowToast(res.message);
              }}
              className="h-12 rounded-xl bg-[#121212] border border-[#262626] text-white font-bold text-xs flex items-center justify-center gap-2 hover:bg-[#1a1a1a] cursor-pointer whitespace-nowrap"
            >
              <Share2 className="w-4 h-4" />
              <span>BAGIKAN</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default StatusScreen;
