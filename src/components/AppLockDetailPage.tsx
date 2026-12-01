import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Clock,
  Fingerprint,
  KeyRound,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import {
  LockMethod,
  LockPrimaryMethod,
  LockTimeoutMode,
  SaverlySettingsState,
} from '../types/saverly';
import {
  enrollBiometricCredential,
  getBiometricAvailabilityDetail,
} from '../utils/biometricHelper';

interface AppLockDetailPageProps {
  settings: SaverlySettingsState;
  hasLockConfigured: boolean;
  onBack: () => void;
  onUpdateSettings: (
    updater: (prev: SaverlySettingsState) => SaverlySettingsState
  ) => void;
  onSaveLock: (
    method: LockMethod,
    pin: string,
    extra: { primaryMode: LockPrimaryMethod; lockTimeout: LockTimeoutMode }
  ) => Promise<void>;
  onDisableLock: () => void;
  onShowToast: (msg: string) => void;
}

export const AppLockDetailPage: React.FC<AppLockDetailPageProps> = ({
  settings,
  hasLockConfigured,
  onBack,
  onUpdateSettings,
  onSaveLock,
  onDisableLock,
  onShowToast,
}) => {
  const [enabled, setEnabled] = useState<boolean>(hasLockConfigured);
  const [primaryMethod, setPrimaryMethod] = useState<LockPrimaryMethod>(
    settings.lockPrimaryMethod || (settings.biometricEnabled ? 'BIOMETRIC' : 'PIN')
  );
  const [lockTimeout, setLockTimeout] = useState<LockTimeoutMode>(
    settings.lockTimeout || 'IMMEDIATE'
  );
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [bioAvailable, setBioAvailable] = useState<boolean>(true);
  const [bioStatusMessage, setBioStatusMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    void getBiometricAvailabilityDetail().then((detail) => {
      setBioAvailable(detail.available);
      if (!detail.available) {
        setBioStatusMessage(
          detail.status === 'NONE_ENROLLED'
            ? 'Sidik jari belum didaftarkan di Pengaturan HP Anda.'
            : 'Perangkat ini tidak mendukung sensor sidik jari.'
        );
      } else {
        setBioStatusMessage(null);
      }
    });
  }, []);

  const handleToggleMaster = (nextEnabled: boolean) => {
    setErrorMsg(null);
    setEnabled(nextEnabled);
    if (!nextEnabled && hasLockConfigured) {
      onDisableLock();
      onShowToast('Kunci aplikasi dinonaktifkan');
    }
  };

  const handleTimeoutSelect = (mode: LockTimeoutMode) => {
    setLockTimeout(mode);
    if (hasLockConfigured && enabled) {
      onUpdateSettings((prev) => ({
        ...prev,
        lockTimeout: mode,
      }));
      onShowToast(
        mode === 'ONE_MINUTE'
          ? 'Aplikasi terkunci setelah 1 menit di latar belakang.'
          : 'Aplikasi langsung terkunci saat keluar.'
      );
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!enabled) {
      if (hasLockConfigured) {
        onDisableLock();
      }
      onShowToast('Kunci aplikasi dinonaktifkan');
      onBack();
      return;
    }

    // If lock is already active and user did not type a new PIN, check if only updating timeout / PIN method
    const cleanPin = pin.trim();
    const cleanConfirm = confirmPin.trim();

    if (cleanPin.length < 4 || cleanPin.length > 6 || !/^\d{4,6}$/.test(cleanPin)) {
      setErrorMsg(
        primaryMethod === 'BIOMETRIC'
          ? 'Wajib buat PIN cadangan berisi 4 sampai 6 digit angka.'
          : 'Buat PIN berisi 4 sampai 6 digit angka.'
      );
      return;
    }

    if (cleanPin !== cleanConfirm) {
      setErrorMsg('Konfirmasi PIN tidak cocok. Silakan periksa kembali.');
      return;
    }

    setSaving(true);
    try {
      if (primaryMethod === 'BIOMETRIC') {
        if (!bioAvailable) {
          setErrorMsg(
            bioStatusMessage || 'Sidik jari tidak tersedia di perangkat ini.'
          );
          return;
        }
        const enrolled = await enrollBiometricCredential();
        if (!enrolled) {
          setErrorMsg(
            'Verifikasi sidik jari gagal atau dibatalkan. Kunci belum diaktifkan.'
          );
          return;
        }
      }

      await onSaveLock('PIN', cleanPin, {
        primaryMode: primaryMethod,
        lockTimeout,
      });

      onShowToast(
        primaryMethod === 'BIOMETRIC'
          ? 'Kunci aplikasi Sidik Jari + PIN cadangan aktif.'
          : 'Kunci aplikasi PIN aktif.'
      );
      onBack();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#0A0A0A] text-white">
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="max-w-3xl mx-auto px-4 py-4 space-y-5 pb-12"
      >
        {/* Header */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            aria-label="Kembali"
            className="w-10 h-10 rounded-full bg-[#121212] border border-[#262626] flex items-center justify-center text-white hover:bg-[#181818] cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-[18px] h-[18px]" />
          </button>
          <div>
            <h1 className="text-lg font-bold text-white">Kunci Aplikasi</h1>
            <p className="text-[11px] font-mono text-[#888888]">
              {enabled ? 'STATUS: TERKUNCI SAAT DIBUKA' : 'STATUS: NONAKTIF'}
            </p>
          </div>
        </div>

        {/* 1. TOGGLE UTAMA */}
        <section className="space-y-2">
          <h2 className="text-[11px] font-mono text-[#888888] tracking-[0.18em]">
            1. TOGGLE UTAMA
          </h2>
          <div className="rounded-[14px] bg-[#121212] border border-[#262626] p-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-[#0A0A0A] border border-[#262626] flex items-center justify-center shrink-0">
                <Lock className="w-4 h-4 text-[#FF6B00]" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-white">Aktifkan Kunci SAVERLY</p>
                <p className="text-[11px] text-[#888888]">
                  {enabled
                    ? 'Layar privasi & proteksi anti-screenshot aktif'
                    : 'Siapa saja dapat membuka aplikasi tanpa kunci'}
                </p>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={enabled}
              onClick={() => handleToggleMaster(!enabled)}
              className={`w-12 h-7 rounded-full p-1 transition-colors cursor-pointer shrink-0 border ${
                enabled
                  ? 'bg-white border-white'
                  : 'bg-[#0A0A0A] border-[#262626]'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full transition-transform ${
                  enabled
                    ? 'translate-x-5 bg-black'
                    : 'translate-x-0 bg-[#888888]'
                }`}
              />
            </button>
          </div>
        </section>

        {enabled && (
          <>
            {/* 2. PILIH METODE KUNCI (PILIH 1 SAJA) */}
            <section className="space-y-3">
              <h2 className="text-[11px] font-mono text-[#888888] tracking-[0.18em]">
                2. PILIH METODE KUNCI
              </h2>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setPrimaryMethod('PIN');
                    setErrorMsg(null);
                  }}
                  className={`h-14 rounded-xl border px-3 flex items-center justify-center gap-2 text-xs font-bold cursor-pointer transition-colors ${
                    primaryMethod === 'PIN'
                      ? 'bg-white text-black border-white'
                      : 'bg-[#121212] text-[#CCCCCC] border-[#262626] hover:border-[#444444]'
                  }`}
                >
                  <KeyRound className="w-4 h-4" />
                  <span>PIN</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setPrimaryMethod('BIOMETRIC');
                    setErrorMsg(null);
                  }}
                  className={`h-14 rounded-xl border px-3 flex items-center justify-center gap-2 text-xs font-bold cursor-pointer transition-colors ${
                    primaryMethod === 'BIOMETRIC'
                      ? 'bg-white text-black border-white'
                      : 'bg-[#121212] text-[#CCCCCC] border-[#262626] hover:border-[#444444]'
                  }`}
                >
                  <Fingerprint className="w-4 h-4" />
                  <span>Sidik Jari</span>
                </button>
              </div>

              {primaryMethod === 'BIOMETRIC' && (
                <div
                  className={`rounded-[14px] border p-3.5 flex items-start gap-3 ${
                    bioAvailable
                      ? 'bg-[#121212] border-[#262626]'
                      : 'bg-[#EF4444]/10 border-[#EF4444]/40'
                  }`}
                >
                  <Fingerprint
                    className={`w-4 h-4 shrink-0 mt-0.5 ${
                      bioAvailable ? 'text-[#FF6B00]' : 'text-[#EF4444]'
                    }`}
                  />
                  <p className="text-xs text-[#CCCCCC] leading-relaxed">
                    {bioAvailable
                      ? 'Menggunakan sensor BiometricPrompt bawaan Android. Anda wajib tetap membuat PIN 4-6 digit sebagai cadangan saat sensor sidik jari gagal.'
                      : bioStatusMessage}
                  </p>
                </div>
              )}

              {/* PIN Creation & Confirmation */}
              <div className="rounded-[14px] bg-[#121212] border border-[#262626] p-4 space-y-3.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-white">
                  <ShieldCheck className="w-4 h-4 text-[#FF6B00]" />
                  <span>
                    {primaryMethod === 'BIOMETRIC'
                      ? 'PIN Cadangan (Wajib 4-6 digit)'
                      : hasLockConfigured
                        ? 'Buat / Ubah PIN (4-6 digit)'
                        : 'Buat PIN (4-6 digit)'}
                  </span>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[11px] font-mono text-[#888888]">
                    {primaryMethod === 'BIOMETRIC'
                      ? 'Buat PIN Cadangan (4-6 digit)'
                      : 'Buat PIN (4-6 digit)'}
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    value={pin}
                    onChange={(e) => {
                      setPin(e.target.value.replace(/\D/g, '').slice(0, 6));
                      setErrorMsg(null);
                    }}
                    placeholder="Contoh: 1234 atau 123456"
                    className="w-full h-12 px-3.5 rounded-xl bg-[#0A0A0A] border border-[#262626] text-sm font-mono tracking-[0.3em] text-white placeholder:tracking-normal placeholder:font-sans placeholder:text-[#666666] focus:outline-none focus:border-white"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[11px] font-mono text-[#888888]">
                    Konfirmasi PIN
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    value={confirmPin}
                    onChange={(e) => {
                      setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 6));
                      setErrorMsg(null);
                    }}
                    placeholder="Ulangi PIN yang sama"
                    className="w-full h-12 px-3.5 rounded-xl bg-[#0A0A0A] border border-[#262626] text-sm font-mono tracking-[0.3em] text-white placeholder:tracking-normal placeholder:font-sans placeholder:text-[#666666] focus:outline-none focus:border-white"
                  />
                </div>
              </div>
            </section>

            {/* 3. PILIH KAPAN TERKUNCI */}
            <section className="space-y-2.5">
              <h2 className="text-[11px] font-mono text-[#888888] tracking-[0.18em]">
                3. PILIH KAPAN TERKUNCI
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {(
                  [
                    [
                      'IMMEDIATE',
                      'Kunci langsung saat keluar',
                      'Default · Langsung terkunci saat berpindah aplikasi',
                    ],
                    [
                      'ONE_MINUTE',
                      'Kunci setelah 1 menit',
                      'Baru terkunci jika ditinggal minimal 1 menit',
                    ],
                  ] as [LockTimeoutMode, string, string][]
                ).map(([mode, title, desc]) => {
                  const active = lockTimeout === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => handleTimeoutSelect(mode)}
                      className={`p-3.5 rounded-xl border text-left flex items-start gap-2.5 cursor-pointer transition-colors ${
                        active
                          ? 'bg-white text-black border-white'
                          : 'bg-[#121212] text-white border-[#262626] hover:border-[#444444]'
                      }`}
                    >
                      <Clock
                        className={`w-4 h-4 shrink-0 mt-0.5 ${
                          active ? 'text-black' : 'text-[#888888]'
                        }`}
                      />
                      <div>
                        <p className="text-xs font-bold">{title}</p>
                        <p
                          className={`text-[11px] mt-0.5 ${
                            active ? 'text-neutral-700' : 'text-[#888888]'
                          }`}
                        >
                          {desc}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          </>
        )}

        {errorMsg && (
          <div className="rounded-xl bg-[#EF4444]/15 border border-[#EF4444]/45 px-4 py-3 text-xs font-semibold text-[#FCA5A5]">
            {errorMsg}
          </div>
        )}

        <button
          type="submit"
          disabled={saving}
          className="w-full h-12 rounded-xl bg-white text-black font-bold text-xs tracking-wide hover:bg-neutral-200 transition-colors cursor-pointer disabled:opacity-50"
        >
          {saving
            ? 'MEMVERIFIKASI...'
            : enabled
              ? 'SIMPAN KUNCI APLIKASI'
              : 'SIMPAN PENGATURAN'}
        </button>
      </form>
    </div>
  );
};

export default AppLockDetailPage;
