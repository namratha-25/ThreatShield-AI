import React from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Shield } from 'lucide-react';

export type BrandLogoSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';
export type BrandLogoLayout = 'horizontal' | 'stacked' | 'inline';

export interface BrandLogoProps {
  size?: BrandLogoSize;
  layout?: BrandLogoLayout;
  showTagline?: boolean;
  taglineResponsive?: boolean;
  showIcon?: boolean;
  linkTo?: string | null;
  className?: string;
  iconClassName?: string;
  textClassName?: string;
  taglineText?: string;
  casing?: 'title' | 'upper';
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 'md',
  layout = 'horizontal',
  showTagline = true,
  taglineResponsive = false,
  showIcon = true,
  linkTo = null,
  className = '',
  iconClassName = '',
  textClassName = '',
  taglineText,
  casing = 'title'
}) => {
  const { t } = useTranslation();
  // Dimension and typography presets for each size tier
  const sizeConfig = {
    xs: {
      container: 'gap-1.5',
      iconBox: 'w-6 h-6 rounded-md',
      icon: 'w-3.5 h-3.5',
      mainText: 'text-xs font-bold tracking-tight',
      aiText: 'text-xs font-semibold',
      tagline: 'text-[7.5px] tracking-[0.18em] mt-0.5',
      stackedGap: 'gap-1'
    },
    sm: {
      container: 'gap-2',
      iconBox: 'w-7 h-7 rounded-lg',
      icon: 'w-4 h-4',
      mainText: 'text-sm font-bold tracking-tight',
      aiText: 'text-sm font-semibold',
      tagline: 'text-[8.5px] tracking-[0.2em] mt-0.5',
      stackedGap: 'gap-1.5'
    },
    md: {
      container: 'gap-2.5 sm:gap-3',
      iconBox: 'w-9 h-9 rounded-xl',
      icon: 'w-5 h-5',
      mainText: 'text-base sm:text-lg font-bold tracking-tight',
      aiText: 'text-base sm:text-lg font-semibold',
      tagline: 'text-[9.5px] sm:text-[10px] tracking-[0.22em] mt-0.5 sm:mt-1',
      stackedGap: 'gap-2'
    },
    lg: {
      container: 'gap-3 sm:gap-3.5',
      iconBox: 'w-11 h-11 rounded-xl',
      icon: 'w-6 h-6',
      mainText: 'text-xl sm:text-2xl font-extrabold tracking-tight',
      aiText: 'text-xl sm:text-2xl font-bold',
      tagline: 'text-[11px] sm:text-xs tracking-[0.24em] mt-1',
      stackedGap: 'gap-2.5'
    },
    xl: {
      container: 'gap-4',
      iconBox: 'w-14 h-14 sm:w-16 sm:h-16 rounded-2xl shadow-sm',
      icon: 'w-8 h-8 sm:w-9 sm:h-9',
      mainText: 'text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight',
      aiText: 'text-3xl sm:text-4xl lg:text-5xl font-bold',
      tagline: 'text-xs sm:text-sm tracking-[0.26em] mt-1.5 sm:mt-2',
      stackedGap: 'gap-3'
    }
  }[size];

  const mainWord = casing === 'upper' ? 'THREATSHIELD' : 'ThreatShield';
  const aiSuffix = casing === 'upper' ? '‑AI' : '‑AI';

  const iconElement = showIcon && (
    <div
      className={`${sizeConfig.iconBox} shrink-0 bg-[#E8EFE5] dark:bg-[#1E2B21] border border-[#CFD8CC] dark:border-[#2F4233] flex items-center justify-center text-[#3D5A45] dark:text-[#8BB094] transition-all duration-200 group-hover:scale-105 group-hover:border-[#3D5A45]/40 dark:group-hover:border-[#8BB094]/40 ${iconClassName}`}
    >
      <Shield className={`${sizeConfig.icon} fill-[#3D5A45]/20 dark:fill-[#8BB094]/20 stroke-[2.2]`} />
    </div>
  );

  const typographyElement = (
    <div
      className={`flex flex-col justify-center min-w-0 ${
        layout === 'stacked' ? 'items-center text-center' : 'items-start text-left'
      } ${textClassName}`}
    >
      <div className="flex items-center font-brand whitespace-nowrap leading-none select-none">
        <span className={`${sizeConfig.mainText} text-[#1B3322] dark:text-[#F2F6F3]`}>
          {mainWord}
        </span>
        <span className={`${sizeConfig.aiText} text-[#4E7057] dark:text-[#8BB094] ml-0.5`}>
          {aiSuffix}
        </span>
      </div>

      {showTagline && layout !== 'inline' && (
        <span
          className={`font-brand uppercase font-semibold text-[#5A6E60] dark:text-[#8FA394] leading-tight select-none whitespace-nowrap ${sizeConfig.tagline} ${
            taglineResponsive ? 'hidden sm:block' : ''
          }`}
        >
          {taglineText ?? t('brand.tagline')}
        </span>
      )}
    </div>
  );

  const containerClasses = `group inline-flex shrink-0 ${
    layout === 'stacked'
      ? `flex-col items-center text-center ${sizeConfig.stackedGap}`
      : `items-center ${sizeConfig.container}`
  } ${className}`;

  if (linkTo) {
    return (
      <Link to={linkTo} className={containerClasses} title="ThreatShield-AI">
        {iconElement}
        {typographyElement}
      </Link>
    );
  }

  return (
    <div className={containerClasses}>
      {iconElement}
      {typographyElement}
    </div>
  );
};
