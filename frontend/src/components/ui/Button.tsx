import React from 'react';
import { useTranslation } from 'react-i18next';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost' | 'violet' | 'outline' | 'cyan';
  size?: 'sm' | 'md' | 'lg';
  isLoading?: boolean;
  children: React.ReactNode;
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  isLoading = false,
  className = '',
  children,
  disabled,
  ...props
}) => {
  const { t } = useTranslation();
  const sizeStyles = {
    sm: 'px-3 py-1.5 text-xs',
    md: 'px-4 py-2 text-sm',
    lg: 'px-6 py-2.5 text-base',
  }[size];

  const variantStyles = {
    primary: 'bg-[#344C38] hover:bg-[#2B3F2E] text-white dark:bg-[#415746] dark:hover:bg-[#4E6754] font-semibold shadow-sm transition-colors',
    cyan: 'bg-[#344C38] hover:bg-[#2B3F2E] text-white dark:bg-[#415746] dark:hover:bg-[#4E6754] font-semibold shadow-sm transition-colors',
    secondary: 'bg-secondaryBg text-primaryText border border-shieldBorder hover:bg-[#DFE7DB] dark:hover:bg-[#2B372F] transition-colors font-medium',
    outline: 'bg-cardBg text-primaryText border border-shieldBorder hover:bg-secondaryBg transition-colors font-medium',
    violet: 'bg-[#5D5179] hover:bg-[#4F4468] text-white font-semibold shadow-sm transition-colors',
    danger: 'bg-[#8C2424] hover:bg-[#751E1E] text-white dark:bg-[#992B2B] dark:hover:bg-[#802222] font-semibold shadow-sm transition-colors',
    ghost: 'bg-transparent text-secondaryText hover:text-primaryText hover:bg-secondaryBg/60 transition-colors',
  }[variant];

  return (
    <button
      className={`inline-flex items-center justify-center rounded-lg transition-all duration-150 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed ${sizeStyles} ${variantStyles} ${className}`}
      disabled={disabled || isLoading}
      {...props}
    >
      {isLoading ? (
        <span className="inline-flex items-center gap-2">
          <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
          </svg>
          {t('btn.processing')}
        </span>
      ) : (
        children
      )}
    </button>
  );
};
