import React from 'react';
import {
  Coffee,
  ArrowRight,
  MessageCircle,
  Music2,
  RotateCcw,
  Sparkles,
  Download,
  ShieldCheck,
} from 'lucide-react';
import { SaverlyLogoIcon } from '../SaverlyLogo';
import { ModalType, SaverlyState } from '../../types';

interface DeveloperPageProps {
  state: SaverlyState;
  dataUsageMb: string;
  onOpenModal: (modal: ModalType) => void;
  onReplaySplash: () => void;
  onResetState: () => void;
  onExportJson: () => void;
  onShowToast: (msg: string) => void;
}

export const DeveloperPage: React.FC<DeveloperPageProps> = ({
  state,
  dataUsageMb,
  onOpenModal,
  onReplaySplash,
  onResetState,
  onExportJson,
  onShowToast,
}) => {
  return (
    <div className="pb-8 space-y-6">
      {/* Header */}
      <section className="pt-1">
        <div className="text-[11px] font-mono tracking-[0.22em] text-[#888888] uppercase">
          TENTANG DEVELOPER
        </div>
        <h1 className="mt-1 text-[26px] font-bold tracking-tight text-white leading-tight">
          Developer
        </h1>
      </section>

      {/* Main Developer Card */}
      <section className="bg-[#141414] border border-[#222222] rounded-2xl p-5">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-full bg-[#0A0A0A] border border-[#FF6B00]/60 flex items-center justify-center text-white shrink-0">
            <SaverlyLogoIcon size={24} />
          </div>
          <div>
            <div className="text-lg font-bold text-white">SAVERLY</div>
            <div className="text-xs font-mono text-[#FF6B00]">
              SUPPORT BY DAPP · VERSION TERBARU
            </div>
          </div>
        </div>

        <p className="mt-4 text-xs text-[#A3A3A3] leading-relaxed">
          SAVERLY dirancang untuk menjaga pesan yang ditarik pengirim, mengarsipkan status WhatsApp sebelum kedaluwarsa, serta mengelola media lokal secara privat tanpa pelacakan eksternal.
        </p>

        <div className="grid grid-cols-3 gap-2.5 mt-4 pt-4 border-t border-[#222222]">
          <div>
            <div className="text-[10px] font-mono text-[#888888] uppercase">SUMBER</div>
            <div className="text-sm font-semibold text-white mt-0.5">{state.source}</div>
          </div>
          <div>
            <div className="text-[10px] font-mono text-[#888888] uppercase">PENYIMPANAN</div>
            <div className="text-sm font-semibold text-white font-mono tabular-nums mt-0.5">
              {dataUsageMb} MB
            </div>
          </div>
          <div>
            <div className="text-[10px] font-mono text-[#888888] uppercase">STATUS AKUN</div>
            <div className="text-sm font-semibold text-[#FF6B00] mt-0.5">
              {state.isPremium ? 'Premium' : 'Gratis'}
            </div>
          </div>
        </div>
      </section>

      {/* Donate Card */}
      <section>
        <div className="text-[11px] font-mono tracking-[0.22em] text-[#888888] uppercase mb-2.5">
          DONATE DEVELOPER
        </div>
        <button
          type="button"
          onClick={() => onOpenModal('donate')}
          className="w-full bg-[#141414] border border-[#222222] hover:border-[#FF6B00]/60 rounded-2xl p-4 flex items-center justify-between gap-3 text-left transition-colors"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <span className="w-10 h-10 rounded-full bg-[#1B1B1B] border border-[#262626] flex items-center justify-center text-[#FF6B00] shrink-0">
              <Coffee size={18} />
            </span>
            <div className="min-w-0">
              <div className="text-[15px] font-semibold text-white">Dukung developer</div>
              <div className="text-xs text-[#888888] mt-0.5">
                Suka SAVERLY? Traktir DAPP lewat Saweria.
              </div>
            </div>
          </div>
          <ArrowRight size={16} className="text-[#888888] shrink-0" />
        </button>
      </section>

      {/* Komunitas & Utilitas */}
      <section>
        <div className="text-[11px] font-mono tracking-[0.22em] text-[#888888] uppercase mb-2.5">
          KOMUNITAS & UTILITAS
        </div>
        <div className="bg-[#141414] border border-[#222222] rounded-2xl divide-y divide-[#1E1E1E]">
          <button
            type="button"
            onClick={() => onShowToast('Membuka saluran resmi SAVERLY by DAPP...')}
            className="w-full px-4 py-3.5 flex items-center justify-between text-left hover:bg-[#191919] transition-colors rounded-t-2xl"
          >
            <span className="flex items-center gap-3">
              <MessageCircle size={17} className="text-white" />
              <span className="text-sm font-medium text-white">IKUTI SALURAN</span>
            </span>
            <ArrowRight size={15} className="text-[#888888]" />
          </button>

          <button
            type="button"
            onClick={() => onShowToast('Membuka TikTok resmi DAPP...')}
            className="w-full px-4 py-3.5 flex items-center justify-between text-left hover:bg-[#191919] transition-colors"
          >
            <span className="flex items-center gap-3">
              <Music2 size={17} className="text-white" />
              <span className="text-sm font-medium text-white">IKUTI TIKTOK</span>
            </span>
            <ArrowRight size={15} className="text-[#888888]" />
          </button>

          <button
            type="button"
            onClick={onExportJson}
            className="w-full px-4 py-3.5 flex items-center justify-between text-left hover:bg-[#191919] transition-colors"
          >
            <span className="flex items-center gap-3">
              <Download size={17} className="text-white" />
              <span className="text-sm font-medium text-white">Ekspor Arsip JSON</span>
            </span>
            <ArrowRight size={15} className="text-[#888888]" />
          </button>

          <button
            type="button"
            onClick={onReplaySplash}
            className="w-full px-4 py-3.5 flex items-center justify-between text-left hover:bg-[#191919] transition-colors"
          >
            <span className="flex items-center gap-3">
              <Sparkles size={17} className="text-white" />
              <span className="text-sm font-medium text-white">Tampilkan Splash Screen</span>
            </span>
            <ArrowRight size={15} className="text-[#888888]" />
          </button>

          <button
            type="button"
            onClick={onResetState}
            className="w-full px-4 py-3.5 flex items-center justify-between text-left hover:bg-[#191919] transition-colors rounded-b-2xl"
          >
            <span className="flex items-center gap-3">
              <RotateCcw size={17} className="text-[#FF6B00]" />
              <span className="text-sm font-medium text-[#FF6B00]">Reset Data SAVERLY</span>
            </span>
            <ShieldCheck size={15} className="text-[#888888]" />
          </button>
        </div>
      </section>

      <footer className="pt-2 pb-4 text-center">
        <p className="text-[10px] font-mono tracking-[0.16em] text-[#666666] uppercase">
          SAVERLY SUPPORT BY DAPP - VERSION TERBARU
        </p>
      </footer>
    </div>
  );
};
