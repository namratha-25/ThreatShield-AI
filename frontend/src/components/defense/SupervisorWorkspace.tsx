import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { 
  Users, 
  CheckCircle2, 
  UserPlus, 
  ArrowRight, 
  FileCheck, 
  Send,
  Sparkles
} from 'lucide-react';
import { Card } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { Case } from '../../types';
import { apiRequest } from '../../api/client';
import { investigatorLabel, useInvestigators } from '../../api/investigators';
import { useAuth } from '../../context/AuthContext';
import { CrossCaseIntelligenceView } from '../cases/CrossCaseIntelligenceView';
import { useLabel, currentLang } from '../../i18n';

interface SupervisorWorkspaceProps {
  onSelectCase?: (caseItem: Case) => void;
  onRefreshCases?: () => void;
}

export const SupervisorWorkspace: React.FC<SupervisorWorkspaceProps> = ({ onSelectCase, onRefreshCases }) => {
  const label = useLabel();
  const { t } = useTranslation();
  const { user } = useAuth();
  const [metrics, setMetrics] = useState<any>(null);
  const [cases, setCases] = useState<Case[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedCaseToAssign, setSelectedCaseToAssign] = useState<Case | null>(null);
  const { investigators, error: investigatorsError } = useInvestigators(cases); // again after each change
  const [assignedBadge, setAssignedBadge] = useState('INV-001');
  const [isAssigning, setIsAssigning] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  // Supervisor Directive State
  const [directiveCaseId, setDirectiveCaseId] = useState('');
  const [directiveText, setDirectiveText] = useState('');
  const [isSendingDirective, setIsSendingDirective] = useState(false);

  useEffect(() => {
    fetchSupervisorData();
  }, []);

  const fetchSupervisorData = async () => {
    setIsLoading(true);
    try {
      // 1. Fetch real DB metrics summary
      const summary = await apiRequest<any>('/cases/metrics/summary');
      setMetrics(summary);

      // 2. Fetch all cases
      const caseRes = await apiRequest<{ cases: Case[] }>('/cases');
      setCases(caseRes.cases || []);
      if (caseRes.cases && caseRes.cases.length > 0) {
        setDirectiveCaseId(caseRes.cases[0].id);
      }
    } catch (err) {
      console.error('Failed to load supervisor data:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleAssignOfficer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCaseToAssign) return;
    setIsAssigning(true);
    setFeedbackMsg(null);

    try {
      const res = await apiRequest<any>(`/cases/${selectedCaseToAssign.id}/assign`, {
        method: 'PATCH',
        body: JSON.stringify({
          investigator_badge: assignedBadge,
          reason: 'Assigned by the supervisor from the Supervisor workspace.'
        })
      });

      if (res.success || res.case) {
        setFeedbackMsg(t('supws.caseAssignedTo', { case_number: selectedCaseToAssign.case_number, assigned_investigator_name: res.case.assigned_investigator_name }));
        setSelectedCaseToAssign(null);
        await fetchSupervisorData();
        if (onRefreshCases) onRefreshCases();
      }
    } catch (err: any) {
      console.error(err);
      setFeedbackMsg(err.message || t('supws.failedToReassignOfficer'));
    } finally {
      setIsAssigning(false);
    }
  };

  const handleAutoAssignCase = async (caseId: string) => {
    setIsAssigning(true);
    setFeedbackMsg(null);
    try {
      const res = await apiRequest<any>(`/cases/${caseId}/auto-assign`, {
        method: 'POST'
      });
      if (res.success) {
        setFeedbackMsg(res.message);
        await fetchSupervisorData();
        if (onRefreshCases) onRefreshCases();
      }
    } catch (err: any) {
      console.error(err);
      setFeedbackMsg(err.message || t('supws.autoAssignmentFailed'));
    } finally {
      setIsAssigning(false);
    }
  };

  const handleAutoAssignAll = async () => {
    setIsAssigning(true);
    setFeedbackMsg(null);
    try {
      const res = await apiRequest<any>('/cases/auto-assign-all', {
        method: 'POST'
      });
      if (res.success) {
        setFeedbackMsg(res.message);
        await fetchSupervisorData();
        if (onRefreshCases) onRefreshCases();
      }
    } catch (err: any) {
      console.error(err);
      setFeedbackMsg(err.message || t('supws.batchAutoAssignmentFailed'));
    } finally {
      setIsAssigning(false);
    }
  };

  const handleSendDirective = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!directiveCaseId || !directiveText.trim()) return;
    setIsSendingDirective(true);
    setFeedbackMsg(null);

    try {
      const token = localStorage.getItem('token') || localStorage.getItem('threatshield_token');
      const res = await fetch(`/api/cases/${directiveCaseId}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Accept-Language': currentLang(), Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          message_type: 'supervisor_instruction',
          message: `[OFFICIAL COMMAND DIRECTIVE] ${directiveText.trim()}`
        })
      });

      if (res.ok) {
        setFeedbackMsg(t('supws.directiveSavedAsAMessageOn'));
        setDirectiveText('');
      }
    } catch (err: any) {
      console.error(err);
    } finally {
      setIsSendingDirective(false);
    }
  };

  const handleApproveCaseClosure = async (caseItem: Case) => {
    if (!confirm(t('supws.closeCase', { case_number: caseItem.case_number }))) return;
    setFeedbackMsg(null);

    try {
      const token = localStorage.getItem('token') || localStorage.getItem('threatshield_token');
      const res = await fetch(`/api/cases/${caseItem.id}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Accept-Language': currentLang(), Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          status: 'Closed',
          reason: 'Closed by the supervisor from the Supervisor workspace.'
        })
      });

      if (res.ok) {
        setFeedbackMsg(t('supws.caseClosed', { case_number: caseItem.case_number }));
        await fetchSupervisorData();
        if (onRefreshCases) onRefreshCases();
      }
    } catch (err: any) {
      console.error(err);
    }
  };

  const unassignedCases = cases.filter(c => !c.assigned_investigator_badge || !c.assigned_investigator_id || c.investigation_status === 'New');

  return (
    <div className="space-y-6">
      {/* Command Header */}
      <div className="p-5 rounded-2xl bg-[#FEF3C7] dark:bg-[#2D2415] border border-[#FDE68A] dark:border-[#4B3B20] flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="font-mono text-xs font-bold bg-[#D97706] text-white px-2 py-0.5 rounded">
              {t('supws.sup001Command')}
            </span>
            <span className="text-xs font-bold text-[#78350F] dark:text-[#FDE68A]">
              {t('supws.supervisoryReviewCaseloadBalancingAuthorizationDesk')}
            </span>
          </div>
          <p className="text-xs text-[#92400E] dark:text-[#D97706]">
            {t('supws.departmentalOversightSpecializationBasedOfficerAssignment', { full_name: user?.full_name })}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {isLoading && (
            <span className="text-[11px] text-[#92400E] dark:text-[#D97706] font-mono animate-pulse mr-2">
              {t('supws.syncingDb')}
            </span>
          )}
          <Badge variant="cyan" className="font-mono text-xs">
            {t('supws.caseDataFromTheDatabase')}
          </Badge>
        </div>
      </div>

      {feedbackMsg && (
        <div className="p-3 rounded-xl bg-[#F0FDF4] dark:bg-[#1B2D20] border border-[#BBF7D0] dark:border-[#2D5A36] text-xs text-[#166534] dark:text-[#86EFAC] font-semibold flex items-center gap-2 shadow-sm">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedbackMsg}</span>
        </div>
      )}

      {/* True Database Metrics Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
        <div className="p-3.5 rounded-xl bg-white dark:bg-[#1B261D] border border-[#CFD8CC] dark:border-[#2E3E30] shadow-sm">
          <span className="text-[10px] text-[#5E7262] dark:text-[#8FA192] uppercase font-bold block mb-1">
            {t('supws.totalCases')}
          </span>
          <span className="text-xl font-mono font-extrabold text-[#1B3322] dark:text-[#E2EDE3]">
            {metrics?.total_cases ?? cases.length}
          </span>
        </div>
        <div className="p-3.5 rounded-xl bg-white dark:bg-[#1B261D] border border-[#CFD8CC] dark:border-[#2E3E30] shadow-sm">
          <span className="text-[10px] text-[#5E7262] dark:text-[#8FA192] uppercase font-bold block mb-1">
            {t('supws.pendingAssignment')}
          </span>
          <span className="text-xl font-mono font-extrabold text-[#D97706] dark:text-[#FCD34D]">
            {metrics?.unassigned ?? unassignedCases.length}
          </span>
        </div>
        <div className="p-3.5 rounded-xl bg-white dark:bg-[#1B261D] border border-[#CFD8CC] dark:border-[#2E3E30] shadow-sm">
          <span className="text-[10px] text-[#5E7262] dark:text-[#8FA192] uppercase font-bold block mb-1">
            {t('common.underInvestigation')}
          </span>
          <span className="text-xl font-mono font-extrabold text-[#3D5A45] dark:text-[#8BB094]">
            {metrics?.under_investigation ?? '—'}
          </span>
        </div>
        <div className="p-3.5 rounded-xl bg-white dark:bg-[#1B261D] border border-[#CFD8CC] dark:border-[#2E3E30] shadow-sm">
          <span className="text-[10px] text-[#5E7262] dark:text-[#8FA192] uppercase font-bold block mb-1">
            {t('common.underReview')}
          </span>
          <span className="text-xl font-mono font-extrabold text-[#2563EB] dark:text-[#93C5FD]">
            {metrics?.under_review ?? '—'}
          </span>
        </div>
        <div className="p-3.5 rounded-xl bg-white dark:bg-[#1B261D] border border-[#CFD8CC] dark:border-[#2E3E30] shadow-sm">
          <span className="text-[10px] text-[#5E7262] dark:text-[#8FA192] uppercase font-bold block mb-1">
            {t('supws.completedClosed')}
          </span>
          <span className="text-xl font-mono font-extrabold text-[#166534] dark:text-[#86EFAC]">
            {(metrics?.completed || 0) + (metrics?.closed || 0)}
          </span>
        </div>
      </div>

      {/* Main Grid: Workload Balance (Left) + Unassigned Queue & Directives (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Officer Workload Balance Table */}
        <div className="lg:col-span-6 space-y-4">
          <Card className="p-5 bg-white dark:bg-[#1B261D] border-[#CFD8CC] dark:border-[#2E3E30] shadow-sm space-y-3">
            <div className="flex items-center justify-between pb-1 border-b border-[#CFD8CC]/50 dark:border-[#2E3E30]">
              <span className="text-xs font-bold text-[#1B3322] dark:text-[#E2EDE3] uppercase tracking-wider flex items-center gap-1.5">
                <Users className="w-4 h-4 text-[#3D5A45]" />{' '}{t('supws.departmentalCaseloadAllocation')}
              </span>
            </div>

            <p className="text-xs text-[#5E7262] dark:text-[#8FA192]">{t('supws.openCasesOfEveryActiveInvestigator')}</p>
            {investigatorsError && <p role="alert" className="text-xs text-red-700 dark:text-statusRedText">{investigatorsError}</p>}

            <div className="space-y-3">
              {investigators.map((officer) => (
                <div key={officer.badge_number} className="p-3.5 rounded-xl bg-[#F7F9F5] dark:bg-[#152017] border border-[#CFD8CC] dark:border-[#2E3E30] flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[10px] font-bold text-[#3D5A45] dark:text-[#8BB094] bg-[#E8EFE5] dark:bg-[#253728] px-1.5 py-0.5 rounded whitespace-nowrap">
                        {officer.badge_number}
                      </span>
                      <span className="font-bold text-xs text-[#1B3322] dark:text-[#E2EDE3]">{officer.full_name}</span>
                    </div>
                    <span className="text-[11px] text-[#5E7262] dark:text-[#8FA192] block mt-0.5">
                      {label(officer.specialization) || label(officer.designation)}
                    </span>
                  </div>
                  <span className="font-mono text-xs font-extrabold text-[#3D5A45] dark:text-[#8BB094] whitespace-nowrap">
                    {t('supws.active', { active_cases: officer.active_cases })}
                  </span>
                </div>
              ))}
            </div>
          </Card>

          {/* Binding Supervisor Directive Box */}
          <Card className="p-5 bg-white dark:bg-[#1B261D] border-[#CFD8CC] dark:border-[#2E3E30] shadow-sm space-y-3">
            <span className="text-xs font-bold text-[#1B3322] dark:text-[#E2EDE3] uppercase tracking-wider block flex items-center gap-1.5">
              <Send className="w-4 h-4 text-[#3D5A45]" />{' '}{t('supws.supervisorDirective')}
            </span>
            <p className="text-xs text-[#5E7262] dark:text-[#8FA192]">
              {t('supws.savesAnInstructionAsAMessage')}
            </p>

            <form onSubmit={handleSendDirective} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-[#1B3322] dark:text-[#E2EDE3] mb-1">
                  {t('supws.targetCaseDocket')}
                </label>
                <select
                  value={directiveCaseId}
                  onChange={(e) => setDirectiveCaseId(e.target.value)}
                  className="w-full p-2.5 rounded-lg border border-[#CFD8CC] dark:border-[#2E3E30] bg-[#F7F9F5] dark:bg-[#152017] text-[#1B3322] dark:text-[#E2EDE3]"
                >
                  {cases.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.case_number}: {c.title} ({c.assigned_investigator_name || t('supws.unassigned')})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-[#1B3322] dark:text-[#E2EDE3] mb-1">
                  {t('supws.directiveText')}
                </label>
                <textarea
                  rows={2}
                  value={directiveText}
                  onChange={(e) => setDirectiveText(e.target.value)}
                  placeholder={t('supws.eGExpediteSection91Crpc')}
                  className="w-full p-2.5 rounded-lg border border-[#CFD8CC] dark:border-[#2E3E30] bg-[#F7F9F5] dark:bg-[#152017] text-[#1B3322] dark:text-[#E2EDE3]"
                  required
                />
              </div>

              <Button
                type="submit"
                variant="primary"
                size="sm"
                isLoading={isSendingDirective}
                className="w-full bg-[#3D5A45] hover:bg-[#2E4534] text-white font-semibold"
              >
                {t('supws.sendDirective')}{' '}<Send className="w-3.5 h-3.5 ml-1" />
              </Button>
            </form>
          </Card>
        </div>

        {/* Right: Unassigned Cases & Dossier Approval Desk */}
        <div className="lg:col-span-6 space-y-4">
          {/* Priority Unassigned Cases Queue */}
          <Card className="p-5 bg-white dark:bg-[#1B261D] border-[#CFD8CC] dark:border-[#2E3E30] shadow-sm space-y-3">
            <div className="flex items-center justify-between pb-1 border-b border-[#CFD8CC]/50 dark:border-[#2E3E30]">
              <span className="text-xs font-bold text-[#1B3322] dark:text-[#E2EDE3] uppercase tracking-wider flex items-center gap-1.5">
                <UserPlus className="w-4 h-4 text-[#D97706]" />{' '}{t('supws.incomingUnassignedCasesQueue')}
              </span>
              <div className="flex items-center gap-2">
                {unassignedCases.length > 0 && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={handleAutoAssignAll}
                    isLoading={isAssigning}
                    className="text-[11px] font-bold text-[#3D5A45] border-[#3D5A45]/40 hover:bg-[#E8EFE5] py-0.5 px-2"
                  >
                    <Sparkles className="w-3 h-3 mr-1" />{' '}{t('supws.autoAssignAllBySpecialization')}
                  </Button>
                )}
                <span className="font-mono text-xs font-bold text-[#D97706] bg-[#FEF3C7] dark:bg-[#382F1B] px-2 py-0.5 rounded">
                  {t('supws.pending', { count: unassignedCases.length })}
                </span>
              </div>
            </div>

            {unassignedCases.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#5E7262] dark:text-[#8FA192]">
                {t('supws.allIncomingCasesAreAssignedTo')}
              </div>
            ) : (
              <div className="space-y-3">
                {unassignedCases.map((c) => (
                  <div
                    key={c.id}
                    className="p-4 rounded-xl bg-[#F7F9F5] dark:bg-[#152017] border border-[#CFD8CC] dark:border-[#2E3E30] space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold text-[#3D5A45] dark:text-[#8BB094]">
                        {c.case_number}
                      </span>
                      <Badge variant="warning">{t('supws.awaitingAssignment')}</Badge>
                    </div>

                    <h4 className="text-xs font-bold text-[#1B3322] dark:text-[#E2EDE3]">
                      {c.title}
                    </h4>
                    <p className="text-[11px] text-[#5E7262] dark:text-[#8FA192] line-clamp-2">
                      {c.description}
                    </p>

                    <div className="flex items-center justify-between pt-2 border-t border-[#CFD8CC]/40 dark:border-[#2E3E30]">
                      <span className="font-mono text-[10px] text-[#5E7262]">{t('supws.severity', { severity: label(c.severity) })}</span>
                      <div className="flex items-center gap-1.5">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => handleAutoAssignCase(c.id)}
                          isLoading={isAssigning}
                          className="text-xs font-semibold py-1 px-2.5 text-[#3D5A45]"
                          title={t('supws.assignOptimalSpecialistBasedOnCategory')}
                        >
                          <Sparkles className="w-3 h-3 mr-1" />{' '}{t('supws.autoAssign')}
                        </Button>
                        <Button
                          size="sm"
                          variant="primary"
                          onClick={() => setSelectedCaseToAssign(c)}
                          className="bg-[#3D5A45] hover:bg-[#2E4534] text-white text-xs font-semibold py-1 px-3"
                        >
                          {t('supws.assignOfficer')}{' '}<ArrowRight className="w-3 h-3 ml-1" />
                        </Button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Dossier Approval & Case Closure Queue */}
          <Card className="p-5 bg-white dark:bg-[#1B261D] border-[#CFD8CC] dark:border-[#2E3E30] shadow-sm space-y-3">
            <span className="text-xs font-bold text-[#1B3322] dark:text-[#E2EDE3] uppercase tracking-wider block flex items-center gap-1.5">
              <FileCheck className="w-4 h-4 text-[#166534]" />{' '}{t('supws.dossierReviewFinalClosureAuthorization')}
            </span>

            <div className="space-y-3">
              {cases.filter(c => c.status !== 'closed').slice(0, 3).map((c) => (
                <div
                  key={c.id}
                  className="p-3.5 rounded-xl bg-[#F7F9F5] dark:bg-[#152017] border border-[#CFD8CC] dark:border-[#2E3E30] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <span className="font-mono text-[10px] text-[#3D5A45] font-bold block">{c.case_number}</span>
                    <span className="font-bold text-[#1B3322] dark:text-[#E2EDE3]">{c.title}</span>
                    <span className="text-[10px] text-[#5E7262] block mt-0.5">
                      {t('supws.assignedWithStatus', { name: c.assigned_investigator_name || t('supws.unassigned'), status: label(c.investigation_status) })}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => onSelectCase && onSelectCase(c)}
                      className="text-xs"
                    >
                      {t('supws.inspectDossier')}
                    </Button>
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => handleApproveCaseClosure(c)}
                      className="bg-[#166534] hover:bg-[#14532D] text-white text-xs"
                    >
                      {t('supws.authorizeClosure')}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>

      {/* Cross-Case Intelligence & Evidence Relationship Network */}
      <div className="mt-8">
        <CrossCaseIntelligenceView />
      </div>

      {/* Manual Assignment Modal */}
      {selectedCaseToAssign && (
        <Modal
          isOpen={!!selectedCaseToAssign}
          onClose={() => setSelectedCaseToAssign(null)}
          title={t('supws.assignInvestigatingOfficerTo', { case_number: selectedCaseToAssign.case_number })}
        >
          <form onSubmit={handleAssignOfficer} className="space-y-4 text-xs">
            <div>
              <span className="text-[11px] text-[#5E7262] block mb-1">{t('supws.caseSummary')}</span>
              <p className="font-bold text-[#1B3322] dark:text-[#E2EDE3]">{selectedCaseToAssign.title}</p>
            </div>

            <div>
              <label className="block font-semibold text-[#1B3322] dark:text-[#E2EDE3] mb-1">
                {t('supws.selectInvestigatingOfficerBySpecialization')}
              </label>
              <select
                value={assignedBadge}
                onChange={(e) => setAssignedBadge(e.target.value)}
                className="w-full p-2.5 rounded-lg border border-[#CFD8CC] dark:border-[#2E3E30] bg-[#F7F9F5] dark:bg-[#152017] text-[#1B3322] dark:text-[#E2EDE3]"
              >
                {investigators.map((officer) => (
                  <option key={officer.badge_number} value={officer.badge_number}>{investigatorLabel(officer, label)}</option>
                ))}
              </select>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setSelectedCaseToAssign(null)}
              >
                {t('common.cancel')}
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                isLoading={isAssigning}
                className="bg-[#3D5A45] hover:bg-[#2E4534] text-white font-semibold"
              >
                {t('supws.confirmAssignment')}
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};
