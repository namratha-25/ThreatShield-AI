import React from 'react';

interface BadgeProps {
  variant?: 'cyan' | 'violet' | 'success' | 'warning' | 'critical' | 'neutral' | 'danger' | 'info' | 'outline';
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}

export const Badge: React.FC<BadgeProps> = ({
  variant = 'cyan',
  children,
  className = '',
  style,
}) => {
  const variantStyles = {
    cyan: 'bg-[#DCE5D4] dark:bg-[#27372C] text-[#1B3322] dark:text-[#A8C7AF] border-[#B8C4B0] dark:border-[#3D4E43] font-semibold',
    info: 'bg-[#EBF0E7] dark:bg-[#222C25] text-[#3D5A45] dark:text-[#8BB094] border-shieldBorder font-medium',
    violet: 'bg-statusPurpleBg text-statusPurpleText border-statusPurpleBorder',
    success: 'bg-statusGreenBg text-statusGreenText border-statusGreenBorder font-semibold',
    warning: 'bg-statusYellowBg text-statusYellowText border-statusYellowBorder font-semibold',
    critical: 'bg-statusRedBg text-statusRedText border-statusRedBorder font-semibold',
    danger: 'bg-statusRedBg text-statusRedText border-statusRedBorder font-semibold',
    neutral: 'bg-secondaryBg text-secondaryText border-shieldBorder',
    outline: 'bg-transparent text-secondaryText border-shieldBorder',
  }[variant];

  return (
    <span
      style={style}
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border uppercase tracking-wider ${variantStyles} ${className}`}
    >
      {children}
    </span>
  );
};
