// Weekly scam alerts: types and helpers. The screen's own texts are under "alerts" in src/i18n.
import type { Lang } from '../../i18n';

export interface Counted { label: string; count: number }

/** One alert in one language. A digest has types and words, an admin-written alert has red_flags. */
export interface AlertText {
  title: string;
  description: string;
  types?: Counted[];
  words?: Counted[];
  red_flags?: string[];
  actions: string[];
}

/** Alerts sent before Hindi was added, or written without it, have no `hi`. */
export type AlertContent = { en: AlertText; te: AlertText; hi?: AlertText | null };

export const inLang = (alert: AlertContent, lang: Lang): AlertText => alert[lang] ?? alert.en;
export const textLang = (alert: AlertContent, lang: Lang): Lang => (alert[lang] ? lang : 'en');

export interface ReceivedAlert extends AlertContent {
  id: string;
  kind: 'digest' | 'alert';
  received_at: string;
  is_read: boolean;
}

export interface Subscription {
  subscribed: boolean;
  language: Lang;
  email: string | null;
  email_available: boolean;
  unread: number;
}

/** Sent by whichever of the bell and the alerts page marks something as read, so the other one reloads. */
export const NOTIFICATIONS_CHANGED = 'threatshield:notifications-changed';

/** Times are shown in India time, like the weekly schedule. */
export const formatTime = (iso: string, lang: Lang = 'en') =>
  new Date(iso).toLocaleString(`${lang}-IN`, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' });
