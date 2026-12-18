import React, { useState } from 'react';

export const CUSTOM_LOGO_PATH = '/logo/logodialog.png';

interface BrandLogoProps {
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'mobileLg';
  onDark?: boolean;
  className?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 'md',
  onDark = false,
  className = '',
}) => {
  const [imgError, setImgError] = useState(false);

  const heightMap = {
    xs: 'h-6 w-auto',
    sm: 'h-8 w-auto',
    md: 'h-10 w-auto',
    mobileLg: 'h-[48px] w-auto max-w-[165px]',
    lg: 'h-14 sm:h-16 w-auto',
  }[size];

  const paddingMap = {
    xs: 'px-1.5 py-0.5 rounded',
    sm: 'px-2 py-1 rounded-md',
    md: 'px-2.5 py-1 rounded-lg',
    mobileLg: 'px-2.5 py-1 rounded-lg',
    lg: 'px-3 py-1.5 rounded-lg',
  }[size];

  const darkPaddingMap = {
    xs: 'dark:px-1.5 dark:py-0.5 dark:rounded',
    sm: 'dark:px-2 dark:py-1 dark:rounded-md',
    md: 'dark:px-2.5 dark:py-1 dark:rounded-lg',
    mobileLg: 'dark:px-2.5 dark:py-1 dark:rounded-lg',
    lg: 'dark:px-3 dark:py-1.5 dark:rounded-lg',
  }[size];

  if (!imgError) {
    return (
      <span
        className={`inline-flex items-center shrink-0 transition-colors ${
          onDark
            ? `bg-white ${paddingMap}`
            : `dark:bg-white ${darkPaddingMap}`
        } ${className}`}
      >
        <img
          src={CUSTOM_LOGO_PATH}
          alt="Logo Harian Dialog — Portal Berita"
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className={`${heightMap} object-contain shrink-0`}
        />
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center justify-center bg-[#C81E1E] px-3 py-1.5 rounded-lg font-editorial text-sm font-bold text-white shadow-sm shrink-0 ${className}`}
    >
      Harian Dialog
    </span>
  );
};
