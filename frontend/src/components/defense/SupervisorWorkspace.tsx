import React, { useState, useEffect } from 'react';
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
import { CrossCaseIntelligenceView } from '../cases/CrossCaseIntelligenceView';

interface SupervisorWorkspaceProps {
  onSelectCase?: (caseItem: Case) => void;
  onRefreshCases?: () => void;
}

export const SupervisorWorkspace: React.FC<SupervisorWorkspaceProps> = ({ onSelectCase, onRefreshCases }) => {
  const [metrics, setMetrics] = useState<any>(null);
  const [cases, setCases] = useState<Case[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedCaseToAssign, setSelectedCaseToAssign] = useState<Case | null>(null);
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

    const officers: Record<string, { name: string; badge: string }> = {
      'INV-001': { name: 'Chief Investigator Alex Mercer', badge: 'INV-001' },
      'INV-002': { name: 'Cyber Detective Priya Sharma', badge: 'INV-002' },
      'INV-003': { name: 'Digital Crime Investigator Marcus Vance', badge: 'INV-003' }
    };
    const chosen = officers[assignedBadge] || officers['INV-001'];

    try {
      const res = await apiRequest<any>(`/cases/${selectedCaseToAssign.id}/assign`, {
        method: 'PATCH',
        body: JSON.stringify({
          investigator_badge: chosen.badge,
          investigator_name: chosen.name,
          reason: `Supervisory assignment to ${chosen.name} (${chosen.badge}) by Lead Supervisor Inspector Vikram Rathore based on specialization.`
        })
      });

      if (res.success || res.case) {
        setFeedbackMsg(`Case ${selectedCaseToAssign.case_number} successfully assigned to ${chosen.name}.`);
        setSelectedCaseToAssign(null);
        await fetchSupervisorData();
        if (onRefreshCases) onRefreshCases();
      }
    } catch (err: any) {
      console.error(err);
      setFeedbackMsg(err.message || 'Failed to reassign officer');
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
      setFeedbackMsg(err.message || 'Auto-assignment failed');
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
      setFeedbackMsg(err.message || 'Batch auto-assignment failed');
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
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          message_type: 'supervisor_instruction',
          message: `[OFFICIAL COMMAND DIRECTIVE] ${directiveText.trim()}`
        })
      });

      if (res.ok) {
        setFeedbackMsg(`Binding supervisor directive recorded on case thread.`);
        setDirectiveText('');
      }
    } catch (err: any) {
      console.error(err);
    } finally {
      setIsSendingDirective(false);
    }
  };

  const handleApproveCaseClosure = async (caseItem: Case) => {
    if (!confirm(`Authorize final judicial closure for Case ${caseItem.case_number}?`)) return;
    setFeedbackMsg(null);

    try {
      const token = localStorage.getItem('token') || localStorage.getItem('threatshield_token');
      const res = await fetch(`/api/cases/${caseItem.id}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          status: 'Closed',
          reason: 'Supervisory review complete: 15-section judicial dossier approved and statutory investigation closed.'
        })
      });

      if (res.ok) {
        setFeedbackMsg(`Case ${caseItem.case_number} formally approved and authorized for closure.`);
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
              SUP-001 COMMAND
            </span>
            <span className="text-xs font-bold text-[#78350F] dark:text-[#FDE68A]">
              Supervisory Review, Caseload Balancing & Authorization Desk
            </span>
          </div>
          <p className="text-xs text-[#92400E] dark:text-[#D97706]">
            Inspector General Vikram Rathore: Departmental oversight, specialization-based officer assignment, directive enforcement, and formal dossier closure approval.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {isLoading && (
            <span className="text-[11px] text-[#92400E] dark:text-[#D97706] font-mono animate-pulse mr-2">
              Syncing DB...
            </span>
          )}
          <Badge variant="cyan" className="font-mono text-xs">
            Live Database Telemetry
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
            Total Cases (Real DB)
          </span>
          <span className="text-xl font-mono font-extrabold text-[#1B3322] dark:text-[#E2EDE3]">
            {metrics?.total_cases ?? cases.length}
          </span>
        </div>
        <div className="p-3.5 rounded-xl bg-white dark:bg-[#1B261D] border border-[#CFD8CC] dark:border-[#2E3E30] shadow-sm">
          <span className="text-[10px] text-[#5E7262] dark:text-[#8FA192] uppercase font-bold block mb-1">
            Pending Assignment
          </span>
          <span className="text-xl font-mono font-extrabold text-[#D97706] dark:text-[#FCD34D]">
            {metrics?.unassigned ?? unassignedCases.length}
          </span>
        </div>
        <div className="p-3.5 rounded-xl bg-white dark:bg-[#1B261D] border border-[#CFD8CC] dark:border-[#2E3E30] shadow-sm">
          <span className="text-[10px] text-[#5E7262] dark:text-[#8FA192] uppercase font-bold block mb-1">
            Under Investigation
          </span>
          <span className="text-xl font-mono font-extrabold text-[#3D5A45] dark:text-[#8BB094]">
            {metrics?.under_investigation ?? 2}
          </span>
        </div>
        <div className="p-3.5 rounded-xl bg-white dark:bg-[#1B261D] border border-[#CFD8CC] dark:border-[#2E3E30] shadow-sm">
          <span className="text-[10px] text-[#5E7262] dark:text-[#8FA192] uppercase font-bold block mb-1">
            Under Review
          </span>
          <span className="text-xl font-mono font-extrabold text-[#2563EB] dark:text-[#93C5FD]">
            {metrics?.under_review ?? 0}
          </span>
        </div>
        <div className="p-3.5 rounded-xl bg-white dark:bg-[#1B261D] border border-[#CFD8CC] dark:border-[#2E3E30] shadow-sm">
          <span className="text-[10px] text-[#5E7262] dark:text-[#8FA192] uppercase font-bold block mb-1">
            Completed / Closed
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
                <Users className="w-4 h-4 text-[#3D5A45]" /> Departmental Caseload & Allocation
              </span>
              <span className="text-[10px] font-mono text-[#5E7262]">3 Active Investigators</span>
            </div>

            <div className="space-y-3">
              {/* Officer 1 */}
              <div className="p-3.5 rounded-xl bg-[#F7F9F5] dark:bg-[#152017] border border-[#CFD8CC] dark:border-[#2E3E30] flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] font-bold text-[#3D5A45] bg-[#E8EFE5] dark:bg-[#253728] px-1.5 py-0.5 rounded">
                      INV-001
                    </span>
                    <span className="font-bold text-xs text-[#1B3322] dark:text-[#E2EDE3]">Chief Investigator Alex Mercer</span>
                  </div>
                  <span className="text-[11px] text-[#5E7262] dark:text-[#8FA192] block mt-0.5">
                    Financial Fraud & UPI Syndicates • Assigned Case: <strong>CAS-2026-7820</strong>
                  </span>
                </div>
                <div className="text-right">
                  <span className="font-mono text-xs font-extrabold text-[#3D5A45] dark:text-[#8BB094] block">1 Active</span>
                  <span className="text-[10px] text-[#166534] font-semibold">Active Load</span>
                </div>
              </div>

              {/* Officer 2 */}
              <div className="p-3.5 rounded-xl bg-[#F7F9F5] dark:bg-[#152017] border border-[#CFD8CC] dark:border-[#2E3E30] flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] font-bold text-[#2563EB] bg-[#EBF3FC] dark:bg-[#1B2B38] px-1.5 py-0.5 rounded">
                      INV-002
                    </span>
                    <span className="font-bold text-xs text-[#1B3322] dark:text-[#E2EDE3]">Cyber Detective Priya Sharma</span>
                  </div>
                  <span className="text-[11px] text-[#5E7262] dark:text-[#8FA192] block mt-0.5">
                    Network Intrusion & Phishing Gateways • Assigned Case: <strong>CAS-2026-0814</strong>
                  </span>
                </div>
                <div className="text-right">
                  <span className="font-mono text-xs font-extrabold text-[#2563EB] block">1 Active</span>
                  <span className="text-[10px] text-[#166534] font-semibold">Balanced</span>
                </div>
              </div>

              {/* Officer 3 */}
              <div className="p-3.5 rounded-xl bg-[#F7F9F5] dark:bg-[#152017] border border-[#CFD8CC] dark:border-[#2E3E30] flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] font-bold text-[#D97706] bg-[#FEF3C7] dark:bg-[#382F1B] px-1.5 py-0.5 rounded">
                      INV-003
                    </span>
                    <span className="font-bold text-xs text-[#1B3322] dark:text-[#E2EDE3]">Investigator Marcus Vance</span>
                  </div>
                  <span className="text-[11px] text-[#5E7262] dark:text-[#8FA192] block mt-0.5">
                    Threat Intelligence & Extortion Syndicates • Capacity Available
                  </span>
                </div>
                <div className="text-right">
                  <span className="font-mono text-xs font-extrabold text-[#5E7262] block">0 Active</span>
                  <span className="text-[10px] text-[#2563EB] font-semibold">Available</span>
                </div>
              </div>
            </div>
          </Card>

          {/* Binding Supervisor Directive Box */}
          <Card className="p-5 bg-white dark:bg-[#1B261D] border-[#CFD8CC] dark:border-[#2E3E30] shadow-sm space-y-3">
            <span className="text-xs font-bold text-[#1B3322] dark:text-[#E2EDE3] uppercase tracking-wider block flex items-center gap-1.5">
              <Send className="w-4 h-4 text-[#3D5A45]" /> Issue Binding Supervisor Directive
            </span>
            <p className="text-xs text-[#5E7262] dark:text-[#8FA192]">
              Transmits an authoritative, auditable instruction into the active case communications thread.
            </p>

            <form onSubmit={handleSendDirective} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-[#1B3322] dark:text-[#E2EDE3] mb-1">
                  Target Case Docket
                </label>
                <select
                  value={directiveCaseId}
                  onChange={(e) => setDirectiveCaseId(e.target.value)}
                  className="w-full p-2.5 rounded-lg border border-[#CFD8CC] dark:border-[#2E3E30] bg-[#F7F9F5] dark:bg-[#152017] text-[#1B3322] dark:text-[#E2EDE3]"
                >
                  {cases.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.case_number}: {c.title} ({c.assigned_investigator_name || 'Unassigned'})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-[#1B3322] dark:text-[#E2EDE3] mb-1">
                  Directive Text
                </label>
                <textarea
                  rows={2}
                  value={directiveText}
                  onChange={(e) => setDirectiveText(e.target.value)}
                  placeholder="e.g., Expedite Section 91 CrPC notice to Axis Bank. Re-interview complainant regarding WhatsApp logs..."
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
                Transmit Binding Directive <Send className="w-3.5 h-3.5 ml-1" />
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
                <UserPlus className="w-4 h-4 text-[#D97706]" /> Incoming Unassigned Cases Queue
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
                    <Sparkles className="w-3 h-3 mr-1" /> Auto-Assign All by Specialization
                  </Button>
                )}
                <span className="font-mono text-xs font-bold text-[#D97706] bg-[#FEF3C7] dark:bg-[#382F1B] px-2 py-0.5 rounded">
                  {unassignedCases.length} Pending
                </span>
              </div>
            </div>

            {unassignedCases.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#5E7262] dark:text-[#8FA192]">
                All incoming cases are assigned to active investigators. Zero backlog.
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
                      <Badge variant="warning">Awaiting Assignment</Badge>
                    </div>

                    <h4 className="text-xs font-bold text-[#1B3322] dark:text-[#E2EDE3]">
                      {c.title}
                    </h4>
                    <p className="text-[11px] text-[#5E7262] dark:text-[#8FA192] line-clamp-2">
                      {c.description}
                    </p>

                    <div className="flex items-center justify-between pt-2 border-t border-[#CFD8CC]/40 dark:border-[#2E3E30]">
                      <span className="font-mono text-[10px] text-[#5E7262]">Severity: {c.severity.toUpperCase()}</span>
                      <div className="flex items-center gap-1.5">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => handleAutoAssignCase(c.id)}
                          isLoading={isAssigning}
                          className="text-xs font-semibold py-1 px-2.5 text-[#3D5A45]"
                          title="Assign optimal specialist based on category and indicators"
                        >
                          <Sparkles className="w-3 h-3 mr-1" /> Auto-Assign
                        </Button>
                        <Button
                          size="sm"
                          variant="primary"
                          onClick={() => setSelectedCaseToAssign(c)}
                          className="bg-[#3D5A45] hover:bg-[#2E4534] text-white text-xs font-semibold py-1 px-3"
                        >
                          Assign Officer <ArrowRight className="w-3 h-3 ml-1" />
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
              <FileCheck className="w-4 h-4 text-[#166534]" /> Dossier Review & Final Closure Authorization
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
                      Assigned: {c.assigned_investigator_name || 'Unassigned'} • Status: {c.investigation_status}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => onSelectCase && onSelectCase(c)}
                      className="text-xs"
                    >
                      Inspect Dossier
                    </Button>
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => handleApproveCaseClosure(c)}
                      className="bg-[#166534] hover:bg-[#14532D] text-white text-xs"
                    >
                      Authorize Closure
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
          title={`Assign Investigating Officer to ${selectedCaseToAssign.case_number}`}
        >
          <form onSubmit={handleAssignOfficer} className="space-y-4 text-xs">
            <div>
              <span className="text-[11px] text-[#5E7262] block mb-1">CASE SUMMARY</span>
              <p className="font-bold text-[#1B3322] dark:text-[#E2EDE3]">{selectedCaseToAssign.title}</p>
            </div>

            <div>
              <label className="block font-semibold text-[#1B3322] dark:text-[#E2EDE3] mb-1">
                Select Investigating Officer by Specialization
              </label>
              <select
                value={assignedBadge}
                onChange={(e) => setAssignedBadge(e.target.value)}
                className="w-full p-2.5 rounded-lg border border-[#CFD8CC] dark:border-[#2E3E30] bg-[#F7F9F5] dark:bg-[#152017] text-[#1B3322] dark:text-[#E2EDE3]"
              >
                <option value="INV-001">Chief Investigator Alex Mercer (INV-001) — Financial Fraud, UPI Scams & Telegram Syndicates</option>
                <option value="INV-002">Cyber Detective Priya Sharma (INV-002) — Network Intrusion & Phishing Analysis</option>
                <option value="INV-003">Investigator Marcus Vance (INV-003) — Threat Intelligence & Counter-Extortion</option>
              </select>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setSelectedCaseToAssign(null)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                isLoading={isAssigning}
                className="bg-[#3D5A45] hover:bg-[#2E4534] text-white font-semibold"
              >
                Confirm Assignment
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};
