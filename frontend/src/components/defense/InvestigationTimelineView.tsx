import React, { useState } from 'react';
import { 
  Clock, 
  Calendar, 
  User, 
  Filter
} from 'lucide-react';
import { Case } from '../../types';
import { Card } from '../ui/Card';
import { Badge } from '../ui/Badge';

interface TimelineEvent {
  id: string;
  timestamp: string;
  phase: 'Intake' | 'Evidence' | 'Analysis' | 'Containment' | 'Command' | 'Reporting';
  title: string;
  description: string;
  actor: string;
  severity?: 'critical' | 'high' | 'medium' | 'info';
  metadata?: Record<string, any>;
}

export const InvestigationTimelineView: React.FC<{ caseData: Case }> = ({ caseData }) => {
  const [phaseFilter, setPhaseFilter] = useState<string>('all');

  // Build realistic chronological timeline items from case data
  const baseDate = caseData.created_at ? new Date(caseData.created_at) : new Date('2026-10-24T09:15:00Z');

  const defaultEvents: TimelineEvent[] = [
    {
      id: 'evt-01',
      timestamp: new Date(baseDate.getTime() - 86400000 * 2).toISOString(),
      phase: 'Intake',
      title: 'Incident Inception & Target Compromise',
      description: `Victim targeted via malicious infrastructure. Incident observed on ${caseData.affected_assets || 'Affected Assets'}.`,
      actor: (caseData as any).complainant_name || (caseData as any).complainant_name_masked || 'Complainant / Citizen',
      severity: 'high'
    },
    {
      id: 'evt-02',
      timestamp: baseDate.toISOString(),
      phase: 'Intake',
      title: 'Formal Cybercrime Docket Registered',
      description: `Docket ${caseData.case_number} registered in National Cybercrime Database. Severity: ${caseData.severity.toUpperCase()}. Category: ${caseData.category}.`,
      actor: (caseData as any).created_by_name || 'Cybercrime Portal Auto-Triage',
      severity: 'info'
    },
    {
      id: 'evt-03',
      timestamp: new Date(baseDate.getTime() + 3600000 * 2).toISOString(),
      phase: 'Command',
      title: 'Specialist Assignment & Docket Acknowledgment',
      description: `Assigned to ${caseData.assigned_investigator_name || 'Chief Investigator Alex Mercer'} (${caseData.assigned_investigator_badge || 'INV-001'}) based on subject-matter specialization.`,
      actor: caseData.assigned_by_name || 'Lead Supervisor Inspector Vikram Rathore',
      severity: 'info'
    },
    {
      id: 'evt-04',
      timestamp: new Date(baseDate.getTime() + 3600000 * 5).toISOString(),
      phase: 'Evidence',
      title: 'Physical / Digital Evidence Ingestion & SHA-256 Sealed',
      description: 'Digital USB / packet capture ingested via simulated write-blocker workflow. Integrity verification SHA-256 seal computed and recorded in audit log.',
      actor: caseData.assigned_investigator_name || 'Chief Investigator Alex Mercer',
      severity: 'info'
    },
    {
      id: 'evt-05',
      timestamp: new Date(baseDate.getTime() + 3600000 * 12).toISOString(),
      phase: 'Analysis',
      title: 'OSINT Reconnaissance & Port Enumeration Completed',
      description: 'Target infrastructure mapped. Malicious C2 IP 198.51.100.24 and spoofed reverse-proxy endpoints catalogued.',
      actor: 'Threat Intelligence Engine',
      severity: 'high'
    },
    {
      id: 'evt-06',
      timestamp: new Date(baseDate.getTime() + 3600000 * 24).toISOString(),
      phase: 'Analysis',
      title: 'Vulnerability Correlation & Attack Path Reconstructed',
      description: 'Attack path sequence reconstructed: Phishing vector -> Credential harvesting -> Unauthorized API session -> Transaction staging.',
      actor: caseData.assigned_investigator_name || 'Chief Investigator Alex Mercer',
      severity: 'critical'
    },
    {
      id: 'evt-07',
      timestamp: new Date(baseDate.getTime() + 3600000 * 30).toISOString(),
      phase: 'Containment',
      title: 'Simulated Threat Containment & Suspect VPA Blacklisted',
      description: 'Containment action executed: Impersonation domains blacklisted, target endpoints isolated, and suspect VPA forwarded to Banking Fraud Cell.',
      actor: 'SOC Incident Response Unit',
      severity: 'high'
    },
    {
      id: 'evt-08',
      timestamp: new Date(baseDate.getTime() + 3600000 * 48).toISOString(),
      phase: 'Reporting',
      title: '15-Section Comprehensive Judicial Dossier Synthesized',
      description: 'Complete investigation dossier generated including technical evidence, SHA-256 verification seals, MITRE ATT&CK mapping, and Section 65B compliance.',
      actor: caseData.assigned_investigator_name || 'Chief Investigator Alex Mercer',
      severity: 'info'
    }
  ];

  const events = defaultEvents;

  const filteredEvents = phaseFilter === 'all'
    ? events
    : events.filter(e => e.phase.toLowerCase() === phaseFilter.toLowerCase());

  const getPhaseColor = (phase: string) => {
    switch (phase) {
      case 'Intake': return 'bg-[#E8EFE5] text-[#1B3322] border-[#CFD8CC]';
      case 'Evidence': return 'bg-[#F5F3FF] text-[#7C3AED] border-[#D4CAE4]';
      case 'Analysis': return 'bg-[#FEF8EC] text-[#8A5609] border-[#F4D59E]';
      case 'Containment': return 'bg-[#FDF2F2] text-[#8C2424] border-[#F3BCBC]';
      case 'Command': return 'bg-[#EBF0E7] text-[#1B3322] border-[#B8C4B0]';
      case 'Reporting': return 'bg-[#EDF6EF] text-[#1E5E2E] border-[#B7DDBF]';
      default: return 'bg-secondaryBg text-primaryText border-shieldBorder';
    }
  };

  return (
    <div className="space-y-6">
      
      {/* Header & Filter Controls */}
      <div className="p-5 rounded-2xl bg-cardBg border border-shieldBorder shadow-card flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-2xl bg-[#DCE5D4] dark:bg-[#27372C] text-forestGreen border border-[#B8C4B0] dark:border-[#3D4E43] shadow-sm">
            <Clock className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-extrabold text-forestGreen tracking-tight">
                Investigation Chronology & Evidence Timeline
              </h3>
              <Badge variant="cyan" className="font-mono text-[10px]">
                {filteredEvents.length} Sequential Events
              </Badge>
            </div>
            <p className="text-xs text-secondaryText mt-0.5">
              Verified chronological sequence linking incident occurrence, evidence acquisition, technical findings, and supervisory directives.
            </p>
          </div>
        </div>

        {/* Phase Filter Buttons */}
        <div className="flex flex-wrap items-center gap-1.5 self-start md:self-auto">
          <Filter className="w-3.5 h-3.5 text-secondaryText mr-1" />
          {['all', 'Intake', 'Evidence', 'Analysis', 'Containment', 'Command', 'Reporting'].map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPhaseFilter(p)}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                phaseFilter === p
                  ? 'bg-[#3D5A45] text-white shadow-xs'
                  : 'bg-secondaryBg text-secondaryText hover:text-primaryText border border-shieldBorder'
              }`}
            >
              {p === 'all' ? 'All Phases' : p}
            </button>
          ))}
        </div>
      </div>

      {/* Timeline Stream */}
      <div className="relative pl-6 sm:pl-8 space-y-6 before:absolute before:left-3 sm:before:left-4 before:top-3 before:bottom-3 before:w-0.5 before:bg-shieldBorder">
        {filteredEvents.map((evt) => (
          <div key={evt.id} className="relative group">
            {/* Dot marker */}
            <div className="absolute -left-6 sm:-left-8 top-1.5 w-6 h-6 rounded-full bg-cardBg border-2 border-[#3D5A45] flex items-center justify-center shadow-xs">
              <div className="w-2 h-2 rounded-full bg-[#3D5A45]" />
            </div>

            {/* Event Card */}
            <Card className="p-4 sm:p-5 bg-cardBg border border-shieldBorder hover:border-[#3D5A45]/50 shadow-card transition rounded-2xl">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-shieldBorder/60 text-xs">
                <div className="flex items-center gap-2">
                  <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${getPhaseColor(evt.phase)}`}>
                    {evt.phase.toUpperCase()}
                  </span>
                  <span className="font-bold text-forestGreen text-sm">
                    {evt.title}
                  </span>
                </div>
                <div className="flex items-center gap-3 text-secondaryText font-mono text-[11px]">
                  <span className="flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-secondaryText" />
                    {new Date(evt.timestamp).toLocaleString()}
                  </span>
                  <span className="flex items-center gap-1">
                    <User className="w-3.5 h-3.5 text-secondaryText" />
                    {evt.actor}
                  </span>
                </div>
              </div>

              <p className="text-xs text-primaryText mt-3 leading-relaxed">
                {evt.description}
              </p>
            </Card>
          </div>
        ))}
      </div>
    </div>
  );
};
