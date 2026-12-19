import React, { useState } from 'react';
import { currentLang } from '../../i18n';
import { useTranslation } from 'react-i18next';
import { Bot, Send, Sparkles, ShieldCheck, Link2, ArrowRight, AlertCircle } from 'lucide-react';
import { Button } from '../ui/Button';
import { errorText } from '../../api/client';

interface AIAssistantWidgetProps {
  caseId: string;
  caseNumber?: string;
  onNavigateToTab?: (tabKey: string) => void;
}

interface Citation {
  type: string;
  label: string;
  ref: string;
  sha256?: string;
  filename?: string;
}

export const AIAssistantWidget: React.FC<AIAssistantWidgetProps> = ({
  caseId,
  caseNumber = 'Current Case',
  onNavigateToTab
}) => {
  const { t } = useTranslation();
  const [prompt, setPrompt] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [response, setResponse] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  const samplePrompts = [
    t('assist.whatDoWeKnowSoFar'),
    t('assist.whatInvestigativeGapsOrMissingLeads'),
    t('assist.areThereCrossCaseSyndicateLinks')
  ];

  const handleAsk = async (queryText?: string) => {
    const q = queryText || prompt;
    if (!q.trim()) return;

    setIsLoading(true);
    setError(null);

    try {
      const token = localStorage.getItem('threatshield_token') || localStorage.getItem('token');
      const res = await fetch(`/api/cases/${caseId}/ai-assistant`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Accept-Language': currentLang(), Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ prompt: q.trim() })
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: t('assist.failedToQueryAssistant') }));
        throw new Error(errorText(err.detail, t('assist.assistantRequestFailed')));
      }

      const data = await res.json();
      setResponse(data);
      if (!queryText) setPrompt('');
    } catch (err: any) {
      setError(err.message || t('assist.errorCommunicatingWithInvestigationAssistant'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="bg-cardBg border border-shieldBorder rounded-xl p-5 shadow-sm space-y-4">
      
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-shieldBorder">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-electricCyan/10 border border-electricCyan/20 flex items-center justify-center text-electricCyan">
            <Bot className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-primaryText flex items-center gap-2">
              {t('assist.contextAwareInvestigationAssistant')}
              <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full bg-secondaryBg text-secondaryText border border-shieldBorder">
                {caseNumber}
              </span>
            </h4>
            <p className="text-[11px] text-secondaryText">
              {t('assist.groundedInVerifiedDatabaseEvidenceCryptographic')}
            </p>
          </div>
        </div>
        {response && (
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-statusGreenBg border border-statusGreenBorder text-statusGreenText text-xs font-semibold">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{t('assist.evidenceCitations', { citations: response.evidence_citations_count ?? response.citations?.length ?? 0 })}</span>
          </div>
        )}
      </div>

      {/* Quick Prompts */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-semibold text-secondaryText flex items-center gap-1">
          <Sparkles className="w-3 h-3 text-electricCyan" />{' '}{t('assist.quickInquiries')}
        </span>
        {samplePrompts.map((p, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => handleAsk(p)}
            disabled={isLoading}
            className="text-[11px] px-2.5 py-1 rounded-full bg-secondaryBg/70 hover:bg-secondaryBg border border-shieldBorder text-primaryText transition text-left"
          >
            {p}
          </button>
        ))}
      </div>

      {/* Query Input */}
      <div className="flex items-center gap-2">
        <input
          type="text"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleAsk()}
          placeholder={t('assist.askAboutSeizedEvidenceMissingIndicators')}
          className="flex-1 px-3 py-2 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText focus:outline-none focus:border-electricCyan placeholder:text-secondaryText/60"
          disabled={isLoading}
        />
        <Button
          type="button"
          variant="primary"
          onClick={() => handleAsk()}
          disabled={isLoading || !prompt.trim()}
          className="px-4"
        >
          {isLoading ? (
            <span className="flex items-center gap-1.5 text-xs">
              <span className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              {t('assist.analyzing')}
            </span>
          ) : (
            <span className="flex items-center gap-1.5 text-xs">
              <Send className="w-3.5 h-3.5" />{' '}{t('assist.ask')}
            </span>
          )}
        </Button>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-statusRedBg border border-statusRedBorder text-xs text-shieldCritical flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Response Display */}
      {response && (
        <div className="mt-4 p-4 rounded-xl bg-secondaryBg/40 border border-shieldBorder space-y-3 animate-fade-in">
          
          <div className="prose prose-xs max-w-none text-xs text-primaryText leading-relaxed whitespace-pre-line font-sans">
            {response.response}
          </div>

          {/* Citations */}
          {response.citations && response.citations.length > 0 && (
            <div className="pt-3 border-t border-shieldBorder space-y-1.5">
              <span className="text-[11px] font-bold text-secondaryText flex items-center gap-1 uppercase tracking-wider">
                <Link2 className="w-3 h-3" />{' '}{t('assist.verifiableEvidenceCitations')}
              </span>
              <div className="flex flex-wrap gap-2">
                {response.citations.map((c: Citation, i: number) => (
                  <div
                    key={i}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-cardBg border border-shieldBorder text-[11px] font-mono text-primaryText shadow-xs"
                  >
                    <span className="font-semibold text-electricCyan">{c.ref}</span>
                    {c.filename && <span className="text-secondaryText">({c.filename})</span>}
                    {c.sha256 && (
                      <span className="text-[10px] text-secondaryText/70" title={c.sha256}>
                        [{c.sha256.substring(0, 10)}...]
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Suggested Next Actions */}
          {response.suggested_actions && response.suggested_actions.length > 0 && (
            <div className="pt-2 border-t border-shieldBorder flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold text-secondaryText">{t('assist.recommendedActions')}</span>
              {response.suggested_actions.map((act: string, i: number) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => {
                    if (act.toLowerCase().includes('steganography') && onNavigateToTab) {
                      onNavigateToTab('stego');
                    } else if (act.toLowerCase().includes('cross') && onNavigateToTab) {
                      onNavigateToTab('intelligence');
                    } else if (act.toLowerCase().includes('containment') && onNavigateToTab) {
                      onNavigateToTab('containment');
                    }
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-electricCyan hover:underline bg-electricCyan/5 px-2 py-0.5 rounded border border-electricCyan/20"
                >
                  <span>{act}</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              ))}
            </div>
          )}

          {/* Forensic Disclaimer */}
          {response.disclaimer && (
            <p className="text-[10px] text-secondaryText/80 italic pt-1">
              * {response.disclaimer}
            </p>
          )}
        </div>
      )}
    </div>
  );
};
