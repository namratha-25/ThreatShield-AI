import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell } from 'lucide-react';

import { apiRequest } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { ScamAlertAdmin } from './ScamAlertAdmin';
import { ALERT_UI, AlertText, NOTIFICATIONS_CHANGED, ReceivedAlert, Subscription, formatTime } from './alertText';
import type { Lang } from './scamRoom';

const LANG_KEY = 'scam_alerts_lang';

/** The text of an alert or digest. Also used for the admin's preview. */
export const AlertBody: React.FC<{ text: AlertText; lang: Lang }> = ({ text, lang }) => {
  const t = ALERT_UI[lang];
  return (
    <div lang={lang} className="space-y-3 text-sm text-primaryText break-words">
      <p className="whitespace-pre-line">{text.description}</p>
      {(['types', 'words', 'red_flags', 'actions'] as const).map(field => {
        const items = text[field];
        return items && items.length > 0 && (
          <div key={field}>
            <h5 className="font-bold mb-1">{t[field]}</h5>
            <ul className="list-disc pl-5 space-y-0.5">
              {items.map((item, i) => (
                <li key={i}>{typeof item === 'string' ? item : <>{item.label}: <strong>{item.count}</strong></>}</li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
};

const CitizenAlerts: React.FC<{ lang: Lang; setLang: (lang: Lang) => void }> = ({ lang, setLang }) => {
  const t = ALERT_UI[lang];
  const [sub, setSub] = useState<Subscription | null>(null);
  const [alerts, setAlerts] = useState<ReceivedAlert[]>([]);
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  const loadAlerts = useCallback(async () => {
    setAlerts((await apiRequest<{ alerts: ReceivedAlert[] }>('/scam-alerts/received')).alerts);
  }, []);

  const load = useCallback(async () => {
    setError(false);
    try {
      const current = await apiRequest<Subscription>('/scam-alerts/subscription');
      await loadAlerts();
      setSub(current);
      setEmail(current.email ?? '');
      if (current.subscribed) setLang(current.language);
    } catch {
      setError(true);
    }
  }, [loadAlerts, setLang]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    const reload = () => { loadAlerts().catch(() => undefined); };
    window.addEventListener(NOTIFICATIONS_CHANGED, reload);
    return () => window.removeEventListener(NOTIFICATIONS_CHANGED, reload);
  }, [loadAlerts]);

  const change = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError(false);
    try {
      await action();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  const save = (language: Lang, address: string | null) => change(async () => {
    const saved = await apiRequest<Subscription>('/scam-alerts/subscription', {
      method: 'PUT', body: JSON.stringify({ language, email: address?.trim() || null }),
    });
    setSub(saved);
    setEmail(saved.email ?? '');
    setLang(saved.language);
  });

  const unsubscribe = () => change(async () => {
    setSub(await apiRequest<Subscription>('/scam-alerts/subscription', { method: 'DELETE' }));
    setEmail('');
  });

  const markRead = (id: string) => change(async () => {
    await apiRequest(`/notifications/${id}/read`, { method: 'PATCH' });
    window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED));
  });

  const pickLang = (next: Lang) => (sub?.subscribed ? void save(next, sub.email) : setLang(next));

  return (
    <div lang={lang} className="space-y-5">
      <Card className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex-1 min-w-[12rem]">
            <h3 className="text-base font-bold text-primaryText flex items-center gap-2"><Bell className="w-5 h-5 text-forestGreen shrink-0" /> {t.title}</h3>
            <p className="text-sm text-secondaryText mt-1">{t.intro}</p>
          </div>
          <LangButtons lang={lang} onPick={pickLang} disabled={busy} />
        </div>

        {error && (
          <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg border p-3 text-sm bg-statusRedBg border-statusRedBorder text-statusRedText">
            <span>{t.error}</span>
            {!sub && <Button size="sm" variant="outline" onClick={() => void load()}>{t.retry}</Button>}
          </div>
        )}
        {!sub && !error && <p className="text-sm text-secondaryText">{t.loading}</p>}

        {sub && (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <span role="status" className="text-sm font-semibold text-primaryText">{sub.subscribed ? t.on : t.off}</span>
              {sub.subscribed
                ? <Button size="sm" variant="outline" disabled={busy} onClick={() => void unsubscribe()}>{t.unsubscribe}</Button>
                : <Button size="sm" disabled={busy} onClick={() => void save(lang, null)}>{t.subscribe}</Button>}
            </div>
            {sub.subscribed && sub.email_available && (
              <form className="space-y-1" onSubmit={e => { e.preventDefault(); void save(lang, email); }}>
                <label htmlFor="alert-email" className="block text-sm font-semibold text-primaryText">{t.email}</label>
                <div className="flex flex-wrap gap-2">
                  <input id="alert-email" type="email" maxLength={254} value={email} onChange={e => setEmail(e.target.value)} aria-describedby="alert-email-hint"
                    className="flex-1 min-w-[10rem] bg-inputBg border border-shieldBorder rounded-lg px-3 py-2 text-sm text-primaryText" />
                  <Button type="submit" size="sm" variant="secondary" disabled={busy || email.trim() === (sub.email ?? '')}>{t.saveEmail}</Button>
                </div>
                <p id="alert-email-hint" className="text-xs text-secondaryText">{t.emailHint}</p>
              </form>
            )}
            {!sub.email_available && <p className="text-xs text-secondaryText">{t.noEmail}</p>}
          </>
        )}
      </Card>

      {sub && (
        <section className="space-y-3" aria-labelledby="received-alerts">
          <h3 id="received-alerts" className="text-base font-bold text-primaryText">{t.received}</h3>
          {alerts.length === 0 && <p className="text-sm text-secondaryText">{sub.subscribed ? t.none : t.noneOff}</p>}
          {alerts.map(alert => (
            <Card key={alert.id} className={`space-y-3 ${alert.is_read ? '' : 'border-l-4 border-l-forestGreen'}`}>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={alert.kind === 'digest' ? 'cyan' : 'warning'}>{t[alert.kind]}</Badge>
                {!alert.is_read && <Badge variant="critical">{t.isNew}</Badge>}
                <time dateTime={alert.received_at} className="text-xs text-secondaryText">{formatTime(alert.received_at, lang)}</time>
              </div>
              <h4 className="text-base font-bold text-primaryText break-words">{alert[lang].title}</h4>
              <AlertBody text={alert[lang]} lang={lang} />
              {!alert.is_read && <Button size="sm" variant="outline" disabled={busy} onClick={() => void markRead(alert.id)}>{t.markRead}</Button>}
            </Card>
          ))}
        </section>
      )}
    </div>
  );
};

export const LangButtons: React.FC<{ lang: Lang; onPick: (lang: Lang) => void; disabled?: boolean }> = ({ lang, onPick, disabled }) => (
  <div role="group" aria-label="Language / భాష" className="flex gap-1">
    {(['en', 'te'] as const).map(code => (
      <Button key={code} type="button" lang={code} size="sm" variant={lang === code ? 'primary' : 'outline'} aria-pressed={lang === code}
        disabled={disabled} onClick={() => onPick(code)}>{code === 'en' ? 'English' : 'తెలుగు'}</Button>
    ))}
  </div>
);

/** The Scam Alerts tab: a subscription and an inbox for citizens, the editor and sending for admins. */
export const ScamAlerts: React.FC = () => {
  const { user } = useAuth();
  const [lang, setLangState] = useState<Lang>(() => (localStorage.getItem(LANG_KEY) === 'te' ? 'te' : 'en'));
  const setLang = useCallback((next: Lang) => {
    localStorage.setItem(LANG_KEY, next);
    setLangState(next);
  }, []);

  if (user?.role === 'admin') return <ScamAlertAdmin />;
  if (user?.role === 'citizen' || user?.role === 'public_safety') return <CitizenAlerts key={user.id} lang={lang} setLang={setLang} />;

  const t = ALERT_UI[lang];
  return (
    <Card lang={lang} className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h3 className="text-base font-bold text-primaryText">{t.title}</h3>
        <LangButtons lang={lang} onPick={setLang} />
      </div>
      <p className="text-sm text-secondaryText">{t.intro}</p>
      <p className="text-sm text-primaryText">{user ? t.staff : t.login}</p>
      {!user && <Link to="/login" className="inline-block text-sm font-semibold text-forestGreen underline">{t.signIn}</Link>}
    </Card>
  );
};
