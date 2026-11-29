import React, { useMemo, useRef, useState } from 'react';
import {
  Download,
  FolderPlus,
  Play,
  RefreshCw,
  Share2,
  X,
} from 'lucide-react';
import { LocalMediaItem } from '../types/saverly';
import { downloadMediaItem, shareMediaItem } from '../utils/mediaStore';

type MediaFilter = 'ALL' | 'PHOTO' | 'VIDEO';

interface MediaGalleryScreenProps {
  title: string;
  emptyTitle: string;
  emptySubtitle: string;
  items: LocalMediaItem[];
  mediaPermGranted: boolean;
  mediaFolderEnabled: boolean;
  isStatusTab?: boolean;
  onFilesSelected: (files: FileList, isStatus?: boolean) => void;
  onRefresh: () => void;
  onShowToast: (msg: string) => void;
}

const FILTER_TABS: { key: MediaFilter; label: string }[] = [
  { key: 'ALL', label: 'Semua' },
  { key: 'PHOTO', label: 'Foto' },
  { key: 'VIDEO', label: 'Video' },
];

export const MediaGalleryScreen: React.FC<MediaGalleryScreenProps> = ({
  title,
  emptyTitle,
  emptySubtitle,
  items,
  mediaPermGranted,
  mediaFolderEnabled,
  isStatusTab,
  onFilesSelected,
  onRefresh,
  onShowToast,
}) => {
  const [filter, setFilter] = useState<MediaFilter>('ALL');
  const [selectedItem, setSelectedItem] = useState<LocalMediaItem | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => {
    return items.filter((item) => {
      if (filter === 'ALL') return true;
      if (filter === 'PHOTO') return !item.isVideo;
      return item.isVideo;
    });
  }, [items, filter]);

  const handleTriggerFilePicker = () => {
    fileInputRef.current?.click();
  };

  return (
    <div className="space-y-3">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,video/*"
        multiple
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onFilesSelected(e.target.files, isStatusTab);
          }
          e.target.value = '';
        }}
        className="hidden"
      />

      {/* Header */}
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-[22px] font-bold text-white">{title}</h1>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleTriggerFilePicker}
            className="h-[40px] px-3 rounded-[10px] bg-[#121212] border border-[#262626] flex items-center gap-2 text-xs font-semibold text-white hover:bg-[#181818] cursor-pointer whitespace-nowrap"
          >
            <FolderPlus className="w-4 h-4" />
            <span>Pilih Media</span>
          </button>

          <button
            type="button"
            onClick={onRefresh}
            aria-label="Muat ulang"
            title="Muat ulang"
            className="w-[40px] h-[40px] rounded-[10px] bg-[#121212] border border-[#262626] flex items-center justify-center text-white hover:bg-[#181818] cursor-pointer shrink-0"
          >
            <RefreshCw className="w-[18px] h-[18px]" />
          </button>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="grid grid-cols-3 gap-2">
        {FILTER_TABS.map((tab) => {
          const active = filter === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
              className={`min-h-[40px] rounded-[10px] border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap px-2 ${
                active
                  ? 'bg-white text-black border-white'
                  : 'bg-[#121212] text-[#888888] border-[#262626] hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Body states */}
      {!mediaPermGranted ? (
        <div className="rounded-2xl bg-[#121212] border border-[#262626] p-8 text-center flex flex-col items-center justify-center min-h-[280px]">
          <p className="text-[15px] font-bold text-white">
            Izin Media Diperlukan
          </p>
          <p className="mt-1.5 text-xs text-[#888888] max-w-md leading-relaxed">
            Pilih folder atau file foto & video WhatsApp agar SAVERLY dapat menampilkan status dan media secara lokal di browser Anda.
          </p>
          <button
            type="button"
            onClick={handleTriggerFilePicker}
            className="mt-4 h-11 px-5 rounded-xl bg-white text-black font-bold text-xs hover:bg-neutral-200 cursor-pointer whitespace-nowrap"
          >
            IZINKAN AKSES MEDIA
          </button>
        </div>
      ) : !mediaFolderEnabled ? (
        <div className="rounded-2xl bg-[#121212] border border-[#262626] p-8 text-center flex items-center justify-center min-h-[280px]">
          <p className="text-[13px] text-[#888888]">
            Akses folder media sedang dimatikan di Pengaturan.
          </p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl bg-[#121212] border border-[#262626] p-8 text-center flex flex-col items-center justify-center min-h-[280px]">
          <p className="text-[15px] font-semibold text-white">{emptyTitle}</p>
          <p className="mt-1.5 text-xs text-[#888888] max-w-md leading-relaxed">
            {emptySubtitle}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-2">
          {filtered.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSelectedItem(item)}
              className="relative aspect-square rounded-xl bg-[#121212] border border-[#262626] overflow-hidden group cursor-pointer focus-visible:outline-2 focus-visible:outline-white"
            >
              {item.isVideo ? (
                <video
                  src={item.dataUrl}
                  muted
                  playsInline
                  preload="metadata"
                  className="w-full h-full object-cover"
                />
              ) : (
                <img
                  src={item.dataUrl}
                  alt={item.name}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                />
              )}

              {item.isVideo && (
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                  <div className="w-[30px] h-[30px] rounded-full bg-black/65 flex items-center justify-center">
                    <Play className="w-[16px] h-[16px] text-white fill-white" />
                  </div>
                </div>
              )}
            </button>
          ))}
        </div>
      )}

      {/* Fullscreen Lightbox Dialog */}
      {selectedItem && (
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
            {selectedItem.isVideo ? (
              <video
                src={selectedItem.dataUrl}
                controls
                autoPlay
                className="max-h-full max-w-full rounded-xl"
              />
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
                onClick={() => {
                  const msg = downloadMediaItem(selectedItem);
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
