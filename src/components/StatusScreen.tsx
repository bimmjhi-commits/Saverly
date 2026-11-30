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
import {
  isNativeAndroid,
  requestNativeAllFilesAccess,
} from '../services/nativeBridge';
import { VideoPlayerModal } from './VideoPlayerModal';

type StatusFilter = 'PHOTO' | 'VIDEO';

interface StatusScreenProps {
  items: LocalMediaItem[];
  mediaPermGranted: boolean;
  mediaFolderEnabled: boolean;
  onFilesSelected: (files: FileList, isStatus?: boolean) => void;
  onRefresh: () => void;
  onShowToast: (msg: string) => void;
}

function formatThumbnailDuration(seconds?: number): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return '';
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

export const StatusScreen: React.FC<StatusScreenProps> = ({
  items,
  mediaPermGranted,
  mediaFolderEnabled,
  onFilesSelected,
  onRefresh,
  onShowToast,
}) => {
  const [filter, setFilter] = useState<StatusFilter>('PHOTO');
  const [selectedItem, setSelectedItem] = useState<LocalMediaItem | null>(null);
  const [durationsById, setDurationsById] = useState<Record<string, number>>({});
  const folderInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => {
    return items.filter((item) =>
      filter === 'VIDEO' ? item.isVideo : !item.isVideo
    );
  }, [items, filter]);

  const handleTriggerFolderPicker = () => {
    if (isNativeAndroid()) {
      void requestNativeAllFilesAccess();
      return;
    }
    folderInputRef.current?.click();
  };

  const handleTriggerFilePicker = () => {
    fileInputRef.current?.click();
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

      {/* Header */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-[10px] font-mono text-[#888888] tracking-[0.15em]">
              STATUS WHATSAPP
            </p>
            <h1 className="text-[22px] font-bold text-white">Status</h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleTriggerFolderPicker}
              className="h-[40px] px-3 rounded-xl bg-[#0A0A0A] border border-[#222222] flex items-center gap-2 text-xs font-semibold text-white hover:bg-[#181818] cursor-pointer whitespace-nowrap"
            >
              <FolderPlus className="w-4 h-4" />
              <span>Pilih Folder .Statuses</span>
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

        {/* Strictly 2 Symmetrical 50%-50% Filter Buttons aligned flush with card below */}
        <div className="grid grid-cols-2 gap-2.5 w-full">
          {(
            [
              { key: 'PHOTO', label: 'Foto' },
              { key: 'VIDEO', label: 'Video' },
            ] as const
          ).map((tab) => {
            const active = filter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilter(tab.key)}
                className={`w-full h-10 rounded-full text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-white text-black font-bold'
                    : 'bg-[#1A1A1A] text-[#888888] hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Content */}
      {!mediaPermGranted ? (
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
            Belum ada status yang dilihat. Buka WhatsApp dan tonton status sampai habis, lalu refresh di sini.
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
              Pilih File Status
            </button>
          </div>
        </div>
      ) : filter === 'VIDEO' ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {filtered.map((item) => {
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
                        setDurationsById((prev) => ({ ...prev, [item.id]: dur }));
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
          {filtered.map((item) => {
            const timeStr = formatIndonesianTimestamp(item.lastModifiedMs);
            return (
              <div
                key={item.id}
                onClick={() => setSelectedItem(item)}
                className="rounded-[16px] bg-[#0A0A0A] border border-[#222222] p-3 flex items-start gap-3 hover:border-[#333333] transition-colors cursor-pointer"
              >
                <div className="w-[52px] h-[52px] rounded-full bg-[#1A1A1A] border border-[#262626] flex items-center justify-center text-white font-bold text-lg shrink-0 overflow-hidden">
                  <img
                    src={item.dataUrl}
                    alt={item.name}
                    className="w-full h-full object-cover"
                  />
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
                    Foto Status WhatsApp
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

      {/* Fullscreen Video Player or Photo Lightbox */}
      {selectedItem && selectedItem.isVideo && (
        <VideoPlayerModal
          item={selectedItem}
          onClose={() => setSelectedItem(null)}
          onShowToast={onShowToast}
        />
      )}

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
            <img
              src={selectedItem.dataUrl}
              alt={selectedItem.name}
              className="max-h-full max-w-full object-contain rounded-xl"
            />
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
