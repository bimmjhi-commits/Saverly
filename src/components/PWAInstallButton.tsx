import React, { useState } from 'react';
import { Download, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ variant?: 'compact' | 'card' }> = ({
  variant = 'compact',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    if (variant === 'card') {
      return (
        <button
          type="button"
          onClick={install}
          className="w-full h-11 rounded-xl bg-[#FF6B00] text-black font-semibold text-xs uppercase tracking-wider flex items-center justify-center gap-2"
        >
          <Download size={15} />
          <span>Install Aplikasi SAVERLY (PWA)</span>
        </button>
      );
    }
    return (
      <button
        type="button"
        onClick={install}
        className="h-9 px-3 rounded-full bg-[#141414] border border-[#FF6B00]/60 hover:border-[#FF6B00] flex items-center gap-1.5 text-xs font-medium text-[#FF6B00] transition-colors"
      >
        <Download size={14} />
        <span>Install</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={
            variant === 'card'
              ? 'w-full h-11 rounded-xl bg-[#0A0A0A] border border-[#2A2A2A] hover:border-[#FF6B00] text-white font-semibold text-xs uppercase tracking-wider flex items-center justify-center gap-2'
              : 'h-9 px-3 rounded-full bg-[#141414] border border-[#222222] hover:border-white/40 flex items-center gap-1.5 text-xs font-medium text-white transition-colors'
          }
        >
          <Download size={14} />
          <span>Install di iOS</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-4"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="w-full max-w-sm rounded-2xl bg-[#141414] border border-[#222222] p-5 space-y-3"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-white">Install di iPhone / iPad</h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="w-8 h-8 rounded-full bg-[#1C1C1C] flex items-center justify-center text-white"
                >
                  <X size={15} />
                </button>
              </div>
              <p className="text-xs text-[#888888] leading-relaxed">
                1. Ketuk tombol <strong className="text-white">Share</strong> di bilah Safari.
                <br />
                2. Gulir ke bawah lalu pilih{' '}
                <strong className="text-white">Add to Home Screen</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full h-10 rounded-xl bg-[#FF6B00] text-black text-xs font-semibold uppercase tracking-wider"
              >
                Mengerti
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
