import React from 'react';

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  glow?: 'cyan' | 'violet' | 'critical' | 'none';
  children: React.ReactNode;
}

export const Card: React.FC<CardProps> = ({
  glow = 'none',
  className = '',
  children,
  ...props
}) => {
  const glowClasses = {
    cyan: 'border-[#B8C4B0] dark:border-[#3D4E43]',
    violet: 'border-statusPurpleBorder',
    critical: 'border-statusRedBorder',
    none: 'border-shieldBorder hover:border-[#B8C4B0] dark:hover:border-[#3D4E43]',
  }[glow];

  return (
    <div
      className={`bg-cardBg border rounded-xl p-5 shadow-card transition-all duration-200 ${glowClasses} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
};
