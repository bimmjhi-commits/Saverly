import React, { useMemo, useRef, useState } from 'react';
import {
  Download,
  FolderPlus,
  Play,
  RefreshCw,
  Share2,
  Video,
  X,
} from 'lucide-react';
import { LocalMediaItem } from '../types/saverly';
import { downloadMediaItem, shareMediaItem } from '../utils/mediaStore';

type StatusFilter = 'ALL' | 'PHOTO' | 'VIDEO';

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
  const [filter, setFilter] = useState<StatusFilter>('ALL');
  const [selectedItem, setSelectedItem] = useState<LocalMediaItem | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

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

  const handleTriggerFolderPicker = () => {
    folderInputRef.current?.click();
  };

  return (
    <div className="space-y-3 min-h-[70vh]">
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

      <input
        ref={folderInputRef}
        type="file"
        {...({ webkitdirectory: '' } as React.HTMLAttributes<HTMLInputElement>)}
        multiple
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onFilesSelected(e.target.files, true);
            onShowToast('Folder .Statuses berhasil dipindai.');
          }
          e.target.value = '';
        }}
        className="hidden"
      />

      {/* Header */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-4">
          <div>
            {isStatusTab && (
              <p className="text-[10px] font-mono text-[#888888] tracking-[0.15em]">
                STATUS WHATSAPP
              </p>
            )}
            <h1 className="text-[22px] font-bold text-white">{title}</h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isStatusTab && (
              <button
                type="button"
                onClick={handleTriggerFolderPicker}
                className="h-[40px] px-3 rounded-xl bg-[#0A0A0A] border border-[#222222] flex items-center gap-2 text-xs font-semibold text-white hover:bg-[#181818] cursor-pointer whitespace-nowrap"
              >
                <FolderPlus className="w-4 h-4" />
                <span>Pilih Folder .Statuses</span>
              </button>
            )}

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

        {/* 2 Pill Tabs */}
        <div className="flex items-center gap-2">
          {(
            [
              ['ALL', 'Semua'],
              ['PHOTO', 'Foto'],
              ['VIDEO', 'Video'],
            ] as const
          ).map(([key, label]) => {
            const active = filter === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`px-5 py-2 rounded-full text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-white text-black font-bold'
                    : 'bg-[#1A1A1A] text-[#888888] hover:text-white'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Body States */}
      {!mediaPermGranted && isStatusTab ? (
        <div className="rounded-[16px] bg-[#0A0A0A] border border-[#222222] p-8 text-center flex flex-col items-center justify-center min-h-[280px]">
          <p className="text-[15px] font-bold text-white">
            Akses Penyimpanan Diperlukan
          </p>
          <p className="mt-1.5 text-xs text-[#888888] max-w-md leading-relaxed">
            Berikan izin akses file / pilih folder .Statuses WhatsApp untuk memindai status secara lokal.
          </p>
          <div className="mt-4 flex flex-wrap gap-2 justify-center">
            <button
              type="button"
              onClick={handleTriggerFolderPicker}
              className="h-11 px-5 rounded-xl bg-white text-black font-bold text-xs hover:bg-neutral-200 cursor-pointer whitespace-nowrap"
            >
              PILIH FOLDER .STATUSES MANUAL
            </button>
          </div>
        </div>
      ) : !mediaFolderEnabled ? (
        <div className="rounded-[16px] bg-[#0A0A0A] border border-[#222222] p-8 text-center flex items-center justify-center min-h-[280px]">
          <p className="text-[13px] text-[#888888]">
            Akses folder media sedang dimatikan di Pengaturan.
          </p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-[16px] bg-[#0A0A0A] border border-[#222222] p-8 text-center flex flex-col items-center justify-center min-h-[280px]">
          <p className="text-[15px] font-semibold text-white">
            {isStatusTab
              ? 'Belum ada status yang dilihat. Buka WhatsApp dan tonton status sampai habis, lalu refresh di sini.'
              : emptyTitle}
          </p>
          <p className="mt-1.5 text-xs text-[#888888] max-w-md leading-relaxed">
            {!isStatusTab && emptySubtitle}
          </p>
          <div className="mt-4 flex items-center gap-2">
            <button
              type="button"
              onClick={onRefresh}
              className="h-10 px-4 rounded-xl bg-white text-black font-bold text-xs hover:bg-neutral-200 cursor-pointer whitespace-nowrap"
            >
              Refresh
            </button>
            {isStatusTab && (
              <button
                type="button"
                onClick={handleTriggerFolderPicker}
                className="h-10 px-4 rounded-xl bg-[#1A1A1A] border border-[#262626] text-white font-semibold text-xs hover:bg-[#222222] cursor-pointer whitespace-nowrap"
              >
                Pilih Folder .Statuses Manual
              </button>
            )}
          </div>
        </div>
      ) : isStatusTab ? (
        <div className="space-y-3">
          {filtered.map((item) => {
            const timeStr = formatIndonesianTimestamp(item.lastModifiedMs);
            const initial = item.name ? item.name.charAt(0).toUpperCase() : 'S';

            return (
              <div
                key={item.id}
                onClick={() => setSelectedItem(item)}
                className="rounded-[16px] bg-[#0A0A0A] border border-[#222222] p-3 flex items-start gap-3 hover:border-[#333333] transition-colors cursor-pointer"
              >
                {/* Left: Avatar 52dp */}
                <div className="w-[52px] h-[52px] rounded-full bg-[#1A1A1A] border border-[#262626] flex items-center justify-center text-white font-bold text-lg shrink-0 overflow-hidden relative">
                  {item.isVideo ? (
                    <>
                      <video
                        src={item.dataUrl}
                        muted
                        playsInline
                        preload="metadata"
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                        <Play className="w-4 h-4 text-white fill-white" />
                      </div>
                    </>
                  ) : item.dataUrl ? (
                    <img
                      src={item.dataUrl}
                      alt={item.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span>{initial}</span>
                  )}
                </div>

                {/* Middle: Content */}
                <div className="flex-1 min-w-0 flex flex-col justify-center py-0.5 space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[15px] font-bold text-white truncate">
                      {item.name}
                    </p>
                    <span className="text-[11px] font-mono text-[#888888] shrink-0">
                      {timeStr}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 text-xs text-white/80">
                    {item.isVideo ? (
                      <Video className="w-3.5 h-3.5 text-[#888888] shrink-0" />
                    ) : null}
                    <span className="truncate">
                      {item.isVideo ? 'Status WhatsApp (Video)' : 'Status WhatsApp (Foto)'}
                    </span>
                  </div>

                  <p className="text-[11px] font-mono text-[#888888]">
                    {Math.round(item.sizeBytes / 1024)} KB
                  </p>
                </div>
              </div>
            );
          })}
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
