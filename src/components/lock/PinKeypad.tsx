import React, { useEffect, useState } from 'react';
import { Delete } from 'lucide-react';

interface PinKeypadProps {
  length: 4 | 5 | 6;
  disabled?: boolean;
  error?: boolean;
  resetSignal?: number;
  onComplete: (pin: string) => void;
}

export const PinKeypad: React.FC<PinKeypadProps> = ({
  length,
  disabled = false,
  error = false,
  resetSignal = 0,
  onComplete,
}) => {
  const [digits, setDigits] = useState('');

  useEffect(() => {
    setDigits('');
  }, [length, resetSignal]);

  const handleDigit = (d: string) => {
    if (disabled) return;
    if (digits.length >= length) return;
    const next = `${digits}${d}`;
    setDigits(next);
    if (next.length === length) {
      setTimeout(() => {
        onComplete(next);
        setDigits('');
      }, 90);
    }
  };

  const handleBackspace = () => {
    if (disabled) return;
    setDigits((prev) => prev.slice(0, -1));
  };

  const handleClear = () => {
    if (disabled) return;
    setDigits('');
  };

  return (
    <div className="w-full max-w-[280px] mx-auto space-y-5 select-none">
      {/* PIN Boxes */}
      <div className="flex items-center justify-center gap-2.5">
        {Array.from({ length }).map((_, idx) => {
          const filled = idx < digits.length;
          return (
            <div
              key={idx}
              className={`w-10 h-12 rounded-xl bg-[#121212] border flex items-center justify-center transition-colors ${
                error
                  ? 'border-[#FF6B00]'
                  : filled
                  ? 'border-white/70'
                  : 'border-[#262626]'
              }`}
            >
              {filled && <span className="w-3 h-3 rounded-full bg-[#FF6B00]" />}
            </div>
          );
        })}
      </div>

      {/* Numeric Keypad 0-9 */}
      <div className="grid grid-cols-3 gap-2.5">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((num) => (
          <button
            key={num}
            type="button"
            disabled={disabled}
            onClick={() => handleDigit(num)}
            className="h-13 rounded-2xl bg-[#141414] border border-[#242424] hover:border-white/30 active:bg-[#1E1E1E] disabled:opacity-40 text-lg font-mono font-bold text-white transition-colors"
          >
            {num}
          </button>
        ))}

        <button
          type="button"
          disabled={disabled}
          onClick={handleClear}
          className="h-13 rounded-2xl bg-[#121212] border border-[#222222] hover:border-white/25 disabled:opacity-40 text-[11px] font-mono uppercase tracking-wider text-[#888888] hover:text-white transition-colors"
        >
          Reset
        </button>

        <button
          type="button"
          disabled={disabled}
          onClick={() => handleDigit('0')}
          className="h-13 rounded-2xl bg-[#141414] border border-[#242424] hover:border-white/30 active:bg-[#1E1E1E] disabled:opacity-40 text-lg font-mono font-bold text-white transition-colors"
        >
          0
        </button>

        <button
          type="button"
          disabled={disabled}
          onClick={handleBackspace}
          aria-label="Hapus angka"
          className="h-13 rounded-2xl bg-[#121212] border border-[#222222] hover:border-[#FF6B00]/60 disabled:opacity-40 flex items-center justify-center text-white transition-colors"
        >
          <Delete size={18} />
        </button>
      </div>
    </div>
  );
};
