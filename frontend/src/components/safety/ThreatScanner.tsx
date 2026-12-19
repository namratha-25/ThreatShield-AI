import React, { useRef, useState } from 'react';
import { CheckCircle, Clock, FileSearch, HelpCircle, Link2, MessageSquare, ShieldAlert, TriangleAlert, Upload } from 'lucide-react';

import { API_BASE, apiRequest } from '../../api/client';
import samples from '../../data/threatScannerSamples.json';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';

interface Sample {
  id: string;
  label: string;
  lang: string;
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
  { id: 'message' as const, label: 'Message', icon: MessageSquare },
  { id: 'url' as const, label: 'Link', icon: Link2 },
  { id: 'file' as const, label: 'File', icon: FileSearch },
];

const VERDICTS = {
  dangerous: {
    title: 'Dangerous', icon: ShieldAlert, box: 'bg-statusRedBg border-statusRedBorder text-statusRedText',
    advice: 'Do not reply, open, pay or share any code. If you already lost money, call 1930.',
  },
  suspicious: {
    title: 'Suspicious', icon: TriangleAlert, box: 'bg-statusYellowBg border-statusYellowBorder text-statusYellowText',
    advice: 'Be careful. Check with the sender or the official website before you do anything.',
  },
  safe: {
    title: 'Looks safe', icon: CheckCircle, box: 'bg-statusGreenBg border-statusGreenBorder text-statusGreenText',
    advice: 'No strong warning signs were found. Still, never share an OTP or PIN.',
  },
  unknown: {
    title: 'Not known', icon: HelpCircle, box: 'bg-secondaryBg border-shieldBorderStrong text-primaryText',
    advice: 'We cannot say that this file is safe. Only open it if you trust the person who sent it.',
  },
};

const SOURCE_NAMES: Record<string, string> = {
  classifier: 'AI model', rule: 'Rule', threat_intel: 'Threat intel', info: 'Note',
};

function intelText(s: IntelSource): string {
  const f = s.findings;
  if (!f) return s.detail ?? '';
  if (f.listed !== null) return f.listed ? `Listed: ${f.label}` : 'Not on this list.';
  return `${f.malicious} of ${f.engines} security engines flag it.`;
}

function Result({ result }: { result: ScanResult }) {
  const v = VERDICTS[result.verdict];
  const intel = result.threat_intel;
  return (
    <div className="space-y-4">
      <div className={`rounded-xl border-2 p-5 ${v.box}`}>
        <div className="flex items-center gap-3">
          <v.icon className="w-10 h-10 shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <h3 className="text-2xl sm:text-3xl font-extrabold leading-tight">{v.title}</h3>
            <p className="text-sm font-medium">
              {result.confidence !== null && <>{Math.round(result.confidence * 100)}% confidence · </>}
              <Clock className="inline w-3.5 h-3.5 -mt-0.5" aria-hidden="true" /> Checked in {(result.time_ms / 1000).toFixed(2)} s
            </p>
          </div>
        </div>
        <p className="mt-3 text-sm">{v.advice}</p>
      </div>

      <Card>
        <h4 className="text-base font-bold text-textHeading mb-3">Why</h4>
        <ul className="space-y-3">
          {result.reasons.map((r, i) => (
            <li key={i} className="text-sm text-primaryText break-words">
              <span className="font-semibold">{SOURCE_NAMES[r.source] ?? r.source}: </span>{r.detail}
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
        <h4 className="text-base font-bold text-textHeading mb-1">Threat intelligence</h4>
        <p className="text-sm text-secondaryText">{intel.message}</p>
        {intel.sources.length > 0 && (
          <dl className="mt-3 divide-y divide-shieldBorder border-t border-shieldBorder">
            {intel.sources.map(s => (
              <div key={s.source} className="py-3">
                <dt className="text-sm font-semibold text-primaryText">{s.source}</dt>
                <dd className="text-sm text-primaryText break-words">
                  {intelText(s)}
                  {s.findings && s.findings.categories.length > 0 && <div>Categories: {s.findings.categories.join(', ')}</div>}
                  {s.findings?.first_seen && <div>First seen: {s.findings.first_seen}</div>}
                </dd>
              </div>
            ))}
          </dl>
        )}
        {intel.checked && (
          <p className="text-xs text-secondaryText break-all">
            {result.type === 'file' ? 'SHA-256' : 'Link'} checked: {intel.checked}
          </p>
        )}
      </Card>
    </div>
  );
}

export const ThreatScanner: React.FC = () => {
  const [tab, setTab] = useState<ScanType>('message');
  const [message, setMessage] = useState('');
  const [url, setUrl] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<ScanResult | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const latest = useRef(0); // a slow answer must not appear under another tab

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
      if (typeof value !== 'string' || !value.trim()) return setError('Please enter a message.');
      form.append('message', value);
    } else if (tab === 'url') {
      if (typeof value !== 'string' || !value.trim()) return setError('Please enter a link.');
      form.append('url', value);
    } else {
      if (!(value instanceof File)) return setError('Please choose a file.');
      if (value.size > MAX_FILE_BYTES) return setError('The file is too large. The maximum is 10 MB.');
      if (!value.size) return setError('The file is empty.');
      form.append('file', value);
    }
    if (isSample) form.append('sample', 'true'); // demo data is not counted in the weekly digest
    const id = latest.current;
    setBusy(true);
    try {
      const answer = await apiRequest<ScanResult>('/scan', { method: 'POST', body: form });
      if (id === latest.current) setResult(answer);
    } catch (err) {
      if (id === latest.current) setError(err instanceof Error ? err.message : 'The scan failed. Please try again.');
    } finally {
      if (id === latest.current) setBusy(false);
    }
  };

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
        if (!response.ok) throw new Error('The demo file could not be loaded.');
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
      if (id === latest.current) { setBusy(false); setError(err instanceof Error ? err.message : 'The demo file could not be loaded.'); }
    }
  };

  const field = 'w-full rounded-lg border border-shieldBorderStrong bg-inputBg text-primaryText p-3 text-base';

  return (
    <section className="threat-scanner max-w-3xl mx-auto space-y-5" aria-labelledby="scan-title">
      <div>
        <h2 id="scan-title" className="text-xl sm:text-2xl font-bold text-textHeading">Threat Scanner</h2>
        <p className="text-sm text-secondaryText">Check a message, a link or a file before you trust it.</p>
      </div>

      <Card>
        <div role="tablist" aria-label="What to scan" onKeyDown={onTabKey} className="grid grid-cols-3 gap-2 mb-4">
          {TABS.map(({ id, label, icon: Icon }) => (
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
              <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />{label}
            </button>
          ))}
        </div>

        <form id="scan-panel" role="tabpanel" aria-labelledby={`scan-tab-${tab}`} onSubmit={submit} noValidate className="space-y-3">
          {tab === 'message' && (
            <>
              <label htmlFor="scan-message" className="block text-sm font-semibold text-primaryText">Paste the SMS, WhatsApp message or email</label>
              <textarea id="scan-message" rows={5} maxLength={10000} value={message} onChange={e => setMessage(e.target.value)} className={field} />
              <p className="text-xs text-secondaryText">English, Telugu and mixed messages work. If it contains a link, only the link is looked up online.</p>
            </>
          )}
          {tab === 'url' && (
            <>
              <label htmlFor="scan-url" className="block text-sm font-semibold text-primaryText">Paste the link</label>
              <input id="scan-url" type="text" inputMode="url" autoCapitalize="off" autoCorrect="off" spellCheck={false} maxLength={2048}
                placeholder="https://www.example.com" value={url} onChange={e => setUrl(e.target.value)} className={field} />
              <p className="text-xs text-secondaryText">We never open the link. It is looked up on VirusTotal, so remove any private codes in it.</p>
            </>
          )}
          {tab === 'file' && (
            <>
              <label htmlFor="scan-file" className="block text-sm font-semibold text-primaryText">Choose a file (maximum 10 MB)</label>
              <div className="flex items-center gap-2">
                <Upload className="w-5 h-5 shrink-0 text-secondaryText" aria-hidden="true" />
                <input ref={fileInput} id="scan-file" type="file" onChange={e => { clear(); setFile(e.target.files?.[0] ?? null); }}
                  className="min-w-0 w-full text-sm text-primaryText file:mr-3 file:min-h-[44px] file:px-4 file:rounded-lg file:border file:border-shieldBorder file:bg-secondaryBg file:text-primaryText file:font-semibold" />
              </div>
              <p className="text-xs text-secondaryText">The file is not kept. Only its fingerprint (SHA-256) is compared with lists of known bad files.</p>
            </>
          )}
          <Button type="submit" size="lg" isLoading={busy} className="w-full min-h-[44px]">Scan</Button>
        </form>

        <div role="group" aria-labelledby="scan-samples" className="mt-4 pt-4 border-t border-shieldBorder">
          <p id="scan-samples" className="text-sm font-semibold text-primaryText mb-2">
            Try a sample <span className="font-normal text-secondaryText">(demo data, scanned at once)</span>
          </p>
          <div className="flex flex-wrap gap-2">
            {(samples[tab] as Sample[]).map(s => (
              <button
                key={s.id} type="button" lang={s.lang} disabled={busy} onClick={() => trySample(s)}
                className="min-h-[44px] px-3 rounded-lg border border-shieldBorderStrong bg-secondaryBg text-primaryText text-sm font-medium hover:bg-cardBgHover disabled:opacity-60"
              >
                {s.label}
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
