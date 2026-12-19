import React, { useState, useEffect } from 'react';
import { 
  Shield, 
  Search, 
  Plus, 
  AlertTriangle, 
  CheckCircle2, 
  FileText, 
  MessageSquare, 
  Sparkles, 
  Activity, 
  CheckSquare, 
  ShieldAlert, 
  ShieldCheck,
  ArrowLeft, 
  User, 
  Calendar, 
  RefreshCw, 
  AlertCircle,
  ChevronRight,
  Briefcase,
  Share2,
  Clock,
  Network
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Case } from '../types';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { BrandLogo } from '../components/ui/BrandLogo';

import { NotificationDropdown } from '../components/defense/NotificationDropdown';
import { CaseFilesVault } from '../components/defense/CaseFilesVault';
import { CaseTasksManager } from '../components/defense/CaseTasksManager';
import { CaseCommunication } from '../components/defense/CaseCommunication';
import { CaseAIDocumentAnalysis } from '../components/defense/CaseAIDocumentAnalysis';
import { CaseReportManager } from '../components/defense/CaseReportManager';
import { SupervisorCaseModal } from '../components/defense/SupervisorCaseModal';
import { InvestigationProcess } from '../components/defense/InvestigationProcess';
import { SimulatedBadge } from '../components/ui/SimulatedBadge';
import { SOCAnalystWorkspace } from '../components/defense/SOCAnalystWorkspace';
import { SupervisorWorkspace } from '../components/defense/SupervisorWorkspace';
import { InternalStaffMessenger } from '../components/defense/InternalStaffMessenger';
import { PersonnelProfileCard } from '../components/layout/PersonnelProfileCard';
import { InvestigationTimelineView } from '../components/defense/InvestigationTimelineView';
import { CrossCaseIntelligenceView } from '../components/cases/CrossCaseIntelligenceView';

export const DefensePortal: React.FC = () => {
  const { user } = useAuth();

  const [cases, setCases] = useState<Case[]>([]);
  const [selectedCase, setSelectedCase] = useState<Case | null>(null);
  const [isLoadingCases, setIsLoadingCases] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [activeTab, setActiveTab] = useState<string>('overview');
  const [subView, setSubView] = useState<'cases' | 'soc' | 'supervisor' | 'internal_messages'>('cases');

  // Supervisor Case Creation Modal
  const [isSupervisorModalOpen, setIsSupervisorModalOpen] = useState<boolean>(false);

  // Status Transition Modal
  const [isStatusModalOpen, setIsStatusModalOpen] = useState<boolean>(false);
  const [newStatus, setNewStatus] = useState<string>('Investigation in Progress');
  const [statusReason, setStatusReason] = useState<string>('');
  const [isUpdatingStatus, setIsUpdatingStatus] = useState<boolean>(false);
  const [statusError, setStatusError] = useState<string | null>(null);

  // Containment Action state for Tab 8
  const [containmentTarget, setContainmentTarget] = useState<string>('');
  const [containmentAction, setContainmentAction] = useState<string>('isolate_endpoint');
  const [containmentSimulating, setContainmentSimulating] = useState<boolean>(false);
  const [containmentFeedback, setContainmentFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (user?.role === 'soc_analyst') {
      setSubView('soc');
    } else if (user?.role === 'supervisor') {
      setSubView('supervisor');
    } else {
      setSubView('cases');
    }
    fetchCases();
  }, [user]);

  const fetchCases = async () => {
    setIsLoadingCases(true);
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('threatshield_token');
      const res = await fetch('/api/cases?portal_type=cyber_defense', {
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) }
      });
      if (res.ok) {
        const data = await res.json();
        const caseList = data.cases || [];
        setCases(caseList);

        // Keep selected case synced
        if (selectedCase) {
          const updated = caseList.find((c: Case) => c.id === selectedCase.id);
          if (updated) setSelectedCase(updated);
        }
      }
    } catch (err) {
      console.error('Failed to load cases:', err);
    } finally {
      setIsLoadingCases(false);
    }
  };

  const handleSelectCaseById = async (caseId: string) => {
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('threatshield_token');
      const res = await fetch(`/api/cases/${caseId}`, {
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) }
      });
      if (res.ok) {
        const cdata = await res.json();
        setSelectedCase(cdata);
        setActiveTab('overview');
      }
    } catch (err) {
      console.error('Failed to open case from notification:', err);
    }
  };

  const handleAcknowledgeCase = async (caseId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('threatshield_token');
      const res = await fetch(`/api/cases/${caseId}/acknowledge`, {
        method: 'POST',
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) }
      });
      if (res.ok) {
        const data = await res.json();
        if (selectedCase && selectedCase.id === caseId) {
          setSelectedCase(data.case);
        }
        await fetchCases();
      }
    } catch (err) {
      console.error('Failed to acknowledge case:', err);
    }
  };

  const handleStatusUpdateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCase) return;
    if (!statusReason.trim()) {
      setStatusError('Mandatory audit justification reason is required.');
      return;
    }

    setIsUpdatingStatus(true);
    setStatusError(null);

    try {
      const token = localStorage.getItem('token') || localStorage.getItem('threatshield_token');
      const res = await fetch(`/api/cases/${selectedCase.id}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          status: newStatus,
          reason: statusReason.trim()
        })
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: 'Failed to update status' }));
        throw new Error(err.detail || 'Status update failed');
      }

      const data = await res.json();
      setSelectedCase(data.case);
      setIsStatusModalOpen(false);
      setStatusReason('');
      await fetchCases();
    } catch (err: any) {
      setStatusError(err.message || 'Status transition error');
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleSimulateContainment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCase || !containmentTarget.trim()) return;

    setContainmentSimulating(true);
    setContainmentFeedback(null);

    try {
      const token = localStorage.getItem('token') || localStorage.getItem('threatshield_token');
      const res = await fetch(`/api/cases/${selectedCase.id}/containment/simulate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          action_type: containmentAction,
          target: containmentTarget.trim(),
          notes: 'Simulated from the Findings & Containment tab'
        })
      });

      if (res.ok) {
        const data = await res.json();
        setContainmentFeedback(data.message || 'Simulated action saved to this case.');
        setContainmentTarget('');
        if (data.case) setSelectedCase(data.case);
        await fetchCases();
      }
    } catch (err) {
      console.error('Containment simulation error:', err);
    } finally {
      setContainmentSimulating(false);
    }
  };

  // Filter cases based on search and status
  const filteredCases = cases.filter(c => {
    const matchesSearch = 
      c.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.case_number.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (c.primary_suspect && c.primary_suspect.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (c.affected_assets && c.affected_assets.toLowerCase().includes(searchQuery.toLowerCase()));

    if (!matchesSearch) return false;

    if (statusFilter === 'all') return true;
    if (statusFilter === 'new') return c.investigation_status === 'Newly Assigned' || c.investigation_status === 'New';
    if (statusFilter === 'active') return c.investigation_status === 'Under Investigation' || c.investigation_status === 'Investigation in Progress' || c.investigation_status === 'Acknowledged' || c.investigation_status === 'Initial Assessment';
    if (statusFilter === 'awaiting') return c.investigation_status === 'Awaiting External Information' || c.investigation_status === 'Further Investigation Required';
    if (statusFilter === 'review') return c.investigation_status === 'Submitted for Supervisory Review';
    if (statusFilter === 'completed') return c.investigation_status === 'Completed' || c.investigation_status === 'Closed' || c.investigation_status === 'Investigation Completed';

    return true;
  });

  return (
    <div className="space-y-6 max-w-7xl mx-auto px-4 sm:px-6">
      
      {/* Top Header & Role Identity Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-5 rounded-2xl bg-cardBg border border-shieldBorder shadow-card">
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-2xl bg-[#DCE5D4] dark:bg-[#27372C] text-[#1B3322] dark:text-[#A8C7AF] border border-[#B8C4B0] dark:border-[#3D4E43] shadow-sm">
            <Shield className="w-7 h-7" />
          </div>
          <div>
            <div className="flex items-center gap-2 mb-1">
              <BrandLogo size="xs" showTagline={false} />
              <span className="text-secondaryText/40">•</span>
              <Badge variant="cyan" className="font-mono text-[10px]">
                {user?.role === 'soc_analyst' ? 'Tier-1 SOC' : user?.role === 'supervisor' ? 'Command Desk' : 'Lead Investigation'}
              </Badge>
            </div>
            <h1 className="text-xl sm:text-2xl font-brand font-extrabold text-forestGreen tracking-tight">
              {user?.role === 'soc_analyst'
                ? 'SOC Security Operations & Threat Triage'
                : user?.role === 'supervisor'
                ? 'Supervisory Command & Department Oversight'
                : 'AI Cyber Defense & Investigation Portal'}
            </h1>
            <p className="text-xs text-secondaryText mt-0.5">
              {user?.role === 'soc_analyst'
                ? 'Sample Alert Queue, Log Analysis & Escalation Practice'
                : user?.role === 'supervisor'
                ? 'Caseload Balancing, Officer Assignment, Directive Enforcement & Final Dossier Closure'
                : '12-Stage Guided Investigation, Evidence Vault, AI Co-Pilot & 15-Section Reporting'}
            </p>
          </div>
        </div>

        {/* User Identity & Notifications */}
        <div className="flex items-center gap-3 self-end md:self-auto">
          {/* Active User Pill */}
          <div className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-secondaryBg border border-shieldBorder text-xs shadow-sm">
            <div className="p-1.5 rounded-lg bg-[#DCE5D4] dark:bg-[#27372C] text-[#1B3322] dark:text-[#A8C7AF] border border-[#B8C4B0] dark:border-[#3D4E43]">
              <User className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-[10px] font-bold text-forestGreen">
                  {user?.badge_number || (user?.role === 'supervisor' ? 'SUP-001' : user?.role === 'soc_analyst' ? 'SOC-001' : 'INV-001')}
                </span>
                <span className="font-bold text-primaryText">
                  {user?.full_name || 'Chief Investigator Alex Mercer'}
                </span>
              </div>
              <span className="text-[10px] text-secondaryText font-mono uppercase block">
                {user?.department || (user?.role === 'supervisor' ? 'Supervisory Command' : user?.role === 'soc_analyst' ? 'SOC Operations Center' : 'Cyber Defense & Triage Unit')}
              </span>
            </div>
          </div>

          {/* Notification Bell Dropdown */}
          <NotificationDropdown onSelectCase={handleSelectCaseById} />
        </div>
      </div>

      {/* Authenticated Officer Credentials & Warrant Profile */}
      {user && (
        <PersonnelProfileCard 
          user={user} 
          onSelectCase={(id) => handleSelectCaseById(id)} 
        />
      )}

      {/* Workspace Sub-View Tabs (Role-Gated, when not viewing single case details) */}
      {!selectedCase && (
        <div className="flex flex-wrap items-center gap-2 border-b border-shieldBorder pb-3">
          {(user?.role === 'cyber_defense' || user?.role === 'investigator' || user?.role === 'supervisor' || user?.role === 'admin') && (
            <button
              type="button"
              onClick={() => setSubView('cases')}
              className={`px-3 sm:px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
                subView === 'cases'
                  ? 'bg-[#3D5A45] text-white shadow-sm'
                  : 'bg-cardBg border border-shieldBorder text-secondaryText hover:text-primaryText'
              }`}
            >
              <Briefcase className="w-4 h-4 shrink-0" />
              <span>Active Investigation Dockets ({cases.length})</span>
            </button>
          )}
          
          {(user?.role === 'soc_analyst' || user?.role === 'investigator' || user?.role === 'supervisor' || user?.role === 'admin') && (
            <button
              type="button"
              onClick={() => setSubView('soc')}
              className={`px-3 sm:px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
                subView === 'soc'
                  ? 'bg-[#3D5A45] text-white shadow-sm'
                  : 'bg-cardBg border border-shieldBorder text-secondaryText hover:text-primaryText'
              }`}
            >
              <Activity className="w-4 h-4 shrink-0" />
              <span>SOC Security Monitoring & Ingress</span>
            </button>
          )}

          {(user?.role === 'supervisor' || user?.role === 'admin') && (
            <button
              type="button"
              onClick={() => setSubView('supervisor')}
              className={`px-3 sm:px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
                subView === 'supervisor'
                  ? 'bg-[#3D5A45] text-white shadow-sm'
                  : 'bg-cardBg border border-shieldBorder text-secondaryText hover:text-primaryText'
              }`}
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>Supervisory Command Desk</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setSubView('internal_messages')}
            className={`px-3 sm:px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 sm:ml-auto ${
              subView === 'internal_messages'
                ? 'bg-[#3D5A45] text-white shadow-sm'
                : 'bg-cardBg border border-shieldBorder text-secondaryText hover:text-primaryText'
            }`}
          >
            <MessageSquare className="w-4 h-4 shrink-0" />
            <span>Internal Staff Channel</span>
          </button>
        </div>
      )}

      {/* Render Selected Sub-View with RBAC enforcement */}
      {!selectedCase && subView === 'soc' && (user?.role === 'soc_analyst' || user?.role === 'investigator' || user?.role === 'supervisor' || user?.role === 'admin') && <SOCAnalystWorkspace />}
      {!selectedCase && subView === 'supervisor' && (user?.role === 'supervisor' || user?.role === 'admin') && (
        <SupervisorWorkspace onSelectCase={setSelectedCase} onRefreshCases={fetchCases} />
      )}
      {!selectedCase && subView === 'internal_messages' && <InternalStaffMessenger />}

      {/* ========================================================================= */}
      {/* VIEW MODE 1: CASE LIST VIEW */}
      {/* ========================================================================= */}
      {!selectedCase && subView === 'cases' && (
        <div className="space-y-6">
          {/* Controls Bar: Search, Filters, and New Case button */}
          <div className="p-4 rounded-2xl bg-cardBg border border-shieldBorder shadow-card flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
            
            {/* Search Input */}
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-secondaryText absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by case #, title, suspect, or asset..."
                className="w-full pl-9 pr-4 py-2 rounded-xl bg-inputBg border border-shieldBorder text-xs text-primaryText focus:outline-none focus:border-electricCyan"
              />
            </div>

            {/* Filter Pills */}
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {[
                { id: 'all', label: 'All Cases' },
                { id: 'new', label: 'Newly Assigned' },
                { id: 'active', label: 'Under Investigation' },
                { id: 'awaiting', label: 'Awaiting Info' },
                { id: 'review', label: 'Under Review' },
                { id: 'completed', label: 'Completed' }
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setStatusFilter(f.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${
                    statusFilter === f.id
                      ? 'bg-electricCyan/20 text-electricCyan border border-electricCyan/40'
                      : 'bg-secondaryBg text-secondaryText hover:text-primaryText border border-transparent'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {/* Register New Case Button */}
            <Button
              variant="primary"
              size="sm"
              onClick={() => setIsSupervisorModalOpen(true)}
              className="text-xs font-semibold flex items-center gap-1.5 shrink-0"
            >
              <Plus className="w-4 h-4" /> Register & Assign Case
            </Button>
          </div>

          {/* Cases List Grid */}
          {isLoadingCases ? (
            <div className="py-24 text-center text-secondaryText text-xs">
              <RefreshCw className="w-8 h-8 animate-spin mx-auto mb-2 text-electricCyan" />
              Loading cybercrime investigation cases...
            </div>
          ) : filteredCases.length === 0 ? (
            <div className="py-20 text-center text-secondaryText text-xs border border-dashed border-shieldBorder/80 rounded-2xl bg-cardBg p-12">
              <Briefcase className="w-12 h-12 mx-auto mb-3 opacity-30 text-electricCyan" />
              <h3 className="text-base font-bold text-primaryText mb-1">No matching cases found</h3>
              <p className="text-secondaryText max-w-md mx-auto mb-4">
                {searchQuery || statusFilter !== 'all'
                  ? 'No cases match your active search or status filter. Try clearing filters.'
                  : 'No cybercrime cases are registered. Use the button above to register and assign a case.'}
              </p>
              <Button
                variant="primary"
                size="sm"
                onClick={() => setIsSupervisorModalOpen(true)}
              >
                Register New Case
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredCases.map((c) => {
                const isPendingAck = c.acknowledgement_status === 'pending';
                const isUrgent = c.severity === 'critical' || c.severity === 'high';

                return (
                  <div
                    key={c.id}
                    onClick={() => {
                      setSelectedCase(c);
                      setActiveTab('overview');
                    }}
                    className={`p-5 rounded-2xl bg-cardBg border border-shieldBorder hover:border-electricCyan/50 shadow-card hover:shadow-lg transition cursor-pointer flex flex-col justify-between group ${
                      isPendingAck ? 'ring-1 ring-amber-500/30' : ''
                    }`}
                  >
                    <div>
                      {/* Top Badges */}
                      <div className="flex items-center justify-between gap-2 mb-2.5">
                        <span className="font-mono text-xs font-bold text-electricCyan group-hover:underline">
                          {c.case_number}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <Badge
                            variant={isUrgent ? 'critical' : 'neutral'}
                            className="text-[9px] py-0 px-1.5"
                          >
                            {c.severity}
                          </Badge>
                          {isPendingAck && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[9px] font-extrabold uppercase animate-pulse">
                              Pending Receipt
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Title & Description */}
                      <h3 className="text-sm font-bold text-primaryText group-hover:text-electricCyan transition mb-1.5 line-clamp-1">
                        {c.title}
                      </h3>
                      <p className="text-xs text-secondaryText line-clamp-2 leading-relaxed mb-4 font-normal">
                        {c.description || 'No incident narrative recorded.'}
                      </p>

                      {/* Status & Category */}
                      <div className="space-y-1.5 pb-4 border-b border-shieldBorder/50 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] text-secondaryText">Status:</span>
                          <span className="font-semibold text-primaryText text-[11px]">
                            {c.investigation_status || 'New'}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] text-secondaryText">Category:</span>
                          <span className="text-secondaryText font-mono text-[10px] truncate max-w-44">
                            {c.category?.replace(/_/g, ' ') || 'Cybercrime'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Footer Info & Action */}
                    <div className="pt-3 space-y-3">
                      <div className="flex items-center justify-between text-[10px] text-secondaryText font-mono">
                        <span className="flex items-center gap-1">
                          <User className="w-3 h-3 text-electricCyan" />
                          {c.assigned_investigator_name || c.assigned_investigator || 'Alex Mercer'}
                        </span>
                        {c.due_date && (
                          <span className="flex items-center gap-1 text-amber-400">
                            <Calendar className="w-3 h-3" /> Due: {c.due_date}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        {isPendingAck && (
                          <button
                            type="button"
                            onClick={(e) => handleAcknowledgeCase(c.id, e)}
                            className="text-xs px-2.5 py-1 rounded-lg bg-statusYellowBg hover:bg-statusYellowBorder/30 text-statusYellowText border border-statusYellowBorder font-semibold transition"
                          >
                            ⚡ Acknowledge
                          </button>
                        )}
                        <span className="text-xs text-electricCyan font-semibold flex items-center gap-1 ml-auto group-hover:translate-x-1 transition-transform">
                          Open Dossier <ChevronRight className="w-3.5 h-3.5" />
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* VIEW MODE 2: ACTIVE CASE WORKSPACE */}
      {/* ========================================================================= */}
      {selectedCase && (
        <div className="space-y-6 animate-in fade-in duration-150">
          
          {/* Workspace Header & Quick Actions */}
          <div className="p-5 rounded-2xl bg-cardBg border border-shieldBorder shadow-card space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedCase(null)}
                  className="p-2 rounded-xl bg-secondaryBg hover:bg-cardBg border border-shieldBorder text-secondaryText hover:text-primaryText transition flex items-center gap-1 text-xs font-semibold"
                >
                  <ArrowLeft className="w-4 h-4" /> Back to Cases
                </button>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-bold text-electricCyan">{selectedCase.case_number}</span>
                    <Badge variant={selectedCase.severity === 'critical' ? 'critical' : 'cyan'}>
                      {selectedCase.severity}
                    </Badge>
                    <Badge variant="violet">
                      {selectedCase.category?.replace(/_/g, ' ')}
                    </Badge>
                  </div>
                  <h2 className="text-lg font-extrabold text-primaryText tracking-tight mt-1">
                    {selectedCase.title}
                  </h2>
                </div>
              </div>

              {/* Status Indicator & Update Button */}
              <div className="flex items-center gap-2 self-end sm:self-auto">
                <div className="text-right">
                  <span className="text-[10px] text-secondaryText uppercase tracking-wider block font-semibold">
                    Investigation Status
                  </span>
                  <div className="font-bold text-xs text-primaryText">
                    {selectedCase.investigation_status || 'New'}
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setNewStatus(selectedCase.investigation_status || 'Investigation in Progress');
                    setIsStatusModalOpen(true);
                  }}
                  className="text-xs font-semibold"
                >
                  Update Status
                </Button>
              </div>
            </div>

            {/* Acknowledgement Alert Banner if pending */}
            {selectedCase.acknowledgement_status === 'pending' && (
              <div className="p-4 rounded-xl bg-statusYellowBg border-2 border-statusYellowBorder text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-in fade-in">
                <div className="flex items-center gap-2.5">
                  <AlertTriangle className="w-5 h-5 text-statusYellowText shrink-0" />
                  <div>
                    <span className="font-bold text-statusYellowText block text-xs">
                      Formal Case Assignment Pending Acknowledgment
                    </span>
                    <span className="text-secondaryText">
                      Assigned to {selectedCase.assigned_investigator_name || 'Chief Investigator Alex Mercer'} by Supervisor {selectedCase.assigned_by_name || 'Inspector Vikram Rathore'}. Acknowledge receipt to initiate operational triage.
                    </span>
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => handleAcknowledgeCase(selectedCase.id)}
                  className="shrink-0 text-xs font-bold"
                >
                  ⚡ Acknowledge Case Receipt
                </Button>
              </div>
            )}

            {/* 12 Tabs Bar */}
            <div className="flex items-center gap-1 overflow-x-auto pt-2 border-t border-shieldBorder/60 text-xs scrollbar-none">
              {[
                { id: 'overview', label: '1. Case Overview', icon: FileText },
                { id: 'info', label: '2. Case Information', icon: Briefcase },
                { id: 'timeline', label: '3. Investigation Timeline', icon: Clock },
                { id: 'files', label: '4. Files & Evidence Vault', icon: ShieldCheck },
                { id: 'communication', label: '5. Communication', icon: MessageSquare },
                { id: 'ai', label: '6. AI Investigative Assistant', icon: Sparkles },
                { id: 'process', label: '7. Investigation Process', icon: Share2 },
                { id: 'intelligence', label: '8. Evidence Graph & Intelligence', icon: Network },
                { id: 'tasks', label: '9. Tasks & Follow-ups', icon: CheckSquare },
                { id: 'findings', label: '10. Findings & Containment', icon: ShieldAlert },
                { id: 'reports', label: '11. Investigation Report', icon: FileText },
                { id: 'activity', label: '12. Activity & Audit', icon: Activity }
              ].map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`px-3 py-2 rounded-xl text-xs font-semibold transition shrink-0 flex items-center gap-1.5 ${
                      isActive
                        ? 'bg-[#EBF0E7] dark:bg-[#222C25] text-forestGreen border border-[#B8C4B0] dark:border-[#3D4E43] font-bold shadow-sm'
                        : 'text-secondaryText hover:text-primaryText hover:bg-secondaryBg/40 border border-transparent'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* ========================================================================= */}
          {/* TAB 1: CASE OVERVIEW */}
          {/* ========================================================================= */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* Metrics Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <Card className="p-4 bg-cardBg border-shieldBorder">
                  <span className="text-[10px] text-secondaryText uppercase tracking-wider font-semibold">Priority Severity</span>
                  <div className="text-base font-extrabold text-primaryText mt-1 capitalize">{selectedCase.severity}</div>
                  <span className="text-[10px] text-secondaryText font-mono">SOC Escalation Tier</span>
                </Card>

                <Card className="p-4 bg-cardBg border-shieldBorder">
                  <span className="text-[10px] text-secondaryText uppercase tracking-wider font-semibold">Assigned Investigator</span>
                  <div className="text-xs font-bold text-primaryText mt-1 truncate">
                    {selectedCase.assigned_investigator_name || selectedCase.assigned_investigator || 'Alex Mercer'}
                  </div>
                  <span className="text-[10px] text-shieldSuccess font-mono">Lead Forensic Examiner</span>
                </Card>

                <Card className="p-4 bg-cardBg border-shieldBorder">
                  <span className="text-[10px] text-secondaryText uppercase tracking-wider font-semibold">Supervisor Authority</span>
                  <div className="text-xs font-bold text-primaryText mt-1 truncate">
                    {selectedCase.assigned_by_name || 'Lead Supervisor Inspector Vikram Rathore'}
                  </div>
                  <span className="text-[10px] text-statusYellowText font-mono">Supervisory Command</span>
                </Card>

                <Card className="p-4 bg-cardBg border-shieldBorder">
                  <span className="text-[10px] text-secondaryText uppercase tracking-wider font-semibold">Statutory Due Date</span>
                  <div className="text-xs font-bold text-primaryText mt-1 font-mono">
                    {selectedCase.due_date || 'No statutory limit'}
                  </div>
                  <span className="text-[10px] text-secondaryText font-mono">Judicial Deadline</span>
                </Card>
              </div>

              {/* Status Audit History Timeline */}
              <div className="p-5 rounded-2xl bg-cardBg border border-shieldBorder shadow-card space-y-3">
                <div className="flex items-center gap-2 pb-2 border-b border-shieldBorder">
                  <Activity className="w-5 h-5 text-electricCyan" />
                  <h3 className="text-sm font-bold text-primaryText uppercase tracking-wider">
                    Investigation Status Audit Trail
                  </h3>
                </div>

                <div className="space-y-3 pt-2">
                  {selectedCase.status_history && selectedCase.status_history.length > 0 ? (
                    selectedCase.status_history.map((hist: any, i: number) => (
                      <div key={i} className="p-3 rounded-xl bg-secondaryBg/30 border border-shieldBorder/60 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 text-xs">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-primaryText">{hist.changed_by}</span>
                            <span className="text-secondaryText text-[11px]">transitioned status to</span>
                            <Badge variant="cyan">{hist.to_status}</Badge>
                          </div>
                          <p className="text-secondaryText text-[11px] leading-relaxed italic">
                            “{hist.reason}”
                          </p>
                        </div>
                        <span className="text-[10px] text-secondaryText font-mono shrink-0">
                          {new Date(hist.timestamp).toLocaleString()}
                        </span>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-secondaryText">No status transitions recorded yet.</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 2: CASE INFORMATION */}
          {/* ========================================================================= */}
          {activeTab === 'info' && (
            <div className="p-6 rounded-2xl bg-cardBg border border-shieldBorder shadow-card space-y-5">
              <div>
                <h3 className="text-sm font-bold text-primaryText uppercase tracking-wider mb-2">
                  Incident Narrative & Crime Dossier
                </h3>
                <p className="text-xs sm:text-sm text-secondaryText leading-relaxed whitespace-pre-wrap bg-secondaryBg/30 p-4 rounded-xl border border-shieldBorder">
                  {selectedCase.description || 'No detailed narrative provided.'}
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="p-4 rounded-xl bg-secondaryBg/20 border border-shieldBorder space-y-2">
                  <span className="font-bold text-primaryText uppercase text-[11px] block">Impacted Systems & Assets</span>
                  <p className="text-secondaryText font-mono">{selectedCase.affected_assets || 'None specified'}</p>
                </div>

                <div className="p-4 rounded-xl bg-secondaryBg/20 border border-shieldBorder space-y-2">
                  <span className="font-bold text-primaryText uppercase text-[11px] block">Primary Suspect / Actor Profile</span>
                  <p className="text-secondaryText font-mono">{selectedCase.primary_suspect || 'Unknown threat syndicate'}</p>
                </div>
              </div>

              {/* Suspect Identifiers */}
              <div className="p-4 rounded-xl bg-secondaryBg/40 border border-shieldBorder space-y-3 text-xs">
                <span className="font-bold text-primaryText uppercase text-[11px] block">
                  Suspect Forensic Identifiers
                </span>
                {selectedCase.suspect_identifiers && Object.keys(selectedCase.suspect_identifiers).length > 0 ? (
                  <pre className="text-[11px] font-mono text-secondaryText p-3 rounded-lg bg-inputBg border border-shieldBorder/40 overflow-x-auto">
                    {JSON.stringify(selectedCase.suspect_identifiers, null, 2)}
                  </pre>
                ) : (
                  <p className="text-secondaryText">No explicit identifiers logged.</p>
                )}
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 3: INVESTIGATION TIMELINE */}
          {/* ========================================================================= */}
          {activeTab === 'timeline' && (
            <InvestigationTimelineView caseData={selectedCase} />
          )}

          {/* ========================================================================= */}
          {/* TAB 4: FILES & VAULT */}
          {/* ========================================================================= */}
          {activeTab === 'files' && (
            <CaseFilesVault caseId={selectedCase.id} onFilesChanged={fetchCases} />
          )}

          {/* ========================================================================= */}
          {/* TAB 5: COMMUNICATION */}
          {/* ========================================================================= */}
          {activeTab === 'communication' && (
            <CaseCommunication
              caseId={selectedCase.id}
              currentUserRole={user?.role}
              currentUserName={user?.full_name}
            />
          )}

          {/* ========================================================================= */}
          {/* TAB 6: AI ASSISTANT */}
          {/* ========================================================================= */}
          {activeTab === 'ai' && (
            <CaseAIDocumentAnalysis
              caseId={selectedCase.id}
              caseNumber={selectedCase.case_number}
            />
          )}

          {/* ========================================================================= */}
          {/* TAB 7: INVESTIGATION PROCESS (12 GUIDED STAGES) */}
          {/* ========================================================================= */}
          {activeTab === 'process' && (
            <InvestigationProcess
              caseData={selectedCase}
              onCaseUpdated={(up) => {
                setSelectedCase(up);
                fetchCases();
              }}
              onNavigateToTab={(t) => setActiveTab(t)}
            />
          )}

          {/* ========================================================================= */}
          {/* TAB 8: CROSS-CASE INTELLIGENCE & EVIDENCE GRAPH */}
          {/* ========================================================================= */}
          {activeTab === 'intelligence' && (
            <CrossCaseIntelligenceView activeCaseId={selectedCase.id} />
          )}

          {/* ========================================================================= */}
          {/* TAB 7: ACTIVITY */}
          {/* ========================================================================= */}
          {activeTab === 'activity' && (
            <div className="p-6 rounded-2xl bg-cardBg border border-shieldBorder shadow-card space-y-4">
              <h3 className="text-sm font-bold text-primaryText uppercase tracking-wider">
                Chronological Case Activity Log
              </h3>
              <div className="space-y-3">
                {selectedCase.status_history?.map((h: any, idx: number) => (
                  <div key={idx} className="p-3 rounded-xl bg-secondaryBg/20 border border-shieldBorder flex items-start gap-3 text-xs">
                    <Activity className="w-4 h-4 text-electricCyan shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold text-primaryText">{h.changed_by}:</span>{' '}
                      <span className="text-secondaryText">{h.reason}</span>
                      <div className="text-[10px] text-secondaryText font-mono mt-1">
                        {new Date(h.timestamp).toLocaleString()}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 8: TASKS & FOLLOW-UPS */}
          {/* ========================================================================= */}
          {activeTab === 'tasks' && (
            <CaseTasksManager
              caseId={selectedCase.id}
              assignedInvestigatorName={selectedCase.assigned_investigator_name || selectedCase.assigned_investigator}
              onTasksChanged={fetchCases}
            />
          )}

          {/* ========================================================================= */}
          {/* TAB 9: FINDINGS & CONTAINMENT */}
          {/* ========================================================================= */}
          {activeTab === 'findings' && (
            <div className="space-y-6">
              {/* Containment Lab */}
              <div className="p-6 rounded-2xl bg-cardBg border border-shieldBorder shadow-card space-y-4">
                <div className="flex items-center gap-2 pb-2 border-b border-shieldBorder">
                  <ShieldAlert className="w-5 h-5 text-electricCyan" />
                  <div>
                    <h3 className="text-sm font-bold text-primaryText uppercase tracking-wider flex flex-wrap items-center gap-2">
                      Containment Practice <SimulatedBadge />
                    </h3>
                    <p className="text-[11px] text-secondaryText">
                      Practise choosing a containment action. It is saved to this case, but nothing is blocked or isolated on any real system.
                    </p>
                  </div>
                </div>

                {containmentFeedback && (
                  <div className="p-3 rounded-lg bg-statusGreenBg border border-statusGreenBorder text-xs text-statusGreenText flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{containmentFeedback}</span>
                  </div>
                )}

                <form onSubmit={handleSimulateContainment} className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-primaryText mb-1">Containment Action</label>
                      <select
                        value={containmentAction}
                        onChange={(e) => setContainmentAction(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText focus:outline-none focus:border-electricCyan"
                      >
                        <option value="isolate_endpoint">Isolate Host Endpoint</option>
                        <option value="block_ip">Block Suspect IP Address</option>
                        <option value="sinkhole_domain">Issue DNS Sinkhole</option>
                        <option value="revoke_session">Revoke Compromised Credentials</option>
                      </select>
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-primaryText mb-1">Target Identifier</label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={containmentTarget}
                          onChange={(e) => setContainmentTarget(e.target.value)}
                          placeholder="e.g., 198.51.100.22, update-syncer-corp.net, or Host-PROD-DB-01"
                          className="flex-1 px-3 py-2 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText focus:outline-none focus:border-electricCyan font-mono"
                          required
                        />
                        <Button
                          type="submit"
                          variant="primary"
                          size="sm"
                          isLoading={containmentSimulating}
                          className="shrink-0 text-xs font-semibold"
                        >
                          Run Simulation
                        </Button>
                      </div>
                    </div>
                  </div>
                </form>

                {/* History */}
                {selectedCase.containment_history && selectedCase.containment_history.length > 0 && (
                  <div className="pt-3 border-t border-shieldBorder space-y-2">
                    <span className="font-bold text-[11px] text-primaryText uppercase tracking-wider flex flex-wrap items-center gap-2">
                      Simulated Containment Actions ({selectedCase.containment_history.length}) <SimulatedBadge />
                    </span>
                    <div className="space-y-2">
                      {selectedCase.containment_history.map((c: any, i: number) => (
                        <div key={i} className="p-2.5 rounded-lg bg-secondaryBg/40 border border-shieldBorder flex items-center justify-between text-xs font-mono">
                          <span className="text-electricCyan font-bold uppercase">{c.action_type}</span>
                          <span className="text-primaryText">{c.target}</span>
                          <span className="text-secondaryText text-[10px]">{new Date(c.timestamp).toLocaleString()}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 10: INVESTIGATION REPORT */}
          {/* ========================================================================= */}
          {activeTab === 'reports' && (
            <CaseReportManager
              caseId={selectedCase.id}
              caseData={selectedCase}
              currentUserRole={user?.role}
              onCaseUpdated={(up) => {
                setSelectedCase(up);
                fetchCases();
              }}
            />
          )}

        </div>
      )}

      {/* ========================================================================= */}
      {/* MODALS */}
      {/* ========================================================================= */}

      {/* Supervisor Case Creation Modal */}
      {isSupervisorModalOpen && (
        <SupervisorCaseModal
          isOpen={isSupervisorModalOpen}
          onClose={() => setIsSupervisorModalOpen(false)}
          onCaseCreated={(newCase) => {
            fetchCases();
            setSelectedCase(newCase);
            setActiveTab('overview');
          }}
          supervisorName={user?.full_name || 'Lead Supervisor Inspector Vikram Rathore'}
        />
      )}

      {/* Status Transition Modal */}
      {isStatusModalOpen && (
        <Modal
          isOpen={isStatusModalOpen}
          onClose={() => setIsStatusModalOpen(false)}
          title="Update Investigation Status & Record Audit Reason"
        >
          <form onSubmit={handleStatusUpdateSubmit} className="space-y-4">
            {statusError && (
              <div className="p-3 rounded-lg bg-statusRedBg border border-statusRedBorder text-xs text-statusRedText flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{statusError}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-primaryText mb-1">Target Status</label>
              <select
                value={newStatus}
                onChange={(e) => setNewStatus(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText focus:outline-none focus:border-electricCyan"
              >
                <option value="Newly Assigned">Newly Assigned</option>
                <option value="Acknowledged">Acknowledged</option>
                <option value="Initial Assessment">Initial Assessment</option>
                <option value="Investigation in Progress">Investigation in Progress</option>
                <option value="Awaiting External Information">Awaiting External Information</option>
                <option value="Further Investigation Required">Further Investigation Required</option>
                <option value="Submitted for Supervisory Review">Submitted for Supervisory Review</option>
                {(user?.role === 'supervisor' || user?.role === 'admin') && (
                  <>
                    <option value="Completed">Completed (Supervisory Authorization)</option>
                    <option value="Closed">Closed (Statutory Closure)</option>
                  </>
                )}
              </select>
              {(user?.role === 'cyber_defense' || user?.role === 'investigator') && (
                <div className="mt-2 p-2.5 rounded-lg bg-[#E8EFE5] dark:bg-[#1E2B21] border border-[#CFD8CC] dark:border-[#2F4233] text-[11px] text-[#3D5A45] dark:text-[#8BB094] flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    Final case completion and statutory closure requires supervisory authorization by <strong>Lead Supervisor Inspector Vikram Rathore (SUP-001)</strong>. Investigators should select <em>Submitted for Supervisory Review</em>.
                  </span>
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-primaryText mb-1">
                Mandatory Operational Justification Reason <span className="text-shieldCritical">*</span>
              </label>
              <textarea
                value={statusReason}
                onChange={(e) => setStatusReason(e.target.value)}
                placeholder="Audit justification: e.g., All C2 IP traffic has been mapped and confirmed; transitioning to evidence analysis."
                rows={4}
                className="w-full px-3 py-2 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText focus:outline-none focus:border-electricCyan resize-none"
                required
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-shieldBorder">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setIsStatusModalOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                isLoading={isUpdatingStatus}
              >
                Confirm Status Transition
              </Button>
            </div>
          </form>
        </Modal>
      )}

    </div>
  );
};
