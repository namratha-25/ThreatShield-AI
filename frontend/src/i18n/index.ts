import { useCallback, useEffect, useRef } from 'react';
import i18n from 'i18next';
import { initReactI18next, useTranslation } from 'react-i18next';

import en from './en.json';
import hi from './hi.json';
import te from './te.json';

export type Lang = 'en' | 'te' | 'hi';

export const LANGUAGES: { id: Lang; name: string; short: string; locale: string }[] = [
  { id: 'en', name: 'English', short: 'EN', locale: 'en-IN' },
  { id: 'te', name: 'తెలుగు', short: 'తె', locale: 'te-IN' },
  { id: 'hi', name: 'हिन्दी', short: 'हि', locale: 'hi-IN' },
];

const STORAGE_KEY = 'threatshield_language';
const PICKED_KEY = 'threatshield_language_picked'; // picked while logged out, so it wins over the profile at login

const isLang = (value: unknown): value is Lang => LANGUAGES.some(l => l.id === value);

function read(store: 'localStorage' | 'sessionStorage', key: string): string | null {
  try { return window[store].getItem(key); } catch { return null; }
}
function write(store: 'localStorage' | 'sessionStorage', key: string, value: string | null) {
  try {
    if (value === null) window[store].removeItem(key); else window[store].setItem(key, value);
  } catch { /* storage is blocked: the choice lasts until the page is closed */ }
}

const saved = read('localStorage', STORAGE_KEY);

i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, te: { translation: te }, hi: { translation: hi } },
  lng: isLang(saved) ? saved : 'en',
  fallbackLng: 'en',
  nsSeparator: false,
  interpolation: { escapeValue: false }, // React escapes
  initAsync: false,
});

export const currentLang = (): Lang => (isLang(i18n.language) ? i18n.language : 'en');
export const dateLocale = () => LANGUAGES.find(l => l.id === currentLang())!.locale;

const markPage = () => { document.documentElement.lang = currentLang(); };
i18n.on('languageChanged', markPage);
markPage();

export function setLanguage(lang: Lang) {
  write('localStorage', STORAGE_KEY, lang);
  i18n.changeLanguage(lang);
}

/** A choice on the language switch. Before login it is kept until login, then saved to the profile. */
export function pickLanguage(lang: Lang, loggedIn: boolean) {
  if (!loggedIn) write('sessionStorage', PICKED_KEY, lang);
  setLanguage(lang);
}

/** At login: uses the profile's language, unless the person just picked one. Returns a language to save to the profile. */
export function languageAtLogin(profile: string | null | undefined): Lang | null {
  const picked = read('sessionStorage', PICKED_KEY);
  write('sessionStorage', PICKED_KEY, null);
  if (!isLang(picked) && isLang(profile)) {
    if (profile !== currentLang()) setLanguage(profile);
    return null;
  }
  return currentLang() === profile ? null : currentLang();
}

const valueKey = (value: string) => `values.${value.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')}`;

/** Text to show for a fixed value of the API, such as a status, role or category. The value itself stays English. */
export function useLabel() {
  const { t } = useTranslation();
  return useCallback((value: string | null | undefined): string => (
    value ? t(valueKey(value), { defaultValue: value.includes(' ') ? value : value.replace(/_/g, ' ') }) : ''
  ), [t]);
}

/** Runs when the language changes, e.g. to ask the server again for text in the new language. */
export function useLanguageChange(onChange: () => void) {
  const { i18n: instance } = useTranslation();
  const last = useRef(instance.language);
  const latest = useRef(onChange);
  latest.current = onChange;
  useEffect(() => {
    if (last.current === instance.language) return;
    last.current = instance.language;
    latest.current();
  }, [instance.language]);
}
