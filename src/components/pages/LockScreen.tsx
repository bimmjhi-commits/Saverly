import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, Fingerprint, ShieldAlert, X } from 'lucide-react';
import { SaverlyLogoIcon } from '../SaverlyLogo';
import { PatternGrid } from '../lock/PatternGrid';
import { PinKeypad } from '../lock/PinKeypad';
import {
  getBiometricCapability,
  getLockTypeLabel,
  isBiometricAutoPromptEnabled,
  MAX_LOCK_ATTEMPTS,
  readLockStatus,
  resetExpiredLockoutIfNeeded,
  verifyAppLockInput,
  verifyBiometricCredential,
} from '../../utils/appLock';

interface LockScreenProps {
  mode: 'app-lock' | 'verify-settings' | 'verify-disable';
  title?: string;
  subtitle?: string;
  autoTriggerBiometric?: boolean;
  onUnlocked: () => void;
  onCancel?: () => void;
  onWipeAllData: () => Promise<void>;
}

function formatCountdown(seconds: number): string {
  const s = Math.max(0, seconds);
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export const LockScreen: React.FC<LockScreenProps> = ({
  mode,
  title,
  subtitle,
  autoTriggerBiometric = true,
  onUnlocked,
  onCancel,
  onWipeAllData,
}) => {
  const [status, setStatus] = useState(() => {
    resetExpiredLockoutIfNeeded();
    return readLockStatus();
  });
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [biometricHint, setBiometricHint] = useState<string | null>(null);
  const [pinResetSignal, setPinResetSignal] = useState(0);
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [remainingLockSec, setRemainingLockSec] = useState<number>(() => {
    const s = readLockStatus();
    if (s.lockUntil && s.lockUntil > Date.now()) {
      return Math.ceil((s.lockUntil - Date.now()) / 1000);
    }
    return 0;
  });
  const [canUseBiometric, setCanUseBiometric] = useState(false);
  const [biometricLabel, setBiometricLabel] = useState('Sidik Jari');
  const [biometricScanning, setBiometricScanning] = useState(false);
  const [showForgotConfirm, setShowForgotConfirm] = useState(false);
  const [wiping, setWiping] = useState(false);
  const [verifying, setVerifying] = useState(false);

  const autoTriggeredRef = useRef(false);
  const mountedRef = useRef(true);
  const onUnlockedRef = useRef(onUnlocked);
  onUnlockedRef.current = onUnlocked;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    getBiometricCapability().then((cap) => {
      if (active) {
        const current = readLockStatus();
        setCanUseBiometric(cap.supported && current.hasBiometric);
        setBiometricLabel(cap.backend === 'native' ? 'Sidik Jari Native' : 'Sidik Jari');
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (remainingLockSec <= 0) return;
    const timer = setInterval(() => {
      const current = readLockStatus();
      if (!current.lockUntil || current.lockUntil <= Date.now()) {
        resetExpiredLockoutIfNeeded();
        setRemainingLockSec(0);
        setStatus(readLockStatus());
        setErrorMsg(null);
      } else {
        setRemainingLockSec(Math.ceil((current.lockUntil - Date.now()) / 1000));
      }
    }, 500);
    return () => clearInterval(timer);
  }, [remainingLockSec]);

  const isTemporarilyLocked = remainingLockSec > 0;
  const lockType = status.type;

  const handleBiometricUnlock = useCallback(
    async (isAutoTrigger = false) => {
      if (isTemporarilyLocked || verifying) return;
      setVerifying(true);
      setBiometricScanning(true);
      setBiometricHint(null);
      if (!isAutoTrigger) setErrorMsg(null);

      try {
        const res = await verifyBiometricCredential();
        if (!mountedRef.current) return;

        if (res.ok) {
          setErrorMsg(null);
          setBiometricHint(null);
          onUnlockedRef.current();
          return;
        }

        if (isAutoTrigger && res.reason === 'blocked') {
          setBiometricHint('Ketuk tombol Sidik Jari di bawah untuk memindai.');
        } else if (res.message) {
          setErrorMsg(res.message);
        } else {
          setErrorMsg('Verifikasi sidik jari dibatalkan atau gagal.');
        }
      } finally {
        if (mountedRef.current) {
          setVerifying(false);
          setBiometricScanning(false);
        }
      }
    },
    [isTemporarilyLocked, verifying]
  );

  // Real-time auto-prompt immediately when LockScreen renders
  useEffect(() => {
    if (
      !autoTriggerBiometric ||
      !canUseBiometric ||
      isTemporarilyLocked ||
      !isBiometricAutoPromptEnabled() ||
      autoTriggeredRef.current
    ) {
      return;
    }

    autoTriggeredRef.current = true;
    const t = window.setTimeout(() => {
      if (mountedRef.current) {
        void handleBiometricUnlock(true);
      }
    }, 120);

    return () => window.clearTimeout(t);
  }, [
    autoTriggerBiometric,
    canUseBiometric,
    isTemporarilyLocked,
    handleBiometricUnlock,
  ]);

  const handleSubmitSecret = async (secret: string) => {
    if (isTemporarilyLocked || verifying) return;
    setVerifying(true);
    try {
      const res = await verifyAppLockInput(secret);
      setStatus(readLockStatus());
      if (res.ok) {
        setErrorMsg(null);
        setPasswordInput('');
        onUnlocked();
        return;
      }

      setPinResetSignal((n) => n + 1);
      setPasswordInput('');

      if (res.lockedUntil && res.lockedUntil > Date.now()) {
        setRemainingLockSec(Math.ceil((res.lockedUntil - Date.now()) / 1000));
        setErrorMsg('Salah 5x berturut-turut. Input dinonaktifkan sementara.');
      } else {
        const label =
          lockType === 'pattern'
            ? 'Pola salah'
            : lockType === 'password'
            ? 'Kata sandi salah'
            : 'PIN salah';
        setErrorMsg(
          `${label}. Sisa percobaan: ${res.remainingAttempts} dari ${MAX_LOCK_ATTEMPTS}.`
        );
      }
    } finally {
      setVerifying(false);
    }
  };

  const defaultTitle =
    mode === 'verify-disable'
      ? 'Konfirmasi Matikan Kunci'
      : mode === 'verify-settings'
      ? 'Verifikasi Kunci'
      : 'SAVERLY Terkunci';

  const defaultSubtitle =
    mode === 'verify-disable'
      ? `Masukkan ${getLockTypeLabel(lockType)} atau sidik jari untuk mematikan kunci.`
      : mode === 'verify-settings'
      ? `Masukkan ${getLockTypeLabel(lockType)} atau sidik jari untuk membuka pengaturan.`
      : `Tipe aktif: ${getLockTypeLabel(lockType)}`;

  return (
    <div className="fixed inset-0 z-[100] saverly-grid-bg text-white flex flex-col justify-between p-5 overflow-y-auto">
      {/* Top Bar */}
      <div className="w-full max-w-md mx-auto flex items-center justify-between pt-2">
        <div className="flex items-center gap-3">
          <span className="w-10 h-10 rounded-full bg-[#141414] border border-[#262626] flex items-center justify-center text-white shrink-0">
            <SaverlyLogoIcon size={19} />
          </span>
          <div>
            <div className="text-[11px] font-mono tracking-[0.22em] text-[#888888] uppercase">
              KEAMANAN SHA-256
            </div>
            <h1 className="text-lg font-bold text-white leading-tight">
              {title ?? defaultTitle}
            </h1>
          </div>
        </div>

        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            aria-label="Kembali"
            className="w-9 h-9 rounded-full bg-[#141414] border border-[#262626] hover:border-white/40 flex items-center justify-center text-white"
          >
            <X size={16} />
          </button>
        )}
      </div>

      {/* Middle Verification Input */}
      <div className="w-full max-w-md mx-auto my-6 flex flex-col items-center space-y-5">
        <p className="text-xs text-[#888888] text-center max-w-xs leading-relaxed">
          {subtitle ?? defaultSubtitle}
        </p>

        {biometricScanning && (
          <div className="w-full max-w-xs px-3.5 py-2.5 rounded-xl bg-[#141414] border border-[#FF6B00]/60 text-xs font-mono text-white flex items-center justify-center gap-2">
            <Fingerprint size={15} className="text-[#FF6B00] animate-pulse" />
            <span>Menunggu sensor sidik jari...</span>
          </div>
        )}

        {isTemporarilyLocked ? (
          <div className="w-full max-w-xs bg-[#141414] border border-[#FF6B00] rounded-2xl p-5 text-center space-y-2">
            <div className="text-[11px] font-mono tracking-[0.2em] text-[#FF6B00] uppercase">
              TERKUNCI SEMENTARA
            </div>
            <div className="text-2xl font-mono font-bold text-white tabular-nums">
              Coba lagi dalam {formatCountdown(remainingLockSec)}
            </div>
            <p className="text-xs text-[#888888]">
              Terlalu banyak percobaan gagal ({MAX_LOCK_ATTEMPTS}x).
            </p>
          </div>
        ) : (
          <>
            {errorMsg && (
              <div className="w-full max-w-xs px-3.5 py-2.5 rounded-xl bg-[#141414] border border-[#FF6B00]/65 text-xs font-medium text-[#FF6B00] text-center">
                {errorMsg}
              </div>
            )}
            {!errorMsg && biometricHint && !biometricScanning && (
              <div className="w-full max-w-xs px-3.5 py-2 rounded-xl bg-[#141414] border border-[#262626] text-[11px] font-mono text-[#A3A3A3] text-center">
                {biometricHint}
              </div>
            )}
          </>
        )}

        {lockType === 'pattern' && (
          <div className="space-y-2 text-center">
            <PatternGrid
              disabled={isTemporarilyLocked || verifying}
              error={Boolean(errorMsg)}
              onComplete={(pattern) => {
                if (pattern.length < 4) {
                  setErrorMsg('Pola minimal 4 titik.');
                  return;
                }
                handleSubmitSecret(pattern);
              }}
            />
            <p className="text-[11px] font-mono text-[#666666]">
              Gambar pola pada titik 3x3 di atas
            </p>
          </div>
        )}

        {(lockType === 'pin4' || lockType === 'pin5' || lockType === 'pin6') && (
          <PinKeypad
            length={lockType === 'pin4' ? 4 : lockType === 'pin5' ? 5 : 6}
            disabled={isTemporarilyLocked || verifying}
            error={Boolean(errorMsg)}
            resetSignal={pinResetSignal}
            onComplete={handleSubmitSecret}
          />
        )}

        {lockType === 'password' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!passwordInput) return;
              handleSubmitSecret(passwordInput);
            }}
            className="w-full max-w-xs space-y-3"
          >
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                disabled={isTemporarilyLocked || verifying}
                autoFocus={!canUseBiometric}
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="Masukkan kata sandi..."
                className="w-full h-12 pl-4 pr-11 rounded-xl bg-[#141414] border border-[#262626] text-sm text-white placeholder:text-[#666666] focus:outline-none focus:border-[#FF6B00] disabled:opacity-40"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#888888] hover:text-white"
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
            <button
              type="submit"
              disabled={isTemporarilyLocked || verifying || !passwordInput}
              className="w-full h-12 rounded-xl bg-[#FF6B00] disabled:opacity-40 text-black font-bold text-xs uppercase tracking-wider"
            >
              BUKA
            </button>
          </form>
        )}
      </div>

      {/* Bottom Actions: Biometric (if supported) + Lupa Kunci */}
      <div className="w-full max-w-xs mx-auto pb-4 space-y-2.5 text-center">
        {canUseBiometric && (
          <button
            type="button"
            disabled={isTemporarilyLocked || verifying}
            onClick={() => handleBiometricUnlock(false)}
            className="w-full h-11 rounded-xl bg-[#141414] border border-[#FF6B00]/60 hover:border-[#FF6B00] disabled:opacity-40 text-xs font-semibold text-white flex items-center justify-center gap-2 transition-colors"
          >
            <Fingerprint size={16} className="text-[#FF6B00]" />
            <span>
              {biometricScanning
                ? 'Memindai Sidik Jari...'
                : `Buka dengan ${biometricLabel}`}
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setShowForgotConfirm(true)}
          className="w-full py-2 text-xs font-mono text-[#888888] hover:text-[#FF6B00] transition-colors"
        >
          Lupa Kunci? Hapus Data
        </button>
      </div>

      {/* Harsh Confirmation Dialog for Forgot Key */}
      {showForgotConfirm && (
        <div
          className="fixed inset-0 z-[120] bg-black/85 flex items-center justify-center p-4"
          onClick={() => !wiping && setShowForgotConfirm(false)}
        >
          <div
            className="w-full max-w-sm bg-[#141414] border border-[#FF6B00]/60 rounded-2xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-[#1A1A1A] border border-[#FF6B00]/50 flex items-center justify-center text-[#FF6B00] shrink-0">
                <ShieldAlert size={20} />
              </span>
              <div>
                <div className="text-xs font-mono tracking-wider text-[#FF6B00] uppercase">
                  PERINGATAN KERAS
                </div>
                <h2 className="text-base font-bold text-white">Lupa Kunci?</h2>
              </div>
            </div>

            <p className="text-xs text-[#D4D4D4] leading-relaxed">
              Ini akan MENGHAPUS SEMUA data SAVERLY (pesan, status, media tersimpan) dan tidak bisa dikembalikan. Lanjutkan?
            </p>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                disabled={wiping}
                onClick={() => setShowForgotConfirm(false)}
                className="h-11 rounded-xl bg-[#0A0A0A] border border-[#262626] text-xs font-semibold text-white"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={wiping}
                onClick={async () => {
                  setWiping(true);
                  await onWipeAllData();
                  setWiping(false);
                  setShowForgotConfirm(false);
                }}
                className="h-11 rounded-xl bg-[#FF6B00] text-black font-bold text-xs uppercase tracking-wider"
              >
                {wiping ? 'Menghapus...' : 'Ya, Hapus Semua Data'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
