import React from 'react';
import { Home, Disc, MessageSquare, Image } from 'lucide-react';
import { TabKey } from '../types';
import { LangCode, tr } from '../utils/i18n';

interface BottomNavProps {
  activeTab: TabKey;
  onSelectTab: (tab: TabKey) => void;
  deletedCount?: number;
  lang?: LangCode;
}

const NAV_ITEMS: {
  key: TabKey;
  i18nKey: 'nav_beranda' | 'nav_status' | 'nav_pesan' | 'nav_media';
  icon: React.ComponentType<{ size?: number; strokeWidth?: number }>;
}[] = [
  { key: 'beranda', i18nKey: 'nav_beranda', icon: Home },
  { key: 'status', i18nKey: 'nav_status', icon: Disc },
  { key: 'pesan', i18nKey: 'nav_pesan', icon: MessageSquare },
  { key: 'media', i18nKey: 'nav_media', icon: Image },
];

export const BottomNav: React.FC<BottomNavProps> = ({
  activeTab,
  onSelectTab,
  deletedCount = 0,
  lang = 'id',
}) => {
  return (
    <nav
      aria-label="Navigasi utama"
      className="fixed bottom-0 left-0 right-0 z-40 bg-[#141414] border-t border-[#222222] pb-[env(safe-area-inset-bottom)]"
    >
      <div className="max-w-3xl mx-auto grid grid-cols-4 h-[66px] px-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.key;

          return (
            <button
              key={item.key}
              type="button"
              onClick={() => onSelectTab(item.key)}
              className="relative flex flex-col items-center justify-center gap-1 min-h-[44px] transition-colors"
            >
              <span
                className={`relative flex items-center justify-center w-12 h-7 rounded-full transition-colors ${
                  isActive
                    ? 'bg-[#FF6B00]/18 text-[#FF6B00]'
                    : 'text-[#888888] hover:text-white'
                }`}
              >
                <Icon size={18} strokeWidth={isActive ? 2.2 : 1.8} />
                {item.key === 'pesan' && deletedCount > 0 && (
                  <span className="absolute -top-0.5 right-1.5 min-w-[14px] h-[14px] px-1 rounded-full bg-[#FF6B00] text-black text-[9px] font-mono font-bold flex items-center justify-center tabular-nums">
                    {deletedCount}
                  </span>
                )}
              </span>
              <span
                className={`text-[11px] font-medium tracking-tight whitespace-nowrap ${
                  isActive ? 'text-[#FF6B00]' : 'text-[#888888]'
                }`}
              >
                {tr(lang, item.i18nKey)}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
