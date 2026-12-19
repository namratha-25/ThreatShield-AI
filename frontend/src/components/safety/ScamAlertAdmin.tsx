import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Send } from 'lucide-react';

import { apiRequest } from '../../api/client';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { AlertBody } from './ScamAlerts';
import { AlertContent, AlertText, formatTime, inLang } from './alertText';
import { LANGUAGES, Lang } from '../../i18n';

interface AdminAlert extends AlertContent {
  id: string;
  status: 'draft' | 'published' | 'sent';
  created_at: string;
  sent_at: string | null;
}

interface Delivery {
  id: string;
  sent_at: string;
  trigger: 'schedule' | 'manual';
  channel: 'in_app' | 'email';
  status: 'sent' | 'partial' | 'failed' | 'skipped';
  recipients: number;
  failed: number;
  alerts: number;
  digest: boolean;
  detail: string | null;
}

interface Overview {
  alerts: AdminAlert[];
  digest: AlertContent | null;
  subscribers: number;
  email_configured: boolean;
  next_run: string | null;
  deliveries: Delivery[];
}

type Draft = Record<Lang, { title: string; description: string; red_flags: string; actions: string }>;

const EMPTY: Draft = {
  en: { title: '', description: '', red_flags: '', actions: '' },
  te: { title: '', description: '', red_flags: '', actions: '' },
  hi: { title: '', description: '', red_flags: '', actions: '' },
};
const LANGS: [Lang, string][] = [['en', 'English'], ['te', 'Telugu'], ['hi', 'Hindi']];
const INPUT = 'w-full bg-inputBg border border-shieldBorder rounded-lg px-3 py-2 text-sm text-primaryText';
const lines = (text: string) => text.split('\n').map(line => line.trim()).filter(Boolean);

const toDraft = (alert: AdminAlert): Draft => {
  const one = (text: AlertText) => ({
    title: text.title, description: text.description,
    red_flags: (text.red_flags ?? []).join('\n'), actions: text.actions.join('\n'),
  });
  return { en: one(alert.en), te: one(alert.te), hi: alert.hi ? one(alert.hi) : EMPTY.hi };
};

/** Hindi may be left out. Subscribers who read Hindi then get the English text. */
const withoutHindi = (draft: Draft) => Object.values(draft.hi).every(text => !text.trim());

const LangButtons: React.FC<{ lang: Lang; onPick: (lang: Lang) => void }> = ({ lang, onPick }) => (
  <div role="group" aria-label="Preview language" className="flex flex-wrap gap-1">
    {LANGUAGES.map(({ id, name }) => (
      <Button key={id} type="button" lang={id} size="sm" variant={lang === id ? 'primary' : 'outline'} aria-pressed={lang === id}
        onClick={() => onPick(id)}>{name}</Button>
    ))}
  </div>
);

/** What the server would refuse, or null. */
function problem(draft: Draft): string | null {
  for (const [lang, name] of LANGS) {
    if (lang === 'hi' && withoutHindi(draft)) continue;
    const { title, description, red_flags, actions } = draft[lang];
    if (title.trim().length < 3) return `${name}: the title is too short.`;
    if (description.trim().length < 10) return `${name}: the description is too short.`;
    for (const [label, text] of [['warning signs', red_flags], ['what to do', actions]]) {
      const items = lines(text);
      if (items.length < 1 || items.length > 8) return `${name}: write 1 to 8 lines under "${label}".`;
      if (items.some(item => item.length > 200)) return `${name}: each line under "${label}" can have 200 characters at most.`;
    }
  }
  return null;
}

export const ScamAlertAdmin: React.FC = () => {
  const [data, setData] = useState<Overview | null>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [editing, setEditing] = useState<string | null>(null);
  const [previewLang, setPreviewLang] = useState<Lang>('en');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ bad: boolean; text: string } | null>(null);
  const formTitle = useRef<HTMLHeadingElement>(null);

  const load = useCallback(async () => setData(await apiRequest<Overview>('/scam-alerts/admin')), []);

  const run = useCallback(async (action: () => Promise<string | null>) => {
    setBusy(true);
    setNotice(null);
    try {
      const text = await action();
      if (text) setNotice({ bad: false, text });
    } catch (err) {
      setNotice({ bad: true, text: err instanceof Error ? err.message : 'Something went wrong.' });
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => { void run(async () => { await load(); return null; }); }, [load, run]);

  const closeForm = () => { setDraft(EMPTY); setEditing(null); };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const wrong = problem(draft);
    if (wrong) return setNotice({ bad: true, text: wrong });
    void run(async () => {
      const one = (lang: Lang) => ({ ...draft[lang], red_flags: lines(draft[lang].red_flags), actions: lines(draft[lang].actions) });
      await apiRequest(`/scam-alerts/admin${editing ? `/${editing}` : ''}`, {
        method: editing ? 'PUT' : 'POST', body: JSON.stringify({ en: one('en'), te: one('te'), hi: withoutHindi(draft) ? null : one('hi') }),
      });
      closeForm();
      await load();
      return editing ? 'The alert was saved.' : 'The draft was saved. Publish it to include it in the next send.';
    });
  };

  const publish = (id: string) => run(async () => {
    await apiRequest(`/scam-alerts/admin/${id}/publish`, { method: 'POST' });
    await load();
    return 'The alert is published. It goes out with the next send.';
  });

  const send = () => {
    if (!window.confirm(`Send this week's alerts to ${data?.subscribers ?? 0} subscriber(s) now?`)) return;
    void run(async () => {
      const { deliveries } = await apiRequest<{ deliveries: Delivery[] }>('/scam-alerts/admin/send', { method: 'POST' });
      await load();
      const inApp = deliveries.find(d => d.channel === 'in_app');
      const email = deliveries.find(d => d.channel === 'email');
      if (!inApp || inApp.status !== 'sent') return `Nothing was sent. ${inApp?.detail ?? ''}`;
      return `Sent in the app to ${inApp.recipients} subscriber(s). Email: ${email?.status}${email?.detail ? ` (${email.detail})` : `, ${email?.recipients} accepted`}.`;
    });
  };

  const field = (lang: Lang, name: keyof Draft['en'], label: string, rows = 0) => {
    const props = {
      id: `alert-${lang}-${name}`, lang, className: INPUT, value: draft[lang][name], required: lang !== 'hi',
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        setDraft({ ...draft, [lang]: { ...draft[lang], [name]: e.target.value } }),
    };
    return (
      <div>
        <label htmlFor={props.id} className="block text-xs font-semibold text-secondaryText mb-1">{label}</label>
        {rows ? <textarea {...props} rows={rows} maxLength={name === 'description' ? 2000 : undefined} /> : <input {...props} maxLength={120} />}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <Card className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex-1 min-w-[12rem]">
            <h3 className="text-base font-bold text-primaryText">Weekly Scam Alerts (admin)</h3>
            {data && (
              <p className="text-sm text-secondaryText mt-1">
                {data.subscribers} subscriber(s). {data.next_run ? `Next automatic send: ${formatTime(data.next_run)} IST.` : 'The weekly job is not running.'}{' '}
                {data.email_configured ? 'Email is on.' : 'Email is off (no SMTP settings), so alerts are sent in the app only.'}
              </p>
            )}
          </div>
          <Button disabled={busy || !data} onClick={send}><Send className="w-4 h-4 mr-2" /> Send this week's alerts now</Button>
        </div>
        <div aria-live="polite">
          {notice && (
            <p className={`rounded-lg border p-3 text-sm ${notice.bad ? 'bg-statusRedBg border-statusRedBorder text-statusRedText' : 'bg-statusGreenBg border-statusGreenBorder text-statusGreenText'}`}>{notice.text}</p>
          )}
        </div>
      </Card>

      {data && (
        <Card className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-base font-bold text-primaryText">This week's digest (automatic)</h3>
            <LangButtons lang={previewLang} onPick={setPreviewLang} />
          </div>
          {data.digest ? (
            <>
              <h4 lang={previewLang} className="text-sm font-bold text-primaryText">{inLang(data.digest, previewLang).title}</h4>
              <AlertBody text={inLang(data.digest, previewLang)} lang={previewLang} />
            </>
          ) : <p className="text-sm text-secondaryText">No risky scans or complaints in the last 7 days, so there is no digest.</p>}
          <p className="text-xs text-secondaryText">Counted from Threat Scanner results and citizen complaints of the last 7 days. Built-in demo samples and [DEMO DATA] complaints are left out.</p>
        </Card>
      )}

      <Card>
        <form onSubmit={submit} className="space-y-4">
          <h3 ref={formTitle} tabIndex={-1} className="text-base font-bold text-primaryText">{editing ? 'Edit alert' : 'New alert'}</h3>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {LANGS.map(([lang, name]) => (
              <fieldset key={lang} className="space-y-3 min-w-0">
                <legend className="text-sm font-bold text-primaryText mb-2">{name}{lang === 'hi' && ' (optional)'}</legend>
                {field(lang, 'title', 'Title')}
                {field(lang, 'description', 'Description', 4)}
                {field(lang, 'red_flags', 'Warning signs (one per line)', 3)}
                {field(lang, 'actions', 'What to do (one per line)', 3)}
              </fieldset>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="sm" disabled={busy}>{editing ? 'Save changes' : 'Save draft'}</Button>
            {editing && <Button type="button" size="sm" variant="outline" onClick={closeForm}>Cancel</Button>}
          </div>
        </form>
      </Card>

      {data && (
        <Card className="space-y-3">
          <h3 className="text-base font-bold text-primaryText">Alerts</h3>
          {data.alerts.length === 0 && <p className="text-sm text-secondaryText">No alerts written yet.</p>}
          <ul className="divide-y divide-shieldBorder">
            {data.alerts.map(alert => (
              <li key={alert.id} className="py-3 flex flex-wrap items-center gap-3">
                <div className="flex-1 min-w-[10rem]">
                  <p className="text-sm font-semibold text-primaryText break-words">{alert.en.title}</p>
                  <p lang="te" className="text-sm text-secondaryText break-words">{alert.te.title}</p>
                </div>
                <Badge variant={alert.status === 'draft' ? 'neutral' : alert.status === 'published' ? 'warning' : 'success'}>{alert.status}</Badge>
                {alert.sent_at && <span className="text-xs text-secondaryText">{formatTime(alert.sent_at)}</span>}
                {alert.status !== 'sent' && (
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => { setEditing(alert.id); setDraft(toDraft(alert)); setNotice(null); formTitle.current?.focus(); }}>Edit</Button>
                )}
                {alert.status === 'draft' && <Button size="sm" disabled={busy} onClick={() => void publish(alert.id)}>Publish</Button>}
              </li>
            ))}
          </ul>
        </Card>
      )}

      {data && (
        <Card className="space-y-3">
          <h3 className="text-base font-bold text-primaryText">Delivery log</h3>
          {data.deliveries.length === 0 ? <p className="text-sm text-secondaryText">Nothing was sent yet.</p> : (
            <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Delivery log">
              <table className="w-full text-left text-sm text-primaryText">
                <thead><tr className="border-b border-shieldBorder text-secondaryText">
                  {['When (IST)', 'Started by', 'Channel', 'Status', 'Subscribers', 'Content'].map(h => <th key={h} scope="col" className="py-2 pr-4 whitespace-nowrap">{h}</th>)}
                </tr></thead>
                <tbody>
                  {data.deliveries.map(d => (
                    <tr key={d.id} className="border-b border-shieldBorder/50 align-top">
                      <td className="py-2 pr-4 whitespace-nowrap">{formatTime(d.sent_at)}</td>
                      <td className="py-2 pr-4">{d.trigger === 'schedule' ? 'Weekly job' : 'Admin'}</td>
                      <td className="py-2 pr-4">{d.channel === 'in_app' ? 'In-app' : 'Email'}</td>
                      <td className="py-2 pr-4">{d.status}{d.detail && `: ${d.detail}`}</td>
                      <td className="py-2 pr-4">{d.recipients}{d.failed > 0 && ` (${d.failed} failed)`}</td>
                      <td className="py-2 pr-4 whitespace-nowrap">{d.digest ? 'Digest + ' : ''}{d.alerts} alert(s)</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
    </div>
  );
};
