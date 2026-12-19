// Weekly scam alerts: types and UI strings (English + Telugu). The alerts themselves come from the backend.
import type { Lang } from './scamRoom';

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

export type AlertContent = Record<Lang, AlertText>;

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

const en = {
  title: 'Weekly Scam Alerts',
  intro: 'Every Monday at 9 AM we send the scams seen most often this week, the words they use and what to do.',
  login: 'Sign in as a citizen to subscribe to weekly scam alerts.',
  signIn: 'Sign in',
  staff: 'Weekly scam alerts are for citizen accounts.',
  on: 'You are subscribed.',
  off: 'You are not subscribed.',
  subscribe: 'Subscribe',
  unsubscribe: 'Unsubscribe',
  email: 'Email (optional)',
  saveEmail: 'Save email',
  emailHint: 'Leave it empty to get alerts in the app only.',
  noEmail: 'Alerts arrive in the app. Email is not set up on this server.',
  received: 'Your alerts',
  none: 'No alerts yet. New alerts will appear here after the next weekly send.',
  noneOff: 'No alerts yet. Subscribe to get the next ones.',
  digest: 'Weekly digest',
  alert: 'Scam alert',
  isNew: 'New',
  markRead: 'Mark as read',
  types: 'Most common scams',
  words: 'Words to watch for',
  red_flags: 'Warning signs',
  actions: 'What to do',
  error: 'Something went wrong. Please try again.',
  retry: 'Try again',
  loading: 'Loading...',
};

const te: typeof en = {
  title: 'వారపు మోసాల హెచ్చరికలు',
  intro: 'ప్రతి సోమవారం ఉదయం 9 గంటలకు, ఈ వారం ఎక్కువగా కనిపించిన మోసాలు, వాటిలో వాడే పదాలు, ఏమి చేయాలో పంపుతాము.',
  login: 'వారపు హెచ్చరికలు పొందడానికి పౌరుడిగా సైన్ ఇన్ చేయండి.',
  signIn: 'సైన్ ఇన్',
  staff: 'వారపు హెచ్చరికలు పౌరుల ఖాతాలకు మాత్రమే.',
  on: 'మీరు సభ్యత్వం తీసుకున్నారు.',
  off: 'మీరు సభ్యత్వం తీసుకోలేదు.',
  subscribe: 'సభ్యత్వం తీసుకోండి',
  unsubscribe: 'సభ్యత్వం రద్దు చేయండి',
  email: 'ఈమెయిల్ (ఐచ్ఛికం)',
  saveEmail: 'ఈమెయిల్ సేవ్ చేయండి',
  emailHint: 'యాప్‌లో మాత్రమే హెచ్చరికలు కావాలంటే ఖాళీగా ఉంచండి.',
  noEmail: 'హెచ్చరికలు యాప్‌లో వస్తాయి. ఈ సర్వర్‌లో ఈమెయిల్ సెటప్ చేయలేదు.',
  received: 'మీ హెచ్చరికలు',
  none: 'ఇంకా హెచ్చరికలు లేవు. వచ్చే వారం పంపిన తర్వాత ఇక్కడ కనిపిస్తాయి.',
  noneOff: 'ఇంకా హెచ్చరికలు లేవు. తదుపరి హెచ్చరికల కోసం సభ్యత్వం తీసుకోండి.',
  digest: 'వారపు సారాంశం',
  alert: 'మోసం హెచ్చరిక',
  isNew: 'కొత్తది',
  markRead: 'చదివినట్లు గుర్తించండి',
  types: 'ఎక్కువగా కనిపించిన మోసాలు',
  words: 'జాగ్రత్తగా చూడాల్సిన పదాలు',
  red_flags: 'హెచ్చరిక సంకేతాలు',
  actions: 'ఏమి చేయాలి',
  error: 'ఏదో తప్పు జరిగింది. దయచేసి మళ్లీ ప్రయత్నించండి.',
  retry: 'మళ్లీ ప్రయత్నించండి',
  loading: 'లోడ్ అవుతోంది...',
};

export const ALERT_UI: Record<Lang, typeof en> = { en, te };

/** Times are shown in India time, like the weekly schedule. */
export const formatTime = (iso: string, lang: Lang = 'en') =>
  new Date(iso).toLocaleString(lang === 'te' ? 'te-IN' : 'en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' });
