import React from 'react';
import { SaverlyLogoIcon } from './SaverlyLogo';

interface SplashScreenProps {
  onFinish: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ onFinish }) => {
  return (
    <div
      onClick={onFinish}
      className="fixed inset-0 z-50 saverly-grid-bg flex flex-col items-center justify-center cursor-pointer select-none"
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') onFinish();
      }}
      aria-label="Layar pembuka SAVERLY"
    >
      <div className="relative flex items-center justify-center w-24 h-24">
        {/* Outer rotating progress arc */}
        <svg className="w-24 h-24 animate-spin" style={{ animationDuration: '1.35s' }} viewBox="0 0 96 96">
          <circle
            cx="48"
            cy="48"
            r="43"
            fill="none"
            stroke="#222222"
            strokeWidth="2.2"
          />
          <circle
            cx="48"
            cy="48"
            r="43"
            fill="none"
            stroke="#FF6B00"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeDasharray="92 180"
          />
        </svg>

        {/* Inner dark circle with white SAVERLY icon */}
        <div className="absolute w-16 h-16 rounded-full bg-[#141414] border border-[#222222] flex items-center justify-center text-white">
          <SaverlyLogoIcon size={28} />
        </div>
      </div>

      <h1 className="mt-5 text-[22px] font-semibold tracking-tight text-white">
        SAVERLY
      </h1>
    </div>
  );
};
