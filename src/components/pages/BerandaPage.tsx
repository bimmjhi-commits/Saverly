import React from 'react';
import {
  Smartphone,
  Cpu,
  MemoryStick,
  HardDrive,
  BatteryCharging,
  Box,
  Folder,
  Bell,
  BellRing,
  Contact2,
  Battery,
  MessageSquare,
  Trash2,
  HelpCircle,
  SlidersHorizontal,
  Star,
  Zap,
  Pencil,
  Search,
  Lock,
} from 'lucide-react';
import { ActivityTimeline } from '../ActivityTimeline';
import { SaverlyLogoIcon } from '../SaverlyLogo';
import { PWAInstallButton } from '../PWAInstallButton';
import {
  DeviceInfoData,
  ModalType,
  PrepItem,
  SaverlyLogEntry,
  TabKey,
  WhatsAppPackage,
} from '../../types';
import { LangCode, tr } from '../../utils/i18n';

interface BerandaPageProps {
  whatsappVersion: WhatsAppPackage | null;
  lang?: LangCode;
  deviceInfo: DeviceInfoData;
  prepItems: PrepItem[];
  logs: SaverlyLogEntry[];
  savedMessagesCount: number;
  deletedMessagesCount: number;
  autoSaveEnabled: boolean;
  dataUsageLabel: string;
  onSelectTab: (tab: TabKey, filterDeleted?: boolean) => void;
  onOpenSearchPesan: () => void;
  onOpenModal: (modal: ModalType, prepItem?: PrepItem) => void;
  onOpenVersionSelect: () => void;
  onOpenPanduan: () => void;
  onOpenAppLock: () => void;
  onToggleAutoSave: () => void;
}

export const BerandaPage: React.FC<BerandaPageProps> = ({
  whatsappVersion,
  lang = 'id',
  deviceInfo,
  prepItems,
  logs,
  savedMessagesCount,
  deletedMessagesCount,
  autoSaveEnabled,
  dataUsageLabel,
  onSelectTab,
  onOpenSearchPesan,
  onOpenModal,
  onOpenVersionSelect,
  onOpenPanduan,
  onOpenAppLock,
  onToggleAutoSave,
}) => {
  const versionSubtitle =
    whatsappVersion === 'com.whatsapp'
      ? 'WhatsApp - com.whatsapp - Ketuk untuk ubah'
      : whatsappVersion === 'com.whatsapp.w4b'
      ? 'WhatsApp Business - com.whatsapp.w4b - Ketuk untuk ubah'
      : tr(lang, 'hero_sub_empty');

  const deviceRows = [
    { icon: Smartphone, label: 'Model', value: deviceInfo.model },
    { icon: Box, label: 'Sistem', value: deviceInfo.os },
    { icon: Cpu, label: 'CPU', value: deviceInfo.cpu },
    { icon: MemoryStick, label: 'RAM', value: deviceInfo.ram },
    { icon: HardDrive, label: 'Penyimpanan', value: deviceInfo.storage },
    { icon: BatteryCharging, label: 'Baterai', value: deviceInfo.battery },
    { icon: 'logo' as const, label: 'Data SAVERLY', value: dataUsageLabel },
  ];

  const prepIcons: Record<string, React.ComponentType<{ size?: number; className?: string }>> = {
    'prep-folder': Folder,
    'prep-notif-access': Bell,
    'prep-notif-perm': BellRing,
    'prep-contacts': Contact2,
    'prep-battery': Battery,
  };

  const quickAccessItems = [
    {
      id: 'qa-terhapus',
      icon: Trash2,
      title: 'Pesan Terhapus',
      desc: 'Hapus',
      onClick: () => onSelectTab('pesan', true),
    },
    {
      id: 'qa-media',
      icon: Folder,
      title: 'Media',
      desc: 'Foto/Video',
      onClick: () => onSelectTab('media'),
    },
    {
      id: 'qa-sticker',
      icon: Star,
      title: 'Buat Sticker',
      desc: 'Stiker',
      onClick: () => onOpenModal('buat-sticker'),
    },
    {
      id: 'qa-autosv',
      icon: Zap,
      title: 'Otomatis SV',
      desc: autoSaveEnabled ? 'Auto SV · ON' : 'Auto SV · OFF',
      onClick: onToggleAutoSave,
    },
    {
      id: 'qa-autobalas',
      icon: MessageSquare,
      title: 'Otomatis Balas',
      desc: 'Auto Balas',
      onClick: () => onOpenModal('otomatis-balas'),
    },
    {
      id: 'qa-sorot',
      icon: Pencil,
      title: 'Sorot Kata',
      desc: 'Sorot',
      onClick: () => onOpenModal('sorot-kata'),
    },
    {
      id: 'qa-cari',
      icon: Search,
      title: 'Cari Pesan',
      desc: 'Cari',
      onClick: onOpenSearchPesan,
    },
    {
      id: 'qa-kunci',
      icon: Lock,
      title: 'Kunci Aplikasi',
      desc: 'Kunci',
      onClick: onOpenAppLock,
    },
  ];

  return (
    <div className="space-y-6 pb-8">
      {/* Top-right Beranda Utility Actions (Install PWA, Panduan ? & Pengaturan) */}
      <div className="flex items-center justify-end gap-2 pt-1">
        <PWAInstallButton variant="compact" />
        <button
          type="button"
          onClick={onOpenPanduan}
          aria-label="Buka Panduan"
          className="h-9 px-3 rounded-full bg-[#141414] border border-[#222222] hover:border-white/40 flex items-center gap-1.5 text-xs font-medium text-white transition-colors"
        >
          <HelpCircle size={15} />
          <span>{tr(lang, 'panduan_btn')}</span>
        </button>
        <button
          type="button"
          onClick={() => onOpenModal('pengaturan')}
          aria-label="Buka Pengaturan"
          className="w-9 h-9 rounded-full bg-[#141414] border border-[#222222] hover:border-white/40 flex items-center justify-center text-white transition-colors"
        >
          <SlidersHorizontal size={15} />
        </button>
      </div>

      {/* Hero GHOST MODE Trigger Card */}
      <section>
        <button
          type="button"
          onClick={onOpenVersionSelect}
          className="w-full bg-[#141414] border border-[#222222] hover:border-white/40 rounded-2xl p-4 text-left transition-colors"
        >
          <div className="text-[11px] font-mono tracking-[0.24em] text-[#888888] uppercase">
            {tr(lang, 'hero_eyebrow')}
          </div>
          <h1 className="mt-1.5 text-[28px] sm:text-[32px] font-bold tracking-tight text-white leading-tight">
            {tr(lang, 'hero_title')}
          </h1>
          <p className="mt-2 text-xs font-mono text-[#888888] truncate">
            {versionSubtitle}
          </p>
        </button>

        {/* 2 Stat Cards Side-by-Side */}
        <div className="grid grid-cols-2 gap-3 mt-5">
          <button
            type="button"
            onClick={() => onSelectTab('pesan', false)}
            className="bg-[#141414] border border-[#222222] hover:border-[#333333] rounded-2xl p-4 text-left transition-colors"
          >
            <div className="text-[10px] font-mono tracking-[0.16em] text-[#888888] uppercase">
              {tr(lang, 'stat_saved')}
            </div>
            <div className="mt-2.5 text-[30px] font-bold text-white leading-none tabular-nums">
              {savedMessagesCount}
            </div>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('pesan', true)}
            className="bg-[#141414] border border-[#222222] hover:border-[#FF6B00]/50 rounded-2xl p-4 text-left transition-colors"
          >
            <div className="text-[10px] font-mono tracking-[0.16em] text-[#888888] uppercase">
              {tr(lang, 'stat_deleted')}
            </div>
            <div className="mt-2.5 text-[30px] font-bold text-[#FF6B00] leading-none tabular-nums">
              {deletedMessagesCount}
            </div>
          </button>
        </div>
      </section>

      {/* Section AKTIVITAS: Mini Bar Chart */}
      <section id="aktivitas-section">
        <ActivityTimeline logs={logs} lang={lang} />
      </section>

      {/* Section INFORMASI PERANGKAT */}
      <section>
        <div className="text-[11px] font-mono tracking-[0.22em] text-[#888888] uppercase mb-2.5">
          {tr(lang, 'section_device')}
        </div>
        <div className="bg-[#141414] border border-[#222222] rounded-2xl divide-y divide-[#1E1E1E]">
          {deviceRows.map((row) => {
            return (
              <div
                key={row.label}
                className="px-4 py-3 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-[10px] bg-[#1B1B1B] border border-[#262626] flex items-center justify-center text-white shrink-0">
                    {row.icon === 'logo' ? (
                      <SaverlyLogoIcon size={17} />
                    ) : (
                      <row.icon size={17} />
                    )}
                  </span>
                  <span className="text-sm text-[#888888] truncate">{row.label}</span>
                </div>
                <span className="text-[13px] font-semibold text-white font-mono tabular-nums text-right truncate max-w-[55%]">
                  {row.value}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Section PERSIAPAN */}
      <section>
        <div className="text-[11px] font-mono tracking-[0.22em] text-[#888888] uppercase mb-2.5">
          {tr(lang, 'section_prep')}
        </div>
        <div className="bg-[#141414] border border-[#222222] rounded-2xl divide-y divide-[#1E1E1E]">
          {prepItems.map((item) => {
            const Icon = prepIcons[item.id] ?? Folder;
            return (
              <div
                key={item.id}
                className="px-4 py-3.5 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-[10px] bg-[#1B1B1B] border border-[#262626] flex items-center justify-center text-white shrink-0">
                    <Icon size={17} />
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-white truncate">
                      {item.title}
                    </div>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          item.active ? 'bg-[#FF6B00]' : 'bg-[#555555]'
                        }`}
                      />
                      <span
                        className={`text-xs font-mono truncate ${
                          item.active ? 'text-[#D4D4D4]' : 'text-[#888888]'
                        }`}
                      >
                        {item.statusText}
                      </span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onOpenModal('persiapan', item)}
                  className="px-3.5 py-1.5 rounded-lg bg-[#1A1A1A] border border-[#2A2A2A] hover:border-[#FF6B00]/60 text-[11px] font-mono font-semibold tracking-wider text-white transition-colors shrink-0"
                >
                  {item.actionLabel}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Section AKSES CEPAT: Horizontal scroll rapi, diam total tanpa animasi/indikator */}
      <section>
        <div className="text-[11px] font-mono tracking-[0.22em] text-[#888888] uppercase mb-2.5">
          {tr(lang, 'section_quick')}
        </div>

        <div className="-mx-4 overflow-x-auto touch-pan-x no-scrollbar">
          <div className="flex flex-row gap-[10px] px-4 w-max">
            {quickAccessItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={item.onClick}
                  className="w-[110px] h-[132px] shrink-0 rounded-[18px] bg-[#121212] border border-[#262626] p-[12px] flex flex-col items-center justify-center gap-1.5 text-center"
                >
                  <span className="w-[48px] h-[48px] rounded-[14px] bg-[#1A1A1A] border border-[#262626] flex items-center justify-center text-white shrink-0">
                    <Icon size={20} />
                  </span>
                  <div className="w-full min-w-0">
                    <div className="text-[13px] font-bold text-white leading-[1.15] text-center line-clamp-2">
                      {item.title}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#888888] leading-[1.2] text-center truncate">
                      {item.desc}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Footer SUPPORT BY + VERSI 1.0 */}
      <footer className="pt-2 pb-2 text-center space-y-1">
        <div className="text-[10px] font-mono tracking-[0.2em] text-[#666666] uppercase">
          SAVERLY SUPPORT BY DAPP - VERSION TERBARU
        </div>
        <div className="text-[10px] font-mono tracking-[0.18em] text-[#555555] uppercase">
          VERSI 1.0
        </div>
      </footer>
    </div>
  );
};
