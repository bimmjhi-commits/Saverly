import React, { useState } from 'react';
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
} from 'lucide-react';
import { MediaCategoryData, MediaCategoryKey } from '../../types';

interface MediaPageProps {
  media: Record<MediaCategoryKey, MediaCategoryData>;
  onOpenStickerMaker: () => void;
  onDeleteMediaItem: (category: MediaCategoryKey, itemId: string) => void;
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
  onOpenStickerMaker,
  onDeleteMediaItem,
  onShowToast,
}) => {
  const [selectedCat, setSelectedCat] = useState<MediaCategoryKey | null>(null);
  const activeCategoryData = selectedCat ? media[selectedCat] : null;

  return (
    <div className="pb-8 space-y-4">
      {/* Header */}
      <div className="pt-1">
        <div className="text-[11px] font-mono tracking-[0.22em] text-[#888888] uppercase">
          JELAJAH MEDIA
        </div>
        <h1 className="mt-1 text-[26px] font-bold tracking-tight text-white leading-tight">
          Media
        </h1>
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
            BUAT STICKER
          </span>
        </span>
        <Crown size={16} className="text-[#FF6B00]" />
      </button>

      {/* 2-Column Category Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {CATEGORY_ORDER.map(({ key, icon: Icon }) => {
          const cat = media[key];
          const totalCount = cat.baseCount + cat.items.length;

          return (
            <button
              key={key}
              type="button"
              onClick={() => setSelectedCat(key)}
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
          onClick={() => setSelectedCat(null)}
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
                  {activeCategoryData.baseCount + activeCategoryData.items.length} file terindeks
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCat(null)}
                className="w-8 h-8 rounded-full bg-[#1C1C1C] flex items-center justify-center text-white"
              >
                <X size={15} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {activeCategoryData.items.length === 0 ? (
                <div className="text-center py-8 text-xs text-[#888888]">
                  Semua file preview di kategori ini sudah dibersihkan.
                </div>
              ) : (
                activeCategoryData.items.map((item) => (
                  <div
                    key={item.id}
                    className="bg-[#0A0A0A] border border-[#222222] rounded-xl p-3 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {item.previewImage ? (
                        <img
                          src={item.previewImage}
                          alt={item.name}
                          referrerPolicy="no-referrer"
                          className="w-10 h-10 rounded-lg object-cover border border-[#222222] shrink-0"
                        />
                      ) : item.stickerText ? (
                        <div className="w-10 h-10 rounded-lg bg-[#1C1C1C] border border-[#FF6B00]/50 flex items-center justify-center text-[8px] font-mono font-bold text-[#FF6B00] text-center p-1 shrink-0">
                          {item.stickerText}
                        </div>
                      ) : (
                        <div className="w-10 h-10 rounded-lg bg-[#1C1C1C] border border-[#222222] flex items-center justify-center text-white shrink-0">
                          <FileText size={16} />
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">
                          {item.name}
                        </div>
                        <div className="text-[10px] font-mono text-[#888888] tabular-nums">
                          {item.sizeKb} KB · {item.date}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onShowToast(`${item.name} diekspor ke galeri.`)}
                        className="w-8 h-8 rounded-lg bg-[#141414] border border-[#222222] flex items-center justify-center text-white hover:border-[#FF6B00]"
                        aria-label="Ekspor file"
                      >
                        <Download size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteMediaItem(selectedCat, item.id)}
                        className="w-8 h-8 rounded-lg bg-[#141414] border border-[#222222] flex items-center justify-center text-[#888888] hover:text-[#FF6B00]"
                        aria-label="Hapus file"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
