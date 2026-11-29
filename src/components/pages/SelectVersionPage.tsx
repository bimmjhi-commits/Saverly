import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { SaverlyLogoIcon } from '../SaverlyLogo';
import { WhatsAppPackage } from '../../types';

interface SelectVersionPageProps {
  initialVersion: WhatsAppPackage | null;
  canGoBack: boolean;
  onBack: () => void;
  onConfirm: (version: WhatsAppPackage) => void;
}

const WhatsAppGlyph: React.FC<{ isBusiness?: boolean }> = ({ isBusiness = false }) => (
  <svg
    width="24"
    height="24"
    viewBox="0 0 24 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    {/* Chat bubble outline */}
    <path
      d="M12 3.2C7.14 3.2 3.2 7.05 3.2 11.8C3.2 13.48 3.69 15.05 4.54 16.38L3.45 20.55L7.76 19.48C9.03 20.19 10.47 20.6 12 20.6C16.86 20.6 20.8 16.75 20.8 12C20.8 7.25 16.86 3.2 12 3.2Z"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {isBusiness ? (
      /* B / + mark for WhatsApp Business */
      <>
        <path
          d="M9.6 8.8H12.2C13.3 8.8 14 9.35 14 10.2C14 10.8 13.6 11.3 13 11.5C13.8 11.7 14.3 12.3 14.3 13.1C14.3 14.1 13.5 14.8 12.2 14.8H9.6V8.8Z"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <path
          d="M16.5 9.2V11.8M15.2 10.5H17.8"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
      </>
    ) : (
      /* Phone handset inside bubble for regular WhatsApp */
      <path
        d="M9.6 9.1C9.4 8.7 9.1 8.7 8.85 8.7C8.65 8.7 8.4 8.75 8.2 8.95C7.95 9.2 7.45 9.65 7.45 10.65C7.45 11.65 8.15 12.65 8.25 12.8C8.35 12.95 9.65 15.05 11.7 15.85C13.35 16.5 13.7 16.35 14.05 16.3C14.4 16.25 15.2 15.8 15.35 15.35C15.5 14.9 15.5 14.5 15.45 14.4C15.4 14.3 15.25 14.25 15 14.1C14.75 13.95 13.65 13.4 13.45 13.35C13.25 13.25 13.1 13.25 12.95 13.45C12.8 13.65 12.35 14.15 12.2 14.3C12.05 14.45 11.9 14.5 11.65 14.35C11.4 14.2 10.6 13.95 9.65 13.1C8.9 12.45 8.4 11.65 8.25 11.4C8.1 11.15 8.25 11.0 8.35 10.9C8.45 10.8 8.6 10.6 8.75 10.45C8.9 10.3 8.95 10.2 9.05 10.0C9.15 9.8 9.1 9.65 9.0 9.5C8.95 9.35 9.75 9.5 9.6 9.1Z"
        fill="currentColor"
      />
    )}
  </svg>
);

export const SelectVersionPage: React.FC<SelectVersionPageProps> = ({
  initialVersion,
  canGoBack,
  onBack,
  onConfirm,
}) => {
  const [selected, setSelected] = useState<WhatsAppPackage>(
    initialVersion ?? 'com.whatsapp'
  );

  const isRegularSelected = selected === 'com.whatsapp';
  const isBusinessSelected = selected === 'com.whatsapp.w4b';

  return (
    <div className="min-h-screen saverly-grid-bg text-white flex flex-col">
      <div className="w-full max-w-md mx-auto flex-1 flex flex-col px-5 py-6">
        {/* Top Header */}
        <header className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {canGoBack && (
              <button
                type="button"
                onClick={onBack}
                aria-label="Kembali ke Beranda"
                className="w-10 h-10 rounded-xl bg-[#141414] border border-[#222222] hover:border-white/40 flex items-center justify-center text-white transition-colors"
              >
                <ArrowLeft size={18} />
              </button>
            )}
            <div className="w-10 h-10 rounded-xl bg-[#141414] border border-[#222222] flex items-center justify-center text-white">
              <SaverlyLogoIcon size={19} />
            </div>
            <span className="text-[18px] font-bold tracking-tight text-white">
              SAVERLY
            </span>
          </div>

          <span className="px-3 py-1 rounded-full bg-[#141414] border border-[#2A2A2A] text-[10px] font-mono tracking-[0.18em] text-[#D4D4D4] uppercase">
            VERSI 1.0
          </span>
        </header>

        {/* Main Content */}
        <div className="mt-14 flex-1 flex flex-col justify-between pb-6">
          <div>
            <div className="text-[11px] font-mono tracking-[0.26em] text-[#888888] uppercase">
              PILIH VERSI
            </div>

            <h1 className="mt-3 text-[34px] leading-[1.12] font-bold tracking-tight text-white">
              Pilih WhatsApp
              <br />
              yang mau dipakai.
            </h1>

            <p className="mt-4 text-sm text-[#888888] leading-relaxed">
              SAVERLY akan membaca status, media, dan pesan dari versi WhatsApp yang kamu pilih.
            </p>

            {/* 2 Version Cards */}
            <div className="mt-8 space-y-3.5">
              {/* Card 1: WhatsApp */}
              <button
                type="button"
                onClick={() => setSelected('com.whatsapp')}
                aria-pressed={isRegularSelected}
                className={`w-full rounded-2xl p-4 flex items-center justify-between gap-3.5 text-left transition-all ${
                  isRegularSelected
                    ? 'bg-[#1A1A1A] border-2 border-white'
                    : 'bg-[#141414] border border-[#262626] hover:border-[#3A3A3A]'
                }`}
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-12 h-12 rounded-xl bg-[#1F1F1F] border border-[#2E2E2E] flex items-center justify-center text-white shrink-0">
                    <WhatsAppGlyph />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[16px] font-bold text-white truncate">
                      WhatsApp
                    </div>
                    <div className="text-xs text-[#888888] mt-0.5 truncate">
                      Aplikasi biasa · com.whatsapp
                    </div>
                  </div>
                </div>

                {/* Unified Radio indicator */}
                <span
                  className={`w-6 h-6 rounded-full shrink-0 flex items-center justify-center transition-all ${
                    isRegularSelected
                      ? 'bg-white border-2 border-white text-black'
                      : 'border border-[#444444] bg-transparent text-transparent'
                  }`}
                >
                  <Check size={13} strokeWidth={2.8} />
                </span>
              </button>

              {/* Card 2: WhatsApp Business */}
              <button
                type="button"
                onClick={() => setSelected('com.whatsapp.w4b')}
                aria-pressed={isBusinessSelected}
                className={`w-full rounded-2xl p-4 flex items-center justify-between gap-3.5 text-left transition-all ${
                  isBusinessSelected
                    ? 'bg-[#1A1A1A] border-2 border-white'
                    : 'bg-[#141414] border border-[#262626] hover:border-[#3A3A3A]'
                }`}
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-12 h-12 rounded-xl bg-[#1F1F1F] border border-[#2E2E2E] flex items-center justify-center text-white shrink-0">
                    <WhatsAppGlyph isBusiness />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[16px] font-bold text-white truncate">
                      WhatsApp Business
                    </div>
                    <div className="text-xs text-[#888888] mt-0.5 truncate">
                      Aplikasi bisnis · com.whatsapp.w4b
                    </div>
                  </div>
                </div>

                {/* Unified Radio indicator */}
                <span
                  className={`w-6 h-6 rounded-full shrink-0 flex items-center justify-center transition-all ${
                    isBusinessSelected
                      ? 'bg-white border-2 border-white text-black'
                      : 'border border-[#444444] bg-transparent text-transparent'
                  }`}
                >
                  <Check size={13} strokeWidth={2.8} />
                </span>
              </button>
            </div>
          </div>

          {/* Primary LANJUT Button */}
          <div className="pt-8">
            <button
              type="button"
              onClick={() => onConfirm(selected)}
              className="w-full h-[56px] rounded-[10px] bg-[#F5F5F0] hover:bg-white active:scale-[0.99] text-black font-bold text-sm tracking-[0.08em] uppercase flex items-center justify-center gap-2.5 transition-all"
            >
              <span>LANJUT</span>
              <ArrowRight size={17} strokeWidth={2.3} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
