import React, { useMemo, useState } from 'react';
import { Download, Check, Trash2, RefreshCw, Play, X, Share2 } from 'lucide-react';
import { StatusItem } from '../../types';

interface StatusPageProps {
  statuses: StatusItem[];
  onSaveStatus: (id: string) => void;
  onSaveAll: () => void;
  onDeleteStatus: (id: string) => void;
  onClearSaved: () => void;
  onRefreshStatuses: () => void;
  onShowToast: (msg: string) => void;
}

type StatusFilter = 'semua' | 'foto' | 'video';

export const StatusPage: React.FC<StatusPageProps> = ({
  statuses,
  onSaveStatus,
  onSaveAll,
  onDeleteStatus,
  onClearSaved,
  onRefreshStatuses,
  onShowToast,
}) => {
  const [filter, setFilter] = useState<StatusFilter>('semua');
  const [previewItem, setPreviewItem] = useState<StatusItem | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const filtered = useMemo(() => {
    if (filter === 'foto') return statuses.filter((s) => s.type === 'photo');
    if (filter === 'video') return statuses.filter((s) => s.type === 'video');
    return statuses;
  }, [statuses, filter]);

  const unsavedCount = useMemo(
    () => filtered.filter((s) => !s.saved).length,
    [filtered]
  );

  const handleRefresh = () => {
    setRefreshing(true);
    onRefreshStatuses();
    setTimeout(() => setRefreshing(false), 450);
  };

  return (
    <div className="pb-24">
      {/* Header */}
      <div className="pt-1 flex items-end justify-between gap-3">
        <div>
          <div className="text-[11px] font-mono tracking-[0.22em] text-[#888888] uppercase">
            STATUS WHATSAPP
          </div>
          <h1 className="mt-1 text-[26px] font-bold tracking-tight text-white leading-tight">
            Status
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-mono text-[#888888] tabular-nums mr-1">
            {filtered.length} file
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
            aria-label="Muat ulang status"
            title="Pindai status baru"
            className="w-9 h-9 rounded-full bg-[#141414] border border-[#222222] hover:border-[#333333] flex items-center justify-center text-white transition-colors"
          >
            <RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {/* Filter Pills */}
      <div className="flex items-center gap-2 mt-4 mb-4">
        {(['semua', 'foto', 'video'] as StatusFilter[]).map((key) => {
          const label = key === 'semua' ? 'Semua' : key === 'foto' ? 'Foto' : 'Video';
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

      {/* 3-Col Status Grid */}
      {filtered.length === 0 ? (
        <div className="bg-[#141414] border border-[#222222] rounded-2xl p-8 text-center">
          <p className="text-sm font-semibold text-white">Belum ada status</p>
          <p className="text-xs text-[#888888] mt-1">
            Tekan tombol muat ulang di kanan atas untuk memindai status baru.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2">
          {filtered.map((item) => (
            <div
              key={item.id}
              onClick={() => setPreviewItem(item)}
              className="group relative aspect-[3/4] rounded-xl overflow-hidden bg-[#141414] border border-[#222222] cursor-pointer"
            >
              {item.imageUrl ? (
                <img
                  src={item.imageUrl}
                  alt={item.caption}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                />
              ) : (
                <div className="w-full h-full p-2.5 flex flex-col justify-between bg-[#141414]">
                  <div className="text-[9px] font-mono text-[#888888] uppercase truncate pr-7">
                    {item.author}
                  </div>
                  <div>
                    <div className="text-[11px] font-bold text-white leading-snug line-clamp-2">
                      {item.cardTitle || 'STATUS'}
                    </div>
                    {item.cardLines && (
                      <div className="mt-1 space-y-0.5">
                        {item.cardLines.slice(0, 2).map((line, i) => (
                          <p key={i} className="text-[9px] text-[#888888] leading-tight line-clamp-2">
                            {line}
                          </p>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="h-3" />
                </div>
              )}

              {/* Scrim for contrast */}
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/25 pointer-events-none" />

              {/* Top-Right Download Button */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSaveStatus(item.id);
                }}
                aria-label={item.saved ? 'Status tersimpan' : 'Simpan status'}
                className={`absolute top-1.5 right-1.5 w-7 h-7 rounded-full flex items-center justify-center transition-colors ${
                  item.saved
                    ? 'bg-[#FF6B00] text-black'
                    : 'bg-black/70 border border-white/20 text-white hover:border-[#FF6B00]'
                }`}
              >
                {item.saved ? <Check size={13} strokeWidth={2.5} /> : <Download size={13} />}
              </button>

              {/* Bottom-Left Video Indicator */}
              {item.type === 'video' && (
                <span className="absolute bottom-2 left-2 text-white drop-shadow">
                  <Play size={14} fill="currentColor" />
                </span>
              )}

              {/* Bottom-Right Time Remaining */}
              <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/80 text-[9px] font-mono text-white tracking-wider tabular-nums">
                {item.hoursLeft}J LAGI
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Sticky Bottom Save All Button */}
      <div className="fixed bottom-[66px] left-0 right-0 z-30 px-4 py-3 bg-gradient-to-t from-[#0A0A0A] via-[#0A0A0A]/95 to-transparent pointer-events-none">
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

      {/* Status Preview Modal */}
      {previewItem && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
          onClick={() => setPreviewItem(null)}
        >
          <div
            className="w-full max-w-sm bg-[#141414] border border-[#222222] rounded-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#222222]">
              <div>
                <div className="text-sm font-semibold text-white">{previewItem.author}</div>
                <div className="text-[11px] font-mono text-[#888888]">
                  {previewItem.type === 'video' ? 'Video' : 'Foto'} · {previewItem.hoursLeft}J LAGI ·{' '}
                  {previewItem.sizeMb.toFixed(1)} MB
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="w-8 h-8 rounded-full bg-[#1C1C1C] flex items-center justify-center text-white"
              >
                <X size={16} />
              </button>
            </div>

            <div className="aspect-[3/4] bg-[#0A0A0A] relative flex items-center justify-center">
              {previewItem.imageUrl ? (
                <img
                  src={previewItem.imageUrl}
                  alt={previewItem.caption}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="p-6 text-center">
                  <div className="text-lg font-bold text-white">{previewItem.cardTitle}</div>
                  {previewItem.cardLines?.map((l, i) => (
                    <p key={i} className="text-sm text-[#A3A3A3] mt-2">
                      {l}
                    </p>
                  ))}
                </div>
              )}
              {previewItem.type === 'video' && (
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                  <span className="w-14 h-14 rounded-full bg-black/70 border border-white/25 flex items-center justify-center text-white">
                    <Play size={22} fill="currentColor" />
                  </span>
                </div>
              )}
            </div>

            <div className="p-4 space-y-3">
              <p className="text-xs text-[#D4D4D4]">{previewItem.caption}</p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onSaveStatus(previewItem.id);
                    setPreviewItem((prev) =>
                      prev ? { ...prev, saved: !prev.saved } : null
                    );
                  }}
                  className={`flex-1 h-10 rounded-xl font-semibold text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-colors ${
                    previewItem.saved
                      ? 'bg-[#FF6B00] text-black'
                      : 'bg-white text-black hover:bg-neutral-200'
                  }`}
                >
                  {previewItem.saved ? <Check size={15} /> : <Download size={15} />}
                  <span>{previewItem.saved ? 'Tersimpan' : 'Simpan'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onShowToast('Link status disalin untuk dibagikan.')}
                  className="w-10 h-10 rounded-xl bg-[#1C1C1C] border border-[#2A2A2A] flex items-center justify-center text-white"
                  aria-label="Bagikan"
                >
                  <Share2 size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteStatus(previewItem.id);
                    setPreviewItem(null);
                  }}
                  className="w-10 h-10 rounded-xl bg-[#1C1C1C] border border-[#2A2A2A] hover:border-[#FF6B00] flex items-center justify-center text-[#FF6B00]"
                  aria-label="Hapus status"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
