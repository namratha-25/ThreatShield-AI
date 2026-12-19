import React from 'react';
import { useTranslation } from 'react-i18next';
import { Navbar } from './Navbar';
import { PhoneCall, Globe } from 'lucide-react';
import { BrandLogo } from '../ui/BrandLogo';

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { t } = useTranslation();
  return (
    <div className="min-h-screen bg-midnight text-primaryText flex flex-col font-sans">
      <Navbar />
      
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {children}
      </main>

      <footer className="bg-cardBg border-t border-shieldBorder mt-12 py-6">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-secondaryText">
          <div className="flex items-center gap-3">
            <BrandLogo size="xs" showTagline={false} linkTo="/" />
            <span className="hidden sm:inline text-secondaryText/50">|</span>
            <span className="italic text-[11px] text-secondaryText">{t('layout.detectTheThreatTraceTheEvidence')}</span>
          </div>

          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1.5 text-shieldWarning font-medium">
              <PhoneCall className="w-3.5 h-3.5" />
              {t('layout.nationalCyberHelpline')}{' '}<strong className="text-primaryText font-mono">1930</strong>
            </span>
            <span className="hidden sm:inline">•</span>
            <a
              href="https://cybercrime.gov.in"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1 hover:text-electricCyan transition font-medium"
            >
              <Globe className="w-3.5 h-3.5" />
              cybercrime.gov.in
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
};
