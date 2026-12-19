import React from 'react';
import { useTranslation } from 'react-i18next';

import { apiRequest } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { LANGUAGES, Lang, pickLanguage } from '../../i18n';

export const LanguageSwitch: React.FC = () => {
  const { t, i18n } = useTranslation();
  const { isAuthenticated } = useAuth();

  const pick = (lang: Lang) => {
    pickLanguage(lang, isAuthenticated);
    if (isAuthenticated) {
      apiRequest('/auth/me/language', { method: 'PUT', body: JSON.stringify({ language: lang }) })
        .catch(() => { /* the choice still holds in this browser */ });
    }
  };

  return (
    <div role="group" aria-label={t('nav.language')} className="inline-flex items-center p-0.5 rounded-lg border border-shieldBorder bg-secondaryBg/40 shrink-0">
      {LANGUAGES.map(l => (
        <button
          key={l.id} type="button" lang={l.id} title={l.name} aria-label={l.name} aria-pressed={i18n.language === l.id}
          onClick={() => pick(l.id)}
          className={`px-1.5 lg:px-2 py-1 rounded-md text-xs whitespace-nowrap border transition-colors ${
            i18n.language === l.id
              ? 'bg-cardBg text-primaryText font-semibold shadow-sm border-shieldBorder'
              : 'text-secondaryText hover:text-primaryText border-transparent'
          }`}
        >
          <span className="lg:hidden" aria-hidden="true">{l.short}</span>
          <span className="hidden lg:inline" aria-hidden="true">{l.name}</span>
        </button>
      ))}
    </div>
  );
};
