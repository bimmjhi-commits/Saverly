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
import { downloadMediaItem, shareMediaItem } from '../utils/mediaStore';
import { VideoPlayerModal } from './VideoPlayerModal';
import { StickerMakerModal } from './StickerMakerModal';

export type MediaCategoryType =
  | 'PHOTO'
  | 'VIDEO'
  | 'STICKER'
  | 'GIF'
  | 'AUDIO'
  | 'VOICE'
  | 'DOC'
  | 'PROFILE';

interface MediaGalleryScreenProps {
  emptyTitle: string;
  emptySubtitle: string;
  items: LocalMediaItem[];
  mediaPermGranted: boolean;
  mediaFolderEnabled: boolean;
  onFilesSelected: (files: FileList, isStatus?: boolean) => void;
  onSaveSticker: (name: string, dataUrl: string, mimeType: string) => Promise<void>;
  onRefresh: () => void;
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
  if (item.category) return item.category;

  const lowerName = item.name.toLowerCase();
  const mime = item.mimeType.toLowerCase();

  if (mime.includes('gif') || lowerName.endsWith('.gif')) return 'GIF';
  if (mime.includes('webp') || lowerName.endsWith('.webp')) return 'STICKER';
  if (item.isVideo) return 'VIDEO';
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
  if (lowerName.includes('profile') || lowerName.includes('avatar')) {
    return 'PROFILE';
  }
  return 'PHOTO';
}

export const MediaGalleryScreen: React.FC<MediaGalleryScreenProps> = ({
  emptyTitle,
  emptySubtitle,
  items,
  mediaPermGranted,
  mediaFolderEnabled,
  onFilesSelected,
  onSaveSticker,
  onRefresh,
  onShowToast,
}) => {
  const [selectedCategory, setSelectedCategory] =
    useState<MediaCategoryType | null>(null);
  const [selectedItem, setSelectedItem] = useState<LocalMediaItem | null>(null);
  const [showStickerMaker, setShowStickerMaker] = useState(false);
  const [durationsById, setDurationsById] = useState<Record<string, number>>({});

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

  const activeCategoryMeta = selectedCategory
    ? CATEGORY_CARDS.find((c) => c.key === selectedCategory) ?? null
    : null;
  const activeItems = selectedCategory ? groupedItems[selectedCategory] : [];

  const handleTriggerFilePicker = () => {
    fileInputRef.current?.click();
  };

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
                onClick={onRefresh}
                aria-label="Refresh"
                title="Refresh"
                className="w-[40px] h-[40px] rounded-full bg-[#0A0A0A] border border-[#222222] flex items-center justify-center text-[#888888] hover:text-white cursor-pointer shrink-0"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Wide Free Banner: BUAT STICKER (No Crown) */}
          <button
            type="button"
            onClick={() => setShowStickerMaker(true)}
            className="w-full h-14 px-4 rounded-[16px] bg-[#121212] border border-[#262626] hover:border-[#3A3A3A] flex items-center gap-3 text-left transition-colors cursor-pointer"
          >
            <div className="w-9 h-9 rounded-xl bg-[#0A0A0A] border border-[#262626] flex items-center justify-center text-white shrink-0">
              <Sticker className="w-5 h-5" />
            </div>
            <span className="text-sm font-extrabold tracking-wide text-white">
              BUAT STICKER
            </span>
          </button>

          {/* Symmetrical 2-Column 8-Category Grid (Vertical Scroll Only, Zero Locks) */}
          <div className="grid grid-cols-2 gap-3">
            {CATEGORY_CARDS.map(({ key, label, Icon }) => {
              const count = groupedItems[key].length;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSelectedCategory(key)}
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
                  {activeCategoryMeta?.label ?? 'Media'}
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
                onClick={onRefresh}
                aria-label="Refresh"
                title="Refresh"
                className="w-[40px] h-[40px] rounded-full bg-[#0A0A0A] border border-[#222222] flex items-center justify-center text-[#888888] hover:text-white cursor-pointer shrink-0"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>
          </div>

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
                  onClick={onRefresh}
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
          ) : selectedCategory === 'VIDEO' ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {activeItems.map((item) => {
                const rawDuration = item.durationSec ?? durationsById[item.id];
                const durationText = formatThumbnailDuration(rawDuration);
                const timeStr = formatIndonesianTimestamp(item.lastModifiedMs);

                return (
                  <div
                    key={item.id}
                    onClick={() => setSelectedItem(item)}
                    className="rounded-[16px] bg-[#0A0A0A] border border-[#222222] overflow-hidden hover:border-[#333333] transition-colors cursor-pointer flex flex-col"
                  >
                    <div className="relative aspect-square bg-[#121212] overflow-hidden">
                      <video
                        src={item.dataUrl}
                        muted
                        playsInline
                        preload="metadata"
                        onLoadedMetadata={(e) => {
                          const dur = e.currentTarget.duration;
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
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-black/30 flex items-center justify-center">
                        <div className="w-11 h-11 rounded-full bg-black/70 border border-white/25 flex items-center justify-center text-white">
                          <Play className="w-5 h-5 fill-white ml-0.5" />
                        </div>
                      </div>
                      {durationText && (
                        <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/80 text-[10px] font-mono font-semibold text-white tabular-nums">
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
                const isVisual =
                  selectedCategory === 'PHOTO' ||
                  selectedCategory === 'STICKER' ||
                  selectedCategory === 'GIF' ||
                  selectedCategory === 'PROFILE';

                return (
                  <div
                    key={item.id}
                    onClick={() => setSelectedItem(item)}
                    className="rounded-[16px] bg-[#0A0A0A] border border-[#222222] p-3 flex items-start gap-3 hover:border-[#333333] transition-colors cursor-pointer"
                  >
                    <div className="w-[52px] h-[52px] rounded-full bg-[#1A1A1A] border border-[#262626] flex items-center justify-center text-white shrink-0 overflow-hidden">
                      {isVisual && item.dataUrl ? (
                        <img
                          src={item.dataUrl}
                          alt={item.name}
                          className="w-full h-full object-cover"
                        />
                      ) : selectedCategory === 'AUDIO' ? (
                        <Music className="w-6 h-6 text-white" />
                      ) : selectedCategory === 'VOICE' ? (
                        <Mic className="w-6 h-6 text-white" />
                      ) : (
                        <FileText className="w-6 h-6 text-white" />
                      )}
                    </div>

                    <div className="flex-1 min-w-0 flex flex-col justify-center py-0.5 space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[15px] font-bold text-white truncate">
                          {item.name}
                        </p>
                        <span className="text-[11px] font-mono text-[#888888] shrink-0">
                          {timeStr}
                        </span>
                      </div>
                      <p className="text-xs text-white/80 truncate">
                        {activeCategoryMeta?.label ?? 'Media'} WhatsApp
                      </p>
                      <p className="text-[11px] font-mono text-[#888888]">
                        {Math.round(item.sizeBytes / 1024)} KB
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Free Sticker Maker Modal */}
      {showStickerMaker && (
        <StickerMakerModal
          existingPhotos={groupedItems.PHOTO}
          onSaveSticker={onSaveSticker}
          onClose={() => setShowStickerMaker(false)}
          onShowToast={onShowToast}
        />
      )}

      {/* Fullscreen Video Player */}
      {selectedItem && selectedItem.isVideo && (
        <VideoPlayerModal
          item={selectedItem}
          onClose={() => setSelectedItem(null)}
          onShowToast={onShowToast}
        />
      )}

      {/* Non-Video Lightbox (Foto / Stiker / GIF / Audio / Voice Note / Dokumen / Foto Profil) */}
      {selectedItem && !selectedItem.isVideo && (
        <div className="fixed inset-0 z-50 bg-black/95 flex flex-col justify-between p-4">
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
              <img
                src={selectedItem.dataUrl}
                alt={selectedItem.name}
                className="max-h-full max-w-full object-contain rounded-xl"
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
                onClick={async () => {
                  const msg = await downloadMediaItem(selectedItem);
                  onShowToast(msg);
                }}
                className="h-[46px] rounded-xl bg-white text-black font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-neutral-200 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                <span>SIMPAN</span>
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
