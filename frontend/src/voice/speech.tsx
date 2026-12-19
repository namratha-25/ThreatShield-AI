import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { Square, Volume2 } from 'lucide-react';
import { LANGUAGES, Lang, currentLang } from '../i18n';

/** Reading aloud with the Web Speech API (en-IN, te-IN, hi-IN). No server and no audio files. */

const KEY = 'threatshield_auto_read';
const EVENT = 'threatshield-auto-read';

export const speechSupported = () => typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;

export const localeOf = (lang: Lang) => LANGUAGES.find(l => l.id === lang)!.locale;

/** A voice for the language: the exact locale first (te-IN), then any voice of the language (te). */
export function findVoice(lang: Lang): SpeechSynthesisVoice | null {
  if (!speechSupported()) return null;
  const locale = localeOf(lang).toLowerCase();
  const voices = window.speechSynthesis.getVoices();
  const norm = (v: SpeechSynthesisVoice) => v.lang.toLowerCase().replace('_', '-');
  return voices.find(v => norm(v) === locale) ?? voices.find(v => norm(v).split('-')[0] === lang) ?? null;
}

// "Auto read results" is kept on the device, and every switch on the page follows it.
const readAuto = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };
const subscribe = (cb: () => void) => { window.addEventListener(EVENT, cb); return () => window.removeEventListener(EVENT, cb); };

export function useAutoRead(): [boolean, (on: boolean) => void] {
  const on = useSyncExternalStore(subscribe, readAuto, () => false);
  const set = useCallback((value: boolean) => {
    try { localStorage.setItem(KEY, value ? '1' : '0'); } catch { /* blocked: lasts until reload only */ }
    window.dispatchEvent(new Event(EVENT));
  }, []);
  return [on, set];
}

export type SpeechNotice = '' | 'unsupported' | 'noVoice';

export function useSpeech() {
  const [speaking, setSpeaking] = useState(false);
  const [notice, setNotice] = useState<SpeechNotice>('');
  const [, setVoicesLoaded] = useState(0);

  useEffect(() => {
    if (!speechSupported()) return undefined;
    const synth = window.speechSynthesis;
    const onVoices = () => setVoicesLoaded(n => n + 1);
    synth.addEventListener?.('voiceschanged', onVoices);
    return () => { synth.removeEventListener?.('voiceschanged', onVoices); synth.cancel(); };
  }, []);

  const stop = useCallback(() => {
    if (speechSupported()) window.speechSynthesis.cancel();
    setSpeaking(false);
  }, []);

  const speak = useCallback((text: string, lang: Lang = currentLang()) => {
    if (!text.trim()) return;
    if (!speechSupported()) { setNotice('unsupported'); return; }
    const voice = findVoice(lang);
    if (!voice) { setNotice('noVoice'); return; }
    setNotice('');
    const synth = window.speechSynthesis;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.voice = voice;
    u.lang = voice.lang;
    u.rate = 0.95;
    u.onstart = () => setSpeaking(true);
    u.onend = () => setSpeaking(false);
    u.onerror = () => setSpeaking(false);
    synth.speak(u);
  }, []);

  return { speak, stop, speaking, notice };
}

interface ListenProps {
  /** What to read. Build it from the same translated strings the screen shows. */
  text: string;
  /** The language of the text, when it is not the language of the screen. */
  lang?: Lang;
  /** Read it as soon as it appears, if the person turned on "auto read results". */
  auto?: boolean;
  className?: string;
}

export const ListenButton: React.FC<ListenProps> = ({ text, lang, auto = false, className = '' }) => {
  const { t } = useTranslation();
  const { speak, stop, speaking, notice } = useSpeech();
  const [autoRead] = useAutoRead();
  const language = lang ?? currentLang();
  const spoken = useRef('');

  useEffect(() => {
    if (!auto || !autoRead || !text || spoken.current === text + language) return;
    spoken.current = text + language;
    speak(text, language);
  }, [auto, autoRead, text, language, speak]);

  // Stop when the language of the screen changes, so the old language is not read over the new one.
  useEffect(() => stop, [language, stop]);

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={() => (speaking ? stop() : speak(text, language))}
        aria-pressed={speaking}
        className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold border border-shieldBorder bg-secondaryBg text-primaryText hover:bg-shieldBorder transition-colors ${className}`}
      >
        {speaking ? <Square className="w-4 h-4" aria-hidden="true" /> : <Volume2 className="w-4 h-4" aria-hidden="true" />}
        {speaking ? t('voice.stop') : t('voice.listen')}
      </button>
      <span role="status" className="text-xs text-secondaryText">{notice ? t(`voice.${notice}`, { language: LANGUAGES.find(l => l.id === language)!.name }) : ''}</span>
    </span>
  );
};

/** The "auto read results" switch. */
export const AutoReadToggle: React.FC = () => {
  const { t } = useTranslation();
  const [on, set] = useAutoRead();
  return (
    <label className="flex items-center gap-2 text-xs font-medium text-primaryText cursor-pointer">
      <input type="checkbox" checked={on} onChange={e => set(e.target.checked)} className="w-4 h-4 accent-[#344C38]" />
      {t('voice.autoRead')}
    </label>
  );
};
