import React, { useEffect, useState } from 'react';
import { Fingerprint, Lock } from 'lucide-react';
import { SaverlySettingsState } from '../types/saverly';
import {
  isBiometricAvailable,
  verifyBiometricPrompt,
} from '../utils/biometricHelper';

interface LockScreenProps {
  settings: SaverlySettingsState;
  onVerifySecret: (input: string) => Promise<boolean>;
  onUnlocked: () => void;
}

export const LockScreen: React.FC<LockScreenProps> = ({
  settings,
  onVerifySecret,
  onUnlocked,
}) => {
  const [input, setInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [bioAvailable, setBioAvailable] = useState(false);
  const [checking, setChecking] = useState(false);

  const isNumeric =
    settings.lockMethod === 'PIN4' || settings.lockMethod === 'PIN6';
  const labelText =
    settings.lockMethod === 'PIN4'
      ? 'Masukkan PIN 4 Digit'
      : settings.lockMethod === 'PIN6'
        ? 'Masukkan PIN 6 Digit'
        : 'Masukkan Password';

  useEffect(() => {
    let active = true;
    (async () => {
      if (!settings.biometricEnabled) return;
      const supported = await isBiometricAvailable();
      if (!active) return;
      setBioAvailable(supported);
      if (supported && settings.biometricAutoPrompt) {
        const res = await verifyBiometricPrompt();
        if (!active) return;
        if (res.ok) {
          onUnlocked();
        } else if (res.error) {
          setErrorMsg(res.error);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [settings.biometricEnabled, settings.biometricAutoPrompt, onUnlocked]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setChecking(true);
    setErrorMsg(null);
    const ok = await onVerifySecret(input);
    setChecking(false);
    if (ok) {
      onUnlocked();
    } else {
      setErrorMsg('Kode salah. Coba lagi.');
    }
  };

  const handleBiometricClick = async () => {
    setErrorMsg(null);
    const res = await verifyBiometricPrompt();
    if (res.ok) {
      onUnlocked();
    } else if (res.error) {
      setErrorMsg(res.error);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#0A0A0A] flex items-center justify-center p-6">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-[20px] bg-[#121212] border border-[#262626] p-6 flex flex-col items-center"
      >
        <div className="w-[58px] h-[58px] rounded-full bg-[#0A0A0A] border border-[#262626] flex items-center justify-center">
          <Lock className="w-[26px] h-[26px] text-white" />
        </div>

        <h1 className="mt-4 text-[18px] font-bold text-white tracking-tight">
          SAVERLY TERKUNCI
        </h1>
        <p className="mt-1 text-xs font-mono text-[#888888]">{labelText}</p>

        <input
          type="password"
          inputMode={isNumeric ? 'numeric' : 'text'}
          value={input}
          onChange={(e) => {
            const raw = e.target.value;
            setInput(isNumeric ? raw.replace(/\D/g, '').slice(0, 6) : raw);
            setErrorMsg(null);
          }}
          placeholder={labelText}
          autoFocus
          className="mt-5 w-full h-12 px-4 rounded-[14px] bg-[#0A0A0A] border border-[#262626] text-white text-sm placeholder:text-[#888888] focus:outline-none focus:border-white transition-colors"
        />

        {errorMsg && (
          <p className="mt-2 text-xs text-[#EF4444] text-center">{errorMsg}</p>
        )}

        <button
          type="submit"
          disabled={checking}
          className="mt-4 w-full h-12 rounded-[14px] bg-white text-black font-bold text-[13px] hover:bg-neutral-200 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
        >
          BUKA KUNCI
        </button>

        {bioAvailable && (
          <button
            type="button"
            onClick={handleBiometricClick}
            className="mt-2.5 w-full h-[46px] rounded-[14px] bg-transparent border border-[#262626] text-white text-xs font-semibold flex items-center justify-center gap-2 hover:bg-[#181818] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Fingerprint className="w-[18px] h-[18px]" />
            <span>GUNAKAN SIDIK JARI</span>
          </button>
        )}
      </form>
    </div>
  );
};
