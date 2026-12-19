import React from 'react';
import { useTranslation } from 'react-i18next';
import { Sun, Moon, Laptop } from 'lucide-react';
import { useTheme, ThemeMode } from '../../context/ThemeContext';

export const ThemeToggle: React.FC<{ className?: string }> = ({ className = '' }) => {
  const { t } = useTranslation();
  const { theme, setTheme } = useTheme();

  const options: { mode: ThemeMode; label: string; icon: React.ElementType }[] = [
    { mode: 'light', label: t('theme.lightThemeSageIvory'), icon: Sun },
    { mode: 'dark', label: t('theme.darkThemeDeepForest'), icon: Moon },
    { mode: 'system', label: t('theme.systemAutomatic'), icon: Laptop },
  ];

  return (
    <div
      role="group"
      aria-label={t('theme.themeSelection')}
      className={`inline-flex items-center p-0.5 rounded-lg border border-shieldBorder bg-secondaryBg/40 transition-colors ${className}`}
    >
      {options.map((opt) => {
        const Icon = opt.icon;
        const isSelected = theme === opt.mode;
        return (
          <button
            key={opt.mode}
            type="button"
            onClick={() => setTheme(opt.mode)}
            title={opt.label}
            aria-pressed={isSelected}
            className={`p-1.5 rounded-md text-xs transition-all duration-150 flex items-center gap-1 ${
              isSelected
                ? 'bg-cardBg text-primaryText font-semibold shadow-sm border border-shieldBorder'
                : 'text-secondaryText hover:text-primaryText hover:bg-cardBg/50'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span className="sr-only">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
};
