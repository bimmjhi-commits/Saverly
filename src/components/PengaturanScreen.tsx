import React, { useEffect, useState } from 'react';
import {
  BellRing,
  ChevronRight,
  Eye,
  FolderPlus,
  Highlighter,
  Lock,
  MessageSquareReply,
  X,
} from 'lucide-react';
import {
  AutoResponseHistoryItem,
  AutoSavedStatusRecord,
  LockMethod,
  SaverlySettingsState,
} from '../types/saverly';
import {
  enrollBiometricCredential,
  getBiometricAvailabilityDetail,
} from '../utils/biometricHelper';
import {
  isNativeAndroid,
  requestNativeAllFilesAccess,
} from '../services/nativeBridge';
import { PinDotsNumpad } from './PinDotsNumpad';
import { AutoSvDetailPage } from './AutoSvDetailPage';
import { AutoResponseDetailPage } from './AutoResponseDetailPage';

type SettingsDialogType =
  | 'NONE'
  | 'APP_LOCK'
  | 'HIGHLIGHT_WORDS'
  | 'KEYWORD_NOTIFS'
  | 'DELETE_MESSAGES'
  | 'DELETE_LOGS';

type SettingsSubPage = 'MAIN' | 'AUTO_SV' | 'AUTO_RESPONSE';

interface PengaturanScreenProps {
  settings: SaverlySettingsState;
  hasLockConfigured: boolean;
  initialDialog?: SettingsDialogType;
  autoSavedStatuses: AutoSavedStatusRecord[];
  autoResponseHistory: AutoResponseHistoryItem[];
  onClose: () => void;
  onUpdateSettings: (
    updater: (prev: SaverlySettingsState) => SaverlySettingsState
  ) => void;
  onToggleForegroundService: (enabled: boolean) => void;
  onSetLockSecret: (method: LockMethod, raw: string) => Promise<void>;
  onClearLock: () => void;
  onDeleteAllMessages: () => void;
  onDeleteAllLogs: () => void;
  onSyncAutoSavedStatuses: (items: AutoSavedStatusRecord[]) => void;
  onRunAutoSvWeb: () => Promise<number>;
  onDeleteAutoSavedStatus: (id: string) => Promise<void>;
  onSyncAutoResponseHistory: (items: AutoResponseHistoryItem[]) => void;
  onClearAutoResponseHistory: () => void;
  onSimulateAutoResponse?: (sender: string, text: string) => void;
  onShowToast: (msg: string) => void;
}

export const PengaturanScreen: React.FC<PengaturanScreenProps> = ({
  settings,
  hasLockConfigured,
  initialDialog = 'NONE',
  autoSavedStatuses,
  autoResponseHistory,
  onClose,
  onUpdateSettings,
  onToggleForegroundService,
  onSetLockSecret,
  onClearLock,
  onDeleteAllMessages,
  onDeleteAllLogs,
  onSyncAutoSavedStatuses,
  onRunAutoSvWeb,
  onDeleteAutoSavedStatus,
  onSyncAutoResponseHistory,
  onClearAutoResponseHistory,
  onSimulateAutoResponse,
  onShowToast,
}) => {
  const [subPage, setSubPage] = useState<SettingsSubPage>('MAIN');
  const [activeDialog, setActiveDialog] = useState<SettingsDialogType>(initialDialog);
  const [deleteConfirmStep, setDeleteConfirmStep] = useState<1 | 2>(1);

  if (subPage === 'AUTO_SV') {
    return (
      <AutoSvDetailPage
        settings={settings}
        savedStatuses={autoSavedStatuses}
        onBack={() => setSubPage('MAIN')}
        onUpdateSettings={onUpdateSettings}
        onSyncSavedStatuses={onSyncAutoSavedStatuses}
        onRunAutoSvWeb={onRunAutoSvWeb}
        onDeleteSavedStatus={onDeleteAutoSavedStatus}
        onShowToast={onShowToast}
      />
    );
  }

  if (subPage === 'AUTO_RESPONSE') {
    return (
      <AutoResponseDetailPage
        settings={settings}
        history={autoResponseHistory}
        onBack={() => setSubPage('MAIN')}
        onUpdateSettings={onUpdateSettings}
        onSyncHistory={onSyncAutoResponseHistory}
        onClearHistory={onClearAutoResponseHistory}
        onSimulateIncomingMessage={onSimulateAutoResponse}
        onShowToast={onShowToast}
      />
    );
  }

  const autoSvTypeLabel =
    settings.autoSvMediaType === 'PHOTO'
      ? 'Foto saja'
      : settings.autoSvMediaType === 'VIDEO'
        ? 'Video saja'
        : 'Foto & Video';

  const autoSvSummary = `Auto SV: ${
    settings.autoStatusViewEnabled ? 'ON' : 'OFF'
  } - ${autoSvTypeLabel}`;

  const activeAutoReplyCount = settings.autoResponseRules.filter(
    (r) => r.active && r.trigger.trim().length > 0
  ).length;

  const autoResponseSummary = `Auto Response: ${
    settings.autoResponseEnabled ? 'ON' : 'OFF'
  } - ${activeAutoReplyCount} kata kunci aktif`;

  return (
    <div className="min-h-screen w-full bg-[#0A0A0A] text-white">
      <div className="max-w-3xl mx-auto px-4 py-4 space-y-5">
        {/* Header */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="w-10 h-10 rounded-full bg-[#121212] border border-[#262626] flex items-center justify-center text-white hover:bg-[#181818] cursor-pointer shrink-0"
          >
            <X className="w-[18px] h-[18px]" />
          </button>
          <h1 className="text-[22px] font-bold text-white">Pengaturan</h1>
        </div>

        {/* PENANGKAPAN */}
        <section className="space-y-2.5">
          <SectionTitle text="PENANGKAPAN" />
          <ToggleCard
            title="Simpan pesan masuk"
            checked={settings.saveMessages}
            onChange={(checked) =>
              onUpdateSettings((prev) => ({ ...prev, saveMessages: checked }))
            }
          />
          <ToggleCard
            title="Simpan pesan grup"
            checked={settings.saveGroupMessages}
            onChange={(checked) =>
              onUpdateSettings((prev) => ({
                ...prev,
                saveGroupMessages: checked,
              }))
            }
          />
          <ToggleCard
            title="Layanan latar belakang"
            checked={settings.foregroundServiceEnabled}
            onChange={onToggleForegroundService}
          />
        </section>

        {/* KEAMANAN */}
        <section className="space-y-2.5">
          <SectionTitle text="KEAMANAN" />
          <ActionCard
            icon={<Lock className="w-[19px] h-[19px]" />}
            title="KUNCI APLIKASI (PIN / SIDIK JARI)"
            subtitle={
              hasLockConfigured
                ? `Aktif (${settings.lockMethod}${
                    settings.biometricEnabled ? ' + Sidik Jari' : ''
                  })`
                : 'Nonaktif'
            }
            onClick={() => setActiveDialog('APP_LOCK')}
          />
        </section>

        {/* KATA KUNCI */}
        <section className="space-y-2.5">
          <SectionTitle text="KATA KUNCI" />
          <ActionCard
            icon={<Highlighter className="w-[19px] h-[19px]" />}
            title="Sorot Kata"
            subtitle={`${settings.highlightedWords.length} kata disorot`}
            onClick={() => setActiveDialog('HIGHLIGHT_WORDS')}
          />
          <ActionCard
            icon={<BellRing className="w-[19px] h-[19px]" />}
            title="Notifikasi Kata Kunci"
            subtitle={`${settings.keywordNotifications.length} kata kunci aktif${
              settings.keywordVibrationEnabled ? ' · Getar aktif' : ''
            }`}
            onClick={() => setActiveDialog('KEYWORD_NOTIFS')}
          />
        </section>

        {/* APLIKASI */}
        <section className="space-y-2.5">
          <SectionTitle text="APLIKASI" />
          <div className="rounded-[14px] bg-[#121212] border border-[#262626] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-4">
              <span className="text-sm font-medium text-white">
                Hapus pesan lama otomatis
              </span>
              <SwitchControl
                checked={settings.autoDeleteOld}
                onChange={(checked) =>
                  onUpdateSettings((prev) => ({
                    ...prev,
                    autoDeleteOld: checked,
                  }))
                }
              />
            </div>

            {settings.autoDeleteOld && (
              <div className="grid grid-cols-2 gap-2">
                {([30, 90] as const).map((days) => {
                  const active = settings.autoDeleteDays === days;
                  return (
                    <button
                      key={days}
                      type="button"
                      onClick={() =>
                        onUpdateSettings((prev) => ({
                          ...prev,
                          autoDeleteDays: days,
                        }))
                      }
                      className={`py-2 rounded-[10px] border text-xs font-mono font-bold cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-white text-black border-white'
                          : 'bg-[#0A0A0A] text-[#888888] border-[#262626]'
                      }`}
                    >
                      {days} hari
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <ToggleCard
            title="Akses folder media"
            checked={settings.mediaFolderAccess}
            onChange={(checked) =>
              onUpdateSettings((prev) => ({
                ...prev,
                mediaFolderAccess: checked,
              }))
            }
          />

          <ActionCard
            icon={<Eye className="w-[19px] h-[19px]" />}
            title="Auto SV (Auto View & Save Status)"
            subtitle={autoSvSummary}
            showChevron
            onClick={() => setSubPage('AUTO_SV')}
          />

          <ToggleCard
            title="Simpan Stiker WhatsApp"
            checked={settings.stickerSavingEnabled}
            onChange={(checked) =>
              onUpdateSettings((prev) => ({
                ...prev,
                stickerSavingEnabled: checked,
              }))
            }
          />

          <ActionCard
            icon={<MessageSquareReply className="w-[19px] h-[19px]" />}
            title="Auto Response (Balasan Otomatis)"
            subtitle={autoResponseSummary}
            showChevron
            onClick={() => setSubPage('AUTO_RESPONSE')}
          />

          <ActionCard
            icon={<FolderPlus className="w-[19px] h-[19px]" />}
            title="IZINKAN AKSES SEMUA FILE"
            subtitle="MANAGE_EXTERNAL_STORAGE & scan folder .Statuses"
            onClick={() => {
              if (isNativeAndroid()) {
                void requestNativeAllFilesAccess();
              } else {
                onUpdateSettings((prev) => ({ ...prev, mediaPermGranted: true }));
                onShowToast('Akses semua file diizinkan (MANAGE_EXTERNAL_STORAGE).');
              }
            }}
          />
        </section>

        {/* HAPUS DATA */}
        <section className="space-y-2.5">
          <SectionTitle text="HAPUS DATA" />
          <DangerCard
            label="HAPUS SEMUA PESAN"
            onClick={() => {
              setDeleteConfirmStep(1);
              setActiveDialog('DELETE_MESSAGES');
            }}
          />
          <DangerCard
            label="HAPUS RIWAYAT AKTIVITAS"
            onClick={() => {
              setDeleteConfirmStep(1);
              setActiveDialog('DELETE_LOGS');
            }}
          />
        </section>

        {/* TENTANG & PREVIEW ICON */}
        <section className="space-y-2.5 pt-1 pb-6">
          <SectionTitle text="TENTANG" />
          <div className="rounded-[16px] bg-[#121212] border border-[#262626] p-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <img
                src="/icon.png"
                alt="Ikon Aplikasi SAVERLY"
                className="w-14 h-14 rounded-[14px] border border-[#262626] bg-black object-cover shrink-0"
              />
              <div className="min-w-0">
                <p className="text-sm font-bold text-white tracking-wide">
                  SAVERLY
                </p>
                <p className="text-[11px] font-mono text-[#888888]">
                  Versi 2.5.0 · Penyimpanan Lokal Offline
                </p>
                <p className="text-[11px] text-[#AAAAAA] mt-0.5">
                  Preview Icon Aplikasi (Kotak &amp; Bulat)
                </p>
              </div>
            </div>

            <img
              src="/icon.png"
              alt="Ikon Bulat SAVERLY"
              className="w-12 h-12 rounded-full border border-[#262626] bg-black object-cover shrink-0"
            />
          </div>
        </section>
      </div>

      {/* Dialogs */}
      {activeDialog === 'APP_LOCK' && (
        <AppLockDialog
          settings={settings}
          hasLockConfigured={hasLockConfigured}
          onDismiss={() => setActiveDialog('NONE')}
          onSaveLock={async (method, secret, bio) => {
            if (bio) {
              const enrolled = await enrollBiometricCredential();
              if (!enrolled) {
                onShowToast(
                  'Sidik jari tidak tersedia atau dibatalkan; menyimpan kunci PIN/Password.'
                );
              }
              await onSetLockSecret(method, secret);
              onUpdateSettings((prev) => ({
                ...prev,
                lockMethod: method,
                biometricEnabled: enrolled,
              }));
            } else {
              await onSetLockSecret(method, secret);
              onUpdateSettings((prev) => ({
                ...prev,
                lockMethod: method,
                biometricEnabled: false,
              }));
            }
            onShowToast('Kunci aplikasi berhasil disimpan.');
            setActiveDialog('NONE');
          }}
          onDisableLock={() => {
            onClearLock();
            onShowToast('Kunci aplikasi dimatikan.');
            setActiveDialog('NONE');
          }}
        />
      )}

      {activeDialog === 'HIGHLIGHT_WORDS' && (
        <WordListDialog
          title="Sorot Kata"
          hint="Masukkan kata untuk disorot..."
          words={settings.highlightedWords}
          onAdd={(w) =>
            onUpdateSettings((prev) => ({
              ...prev,
              highlightedWords: Array.from(
                new Set([...prev.highlightedWords, w])
              ),
            }))
          }
          onRemove={(w) =>
            onUpdateSettings((prev) => ({
              ...prev,
              highlightedWords: prev.highlightedWords.filter((item) => item !== w),
            }))
          }
          onDismiss={() => setActiveDialog('NONE')}
        />
      )}

      {activeDialog === 'KEYWORD_NOTIFS' && (
        <WordListDialog
          title="Notifikasi Kata Kunci"
          hint="Masukkan kata pemicu notifikasi..."
          words={settings.keywordNotifications}
          extraToggle={{
            label: 'Getar saat kata kunci muncul',
            checked: settings.keywordVibrationEnabled,
            onChange: (checked) =>
              onUpdateSettings((prev) => ({
                ...prev,
                keywordVibrationEnabled: checked,
              })),
          }}
          onAdd={(w) =>
            onUpdateSettings((prev) => ({
              ...prev,
              keywordNotifications: Array.from(
                new Set([...prev.keywordNotifications, w])
              ),
            }))
          }
          onRemove={(w) =>
            onUpdateSettings((prev) => ({
              ...prev,
              keywordNotifications: prev.keywordNotifications.filter(
                (item) => item !== w
              ),
            }))
          }
          onDismiss={() => setActiveDialog('NONE')}
        />
      )}

      {(activeDialog === 'DELETE_MESSAGES' || activeDialog === 'DELETE_LOGS') && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-[20px] bg-[#121212] border border-[#262626] p-5 space-y-4">
            <h2 className="text-lg font-bold text-white">
              {deleteConfirmStep === 1
                ? activeDialog === 'DELETE_MESSAGES'
                  ? 'Hapus Semua Pesan?'
                  : 'Hapus Riwayat Aktivitas?'
                : 'Konfirmasi Terakhir'}
            </h2>
            <p className="text-[13px] text-[#888888] leading-relaxed">
              {deleteConfirmStep === 1
                ? 'Data yang dihapus dari database lokal tidak dapat dikembalikan.'
                : 'Tekan YA, HAPUS untuk mengosongkan database sekarang.'}
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setActiveDialog('NONE')}
                className="h-10 px-4 rounded-xl text-xs font-semibold text-white hover:bg-[#181818] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  if (deleteConfirmStep === 1) {
                    setDeleteConfirmStep(2);
                  } else {
                    if (activeDialog === 'DELETE_MESSAGES') {
                      onDeleteAllMessages();
                    } else {
                      onDeleteAllLogs();
                    }
                    onShowToast('Data berhasil dihapus.');
                    setActiveDialog('NONE');
                  }
                }}
                className="h-10 px-4 rounded-xl bg-[#EF4444] text-white text-xs font-bold hover:bg-red-600 cursor-pointer whitespace-nowrap"
              >
                {deleteConfirmStep === 1 ? 'Lanjutkan' : 'YA, HAPUS'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const SectionTitle: React.FC<{ text: string }> = ({ text }) => (
  <h2 className="text-[11px] font-mono text-[#888888] tracking-[0.18em]">
    {text}
  </h2>
);

const SwitchControl: React.FC<{
  checked: boolean;
  onChange: (checked: boolean) => void;
}> = ({ checked, onChange }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={() => onChange(!checked)}
    className={`w-12 h-7 rounded-full p-1 transition-colors cursor-pointer shrink-0 border ${
      checked
        ? 'bg-white border-white'
        : 'bg-[#0A0A0A] border-[#262626]'
    }`}
  >
    <span
      className={`block w-5 h-5 rounded-full transition-transform ${
        checked
          ? 'translate-x-5 bg-black'
          : 'translate-x-0 bg-[#888888]'
      }`}
    />
  </button>
);

const ToggleCard: React.FC<{
  title: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}> = ({ title, checked, onChange }) => (
  <div className="rounded-[14px] bg-[#121212] border border-[#262626] p-3.5 flex items-center justify-between gap-4 min-h-[56px]">
    <span className="text-sm font-medium text-white">{title}</span>
    <SwitchControl checked={checked} onChange={onChange} />
  </div>
);

const ActionCard: React.FC<{
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  showChevron?: boolean;
  onClick: () => void;
}> = ({ icon, title, subtitle, showChevron, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className="w-full text-left rounded-[14px] bg-[#121212] border border-[#262626] hover:border-[#3A3A3A] p-3.5 flex items-center justify-between gap-3 cursor-pointer min-h-[60px]"
  >
    <div className="flex items-center gap-3 min-w-0">
      <span className="text-white shrink-0">{icon}</span>
      <div className="min-w-0">
        <p className="text-[13px] font-bold text-white">{title}</p>
        <p className="text-[11px] text-[#888888] truncate">{subtitle}</p>
      </div>
    </div>
    {showChevron && <ChevronRight className="w-4 h-4 text-[#888888] shrink-0" />}
  </button>
);

const DangerCard: React.FC<{ label: string; onClick: () => void }> = ({
  label,
  onClick,
}) => (
  <button
    type="button"
    onClick={onClick}
    className="w-full rounded-[14px] bg-[#121212] border border-[#EF4444]/45 hover:bg-[#EF4444]/10 p-3.5 flex items-center justify-center text-xs font-mono font-bold text-[#EF4444] cursor-pointer min-h-[48px]"
  >
    {label}
  </button>
);

const AppLockDialog: React.FC<{
  settings: SaverlySettingsState;
  hasLockConfigured: boolean;
  onDismiss: () => void;
  onSaveLock: (method: LockMethod, secret: string, bio: boolean) => Promise<void>;
  onDisableLock: () => void;
}> = ({
  settings,
  hasLockConfigured,
  onDismiss,
  onSaveLock,
  onDisableLock,
}) => {
  const [selectedMethod, setSelectedMethod] = useState<LockMethod>(
    settings.lockMethod === 'NONE' ? 'PIN4' : settings.lockMethod
  );
  const [secret, setSecret] = useState('');
  const [bioEnabled, setBioEnabled] = useState(settings.biometricEnabled);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pinShake, setPinShake] = useState(false);
  const [bioSupported, setBioSupported] = useState(false);

  useEffect(() => {
    void getBiometricAvailabilityDetail().then((detail) => {
      setBioSupported(detail.available);
      if (!detail.available) {
        setBioEnabled(false);
      }
    });
  }, []);

  const isPin = selectedMethod === 'PIN4' || selectedMethod === 'PIN6';
  const reqLen: 4 | 6 = selectedMethod === 'PIN6' ? 6 : 4;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const valid =
      selectedMethod === 'PIN4'
        ? secret.length === 4
        : selectedMethod === 'PIN6'
          ? secret.length === 6
          : selectedMethod === 'PASSWORD'
            ? secret.length >= 4
            : false;

    if (!valid) {
      setErrorMsg(
        isPin
          ? `Masukkan ${reqLen} digit PIN terlebih dahulu.`
          : 'Password minimal 4 karakter.'
      );
      if (isPin) {
        setPinShake(true);
        window.setTimeout(() => setPinShake(false), 500);
      }
      return;
    }
    await onSaveLock(selectedMethod, secret, bioSupported ? bioEnabled : false);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <form
        onSubmit={handleSave}
        className="w-full max-w-sm max-h-[92vh] overflow-y-auto rounded-[20px] bg-[#121212] border border-[#262626] p-5 space-y-4"
      >
        <h2 className="text-lg font-bold text-white">Kunci Aplikasi</h2>

        <div className="grid grid-cols-3 gap-1.5">
          {(
            [
              ['PIN4', 'PIN 4'],
              ['PIN6', 'PIN 6'],
              ['PASSWORD', 'Pass'],
            ] as const
          ).map(([m, label]) => {
            const active = selectedMethod === m;
            return (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setSelectedMethod(m);
                  setSecret('');
                  setErrorMsg(null);
                }}
                className={`py-2 rounded-[10px] border text-[11px] font-bold cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-white text-black border-white'
                    : 'bg-[#0A0A0A] text-[#888888] border-[#262626]'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        {isPin ? (
          <div className="space-y-1">
            <p className="text-center text-xs text-[#888888]">
              Buat PIN {reqLen} digit baru
            </p>
            <PinDotsNumpad
              length={reqLen}
              value={secret}
              onChange={(val) => {
                setSecret(val);
                setErrorMsg(null);
              }}
              isError={pinShake}
              compact
            />
          </div>
        ) : (
          <input
            type="password"
            value={secret}
            onChange={(e) => {
              setSecret(e.target.value);
              setErrorMsg(null);
            }}
            placeholder="Minimal 4 karakter"
            className="w-full h-11 px-3.5 rounded-xl bg-[#0A0A0A] border border-[#262626] text-sm text-white placeholder:text-[#888888] focus:outline-none focus:border-white"
          />
        )}

        {bioSupported ? (
          <div className="rounded-xl bg-[#0A0A0A] border border-[#262626] px-3.5 py-2.5 flex items-center justify-between gap-3">
            <span className="text-[13px] text-white font-medium">
              Gunakan Sidik Jari
            </span>
            <SwitchControl checked={bioEnabled} onChange={setBioEnabled} />
          </div>
        ) : (
          <div className="rounded-xl bg-[#0A0A0A] border border-[#262626] px-3.5 py-2.5">
            <p className="text-xs text-[#888888]">
              Perangkat tidak mendukung sidik jari
            </p>
          </div>
        )}

        {errorMsg && (
          <p className="text-[11px] text-[#EF4444] text-center">{errorMsg}</p>
        )}

        {hasLockConfigured && (
          <button
            type="button"
            onClick={onDisableLock}
            className="w-full h-10 rounded-xl border border-[#262626] text-xs font-semibold text-[#EF4444] hover:bg-[#EF4444]/10 cursor-pointer"
          >
            Matikan Kunci Aplikasi
          </button>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onDismiss}
            className="h-10 px-4 rounded-xl text-xs font-semibold text-white hover:bg-[#181818] cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            className="h-10 px-4 rounded-xl bg-white text-black text-xs font-bold hover:bg-neutral-200 cursor-pointer"
          >
            Simpan
          </button>
        </div>
      </form>
    </div>
  );
};

const WordListDialog: React.FC<{
  title: string;
  hint: string;
  words: string[];
  extraToggle?: {
    label: string;
    checked: boolean;
    onChange: (checked: boolean) => void;
  };
  onAdd: (word: string) => void;
  onRemove: (word: string) => void;
  onDismiss: () => void;
}> = ({ title, hint, words, extraToggle, onAdd, onRemove, onDismiss }) => {
  const [input, setInput] = useState('');

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (trimmed) {
      onAdd(trimmed);
      setInput('');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-[20px] bg-[#121212] border border-[#262626] p-5 space-y-4">
        <h2 className="text-lg font-bold text-white">{title}</h2>

        {extraToggle && (
          <div className="rounded-[12px] bg-[#0A0A0A] border border-[#262626] px-3.5 py-2.5 flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-white">
              {extraToggle.label}
            </span>
            <SwitchControl
              checked={extraToggle.checked}
              onChange={extraToggle.onChange}
            />
          </div>
        )}

        <form onSubmit={handleAdd} className="flex items-center gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={hint}
            className="flex-1 h-11 px-3 rounded-xl bg-[#0A0A0A] border border-[#262626] text-xs text-white placeholder:text-[#888888] focus:outline-none focus:border-white"
          />
          <button
            type="submit"
            className="h-11 px-4 rounded-xl bg-white text-black font-bold text-sm hover:bg-neutral-200 cursor-pointer shrink-0"
          >
            +
          </button>
        </form>

        <div className="max-h-56 overflow-y-auto space-y-1.5">
          {words.length === 0 ? (
            <p className="text-xs text-[#888888]">
              Belum ada kata ditambahkan.
            </p>
          ) : (
            words.map((word) => (
              <div
                key={word}
                className="rounded-[10px] bg-[#0A0A0A] border border-[#262626] px-3 py-2 flex items-center justify-between gap-2"
              >
                <span className="text-[13px] text-white truncate">{word}</span>
                <button
                  type="button"
                  onClick={() => onRemove(word)}
                  className="text-[11px] font-semibold text-[#EF4444] hover:underline cursor-pointer shrink-0"
                >
                  Hapus
                </button>
              </div>
            ))
          )}
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={onDismiss}
            className="h-10 px-5 rounded-xl bg-white text-black text-xs font-bold hover:bg-neutral-200 cursor-pointer"
          >
            Selesai
          </button>
        </div>
      </div>
    </div>
  );
};
