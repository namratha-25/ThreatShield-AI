import React, { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { CheckCircle, Clock, FileSearch, HelpCircle, Link2, MessageSquare, ShieldAlert, TriangleAlert, Upload } from 'lucide-react';

import { API_BASE, apiRequest } from '../../api/client';
import samples from '../../data/threatScannerSamples.json';
import { ListenButton } from '../../voice/speech';
import { useLanguageChange } from '../../i18n';
import { FilePicker } from '../ui/FilePicker';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';

interface Sample {
  id: string;  // its name is scanner.samples.<id>
  text?: string;
  name?: string;
  source?: string;  // a file the server provides
}

type ScanType = 'message' | 'url' | 'file';
type Verdict = 'dangerous' | 'suspicious' | 'safe' | 'unknown';

interface IntelSource {
  source: string;
  status: 'ok' | 'not_found' | 'unavailable';
  detail: string | null;
  cached: boolean;
  findings: {
    listed: boolean | null;
    label: string | null;
    malicious: number | null;
    engines: number | null;
    categories: string[];
    first_seen: string | null;
  } | null;
}

interface ScanResult {
  type: ScanType;
  verdict: Verdict;
  confidence: number | null;
  reasons: { source: string; detail: string; terms: string[] }[];
  threat_intel: {
    status: 'available' | 'unavailable' | 'not_applicable';
    message: string;
    checked: string | null;
    sources: IntelSource[];
  };
  time_ms: number;
  sha256: string | null;
  file_name: string | null;
}

const MAX_FILE_BYTES = 10 * 1024 * 1024;

const TABS = [
  { id: 'message' as const, icon: MessageSquare },
  { id: 'url' as const, icon: Link2 },
  { id: 'file' as const, icon: FileSearch },
];

const VERDICTS = {
  dangerous: {
    icon: ShieldAlert, box: 'bg-statusRedBg border-statusRedBorder text-statusRedText',
  },
  suspicious: {
    icon: TriangleAlert, box: 'bg-statusYellowBg border-statusYellowBorder text-statusYellowText',
  },
  safe: {
    icon: CheckCircle, box: 'bg-statusGreenBg border-statusGreenBorder text-statusGreenText',
  },
  unknown: {
    icon: HelpCircle, box: 'bg-secondaryBg border-shieldBorderStrong text-primaryText',
  },
};

function intelText(s: IntelSource, t: TFunction): string {
  const f = s.findings;
  if (!f) return s.detail ?? '';
  if (f.listed !== null) return f.listed ? t('scanner.listed', { label: f.label }) : t('scanner.notOnThisList');
  return t('scanner.enginesFlagIt', { malicious: f.malicious, engines: f.engines });
}

function Result({ result }: { result: ScanResult }) {
  const { t } = useTranslation();
  const v = VERDICTS[result.verdict];
  const intel = result.threat_intel;
  const spoken = [
    t(`scanner.verdicts.${result.verdict}`),
    t(`scanner.advice.${result.verdict}`),
    ...result.reasons.slice(0, 3).map(r => r.detail),
  ].join('. ');
  return (
    <div className="space-y-4">
      <div className={`rounded-xl border-2 p-5 ${v.box}`}>
        <div className="flex items-center gap-3">
          <v.icon className="w-10 h-10 shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <h3 className="text-2xl sm:text-3xl font-extrabold leading-tight">{t(`scanner.verdicts.${result.verdict}`)}</h3>
            <p className="text-sm font-medium">
              {result.confidence !== null && <>{t('scanner.confidence', { percent: Math.round(result.confidence * 100) })} · </>}
              <Clock className="inline w-3.5 h-3.5 -mt-0.5" aria-hidden="true" /> {t('scanner.checkedIn', { seconds: (result.time_ms / 1000).toFixed(2) })}
            </p>
          </div>
        </div>
        <p className="mt-3 text-sm">{t(`scanner.advice.${result.verdict}`)}</p>
        <div className="mt-3"><ListenButton auto text={spoken} /></div>
      </div>

      <Card>
        <h4 className="text-base font-bold text-textHeading mb-3">{t('scanner.why')}</h4>
        <ul className="space-y-3">
          {result.reasons.map((r, i) => (
            <li key={i} className="text-sm text-primaryText break-words">
              <span className="font-semibold">{t(`scanner.sources.${r.source}`, { defaultValue: r.source })}: </span>{r.detail}
              {r.terms.length > 0 && (
                <span className="mt-1.5 flex flex-wrap gap-1.5">
                  {r.terms.map((term, j) => (
                    <span key={j} className="px-2 py-0.5 rounded-md border border-shieldBorder bg-secondaryBg text-xs break-all">{term}</span>
                  ))}
                </span>
              )}
            </li>
          ))}
        </ul>
      </Card>

      <Card>
        <h4 className="text-base font-bold text-textHeading mb-1">{t('scanner.threatIntelligence')}</h4>
        <p className="text-sm text-secondaryText">{intel.message}</p>
        {intel.sources.length > 0 && (
          <dl className="mt-3 divide-y divide-shieldBorder border-t border-shieldBorder">
            {intel.sources.map(s => (
              <div key={s.source} className="py-3">
                <dt className="text-sm font-semibold text-primaryText">{s.source}</dt>
                <dd className="text-sm text-primaryText break-words">
                  {intelText(s, t)}
                  {s.findings && s.findings.categories.length > 0 && <div>{t('scanner.categories', { categories: s.findings.categories.join(', ') })}</div>}
                  {s.findings?.first_seen && <div>{t('scanner.firstSeen', { first_seen: s.findings.first_seen })}</div>}
                </dd>
              </div>
            ))}
          </dl>
        )}
        {intel.checked && (
          <p className="text-xs text-secondaryText break-all">
            {result.type === 'file' ? t('scanner.hashChecked', { hash: intel.checked }) : t('scanner.linkChecked', { link: intel.checked })}
          </p>
        )}
      </Card>
    </div>
  );
}

export const ThreatScanner: React.FC = () => {
  const { t } = useTranslation();
  const [tab, setTab] = useState<ScanType>('message');
  const [message, setMessage] = useState('');
  const [url, setUrl] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<ScanResult | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const latest = useRef(0); // a slow answer must not appear under another tab

  const lastScan = useRef<string | File | null>(null);

  const clear = () => { latest.current += 1; setBusy(false); setError(''); setResult(null); };
  const open = (id: ScanType) => { if (id !== tab) { clear(); setTab(id); } };

  const onTabKey = (e: React.KeyboardEvent) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = TABS[(TABS.findIndex(x => x.id === tab) + step + TABS.length) % TABS.length].id;
    open(next);
    document.getElementById(`scan-tab-${next}`)?.focus();
  };

  const scan = async (value: string | File | null, isSample = false) => {
    clear();
    const form = new FormData();
    if (tab === 'message') {
      if (typeof value !== 'string' || !value.trim()) return setError(t('scanner.pleaseEnterAMessage'));
      form.append('message', value);
    } else if (tab === 'url') {
      if (typeof value !== 'string' || !value.trim()) return setError(t('scanner.pleaseEnterALink'));
      form.append('url', value);
    } else {
      if (!(value instanceof File)) return setError(t('scanner.pleaseChooseAFile'));
      if (value.size > MAX_FILE_BYTES) return setError(t('scanner.theFileIsTooLargeThe'));
      if (!value.size) return setError(t('scanner.theFileIsEmpty'));
      form.append('file', value);
    }
    if (isSample) form.append('sample', 'true'); // demo data is not counted in the weekly digest
    lastScan.current = value;
    const id = latest.current;
    setBusy(true);
    try {
      const answer = await apiRequest<ScanResult>('/scan', { method: 'POST', body: form });
      if (id === latest.current) setResult(answer);
    } catch (err) {
      if (id === latest.current) setError(err instanceof Error ? err.message : t('scanner.theScanFailedPleaseTryAgain'));
    } finally {
      if (id === latest.current) setBusy(false);
    }
  };

  // The reasons come from the server, so ask for them again in the new language. Not counted as another scan.
  useLanguageChange(() => { if (result) scan(lastScan.current, true); else setError(''); });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    scan(tab === 'message' ? message : tab === 'url' ? url : file);
  };

  // Fills the input and scans at once
  const trySample = async (sample: Sample) => {
    if (tab !== 'file') {
      const text = sample.text ?? '';
      (tab === 'message' ? setMessage : setUrl)(text);
      return scan(text, true);
    }
    clear();
    const id = latest.current;
    setBusy(true);
    try {
      let content: BlobPart = sample.text ?? '';
      if (sample.source) {
        const response = await fetch(`${API_BASE}${sample.source}`);
        if (!response.ok) throw new Error(t('scanner.theDemoFileCouldNotBe'));
        content = await response.blob();
      }
      if (id !== latest.current) return;
      const picked = new File([content], sample.name ?? 'sample.txt', { type: 'text/plain' });
      const transfer = new DataTransfer();
      transfer.items.add(picked);
      if (fileInput.current) fileInput.current.files = transfer.files;
      setFile(picked);
      await scan(picked, true);
    } catch (err) {
      if (id === latest.current) { setBusy(false); setError(err instanceof Error ? err.message : t('scanner.theDemoFileCouldNotBe')); }
    }
  };

  const field = 'w-full rounded-lg border border-shieldBorderStrong bg-inputBg text-primaryText p-3 text-base';

  return (
    <section className="threat-scanner max-w-3xl mx-auto space-y-5" aria-labelledby="scan-title">
      <div>
        <h2 id="scan-title" className="text-xl sm:text-2xl font-bold text-textHeading">{t('scanner.threatScanner')}</h2>
        <p className="text-sm text-secondaryText">{t('scanner.checkAMessageALinkOr')}</p>
      </div>

      <Card>
        <div role="tablist" aria-label={t('scanner.whatToScan')} onKeyDown={onTabKey} className="grid grid-cols-3 gap-2 mb-4">
          {TABS.map(({ id, icon: Icon }) => (
            <button
              key={id} id={`scan-tab-${id}`} type="button" role="tab"
              aria-selected={tab === id} aria-controls="scan-panel" tabIndex={tab === id ? 0 : -1}
              onClick={() => open(id)}
              className={`flex items-center justify-center gap-2 min-h-[44px] rounded-lg border text-sm font-semibold transition-colors ${
                tab === id
                  ? 'bg-[#344C38] dark:bg-[#415746] text-white border-transparent'
                  : 'bg-secondaryBg text-primaryText border-shieldBorder hover:bg-cardBgHover'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />{t(`scanner.tabs.${id}`)}
            </button>
          ))}
        </div>

        <form id="scan-panel" role="tabpanel" aria-labelledby={`scan-tab-${tab}`} onSubmit={submit} noValidate className="space-y-3">
          {tab === 'message' && (
            <>
              <label htmlFor="scan-message" className="block text-sm font-semibold text-primaryText">{t('scanner.pasteTheSmsWhatsappMessageOr')}</label>
              <textarea id="scan-message" rows={5} maxLength={10000} value={message} onChange={e => setMessage(e.target.value)} className={field} />
              <p className="text-xs text-secondaryText">{t('scanner.englishTeluguAndMixedMessagesWork')}</p>
            </>
          )}
          {tab === 'url' && (
            <>
              <label htmlFor="scan-url" className="block text-sm font-semibold text-primaryText">{t('scanner.pasteTheLink')}</label>
              <input id="scan-url" type="text" inputMode="url" autoCapitalize="off" autoCorrect="off" spellCheck={false} maxLength={2048}
                placeholder="https://www.example.com" value={url} onChange={e => setUrl(e.target.value)} className={field} />
              <p className="text-xs text-secondaryText">{t('scanner.weNeverOpenTheLinkIt')}</p>
            </>
          )}
          {tab === 'file' && (
            <>
              <label htmlFor="scan-file" className="block text-sm font-semibold text-primaryText">{t('scanner.chooseAFileMaximum10Mb')}</label>
              <div className="flex items-center gap-2">
                <Upload className="w-5 h-5 shrink-0 text-secondaryText" aria-hidden="true" />
                <FilePicker ref={fileInput} id="scan-file" file={file} onChange={e => { clear(); setFile(e.target.files?.[0] ?? null); }} />
              </div>
              <p className="text-xs text-secondaryText">{t('scanner.theFileIsNotKeptOnly')}</p>
            </>
          )}
          <Button type="submit" size="lg" isLoading={busy} className="w-full min-h-[44px]">{t('scanner.scan')}</Button>
        </form>

        <div role="group" aria-labelledby="scan-samples" className="mt-4 pt-4 border-t border-shieldBorder">
          <p id="scan-samples" className="text-sm font-semibold text-primaryText mb-2">
            {t('scanner.trySample')} <span className="font-normal text-secondaryText">{t('scanner.sampleNote')}</span>
          </p>
          <div className="flex flex-wrap gap-2">
            {(samples[tab] as Sample[]).map(s => (
              <button
                key={s.id} type="button" disabled={busy} onClick={() => trySample(s)}
                className="min-h-[44px] px-3 rounded-lg border border-shieldBorderStrong bg-secondaryBg text-primaryText text-sm font-medium hover:bg-cardBgHover disabled:opacity-60"
              >
                {t(`scanner.samples.${s.id}`)}
              </button>
            ))}
          </div>
        </div>
      </Card>

      {error && <p role="alert" className="rounded-lg border border-statusRedBorder bg-statusRedBg text-statusRedText p-3 text-sm">{error}</p>}
      <div aria-live="polite">{result && <Result result={result} />}</div>
    </section>
  );
};
