import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FolderOpen,
  RefreshCw,
  Settings,
  ShieldCheck,
} from 'lucide-react';
import {
  ActivityLogEntity,
  SaverlySettingsState,
  SourcePackage,
} from '../types/saverly';
import { formatDateKey } from '../data/saverlyDatabase';

interface BerandaScreenProps {
  settings: SaverlySettingsState;
  savedCount: number;
  deletedCount: number;
  activityLogs: ActivityLogEntity[];
  postNotifGranted: boolean;
  onChangeSource: (pkg: SourcePackage) => void;
  onOpenSettings: () => void;
  onOpenNotificationListenerSettings: () => void;
  onRequestPostNotifications: () => void;
  onRequestMediaAccess: () => void;
  onToggleForegroundService: () => void;
}

const SOURCE_OPTIONS: { pkg: SourcePackage; label: string }[] = [
  { pkg: 'all', label: 'Semua WA' },
  { pkg: 'com.whatsapp', label: 'WhatsApp' },
  { pkg: 'com.whatsapp.w4b', label: 'WA Business' },
];

export const BerandaScreen: React.FC<BerandaScreenProps> = ({
  settings,
  savedCount,
  deletedCount,
  activityLogs,
  postNotifGranted,
  onChangeSource,
  onOpenSettings,
  onOpenNotificationListenerSettings,
  onRequestPostNotifications,
  onRequestMediaAccess,
  onToggleForegroundService,
}) => {
  const notifListenerEnabled = settings.listenerEnabled;
  const mediaPermGranted = settings.mediaPermGranted;

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-extrabold text-white tracking-wide leading-tight">
            SAVERLY
          </h1>
          <p className="text-[10px] font-mono text-[#888888] tracking-[0.15em]">
            LOCAL STORAGE EDITION
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Pengaturan"
          className="w-[44px] h-[44px] rounded-full bg-[#121212] border border-[#262626] flex items-center justify-center text-white hover:bg-[#181818] transition-colors cursor-pointer shrink-0"
        >
          <Settings className="w-5 h-5" />
        </button>
      </div>

      {/* Warning Banner when NotificationListenerService is NOT running */}
      {!notifListenerEnabled && (
        <button
          type="button"
          onClick={onOpenNotificationListenerSettings}
          className="w-full text-left rounded-xl bg-[#EF4444]/15 border border-[#EF4444] px-4 py-3 flex items-center gap-3 hover:bg-[#EF4444]/20 transition-colors cursor-pointer"
        >
          <AlertTriangle className="w-5 h-5 text-[#EF4444] shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-[#FCA5A5]">
              Layanan tidak berjalan - Ketuk untuk aktifkan
            </p>
            <p className="text-[11px] text-[#FECACA]/85">
              Aktifkan Akses Notifikasi untuk Saverly agar pesan WhatsApp masuk &amp; terhapus tersimpan otomatis.
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-lg bg-[#EF4444] text-white text-[10px] font-mono font-bold shrink-0 whitespace-nowrap">
            AKTIFKAN
          </span>
        </button>
      )}

      {/* Source Selector */}
      <div className="grid grid-cols-3 gap-2">
        {SOURCE_OPTIONS.map(({ pkg, label }) => {
          const active = settings.sourcePackage === pkg;
          return (
            <button
              key={pkg}
              type="button"
              onClick={() => onChangeSource(pkg)}
              className={`min-h-[42px] rounded-xl border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap px-2 ${
                active
                  ? 'bg-white text-black border-white'
                  : 'bg-[#121212] text-[#888888] border-[#262626] hover:text-white'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {/* Desktop 2-column grid for Hero + Activity / Permissions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-5 space-y-4">
          {/* Hero Ghost Mode Card */}
          <div
            className={`rounded-2xl bg-[#121212] border p-4 space-y-3 ${
              notifListenerEnabled
                ? 'border-[#22C55E]/45'
                : 'border-[#EF4444]/55'
            }`}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p
                  className={`text-[10px] font-mono tracking-[0.16em] ${
                    notifListenerEnabled ? 'text-[#22C55E]' : 'text-[#EF4444]'
                  }`}
                >
                  GHOST MODE SERVICE
                </p>
                <p className="mt-1 text-base font-bold text-white leading-snug">
                  {notifListenerEnabled
                    ? 'Aktif menangkap notifikasi'
                    : 'Akses notifikasi belum aktif'}
                </p>
              </div>
              {notifListenerEnabled ? (
                <CheckCircle2 className="w-[26px] h-[26px] text-[#22C55E] shrink-0" />
              ) : (
                <AlertTriangle className="w-[26px] h-[26px] text-[#EF4444] shrink-0" />
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl bg-[#0A0A0A] border border-[#262626] p-3">
                <p className="text-[10px] font-mono text-[#888888] tracking-[0.12em]">
                  TERSIMPAN
                </p>
                <p className="mt-1 text-[22px] font-extrabold text-white tabular-nums">
                  {savedCount}
                </p>
              </div>
              <div className="rounded-xl bg-[#0A0A0A] border border-[#262626] p-3">
                <p className="text-[10px] font-mono text-[#888888] tracking-[0.12em]">
                  TERHAPUS
                </p>
                <p className="mt-1 text-[22px] font-extrabold text-[#FF6B00] tabular-nums">
                  {deletedCount}
                </p>
              </div>
            </div>
          </div>

          {/* 7-Day Activity Bar Chart */}
          <div className="space-y-2">
            <h2 className="text-[11px] font-mono text-[#888888] tracking-[0.18em]">
              AKTIVITAS 7 HARI TERAKHIR
            </h2>
            <ActivityChartCard activityLogs={activityLogs} />
          </div>
        </div>

        {/* Native Android Permissions & Capture Controls */}
        <div className="lg:col-span-7 space-y-2.5">
          <h2 className="text-[11px] font-mono text-[#888888] tracking-[0.18em]">
            PERSIAPAN IZIN &amp; PENANGKAPAN
          </h2>

          <div className="space-y-2">
            <PermissionCard
              icon={<ShieldCheck className="w-[19px] h-[19px]" />}
              title="Akses Notifikasi WhatsApp"
              subtitle="Aktif - tangkap pesan masuk, terhapus, atau impor chat.txt"
              statusLabel={notifListenerEnabled ? 'Aktif' : 'Belum Aktif'}
              active={notifListenerEnabled}
              actionLabel="ATUR"
              onClick={onOpenNotificationListenerSettings}
            />

            <PermissionCard
              icon={<NotificationsActiveIcon />}
              title="Izin Notifikasi Saverly"
              subtitle="Izinkan Saverly menampilkan notifikasi pesan yang ditangkap"
              statusLabel={postNotifGranted ? 'Aktif' : 'Belum Aktif'}
              active={postNotifGranted}
              actionLabel={postNotifGranted ? 'AKTIF' : 'IZINKAN'}
              onClick={onRequestPostNotifications}
            />

            <PermissionCard
              icon={<FolderOpen className="w-[19px] h-[19px]" />}
              title="Akses Media & Status"
              subtitle={
                mediaPermGranted
                  ? 'Diizinkan memuat foto & video WhatsApp ke brankas lokal'
                  : 'Ketuk untuk memilih folder atau file media WhatsApp'
              }
              statusLabel={mediaPermGranted ? 'Aktif' : 'Belum Aktif'}
              active={mediaPermGranted}
              actionLabel={mediaPermGranted ? 'TAMBAH' : 'IZINKAN'}
              onClick={onRequestMediaAccess}
            />

            <PermissionCard
              icon={<RefreshCw className="w-[19px] h-[19px]" />}
              title="Layanan Latar Belakang"
              subtitle={
                settings.foregroundServiceEnabled
                  ? 'Pemantauan sesi lokal aktif menjaga sinkronisasi'
                  : 'Nonaktif — ketuk untuk mengaktifkan pemantauan sesi'
              }
              statusLabel={
                settings.foregroundServiceEnabled ? 'Aktif' : 'Nonaktif'
              }
              active={settings.foregroundServiceEnabled}
              actionLabel={
                settings.foregroundServiceEnabled ? 'MATIKAN' : 'MULAI'
              }
              onClick={onToggleForegroundService}
            />
          </div>
        </div>
      </div>
    </div>
  );
};

const NotificationsActiveIcon: React.FC = () => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="w-[19px] h-[19px]"
  >
    <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
    <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
    <path d="M4 2C2.8 3.7 2 5.7 2 8" />
    <path d="M22 8c0-2.3-.8-4.3-2-6" />
  </svg>
);

interface PermissionCardProps {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  statusLabel: string;
  active: boolean;
  actionLabel: string;
  onClick: () => void;
}

const PermissionCard: React.FC<PermissionCardProps> = ({
  icon,
  title,
  subtitle,
  statusLabel,
  active,
  actionLabel,
  onClick,
}) => (
  <button
    type="button"
    onClick={onClick}
    className="w-full text-left rounded-[14px] bg-[#121212] border border-[#262626] hover:border-[#3A3A3A] p-3.5 flex items-center gap-3 transition-colors cursor-pointer min-h-[68px]"
  >
    <div
      className={`w-[38px] h-[38px] rounded-[10px] bg-[#0A0A0A] border border-[#262626] flex items-center justify-center shrink-0 ${
        active ? 'text-[#22C55E]' : 'text-[#EF4444]'
      }`}
    >
      {icon}
    </div>

    <div className="flex-1 min-w-0">
      <div className="flex items-center gap-2 flex-wrap">
        <p className="text-sm font-semibold text-white truncate">{title}</p>
        <span
          className={`text-[10px] font-mono font-bold ${
            active ? 'text-[#22C55E]' : 'text-[#EF4444]'
          }`}
        >
          • {statusLabel}
        </span>
      </div>
      <p className="text-[11px] text-[#888888] leading-[15px] mt-0.5">
        {subtitle}
      </p>
    </div>

    <span
      className={`px-2.5 py-1.5 rounded-lg text-[10px] font-mono font-bold border shrink-0 whitespace-nowrap ${
        active
          ? 'bg-[#0A0A0A] border-[#262626] text-[#22C55E]'
          : 'bg-white border-white text-black'
      }`}
    >
      {actionLabel}
    </span>
  </button>
);

const ActivityChartCard: React.FC<{ activityLogs: ActivityLogEntity[] }> = ({
  activityLogs,
}) => {
  const days = Array.from({ length: 7 }, (_, i) => {
    const offset = 6 - i;
    const d = new Date();
    d.setDate(d.getDate() - offset);
    const key = formatDateKey(d.getTime());
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const count = activityLogs.filter((log) => log.dateKey === key).length;
    return { key, label: `${dd}/${mm}`, count };
  });

  const maxCount = Math.max(1, ...days.map((d) => d.count));

  return (
    <div className="rounded-[14px] bg-[#121212] border border-[#262626] p-3.5">
      {activityLogs.length === 0 ? (
        <p className="text-xs text-[#888888]">
          Belum ada aktivitas tercatat di database lokal.
        </p>
      ) : (
        <div className="h-[112px] flex items-end justify-between gap-2 pt-2">
          {days.map((day) => {
            const barHeight = Math.round(6 + (day.count / maxCount) * 62);
            return (
              <div
                key={day.key}
                className="flex-1 flex flex-col items-center justify-end"
              >
                <span className="text-[10px] font-mono text-[#888888] tabular-nums h-4">
                  {day.count > 0 ? day.count : ''}
                </span>
                <div
                  style={{ height: `${barHeight}px` }}
                  className={`w-[18px] mt-1 rounded-t-[5px] transition-all ${
                    day.count > 0 ? 'bg-[#FF6B00]' : 'bg-[#262626]'
                  }`}
                />
                <span className="mt-1.5 text-[9px] font-mono text-[#888888] tabular-nums">
                  {day.label}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
