import React, { useState, useEffect } from 'react';
import { Rich } from '../ui/Rich';
import { useTranslation } from 'react-i18next';
import { 
  CheckCircle2, 
  Circle, 
  Clock, 
  AlertTriangle, 
  Shield, 
  Search, 
  Cpu, 
  Activity, 
  Share2, 
  ListOrdered, 
  FileCheck, 
  Lock, 
  CheckSquare, 
  ChevronRight, 
  Play, 
  Server
} from 'lucide-react';
import { Case } from '../../types';
import { CrossCaseIntelligenceView } from '../cases/CrossCaseIntelligenceView';
import { Badge } from '../ui/Badge';
import { SimulatedBadge } from '../ui/SimulatedBadge';
import { Button } from '../ui/Button';
import { useLabel, currentLang } from '../../i18n';

interface InvestigationProcessProps {
  caseData: Case;
  onCaseUpdated: (updatedCase: Case) => void;
  onNavigateToTab?: (tabId: string) => void;
}

interface StageMeta {
  id: number;
  title: string;
  shortDesc: string;
  icon: React.ElementType;
}

const STAGES: StageMeta[] = [
  { id: 1, title: 'Initial Assessment & Triage', shortDesc: 'Scope verification, entity extraction, triage priority', icon: Shield },
  { id: 2, title: 'Reconnaissance', shortDesc: 'Sample open-source research', icon: Search },
  { id: 3, title: 'Port Scanning', shortDesc: 'Simulated probe with sample results', icon: Server },
  { id: 4, title: 'Enumeration', shortDesc: 'Sample services and endpoints', icon: Cpu },
  { id: 5, title: 'Vulnerability Analysis', shortDesc: 'Example vulnerabilities', icon: AlertTriangle },
  { id: 6, title: 'Attack Path Mapping', shortDesc: 'Sample attack chain graph', icon: Share2 },
  { id: 7, title: 'Evidence Correlation', shortDesc: 'Cross-case indicator matching, contradiction checking', icon: Activity },
  { id: 8, title: 'Timeline Reconstruction', shortDesc: 'Order of events in the incident', icon: Clock },
  { id: 9, title: 'Investigation Findings', shortDesc: 'Sample findings', icon: ListOrdered },
  { id: 10, title: 'Containment & Recommendations', shortDesc: 'Example containment steps', icon: Lock },
  { id: 11, title: 'Supervisory Review', shortDesc: 'Sample supervisor review', icon: CheckSquare },
  { id: 12, title: 'Final Report & Closure', shortDesc: 'Closure checklist and case report', icon: FileCheck },
];

// Stages whose content below is invented
const SAMPLE_STAGES = [2, 3, 4, 5, 6, 9, 10, 11, 12];

/** Cuts on whole letters, so a Telugu or Hindi letter never loses its vowel sign. */
const shorten = (text: string, max: number) => {
  const letters = text.match(/\P{M}\p{M}*/gu) ?? [];
  return letters.length > max ? `${letters.slice(0, max - 1).join('')}…` : text;
};

export const InvestigationProcess: React.FC<InvestigationProcessProps> = ({
  caseData,
  onCaseUpdated,
  onNavigateToTab
}) => {
  const label = useLabel();
  const { t } = useTranslation();
  const [activeStageId, setActiveStageId] = useState<number>(1);
  const [stagesState, setStagesState] = useState<Record<string, any>>(
    caseData.investigation_process_stages || {}
  );
  const [isUpdating, setIsUpdating] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Stage 3 Port Scan state
  const [scanTarget, setScanTarget] = useState<string>(
    (caseData.suspect_identifiers?.c2_ips && caseData.suspect_identifiers.c2_ips[0]) || '198.51.100.22'
  );
  const [portRange, setPortRange] = useState<string>('20-443, 8080, 8443');
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [scanResults, setScanResults] = useState<any[]>(
    caseData.port_scan_results || [
      { port: 22, protocol: 'TCP', state: 'open', service: 'SSH', banner: 'OpenSSH 8.9p1 Ubuntu' },
      { port: 80, protocol: 'TCP', state: 'open', service: 'HTTP', banner: 'nginx/1.18.0 (Phishing Lure)' },
      { port: 443, protocol: 'TCP', state: 'open', service: 'HTTPS', banner: 'TLSv1.3 Let\'s Encrypt' },
      { port: 8080, protocol: 'TCP', state: 'filtered', service: 'HTTP-Proxy', banner: 'Custom C2 Gateway' },
    ]
  );

  // Stage 6 Graph selected node
  const [selectedNode, setSelectedNode] = useState<any | null>({
    id: 'n1',
    label: 'Victim Infrastructure',
    type: 'victim',
    details: 'Corporate Workstation (Host: FIN-WS-09). Primary ingress point via spearphish lure.',
    firstSeen: '2026-10-24 09:14:22 UTC',
    ip: '10.0.4.15',
    risk: 'Compromised Asset'
  });

  // Stage 8 Timeline items
  const [timelineItems] = useState<any[]>(
    caseData.incident_timeline || [
      { id: 1, time: '2026-10-24 09:12:00', event: 'Phishing email delivered with malicious PDF lure', source: 'Mail Gateway Log', status: 'Sample' },
      { id: 2, time: '2026-10-24 09:14:22', event: 'Victim opened attachment; macro triggered PowerShell droplet', source: 'Endpoint EDR Log', status: 'Sample' },
      { id: 3, time: '2026-10-24 09:15:05', event: 'DNS query sent to update-syncer-corp.net', source: 'DNS Resolver Log', status: 'Sample' },
      { id: 4, time: '2026-10-24 09:16:30', event: 'HTTPS C2 beacon established to 198.51.100.22:8080', source: 'Firewall NetFlow', status: 'Sample' },
      { id: 5, time: '2026-10-24 09:45:10', event: 'Unauthorized wire transfer request routed to mule UPI account', source: 'Banking Audit Trail', status: 'Sample' },
    ]
  );

  useEffect(() => {
    if (caseData.investigation_process_stages) {
      setStagesState(caseData.investigation_process_stages);
    }
    if (caseData.port_scan_results && caseData.port_scan_results.length > 0) {
      setScanResults(caseData.port_scan_results);
    }
  }, [caseData]);

  const updateStageOnServer = async (stageId: number, status: string) => {
    setIsUpdating(true);
    setFeedback(null);
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('threatshield_token');
      const res = await fetch(`/api/cases/${caseData.id}/investigation-process/stage_${stageId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Accept-Language': currentLang(), Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ status })
      });

      if (res.ok) {
        const json = await res.json();
        const stages = { ...stagesState, [json.stage_key]: json.stage };
        setStagesState(stages);
        setFeedback(t('process.stageMarkedAs', { stageId, status: label(status) }));
        onCaseUpdated({ ...caseData, investigation_process_stages: stages });
      } else {
        const err = await res.json().catch(() => ({ detail: t('process.failedToUpdateStage') }));
        setFeedback(t('process.errorUpdatingStage', { detail: err.detail }));
      }
    } catch (e: any) {
      setFeedback(t('process.networkError', { message: e.message }));
    } finally {
      setIsUpdating(false);
    }
  };

  // Sample output: nothing is contacted, so the result is not saved to the case
  const handleRunPortScan = () => {
    setIsScanning(true);
    try {
      const simulatedScan = [
        { port: 21, protocol: 'TCP', state: 'closed', service: 'FTP', banner: 'None' },
        { port: 22, protocol: 'TCP', state: 'open', service: 'SSH', banner: 'OpenSSH 8.9p1 Ubuntu' },
        { port: 80, protocol: 'TCP', state: 'open', service: 'HTTP', banner: 'nginx/1.18.0 (Host: ' + scanTarget + ')' },
        { port: 443, protocol: 'TCP', state: 'open', service: 'HTTPS', banner: 'TLSv1.3 Active' },
        { port: 3306, protocol: 'TCP', state: 'filtered', service: 'MySQL', banner: 'Access Denied from Unauthorized IP' },
        { port: 8080, protocol: 'TCP', state: 'open', service: 'HTTP-Alt', banner: 'CobaltStrike / Custom C2 Listener' },
      ];
      setScanResults(simulatedScan);
      setFeedback(t('process.simulatedProbeNote'));
    } finally {
      setIsScanning(false);
    }
  };

  const getStageStatus = (stageId: number): 'completed' | 'in_progress' | 'pending' => {
    const s = stagesState[`stage_${stageId}`];
    // Default stage content has no last_updated_by: only a status set by a person counts
    const status = s?.last_updated_by ? String(s.status).toLowerCase().replace(' ', '_') : '';
    if (status === 'completed' || status === 'in_progress') return status;
    if (stageId === 1) return 'in_progress';
    return 'pending';
  };

  const activeStage = STAGES.find(s => s.id === activeStageId) || STAGES[0];
  const activeStatus = getStageStatus(activeStageId);
  const isSampleStage = SAMPLE_STAGES.includes(activeStageId) || (activeStageId === 8 && !caseData.incident_timeline);

  // Attack Path Graph Nodes
  const graphNodes = [
    { id: 'n1', label: 'Victim Infrastructure', type: 'victim', x: 70, y: 150, details: 'Corporate Workstation (FIN-WS-09). Target of initial phish lure.', ip: '10.0.4.15', risk: 'Compromised Asset' },
    { id: 'n2', label: 'Spearphish Email Lure', type: 'lure', x: 230, y: 70, details: 'Invoice_Overdue_Oct2026.pdf with embedded malicious macro URL.', ip: 'smtp.mail-relayer.net', risk: 'Delivery Vector' },
    { id: 'n3', label: 'Domain update-syncer-corp.net', type: 'domain', x: 230, y: 230, details: 'Typosquatted domain hosted on bulletproof Russian ASN.', ip: '198.51.100.22', risk: 'Adversary Infrastructure' },
    { id: 'n4', label: 'Primary C2 Node (198.51.100.22)', type: 'c2', x: 420, y: 150, details: 'C2 Listener on TCP/8080 receiving periodic heartbeat beaconing.', ip: '198.51.100.22:8080', risk: 'High Severity Threat' },
    { id: 'n5', label: 'Mule VPA (quickrefunder99@okaxis)', type: 'mule', x: 610, y: 150, details: 'Beneficiary payment account for fraudulent diversion of funds.', ip: 'NPCI / Axis Bank Node', risk: 'Lien Target' },
  ];

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="p-5 rounded-2xl bg-cardBg border border-shieldBorder shadow-card flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-[#DCE5D4] dark:bg-[#27372C] text-[#1B3322] dark:text-[#A8C7AF] border border-[#B8C4B0] dark:border-[#3D4E43]">
              <Share2 className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-forestGreen">
                {t('process.12StageCybercrimeInvestigationProcess')}
              </h2>
              <p className="text-xs text-secondaryText">
                {t('process.guidedTrainingWorkflowForCase', { case_number: caseData.case_number })}
              </p>
            </div>
          </div>
        </div>

        {/* Progress meter */}
        <div className="flex items-center gap-3">
          <div className="text-right">
            <span className="text-[10px] text-secondaryText font-mono uppercase tracking-wider block">{t('process.completedStages')}</span>
            <span className="text-sm font-extrabold text-forestGreen font-mono">
              {STAGES.filter(s => getStageStatus(s.id) === 'completed').length} / 12
            </span>
          </div>
          <div className="w-24 h-2 rounded-full bg-secondaryBg overflow-hidden border border-shieldBorder">
            <div 
              className="h-full bg-[#344C38] dark:bg-[#789A80] transition-all duration-300"
              style={{
                width: `${(STAGES.filter(s => getStageStatus(s.id) === 'completed').length / 12) * 100}%`
              }}
            />
          </div>
        </div>
      </div>

      {feedback && (
        <div className="p-3 rounded-xl bg-statusGreenBg/30 border border-statusGreenBorder text-xs text-statusGreenText flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
            <span>{feedback}</span>
          </div>
          <button onClick={() => setFeedback(null)} className="text-secondaryText hover:text-primaryText font-bold">×</button>
        </div>
      )}

      {/* Main Grid: Left Stage Navigator (1-12) & Right Stage Console */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        
        {/* Left Column: 12-Stage Step Navigator */}
        <div className="lg:col-span-4 p-4 rounded-2xl bg-cardBg border border-shieldBorder shadow-card space-y-2">
          <div className="pb-2 border-b border-shieldBorder text-xs font-bold text-secondaryText uppercase tracking-wider">
            {t('process.investigationStages')}
          </div>
          <div className="space-y-1 max-h-[680px] overflow-y-auto pr-1">
            {STAGES.map((s) => {
              const status = getStageStatus(s.id);
              const isActive = activeStageId === s.id;
              const Icon = s.icon;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setActiveStageId(s.id)}
                  className={`w-full text-left p-3 rounded-xl transition border flex items-center justify-between gap-3 text-xs ${
                    isActive
                      ? 'bg-secondaryBg text-primaryText border-[#344C38] dark:border-[#789A80] shadow-sm font-semibold'
                      : 'bg-cardBg hover:bg-secondaryBg/40 border-transparent text-secondaryText hover:text-primaryText'
                  }`}
                >
                  <div className="flex items-center gap-2.5 truncate">
                    <span className={`p-1.5 rounded-lg shrink-0 ${
                      status === 'completed'
                        ? 'bg-[#EDF6EF] dark:bg-[#16271B] text-[#1E5E2E] dark:text-[#8BC79A]'
                        : isActive
                        ? 'bg-[#DCE5D4] dark:bg-[#27372C] text-[#1B3322] dark:text-[#A8C7AF]'
                        : 'bg-secondaryBg text-secondaryText'
                    }`}>
                      <Icon className="w-4 h-4" />
                    </span>
                    <div className="truncate">
                      <div className="font-semibold truncate flex items-center gap-1.5">
                        <span className="font-mono text-[11px] text-secondaryText">{`S${s.id}.`}</span>
                        <span className="truncate">{label(s.title)}</span>
                      </div>
                      <div className="text-[10px] text-secondaryText truncate">{label(s.shortDesc)}</div>
                    </div>
                  </div>

                  <div className="shrink-0">
                    {status === 'completed' ? (
                      <CheckCircle2 className="w-4 h-4 text-[#1E5E2E] dark:text-[#8BC79A]" />
                    ) : status === 'in_progress' ? (
                      <div className="w-2 h-2 rounded-full bg-[#344C38] dark:bg-[#789A80] animate-pulse" />
                    ) : (
                      <Circle className="w-3.5 h-3.5 text-secondaryText/40" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Column: Stage Details & Interactive Tools */}
        <div className="lg:col-span-8 p-6 rounded-2xl bg-cardBg border border-shieldBorder shadow-card space-y-6">
          
          {/* Stage Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-shieldBorder">
            <div className="flex items-center gap-3">
              <span className="p-2.5 rounded-xl bg-[#DCE5D4] dark:bg-[#27372C] text-[#1B3322] dark:text-[#A8C7AF] border border-[#B8C4B0] dark:border-[#3D4E43]">
                <activeStage.icon className="w-6 h-6" />
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-mono font-bold text-forestGreen">{t('process.stageOf12', { id: activeStage.id })}</span>
                  <Badge variant={activeStatus === 'completed' ? 'success' : activeStatus === 'in_progress' ? 'cyan' : 'neutral'}>
                    {label(activeStatus)}
                  </Badge>
                  {isSampleStage && <SimulatedBadge />}
                </div>
                <h3 className="text-lg font-extrabold text-primaryText mt-0.5">
                  {label(activeStage.title)}
                </h3>
              </div>
            </div>

            {/* Quick Actions */}
            <div className="flex items-center gap-2">
              {activeStatus !== 'completed' ? (
                <Button
                  size="sm"
                  variant="primary"
                  isLoading={isUpdating}
                  onClick={() => updateStageOnServer(activeStage.id, 'completed')}
                  className="text-xs font-semibold"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 mr-1" />{' '}{t('process.markStageCompleted')}
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="secondary"
                  isLoading={isUpdating}
                  onClick={() => updateStageOnServer(activeStage.id, 'in_progress')}
                  className="text-xs"
                >
                  {t('process.reopenStage')}
                </Button>
              )}
            </div>
          </div>

          {isSampleStage && (
            <p className="p-3 rounded-xl bg-statusYellowBg border border-statusYellowBorder text-xs text-statusYellowText">
              {t('process.theDetailsInThisStageAre')}
            </p>
          )}

          {/* STAGE 1: INITIAL ASSESSMENT & TRIAGE */}
          {activeStageId === 1 && (
            <div className="space-y-4 text-xs">
              <p className="text-secondaryText leading-relaxed">
                {t('process.verifyJurisdictionFormalIntakeClassificationAffected')}
              </p>
              
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-secondaryBg/30 border border-shieldBorder space-y-2">
                  <span className="font-bold text-primaryText block uppercase text-[11px]">{t('process.primaryVictimEntity')}</span>
                  <p className="text-secondaryText font-mono">
                    {caseData.complaint_reference_id ? t('process.citizenComplainantRef', { complaint_reference_id: caseData.complaint_reference_id }) : t('common.noDataRecorded')}
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-secondaryBg/30 border border-shieldBorder space-y-2">
                  <span className="font-bold text-primaryText block uppercase text-[11px]">{t('process.statutoryCategory')}</span>
                  <p className="text-secondaryText font-mono">
                    {t('process.categoryWithPriority', { category: label(caseData.category) || t('common.noDataRecorded'), severity: label(caseData.severity) })}
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-secondaryBg/20 border border-shieldBorder space-y-3">
                <span className="font-bold text-primaryText block uppercase text-[11px]">{t('process.triageActionPlan')}</span>
                <ul className="list-disc list-inside space-y-1.5 text-secondaryText leading-relaxed">
                  <li>{t('process.isolatePerimeterSegmentsAssociatedWithKnown')}</li>
                  <li>{t('process.verifyWriteBlockIntegrityOfAll')}</li>
                  <li>{t('process.extractNetworkIndicatorsIpsDomainsHashes')}</li>
                  <li>{t('process.fileStatutoryComplianceDisclosuresWithRegulatory')}</li>
                </ul>
              </div>
            </div>
          )}

          {/* STAGE 2: RECONNAISSANCE */}
          {activeStageId === 2 && (
            <div className="space-y-4 text-xs">
              <p className="text-secondaryText leading-relaxed">
                {t('process.whatOpenSourceResearchOnA')}
              </p>

              <div className="border border-shieldBorder rounded-xl overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-secondaryBg text-secondaryText border-b border-shieldBorder text-[11px]">
                    <tr>
                      <th className="p-3">{t('common.indicator')}</th>
                      <th className="p-3">{t('process.type')}</th>
                      <th className="p-3">{t('process.sourceIntelligenceFinding')}</th>
                      <th className="p-3">{t('process.riskLevel')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-shieldBorder font-mono">
                    <tr>
                      <td className="p-3 text-primaryText font-bold">198.51.100.22</td>
                      <td className="p-3 text-secondaryText">{t('process.ipv4C2')}</td>
                      <td className="p-3 text-secondaryText">{t('process.as44122BulletproofHostingStPetersburg')}</td>
                      <td className="p-3"><Badge variant="critical">{t('process.critical')}</Badge></td>
                    </tr>
                    <tr>
                      <td className="p-3 text-primaryText font-bold">{t('common.updateSyncerCorpNet')}</td>
                      <td className="p-3 text-secondaryText">{t('process.domain')}</td>
                      <td className="p-3 text-secondaryText">{t('process.registered3DaysBeforeIncidentVia')}</td>
                      <td className="p-3"><Badge variant="critical">{t('process.critical')}</Badge></td>
                    </tr>
                    <tr>
                      <td className="p-3 text-primaryText font-bold">{t('common.quickrefunder99Okaxis')}</td>
                      <td className="p-3 text-secondaryText">{t('process.upiVpa')}</td>
                      <td className="p-3 text-secondaryText">{t('process.beneficiaryWalletLinkedToMultipleCyber')}</td>
                      <td className="p-3"><Badge variant="warning">{t('common.high2')}</Badge></td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* STAGE 3: PORT SCANNING */}
          {activeStageId === 3 && (
            <div className="space-y-4 text-xs">
              <p className="text-secondaryText leading-relaxed">
                {t('process.practiseReadingAPortScanNo')}
              </p>

              {/* Scope control */}
              <div className="p-4 rounded-xl bg-secondaryBg/30 border border-shieldBorder space-y-3">
                <div className="flex items-center gap-2 text-statusYellowText font-semibold text-[11px] uppercase">
                  <AlertTriangle className="w-4 h-4" />
                  {t('process.simulationOnlyTheTargetIsNot')}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] text-secondaryText mb-1">{t('process.targetHostIp')}</label>
                    <input
                      type="text"
                      value={scanTarget}
                      onChange={(e) => setScanTarget(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-secondaryText mb-1">{t('process.portRange')}</label>
                    <input
                      type="text"
                      value={portRange}
                      onChange={(e) => setPortRange(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText font-mono"
                    />
                  </div>
                  <div className="flex items-end">
                    <Button
                      variant="primary"
                      size="sm"
                      isLoading={isScanning}
                      onClick={handleRunPortScan}
                      className="w-full text-xs font-semibold gap-1.5"
                    >
                      <Play className="w-3.5 h-3.5" />{' '}{t('process.runSimulatedProbe')}
                    </Button>
                  </div>
                </div>
              </div>

              {/* Port scan results table */}
              <div className="border border-shieldBorder rounded-xl overflow-hidden">
                <div className="p-3 bg-secondaryBg border-b border-shieldBorder flex items-center justify-between">
                  <span className="font-bold text-primaryText text-[11px] uppercase flex flex-wrap items-center gap-2">{t('process.sampleProbeResults', { count: scanResults.length })}{' '}<SimulatedBadge /></span>
                  <span className="text-[10px] text-secondaryText font-mono">{t('process.target', { scanTarget })}</span>
                </div>
                <table className="w-full text-left text-xs">
                  <thead className="bg-secondaryBg/40 text-secondaryText border-b border-shieldBorder text-[10px] font-mono uppercase">
                    <tr>
                      <th className="p-2.5">{t('process.port')}</th>
                      <th className="p-2.5">{t('process.proto')}</th>
                      <th className="p-2.5">{t('process.state')}</th>
                      <th className="p-2.5">{t('process.service')}</th>
                      <th className="p-2.5">{t('process.bannerFootprint')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-shieldBorder font-mono">
                    {scanResults.map((r, i) => (
                      <tr key={i} className="hover:bg-secondaryBg/20">
                        <td className="p-2.5 font-bold text-electricCyan">{r.port}</td>
                        <td className="p-2.5 text-secondaryText">{r.protocol}</td>
                        <td className="p-2.5">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            r.state === 'open' ? 'bg-emerald-500/15 text-emerald-400' : 'bg-secondaryBg text-secondaryText'
                          }`}>
                            {label(r.state)}
                          </span>
                        </td>
                        <td className="p-2.5 text-primaryText">{r.service}</td>
                        <td className="p-2.5 text-secondaryText text-[11px] truncate max-w-xs">{label(r.banner)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* STAGE 4: ENUMERATION */}
          {activeStageId === 4 && (
            <div className="space-y-4 text-xs">
              <p className="text-secondaryText leading-relaxed">
                {t('process.whatACloserLookAtA')}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-secondaryBg/30 border border-shieldBorder space-y-2">
                  <span className="font-bold text-primaryText block uppercase text-[11px]">{t('process.httpHttpsEndpoints')}</span>
                  <ul className="space-y-1 font-mono text-[11px] text-secondaryText">
                    <li>{t('process.getAuthLoginPhishingCredentialCollector')}</li>
                    <li>{t('process.postApiV1HeartbeatC2Beacon')}</li>
                    <li>{t('process.getDownloadDropperBinStage2')}</li>
                  </ul>
                </div>

                <div className="p-4 rounded-xl bg-secondaryBg/30 border border-shieldBorder space-y-2">
                  <span className="font-bold text-primaryText block uppercase text-[11px]">{t('process.tlsSslCertificateData')}</span>
                  <p className="font-mono text-[11px] text-secondaryText">
                    {t('process.cnUpdateSyncerCorpNet')}<br />
                    {t('process.issuerLetsEncryptR3')}<br />
                    {t('process.sansUpdateSyncerCorpNetC2')}<br />
                    {t('process.serial04A21899Ff')}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* STAGE 5: VULNERABILITY ANALYSIS */}
          {activeStageId === 5 && (
            <div className="space-y-4 text-xs">
              <p className="text-secondaryText leading-relaxed">
                {t('process.twoPubliclyKnownVulnerabilitiesShownAs')}
              </p>

              <div className="space-y-3">
                <div className="p-4 rounded-xl bg-secondaryBg/30 border border-shieldBorder flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-electricCyan text-xs">{t('process.cve202421413')}</span>
                      <Badge variant="critical">{t('process.cvss98')}</Badge>
                      <span className="text-secondaryText text-[11px]">{t('process.microsoftOutlookMonikerVulnerability')}</span>
                    </div>
                    <p className="text-secondaryText text-[11px] mt-1">
                      {t('process.enablesRemoteCodeExecutionViaPreview')}
                    </p>
                  </div>
                  <Button size="sm" variant="secondary" className="text-xs shrink-0">{t('process.remediationPatch')}</Button>
                </div>

                <div className="p-4 rounded-xl bg-secondaryBg/30 border border-shieldBorder flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-electricCyan text-xs">{t('process.cve202338831')}</span>
                      <Badge variant="critical">{t('process.cvss78')}</Badge>
                      <span className="text-secondaryText text-[11px]">{t('process.winrarFileExtensionSpoofing')}</span>
                    </div>
                    <p className="text-secondaryText text-[11px] mt-1">
                      {t('process.exploitsFileExtensionParsingInsideZip')}
                    </p>
                  </div>
                  <Button size="sm" variant="secondary" className="text-xs shrink-0">{t('process.remediationPatch')}</Button>
                </div>
              </div>
            </div>
          )}

          {/* STAGE 6: ATTACK PATH MAPPING (INTERACTIVE GRAPH) */}
          {activeStageId === 6 && (
            <div className="space-y-4 text-xs">
              <div className="flex items-center justify-between">
                <p className="text-secondaryText">
                  {t('process.sampleAttackChainClickANode')}
                </p>
                <div className="flex items-center gap-3 text-[10px] font-mono">
                  <span className="flex items-center gap-1.5 text-secondaryText">
                    <span className="w-3 h-1 bg-[#3D5A45] dark:bg-[#789A80] rounded inline-block" />{' '}{t('process.directStep')}
                  </span>
                  <span className="flex items-center gap-1.5 text-secondaryText">
                    <span className="w-3 h-1 bg-[#8A5609] dark:bg-[#E2B65F] rounded inline-block" />{' '}{t('process.assumedStep')}
                  </span>
                </div>
              </div>

              {/* Interactive SVG Diagram */}
              <div className="p-4 rounded-2xl bg-secondaryBg/30 border border-shieldBorder relative overflow-hidden min-h-[300px]">
                <svg className="w-full h-64">
                  {/* Connecting Edges */}
                  {/* n1 (victim) -> n2 (lure) */}
                  <line x1="120" y1="150" x2="200" y2="90" stroke="currentColor" className="text-[#3D5A45] dark:text-[#789A80]" strokeWidth="2.5" />
                  {/* n2 (lure) -> n3 (domain) */}
                  <line x1="280" y1="90" x2="280" y2="200" stroke="currentColor" className="text-[#3D5A45] dark:text-[#789A80]" strokeWidth="2.5" />
                  {/* n3 (domain) -> n4 (C2) */}
                  <line x1="330" y1="230" x2="420" y2="170" stroke="currentColor" className="text-[#3D5A45] dark:text-[#789A80]" strokeWidth="2.5" />
                  {/* n4 (C2) -> n5 (mule) : Inferred */}
                  <line x1="500" y1="150" x2="600" y2="150" stroke="currentColor" className="text-[#8A5609] dark:text-[#E2B65F]" strokeWidth="2" strokeDasharray="5 4" />

                  {/* Render Nodes */}
                  {graphNodes.map((n) => {
                    const isSelected = selectedNode?.id === n.id;
                    const fillColor = n.type === 'victim' ? '#3D5A45' : n.type === 'c2' ? '#8C2424' : n.type === 'mule' ? '#8A5609' : '#5D5179';
                    return (
                      <g key={n.id} onClick={() => setSelectedNode(n)} className="cursor-pointer">
                        <circle
                          cx={n.x + 30}
                          cy={n.y}
                          r={isSelected ? 22 : 18}
                          fill={fillColor}
                          fillOpacity={0.25}
                          stroke={fillColor}
                          strokeWidth={isSelected ? 3 : 2}
                          className="transition-all"
                        />
                        <text
                          x={n.x + 30}
                          y={n.y + 4}
                          textAnchor="middle"
                          fill="currentColor"
                          className="text-primaryText font-mono"
                          fontSize="9"
                          fontWeight="bold"
                        >
                          {n.id.toUpperCase()}
                        </text>
                        <text
                          x={n.x + 30}
                          y={n.y + 32}
                          textAnchor="middle"
                          fill="currentColor"
                          className="text-secondaryText font-mono"
                          fontSize="9"
                        >
                          {shorten(label(n.label), 18)}
                        </text>
                      </g>
                    );
                  })}
                </svg>

                {/* Selected Node Inspector Drawer */}
                {selectedNode && (
                  <div className="mt-4 p-4 rounded-xl bg-cardBg border border-shieldBorder space-y-2 animate-in fade-in">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-forestGreen text-xs">{selectedNode.id.toUpperCase()}: {label(selectedNode.label)}</span>
                        <Badge variant="cyan">{label(selectedNode.risk)}</Badge>
                      </div>
                      <span className="text-[10px] text-secondaryText font-mono">{t('process.nodeType', { type: label(selectedNode.type) })}</span>
                    </div>
                    <p className="text-secondaryText text-xs leading-relaxed">{label(selectedNode.details)}</p>
                    <div className="flex flex-wrap gap-4 pt-1 text-[11px] font-mono text-secondaryText border-t border-shieldBorder/60">
                      <span><strong>{t('process.networkIp')}</strong> {selectedNode.ip}</span>
                      {selectedNode.firstSeen && <span><strong>{t('process.firstSeenSample')}</strong> {label(selectedNode.firstSeen)}</span>}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* STAGE 7: EVIDENCE CORRELATION */}
          {activeStageId === 7 && <CrossCaseIntelligenceView activeCaseId={caseData.id} />}

          {/* STAGE 8: TIMELINE RECONSTRUCTION */}
          {activeStageId === 8 && (
            <div className="space-y-4 text-xs">
              <p className="text-secondaryText leading-relaxed">
                {t('process.orderOfEventsInTheIncident')}
              </p>

              <div className="border border-shieldBorder rounded-xl overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-secondaryBg text-secondaryText border-b border-shieldBorder text-[10px] font-mono uppercase">
                    <tr>
                      <th className="p-3">{t('process.timestampUtc')}</th>
                      <th className="p-3">{t('process.observedEvent')}</th>
                      <th className="p-3">{t('process.sourceEvidence')}</th>
                      <th className="p-3">{t('common.status')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-shieldBorder font-mono">
                    {timelineItems.map((item) => (
                      <tr key={item.id} className="hover:bg-secondaryBg/20">
                        <td className="p-3 text-secondaryText font-bold">{item.time}</td>
                        <td className="p-3 text-primaryText font-sans">{label(item.event)}</td>
                        <td className="p-3 text-secondaryText">{label(item.source)}</td>
                        <td className="p-3">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            item.status === 'Verified' ? 'bg-emerald-500/15 text-emerald-400' : 'bg-statusYellowBg text-statusYellowText'
                          }`}>
                            {label(item.status)}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* STAGE 9: INVESTIGATION FINDINGS */}
          {activeStageId === 9 && (
            <div className="space-y-4 text-xs">
              <p className="text-secondaryText leading-relaxed">
                {t('process.howFindingsCouldBeWrittenUp')}
              </p>

              <div className="p-4 rounded-xl bg-secondaryBg/30 border border-shieldBorder space-y-3">
                <span className="font-bold text-primaryText block uppercase text-[11px]">{t('process.sampleFindings')}</span>
                <ul className="space-y-2 text-secondaryText leading-relaxed">
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>{t('process.spearphishingDeliveryExecutedViaDecoyPdf')}</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>{t('process.theEvidenceFilesStillMatchThe')}</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>{t('process.adversaryInfrastructureIdentifiedOnBulletproofHosting')}</span>
                  </li>
                </ul>
              </div>
            </div>
          )}

          {/* STAGE 10: CONTAINMENT & RECOMMENDATIONS */}
          {activeStageId === 10 && (
            <div className="space-y-4 text-xs">
              <p className="text-secondaryText leading-relaxed">
                {t('process.stepsATeamCouldTakeThreatshield')}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-secondaryBg/30 border border-shieldBorder space-y-2">
                  <span className="font-bold text-primaryText block uppercase text-[11px]">{t('process.exampleCountermeasures')}</span>
                  <div className="space-y-1.5 font-mono text-[11px]">
                    <div className="p-2 rounded bg-cardBg border border-shieldBorder text-emerald-400 flex items-center justify-between">
                      <span>{t('process.dropIp1985110022')}</span>
                      <span className="text-[10px] text-secondaryText">{t('process.example')}</span>
                    </div>
                    <div className="p-2 rounded bg-cardBg border border-shieldBorder text-emerald-400 flex items-center justify-between">
                      <span>{t('process.sinkholeUpdateSyncerCorpNet')}</span>
                      <span className="text-[10px] text-secondaryText">{t('process.example')}</span>
                    </div>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-secondaryBg/30 border border-shieldBorder space-y-2">
                  <span className="font-bold text-primaryText block uppercase text-[11px]">{t('process.contactingTheBank')}</span>
                  <p className="text-secondaryText leading-relaxed">
                    <Rich text={t('process.askTheBankToFreeze', { upi: 'quickrefunder99@okaxis' })} />
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* STAGE 11: SUPERVISORY REVIEW */}
          {activeStageId === 11 && (
            <div className="space-y-4 text-xs">
              <p className="text-secondaryText leading-relaxed">
                {t('process.whatASupervisorsReviewNoteCould')}
              </p>

              <div className="p-4 rounded-xl bg-secondaryBg/30 border border-shieldBorder space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-primaryText block uppercase text-[11px]">{t('process.sampleReviewNote')}</span>
                  <Badge variant="neutral">{t('process.notASignOff')}</Badge>
                </div>
                <div className="p-3 rounded-lg bg-cardBg border border-shieldBorder text-secondaryText leading-relaxed italic">
                  {t('process.pleaseCheckTheIndicatorsAgainstThe')}
                </div>
                <div className="flex justify-between items-center text-[10px] text-secondaryText font-mono">
                  <span>{t('process.exampleTextNotWrittenByA')}</span>
                </div>
              </div>
            </div>
          )}

          {/* STAGE 12: FINAL REPORT & CLOSURE */}
          {activeStageId === 12 && (
            <div className="space-y-4 text-xs">
              <p className="text-secondaryText leading-relaxed">
                {t('process.thingsToCheckBeforeClosingA')}
              </p>

              <div className="p-4 rounded-xl bg-secondaryBg/30 border border-shieldBorder space-y-3">
                <span className="font-bold text-primaryText block uppercase text-[11px]">{t('process.practiceClosureChecklist')}</span>
                <div className="space-y-2">
                  <label className="flex items-center gap-2 text-primaryText">
                    <input type="checkbox" className="rounded border-shieldBorder text-electricCyan" />
                    <span>{t('process.checkThatEveryEvidenceFileStill')}</span>
                  </label>
                  <label className="flex items-center gap-2 text-primaryText">
                    <input type="checkbox" className="rounded border-shieldBorder text-electricCyan" />
                    <span>{t('process.checkTheAttackPathAndIndicators')}</span>
                  </label>
                  <label className="flex items-center gap-2 text-primaryText">
                    <input type="checkbox" className="rounded border-shieldBorder text-electricCyan" />
                    <span>{t('process.checkThatContainmentAndBankRequests')}</span>
                  </label>
                  <label className="flex items-center gap-2 text-primaryText">
                    <input type="checkbox" className="rounded border-shieldBorder text-electricCyan" />
                    <span>{t('process.getTheSupervisorsApproval')}</span>
                  </label>
                </div>
              </div>

              {onNavigateToTab && (
                <div className="p-4 rounded-xl bg-[#EBF0E7] dark:bg-[#222C25] border border-shieldBorder flex items-center justify-between gap-3">
                  <div>
                    <h4 className="font-bold text-forestGreen">{t('process.proceedToFinalJudicialReport')}</h4>
                    <p className="text-secondaryText text-[11px]">
                      {t('process.accessTheFull15SectionJudicial')}
                    </p>
                  </div>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => onNavigateToTab('reports')}
                    className="shrink-0 text-xs font-semibold gap-1.5"
                  >
                    {t('process.openTab10Reports')}{' '}<ChevronRight className="w-3.5 h-3.5" />
                  </Button>
                </div>
              )}
            </div>
          )}

          {/* Navigation between stages */}
          <div className="flex items-center justify-between pt-4 border-t border-shieldBorder">
            <Button
              size="sm"
              variant="secondary"
              disabled={activeStageId === 1}
              onClick={() => setActiveStageId(prev => Math.max(1, prev - 1))}
              className="text-xs"
            >
              {t('process.previousStage')}
            </Button>
            <div className="text-[11px] text-secondaryText font-mono">
              {t('process.stageOf122', { activeStageId })}
            </div>
            <Button
              size="sm"
              variant="secondary"
              disabled={activeStageId === 12}
              onClick={() => setActiveStageId(prev => Math.min(12, prev + 1))}
              className="text-xs"
            >
              {t('process.nextStage')}
            </Button>
          </div>

        </div>
      </div>
    </div>
  );
};
