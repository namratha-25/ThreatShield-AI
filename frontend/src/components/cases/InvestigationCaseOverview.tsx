import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { 
  FileText, 
  Clock, 
  UserCheck, 
  CheckCircle2, 
  History, 
  Edit3, 
  Link as LinkIcon, 
  Activity
} from 'lucide-react';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { errorText } from '../../api/client';
import { useLabel, dateLocale, currentLang } from '../../i18n';

interface InvestigationCaseOverviewProps {
  caseData: any;
  onStatusUpdated: (updatedCase: any) => void;
}

export const InvestigationCaseOverview: React.FC<InvestigationCaseOverviewProps> = ({
  caseData,
  onStatusUpdated
}) => {
  const label = useLabel();
  const { t } = useTranslation();
  const [isStatusModalOpen, setIsStatusModalOpen] = useState(false);
  const [selectedStatus, setSelectedStatus] = useState(caseData.investigation_status || 'New');
  const [statusReason, setStatusReason] = useState('');
  const [isUpdating, setIsUpdating] = useState(false);
  const [updateError, setUpdateError] = useState<string | null>(null);

  if (!caseData) return null;

  // Strict linked complaint contract: a CMP-… reference or "Not Linked" (never invent an ID)
  const linkedComplaintId = caseData.complaint_reference_id && caseData.complaint_reference_id.trim() 
    ? caseData.complaint_reference_id 
    : 'Not Linked';

  const priority = (caseData.severity || 'medium').toLowerCase();
  const currentStatus = caseData.investigation_status || 'New';
  const incidentType = caseData.incident_type || caseData.category?.replace(/_/g, ' ') || 'Financial Cybercrime & Phishing';
  const assignedInvestigator = caseData.assigned_investigator || 'Chief Investigator Alex Mercer';

  const statusHistory = Array.isArray(caseData.status_history) ? caseData.status_history : [];

  const handleStatusSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!statusReason.trim()) {
      setUpdateError(t('overview.mandatoryJustificationReasonIsRequiredFor'));
      return;
    }

    setIsUpdating(true);
    setUpdateError(null);

    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`/api/cases/${caseData.id}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Accept-Language': currentLang(), Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          status: selectedStatus,
          reason: statusReason.trim()
        })
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: t('common.failedToUpdateStatus') }));
        throw new Error(errorText(err.detail, t('common.failedToUpdateStatus')));
      }

      const data = await res.json();
      onStatusUpdated(data.case);
      setStatusReason('');
      setIsStatusModalOpen(false);
    } catch (err: any) {
      setUpdateError(err.message || t('overview.errorUpdatingStatus'));
    } finally {
      setIsUpdating(false);
    }
  };

  // Visual distinction: Priority (Urgency) vs Status (Progress Stage)
  const getPriorityBadge = (p: string) => {
    switch (p) {
      case 'critical':
        return <Badge variant="critical">{t('overview.criticalPriority')}</Badge>;
      case 'high':
        return <Badge variant="warning">{t('overview.highPriority')}</Badge>;
      case 'low':
        return <Badge variant="success">{t('overview.lowPriority')}</Badge>;
      default:
        return <Badge variant="neutral">{t('overview.mediumPriority')}</Badge>;
    }
  };

  const getStatusBadge = (s: string) => {
    switch (s) {
      case 'New':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-500/30">
            <span className="w-1.5 h-1.5 rounded-full bg-sky-500 animate-ping" />
            {t('overview.new')}
          </span>
        );
      case 'Under Investigation':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-500/30">
            <Activity className="w-3.5 h-3.5 text-blue-500" />
            {t('overview.underInvestigation')}
          </span>
        );
      case 'Pending Evidence':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-statusYellowBg text-amber-700 dark:text-statusYellowText border border-statusYellowBorder">
            <Clock className="w-3.5 h-3.5 text-statusYellowText" />
            {t('overview.pendingEvidence')}
          </span>
        );
      case 'Investigation Completed':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
            {t('overview.investigationCompleted')}
          </span>
        );
      case 'Closed':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-slate-500/10 text-slate-700 dark:text-slate-300 border border-slate-500/30">
            {t('common.closed')}
          </span>
        );
      default:
        return <Badge variant="neutral">{label(s)}</Badge>;
    }
  };

  return (
    <div className="bg-cardBg border border-shieldBorder rounded-xl shadow-card overflow-hidden">
      {/* Primary Header Bar */}
      <div className="p-5 border-b border-shieldBorder flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-sm font-bold text-electricCyan tracking-wide">
              {caseData.case_number}
            </span>
            <span className="text-secondaryText">•</span>
            {getPriorityBadge(priority)}
            <span className="text-secondaryText">•</span>
            {getStatusBadge(currentStatus)}
          </div>
          <h2 className="text-lg font-bold text-primaryText tracking-tight">
            {caseData.title}
          </h2>
          <p className="text-xs text-secondaryText leading-relaxed max-w-3xl">
            {caseData.description || t('overview.noIncidentSummaryRecorded')}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsStatusModalOpen(true)}
            className="text-xs gap-1.5"
          >
            <Edit3 className="w-3.5 h-3.5 text-electricCyan" />{' '}{t('overview.updateStatusAudit')}
          </Button>
        </div>
      </div>

      {/* Grid of Key Case Attributes */}
      <div className="grid grid-cols-2 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-shieldBorder bg-secondaryBg/20 text-xs">
        {/* Attribute 1: Linked Complaint */}
        <div className="p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-secondaryText font-medium text-[11px] uppercase tracking-wider">
            <LinkIcon className="w-3.5 h-3.5 text-electricCyan" />{' '}{t('overview.linkedComplaintId')}
          </div>
          <div className="font-mono font-bold text-sm">
            {linkedComplaintId !== 'Not Linked' ? (
              <span className="text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
                {label(linkedComplaintId)}
              </span>
            ) : (
              <span className="text-secondaryText italic font-normal">{t('overview.notLinked')}</span>
            )}
          </div>
          <p className="text-[10px] text-secondaryText">
            {linkedComplaintId !== 'Not Linked' ? t('overview.originCitizenSafetyPortal') : t('overview.originSocDirectTriage')}
          </p>
        </div>

        {/* Attribute 2: Incident Type */}
        <div className="p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-secondaryText font-medium text-[11px] uppercase tracking-wider">
            <FileText className="w-3.5 h-3.5 text-blue-500" />{' '}{t('overview.incidentType')}
          </div>
          <div className="font-semibold text-primaryText text-sm capitalize truncate">
            {label(incidentType)}
          </div>
          <p className="text-[10px] text-secondaryText">
            {t('overview.targetAssets', { assets: caseData.affected_assets || t('overview.customerAccount') })}
          </p>
        </div>

        {/* Attribute 3: Assigned Investigator */}
        <div className="p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-secondaryText font-medium text-[11px] uppercase tracking-wider">
            <UserCheck className="w-3.5 h-3.5 text-electricCyan" />{' '}{t('common.assignedInvestigator')}
          </div>
          <div className="font-semibold text-primaryText text-sm truncate">
            {label(assignedInvestigator)}
          </div>
          <p className="text-[10px] text-secondaryText">{t('overview.socCyberDefenseTier3')}</p>
        </div>

        {/* Attribute 4: Timestamps */}
        <div className="p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-secondaryText font-medium text-[11px] uppercase tracking-wider">
            <Clock className="w-3.5 h-3.5 text-secondaryText" />{' '}{t('overview.reportedUpdated')}
          </div>
          <div className="text-primaryText font-mono text-[11px]">
            {t('overview.rep')}{' '}{caseData.created_at ? new Date(caseData.created_at).toLocaleDateString(dateLocale()) : t('overview.recent')}
          </div>
          <p className="text-[10px] text-secondaryText font-mono">
            {t('overview.upd')}{' '}{caseData.updated_at ? new Date(caseData.updated_at).toLocaleTimeString(dateLocale()) : t('overview.justNow')}
          </p>
        </div>
      </div>

      {/* Status History Modal */}
      <Modal
        isOpen={isStatusModalOpen}
        onClose={() => setIsStatusModalOpen(false)}
        title={t('overview.updateInvestigationStatusRecordAuditEntry')}
      >
        <form onSubmit={handleStatusSubmit} className="space-y-4">
          {updateError && (
            <div className="p-3 rounded-lg bg-statusRedBg border border-statusRedBorder text-xs text-shieldCritical">
              {updateError}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-primaryText mb-1">
              {t('overview.selectNewInvestigationStatus')}{' '}<span className="text-shieldCritical">*</span>
            </label>
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText focus:outline-none focus:border-electricCyan font-medium"
            >
              <option value="New">{t('overview.newFreshTriage')}</option>
              <option value="Under Investigation">{t('overview.underInvestigationActiveTechnicalAnalysis')}</option>
              <option value="Pending Evidence">{t('overview.pendingEvidenceAwaitingExternalLogsVictim')}</option>
              <option value="Investigation Completed">{t('overview.investigationCompletedFindingsReportPrepared')}</option>
              <option value="Closed">{t('overview.closedCaseResolvedArchived')}</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-primaryText mb-1">
              {t('overview.investigationJustificationReason')}{' '}<span className="text-shieldCritical">*</span>
            </label>
            <textarea
              value={statusReason}
              onChange={(e) => setStatusReason(e.target.value)}
              rows={3}
              placeholder={t('overview.provideASpecificInvestigativeJustificationFor')}
              className="w-full px-3 py-2 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText focus:outline-none focus:border-electricCyan"
              required
            />
            <p className="text-[10px] text-secondaryText mt-1">
              {t('overview.everyStatusChangeIsPermanentlyTimestamped')}
            </p>
          </div>

          {/* Audit History Log Preview */}
          {statusHistory.length > 0 && (
            <div className="pt-2 border-t border-shieldBorder space-y-2">
              <span className="text-[11px] font-bold text-secondaryText uppercase tracking-wider flex items-center gap-1.5">
                <History className="w-3.5 h-3.5 text-electricCyan" />{' '}{t('overview.preservedStatusHistoryEvents', { count: statusHistory.length })}
              </span>
              <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1 font-mono text-[11px]">
                {statusHistory.slice().reverse().map((h: any, idx: number) => (
                  <div key={idx} className="p-2 rounded bg-secondaryBg/40 border border-shieldBorder/60 space-y-0.5">
                    <div className="flex items-center justify-between text-secondaryText text-[10px]">
                      <span>{new Date(h.timestamp).toLocaleString(dateLocale())}</span>
                      <span className="font-semibold text-primaryText">{h.changed_by}</span>
                    </div>
                    <div className="text-primaryText font-semibold">
                      {label(h.from_status)} → <span className="text-electricCyan">{label(h.to_status)}</span>
                    </div>
                    <div className="text-secondaryText italic font-sans text-[11px]">
                      "{h.reason}"
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-shieldBorder">
            <Button type="button" variant="ghost" onClick={() => setIsStatusModalOpen(false)} disabled={isUpdating}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" variant="primary" disabled={isUpdating}>
              {isUpdating ? t('overview.recording') : t('overview.commitStatusChange')}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
