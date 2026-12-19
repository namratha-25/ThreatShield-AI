import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { 
  Bot, 
  Sparkles, 
  HelpCircle, 
  AlertTriangle, 
  Mail, 
  Globe, 
  Paperclip, 
  Activity, 
  RefreshCw,
  Info,
  Check,
  X
} from 'lucide-react';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { errorText } from '../../api/client';
import { useLabel, currentLang } from '../../i18n';

interface AIInvestigationPlannerProps {
  caseData: any;
  onPlanUpdated: (updatedCase: any) => void;
}

export const AIInvestigationPlanner: React.FC<AIInvestigationPlannerProps> = ({
  caseData,
  onPlanUpdated
}) => {
  const label = useLabel();
  const { t } = useTranslation();
  const [isGenerating, setIsGenerating] = useState(false);
  const [decidingRecId, setDecidingRecId] = useState<string | null>(null);
  const [noteInputs, setNoteInputs] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  if (!caseData) return null;

  const aiAnalysis = caseData.ai_analysis && typeof caseData.ai_analysis === 'object' 
    ? caseData.ai_analysis 
    : {};

  const recommendations: any[] = Array.isArray(aiAnalysis.recommendations) 
    ? aiAnalysis.recommendations 
    : [];

  const handleGeneratePlan = async () => {
    setIsGenerating(true);
    setError(null);

    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`/api/cases/${caseData.id}/ai-plan`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Accept-Language': currentLang(), Authorization: `Bearer ${token}` } : {})
        }
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({ detail: t('planner.failedToGeneratePlan') }));
        throw new Error(errorText(errData.detail, t('planner.failedToGenerateAiPlan')));
      }

      // Re-fetch updated case
      const resCase = await fetch(`/api/cases/${caseData.id}`, {
        headers: { ...(token ? { 'Accept-Language': currentLang(), Authorization: `Bearer ${token}` } : {}) }
      });
      if (resCase.ok) {
        const updated = await resCase.json();
        onPlanUpdated(updated);
      }
    } catch (err: any) {
      setError(err.message || t('planner.errorGeneratingAiPlan'));
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDecision = async (recId: string, decision: 'accept' | 'reject' | 'verify') => {
    setDecidingRecId(recId);
    setError(null);

    try {
      const token = localStorage.getItem('token');
      const notes = noteInputs[recId] || '';
      const res = await fetch(`/api/cases/${caseData.id}/ai-recommendations/${recId}/decision`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Accept-Language': currentLang(), Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          decision,
          notes
        })
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({ detail: t('planner.failedToRecordDecision') }));
        throw new Error(errorText(errData.detail, t('planner.failedToRecordDecision')));
      }

      const data = await res.json();
      onPlanUpdated(data.case);
    } catch (err: any) {
      setError(err.message || t('planner.errorCommittingRecommendationDecision'));
    } finally {
      setDecidingRecId(null);
    }
  };

  const getTypeBadge = (type: string) => {
    switch (type) {
      case 'confirmed_fact':
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
            {t('planner.confirmedFact')}
          </span>
        );
      case 'suspicious_indicator':
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-statusYellowBg text-amber-700 dark:text-statusYellowText border border-statusYellowBorder">
            {t('planner.suspiciousIndicator')}
          </span>
        );
      case 'hypothesis':
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-500/30">
            {t('planner.hypothesisRequiresVerification')}
          </span>
        );
      default:
        return <Badge variant="neutral">{label(type)}</Badge>;
    }
  };

  const getCategoryIcon = (cat: string) => {
    if (cat.includes('Sender')) return <Mail className="w-4 h-4 text-electricCyan" />;
    if (cat.includes('Links') || cat.includes('Domain')) return <Globe className="w-4 h-4 text-blue-500" />;
    if (cat.includes('Threat') || cat.includes('Urgency')) return <AlertTriangle className="w-4 h-4 text-statusYellowText" />;
    if (cat.includes('Attachment')) return <Paperclip className="w-4 h-4 text-purple-500" />;
    return <Activity className="w-4 h-4 text-emerald-500" />;
  };

  return (
    <div className="bg-cardBg border border-shieldBorder rounded-xl shadow-card p-5 space-y-5">
      {/* Header and Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-shieldBorder">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-secondaryBg text-electricCyan">
              <Bot className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-primaryText flex items-center gap-2">
                {t('planner.aiAssistedInvestigationPlanner')}
                <Badge variant="cyan">{t('planner.ruleBasedSocHeuristics')}</Badge>
              </h3>
              <p className="text-xs text-secondaryText">
                {t('planner.structuredThreatHeuristicsAcross5Investigative')}
              </p>
            </div>
          </div>
        </div>

        <Button
          variant="primary"
          size="sm"
          onClick={handleGeneratePlan}
          disabled={isGenerating}
          className="gap-1.5 shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isGenerating ? 'animate-spin' : ''}`} />
          {recommendations.length > 0 ? t('planner.regeneratePlan') : t('planner.generateAiInvestigationPlan')}
        </Button>
      </div>

      {/* Explicit Simulation Label & Accuracy Notice */}
      <div className="p-3.5 rounded-lg bg-secondaryBg/40 border border-shieldBorder text-xs text-secondaryText flex items-start gap-3 leading-relaxed">
        <Info className="w-4 h-4 text-electricCyan shrink-0 mt-0.5" />
        <div>
          <strong className="text-primaryText font-semibold">{t('planner.investigativeAiTransparencyNotice')}</strong>{' '}
          {t('planner.allFindingsBelowAreGeneratedLocally')}
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-statusRedBg border border-statusRedBorder text-xs text-shieldCritical">
          {error}
        </div>
      )}

      {/* Recommendations Cards */}
      {recommendations.length === 0 ? (
        <div className="py-12 text-center space-y-3 border border-dashed border-shieldBorder rounded-xl bg-secondaryBg/10">
          <Sparkles className="w-10 h-10 text-electricCyan mx-auto opacity-70" />
          <h4 className="text-sm font-bold text-primaryText">{t('planner.noActiveAiPlanGenerated')}</h4>
          <p className="text-xs text-secondaryText max-w-md mx-auto">
            {t('planner.clickGenerateAiInvestigationPlanTo', { case_number: caseData.case_number })}
          </p>
          <Button variant="outline" size="sm" onClick={handleGeneratePlan} disabled={isGenerating}>
            {t('planner.analyzeCaseTelemetryNow')}
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          {recommendations.map((rec: any, idx: number) => {
            const isDeciding = decidingRecId === rec.id;
            const currentDecision = rec.decision || 'pending';

            return (
              <div 
                key={rec.id || idx}
                className="p-4 rounded-xl border border-shieldBorder bg-cardBg hover:border-electricCyan/40 transition-colors shadow-sm space-y-3"
              >
                {/* Finding Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="p-1.5 rounded-md bg-secondaryBg">
                      {getCategoryIcon(rec.category)}
                    </div>
                    <div>
                      <span className="text-[11px] font-bold text-secondaryText uppercase tracking-wider">
                        {label(rec.category)}
                      </span>
                      <h4 className="text-xs font-bold text-primaryText mt-0.5">
                        {rec.finding}
                      </h4>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {getTypeBadge(rec.type)}
                    <span className="text-xs font-mono font-bold text-electricCyan">
                      {t('planner.confidence', { confidence: rec.confidence })}
                    </span>
                  </div>
                </div>

                {/* Technical Reasoning & Evidence Source */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-3 rounded-lg bg-secondaryBg/30 text-xs">
                  <div>
                    <span className="text-[10px] font-bold text-secondaryText uppercase tracking-wider block mb-1">
                      {t('planner.underlyingTechnicalReasoning')}
                    </span>
                    <p className="text-primaryText leading-relaxed">
                      {rec.reasoning}
                    </p>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-secondaryText uppercase tracking-wider block mb-1">
                      {t('planner.evidenceSource')}
                    </span>
                    <p className="text-secondaryText font-mono text-[11px]">
                      {rec.source}
                    </p>
                    <span className="text-[10px] font-bold text-secondaryText uppercase tracking-wider block mt-2 mb-0.5">
                      {t('planner.suggestedNextAction')}
                    </span>
                    <p className="text-electricCyan font-medium">
                      {rec.suggested_action}
                    </p>
                  </div>
                </div>

                {/* Investigator Review Decision Bar */}
                <div className="pt-2 border-t border-shieldBorder/60 flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-secondaryText">{t('planner.investigatorDisposition')}</span>
                    {currentDecision === 'accept' && (
                      <span className="px-2.5 py-0.5 rounded text-xs font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
                        <Check className="w-3 h-3" />{' '}{t('planner.accepted')}
                      </span>
                    )}
                    {currentDecision === 'reject' && (
                      <span className="px-2.5 py-0.5 rounded text-xs font-bold bg-statusRedBg text-shieldCritical border border-statusRedBorder flex items-center gap-1">
                        <X className="w-3 h-3" />{' '}{t('planner.rejected')}
                      </span>
                    )}
                    {currentDecision === 'verify' && (
                      <span className="px-2.5 py-0.5 rounded text-xs font-bold bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-500/30 flex items-center gap-1">
                        <HelpCircle className="w-3 h-3" />{' '}{t('planner.markedForVerification')}
                      </span>
                    )}
                    {currentDecision === 'pending' && (
                      <span className="px-2.5 py-0.5 rounded text-xs font-semibold text-secondaryText bg-secondaryBg border border-shieldBorder">
                        {t('planner.pendingReview')}
                      </span>
                    )}

                    {rec.decided_by && (
                      <span className="text-[11px] text-secondaryText font-mono">
                        {t('planner.by', { decided_by: rec.decided_by })}
                      </span>
                    )}
                  </div>

                  {/* Decision Action Buttons */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button
                      size="sm"
                      variant={currentDecision === 'accept' ? 'primary' : 'outline'}
                      disabled={isDeciding}
                      onClick={() => handleDecision(rec.id, 'accept')}
                      className="text-xs py-1 px-2.5"
                    >
                      <Check className="w-3 h-3 mr-1 text-emerald-500" />{' '}{t('planner.accept')}
                    </Button>
                    <Button
                      size="sm"
                      variant={currentDecision === 'verify' ? 'secondary' : 'outline'}
                      disabled={isDeciding}
                      onClick={() => handleDecision(rec.id, 'verify')}
                      className="text-xs py-1 px-2.5"
                    >
                      <HelpCircle className="w-3 h-3 mr-1 text-purple-500" />{' '}{t('common.verify')}
                    </Button>
                    <Button
                      size="sm"
                      variant={currentDecision === 'reject' ? 'danger' : 'outline'}
                      disabled={isDeciding}
                      onClick={() => handleDecision(rec.id, 'reject')}
                      className="text-xs py-1 px-2.5"
                    >
                      <X className="w-3 h-3 mr-1 text-shieldCritical" />{' '}{t('planner.reject')}
                    </Button>
                  </div>
                </div>

                {/* Investigator Notes Display / Input */}
                {rec.investigator_notes ? (
                  <div className="p-2.5 rounded bg-secondaryBg/40 border border-shieldBorder text-xs text-secondaryText italic font-sans">
                    <span className="font-semibold text-primaryText not-italic">{t('planner.investigatorLog')}</span> "{rec.investigator_notes}"
                  </div>
                ) : (
                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="text"
                      placeholder={t('planner.addInvestigatorReviewNotes')}
                      value={noteInputs[rec.id] || ''}
                      onChange={(e) => setNoteInputs({ ...noteInputs, [rec.id]: e.target.value })}
                      className="w-full px-2.5 py-1 text-xs rounded border border-shieldBorder bg-inputBg text-primaryText focus:outline-none focus:border-electricCyan"
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
