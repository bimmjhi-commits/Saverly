import React, { useEffect } from 'react';
import { Delete, Fingerprint } from 'lucide-react';

interface PinDotsNumpadProps {
  length: 4 | 5 | 6;
  value: string;
  onChange: (next: string) => void;
  isError?: boolean;
  disabled?: boolean;
  compact?: boolean;
  onBiometricPress?: () => void;
}

const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

export const PinDotsNumpad: React.FC<PinDotsNumpadProps> = ({
  length,
  value,
  onChange,
  isError = false,
  disabled = false,
  compact = false,
  onBiometricPress,
}) => {
  const handleDigit = (digit: string) => {
    if (disabled) return;
    if (value.length >= length) return;
    onChange(value + digit);
  };

  const handleBackspace = () => {
    if (disabled) return;
    if (value.length === 0) return;
    onChange(value.slice(0, -1));
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (disabled) return;
      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        if (value.length < length) {
          onChange(value + e.key);
        }
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        if (value.length > 0) {
          onChange(value.slice(0, -1));
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [disabled, length, onChange, value]);

  const btnSize = compact ? 'h-12 text-lg' : 'h-14 text-xl';
  const dotSize = compact ? 'w-3.5 h-3.5' : 'w-4 h-4';

  return (
    <div className="w-full flex flex-col items-center select-none">
      {/* PIN Circles */}
      <div
        className={`flex items-center justify-center ${
          compact ? 'gap-3.5 my-3' : 'gap-4 my-6'
        } ${isError ? 'animate-pin-shake' : ''}`}
        aria-label={`${value.length} dari ${length} digit terisi`}
      >
        {Array.from({ length }).map((_, idx) => {
          const filled = idx < value.length;
          return (
            <span
              key={idx}
              className={`${dotSize} rounded-full border-2 transition-all duration-150 ${
                isError
                  ? 'border-[#EF4444] bg-[#EF4444]'
                  : filled
                    ? 'border-white bg-white scale-110'
                    : 'border-[#444444] bg-transparent'
              }`}
            />
          );
        })}
      </div>

      {/* Numeric Keypad */}
      <div
        className={`w-full max-w-[280px] grid grid-cols-3 ${
          compact ? 'gap-2' : 'gap-3'
        } ${disabled ? 'opacity-40 pointer-events-none select-none' : ''}`}
      >
        {DIGITS.map((d) => (
          <button
            key={d}
            type="button"
            disabled={disabled}
            onClick={() => handleDigit(d)}
            className={`${btnSize} rounded-2xl bg-[#0A0A0A] border border-[#222222] text-white font-semibold tabular-nums flex items-center justify-center hover:border-[#444444] active:scale-95 active:bg-[#1E1E1E] transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed`}
          >
            {d}
          </button>
        ))}

        {/* Bottom-left slot: optional Fingerprint shortcut */}
        {onBiometricPress ? (
          <button
            type="button"
            disabled={disabled}
            onClick={onBiometricPress}
            aria-label="Gunakan Sidik Jari"
            title="Sidik Jari"
            className={`${btnSize} rounded-2xl bg-[#0A0A0A] border border-[#222222] text-[#FF6B00] flex items-center justify-center hover:border-[#FF6B00]/50 active:scale-95 active:bg-[#1E1E1E] transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed`}
          >
            <Fingerprint className="w-6 h-6" />
          </button>
        ) : (
          <div className={btnSize} aria-hidden="true" />
        )}

        <button
          type="button"
          disabled={disabled}
          onClick={() => handleDigit('0')}
          className={`${btnSize} rounded-2xl bg-[#0A0A0A] border border-[#222222] text-white font-semibold tabular-nums flex items-center justify-center hover:border-[#444444] active:scale-95 active:bg-[#1E1E1E] transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed`}
        >
          0
        </button>

        <button
          type="button"
          disabled={disabled || value.length === 0}
          onClick={handleBackspace}
          aria-label="Hapus digit"
          className={`${btnSize} rounded-2xl bg-[#0A0A0A] border border-[#222222] text-[#CCCCCC] flex items-center justify-center hover:border-[#444444] active:scale-95 active:bg-[#1E1E1E] transition-all cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed`}
        >
          <Delete className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
};
