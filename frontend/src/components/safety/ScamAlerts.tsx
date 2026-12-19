import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Bell } from 'lucide-react';

import { apiRequest } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { Lang, currentLang } from '../../i18n';
import { ListenButton } from '../../voice/speech';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { ScamAlertAdmin } from './ScamAlertAdmin';
import { AlertText, NOTIFICATIONS_CHANGED, ReceivedAlert, Subscription, formatTime, inLang, textLang } from './alertText';

/** What is read aloud for an alert: the title, the description and the actions to take. */
const alertSpeech = (a: AlertText) => [a.title, a.description, ...a.actions].filter(Boolean).join('. ');

/** The text of an alert or digest. Also used for the admin's preview. */
export const AlertBody: React.FC<{ text: AlertText; lang: Lang }> = ({ text, lang }) => {
  const t = useTranslation().i18n.getFixedT(lang);
  return (
    <div lang={lang} className="space-y-3 text-sm text-primaryText break-words">
      <p className="whitespace-pre-line">{text.description}</p>
      {(['types', 'words', 'red_flags', 'actions'] as const).map(field => {
        const items = text[field];
        return items && items.length > 0 && (
          <div key={field}>
            <h5 className="font-bold mb-1">{t(`alerts.${field}`)}</h5>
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

const CitizenAlerts: React.FC = () => {
  const { t } = useTranslation();
  const lang = currentLang();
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
    } catch {
      setError(true);
    }
  }, [loadAlerts]);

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

  // Alerts are sent in the language of the app. Changing that later also changes the subscription (PUT /auth/me/language).
  const save = (address: string | null) => change(async () => {
    const saved = await apiRequest<Subscription>('/scam-alerts/subscription', {
      method: 'PUT', body: JSON.stringify({ language: lang, email: address?.trim() || null }),
    });
    setSub(saved);
    setEmail(saved.email ?? '');
  });

  const unsubscribe = () => change(async () => {
    setSub(await apiRequest<Subscription>('/scam-alerts/subscription', { method: 'DELETE' }));
    setEmail('');
  });

  const markRead = (id: string) => change(async () => {
    await apiRequest(`/notifications/${id}/read`, { method: 'PATCH' });
    window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED));
  });

  return (
    <div lang={lang} className="space-y-5">
      <Card className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex-1 min-w-[12rem]">
            <h3 className="text-base font-bold text-primaryText flex items-center gap-2"><Bell className="w-5 h-5 text-forestGreen shrink-0" /> {t('alerts.title')}</h3>
            <p className="text-sm text-secondaryText mt-1">{t('alerts.intro')}</p>
          </div>
        </div>

        {error && (
          <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg border p-3 text-sm bg-statusRedBg border-statusRedBorder text-statusRedText">
            <span>{t('alerts.error')}</span>
            {!sub && <Button size="sm" variant="outline" onClick={() => void load()}>{t('alerts.retry')}</Button>}
          </div>
        )}
        {!sub && !error && <p className="text-sm text-secondaryText">{t('alerts.loading')}</p>}

        {sub && (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <span role="status" className="text-sm font-semibold text-primaryText">{sub.subscribed ? t('alerts.on') : t('alerts.off')}</span>
              {sub.subscribed
                ? <Button size="sm" variant="outline" disabled={busy} onClick={() => void unsubscribe()}>{t('alerts.unsubscribe')}</Button>
                : <Button size="sm" disabled={busy} onClick={() => void save(null)}>{t('alerts.subscribe')}</Button>}
            </div>
            {sub.subscribed && sub.email_available && (
              <form className="space-y-1" onSubmit={e => { e.preventDefault(); void save(email); }}>
                <label htmlFor="alert-email" className="block text-sm font-semibold text-primaryText">{t('alerts.email')}</label>
                <div className="flex flex-wrap gap-2">
                  <input id="alert-email" type="email" maxLength={254} value={email} onChange={e => setEmail(e.target.value)} aria-describedby="alert-email-hint"
                    className="flex-1 min-w-[10rem] bg-inputBg border border-shieldBorder rounded-lg px-3 py-2 text-sm text-primaryText" />
                  <Button type="submit" size="sm" variant="secondary" disabled={busy || email.trim() === (sub.email ?? '')}>{t('alerts.saveEmail')}</Button>
                </div>
                <p id="alert-email-hint" className="text-xs text-secondaryText">{t('alerts.emailHint')}</p>
              </form>
            )}
            {!sub.email_available && <p className="text-xs text-secondaryText">{t('alerts.noEmail')}</p>}
          </>
        )}
      </Card>

      {sub && (
        <section className="space-y-3" aria-labelledby="received-alerts">
          <h3 id="received-alerts" className="text-base font-bold text-primaryText">{t('alerts.received')}</h3>
          {alerts.length === 0 && <p className="text-sm text-secondaryText">{sub.subscribed ? t('alerts.none') : t('alerts.noneOff')}</p>}
          {alerts.map(alert => (
            <Card key={alert.id} className={`space-y-3 ${alert.is_read ? '' : 'border-l-4 border-l-forestGreen'}`}>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={alert.kind === 'digest' ? 'cyan' : 'warning'}>{t(`alerts.${alert.kind}`)}</Badge>
                {!alert.is_read && <Badge variant="critical">{t('alerts.isNew')}</Badge>}
                <time dateTime={alert.received_at} className="text-xs text-secondaryText">{formatTime(alert.received_at, lang)}</time>
              </div>
              <h4 lang={textLang(alert, lang)} className="text-base font-bold text-primaryText break-words">{inLang(alert, lang).title}</h4>
              <AlertBody text={inLang(alert, lang)} lang={textLang(alert, lang)} />
              <ListenButton lang={textLang(alert, lang)} text={alertSpeech(inLang(alert, lang))} />
              {!alert.is_read && <Button size="sm" variant="outline" disabled={busy} onClick={() => void markRead(alert.id)}>{t('alerts.markRead')}</Button>}
            </Card>
          ))}
        </section>
      )}
    </div>
  );
};

/** The Scam Alerts tab: a subscription and an inbox for citizens, the editor and sending for admins. */
export const ScamAlerts: React.FC = () => {
  const { user } = useAuth();
  const { t } = useTranslation();

  if (user?.role === 'admin') return <ScamAlertAdmin />;
  if (user?.role === 'citizen') return <CitizenAlerts key={user.id} />;

  return (
    <Card className="space-y-3">
      <h3 className="text-base font-bold text-primaryText">{t('alerts.title')}</h3>
      <p className="text-sm text-secondaryText">{t('alerts.intro')}</p>
      <p className="text-sm text-primaryText">{user ? t('alerts.staff') : t('alerts.login')}</p>
      {!user && <Link to="/login" className="inline-block text-sm font-semibold text-forestGreen underline">{t('alerts.signIn')}</Link>}
    </Card>
  );
};
