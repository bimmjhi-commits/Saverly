import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Fingerprint,
  Grid3X3,
  Hash,
  KeyRound,
  Lock,
  ShieldCheck,
  Unlock,
  Clock,
} from 'lucide-react';
import { AppLockType } from '../../types';
import { PatternGrid } from '../lock/PatternGrid';
import { PinKeypad } from '../lock/PinKeypad';
import { LockScreen } from './LockScreen';
import {
  clearBiometricCredential,
  disableAppLock,
  getBiometricCapability,
  getLockTypeLabel,
  isBiometricAutoPromptEnabled,
  isValidPasswordRule,
  readAutoLockSeconds,
  readLockStatus,
  registerBiometricCredential,
  saveNewAppLock,
  setAutoLockSeconds,
  setBiometricAutoPromptEnabled,
  type AutoLockTimeoutSec,
} from '../../utils/appLock';

interface AppLockPageProps {
  onBack: () => void;
  onTestLockNow: () => void;
  onWipeAllData: () => Promise<void>;
  onShowToast: (msg: string) => void;
}

type SetupChoice = 'pattern' | 'pin4' | 'pinMulti' | 'password';
type PageView = 'verify-enter' | 'settings' | 'setup' | 'verify-disable';

function formatCreatedDate(ts: number | null): string {
  if (!ts) return 'Hari ini';
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(ts));
}

export const AppLockPage: React.FC<AppLockPageProps> = ({
  onBack,
  onTestLockNow,
  onWipeAllData,
  onShowToast,
}) => {
  const [lockStatus, setLockStatus] = useState(() => readLockStatus());
  const [autoLockSec, setAutoLockSec] = useState<AutoLockTimeoutSec>(() =>
    readAutoLockSeconds()
  );
  const [view, setView] = useState<PageView>(() =>
    readLockStatus().enabled ? 'verify-enter' : 'setup'
  );

  // Setup state
  const [selectedChoice, setSelectedChoice] = useState<SetupChoice | null>(null);
  const [pinMultiLength, setPinMultiLength] = useState<4 | 5 | 6>(6);
  const [firstSecret, setFirstSecret] = useState<string | null>(null);
  const [confirmedSecret, setConfirmedSecret] = useState<string | null>(null);
  const [setupError, setSetupError] = useState<string | null>(null);
  const [pinResetSignal, setPinResetSignal] = useState(0);

  // Password setup inputs
  const [pw1, setPw1] = useState('');
  const [pw2, setPw2] = useState('');
  const [showPw1, setShowPw1] = useState(false);
  const [showPw2, setShowPw2] = useState(false);

  // Biometric Hybrid (Native Capacitor + WebAuthn) state
  const [biometricSupported, setBiometricSupported] = useState(false);
  const [biometricBackendLabel, setBiometricBackendLabel] = useState('Sidik Jari');
  const [autoPromptBio, setAutoPromptBio] = useState(() =>
    isBiometricAutoPromptEnabled()
  );
  const [enableBiometricOnSave, setEnableBiometricOnSave] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    getBiometricCapability().then((cap) => {
      if (active) {
        setBiometricSupported(cap.supported);
        setBiometricBackendLabel(cap.label);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const resetSetupInputs = () => {
    setFirstSecret(null);
    setConfirmedSecret(null);
    setSetupError(null);
    setPw1('');
    setPw2('');
    setEnableBiometricOnSave(false);
    setPinResetSignal((n) => n + 1);
  };

  const selectChoice = (choice: SetupChoice) => {
    setSelectedChoice(choice);
    resetSetupInputs();
  };

  const resolveActiveLockType = (): AppLockType | null => {
    if (selectedChoice === 'pattern') return 'pattern';
    if (selectedChoice === 'pin4') return 'pin4';
    if (selectedChoice === 'pinMulti') {
      return pinMultiLength === 4
        ? 'pin4'
        : pinMultiLength === 5
        ? 'pin5'
        : 'pin6';
    }
    if (selectedChoice === 'password') return 'password';
    return null;
  };

  const handleSaveAndActivate = async () => {
    const type = resolveActiveLockType();
    if (!type || !confirmedSecret || saving) return;
    setSaving(true);
    try {
      await saveNewAppLock(type, confirmedSecret);
      let bioToast = '';
      if (biometricSupported && enableBiometricOnSave) {
        const res = await registerBiometricCredential();
        if (res.ok) {
          setBiometricAutoPromptEnabled(true);
          setAutoPromptBio(true);
          bioToast = ' + Sidik jari aktif.';
        } else if (res.message) {
          bioToast = ` (Sidik jari dilewati: ${res.message})`;
        }
      }
      setLockStatus(readLockStatus());
      resetSetupInputs();
      setSelectedChoice(null);
      setView('settings');
      onShowToast(`Kunci Aplikasi diaktifkan dengan SHA-256 + salt.${bioToast}`);
    } finally {
      setSaving(false);
    }
  };

  if (view === 'verify-enter') {
    return (
      <LockScreen
        mode="verify-settings"
        onUnlocked={() => {
          setLockStatus(readLockStatus());
          setView('settings');
        }}
        onCancel={onBack}
        onWipeAllData={onWipeAllData}
      />
    );
  }

  if (view === 'verify-disable') {
    return (
      <LockScreen
        mode="verify-disable"
        onUnlocked={() => {
          disableAppLock();
          setLockStatus(readLockStatus());
          resetSetupInputs();
          setSelectedChoice(null);
          setView('setup');
          onShowToast('Kunci Aplikasi dimatikan dan hash dihapus.');
        }}
        onCancel={() => setView('settings')}
        onWipeAllData={onWipeAllData}
      />
    );
  }

  const activePinLen: 4 | 5 | 6 =
    selectedChoice === 'pin4' ? 4 : pinMultiLength;

  return (
    <div className="min-h-screen saverly-grid-bg text-white flex flex-col">
      {/* Top Header */}
      <header className="sticky top-0 z-30 bg-[#0A0A0A]/90 backdrop-blur-md border-b border-[#1A1A1A] px-4 py-3.5">
        <div className="max-w-3xl mx-auto flex items-center gap-3.5">
          <button
            type="button"
            onClick={() => {
              if (view === 'setup' && lockStatus.enabled) {
                setView('settings');
                return;
              }
              onBack();
            }}
            aria-label="Kembali"
            className="w-10 h-10 rounded-full bg-[#141414] border border-[#262626] hover:border-white/40 flex items-center justify-center text-white shrink-0"
          >
            <ArrowLeft size={18} />
          </button>
          <div>
            <div className="text-[10px] font-mono tracking-[0.22em] text-[#888888] uppercase">
              {view === 'settings' ? 'PENGATURAN KUNCI' : 'SETUP KEAMANAN'}
            </div>
            <h1 className="text-xl font-bold tracking-tight text-white">
              KUNCI APLIKASI
            </h1>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-xl mx-auto px-4 pt-5 pb-12 space-y-5">
        {view === 'settings' && lockStatus.enabled ? (
          <>
            {/* Status Card */}
            <div className="bg-[#141414] border border-[#FF6B00]/60 rounded-2xl p-4 flex items-center gap-3.5">
              <span className="w-11 h-11 rounded-xl bg-[#1A1A1A] border border-[#262626] flex items-center justify-center text-[#FF6B00] shrink-0">
                <ShieldCheck size={22} />
              </span>
              <div className="min-w-0">
                <div className="text-sm font-bold text-white">
                  Kunci Aktif - Tipe: {getLockTypeLabel(lockStatus.type)}
                </div>
                <div className="text-xs font-mono text-[#888888] mt-1">
                  Dibuat: {formatCreatedDate(lockStatus.createdAt)} · Hash SHA-256 + Salt
                </div>
              </div>
            </div>

            {/* 3 Primary Lock Management Options */}
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => {
                  resetSetupInputs();
                  setSelectedChoice(null);
                  setView('setup');
                }}
                className="w-full bg-[#141414] border border-[#222222] hover:border-white/40 rounded-2xl p-4 flex items-center justify-between gap-3 text-left transition-colors"
              >
                <div className="flex items-center gap-3.5">
                  <span className="w-10 h-10 rounded-xl bg-[#1A1A1A] border border-[#262626] flex items-center justify-center text-white shrink-0">
                    <KeyRound size={18} />
                  </span>
                  <div>
                    <div className="text-sm font-bold text-white">Ubah Kunci</div>
                    <div className="text-xs text-[#888888] mt-0.5">
                      Ganti ke Pola, PIN 4/5/6 Digit, atau Kata Sandi baru
                    </div>
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setView('verify-disable')}
                className="w-full bg-[#141414] border border-[#222222] hover:border-[#FF6B00]/60 rounded-2xl p-4 flex items-center justify-between gap-3 text-left transition-colors"
              >
                <div className="flex items-center gap-3.5">
                  <span className="w-10 h-10 rounded-xl bg-[#1A1A1A] border border-[#262626] flex items-center justify-center text-[#FF6B00] shrink-0">
                    <Unlock size={18} />
                  </span>
                  <div>
                    <div className="text-sm font-bold text-white">Matikan Kunci</div>
                    <div className="text-xs text-[#888888] mt-0.5">
                      Verifikasi kunci lama lalu hapus kunci dari perangkat
                    </div>
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={onTestLockNow}
                className="w-full bg-[#141414] border border-[#222222] hover:border-white/40 rounded-2xl p-4 flex items-center justify-between gap-3 text-left transition-colors"
              >
                <div className="flex items-center gap-3.5">
                  <span className="w-10 h-10 rounded-xl bg-[#1A1A1A] border border-[#262626] flex items-center justify-center text-white shrink-0">
                    <Lock size={18} />
                  </span>
                  <div>
                    <div className="text-sm font-bold text-white">
                      Coba Kunci Sekarang
                    </div>
                    <div className="text-xs text-[#888888] mt-0.5">
                      Tampilkan Lock Screen langsung untuk menguji kunci
                    </div>
                  </div>
                </div>
              </button>

              {biometricSupported && (
                <div className="bg-[#141414] border border-[#222222] rounded-2xl p-4 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <span className="w-10 h-10 rounded-xl bg-[#1A1A1A] border border-[#262626] flex items-center justify-center text-[#FF6B00] shrink-0">
                        <Fingerprint size={18} />
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-white truncate">
                          {biometricBackendLabel}
                        </div>
                        <div className="text-xs text-[#888888] mt-0.5">
                          {lockStatus.hasBiometric
                            ? 'Aktif · Buka kunci real-time'
                            : 'Belum didaftarkan'}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        if (lockStatus.hasBiometric) {
                          clearBiometricCredential();
                          setLockStatus(readLockStatus());
                          onShowToast('Sidik jari dinonaktifkan.');
                        } else {
                          const res = await registerBiometricCredential();
                          setLockStatus(readLockStatus());
                          if (res.ok) {
                            setBiometricAutoPromptEnabled(true);
                            setAutoPromptBio(true);
                            onShowToast('Sidik jari real-time berhasil diaktifkan.');
                          } else {
                            onShowToast(
                              res.message || 'Gagal mendaftarkan sidik jari.'
                            );
                          }
                        }
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-mono font-semibold shrink-0 ${
                        lockStatus.hasBiometric
                          ? 'bg-[#1A1A1A] border border-[#2A2A2A] text-[#888888]'
                          : 'bg-[#FF6B00] text-black'
                      }`}
                    >
                      {lockStatus.hasBiometric ? 'HAPUS' : 'AKTIFKAN'}
                    </button>
                  </div>

                  {lockStatus.hasBiometric && (
                    <div className="pt-3 border-t border-[#222222] flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white">
                          Auto-Scan Real-Time Saat Terkunci
                        </div>
                        <div className="text-[11px] text-[#888888] mt-0.5">
                          Langsung memicu sensor sidik jari otomatis saat layar kunci tampil
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const next = !autoPromptBio;
                          setBiometricAutoPromptEnabled(next);
                          setAutoPromptBio(next);
                          onShowToast(
                            next
                              ? 'Auto-scan sidik jari real-time aktif.'
                              : 'Auto-scan dimatikan (ketuk tombol manual).'
                          );
                        }}
                        className={`px-2.5 py-1 rounded text-[10px] font-mono font-bold shrink-0 ${
                          autoPromptBio
                            ? 'bg-white text-black'
                            : 'bg-[#1A1A1A] text-[#888888]'
                        }`}
                      >
                        {autoPromptBio ? 'ON' : 'OFF'}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Auto-Lock Timeout Selector */}
              <div className="bg-[#141414] border border-[#222222] rounded-2xl p-4 space-y-3">
                <div className="flex items-center gap-3.5">
                  <span className="w-10 h-10 rounded-xl bg-[#1A1A1A] border border-[#262626] flex items-center justify-center text-white shrink-0">
                    <Clock size={18} />
                  </span>
                  <div>
                    <div className="text-sm font-bold text-white">
                      Timer Kunci Otomatis
                    </div>
                    <div className="text-xs text-[#888888] mt-0.5">
                      Kunci ulang otomatis saat keluar dari aplikasi atau pindah tab
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { sec: 0, label: 'Langsung' },
                      { sec: 60, label: '1 Menit' },
                      { sec: 300, label: '5 Menit' },
                    ] as const
                  ).map((opt) => {
                    const active = autoLockSec === opt.sec;
                    return (
                      <button
                        key={opt.sec}
                        type="button"
                        onClick={() => {
                          setAutoLockSeconds(opt.sec);
                          setAutoLockSec(opt.sec);
                          onShowToast(`Timer kunci otomatis: ${opt.label}`);
                        }}
                        className={`h-9 rounded-xl text-xs font-mono font-bold border transition-colors ${
                          active
                            ? 'bg-white text-black border-white'
                            : 'bg-[#0A0A0A] text-[#888888] border-[#262626] hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </>
        ) : (
          <>
            {/* Setup Page: 4 Large Lock Type Cards */}
            <div className="space-y-2">
              <div className="text-[11px] font-mono tracking-[0.22em] text-[#888888] uppercase">
                PILIH JENIS KUNCI
              </div>
              <p className="text-xs text-[#888888]">
                Pilih salah satu metode kunci. Kunci di-hash SHA-256 dengan salt acak dan dikonfirmasi 2x.
              </p>
            </div>

            <div className="space-y-3">
              {/* Option A: POLA */}
              <button
                type="button"
                onClick={() => selectChoice('pattern')}
                className={`w-full rounded-2xl p-4 text-left border transition-colors flex items-center justify-between gap-3 ${
                  selectedChoice === 'pattern'
                    ? 'bg-[#141414] border-[#FF6B00]'
                    : 'bg-[#121212] border-[#222222] hover:border-white/30'
                }`}
              >
                <div className="flex items-center gap-3.5">
                  <span className="w-11 h-11 rounded-xl bg-[#1A1A1A] border border-[#262626] flex items-center justify-center text-white shrink-0">
                    <Grid3X3 size={20} />
                  </span>
                  <div>
                    <div className="text-sm font-bold text-white">POLA (Pattern)</div>
                    <div className="text-xs text-[#888888] mt-0.5">
                      Gambar pola 3x3, minimal 4 titik
                    </div>
                  </div>
                </div>
                {selectedChoice === 'pattern' && (
                  <span className="w-2.5 h-2.5 rounded-full bg-[#FF6B00] shrink-0" />
                )}
              </button>

              {/* Option B: PIN 4 DIGIT */}
              <button
                type="button"
                onClick={() => selectChoice('pin4')}
                className={`w-full rounded-2xl p-4 text-left border transition-colors flex items-center justify-between gap-3 ${
                  selectedChoice === 'pin4'
                    ? 'bg-[#141414] border-[#FF6B00]'
                    : 'bg-[#121212] border-[#222222] hover:border-white/30'
                }`}
              >
                <div className="flex items-center gap-3.5">
                  <span className="w-11 h-11 rounded-xl bg-[#1A1A1A] border border-[#262626] flex items-center justify-center text-white shrink-0">
                    <Hash size={20} />
                  </span>
                  <div>
                    <div className="text-sm font-bold text-white">PIN 4 DIGIT</div>
                    <div className="text-xs text-[#888888] mt-0.5">
                      4 angka, cepat &amp; simpel
                    </div>
                  </div>
                </div>
                {selectedChoice === 'pin4' && (
                  <span className="w-2.5 h-2.5 rounded-full bg-[#FF6B00] shrink-0" />
                )}
              </button>

              {/* Option C: PIN 5 / 6 DIGIT with [4] [5] [6] toggle */}
              <div
                onClick={() => {
                  if (selectedChoice !== 'pinMulti') selectChoice('pinMulti');
                }}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    if (selectedChoice !== 'pinMulti') selectChoice('pinMulti');
                  }
                }}
                className={`w-full rounded-2xl p-4 text-left border transition-colors cursor-pointer ${
                  selectedChoice === 'pinMulti'
                    ? 'bg-[#141414] border-[#FF6B00]'
                    : 'bg-[#121212] border-[#222222] hover:border-white/30'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3.5">
                    <span className="w-11 h-11 rounded-xl bg-[#1A1A1A] border border-[#262626] flex items-center justify-center text-white shrink-0">
                      <Lock size={20} />
                    </span>
                    <div>
                      <div className="text-sm font-bold text-white">
                        PIN 5 / 6 DIGIT
                      </div>
                      <div className="text-xs text-[#888888] mt-0.5">
                        Pilih panjang PIN 4, 5, atau 6 digit
                      </div>
                    </div>
                  </div>

                  {/* Toggle [4] [5] [6] */}
                  <div
                    className="flex items-center gap-1 bg-[#0A0A0A] border border-[#262626] rounded-lg p-1 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {([4, 5, 6] as const).map((len) => {
                      const active =
                        selectedChoice === 'pinMulti' && pinMultiLength === len;
                      return (
                        <button
                          key={len}
                          type="button"
                          onClick={() => {
                            setSelectedChoice('pinMulti');
                            setPinMultiLength(len);
                            resetSetupInputs();
                          }}
                          className={`w-7 h-7 rounded-md text-xs font-mono font-bold transition-colors ${
                            active
                              ? 'bg-[#FF6B00] text-black'
                              : 'text-[#888888] hover:text-white'
                          }`}
                        >
                          {len}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Option D: KATA SANDI / TEKS */}
              <button
                type="button"
                onClick={() => selectChoice('password')}
                className={`w-full rounded-2xl p-4 text-left border transition-colors flex items-center justify-between gap-3 ${
                  selectedChoice === 'password'
                    ? 'bg-[#141414] border-[#FF6B00]'
                    : 'bg-[#121212] border-[#222222] hover:border-white/30'
                }`}
              >
                <div className="flex items-center gap-3.5">
                  <span className="w-11 h-11 rounded-xl bg-[#1A1A1A] border border-[#262626] flex items-center justify-center text-white shrink-0">
                    <KeyRound size={20} />
                  </span>
                  <div>
                    <div className="text-sm font-bold text-white">
                      KATA SANDI / TEKS
                    </div>
                    <div className="text-xs text-[#888888] mt-0.5">
                      Huruf + angka, paling aman
                    </div>
                  </div>
                </div>
                {selectedChoice === 'password' && (
                  <span className="w-2.5 h-2.5 rounded-full bg-[#FF6B00] shrink-0" />
                )}
              </button>
            </div>

            {/* Interactive Setup Area for Selected Method */}
            {selectedChoice === 'pattern' && (
              <div className="bg-[#141414] border border-[#222222] rounded-2xl p-4 space-y-4">
                <div className="text-center space-y-1">
                  <div className="text-xs font-mono text-[#FF6B00] uppercase">
                    {confirmedSecret
                      ? 'POLA TERKONFIRMASI'
                      : firstSecret
                      ? 'LANGKAH 2 / 2'
                      : 'LANGKAH 1 / 2'}
                  </div>
                  <div className="text-sm font-bold text-white">
                    {confirmedSecret
                      ? 'Pola siap disimpan'
                      : firstSecret
                      ? 'Gambar ulang pola yang sama untuk konfirmasi'
                      : 'Gambar pola baru (minimal 4 titik)'}
                  </div>
                </div>

                {setupError && (
                  <div className="px-3 py-2 rounded-xl bg-[#0A0A0A] border border-[#FF6B00]/60 text-xs text-[#FF6B00] text-center">
                    {setupError}
                  </div>
                )}

                {confirmedSecret ? (
                  <div className="py-4 flex flex-col items-center gap-2 text-center">
                    <CheckCircle2 size={32} className="text-[#FF6B00]" />
                    <p className="text-xs text-[#888888]">
                      Konfirmasi pola berhasil. Tekan SIMPAN &amp; AKTIFKAN KUNCI di bawah.
                    </p>
                    <button
                      type="button"
                      onClick={resetSetupInputs}
                      className="text-xs font-mono text-white underline mt-1"
                    >
                      Gambar Ulang
                    </button>
                  </div>
                ) : (
                  <PatternGrid
                    error={Boolean(setupError)}
                    onComplete={(pattern) => {
                      if (pattern.length < 4) {
                        setSetupError('Pola minimal 4 titik.');
                        return;
                      }
                      if (!firstSecret) {
                        setFirstSecret(pattern);
                        setSetupError(null);
                      } else if (pattern !== firstSecret) {
                        setFirstSecret(null);
                        setConfirmedSecret(null);
                        setSetupError('Pola tidak sama, coba lagi');
                      } else {
                        setConfirmedSecret(pattern);
                        setSetupError(null);
                      }
                    }}
                  />
                )}
              </div>
            )}

            {(selectedChoice === 'pin4' || selectedChoice === 'pinMulti') && (
              <div className="bg-[#141414] border border-[#222222] rounded-2xl p-4 space-y-4">
                <div className="text-center space-y-1">
                  <div className="text-xs font-mono text-[#FF6B00] uppercase">
                    {confirmedSecret
                      ? `PIN ${activePinLen} DIGIT TERKONFIRMASI`
                      : firstSecret
                      ? 'LANGKAH 2 / 2'
                      : 'LANGKAH 1 / 2'}
                  </div>
                  <div className="text-sm font-bold text-white">
                    {confirmedSecret
                      ? 'PIN siap disimpan'
                      : firstSecret
                      ? `Masukkan ulang PIN ${activePinLen} digit untuk konfirmasi`
                      : `Masukkan PIN ${activePinLen} digit baru`}
                  </div>
                </div>

                {setupError && (
                  <div className="px-3 py-2 rounded-xl bg-[#0A0A0A] border border-[#FF6B00]/60 text-xs text-[#FF6B00] text-center">
                    {setupError}
                  </div>
                )}

                {confirmedSecret ? (
                  <div className="py-4 flex flex-col items-center gap-2 text-center">
                    <CheckCircle2 size={32} className="text-[#FF6B00]" />
                    <p className="text-xs text-[#888888]">
                      Konfirmasi PIN berhasil. Tekan SIMPAN &amp; AKTIFKAN KUNCI di bawah.
                    </p>
                    <button
                      type="button"
                      onClick={resetSetupInputs}
                      className="text-xs font-mono text-white underline mt-1"
                    >
                      Ubah PIN
                    </button>
                  </div>
                ) : (
                  <PinKeypad
                    length={activePinLen}
                    error={Boolean(setupError)}
                    resetSignal={pinResetSignal}
                    onComplete={(pin) => {
                      if (!firstSecret) {
                        setFirstSecret(pin);
                        setSetupError(null);
                        setPinResetSignal((n) => n + 1);
                      } else if (pin !== firstSecret) {
                        setFirstSecret(null);
                        setConfirmedSecret(null);
                        setSetupError('PIN tidak sama, coba lagi');
                        setPinResetSignal((n) => n + 1);
                      } else {
                        setConfirmedSecret(pin);
                        setSetupError(null);
                      }
                    }}
                  />
                )}
              </div>
            )}

            {selectedChoice === 'password' && (
              <div className="bg-[#141414] border border-[#222222] rounded-2xl p-4 space-y-3">
                <div>
                  <div className="text-xs font-mono text-[#FF6B00] uppercase">
                    BUAT KATA SANDI
                  </div>
                  <p className="text-xs text-[#888888] mt-0.5">
                    Minimal 6 karakter dan wajib mengandung huruf serta angka.
                  </p>
                </div>

                {setupError && (
                  <div className="px-3 py-2 rounded-xl bg-[#0A0A0A] border border-[#FF6B00]/60 text-xs text-[#FF6B00]">
                    {setupError}
                  </div>
                )}

                <div className="relative">
                  <input
                    type={showPw1 ? 'text' : 'password'}
                    value={pw1}
                    onChange={(e) => {
                      const val = e.target.value;
                      setPw1(val);
                      if (!val) {
                        setSetupError(null);
                        setConfirmedSecret(null);
                        return;
                      }
                      if (!isValidPasswordRule(val)) {
                        setSetupError(
                          'Kata sandi minimal 6 karakter dan wajib berisi huruf + angka.'
                        );
                        setConfirmedSecret(null);
                      } else if (pw2 && val !== pw2) {
                        setSetupError('Konfirmasi kata sandi belum sama.');
                        setConfirmedSecret(null);
                      } else if (pw2 && val === pw2) {
                        setSetupError(null);
                        setConfirmedSecret(val);
                      } else {
                        setSetupError(null);
                        setConfirmedSecret(null);
                      }
                    }}
                    placeholder="Kata sandi baru..."
                    className="w-full h-11 pl-3.5 pr-11 rounded-xl bg-[#0A0A0A] border border-[#222222] text-sm text-white placeholder:text-[#666666] focus:outline-none focus:border-[#FF6B00]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw1((v) => !v)}
                    aria-label={showPw1 ? 'Sembunyikan' : 'Lihat'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#888888] hover:text-white"
                  >
                    {showPw1 ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>

                <div className="relative">
                  <input
                    type={showPw2 ? 'text' : 'password'}
                    value={pw2}
                    onChange={(e) => {
                      const val = e.target.value;
                      setPw2(val);
                      if (!pw1 || !isValidPasswordRule(pw1)) {
                        setSetupError(
                          'Kata sandi minimal 6 karakter dan wajib berisi huruf + angka.'
                        );
                        setConfirmedSecret(null);
                        return;
                      }
                      if (val !== pw1) {
                        setSetupError('Kata sandi tidak sama, coba lagi.');
                        setConfirmedSecret(null);
                      } else {
                        setSetupError(null);
                        setConfirmedSecret(val);
                      }
                    }}
                    placeholder="Ulangi kata sandi untuk konfirmasi..."
                    className="w-full h-11 pl-3.5 pr-11 rounded-xl bg-[#0A0A0A] border border-[#222222] text-sm text-white placeholder:text-[#666666] focus:outline-none focus:border-[#FF6B00]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw2((v) => !v)}
                    aria-label={showPw2 ? 'Sembunyikan' : 'Lihat'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#888888] hover:text-white"
                  >
                    {showPw2 ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>

                {confirmedSecret && (
                  <div className="flex items-center gap-2 text-xs font-mono text-[#FF6B00]">
                    <CheckCircle2 size={14} />
                    <span>Kata sandi terkonfirmasi dan memenuhi aturan.</span>
                  </div>
                )}
              </div>
            )}

            {/* Optional Biometric Option (only if device supports Native or WebAuthn) */}
            {biometricSupported && selectedChoice && (
              <button
                type="button"
                onClick={() => setEnableBiometricOnSave((v) => !v)}
                className="w-full bg-[#121212] border border-[#222222] rounded-2xl p-3.5 flex items-center justify-between gap-3 text-left"
              >
                <div className="flex items-center gap-3">
                  <Fingerprint size={18} className="text-[#FF6B00] shrink-0" />
                  <div>
                    <div className="text-xs font-semibold text-white">
                      Aktifkan {biometricBackendLabel}
                    </div>
                    <div className="text-[11px] text-[#888888]">
                      Buka kunci real-time otomatis dengan biometrik perangkat
                    </div>
                  </div>
                </div>
                <span
                  className={`px-2.5 py-1 rounded text-[10px] font-mono font-bold ${
                    enableBiometricOnSave
                      ? 'bg-[#FF6B00] text-black'
                      : 'bg-[#1A1A1A] text-[#888888]'
                  }`}
                >
                  {enableBiometricOnSave ? 'ON' : 'OFF'}
                </span>
              </button>
            )}

            {/* White Save & Activate Button (disabled until confirmed 2x) */}
            <button
              type="button"
              disabled={!confirmedSecret || saving}
              onClick={handleSaveAndActivate}
              className="w-full h-12 rounded-2xl bg-white hover:bg-neutral-200 disabled:bg-[#242424] disabled:text-[#666666] text-black font-bold text-xs tracking-[0.12em] uppercase transition-colors"
            >
              {saving ? 'MENYIMPAN...' : 'SIMPAN & AKTIFKAN KUNCI'}
            </button>
          </>
        )}
      </main>
    </div>
  );
};
