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
  Highlighter,
  FileBadge,
  Coffee,
  ArrowRight,
} from 'lucide-react';
import { ActivityChart } from '../ActivityChart';
import { SaverlyLogoIcon } from '../SaverlyLogo';
import { ModalType, PrepItem, SaverlyState, TabKey } from '../../types';

interface BerandaPageProps {
  state: SaverlyState;
  savedMessagesCount: number;
  deletedMessagesCount: number;
  dataUsageMb: string;
  onSelectTab: (tab: TabKey, filterDeleted?: boolean) => void;
  onOpenModal: (modal: ModalType, prepItem?: PrepItem) => void;
}

export const BerandaPage: React.FC<BerandaPageProps> = ({
  state,
  savedMessagesCount,
  deletedMessagesCount,
  dataUsageMb,
  onSelectTab,
  onOpenModal,
}) => {
  const deviceRows = [
    { icon: Smartphone, label: 'Model', value: 'Xiaomi 2310FPCA4G' },
    { icon: Box, label: 'Android', value: '15 (API 35)' },
    { icon: Cpu, label: 'CPU', value: '8 inti · arm64-v8a' },
    { icon: MemoryStick, label: 'RAM', value: '3.6 / 5.5 GB' },
    { icon: HardDrive, label: 'Penyimpanan', value: '74 / 106 GB' },
    { icon: BatteryCharging, label: 'Baterai', value: `${state.batteryPercent}%` },
    { icon: 'logo' as const, label: 'Data SAVERLY', value: `${dataUsageMb} MB` },
  ];

  const prepIcons: Record<string, React.ComponentType<{ size?: number; className?: string }>> = {
    'prep-folder': Folder,
    'prep-notif-access': Bell,
    'prep-notif-perm': BellRing,
    'prep-contacts': Contact2,
    'prep-battery': Battery,
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Hero Title */}
      <section className="pt-1">
        <div className="text-[11px] font-mono tracking-[0.24em] text-[#888888] uppercase">
          GHOST MODE
        </div>
        <h1 className="mt-1.5 text-[28px] sm:text-[32px] font-bold tracking-tight text-white leading-tight">
          Simpan yang hilang.
        </h1>

        {/* 2 Stat Cards Side-by-Side */}
        <div className="grid grid-cols-2 gap-3 mt-5">
          <button
            type="button"
            onClick={() => onSelectTab('pesan', false)}
            className="bg-[#141414] border border-[#222222] hover:border-[#333333] rounded-2xl p-4 text-left transition-colors"
          >
            <div className="text-[10px] font-mono tracking-[0.16em] text-[#888888] uppercase">
              PESAN TERSIMPAN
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
              TERHAPUS
            </div>
            <div className="mt-2.5 text-[30px] font-bold text-[#FF6B00] leading-none tabular-nums">
              {deletedMessagesCount}
            </div>
          </button>
        </div>
      </section>

      {/* Section AKTIVITAS */}
      <section id="aktivitas-section">
        <div className="text-[11px] font-mono tracking-[0.22em] text-[#888888] uppercase mb-2.5">
          AKTIVITAS
        </div>
        <ActivityChart data={state.activity} />
      </section>

      {/* Section INFORMASI PERANGKAT */}
      <section>
        <div className="text-[11px] font-mono tracking-[0.22em] text-[#888888] uppercase mb-2.5">
          INFORMASI PERANGKAT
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
                <span className="text-[13px] font-semibold text-white font-mono tabular-nums text-right shrink-0">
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
          PERSIAPAN
        </div>
        <div className="bg-[#141414] border border-[#222222] rounded-2xl divide-y divide-[#1E1E1E]">
          {state.prepItems.map((item) => {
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
                        className={`text-xs font-mono ${
                          item.active ? 'text-[#D4D4D4]' : 'text-[#666666]'
                        }`}
                      >
                        {item.active ? item.statusActiveText : item.statusInactiveText}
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

      {/* Section AKSES CEPAT */}
      <section>
        <div className="text-[11px] font-mono tracking-[0.22em] text-[#888888] uppercase mb-2.5">
          AKSES CEPAT
        </div>
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => onOpenModal('sorot-kata')}
            className="bg-[#141414] border border-[#222222] hover:border-[#333333] rounded-2xl p-4 text-left flex flex-col justify-between transition-colors"
          >
            <span className="w-10 h-10 rounded-xl bg-[#1B1B1B] border border-[#262626] flex items-center justify-center text-white mb-4">
              <Highlighter size={18} />
            </span>
            <div>
              <div className="text-[15px] font-semibold text-white">Sorot Kata</div>
              <p className="mt-1 text-xs text-[#888888] leading-relaxed line-clamp-3">
                Warnai pesan yang berisi kata penting, misalnya kata kasar jadi orange.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onOpenModal('buat-sticker')}
            className="bg-[#141414] border border-[#222222] hover:border-[#333333] rounded-2xl p-4 text-left flex flex-col justify-between transition-colors"
          >
            <span className="w-10 h-10 rounded-xl bg-[#1B1B1B] border border-[#262626] flex items-center justify-center text-white mb-4">
              <FileBadge size={18} />
            </span>
            <div>
              <div className="text-[15px] font-semibold text-white">Buat Sticker</div>
              <p className="mt-1 text-xs text-[#888888] leading-relaxed line-clamp-3">
                Buat stiker dari banyak gambar lalu masukkan ke WhatsApp.
              </p>
            </div>
          </button>
        </div>
      </section>

      {/* Section DONATE DEVELOPER */}
      <section>
        <div className="text-[11px] font-mono tracking-[0.22em] text-[#888888] uppercase mb-2.5">
          DONATE DEVELOPER
        </div>
        <button
          type="button"
          onClick={() => onOpenModal('donate')}
          className="w-full bg-[#141414] border border-[#222222] hover:border-[#333333] rounded-2xl p-4 flex items-center justify-between gap-3 text-left transition-colors"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <span className="w-10 h-10 rounded-full bg-[#1B1B1B] border border-[#262626] flex items-center justify-center text-white shrink-0">
              <Coffee size={18} />
            </span>
            <div className="min-w-0">
              <div className="text-[15px] font-semibold text-white">Dukung developer</div>
              <div className="text-xs text-[#888888] mt-0.5 truncate">
                Suka SAVERLY? Traktir DAPP lewat Saweria.
              </div>
            </div>
          </div>
          <ArrowRight size={16} className="text-[#888888] shrink-0" />
        </button>
      </section>

      {/* Footer */}
      <footer className="pt-2 pb-4 text-center">
        <p className="text-[10px] font-mono tracking-[0.16em] text-[#666666] uppercase">
          SAVERLY SUPPORT BY DAPP - VERSION TERBARU
        </p>
      </footer>
    </div>
  );
};
