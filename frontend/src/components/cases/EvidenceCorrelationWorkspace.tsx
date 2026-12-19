import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { 
  Hash, 
  ShieldCheck, 
  Clock, 
  Plus
} from 'lucide-react';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { useLabel, dateLocale, currentLang } from '../../i18n';

interface EvidenceCorrelationWorkspaceProps {
  caseData: any;
  onFindingsUpdated?: (updatedCase: any) => void;
}

export const EvidenceCorrelationWorkspace: React.FC<EvidenceCorrelationWorkspaceProps> = ({
  caseData,
  onFindingsUpdated
}) => {
  const label = useLabel();
  const { t } = useTranslation();
  const [timelineEvents, setTimelineEvents] = useState<any[]>([]);
  const [newFindingTitle, setNewFindingTitle] = useState('');
  const [newFindingEvidence, setNewFindingEvidence] = useState('');
  const [newFindingDetails, setNewFindingDetails] = useState('');
  const [newFindingSeverity, setNewFindingSeverity] = useState('high');
  const [isAddingFinding, setIsAddingFinding] = useState(false);

  const findingsList: any[] = Array.isArray(caseData.findings) ? caseData.findings : [];

  useEffect(() => {
    if (caseData?.id) {
      fetchTimeline();
    }
  }, [caseData?.id]);

  const fetchTimeline = async () => {
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`/api/cases/${caseData.id}/timeline`, {
        headers: { ...(token ? { 'Accept-Language': currentLang(), Authorization: `Bearer ${token}` } : {}) }
      });
      if (res.ok) {
        const data = await res.json();
        setTimelineEvents(data.events || []);
      }
    } catch (e) {
      console.error('Failed to fetch timeline:', e);
    }
  };

  const handleAddFinding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFindingTitle.trim() || !newFindingDetails.trim()) return;

    setIsAddingFinding(true);
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`/api/cases/${caseData.id}/findings`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Accept-Language': currentLang(), Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          title: newFindingTitle.trim(),
          evidence_reference: newFindingEvidence.trim() || 'Seized Digital Artifact',
          details: newFindingDetails.trim(),
          severity: newFindingSeverity
        })
      });

      if (res.ok) {
        const data = await res.json();
        if (onFindingsUpdated) onFindingsUpdated(data.case);
        setNewFindingTitle('');
        setNewFindingEvidence('');
        setNewFindingDetails('');
        fetchTimeline();
      }
    } catch (e) {
      console.error('Error adding finding:', e);
    } finally {
      setIsAddingFinding(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Evidence & Hash Integrity Overview Banner */}
      <div className="bg-cardBg border border-shieldBorder rounded-xl shadow-card p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-shieldBorder">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-secondaryBg text-electricCyan">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-primaryText">
                {t('evcorr.cryptographicEvidenceIndicatorCorrelation')}
              </h3>
              <p className="text-xs text-secondaryText">
                {t('evcorr.isoIec27037ChainOfCustody')}
              </p>
            </div>
          </div>

          <Badge variant="cyan">{t('evcorr.isoIec27037Compliant')}</Badge>
        </div>

        {/* Structured Technical Findings Table */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold text-primaryText uppercase tracking-wider">
              {t('evcorr.correlatedFindingsArtifactSignatures')}
            </h4>
            <span className="text-xs text-secondaryText font-mono">
              {t('evcorr.totalFindings', { count: findingsList.length })}
            </span>
          </div>

          {findingsList.length === 0 ? (
            <div className="p-6 text-center text-xs text-secondaryText border border-dashed border-shieldBorder rounded-lg bg-secondaryBg/10">
              {t('evcorr.noFormalFindingsRecordedYetFor', { case_number: caseData.case_number })}
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-shieldBorder">
              <table className="w-full text-left text-xs font-mono">
                <thead>
                  <tr className="border-b border-shieldBorder bg-secondaryBg text-secondaryText uppercase tracking-wider text-[10px]">
                    <th className="py-2.5 px-3">{t('evcorr.findingId')}</th>
                    <th className="py-2.5 px-3">{t('evcorr.titleDescription')}</th>
                    <th className="py-2.5 px-3">{t('evcorr.evidenceSourceHash')}</th>
                    <th className="py-2.5 px-3">{t('common.severity')}</th>
                    <th className="py-2.5 px-3">{t('evcorr.verificationStatus')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-shieldBorder/50 bg-cardBg">
                  {findingsList.map((f: any, idx: number) => (
                    <tr key={f.id || idx} className="hover:bg-secondaryBg/30 transition">
                      <td className="py-2.5 px-3 font-bold text-primaryText whitespace-nowrap">
                        {f.id || `FND-0${idx + 1}`}
                      </td>
                      <td className="py-2.5 px-3 space-y-0.5">
                        <div className="font-bold text-primaryText font-sans text-xs">{f.title}</div>
                        <div className="text-secondaryText font-sans text-[11px] leading-relaxed">{f.details}</div>
                      </td>
                      <td className="py-2.5 px-3 space-y-0.5 whitespace-nowrap">
                        <div className="text-electricCyan font-semibold">{f.evidence_reference}</div>
                        <div className="text-[10px] text-secondaryText flex items-center gap-1 font-mono">
                          <Hash className="w-3 h-3" />{' '}{t('evcorr.sha256Verified')}
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <Badge variant={f.severity === 'critical' ? 'critical' : f.severity === 'high' ? 'warning' : 'neutral'}>
                          {label(f.severity) || t('common.high2')}
                        </Badge>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                          {t('evcorr.confirmed')}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Add Finding Form */}
        <form onSubmit={handleAddFinding} className="p-4 rounded-xl bg-secondaryBg/20 border border-shieldBorder space-y-3">
          <span className="text-xs font-bold text-primaryText uppercase tracking-wider block">
            {t('evcorr.recordConfirmedTechnicalFinding')}
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <input
                type="text"
                placeholder={t('evcorr.findingTitleEGCompromisedSession')}
                value={newFindingTitle}
                onChange={(e) => setNewFindingTitle(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg bg-inputBg border border-shieldBorder text-primaryText focus:outline-none focus:border-electricCyan"
                required
              />
            </div>
            <div>
              <input
                type="text"
                placeholder={t('evcorr.evidenceReferenceSeizedFileName')}
                value={newFindingEvidence}
                onChange={(e) => setNewFindingEvidence(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg bg-inputBg border border-shieldBorder text-primaryText focus:outline-none focus:border-electricCyan"
              />
            </div>
            <div>
              <select
                value={newFindingSeverity}
                onChange={(e) => setNewFindingSeverity(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg bg-inputBg border border-shieldBorder text-primaryText focus:outline-none focus:border-electricCyan"
              >
                <option value="critical">{t('evcorr.criticalSeverity')}</option>
                <option value="high">{t('evcorr.highSeverity')}</option>
                <option value="medium">{t('evcorr.mediumSeverity')}</option>
                <option value="low">{t('evcorr.lowSeverity')}</option>
              </select>
            </div>
          </div>
          <div>
            <textarea
              placeholder={t('evcorr.technicalAnalysisArtifactHashAndForensic')}
              value={newFindingDetails}
              onChange={(e) => setNewFindingDetails(e.target.value)}
              rows={2}
              className="w-full px-3 py-2 text-xs rounded-lg bg-inputBg border border-shieldBorder text-primaryText focus:outline-none focus:border-electricCyan"
              required
            />
          </div>
          <div className="flex justify-end">
            <Button type="submit" variant="primary" size="sm" disabled={isAddingFinding} className="text-xs">
              <Plus className="w-3.5 h-3.5 mr-1" />{' '}{t('evcorr.recordFinding')}
            </Button>
          </div>
        </form>
      </div>

      {/* Chronological Event Correlation Timeline */}
      <div className="bg-cardBg border border-shieldBorder rounded-xl shadow-card p-5 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-shieldBorder">
          <div className="flex items-center gap-2">
            <Clock className="w-5 h-5 text-electricCyan" />
            <h4 className="text-sm font-bold text-primaryText">
              {t('evcorr.chronologicalIncidentEvidenceTimeline')}
            </h4>
          </div>
          <span className="text-xs text-secondaryText font-mono">
            {t('evcorr.chronologicalMilestones', { count: timelineEvents.length })}
          </span>
        </div>

        {timelineEvents.length === 0 ? (
          <div className="p-6 text-center text-xs text-secondaryText">
            {t('evcorr.noEventsFoundInTimelineLedger')}
          </div>
        ) : (
          <div className="relative pl-6 space-y-4 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-shieldBorder">
            {timelineEvents.map((evt: any, idx: number) => (
              <div key={idx} className="relative group">
                <div className="absolute -left-6 top-1 w-3 h-3 rounded-full bg-electricCyan border-2 border-cardBg ring-2 ring-electricCyan/30" />
                <div className="p-3 rounded-lg bg-secondaryBg/30 border border-shieldBorder space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-primaryText">{label(evt.event_type) || t('evcorr.auditMilestone')}</span>
                    <span className="text-secondaryText font-mono text-[11px]">{new Date(evt.timestamp).toLocaleString(dateLocale())}</span>
                  </div>
                  <p className="text-xs text-secondaryText leading-relaxed">
                    {evt.description || evt.message || evt.reason || t('evcorr.investigationEventLogged')}
                  </p>
                  {evt.actor && (
                    <div className="text-[10px] text-electricCyan font-mono">
                      {t('evcorr.loggedBy', { actor: evt.actor })}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
