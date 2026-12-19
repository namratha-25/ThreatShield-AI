import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { 
  Sparkles, 
  ShieldCheck, 
  AlertTriangle, 
  FileSearch, 
  CheckCircle2, 
  ArrowRight, 
  Send, 
  Lightbulb,
  Shield,
  Layers
} from 'lucide-react';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { errorText } from '../../api/client';
import { useLabel, currentLang } from '../../i18n';

interface CaseAIDocumentAnalysisProps {
  caseId: string;
  caseNumber: string;
}

export const CaseAIDocumentAnalysis: React.FC<CaseAIDocumentAnalysisProps> = ({ caseId, caseNumber }) => {
  const label = useLabel();
  const { t } = useTranslation();
  const [analysis, setAnalysis] = useState<any | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Contextual Assistant Chat
  const [prompt, setPrompt] = useState('');
  const [chatHistory, setChatHistory] = useState<Array<{ sender: 'user' | 'assistant'; text: string; citations?: string[]; confidence?: string }>>([]);
  const [isChatting, setIsChatting] = useState<boolean>(false);

  const runDocumentAnalysis = async () => {
    setIsAnalyzing(true);
    setError(null);
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('threatshield_token');
      const res = await fetch(`/api/cases/${caseId}/ai-assistant/analyze-documents`, {
        method: 'POST',
        headers: { ...(token ? { 'Accept-Language': currentLang(), Authorization: `Bearer ${token}` } : {}) }
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({ detail: t('docai.failedToAnalyzeDocuments') }));
        throw new Error(errorText(errData.detail, t('docai.analysisFailed')));
      }
      const data = await res.json();
      setAnalysis(data);
    } catch (err: any) {
      setError(err.message || t('docai.errorExecutingAiDocumentAnalysis'));
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleSendPrompt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) return;

    const userPrompt = prompt.trim();
    setChatHistory(prev => [...prev, { sender: 'user', text: userPrompt }]);
    setPrompt('');
    setIsChatting(true);

    try {
      const token = localStorage.getItem('token') || localStorage.getItem('threatshield_token');
      const res = await fetch(`/api/cases/${caseId}/ai-assistant`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Accept-Language': currentLang(), Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ prompt: userPrompt })
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({ detail: t('docai.aiAssistantQueryFailed') }));
        throw new Error(errorText(errData.detail, t('docai.queryFailed')));
      }

      const data = await res.json();
      const citeCount = Array.isArray(data.citations) ? data.citations.length : (data.evidence_citations_count ?? 0);
      setChatHistory(prev => [
        ...prev,
        {
          sender: 'assistant',
          text: data.response || data.answer || t('docai.analysisComplete'),
          citations: data.citations || [],
          confidence: t('docai.verifiedEvidenceCitations', { citeCount })
        }
      ]);
    } catch (err: any) {
      setChatHistory(prev => [
        ...prev,
        {
          sender: 'assistant',
          text: t('docai.error', { message: err.message || 'Failed to process AI query.' })
        }
      ]);
    } finally {
      setIsChatting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Trigger & Overview Banner */}
      <div className="p-6 rounded-2xl bg-cardBg border border-shieldBorder shadow-card">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-electricCyan" />
              <h3 className="text-base font-bold text-primaryText uppercase tracking-wider">
                {t('docai.multiDocumentAiForensicAnalysis', { caseNumber })}
              </h3>
            </div>
            <p className="text-xs text-secondaryText leading-relaxed">
              {t('docai.scansAllUploadedTransactionScreenshotsBank')}
            </p>
          </div>

          <Button
            variant="primary"
            onClick={runDocumentAnalysis}
            isLoading={isAnalyzing}
            className="text-xs font-semibold py-2.5 px-4 shrink-0 flex items-center gap-2"
          >
            <Layers className="w-4 h-4" />{' '}{t('docai.runDeepForensicScan')}
          </Button>
        </div>

        {error && (
          <div className="mt-4 p-3 rounded-lg bg-statusRedBg border border-statusRedBorder text-xs text-statusRedText flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* Analysis Results View */}
      {analysis && (
        <div className="space-y-6 animate-in fade-in duration-200">
          {/* Executive Summary */}
          <div className="p-5 rounded-2xl bg-secondaryBg/40 border border-shieldBorder">
            <h4 className="text-xs font-bold uppercase tracking-wider text-primaryText mb-2 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />{' '}{t('docai.executiveAnalysisSynthesis')}
            </h4>
            <p className="text-xs text-secondaryText leading-relaxed mb-3">
              {analysis.summary}
            </p>
            <div className="flex flex-wrap gap-2 text-[11px] font-mono">
              <Badge variant="cyan">{t('docai.documents', { total_documents_analyzed: analysis.total_documents_analyzed })}</Badge>
              <Badge variant="violet">{t('docai.analyst', { analyst: analysis.analyst })}</Badge>
              <Badge variant="success">{t('docai.engine', { engine: analysis.ethical_safeguards?.engine || 'Heuristic v2.4' })}</Badge>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Extracted Indicators */}
            <div className="p-5 rounded-2xl bg-cardBg border border-shieldBorder shadow-card space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-primaryText flex items-center gap-2">
                <FileSearch className="w-4 h-4 text-electricCyan" />
                {t('docai.extractedEvidentiaryIndicators', { extracted_indicators: analysis.extracted_indicators?.length || 0 })}
              </h4>
              <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                {analysis.extracted_indicators?.map((item: any, i: number) => (
                  <div key={i} className="p-3 rounded-xl bg-secondaryBg/40 border border-shieldBorder/60 space-y-1 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-primaryText capitalize text-[11px]">
                        {label(item.type)}
                      </span>
                      <span className="text-[10px] text-emerald-500 font-mono font-bold">
                        {label(item.status) || t('docai.indexed')}
                      </span>
                    </div>
                    <p className="text-[11px] text-secondaryText font-mono truncate">{item.file}</p>
                    <p className="text-[11px] text-primaryText">{item.observation}</p>
                    {item.extracted_vpa && (
                      <div className="text-[10px] text-electricCyan font-mono">
                        {t('docai.vpa')}{' '}<span className="font-bold">{item.extracted_vpa}</span>
                      </div>
                    )}
                    {item.extracted_utr && (
                      <div className="text-[10px] text-statusYellowText font-mono">
                        {t('docai.utr')}{' '}<span className="font-bold">{item.extracted_utr}</span> ({item.extracted_amount})
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Missing Evidence Checklist */}
            <div className="p-5 rounded-2xl bg-cardBg border border-shieldBorder shadow-card space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-statusYellowText flex items-center gap-2">
                <AlertTriangle className="w-4 h-4" />
                {t('docai.missingCriticalEvidenceChecklist', { missing_evidence: analysis.missing_evidence?.length || 0 })}
              </h4>
              <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                {analysis.missing_evidence?.map((item: any, i: number) => (
                  <div key={i} className="p-3 rounded-xl bg-statusYellowBg border border-statusYellowBorder space-y-1 text-xs">
                    <div className="font-semibold text-statusYellowText text-xs">{item.item}</div>
                    <p className="text-[11px] text-secondaryText leading-relaxed">{item.reason}</p>
                    <div className="pt-1 text-[10px] font-semibold text-primaryText flex items-center gap-1">
                      <ArrowRight className="w-3 h-3 text-statusYellowText" />{' '}{t('docai.action', { action: item.action })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Actionable Leads & Recommended Steps */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-5 rounded-2xl bg-cardBg border border-shieldBorder shadow-card space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-primaryText flex items-center gap-2">
                <Lightbulb className="w-4 h-4 text-electricCyan" />
                {t('docai.suggestedInvestigativeLeads')}
              </h4>
              <ul className="space-y-2 text-xs">
                {analysis.suggested_leads?.map((lead: string, i: number) => (
                  <li key={i} className="p-2.5 rounded-lg bg-secondaryBg/40 border border-shieldBorder/60 flex items-start gap-2 text-secondaryText">
                    <span className="font-mono text-electricCyan font-bold shrink-0">{i + 1}.</span>
                    <span>{lead}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="p-5 rounded-2xl bg-cardBg border border-shieldBorder shadow-card space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-primaryText flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                {t('docai.recommendedNextSteps')}
              </h4>
              <ul className="space-y-2 text-xs">
                {analysis.recommended_steps?.map((step: string, i: number) => (
                  <li key={i} className="p-2.5 rounded-lg bg-secondaryBg/40 border border-shieldBorder/60 flex items-start gap-2 text-secondaryText">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    <span>{step}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Ethical AI Guardrails Disclaimer */}
          <div className="p-4 rounded-xl bg-secondaryBg border border-shieldBorder text-xs text-secondaryText leading-relaxed flex items-start gap-3">
            <Shield className="w-5 h-5 text-electricCyan shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold text-primaryText block mb-0.5">{t('docai.ethicalAiSafeguardsActive')}</span>
              {analysis.ethical_safeguards?.disclaimer || t('docai.assistiveAnalysisOnlyGuiltAttributionBy')}
            </div>
          </div>
        </div>
      )}

      {/* Contextual Investigative Assistant Interactive Chat */}
      <div className="p-5 rounded-2xl bg-cardBg border border-shieldBorder shadow-card space-y-4">
        <div className="flex items-center gap-2 pb-3 border-b border-shieldBorder">
          <Sparkles className="w-5 h-5 text-electricCyan" />
          <div>
            <h3 className="text-sm font-bold text-primaryText uppercase tracking-wider">
              {t('docai.contextualAiInvestigativeAssistant')}
            </h3>
            <p className="text-[11px] text-secondaryText">
              {t('docai.askCaseSpecificQuestionsCitingUploaded')}
            </p>
          </div>
        </div>

        {/* Chat Thread */}
        <div className="h-64 overflow-y-auto space-y-3 p-3 rounded-xl bg-secondaryBg/40 border border-shieldBorder/60">
          {chatHistory.length === 0 ? (
            <div className="py-16 text-center text-secondaryText text-xs">
              <Sparkles className="w-8 h-8 mx-auto mb-2 opacity-30 text-electricCyan" />
              <p className="font-semibold text-primaryText mb-1">{t('docai.interactiveCaseAssistantReady')}</p>
              <p className="text-secondaryText">{t('docai.trySummarizeObservedTimelineWhatSection')}</p>
            </div>
          ) : (
            chatHistory.map((item, idx) => (
              <div
                key={idx}
                className={`p-3 rounded-xl text-xs leading-relaxed ${
                  item.sender === 'user'
                    ? 'bg-electricCyan/10 border border-electricCyan/30 text-primaryText ml-8'
                    : 'bg-cardBg border border-shieldBorder text-secondaryText mr-8'
                }`}
              >
                <div className="font-bold text-[10px] uppercase tracking-wider mb-1 text-primaryText">
                  {item.sender === 'user' ? t('docai.investigatorQuery') : t('docai.threatshieldAiEngine')}
                </div>
                <p className="whitespace-pre-wrap">{item.text}</p>
                {item.citations && item.citations.length > 0 && (
                  <div className="mt-2 pt-2 border-t border-shieldBorder/40 text-[10px] font-mono text-electricCyan">
                    {t('docai.citations', { filename: item.citations.map((c: any) => (typeof c === 'string' ? c : `${c.ref} (${c.filename})`)).join(', ') })}
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        {/* Prompt Input */}
        <form onSubmit={handleSendPrompt} className="flex gap-2">
          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder={t('docai.askAiAssistantAboutThisCase')}
            className="flex-1 px-3.5 py-2 rounded-xl bg-inputBg border border-shieldBorder text-xs text-primaryText focus:outline-none focus:border-electricCyan"
          />
          <Button
            type="submit"
            variant="primary"
            isLoading={isChatting}
            disabled={!prompt.trim() || isChatting}
            className="px-4 text-xs font-semibold"
          >
            <Send className="w-3.5 h-3.5 mr-1" />{' '}{t('docai.askAi')}
          </Button>
        </form>
      </div>
    </div>
  );
};
