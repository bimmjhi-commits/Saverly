import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Download,
  FileText,
  Film,
  FolderPlus,
  Image as ImageIcon,
  Mic,
  Music,
  Play,
  RefreshCw,
  Share2,
  Sticker,
  User,
  Video,
  X,
} from 'lucide-react';
import { LocalMediaItem } from '../types/saverly';
import { isNativeAndroid, openNativeVideoPlayer } from '../services/nativeBridge';
import { saveMediaItemResult, shareMediaItem } from '../utils/mediaStore';
import { VideoPlayerModal } from './VideoPlayerModal';
import { PhotoThumbnail, VideoThumbnail } from './VideoThumbnail';
import { ZoomableImage } from './ZoomableImage';

export type MediaCategoryType =
  | 'PHOTO'
  | 'VIDEO'
  | 'STICKER'
  | 'GIF'
  | 'AUDIO'
  | 'VOICE'
  | 'DOC'
  | 'PROFILE';

type CoreMediaTab = 'ALL' | 'PHOTO' | 'VIDEO' | 'STICKER';

interface MediaGalleryScreenProps {
  emptyTitle: string;
  emptySubtitle: string;
  items: LocalMediaItem[];
  mediaPermGranted: boolean;
  mediaFolderEnabled: boolean;
  onFilesSelected: (files: FileList, isStatus?: boolean) => void;
  onRefresh: () => Promise<number | void> | void;
  onShowToast: (msg: string) => void;
}

const CATEGORY_CARDS: {
  key: MediaCategoryType;
  label: string;
  Icon: React.FC<{ className?: string }>;
}[] = [
  { key: 'PHOTO', label: 'Foto', Icon: ImageIcon },
  { key: 'VIDEO', label: 'Video', Icon: Video },
  { key: 'STICKER', label: 'Stiker', Icon: Sticker },
  { key: 'GIF', label: 'GIF', Icon: Film },
  { key: 'AUDIO', label: 'Audio', Icon: Music },
  { key: 'VOICE', label: 'Voice Note', Icon: Mic },
  { key: 'DOC', label: 'Dokumen', Icon: FileText },
  { key: 'PROFILE', label: 'Foto Profil', Icon: User },
];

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

function formatThumbnailDuration(seconds?: number): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return '';
  const totalSecs = Math.floor(seconds);
  const mins = Math.floor(totalSecs / 60);
  const secs = totalSecs % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function classifyMediaItem(item: LocalMediaItem): MediaCategoryType {
  const lowerName = (item.name || '').toLowerCase();
  const lowerPath = (item.filePath || '').toLowerCase();
  const mime = (item.mimeType || '').toLowerCase();

  // Strict extension priority: .webp = STICKER, .mp4/.mkv/.3gp/.webm = VIDEO, .jpg/.jpeg/.png = PHOTO
  if (
    lowerName.endsWith('.webp') ||
    lowerPath.endsWith('.webp') ||
    mime.includes('webp') ||
    item.category === 'STICKER' ||
    lowerPath.includes('whatsapp stickers') ||
    lowerPath.includes('whatsapp business stickers') ||
    lowerPath.includes('.stickers') ||
    lowerPath.includes('/stickers')
  ) {
    return 'STICKER';
  }
  if (
    item.isVideo ||
    item.category === 'VIDEO' ||
    mime.startsWith('video/') ||
    /\.(mp4|mkv|3gp|webm)$/i.test(lowerName)
  ) {
    return 'VIDEO';
  }
  if (mime.includes('gif') || lowerName.endsWith('.gif')) return 'GIF';
  if (
    mime.includes('ogg') ||
    lowerName.endsWith('.opus') ||
    lowerName.endsWith('.oga') ||
    lowerName.endsWith('.ogg')
  ) {
    return 'VOICE';
  }
  if (mime.includes('audio')) return 'AUDIO';
  if (
    mime.includes('pdf') ||
    mime.includes('document') ||
    lowerName.endsWith('.pdf') ||
    lowerName.endsWith('.doc') ||
    lowerName.endsWith('.docx') ||
    lowerName.endsWith('.txt') ||
    lowerName.endsWith('.xls')
  ) {
    return 'DOC';
  }
  if (item.category === 'PROFILE' || lowerName.includes('profile') || lowerName.includes('avatar')) {
    return 'PROFILE';
  }
  if (item.category) return item.category;
  return 'PHOTO';
}

function getTargetSubFolderForCategory(cat: MediaCategoryType): string {
  if (cat === 'STICKER') return 'SAVERLY/Stickers';
  if (cat === 'VIDEO') return 'SAVERLY/Video';
  return 'SAVERLY/Foto';
}

export const MediaGalleryScreen: React.FC<MediaGalleryScreenProps> = ({
  emptyTitle,
  emptySubtitle,
  items,
  mediaPermGranted,
  mediaFolderEnabled,
  onFilesSelected,
  onRefresh,
  onShowToast,
}) => {
  const [selectedCategory, setSelectedCategory] =
    useState<MediaCategoryType | null>(null);
  const [mediaFilterTab, setMediaFilterTab] = useState<CoreMediaTab>('PHOTO');
  const [selectedItem, setSelectedItem] = useState<LocalMediaItem | null>(null);
  const [durationsById, setDurationsById] = useState<Record<string, number>>({});
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});
  const [savingIds, setSavingIds] = useState<Record<string, boolean>>({});
  const [refreshing, setRefreshing] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const groupedItems = useMemo(() => {
    const map: Record<MediaCategoryType, LocalMediaItem[]> = {
      PHOTO: [],
      VIDEO: [],
      STICKER: [],
      GIF: [],
      AUDIO: [],
      VOICE: [],
      DOC: [],
      PROFILE: [],
    };

    if (!mediaPermGranted || !mediaFolderEnabled) {
      return map;
    }

    for (const item of items) {
      const cat = classifyMediaItem(item);
      map[cat].push(item);
    }
    return map;
  }, [items, mediaPermGranted, mediaFolderEnabled]);

  const isCoreMediaDetail =
    selectedCategory === 'PHOTO' ||
    selectedCategory === 'VIDEO' ||
    selectedCategory === 'STICKER';

  const activeCategoryMeta = selectedCategory
    ? CATEGORY_CARDS.find((c) => c.key === selectedCategory) ?? null
    : null;

  const activeItems = useMemo(() => {
    if (!selectedCategory) return [];
    if (isCoreMediaDetail) {
      if (mediaFilterTab === 'ALL') {
        return [
          ...groupedItems.PHOTO,
          ...groupedItems.VIDEO,
          ...groupedItems.STICKER,
        ].sort((a, b) => b.lastModifiedMs - a.lastModifiedMs);
      }
      if (mediaFilterTab === 'PHOTO') return groupedItems.PHOTO;
      if (mediaFilterTab === 'VIDEO') return groupedItems.VIDEO;
      return groupedItems.STICKER;
    }
    return groupedItems[selectedCategory];
  }, [selectedCategory, isCoreMediaDetail, mediaFilterTab, groupedItems]);

  const handleManualRefresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      const count = await onRefresh();
      onShowToast(
        typeof count === 'number'
          ? `Media diperbarui (${count} file)`
          : 'Media diperbarui'
      );
    } catch {
      onShowToast('Gagal memuat ulang folder media.');
    } finally {
      setRefreshing(false);
    }
  };

  const handleTriggerFilePicker = () => {
    fileInputRef.current?.click();
  };

  const handleOpenItem = async (item: LocalMediaItem) => {
    if (item.isVideo && isNativeAndroid()) {
      const nativePath = item.filePath || item.dataUrl;
      if (!nativePath) {
        onShowToast('File belum ditemukan, buka WhatsApp dulu agar file ter-download');
        return;
      }
      const opened = await openNativeVideoPlayer(
        nativePath,
        item.name,
        item.thumbnailUrl
      );
      if (opened) return;
    }
    if (!item.dataUrl && !item.filePath) {
      onShowToast('File belum ditemukan, buka WhatsApp dulu agar file ter-download');
      return;
    }
    setSelectedItem(item);
  };

  const handleSaveItem = async (
    e: React.MouseEvent,
    item: LocalMediaItem
  ) => {
    e.stopPropagation();
    if (savingIds[item.id]) return;
    setSavingIds((prev) => ({ ...prev, [item.id]: true }));
    try {
      const cat = classifyMediaItem(item);
      const res = await saveMediaItemResult(item, getTargetSubFolderForCategory(cat));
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

  const isVideoGridView =
    selectedCategory === 'VIDEO' && mediaFilterTab === 'VIDEO';

  return (
    <div className="space-y-4 min-h-[70vh]">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,video/*,audio/*,.webp,.gif,.opus,.ogg,.mp3,.m4a,.pdf,.doc,.docx,.txt,.xls,.xlsx,.ppt,.pptx"
        multiple
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onFilesSelected(e.target.files, false);
          }
          e.target.value = '';
        }}
        className="hidden"
      />

      {!selectedCategory ? (
        <>
          {/* Header */}
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-[11px] font-mono text-[#888888] tracking-[0.18em]">
                JELAJAH MEDIA
              </p>
              <h1 className="text-[22px] font-bold text-white">Media</h1>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleTriggerFilePicker}
                className="h-[40px] px-3 rounded-xl bg-[#0A0A0A] border border-[#222222] flex items-center gap-2 text-xs font-semibold text-white hover:bg-[#181818] cursor-pointer whitespace-nowrap"
              >
                <FolderPlus className="w-4 h-4" />
                <span>Pilih Media</span>
              </button>

              <button
                type="button"
                onClick={() => void handleManualRefresh()}
                aria-label="Refresh"
                title="Refresh"
                className="w-[40px] h-[40px] rounded-full bg-[#0A0A0A] border border-[#222222] flex items-center justify-center text-[#888888] hover:text-white cursor-pointer shrink-0"
              >
                <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin text-white' : ''}`} />
              </button>
            </div>
          </div>

          {/* Symmetrical 2-Column 8-Category Grid */}
          <div className="grid grid-cols-2 gap-3">
            {CATEGORY_CARDS.map(({ key, label, Icon }) => {
              const count = groupedItems[key].length;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setSelectedCategory(key);
                    if (key === 'PHOTO') setMediaFilterTab('PHOTO');
                    else if (key === 'VIDEO') setMediaFilterTab('VIDEO');
                    else if (key === 'STICKER') setMediaFilterTab('STICKER');
                  }}
                  className="rounded-[16px] bg-[#121212] border border-[#262626] hover:border-[#3A3A3A] p-4 min-h-[124px] flex flex-col justify-between text-left transition-colors cursor-pointer"
                >
                  <div className="w-8 h-8 rounded-lg bg-[#0A0A0A] border border-[#262626] flex items-center justify-center text-white">
                    <Icon className="w-4 h-4" />
                  </div>

                  <div className="pt-4">
                    <p className="text-[15px] font-bold text-white leading-tight">
                      {label}
                    </p>
                    <p className="mt-1 text-xs font-mono text-[#888888] tabular-nums">
                      {count} file
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </>
      ) : (
        <>
          {/* Category Detail Header */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setSelectedCategory(null)}
                aria-label="Kembali ke kategori Media"
                className="w-[40px] h-[40px] rounded-full bg-[#121212] border border-[#262626] flex items-center justify-center text-white hover:bg-[#181818] cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <div className="min-w-0">
                <p className="text-[10px] font-mono text-[#888888] tracking-[0.15em]">
                  JELAJAH MEDIA
                </p>
                <h1 className="text-[20px] font-bold text-white truncate">
                  {isCoreMediaDetail
                    ? mediaFilterTab === 'ALL'
                      ? 'Semua Media'
                      : mediaFilterTab === 'PHOTO'
                        ? 'Foto'
                        : mediaFilterTab === 'VIDEO'
                          ? 'Video'
                          : 'Stiker'
                    : (activeCategoryMeta?.label ?? 'Media')}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleTriggerFilePicker}
                className="h-[40px] px-3 rounded-xl bg-[#0A0A0A] border border-[#222222] flex items-center gap-2 text-xs font-semibold text-white hover:bg-[#181818] cursor-pointer whitespace-nowrap"
              >
                <FolderPlus className="w-4 h-4" />
                <span>Tambah</span>
              </button>

              <button
                type="button"
                onClick={() => void handleManualRefresh()}
                aria-label="Refresh"
                title="Refresh"
                className="w-[40px] h-[40px] rounded-full bg-[#0A0A0A] border border-[#222222] flex items-center justify-center text-[#888888] hover:text-white cursor-pointer shrink-0"
              >
                <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin text-white' : ''}`} />
              </button>
            </div>
          </div>

          {/* 4-Tab Separated Filter: Semua / Foto / Video / Stiker */}
          {isCoreMediaDetail && (
            <div className="grid grid-cols-4 gap-1.5">
              {(
                [
                  { id: 'ALL', label: 'Semua' },
                  { id: 'PHOTO', label: 'Foto' },
                  { id: 'VIDEO', label: 'Video' },
                  { id: 'STICKER', label: 'Stiker' },
                ] as const
              ).map(({ id, label }) => {
                const active = mediaFilterTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setMediaFilterTab(id);
                      if (id === 'PHOTO') setSelectedCategory('PHOTO');
                      if (id === 'VIDEO') setSelectedCategory('VIDEO');
                      if (id === 'STICKER') setSelectedCategory('STICKER');
                    }}
                    className={`h-9 rounded-full text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-white text-black font-bold'
                        : 'bg-[#1A1A1A] text-[#888888] hover:text-white border border-[#262626]'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          )}

          {/* Category Body */}
          {!mediaFolderEnabled ? (
            <div className="rounded-[16px] bg-[#0A0A0A] border border-[#222222] p-8 text-center flex items-center justify-center min-h-[260px]">
              <p className="text-[13px] text-[#888888]">
                Akses folder media sedang dimatikan di Pengaturan.
              </p>
            </div>
          ) : activeItems.length === 0 ? (
            <div className="rounded-[16px] bg-[#0A0A0A] border border-[#222222] p-8 text-center flex flex-col items-center justify-center min-h-[260px]">
              <p className="text-[15px] font-semibold text-white">
                {selectedCategory === 'PHOTO' || selectedCategory === 'VIDEO'
                  ? emptyTitle
                  : `Belum ada file ${activeCategoryMeta?.label ?? ''}`}
              </p>
              <p className="mt-1.5 text-xs text-[#888888] max-w-md leading-relaxed">
                {emptySubtitle}
              </p>
              <div className="mt-4 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleManualRefresh()}
                  className="h-10 px-4 rounded-xl bg-white text-black font-bold text-xs hover:bg-neutral-200 cursor-pointer whitespace-nowrap"
                >
                  Refresh
                </button>
                <button
                  type="button"
                  onClick={handleTriggerFilePicker}
                  className="h-10 px-4 rounded-xl bg-[#1A1A1A] border border-[#262626] text-white font-semibold text-xs hover:bg-[#222222] cursor-pointer whitespace-nowrap"
                >
                  Pilih File Media
                </button>
              </div>
            </div>
          ) : isVideoGridView ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {activeItems.map((item) => {
                const rawDuration = item.durationSec ?? durationsById[item.id];
                const durationText = formatThumbnailDuration(rawDuration);
                const timeStr = formatIndonesianTimestamp(item.lastModifiedMs);
                const isSaved = Boolean(savedIds[item.id]);
                const isSaving = Boolean(savingIds[item.id]);

                return (
                  <div
                    key={item.id}
                    onClick={() => void handleOpenItem(item)}
                    className="rounded-[16px] bg-[#0A0A0A] border border-[#222222] overflow-hidden hover:border-[#333333] transition-colors cursor-pointer flex flex-col"
                  >
                    <div className="relative aspect-square bg-[#121212] overflow-hidden">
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
                            setDurationsById((prev) => ({
                              ...prev,
                              [item.id]: dur,
                            }));
                          }
                        }}
                      />
                      <div className="absolute inset-0 bg-black/30 flex items-center justify-center pointer-events-none">
                        <div className="w-11 h-11 rounded-full bg-black/70 border border-white/25 flex items-center justify-center text-white">
                          <Play className="w-5 h-5 fill-white ml-0.5" />
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={(e) => void handleSaveItem(e, item)}
                        className={`absolute top-2 right-2 z-20 px-2 py-1 rounded-full text-[10px] font-bold flex items-center gap-1 shadow cursor-pointer ${
                          isSaved
                            ? 'bg-emerald-600 text-white'
                            : 'bg-[#0A0A0A]/90 text-white hover:bg-[#1A1A1A]'
                        }`}
                      >
                        <Download className="w-3 h-3" />
                        <span>{isSaving ? '...' : isSaved ? 'Tersimpan ✓' : 'Simpan'}</span>
                      </button>
                      {durationText && (
                        <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/80 text-[10px] font-mono font-semibold text-white tabular-nums pointer-events-none">
                          {durationText}
                        </span>
                      )}
                    </div>

                    <div className="p-2.5 space-y-0.5">
                      <p className="text-xs font-semibold text-white truncate">
                        {item.name}
                      </p>
                      <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-[#888888]">
                        <span className="truncate">{timeStr}</span>
                        <span className="shrink-0">
                          {Math.round(item.sizeBytes / 1024)} KB
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-3">
              {activeItems.map((item) => {
                const timeStr = formatIndonesianTimestamp(item.lastModifiedMs);
                const itemCategory = classifyMediaItem(item);
                const isSticker = itemCategory === 'STICKER';
                const isVideo = itemCategory === 'VIDEO' || item.isVideo;
                const isVisual =
                  itemCategory === 'PHOTO' ||
                  isSticker ||
                  itemCategory === 'GIF' ||
                  itemCategory === 'PROFILE';
                const itemLabel =
                  CATEGORY_CARDS.find((c) => c.key === itemCategory)?.label ??
                  activeCategoryMeta?.label ??
                  'Media';
                const isSaved = Boolean(savedIds[item.id]);
                const isSaving = Boolean(savingIds[item.id]);

                return (
                  <div
                    key={item.id}
                    onClick={() => void handleOpenItem(item)}
                    className="rounded-[16px] bg-[#0A0A0A] border border-[#222222] p-3 flex items-center gap-3 hover:border-[#333333] transition-colors cursor-pointer"
                  >
                    <div
                      className={`w-[54px] h-[54px] flex items-center justify-center text-white shrink-0 overflow-hidden relative ${
                        isSticker
                          ? 'rounded-xl bg-transparent'
                          : 'rounded-xl bg-[#1A1A1A] border border-[#262626]'
                      }`}
                    >
                      {isVideo ? (
                        <>
                          <VideoThumbnail
                            item={item}
                            className="w-full h-full object-cover pointer-events-none"
                          />
                          <div className="absolute inset-0 bg-black/30 flex items-center justify-center">
                            <Play className="w-4 h-4 fill-white text-white" />
                          </div>
                        </>
                      ) : isVisual && item.dataUrl ? (
                        isSticker ? (
                          <img
                            src={item.dataUrl}
                            alt={item.name}
                            loading="lazy"
                            decoding="async"
                            className="w-full h-full object-contain bg-transparent"
                          />
                        ) : (
                          <PhotoThumbnail
                            item={item}
                            className="w-full h-full object-cover"
                          />
                        )
                      ) : itemCategory === 'AUDIO' ? (
                        <Music className="w-6 h-6 text-white" />
                      ) : itemCategory === 'VOICE' ? (
                        <Mic className="w-6 h-6 text-white" />
                      ) : (
                        <FileText className="w-6 h-6 text-white" />
                      )}
                    </div>

                    <div className="flex-1 min-w-0 flex flex-col justify-center py-0.5 space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[14px] font-bold text-white truncate">
                          {item.name}
                        </p>
                        <span className="text-[10px] font-mono text-[#888888] shrink-0">
                          {timeStr}
                        </span>
                      </div>
                      <p className="text-xs text-white/80 truncate">
                        {itemLabel} WhatsApp
                      </p>
                      <p className="text-[10px] font-mono text-[#888888]">
                        {Math.round(item.sizeBytes / 1024)} KB
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={(e) => void handleSaveItem(e, item)}
                      className={`h-9 px-3 rounded-xl text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer whitespace-nowrap ${
                        isSaved
                          ? 'bg-emerald-600 text-white'
                          : 'bg-white text-black hover:bg-neutral-200'
                      }`}
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{isSaving ? '...' : isSaved ? 'Tersimpan ✓' : 'Simpan'}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Fullscreen Video Player */}
      {selectedItem && selectedItem.isVideo && (
        <VideoPlayerModal
          item={selectedItem}
          onClose={() => setSelectedItem(null)}
          onShowToast={onShowToast}
        />
      )}

      {/* Non-Video Lightbox (Foto zoomable / Stiker transparan / Audio / Voice Note / Dokumen) */}
      {selectedItem && !selectedItem.isVideo && (
        <div
          className={`fixed inset-0 z-50 flex flex-col justify-between p-4 ${
            classifyMediaItem(selectedItem) === 'STICKER'
              ? 'bg-[#0A0A0A]'
              : 'bg-black/95'
          }`}
        >
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setSelectedItem(null)}
              aria-label="Tutup"
              className="w-11 h-11 rounded-full bg-[#121212] border border-[#262626] flex items-center justify-center text-white hover:bg-[#181818] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 flex items-center justify-center overflow-hidden my-4">
            {classifyMediaItem(selectedItem) === 'AUDIO' ||
            classifyMediaItem(selectedItem) === 'VOICE' ? (
              <div className="w-full max-w-md rounded-2xl bg-[#121212] border border-[#262626] p-6 space-y-4 text-center">
                <div className="w-14 h-14 mx-auto rounded-full bg-[#0A0A0A] border border-[#262626] flex items-center justify-center text-white">
                  {classifyMediaItem(selectedItem) === 'VOICE' ? (
                    <Mic className="w-6 h-6" />
                  ) : (
                    <Music className="w-6 h-6" />
                  )}
                </div>
                <p className="text-sm font-bold text-white truncate">
                  {selectedItem.name}
                </p>
                <audio
                  src={selectedItem.dataUrl}
                  controls
                  autoPlay
                  className="w-full"
                />
              </div>
            ) : classifyMediaItem(selectedItem) === 'DOC' ? (
              <div className="w-full max-w-md rounded-2xl bg-[#121212] border border-[#262626] p-6 space-y-3 text-center">
                <div className="w-14 h-14 mx-auto rounded-full bg-[#0A0A0A] border border-[#262626] flex items-center justify-center text-white">
                  <FileText className="w-6 h-6" />
                </div>
                <p className="text-sm font-bold text-white break-all">
                  {selectedItem.name}
                </p>
                <p className="text-xs font-mono text-[#888888]">
                  {Math.round(selectedItem.sizeBytes / 1024)} KB
                </p>
              </div>
            ) : (
              <ZoomableImage
                src={selectedItem.dataUrl}
                alt={selectedItem.name}
                transparent={classifyMediaItem(selectedItem) === 'STICKER'}
              />
            )}
          </div>

          <div className="w-full max-w-lg mx-auto space-y-2.5">
            <p className="text-xs font-mono text-[#888888] truncate">
              {selectedItem.name}
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={Boolean(savingIds[selectedItem.id])}
                onClick={(e) => void handleSaveItem(e, selectedItem)}
                className={`h-[46px] rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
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
                      : classifyMediaItem(selectedItem) === 'STICKER'
                        ? 'SIMPAN STIKER'
                        : 'SIMPAN'}
                </span>
              </button>

              <button
                type="button"
                onClick={async () => {
                  const res = await shareMediaItem(selectedItem);
                  onShowToast(res.message);
                }}
                className="h-[46px] rounded-xl bg-transparent border border-[#262626] text-white font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-[#181818] cursor-pointer whitespace-nowrap"
              >
                <Share2 className="w-4 h-4" />
                <span>BAGIKAN</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

