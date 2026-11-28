import React from 'react';
import { Menu, ArrowLeftRight } from 'lucide-react';
import { SaverlyLogoIcon } from './SaverlyLogo';
import { WhatsAppSource } from '../types';

interface TopBarProps {
  onOpenDrawer: () => void;
  source: WhatsAppSource;
  onToggleSource: () => void;
  onLogoClick: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  onOpenDrawer,
  source,
  onToggleSource,
  onLogoClick,
}) => {
  return (
    <header className="sticky top-0 z-30 h-16 px-4 flex items-center justify-between bg-[#0A0A0A]/85 backdrop-blur-md border-b border-[#1A1A1A]">
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onOpenDrawer}
          aria-label="Buka menu samping"
          className="w-10 h-10 rounded-full bg-[#141414] border border-[#222222] flex items-center justify-center text-white hover:border-[#333333] active:scale-95 transition-all shrink-0"
        >
          <Menu size={18} strokeWidth={2} />
        </button>

        <button
          type="button"
          onClick={onLogoClick}
          className="flex items-center gap-2.5 group shrink-0"
        >
          <span className="w-10 h-10 rounded-full bg-[#141414] border border-[#222222] flex items-center justify-center text-white group-hover:border-[#333333] transition-colors">
            <SaverlyLogoIcon size={19} />
          </span>
          <span className="text-[18px] font-semibold tracking-tight text-white whitespace-nowrap">
            SAVERLY
          </span>
        </button>
      </div>

      <button
        type="button"
        onClick={onToggleSource}
        className="h-9 px-3.5 rounded-full bg-[#141414] border border-[#222222] hover:border-[#333333] active:scale-95 transition-all flex items-center gap-2 text-xs font-medium text-white whitespace-nowrap shrink-0"
        title="Ganti sumber WhatsApp"
      >
        <span>{source}</span>
        <ArrowLeftRight size={13} className="text-[#888888]" />
      </button>
    </header>
  );
};
