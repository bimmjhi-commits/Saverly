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
      {/* Rounded chat bubble */}
      <path
        d="M5 4.5H19C20.1046 4.5 21 5.39543 21 6.5V15.5C21 16.6046 20.1046 17.5 19 17.5H9.5L5.2 20.6C4.7 20.95 4 20.59 4 19.97V17.5C3.44772 17.5 3 17.0523 3 16.5V6.5C3 5.39543 3.89543 4.5 5 4.5Z"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Download arrow inside bubble */}
      <path
        d="M12 8.2V13.8M12 13.8L9.6 11.4M12 13.8L14.4 11.4"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};
