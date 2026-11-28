import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  SlidersHorizontal,
  UserPlus,
  Reply,
  Search,
  Highlighter,
  FileBadge,
  TrendingUp,
  Coffee,
  MessageCircle,
  Music2,
  X,
} from 'lucide-react';
import { SaverlyLogoIcon } from './SaverlyLogo';
import { ModalType, TabKey } from '../types';

interface SideDrawerProps {
  open: boolean;
  onClose: () => void;
  isPremium: boolean;
  batteryPercent: number;
  onNavigateTab: (tab: TabKey, focusSearch?: boolean) => void;
  onOpenModal: (modal: ModalType) => void;
  autoSaveEnabled: boolean;
  onToggleAutoSave: () => void;
  onShowToast: (msg: string) => void;
}

export const SideDrawer: React.FC<SideDrawerProps> = ({
  open,
  onClose,
  isPremium,
  batteryPercent,
  onNavigateTab,
  onOpenModal,
  autoSaveEnabled,
  onToggleAutoSave,
  onShowToast,
}) => {
  const [clock, setClock] = useState(() => {
    const now = new Date();
    return now.toLocaleTimeString('id-ID', {
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).replace(/\./g, ':');
  });

  useEffect(() => {
    if (!open) return;
    const timer = setInterval(() => {
      const now = new Date();
      setClock(
        now
          .toLocaleTimeString('id-ID', {
            hour12: false,
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          })
          .replace(/\./g, ':')
      );
    }, 1000);
    return () => clearInterval(timer);
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/75 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Drawer Panel */}
      <aside className="relative z-10 w-[84%] max-w-[320px] h-full bg-[#0A0A0A] border-r border-[#222222] flex flex-col justify-between overflow-y-auto p-3.5">
        <div>
          {/* Top Brand & Live Clock Card */}
          <div className="bg-[#141414] border border-[#FF6B00]/55 rounded-2xl p-3.5">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenModal('premium');
                }}
                className="flex items-center gap-3 text-left min-w-0 flex-1"
              >
                <span className="w-10 h-10 rounded-full bg-[#0A0A0A] border border-[#222222] flex items-center justify-center text-white shrink-0">
                  <SaverlyLogoIcon size={19} />
                </span>
                <div className="min-w-0">
                  <div className="text-[15px] font-bold text-white truncate">SAVERLY</div>
                  <div className="text-xs text-[#888888] truncate">
                    {isPremium ? 'Premium aktif' : 'Belum premium'}
                  </div>
                </div>
              </button>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenModal('premium');
                  }}
                  aria-label="Detail status akun"
                  className="p-1.5 text-[#888888] hover:text-white"
                >
                  <ArrowRight size={15} />
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Tutup menu"
                  className="p-1.5 text-[#888888] hover:text-white sm:hidden"
                >
                  <X size={15} />
                </button>
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-[#222222] flex items-end justify-between">
              <div>
                <div className="text-[18px] font-mono font-bold text-white tracking-wider tabular-nums leading-none">
                  {clock}
                </div>
                <div className="text-[11px] font-mono text-[#888888] mt-1.5">
                  Sab, 28 Nov 2026
                </div>
              </div>
              <span className="text-xs font-mono font-semibold text-[#888888] tabular-nums">
                {batteryPercent}%
              </span>
            </div>
          </div>

          {/* Primary Menu: Panduan & Pengaturan */}
          <div className="mt-3 space-y-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenModal('panduan');
              }}
              className="w-full bg-[#141414] border border-[#222222] hover:border-[#333333] rounded-2xl px-3.5 py-3 flex items-center gap-3 text-left transition-colors"
            >
              <BookOpen size={17} className="text-white shrink-0" />
              <span className="text-sm font-medium text-white">Panduan</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenModal('pengaturan');
              }}
              className="w-full bg-[#141414] border border-[#222222] hover:border-[#333333] rounded-2xl px-3.5 py-3 flex items-center gap-3 text-left transition-colors"
            >
              <SlidersHorizontal size={17} className="text-white shrink-0" />
              <span className="text-sm font-medium text-white">Pengaturan</span>
            </button>
          </div>

          {/* AKSES CEPAT */}
          <div className="mt-5">
            <div className="px-1 mb-2 text-[10px] font-mono tracking-[0.22em] text-[#888888] uppercase">
              AKSES CEPAT
            </div>
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => {
                  onToggleAutoSave();
                  onShowToast(
                    !autoSaveEnabled
                      ? 'Otomatis SV diaktifkan untuk status & pesan baru.'
                      : 'Otomatis SV dijeda sementara.'
                  );
                }}
                className="w-full bg-[#141414] border border-[#222222] hover:border-[#333333] rounded-2xl px-3.5 py-3 flex items-center justify-between text-left transition-colors"
              >
                <span className="flex items-center gap-3">
                  <UserPlus size={17} className="text-white shrink-0" />
                  <span className="text-sm font-medium text-white">Otomatis SV</span>
                </span>
                <span
                  className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded ${
                    autoSaveEnabled
                      ? 'bg-[#FF6B00]/15 text-[#FF6B00]'
                      : 'bg-[#1F1F1F] text-[#888888]'
                  }`}
                >
                  {autoSaveEnabled ? 'ON' : 'OFF'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenModal('otomatis-balas');
                }}
                className="w-full bg-[#141414] border border-[#222222] hover:border-[#333333] rounded-2xl px-3.5 py-3 flex items-center gap-3 text-left transition-colors"
              >
                <Reply size={17} className="text-white shrink-0" />
                <span className="text-sm font-medium text-white">Otomatis Balas</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onNavigateTab('pesan', true);
                }}
                className="w-full bg-[#141414] border border-[#222222] hover:border-[#333333] rounded-2xl px-3.5 py-3 flex items-center gap-3 text-left transition-colors"
              >
                <Search size={17} className="text-white shrink-0" />
                <span className="text-sm font-medium text-white">Cari Semua Pesan</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenModal('sorot-kata');
                }}
                className="w-full bg-[#141414] border border-[#222222] hover:border-[#333333] rounded-2xl px-3.5 py-3 flex items-center gap-3 text-left transition-colors"
              >
                <Highlighter size={17} className="text-white shrink-0" />
                <span className="text-sm font-medium text-white">Sorot Kata</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenModal('buat-sticker');
                }}
                className="w-full bg-[#141414] border border-[#222222] hover:border-[#333333] rounded-2xl px-3.5 py-3 flex items-center gap-3 text-left transition-colors"
              >
                <FileBadge size={17} className="text-white shrink-0" />
                <span className="text-sm font-medium text-white">Buat Sticker</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onNavigateTab('beranda');
                  setTimeout(() => {
                    document
                      .getElementById('aktivitas-section')
                      ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  }, 120);
                }}
                className="w-full bg-[#141414] border border-[#222222] hover:border-[#333333] rounded-2xl px-3.5 py-3 flex items-center gap-3 text-left transition-colors"
              >
                <TrendingUp size={17} className="text-white shrink-0" />
                <span className="text-sm font-medium text-white">Statistik</span>
              </button>
            </div>
          </div>
        </div>

        {/* Bottom Actions */}
        <div className="mt-6 pt-3 space-y-2">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenModal('donate');
            }}
            className="w-full h-11 rounded-xl bg-white text-black font-semibold text-xs tracking-[0.1em] uppercase flex items-center justify-center gap-2 hover:bg-neutral-200 transition-colors"
          >
            <Coffee size={15} />
            <span>DONATE</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              onShowToast('Membuka saluran resmi SAVERLY by DAPP...');
            }}
            className="w-full h-11 rounded-xl bg-[#141414] border border-[#222222] hover:border-[#333333] text-white font-semibold text-xs tracking-[0.08em] uppercase flex items-center justify-center gap-2 transition-colors"
          >
            <MessageCircle size={15} />
            <span>IKUTI SALURAN</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              onShowToast('Membuka akun TikTok resmi DAPP...');
            }}
            className="w-full h-11 rounded-xl bg-[#141414] border border-[#222222] hover:border-[#333333] text-white font-semibold text-xs tracking-[0.08em] uppercase flex items-center justify-center gap-2 transition-colors"
          >
            <Music2 size={15} />
            <span>IKUTI TIKTOK</span>
          </button>
        </div>
      </aside>
    </div>
  );
};
