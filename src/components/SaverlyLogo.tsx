import React from 'react';

interface SaverlyLogoProps {
  size?: number;
  className?: string;
}

export const SaverlyLogoIcon: React.FC<SaverlyLogoProps> = ({ size = 22, className = '' }) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Speech bubble */}
      <path
        d="M6.5 3.5H17.5C19.1569 3.5 20.5 4.84315 20.5 6.5V12.5C20.5 14.1569 19.1569 15.5 17.5 15.5H11.5L7.5 18.2L8.3 15.5H6.5C4.84315 15.5 3.5 14.1569 3.5 12.5V6.5C3.5 4.84315 4.84315 3.5 6.5 3.5Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Padlock inside speech bubble */}
      <path
        d="M10.3 8.5V7.5C10.3 6.56112 11.0611 5.8 12 5.8C12.9389 5.8 13.7 6.56112 13.7 7.5V8.5"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <rect
        x="9.5"
        y="8.5"
        width="5"
        height="4.2"
        rx="1.1"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      {/* Download arrow + tray below bubble */}
      <path
        d="M12 17V20.2M12 20.2L10.3 18.5M12 20.2L13.7 18.5"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M9 20.6V21.3C9 21.6866 9.3134 22 9.7 22H14.3C14.6866 22 15 21.6866 15 21.3V20.6"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};
