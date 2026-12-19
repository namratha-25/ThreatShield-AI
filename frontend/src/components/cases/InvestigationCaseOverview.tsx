import React, { useState } from 'react';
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

interface InvestigationCaseOverviewProps {
  caseData: any;
  onStatusUpdated: (updatedCase: any) => void;
}

export const InvestigationCaseOverview: React.FC<InvestigationCaseOverviewProps> = ({
  caseData,
  onStatusUpdated
}) => {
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
      setUpdateError('Mandatory justification reason is required for status audit compliance.');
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
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          status: selectedStatus,
          reason: statusReason.trim()
        })
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: 'Failed to update status' }));
        throw new Error(errorText(err.detail, 'Failed to update status'));
      }

      const data = await res.json();
      onStatusUpdated(data.case);
      setStatusReason('');
      setIsStatusModalOpen(false);
    } catch (err: any) {
      setUpdateError(err.message || 'Error updating status');
    } finally {
      setIsUpdating(false);
    }
  };

  // Visual distinction: Priority (Urgency) vs Status (Progress Stage)
  const getPriorityBadge = (p: string) => {
    switch (p) {
      case 'critical':
        return <Badge variant="critical">CRITICAL PRIORITY</Badge>;
      case 'high':
        return <Badge variant="warning">HIGH PRIORITY</Badge>;
      case 'low':
        return <Badge variant="success">LOW PRIORITY</Badge>;
      default:
        return <Badge variant="neutral">MEDIUM PRIORITY</Badge>;
    }
  };

  const getStatusBadge = (s: string) => {
    switch (s) {
      case 'New':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-500/30">
            <span className="w-1.5 h-1.5 rounded-full bg-sky-500 animate-ping" />
            NEW
          </span>
        );
      case 'Under Investigation':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-500/30">
            <Activity className="w-3.5 h-3.5 text-blue-500" />
            UNDER INVESTIGATION
          </span>
        );
      case 'Pending Evidence':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/30">
            <Clock className="w-3.5 h-3.5 text-amber-500" />
            PENDING EVIDENCE
          </span>
        );
      case 'Investigation Completed':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
            INVESTIGATION COMPLETED
          </span>
        );
      case 'Closed':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-slate-500/10 text-slate-700 dark:text-slate-300 border border-slate-500/30">
            CLOSED
          </span>
        );
      default:
        return <Badge variant="neutral">{s}</Badge>;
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
            {caseData.description || 'No incident summary recorded.'}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsStatusModalOpen(true)}
            className="text-xs gap-1.5"
          >
            <Edit3 className="w-3.5 h-3.5 text-electricCyan" /> Update Status & Audit
          </Button>
        </div>
      </div>

      {/* Grid of Key Case Attributes */}
      <div className="grid grid-cols-2 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-shieldBorder bg-secondaryBg/20 text-xs">
        {/* Attribute 1: Linked Complaint */}
        <div className="p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-secondaryText font-medium text-[11px] uppercase tracking-wider">
            <LinkIcon className="w-3.5 h-3.5 text-electricCyan" /> Linked Complaint ID
          </div>
          <div className="font-mono font-bold text-sm">
            {linkedComplaintId !== 'Not Linked' ? (
              <span className="text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
                {linkedComplaintId}
              </span>
            ) : (
              <span className="text-secondaryText italic font-normal">Not Linked</span>
            )}
          </div>
          <p className="text-[10px] text-secondaryText">
            {linkedComplaintId !== 'Not Linked' ? 'Origin: Citizen Safety Portal' : 'Origin: SOC Direct Triage'}
          </p>
        </div>

        {/* Attribute 2: Incident Type */}
        <div className="p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-secondaryText font-medium text-[11px] uppercase tracking-wider">
            <FileText className="w-3.5 h-3.5 text-blue-500" /> Incident Type
          </div>
          <div className="font-semibold text-primaryText text-sm capitalize truncate">
            {incidentType}
          </div>
          <p className="text-[10px] text-secondaryText">
            Target Assets: {caseData.affected_assets || 'Customer Account'}
          </p>
        </div>

        {/* Attribute 3: Assigned Investigator */}
        <div className="p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-secondaryText font-medium text-[11px] uppercase tracking-wider">
            <UserCheck className="w-3.5 h-3.5 text-electricCyan" /> Assigned Investigator
          </div>
          <div className="font-semibold text-primaryText text-sm truncate">
            {assignedInvestigator}
          </div>
          <p className="text-[10px] text-secondaryText">SOC Cyber Defense Tier-3</p>
        </div>

        {/* Attribute 4: Timestamps */}
        <div className="p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-secondaryText font-medium text-[11px] uppercase tracking-wider">
            <Clock className="w-3.5 h-3.5 text-secondaryText" /> Reported & Updated
          </div>
          <div className="text-primaryText font-mono text-[11px]">
            Rep: {caseData.created_at ? new Date(caseData.created_at).toLocaleDateString() : 'Recent'}
          </div>
          <p className="text-[10px] text-secondaryText font-mono">
            Upd: {caseData.updated_at ? new Date(caseData.updated_at).toLocaleTimeString() : 'Just now'}
          </p>
        </div>
      </div>

      {/* Status History Modal */}
      <Modal
        isOpen={isStatusModalOpen}
        onClose={() => setIsStatusModalOpen(false)}
        title="Update Investigation Status & Record Audit Entry"
      >
        <form onSubmit={handleStatusSubmit} className="space-y-4">
          {updateError && (
            <div className="p-3 rounded-lg bg-statusRedBg border border-statusRedBorder text-xs text-shieldCritical">
              {updateError}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-primaryText mb-1">
              Select New Investigation Status <span className="text-shieldCritical">*</span>
            </label>
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText focus:outline-none focus:border-electricCyan font-medium"
            >
              <option value="New">New (Fresh triage)</option>
              <option value="Under Investigation">Under Investigation (Active technical analysis)</option>
              <option value="Pending Evidence">Pending Evidence (Awaiting external logs / victim response)</option>
              <option value="Investigation Completed">Investigation Completed (Findings & report prepared)</option>
              <option value="Closed">Closed (Case resolved & archived)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-primaryText mb-1">
              Investigation Justification / Reason <span className="text-shieldCritical">*</span>
            </label>
            <textarea
              value={statusReason}
              onChange={(e) => setStatusReason(e.target.value)}
              rows={3}
              placeholder="Provide a specific investigative justification for changing this case status (e.g., Seized evidence verified via SHA-256; advancing to active forensic analysis)..."
              className="w-full px-3 py-2 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText focus:outline-none focus:border-electricCyan"
              required
            />
            <p className="text-[10px] text-secondaryText mt-1">
              Every status change is permanently timestamped and stored in the SOC investigation audit history.
            </p>
          </div>

          {/* Audit History Log Preview */}
          {statusHistory.length > 0 && (
            <div className="pt-2 border-t border-shieldBorder space-y-2">
              <span className="text-[11px] font-bold text-secondaryText uppercase tracking-wider flex items-center gap-1.5">
                <History className="w-3.5 h-3.5 text-electricCyan" /> Preserved Status History ({statusHistory.length} events)
              </span>
              <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1 font-mono text-[11px]">
                {statusHistory.slice().reverse().map((h: any, idx: number) => (
                  <div key={idx} className="p-2 rounded bg-secondaryBg/40 border border-shieldBorder/60 space-y-0.5">
                    <div className="flex items-center justify-between text-secondaryText text-[10px]">
                      <span>{new Date(h.timestamp).toLocaleString()}</span>
                      <span className="font-semibold text-primaryText">{h.changed_by}</span>
                    </div>
                    <div className="text-primaryText font-semibold">
                      {h.from_status} → <span className="text-electricCyan">{h.to_status}</span>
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
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={isUpdating}>
              {isUpdating ? 'Recording...' : 'Commit Status Change'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
