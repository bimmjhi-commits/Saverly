import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Clock,
  Fingerprint,
  Lock,
  ShieldAlert,
} from 'lucide-react';
import { SaverlySettingsState } from '../types/saverly';
import {
  getBiometricAvailabilityDetail,
  verifyBiometricPrompt,
} from '../utils/biometricHelper';
import {
  getPinLockAttemptState,
  recordPinFailure,
  resetPinAttemptState,
} from '../data/settingsRepository';
import { PinDotsNumpad } from './PinDotsNumpad';

interface LockScreenProps {
  settings: SaverlySettingsState;
  onVerifySecret: (input: string) => Promise<boolean>;
  onUnlocked: () => void;
  onWipeAllDataAndReset: () => Promise<void>;
}

function formatMmSs(totalSeconds: number): string {
  const sec = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export const LockScreen: React.FC<LockScreenProps> = ({
  settings,
  onVerifySecret,
  onUnlocked,
  onWipeAllDataAndReset,
}) => {
  const [input, setInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pinErrorShake, setPinErrorShake] = useState(false);

  const [failCount, setFailCount] = useState<number>(
    () => getPinLockAttemptState().failCount
  );
  const [lockUntilMs, setLockUntilMs] = useState<number>(
    () => getPinLockAttemptState().lockUntilMs
  );
  const [cooldownSec, setCooldownSec] = useState<number>(() => {
    const until = getPinLockAttemptState().lockUntilMs;
    return until > Date.now() ? Math.ceil((until - Date.now()) / 1000) : 0;
  });

  const [bioAvailable, setBioAvailable] = useState(false);
  const [bioFailCount, setBioFailCount] = useState(0);
  const [bioLockedOut, setBioLockedOut] = useState(false);
  const [checking, setChecking] = useState(false);

  // 3-layer Lupa PIN overlay state
  const [forgotLayer, setForgotLayer] = useState<0 | 1 | 2 | 3>(0);
  const [confirmHapusInput, setConfirmHapusInput] = useState('');
  const [wiping, setWiping] = useState(false);

  const autoPromptedRef = useRef(false);
  const prevCooldownRef = useRef(cooldownSec);

  const isPin4 = settings.lockMethod === 'PIN4';
  const isPin6 = settings.lockMethod === 'PIN6';
  const isPin = isPin4 || isPin6;
  const requiredPinLen: 4 | 6 = isPin6 ? 6 : 4;
  const isCooldownLocked = cooldownSec > 0;

  const labelText = isPin4
    ? 'Masukkan PIN 4 Digit'
    : isPin6
      ? 'Masukkan PIN 6 Digit'
      : 'Masukkan Password';

  // Live second-by-second countdown timer
  useEffect(() => {
    const syncRemaining = () => {
      const rem =
        lockUntilMs > Date.now()
          ? Math.max(0, Math.ceil((lockUntilMs - Date.now()) / 1000))
          : 0;
      setCooldownSec(rem);
    };

    syncRemaining();
    if (lockUntilMs <= Date.now()) return;

    const timer = window.setInterval(syncRemaining, 250);
    return () => window.clearInterval(timer);
  }, [lockUntilMs]);

  // Clear temporary cooldown message once timer hits 0 (do NOT reset failCount)
  useEffect(() => {
    if (prevCooldownRef.current > 0 && cooldownSec === 0) {
      setErrorMsg(null);
      setInput('');
    }
    prevCooldownRef.current = cooldownSec;
  }, [cooldownSec]);

  const triggerBiometric = useCallback(async () => {
    if (bioLockedOut || !settings.biometricEnabled || isCooldownLocked) return;
    setErrorMsg(null);
    const res = await verifyBiometricPrompt();
    if (res.ok) {
      resetPinAttemptState();
      onUnlocked();
      return;
    }

    const nextFails = Math.max(bioFailCount + 1, res.failedAttempts ?? 0);
    setBioFailCount(nextFails);

    if (res.lockedOut || nextFails >= 3) {
      setBioLockedOut(true);
      setErrorMsg(
        'Sidik jari gagal 3x. Sidik jari dinonaktifkan sementara — silakan masukkan PIN atau Password sebagai cadangan.'
      );
    } else if (res.error) {
      setErrorMsg(res.error);
    }
  }, [
    bioFailCount,
    bioLockedOut,
    isCooldownLocked,
    onUnlocked,
    settings.biometricEnabled,
  ]);

  useEffect(() => {
    let active = true;
    (async () => {
      if (!settings.biometricEnabled) return;
      const detail = await getBiometricAvailabilityDetail();
      if (!active) return;
      setBioAvailable(detail.available);
      if (
        detail.available &&
        settings.biometricAutoPrompt &&
        !autoPromptedRef.current &&
        !isCooldownLocked
      ) {
        autoPromptedRef.current = true;
        const res = await verifyBiometricPrompt();
        if (!active) return;
        if (res.ok) {
          resetPinAttemptState();
          onUnlocked();
        } else {
          const fails = Math.max(res.failedAttempts ?? 0, res.lockedOut ? 3 : 0);
          if (fails > 0) setBioFailCount(fails);
          if (res.lockedOut || fails >= 3) {
            setBioLockedOut(true);
            setErrorMsg(
              'Sidik jari gagal 3x. Sidik jari dinonaktifkan sementara — silakan masukkan PIN atau Password sebagai cadangan.'
            );
          } else if (res.error) {
            setErrorMsg(res.error);
          }
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [
    isCooldownLocked,
    onUnlocked,
    settings.biometricAutoPrompt,
    settings.biometricEnabled,
  ]);

  const applyWrongAttempt = (isPinMode: boolean) => {
    const failure = recordPinFailure();
    setFailCount(failure.failCount);
    setLockUntilMs(failure.lockUntilMs);

    if (failure.lockMinutes > 0) {
      const secs = Math.max(1, Math.ceil((failure.lockUntilMs - Date.now()) / 1000));
      setCooldownSec(secs);
      setErrorMsg(
        `Terlalu banyak salah (${failure.failCount}x). Dikunci ${failure.lockMinutes} menit.`
      );
    } else {
      setErrorMsg(
        `${isPinMode ? 'PIN' : 'Password'} salah. Sisa percobaan: ${failure.remainingAttemptsBeforeLock}`
      );
    }
  };

  const handlePinChange = async (next: string) => {
    if (checking || pinErrorShake || isCooldownLocked) return;
    setInput(next);
    setErrorMsg(null);

    if (next.length === requiredPinLen) {
      setChecking(true);
      const ok = await onVerifySecret(next);
      setChecking(false);
      if (ok) {
        resetPinAttemptState();
        onUnlocked();
      } else {
        setPinErrorShake(true);
        applyWrongAttempt(true);
        window.setTimeout(() => {
          setPinErrorShake(false);
          setInput('');
        }, 520);
      }
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input || checking || isCooldownLocked) return;
    setChecking(true);
    setErrorMsg(null);
    const ok = await onVerifySecret(input);
    setChecking(false);
    if (ok) {
      resetPinAttemptState();
      onUnlocked();
    } else {
      applyWrongAttempt(false);
      setInput('');
    }
  };

  const showBioOption =
    settings.biometricEnabled &&
    bioAvailable &&
    !bioLockedOut &&
    !isCooldownLocked;

  // Full-screen 3-layer Lupa PIN overlay
  if (forgotLayer > 0) {
    return (
      <div className="fixed inset-0 z-50 w-full h-full bg-[#000000] text-white flex items-center justify-center p-5">
        <div className="w-full max-w-md rounded-[22px] bg-[#0A0A0A] border border-[#EF4444]/45 p-6 space-y-5">
          {forgotLayer === 1 && (
            <>
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-[#EF4444]/15 border border-[#EF4444]/40 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-6 h-6 text-[#EF4444]" />
                </div>
                <div>
                  <p className="text-[11px] font-mono text-[#EF4444] tracking-wider">
                    PERINGATAN LAPIS 1 / 3
                  </p>
                  <h2 className="text-lg font-bold text-white">
                    Reset Total Data SAVERLY?
                  </h2>
                </div>
              </div>

              <div className="rounded-xl bg-[#121212] border border-[#262626] p-4 space-y-2 text-xs text-[#CCCCCC] leading-relaxed">
                <p className="font-semibold text-white">
                  Jika Anda melanjutkan, semua data aplikasi SAVERLY akan terhapus total semuanya:
                </p>
                <ul className="list-disc pl-4 space-y-1 text-[#AAAAAA]">
                  <li>Semua PIN dan pengaturan kunci keamanan</li>
                  <li>Semua file yang disembunyikan &amp; media brankas lokal</li>
                  <li>Semua riwayat pesan &amp; log aktivitas</li>
                  <li>Semua pengaturan aplikasi SAVERLY</li>
                </ul>
                <p className="pt-1 font-bold text-[#EF4444]">
                  Data yang sudah terhapus tidak bisa dikembalikan lagi.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setForgotLayer(0)}
                  className="h-12 rounded-[14px] bg-[#141414] border border-[#262626] text-xs font-bold text-white hover:bg-[#1E1E1E] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmHapusInput('');
                    setForgotLayer(2);
                  }}
                  className="h-12 rounded-[14px] bg-[#EF4444] text-white text-xs font-bold hover:bg-red-600 cursor-pointer"
                >
                  Lanjut Reset
                </button>
              </div>
            </>
          )}

          {forgotLayer === 2 && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (confirmHapusInput === 'HAPUS') {
                  setForgotLayer(3);
                } else {
                  setForgotLayer(0);
                  setConfirmHapusInput('');
                  setErrorMsg(
                    'Reset dibatalkan: Anda wajib mengetik HAPUS dengan huruf besar.'
                  );
                }
              }}
              className="space-y-4"
            >
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-[#EF4444]/15 border border-[#EF4444]/40 flex items-center justify-center shrink-0">
                  <ShieldAlert className="w-6 h-6 text-[#EF4444]" />
                </div>
                <div>
                  <p className="text-[11px] font-mono text-[#EF4444] tracking-wider">
                    KONFIRMASI LAPIS 2 / 3
                  </p>
                  <h2 className="text-lg font-bold text-white">
                    Ketik Kata HAPUS
                  </h2>
                </div>
              </div>

              <p className="text-xs text-[#CCCCCC] leading-relaxed">
                Ketik kata <span className="font-mono font-bold text-white">HAPUS</span> dengan huruf besar semua untuk melanjutkan. Jika ketikan salah, reset akan dibatalkan.
              </p>

              <input
                type="text"
                value={confirmHapusInput}
                onChange={(e) => setConfirmHapusInput(e.target.value)}
                placeholder="Ketik HAPUS"
                autoFocus
                className="w-full h-12 px-4 rounded-[14px] bg-[#121212] border border-[#262626] text-white text-sm font-mono placeholder:text-[#666666] focus:outline-none focus:border-[#EF4444]"
              />

              <div className="grid grid-cols-2 gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setForgotLayer(0);
                    setConfirmHapusInput('');
                  }}
                  className="h-12 rounded-[14px] bg-[#141414] border border-[#262626] text-xs font-bold text-white hover:bg-[#1E1E1E] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="h-12 rounded-[14px] bg-[#EF4444] text-white text-xs font-bold hover:bg-red-600 cursor-pointer"
                >
                  Lanjutkan
                </button>
              </div>
            </form>
          )}

          {forgotLayer === 3 && (
            <>
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-[#EF4444]/20 border border-[#EF4444] flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-6 h-6 text-[#EF4444]" />
                </div>
                <div>
                  <p className="text-[11px] font-mono text-[#EF4444] tracking-wider">
                    KONFIRMASI TERAKHIR 3 / 3
                  </p>
                  <h2 className="text-lg font-bold text-white">
                    Yakin 100 Persen?
                  </h2>
                </div>
              </div>

              <p className="text-xs text-[#CCCCCC] leading-relaxed">
                Ini adalah langkah terakhir dan <span className="font-bold text-white">tidak bisa dibatalkan</span>. Seluruh data SAVERLY akan dihapus bersih, hitungan PIN salah dikembalikan ke 0, dan Anda akan membuat PIN baru.
              </p>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <button
                  type="button"
                  disabled={wiping}
                  onClick={() => {
                    setForgotLayer(0);
                    setConfirmHapusInput('');
                  }}
                  className="h-12 rounded-[14px] bg-[#141414] border border-[#262626] text-xs font-bold text-white hover:bg-[#1E1E1E] cursor-pointer disabled:opacity-50"
                >
                  Tidak, Batal
                </button>
                <button
                  type="button"
                  disabled={wiping}
                  onClick={async () => {
                    setWiping(true);
                    await onWipeAllDataAndReset();
                    setWiping(false);
                    setForgotLayer(0);
                  }}
                  className="h-12 rounded-[14px] bg-[#EF4444] text-white text-xs font-bold hover:bg-red-600 cursor-pointer disabled:opacity-50"
                >
                  {wiping ? 'Menghapus...' : 'Ya, Hapus Total'}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full bg-[#000000] flex items-center justify-center p-5">
      <div className="w-full max-w-md rounded-[22px] bg-[#0A0A0A] border border-[#222222] p-6 flex flex-col items-center">
        <div className="w-[58px] h-[58px] rounded-full bg-[#121212] border border-[#262626] flex items-center justify-center">
          <Lock className="w-[26px] h-[26px] text-white" />
        </div>

        <h1 className="mt-4 text-[18px] font-bold text-white tracking-tight">
          SAVERLY LOCK
        </h1>
        <p className="mt-1 text-xs font-mono text-[#888888]">{labelText}</p>

        {/* Live Lockout Countdown Banner */}
        {isCooldownLocked && (
          <div className="mt-4 w-full rounded-xl bg-[#EF4444]/12 border border-[#EF4444]/45 px-4 py-3 flex flex-col items-center text-center gap-1">
            <div className="flex items-center gap-2 text-[#EF4444] font-mono font-bold text-base tabular-nums">
              <Clock className="w-4 h-4 shrink-0" />
              <span>Terkunci {formatMmSs(cooldownSec)}</span>
            </div>
            <p className="text-[11px] text-[#FCA5A5]">
              Salah {failCount} kali. Keypad dikunci hingga waktu jeda habis.
            </p>
          </div>
        )}

        {isPin ? (
          <div className="w-full mt-2 flex flex-col items-center">
            <PinDotsNumpad
              length={requiredPinLen}
              value={input}
              onChange={(next) => void handlePinChange(next)}
              isError={pinErrorShake}
              disabled={checking || isCooldownLocked}
              onBiometricPress={
                showBioOption ? () => void triggerBiometric() : undefined
              }
            />

            {!isCooldownLocked && errorMsg && (
              <p className="mt-3 text-xs font-semibold text-[#EF4444] text-center leading-relaxed">
                {errorMsg}
              </p>
            )}
          </div>
        ) : (
          <form onSubmit={handlePasswordSubmit} className="w-full mt-5 space-y-3">
            <input
              type="password"
              disabled={checking || isCooldownLocked}
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                setErrorMsg(null);
              }}
              placeholder={
                isCooldownLocked
                  ? `Terkunci ${formatMmSs(cooldownSec)}`
                  : 'Masukkan Password'
              }
              autoFocus
              className="w-full h-12 px-4 rounded-[14px] bg-[#121212] border border-[#262626] text-white text-sm placeholder:text-[#888888] focus:outline-none focus:border-white transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
            />

            {!isCooldownLocked && errorMsg && (
              <p className="text-xs font-semibold text-[#EF4444] text-center leading-relaxed">
                {errorMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={checking || isCooldownLocked}
              className="w-full h-12 rounded-[14px] bg-white text-black font-bold text-[13px] hover:bg-neutral-200 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
            >
              BUKA KUNCI
            </button>
          </form>
        )}

        {bioLockedOut && !isCooldownLocked && (
          <div className="mt-4 w-full rounded-xl bg-[#EF4444]/10 border border-[#EF4444]/40 px-3.5 py-2.5 flex items-center gap-2.5">
            <ShieldAlert className="w-4 h-4 text-[#EF4444] shrink-0" />
            <p className="text-[11px] text-[#EF4444] leading-snug">
              Sidik jari dinonaktifkan sementara setelah 3x percobaan gagal. Gunakan {isPin ? 'PIN' : 'Password'} Anda.
            </p>
          </div>
        )}

        {showBioOption && (
          <button
            type="button"
            onClick={() => void triggerBiometric()}
            className="mt-4 w-full h-[46px] rounded-[14px] bg-[#121212] border border-[#262626] text-white text-xs font-semibold flex items-center justify-center gap-2 hover:border-[#444444] hover:bg-[#181818] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Fingerprint className="w-[18px] h-[18px] text-[#FF6B00]" />
            <span>Gunakan Sidik Jari</span>
          </button>
        )}

        {/* Always visible & clickable Lupa PIN button below keypad */}
        <button
          type="button"
          onClick={() => setForgotLayer(1)}
          className="mt-4 min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold text-[#FF6B00] hover:bg-[#FF6B00]/10 transition-colors cursor-pointer whitespace-nowrap"
        >
          Lupa PIN?
        </button>
      </div>
    </div>
  );
};
