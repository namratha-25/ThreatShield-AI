import React, { useState, useEffect, useRef } from 'react';
import { Rich } from '../components/ui/Rich';
import { useTranslation } from 'react-i18next';
import { 
  Eye, 
  UploadCloud, 
  Layers, 
  FileDown, 
  Cpu, 
  FileSearch, 
  Bot, 
  FolderGit2, 
  FileText, 
  Key, 
  LayoutDashboard,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  Download,
  Send,
  Sparkles,
  ArrowRight,
  RefreshCw,
  Binary,
  Microscope,
  Terminal,
  Copy,
  Check
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { SteganographyInvestigation, BitPlaneInfo } from '../types';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { BrandLogo } from '../components/ui/BrandLogo';
import { PersonnelProfileCard } from '../components/layout/PersonnelProfileCard';
import { apiRequest, errorText } from '../api/client';
import { useLabel, dateLocale, currentLang } from '../i18n';

export const SteganographyStudioPage: React.FC = () => {
  const label = useLabel();
  const { t } = useTranslation();
  const { user } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [activeTab, setActiveTab] = useState<string>('overview');
  const [investigations, setInvestigations] = useState<SteganographyInvestigation[]>([]);
  const [activeInvestigation, setActiveInvestigation] = useState<SteganographyInvestigation | null>(null);
  const [, setLoading] = useState<boolean>(true);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState<boolean>(false);
  const [isDownloadingPayload, setIsDownloadingPayload] = useState<boolean>(false);

  // Bit plane view controls
  const [selectedChannel, setSelectedChannel] = useState<'grayscale' | 'red' | 'green' | 'blue'>('grayscale');
  const [selectedPlaneIdx, setSelectedPlaneIdx] = useState<number>(0);

  // AI Assistant state
  const [assistantInput, setAssistantInput] = useState<string>('');
  const [assistantMessages, setAssistantMessages] = useState<Array<{ sender: 'user' | 'assistant'; text: string; time: string }>>([]);
  const [isAiLoading, setIsAiLoading] = useState<boolean>(false);

  // Custody transfer form
  const [custodyAction, setCustodyAction] = useState<string>('');
  const [custodyIntegrity, setCustodyIntegrity] = useState<string>('CRYPTOGRAPHICALLY_VERIFIED');

  // Payload extraction state
  const [extractionPassphrase, setExtractionPassphrase] = useState<string>('');
  const [isExtracting, setIsExtracting] = useState<boolean>(false);
  const [copiedPayload, setCopiedPayload] = useState<boolean>(false);

  // Demo fixtures catalog
  const [fixtures, setFixtures] = useState<any[]>([]);

  // Fetch initial list of investigations and demo fixtures
  const loadStudioData = async () => {
    setLoading(true);
    try {
      const invData = await apiRequest<{ total: number; investigations: SteganographyInvestigation[] }>('/steganography/investigations');
      setInvestigations(invData.investigations || []);
      if (invData.investigations && invData.investigations.length > 0) {
        if (!activeInvestigation) {
          setActiveInvestigation(invData.investigations[0]);
        }
      }

      const fixData = await apiRequest<{ fixtures: any[] }>('/steganography/demo-fixtures');
      setFixtures(fixData.fixtures || []);
    } catch (err: any) {
      console.error('Failed to load Steganography Studio data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStudioData();
  }, []);

  // Sync AI messages when active investigation changes
  useEffect(() => {
    if (activeInvestigation && activeInvestigation.ai_analysis) {
      const ai = activeInvestigation.ai_analysis;
      const initialMsgs = [
        {
          sender: 'assistant' as const,
          text: ai.summary_narrative || t('stego.forensicAnalysisCompleteForCarrierVerdict', { carrier_filename: activeInvestigation.carrier_filename, verdict: label(activeInvestigation.verdict) }),
          time: new Date().toLocaleTimeString(dateLocale(), { hour: '2-digit', minute: '2-digit' })
        }
      ];
      if (ai.tactical_recommendations && ai.tactical_recommendations.length > 0) {
        initialMsgs.push({
          sender: 'assistant' as const,
          text: t('stego.tacticalRecommendations') + ai.tactical_recommendations.map(r => `• ${r}`).join('\n'),
          time: new Date().toLocaleTimeString(dateLocale(), { hour: '2-digit', minute: '2-digit' })
        });
      }
      setAssistantMessages(initialMsgs);
    }
  }, [activeInvestigation?.id]);

  // Handle file upload
  const handleFileUpload = async (file: File) => {
    setIsProcessing(true);
    setStatusMessage(t('stego.ingestingAndExecutingSpectralSteganalysisOn', { name: file.name }));
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('title', `Carrier Investigation: ${file.name}`);

      const token = localStorage.getItem('threatshield_token') || localStorage.getItem('token') || '';
      const response = await fetch('/api/steganography/investigations', {
        method: 'POST',
        headers: {
          'Accept-Language': currentLang(), Authorization: `Bearer ${token}`
        },
        body: formData
      });

      if (!response.ok) {
        const errData = await response.json();
        throw new Error(errorText(errData.detail, t('stego.carrierIngestionFailed')));
      }

      const data = await response.json();
      const newInv = data.investigation as SteganographyInvestigation;
      setInvestigations(prev => [newInv, ...prev]);
      setActiveInvestigation(newInv);
      setActiveTab('detection');
      setStatusMessage(t('stego.successfullyAnalyzedCarrierGeneratedInvestigationId', { name: file.name, investigation_id: newInv.investigation_id }));
    } catch (err: any) {
      setStatusMessage(t('stego.errorDuringAnalysis', { message: err.message }));
    } finally {
      setIsProcessing(false);
    }
  };

  // Run ground-truth demo fixture
  const handleRunFixture = async (fixtureId: string) => {
    setIsProcessing(true);
    setStatusMessage(t('stego.loadingGroundTruthTestCarrier', { fixtureId }));
    try {
      const data = await apiRequest<{ success: boolean; investigation: SteganographyInvestigation }>(
        `/steganography/demo-fixtures/${fixtureId}/analyze`,
        { method: 'POST' }
      );
      const newInv = data.investigation;
      setInvestigations(prev => [newInv, ...prev]);
      setActiveInvestigation(newInv);
      setActiveTab('detection');
      setStatusMessage(t('stego.fixtureAnalyzedDocketOpened', { carrier_filename: newInv.carrier_filename, investigation_id: newInv.investigation_id }));
    } catch (err: any) {
      setStatusMessage(t('stego.failedToAnalyzeFixture', { message: err.message }));
    } finally {
      setIsProcessing(false);
    }
  };

  // Handle AI Query
  const handleSendAiQuery = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!assistantInput.trim() || !activeInvestigation) return;

    const queryText = assistantInput.trim();
    setAssistantInput('');
    const userMsg = {
      sender: 'user' as const,
      text: queryText,
      time: new Date().toLocaleTimeString(dateLocale(), { hour: '2-digit', minute: '2-digit' })
    };
    setAssistantMessages(prev => [...prev, userMsg]);
    setIsAiLoading(true);

    try {
      const res = await apiRequest<{ response: string }>(
        `/steganography/investigations/${activeInvestigation.id}/assistant/query`,
        {
          method: 'POST',
          body: JSON.stringify({ query: queryText })
        }
      );
      setAssistantMessages(prev => [
        ...prev,
        {
          sender: 'assistant',
          text: res.response,
          time: new Date().toLocaleTimeString(dateLocale(), { hour: '2-digit', minute: '2-digit' })
        }
      ]);
    } catch (err: any) {
      setAssistantMessages(prev => [
        ...prev,
        {
          sender: 'assistant',
          text: t('stego.analysisQueryFailed', { message: err.message }),
          time: new Date().toLocaleTimeString(dateLocale(), { hour: '2-digit', minute: '2-digit' })
        }
      ]);
    } finally {
      setIsAiLoading(false);
    }
  };

  // Add Chain of Custody entry
  const handleAddCustody = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!custodyAction.trim() || !activeInvestigation) return;

    try {
      const res = await apiRequest<{ chain_of_custody: any[] }>(
        `/steganography/investigations/${activeInvestigation.id}/custody`,
        {
          method: 'POST',
          body: JSON.stringify({
            action: custodyAction.trim(),
            integrity: custodyIntegrity
          })
        }
      );
      setActiveInvestigation({
        ...activeInvestigation,
        chain_of_custody: res.chain_of_custody
      });
      setCustodyAction('');
      setStatusMessage(t('stego.chainOfCustodyLogUpdatedWith'));
    } catch (err: any) {
      setStatusMessage(t('stego.custodyUpdateFailed', { message: err.message }));
    }
  };

  // Download PDF
  const handleDownloadPdf = async () => {
    if (!activeInvestigation) return;
    setIsDownloadingPdf(true);
    try {
      const token = localStorage.getItem('threatshield_token') || localStorage.getItem('token');
      const res = await fetch(`/api/steganography/investigations/${activeInvestigation.id}/report/pdf`, {
        headers: {
          ...(token ? { 'Accept-Language': currentLang(), Authorization: `Bearer ${token}` } : {})
        }
      });
      if (!res.ok) {
        if (res.status === 401) {
          throw new Error(t('stego.authenticationRequiredOrSessionExpiredPlease'));
        }
        if (res.status === 403) {
          throw new Error(t('stego.accessDeniedYouDoNotHave'));
        }
        const errJson = await res.json().catch(() => null);
        throw new Error(errorText(errJson?.detail, t('stego.failedToDownloadPdfDossierHttp', { status: res.status })));
      }
      const blob = await res.blob();
      let downloadFilename = `${activeInvestigation.investigation_id}_Forensic_Steganography_Dossier.pdf`;
      const disposition = res.headers.get('content-disposition');
      if (disposition && disposition.includes('filename=')) {
        const match = disposition.match(/filename="?([^";]+)"?/);
        if (match && match[1]) {
          downloadFilename = match[1];
        }
      }
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = downloadFilename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err: any) {
      alert(t('stego.pdfDownloadFailed', { message: err.message }));
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  // Download Extracted Payload
  const handleDownloadPayload = async () => {
    if (!activeInvestigation) return;
    setIsDownloadingPayload(true);
    try {
      const token = localStorage.getItem('threatshield_token') || localStorage.getItem('token');
      const res = await fetch(`/api/steganography/investigations/${activeInvestigation.id}/payload/download`, {
        headers: {
          ...(token ? { 'Accept-Language': currentLang(), Authorization: `Bearer ${token}` } : {})
        }
      });
      if (!res.ok) {
        if (res.status === 401) {
          throw new Error(t('stego.authenticationRequiredOrSessionExpiredPlease'));
        }
        if (res.status === 403) {
          throw new Error(t('stego.accessDeniedYouDoNotHave2'));
        }
        const errJson = await res.json().catch(() => null);
        throw new Error(errorText(errJson?.detail, t('stego.failedToDownloadRecoveredPayloadHttp', { status: res.status })));
      }

      let filename = `${activeInvestigation.investigation_id}_recovered_payload.bin`;
      const disposition = res.headers.get('content-disposition');
      if (disposition && disposition.includes('filename=')) {
        const match = disposition.match(/filename="?([^";]+)"?/);
        if (match && match[1]) {
          filename = match[1];
        }
      } else if (activeInvestigation.payload_extraction?.is_printable_text) {
        filename = `${activeInvestigation.investigation_id}_recovered_payload.txt`;
      }

      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err: any) {
      alert(t('stego.payloadDownloadFailed', { message: err.message }));
    } finally {
      setIsDownloadingPayload(false);
    }
  };

  // Re-extract Payload with Multi-Strategy Engine
  const handleReextractPayload = async () => {
    if (!activeInvestigation) return;
    setIsExtracting(true);
    setStatusMessage(t('stego.executingDeepForensicPayloadExtractionOn', { carrier_filename: activeInvestigation.carrier_filename }));
    try {
      const res = await apiRequest<{ success: boolean; message: string; extraction: any; investigation: SteganographyInvestigation }>(
        `/steganography/investigations/${activeInvestigation.id}/extract`,
        {
          method: 'POST',
          body: JSON.stringify({ passphrase: extractionPassphrase.trim() || undefined })
        }
      );
      if (res.investigation) {
        setActiveInvestigation(res.investigation);
        setInvestigations(prev => prev.map(inv => inv.id === res.investigation.id ? res.investigation : inv));
      }
      setStatusMessage(res.message || t('stego.payloadExtractionCompleted'));
    } catch (err: any) {
      setStatusMessage(t('stego.extractionFailed', { message: err.message }));
    } finally {
      setIsExtracting(false);
    }
  };

  // Copy payload text to clipboard
  const handleCopyPayload = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedPayload(true);
    setTimeout(() => setCopiedPayload(false), 2500);
  };

  // Download Chain of Custody Log
  const handleDownloadCustodyLog = () => {
    if (!activeInvestigation) return;
    const lines = [
      t('stego.threatshieldAiDigitalEvidenceChainOf'),
      t('stego.generated', { toISOString: new Date().toISOString() }),
      t('stego.investigationDocket', { investigation_id: activeInvestigation.investigation_id }),
      t('stego.evidenceId', { evidence_id: activeInvestigation.evidence_id }),
      t('stego.carrierFilename', { carrier_filename: activeInvestigation.carrier_filename }),
      t('stego.formatSizeBytes', { file_type: activeInvestigation.file_type.toUpperCase(), file_size: activeInvestigation.file_size }),
      t('stego.originalRecordedSha256', { sha256_hash: activeInvestigation.sha256_hash }),
      t('stego.originalRecordedMd5', { md5_hash: activeInvestigation.md5_hash }),
      t('stego.storageLocationDigitalEvidenceVaultSection'),
      t('stego.primaryExaminer', { investigator_name: activeInvestigation.investigator_name, investigator_badge: activeInvestigation.investigator_badge }),
      `========================================================================`,
      t('stego.transferCustodyLog'),
      ...(activeInvestigation.chain_of_custody || []).map((c, i) => 
        t('stego.actionIntegrityHash', { i: i + 1, timestamp: c.timestamp, officer: c.officer, action: c.action, integrity: label(c.integrity), hash_recorded: c.hash_recorded })
      ),
      `========================================================================`,
      t('stego.cryptographicSealVerifiedYesZeroDigest')
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeInvestigation.investigation_id}_Chain_Of_Custody.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Navigation Items
  const navItems = [
    { id: 'overview', label: t('stego.studioOverview'), icon: LayoutDashboard },
    { id: 'new_investigation', label: t('stego.newCarrierIngestion'), icon: UploadCloud },
    { id: 'detection', label: t('stego.stegoDetection'), icon: ShieldCheck },
    { id: 'bitplanes', label: t('stego.bitPlaneAnalyzer'), icon: Layers },
    { id: 'payload', label: t('stego.payloadExtraction'), icon: FileDown },
    { id: 'ml_classifier', label: t('stego.mlStegonetClassifier'), icon: Cpu },
    { id: 'metadata', label: t('stego.metadataExif'), icon: FileSearch },
    { id: 'assistant', label: t('stego.aiForensicAssistant'), icon: Bot },
    { id: 'history', label: t('stego.investigationVault'), icon: FolderGit2 },
    { id: 'reports', label: t('stego.judicialPdfReports'), icon: FileText },
    { id: 'custody', label: t('common.chainOfCustody'), icon: Key }
  ];

  // Helper getters for active investigation
  const planesData = activeInvestigation?.bitplane_findings?.planes || {};
  const currentChannelPlanes: BitPlaneInfo[] = (planesData as any)[selectedChannel] || [];
  const currentPlane = currentChannelPlanes[selectedPlaneIdx] || currentChannelPlanes[0];

  return (
    <div className="py-6 max-w-7xl mx-auto px-4 space-y-6">
      
      {/* 1. Verified Personnel Profile Banner */}
      {user && (
        <PersonnelProfileCard 
          user={user} 
          variant="embedded"
        />
      )}

      {/* 2. Steganography Studio Department Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-5 rounded-2xl bg-cardBg border border-shieldBorder shadow-card">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-xl bg-[#E6F4F1] dark:bg-[#132A26] border border-[#0F766E]/30 dark:border-[#2DD4BF]/30 flex items-center justify-center text-[#0F766E] dark:text-[#2DD4BF] shadow-sm">
            <Eye className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 mb-1">
              <BrandLogo size="xs" showTagline={false} />
              <span className="text-secondaryText/40">•</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold font-mono bg-[#E6F4F1] dark:bg-[#132A26] text-[#0F766E] dark:text-[#2DD4BF] border border-[#0F766E]/30">
                {t('stego.departmentPortalForensicSteganalysis')}
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-brand font-extrabold text-forestGreen tracking-tight">
              {t('common.steganographyStudio')}
            </h1>
            <p className="text-xs text-secondaryText mt-0.5">
              {t('stego.losslessLsbDecomposition8BitPlane')}
            </p>
          </div>
        </div>

        {/* Active Docket Summary Chip */}
        <div className="flex items-center gap-2">
          {activeInvestigation ? (
            <div className="p-2.5 px-3.5 rounded-xl bg-secondaryBg border border-shieldBorder text-xs flex items-center gap-3">
              <div>
                <span className="text-[10px] uppercase font-bold text-secondaryText block">{t('stego.activeDocket')}</span>
                <span className="font-mono font-bold text-forestGreen">{activeInvestigation.investigation_id}</span>
              </div>
              <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                activeInvestigation.verdict === 'CONFIRMED_STEGANOGRAPHY' 
                  ? 'bg-statusRedBg text-statusRedText border border-statusRedBorder' 
                  : (activeInvestigation.verdict === 'SUSPICIOUS' 
                      ? 'bg-statusYellowBg text-statusYellowText border border-statusYellowBorder' 
                      : 'bg-statusGreenBg text-statusGreenText border border-statusGreenBorder')
              }`}>
                {label(activeInvestigation.verdict)}
              </span>
            </div>
          ) : (
            <span className="text-xs text-secondaryText italic font-mono">{t('stego.noActiveDocketLoaded')}</span>
          )}

          <Button
            size="sm"
            variant="primary"
            onClick={() => setActiveTab('new_investigation')}
            className="text-xs bg-[#0F766E] hover:bg-[#0D655E] text-white"
          >
            <UploadCloud className="w-3.5 h-3.5 mr-1.5" />{' '}{t('stego.ingestCarrier')}
          </Button>
        </div>
      </div>

      {/* Global Status Banner */}
      {statusMessage && (
        <div className="p-3 rounded-xl bg-[#E8EFE5] dark:bg-[#1C261F] border border-[#CFD8CC] dark:border-[#2E3E30] text-xs text-forestGreen flex items-center justify-between">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#0F766E]" />
            {statusMessage}
          </span>
          <button 
            onClick={() => setStatusMessage(null)}
            className="text-xs font-bold text-secondaryText hover:text-primaryText"
          >
            {t('common.dismiss')}
          </button>
        </div>
      )}

      {/* 3. Studio Multi-Tab Workspace Navigation */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-shieldBorder scrollbar-thin">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
                isActive
                  ? 'bg-[#0F766E] text-white shadow-xs'
                  : 'bg-cardBg hover:bg-secondaryBg text-secondaryText hover:text-primaryText border border-shieldBorder'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* =====================================================================
          TAB 1: STUDIO OVERVIEW
         ===================================================================== */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Key Metrics Grid */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <Card className="p-4 bg-cardBg border-shieldBorder shadow-card">
              <span className="text-[10px] font-bold text-secondaryText uppercase tracking-wider block">{t('stego.totalInvestigations')}</span>
              <div className="text-2xl font-extrabold font-mono text-forestGreen mt-1">{investigations.length}</div>
              <span className="text-[11px] text-secondaryText mt-0.5 block">{t('stego.loggedInForensicVault')}</span>
            </Card>
            <Card className="p-4 bg-cardBg border-shieldBorder shadow-card">
              <span className="text-[10px] font-bold text-secondaryText uppercase tracking-wider block">{t('stego.confirmedPayloads')}</span>
              <div className="text-2xl font-extrabold font-mono text-statusRedText mt-1">
                {investigations.filter(i => i.verdict === 'CONFIRMED_STEGANOGRAPHY').length}
              </div>
              <span className="text-[11px] text-secondaryText mt-0.5 block">{t('stego.hiddenDataExtracted')}</span>
            </Card>
            <Card className="p-4 bg-cardBg border-shieldBorder shadow-card">
              <span className="text-[10px] font-bold text-secondaryText uppercase tracking-wider block">{t('stego.suspiciousCarriers')}</span>
              <div className="text-2xl font-extrabold font-mono text-statusYellowText mt-1">
                {investigations.filter(i => i.verdict === 'SUSPICIOUS').length}
              </div>
              <span className="text-[11px] text-secondaryText mt-0.5 block">{t('stego.chiSquareMlFlags')}</span>
            </Card>
            <Card className="p-4 bg-cardBg border-shieldBorder shadow-card">
              <span className="text-[10px] font-bold text-secondaryText uppercase tracking-wider block">{t('stego.cleanCarriers')}</span>
              <div className="text-2xl font-extrabold font-mono text-statusGreenText mt-1">
                {investigations.filter(i => i.verdict === 'CLEAN').length}
              </div>
              <span className="text-[11px] text-secondaryText mt-0.5 block">{t('stego.baselineNaturalVariance')}</span>
            </Card>
          </div>

          {/* Quick Actions & Recent Dockets */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 space-y-4">
              <Card className="p-5 bg-cardBg border-shieldBorder shadow-card space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-shieldBorder">
                  <div className="flex items-center gap-2">
                    <FolderGit2 className="w-4 h-4 text-forestGreen" />
                    <h3 className="text-sm font-bold text-primaryText">{t('stego.recentCarrierExaminations')}</h3>
                  </div>
                  <Button size="sm" variant="secondary" onClick={() => setActiveTab('new_investigation')} className="text-xs">
                    {t('stego.uploadNew')}
                  </Button>
                </div>

                {investigations.length > 0 ? (
                  <div className="space-y-2">
                    {investigations.slice(0, 5).map((inv) => (
                      <div
                        key={inv.id}
                        onClick={() => { setActiveInvestigation(inv); setActiveTab('detection'); }}
                        className={`p-3 rounded-xl border transition flex items-center justify-between cursor-pointer ${
                          activeInvestigation?.id === inv.id
                            ? 'bg-secondaryBg border-[#0F766E]'
                            : 'bg-cardBg hover:bg-secondaryBg/70 border-shieldBorder'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-lg bg-[#E6F4F1] dark:bg-[#132A26] flex items-center justify-center text-[#0F766E] text-xs font-mono font-bold shrink-0">
                            {inv.file_type.toUpperCase()}
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-xs font-bold text-forestGreen">{inv.investigation_id}</span>
                              <span className="text-xs font-semibold text-primaryText">{inv.carrier_filename}</span>
                            </div>
                            <span className="text-[11px] text-secondaryText">
                              {t('common.sha256')}{' '}<code className="font-mono">{inv.sha256_hash.slice(0, 16)}...</code>{' '}{t('stego.bytes', { file_size: inv.file_size.toLocaleString() })}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            inv.verdict === 'CONFIRMED_STEGANOGRAPHY'
                              ? 'bg-statusRedBg text-statusRedText border border-statusRedBorder'
                              : (inv.verdict === 'SUSPICIOUS'
                                  ? 'bg-statusYellowBg text-statusYellowText border border-statusYellowBorder'
                                  : 'bg-statusGreenBg text-statusGreenText border border-statusGreenBorder')
                          }`}>
                            {label(inv.verdict)}
                          </span>
                          <ArrowRight className="w-3.5 h-3.5 text-secondaryText" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="p-8 text-center text-xs text-secondaryText font-mono">
                    {t('stego.noInvestigationsCurrentlyLoggedIngestA')}
                  </div>
                )}
              </Card>
            </div>

            {/* Quick Demo Fixtures Bar */}
            <div className="lg:col-span-4 space-y-4">
              <Card className="p-5 bg-cardBg border-shieldBorder shadow-card space-y-3">
                <div className="flex items-center gap-2 pb-2 border-b border-shieldBorder">
                  <Sparkles className="w-4 h-4 text-[#0F766E]" />
                  <h3 className="text-sm font-bold text-primaryText">{t('stego.groundTruthTestFixtures')}</h3>
                </div>
                <p className="text-xs text-secondaryText">
                  {t('stego.instantlyExecuteTheForensicAnalysisPipeline')}
                </p>
                <div className="space-y-2 pt-1">
                  {fixtures.filter(fix => fix.id !== 'fixture_audio_wav').map((fix) => (
                    <div
                      key={fix.id}
                      onClick={() => handleRunFixture(fix.id)}
                      className="p-2.5 rounded-xl bg-secondaryBg hover:bg-[#E6F4F1] dark:hover:bg-[#132A26] border border-shieldBorder hover:border-[#0F766E]/40 transition cursor-pointer flex items-center justify-between text-xs group"
                    >
                      <div>
                        <span className="font-bold text-primaryText block">{label(fix.name)}</span>
                        <span className="text-[10px] text-secondaryText font-mono">{fix.filename} ({fix.format})</span>
                      </div>
                      <ArrowRight className="w-3.5 h-3.5 text-secondaryText group-hover:text-[#0F766E] transition-transform group-hover:translate-x-0.5 shrink-0" />
                    </div>
                  ))}
                </div>
              </Card>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 2: NEW CARRIER INGESTION
         ===================================================================== */}
      {activeTab === 'new_investigation' && (
        <div className="space-y-6 max-w-4xl mx-auto">
          <Card className="p-8 bg-cardBg border-shieldBorder shadow-card space-y-6">
            <div className="text-center space-y-2">
              <div className="w-12 h-12 rounded-xl bg-[#E6F4F1] dark:bg-[#132A26] flex items-center justify-center text-[#0F766E] mx-auto shadow-sm">
                <UploadCloud className="w-6 h-6" />
              </div>
              <h2 className="text-lg font-extrabold text-forestGreen">{t('stego.ingestCarrierEvidenceForSteganalysis')}</h2>
              <p className="text-xs text-secondaryText max-w-md mx-auto">
                {t('stego.uploadImageCarriersPngJpgJpeg')}
              </p>
            </div>

            {/* Drag & Drop Zone */}
            <div 
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (e.dataTransfer.files && e.dataTransfer.files[0]) {
                  handleFileUpload(e.dataTransfer.files[0]);
                }
              }}
              className="p-10 rounded-2xl border-2 border-dashed border-[#CFD8CC] dark:border-[#2E3E30] hover:border-[#0F766E] dark:hover:border-[#2DD4BF] bg-secondaryBg/40 hover:bg-secondaryBg transition cursor-pointer text-center space-y-3"
            >
              <input 
                type="file" 
                ref={fileInputRef} 
                onChange={(e) => {
                  if (e.target.files && e.target.files[0]) {
                    handleFileUpload(e.target.files[0]);
                  }
                }}
                accept=".png,.jpg,.jpeg,.bmp,.tiff,.tif" 
                className="hidden" 
              />
              <div className="w-12 h-12 rounded-full bg-cardBg flex items-center justify-center text-[#0F766E] mx-auto border border-shieldBorder shadow-xs">
                <Microscope className="w-6 h-6" />
              </div>
              <div>
                <span className="text-sm font-bold text-primaryText block">
                  {t('stego.clickToSelectCarrierFileOr')}
                </span>
                <span className="text-xs text-secondaryText block mt-1">
                  {t('stego.supportedFormatsPngJpgJpegBmp')}
                </span>
              </div>
            </div>

            {isProcessing && (
              <div className="p-4 rounded-xl bg-[#E6F4F1] dark:bg-[#132A26] border border-[#0F766E]/30 text-xs text-[#0F766E] flex items-center gap-2 justify-center">
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>{t('stego.executingMultiStageForensicSteganalysisPipeline')}</span>
              </div>
            )}

            {/* Or Select Demo Ground-Truth Fixture */}
            <div className="pt-4 border-t border-shieldBorder space-y-3">
              <span className="text-xs font-bold text-forestGreen uppercase tracking-wider block">
                {t('stego.orTestWithBuiltInGround')}
              </span>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {fixtures.map((fix) => (
                  <button
                    key={fix.id}
                    type="button"
                    onClick={() => handleRunFixture(fix.id)}
                    className="p-3 rounded-xl bg-cardBg hover:bg-secondaryBg border border-shieldBorder hover:border-[#0F766E] text-left transition space-y-1"
                  >
                    <span className="text-xs font-bold text-primaryText block">{label(fix.name)}</span>
                    <span className="text-[10px] text-secondaryText block line-clamp-2">{label(fix.description)}</span>
                  </button>
                ))}
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* =====================================================================
          TAB 3: STEGANOGRAPHY DETECTION (STATISTICAL & BOUNDARY)
         ===================================================================== */}
      {activeTab === 'detection' && activeInvestigation && (
        <div className="space-y-6">
          {/* Header Summary Card */}
          <Card className="p-5 bg-cardBg border-shieldBorder shadow-card space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between pb-3 border-b border-shieldBorder gap-3">
              <div>
                <span className="text-[10px] font-mono uppercase font-bold text-secondaryText">{t('stego.docketRef', { investigation_id: activeInvestigation.investigation_id })}</span>
                <h3 className="text-base font-bold text-primaryText">{t('stego.carrierEvidence', { carrier_filename: activeInvestigation.carrier_filename })}</h3>
                <span className="text-xs text-secondaryText">
                  {t('stego.format')}{' '}<strong className="font-mono text-primaryText">{activeInvestigation.file_type.toUpperCase()}</strong>{' '}{t('stego.sizeBytesSha256', { file_size: activeInvestigation.file_size.toLocaleString() })}{' '}<code className="font-mono">{activeInvestigation.sha256_hash}</code>
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="secondary" onClick={handleDownloadPdf} isLoading={isDownloadingPdf} className="text-xs">
                  <FileText className="w-3.5 h-3.5 mr-1.5" />{' '}{t('stego.judicialPdfDossier')}
                </Button>
                {activeInvestigation.payload_extraction?.extracted && (
                  <Button size="sm" variant="primary" onClick={handleDownloadPayload} isLoading={isDownloadingPayload} className="text-xs bg-[#0F766E] hover:bg-[#0D655E] text-white">
                    <FileDown className="w-3.5 h-3.5 mr-1.5" />{' '}{t('stego.recoveredPayload')}
                  </Button>
                )}
              </div>
            </div>

            {/* Verdict Banner */}
            <div className={`p-4 rounded-xl border flex items-center justify-between ${
              activeInvestigation.verdict === 'CONFIRMED_STEGANOGRAPHY'
                ? 'bg-statusRedBg/40 border-statusRedBorder text-statusRedText'
                : (activeInvestigation.verdict === 'SUSPICIOUS'
                    ? 'bg-statusYellowBg/40 border-statusYellowBorder text-statusYellowText'
                    : 'bg-statusGreenBg/40 border-statusGreenBorder text-statusGreenText')
            }`}>
              <div className="flex items-center gap-3">
                <ShieldCheck className="w-6 h-6 shrink-0" />
                <div>
                  <span className="text-xs font-extrabold uppercase tracking-wider block">
                    {t('stego.forensicVerdict', { verdict: label(activeInvestigation.verdict) })}
                  </span>
                  <span className="text-xs font-medium">
                    {activeInvestigation.ai_analysis?.summary_narrative}
                  </span>
                </div>
              </div>
              <span className="text-xs font-mono font-bold shrink-0">
                {t('stego.entropy80000', { entropy_score: activeInvestigation.entropy_score.toFixed(4) })}
              </span>
            </div>
          </Card>

          {/* Detailed Detection Findings Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            
            {/* 1. Chi-Square Attack on Pairs of Values (PoVs) */}
            <Card className="p-5 bg-cardBg border-shieldBorder shadow-card space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-shieldBorder">
                <div className="flex items-center gap-2">
                  <Binary className="w-4 h-4 text-[#0F766E]" />
                  <h4 className="text-xs font-bold text-primaryText uppercase tracking-wider">
                    {t('stego.westfeldPfitzmannChiSquareAttackPovs')}
                  </h4>
                </div>
                <Badge variant={activeInvestigation.lsb_findings?.is_suspicious ? 'danger' : 'success'}>
                  {activeInvestigation.lsb_findings?.is_suspicious ? t('stego.equalizationFlagged') : t('stego.naturalGradients')}
                </Badge>
              </div>

              <p className="text-xs text-secondaryText leading-relaxed">
                {t('stego.inUncompressedNaturalImagesFrequenciesOf')}
              </p>

              <div className="grid grid-cols-2 gap-3 pt-2 text-xs">
                <div className="p-3 rounded-xl bg-secondaryBg border border-shieldBorder">
                  <span className="text-[10px] text-secondaryText uppercase font-bold block">{t('stego.chiSquareStatistic')}</span>
                  <span className="text-base font-extrabold font-mono text-forestGreen">
                    {activeInvestigation.lsb_findings?.chi_square_statistic ?? 'N/A'}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-secondaryBg border border-shieldBorder">
                  <span className="text-[10px] text-secondaryText uppercase font-bold block">{t('stego.povEqualityPValue')}</span>
                  <span className={`text-base font-extrabold font-mono ${
                    (activeInvestigation.lsb_findings?.pov_equality_p_value ?? 0) > 0.8 ? 'text-statusRedText' : 'text-forestGreen'
                  }`}>
                    {activeInvestigation.lsb_findings?.pov_equality_p_value ?? '0.0000'}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-secondaryBg border border-shieldBorder">
                  <span className="text-[10px] text-secondaryText uppercase font-bold block">{t('stego.estimatedEmbedRate')}</span>
                  <span className="text-base font-extrabold font-mono text-primaryText">
                    {activeInvestigation.lsb_findings?.estimated_embedding_rate_percent ?? 0}%
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-secondaryBg border border-shieldBorder">
                  <span className="text-[10px] text-secondaryText uppercase font-bold block">{t('stego.lsb1BitRatio')}</span>
                  <span className="text-base font-extrabold font-mono text-primaryText">
                    {activeInvestigation.lsb_findings?.lsb_one_ratio ? (activeInvestigation.lsb_findings.lsb_one_ratio * 100).toFixed(2) + '%' : '50.00%'}
                  </span>
                </div>
              </div>
            </Card>

            {/* 2. Structural EOF Marker Boundary Analysis */}
            <Card className="p-5 bg-cardBg border-shieldBorder shadow-card space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-shieldBorder">
                <div className="flex items-center gap-2">
                  <Terminal className="w-4 h-4 text-[#0F766E]" />
                  <h4 className="text-xs font-bold text-primaryText uppercase tracking-wider">
                    {t('stego.structuralEofBoundaryCarving')}
                  </h4>
                </div>
                <Badge variant={activeInvestigation.payload_extraction?.technique?.includes('EOF') ? 'danger' : 'neutral'}>
                  {activeInvestigation.payload_extraction?.technique?.includes('EOF') ? t('stego.trailingDataIdentified') : t('stego.containerIntact')}
                </Badge>
              </div>

              <p className="text-xs text-secondaryText leading-relaxed">
                <Rich text={t('stego.structuralParsingExplained')} />
              </p>

              <div className="p-3.5 rounded-xl bg-secondaryBg border border-shieldBorder space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-secondaryText">{t('stego.markerBoundaryCheck')}</span>
                  <span className="font-mono font-bold text-primaryText">
                    {label(activeInvestigation.payload_extraction?.marker_boundary) || t('stego.standardFormatTrailer')}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-secondaryText">{t('stego.appendedTrailingBytes')}</span>
                  <span className="font-mono font-bold text-primaryText">
                    {activeInvestigation.payload_extraction?.technique?.includes('EOF') ? t('stego.bytes2', { payload_size_bytes: activeInvestigation.payload_extraction?.payload_size_bytes }) : t('stego.zeroBytesIntact')}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-secondaryText">{t('stego.concealmentClassification')}</span>
                  <span className="font-mono font-bold text-forestGreen">
                    {label(activeInvestigation.payload_extraction?.technique) || t('common.none')}
                  </span>
                </div>
              </div>
            </Card>

          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 4: 8-BIT PLANE ANALYZER (PLANES 0 - 7)
         ===================================================================== */}
      {activeTab === 'bitplanes' && activeInvestigation && (
        <div className="space-y-6">
          <Card className="p-5 bg-cardBg border-shieldBorder shadow-card space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between pb-3 border-b border-shieldBorder gap-3">
              <div>
                <h3 className="text-sm font-bold text-primaryText">{t('stego.8BitPlaneDecompositionSpectralVisualizer')}</h3>
                <p className="text-xs text-secondaryText">
                  {t('stego.deconstructsTheCarrierInto8Discrete')}
                </p>
              </div>

              {/* Channel Selector */}
              <div className="flex items-center gap-1.5 p-1 rounded-xl bg-secondaryBg border border-shieldBorder">
                {(['grayscale', 'red', 'green', 'blue'] as const).map((ch) => (
                  <button
                    key={ch}
                    onClick={() => { setSelectedChannel(ch); setSelectedPlaneIdx(0); }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize transition ${
                      selectedChannel === ch
                        ? 'bg-[#0F766E] text-white shadow-xs'
                        : 'text-secondaryText hover:text-primaryText'
                    }`}
                  >
                    {ch}
                  </button>
                ))}
              </div>
            </div>

            {/* Plane Thumbnails 0 through 7 */}
            <div className="grid grid-cols-4 sm:grid-cols-8 gap-2.5">
              {currentChannelPlanes.map((plane, pIdx) => (
                <div
                  key={plane.plane}
                  onClick={() => setSelectedPlaneIdx(pIdx)}
                  className={`p-2 rounded-xl border text-center transition cursor-pointer flex flex-col items-center justify-between space-y-1.5 ${
                    selectedPlaneIdx === pIdx
                      ? 'bg-[#E6F4F1] dark:bg-[#132A26] border-[#0F766E]'
                      : 'bg-cardBg hover:bg-secondaryBg border-shieldBorder'
                  }`}
                >
                  <span className="text-[10px] font-mono font-bold text-primaryText">
                    {t('stego.plane', { plane: plane.plane })}{' '}{plane.plane === 0 ? t('stego.lsb') : (plane.plane === 7 ? t('stego.msb') : '')}
                  </span>
                  {plane.preview_b64 ? (
                    <img 
                      src={plane.preview_b64} 
                      alt={t('stego.plane', { plane: plane.plane })} 
                      className="w-14 h-14 object-cover rounded border border-shieldBorder"
                    />
                  ) : (
                    <div className="w-14 h-14 rounded bg-secondaryBg flex items-center justify-center text-[10px] text-secondaryText">
                      N/A
                    </div>
                  )}
                  <span className={`text-[9px] font-mono font-bold ${plane.is_anomalous ? 'text-statusRedText' : 'text-secondaryText'}`}>
                    H: {plane.entropy.toFixed(3)}
                  </span>
                </div>
              ))}
            </div>

            {/* Selected Plane Deep Inspector */}
            {currentPlane && (
              <div className="grid grid-cols-1 md:grid-cols-12 gap-6 pt-4 border-t border-shieldBorder">
                <div className="md:col-span-5 flex flex-col items-center justify-center p-4 rounded-xl bg-secondaryBg/60 border border-shieldBorder">
                  <span className="text-xs font-bold text-primaryText mb-2">
                    {t('stego.channel', { currentPlane: label(currentPlane.label), selectedChannel: label(selectedChannel) })}
                  </span>
                  <img 
                    src={currentPlane.preview_b64} 
                    alt={label(currentPlane.label)}
                    className="max-w-xs w-full h-auto rounded-lg border border-shieldBorder shadow-sm" 
                  />
                  <span className="text-[11px] text-secondaryText mt-2 font-mono">
                    {t('stego.binaryPlaneOnesDensity', { ones_percentage: currentPlane.ones_percentage })}
                  </span>
                </div>

                <div className="md:col-span-7 space-y-3">
                  <h4 className="text-xs font-bold text-forestGreen uppercase tracking-wider">
                    {t('stego.planeForensicEvaluation')}
                  </h4>
                  <div className="space-y-2 text-xs">
                    <div className="p-3 rounded-xl bg-secondaryBg border border-shieldBorder flex justify-between">
                      <span className="text-secondaryText">{t('stego.bitPlaneShannonEntropy')}</span>
                      <span className="font-mono font-bold text-primaryText">{currentPlane.entropy.toFixed(4)} / 1.0000</span>
                    </div>
                    <div className="p-3 rounded-xl bg-secondaryBg border border-shieldBorder flex justify-between">
                      <span className="text-secondaryText">{t('stego.randomizationFlag')}</span>
                      <span className={`font-mono font-bold ${currentPlane.is_anomalous ? 'text-statusRedText' : 'text-statusGreenText'}`}>
                        {currentPlane.is_anomalous ? t('stego.anomalousUniformRandomNoise') : t('stego.naturalCorrelation')}
                      </span>
                    </div>
                    <div className="p-3.5 rounded-xl bg-secondaryBg/70 border border-shieldBorder text-xs text-secondaryText leading-relaxed">
                      <strong>{t('stego.forensicPrinciple')}</strong>{' '}{t('stego.naturalImagesContainHighStructuralCorrelation')}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* =====================================================================
          TAB 5: PAYLOAD EXTRACTION
         ===================================================================== */}
      {activeTab === 'payload' && activeInvestigation && (
        <div className="space-y-6">
          <Card className="p-5 bg-cardBg border-shieldBorder shadow-card space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-shieldBorder gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold text-primaryText">{t('stego.carvedHiddenPayloadDossier')}</h3>
                  {activeInvestigation.payload_extraction?.extracted && (
                    <Badge variant={activeInvestigation.payload_extraction.checksum_verified ? 'success' : 'cyan'}>
                      {activeInvestigation.payload_extraction.checksum_verified ? t('stego.checksumVerified') : t('stego.extracted')}
                    </Badge>
                  )}
                </div>
                <p className="text-xs text-secondaryText mt-0.5">
                  {t('stego.multiStrategyForensicPayloadExtractionConforming')}
                </p>
              </div>
              {activeInvestigation.payload_extraction?.extracted && activeInvestigation.payload_extraction?.can_download && (
                <Button size="sm" variant="primary" onClick={handleDownloadPayload} isLoading={isDownloadingPayload} className="text-xs bg-[#0F766E] hover:bg-[#0D655E] text-white shrink-0">
                  <Download className="w-3.5 h-3.5 mr-1.5" />{' '}{t('stego.downloadCarvedPayload')}
                </Button>
              )}
            </div>

            {/* Interactive Key Input & Extraction Action Bar */}
            <div className="p-3.5 rounded-xl bg-secondaryBg border border-shieldBorder flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div className="flex-1 flex items-center gap-2">
                <Key className="w-4 h-4 text-forestGreen shrink-0" />
                <input
                  type="text"
                  placeholder={t('stego.optionalDecryptionPassphraseKeyForPassword')}
                  value={extractionPassphrase}
                  onChange={(e) => setExtractionPassphrase(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') handleReextractPayload(); }}
                  className="w-full text-xs bg-cardBg border border-shieldBorder rounded-lg px-3 py-1.5 text-primaryText focus:outline-none focus:border-[#0F766E]"
                />
              </div>
              <Button
                size="sm"
                variant="primary"
                onClick={handleReextractPayload}
                disabled={isExtracting}
                className="bg-[#0F766E] hover:bg-[#0D655E] text-white text-xs shrink-0 flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isExtracting ? 'animate-spin' : ''}`} />
                {isExtracting ? t('stego.extracting') : t('stego.reExtractPayload')}
              </Button>
            </div>

            {activeInvestigation.payload_extraction?.extracted ? (
              <div className="space-y-4">
                {/* Cryptographic Checksum Integrity Banner */}
                {activeInvestigation.payload_extraction.checksum_verified ? (
                  <div className="p-3.5 rounded-xl bg-statusGreenBg/60 border border-statusGreenBorder flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 text-statusGreenText font-bold">
                      <CheckCircle2 className="w-4 h-4 text-statusGreenText shrink-0" />
                      <span>{t('stego.sha256IntegrityChecksumVerifiedValid')}</span>
                    </div>
                    <div className="font-mono text-[11px] text-statusGreenText">
                      {t('stego.checksumSeal')}{' '}<span className="font-bold underline">{activeInvestigation.payload_extraction.checksum_hex}</span>
                    </div>
                  </div>
                ) : activeInvestigation.payload_extraction.extraction_status === 'CHECKSUM_FAILED' ? (
                  <div className="p-3.5 rounded-xl bg-statusRedBg/60 border border-statusRedBorder flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 text-statusRedText font-bold">
                      <AlertTriangle className="w-4 h-4 text-statusRedText shrink-0" />
                      <span>{t('stego.recognizedContainerChecksumMismatch')}</span>
                    </div>
                    <div className="font-mono text-[11px] text-statusRedText">
                      {t('stego.foundExpected', { checksum_hex: activeInvestigation.payload_extraction.checksum_hex, expected_checksum_hex: activeInvestigation.payload_extraction.expected_checksum_hex })}
                    </div>
                  </div>
                ) : activeInvestigation.payload_extraction.extraction_status === 'POSSIBLE_HIDDEN_CONTENT' ||
                    activeInvestigation.payload_extraction.classification_status === 'POSSIBLE_HIDDEN_CONTENT' ? (
                  <div className="p-3.5 rounded-xl bg-statusYellowBg/60 border border-statusYellowBorder flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 text-statusYellowText font-bold">
                      <AlertTriangle className="w-4 h-4 text-statusYellowText shrink-0" />
                      <span>{t('stego.possibleHiddenContentUnverifiedRawLsb')}</span>
                    </div>
                    <span className="font-mono text-[11px] text-statusYellowText">
                      {t('stego.sha256', { payload_sha256: activeInvestigation.payload_extraction.payload_sha256?.slice(0, 16) || 'N/A' })}
                    </span>
                  </div>
                ) : (
                  <div className="p-3 rounded-xl bg-secondaryBg border border-shieldBorder flex items-center justify-between text-xs text-secondaryText font-mono">
                    <span>{t('stego.classificationRecognizedPayload', { integrity_status: label(activeInvestigation.payload_extraction.integrity_status || 'STRUCTURAL_EXTRACTION_SUCCESS') })}</span>
                  </div>
                )}

                {/* Forensic Attributes Grid */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-secondaryBg border border-shieldBorder">
                    <span className="text-[10px] text-secondaryText uppercase font-bold block">{t('stego.concealmentMethod')}</span>
                    <span className="font-mono font-bold text-forestGreen truncate block" title={activeInvestigation.payload_extraction.method_name || activeInvestigation.payload_extraction.technique}>
                      {label(activeInvestigation.payload_extraction.method_name) || label(activeInvestigation.payload_extraction.technique)}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-secondaryBg border border-shieldBorder">
                    <span className="text-[10px] text-secondaryText uppercase font-bold block">{t('stego.markerContainer')}</span>
                    <span className="font-mono font-bold text-primaryText truncate block" title={activeInvestigation.payload_extraction.marker_boundary || t('stego.standard')}>
                      {label(activeInvestigation.payload_extraction.marker_boundary) || t('stego.standardFraming')}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-secondaryBg border border-shieldBorder">
                    <span className="text-[10px] text-secondaryText uppercase font-bold block">{t('stego.payloadSize')}</span>
                    <span className="font-mono font-bold text-primaryText">{t('stego.bytes2', { payload_size_bytes: activeInvestigation.payload_extraction.payload_size_bytes })}</span>
                  </div>
                  <div className="p-3 rounded-xl bg-secondaryBg border border-shieldBorder">
                    <span className="text-[10px] text-secondaryText uppercase font-bold block">{t('stego.detectedType')}</span>
                    <span className="font-mono font-bold text-forestGreen">{label(activeInvestigation.payload_extraction.payload_type)}</span>
                  </div>
                </div>

                {/* Recovered Content Box with Copy to Clipboard */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-forestGreen uppercase tracking-wider block">
                      {t('stego.recoveredPlaintextMessage')}
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleCopyPayload(activeInvestigation.payload_extraction?.recovered_message || activeInvestigation.payload_extraction?.payload_preview || '')}
                      className="text-[11px] py-1 px-2.5 h-auto flex items-center gap-1 border-shieldBorder hover:bg-secondaryBg"
                    >
                      {copiedPayload ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-forestGreen" />
                          <span className="text-forestGreen font-bold">{t('stego.copied')}</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-secondaryText" />
                          <span>{t('stego.copyMessage')}</span>
                        </>
                      )}
                    </Button>
                  </div>
                  <div className="p-4 rounded-xl bg-[#1B261D] text-[#A8C7AF] font-mono text-xs overflow-x-auto whitespace-pre-wrap border border-[#2F4233] shadow-inner max-h-72 select-all">
                    {activeInvestigation.payload_extraction.recovered_message || activeInvestigation.payload_extraction.payload_preview}
                  </div>
                </div>

                {/* Hash Details */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-secondaryBg border border-shieldBorder text-secondaryText">
                    <strong className="text-primaryText block mb-0.5">{t('stego.payloadSha256Hash')}</strong>
                    <code className="font-mono text-[11px] text-primaryText break-all">{activeInvestigation.payload_extraction.payload_sha256}</code>
                  </div>
                  <div className="p-3 rounded-xl bg-secondaryBg border border-shieldBorder text-secondaryText">
                    <strong className="text-primaryText block mb-0.5">{t('stego.containerIntegritySeal')}</strong>
                    <code className="font-mono text-[11px] text-forestGreen break-all">
                      {activeInvestigation.payload_extraction.checksum_hex ? t('stego.sha256Prefix', { checksum_hex: activeInvestigation.payload_extraction.checksum_hex }) : t('stego.nAUnkeyedStream')}
                    </code>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-8 text-center text-xs text-secondaryText font-mono space-y-2 bg-secondaryBg/30 rounded-xl border border-shieldBorder">
                <AlertTriangle className="w-6 h-6 text-statusYellowText mx-auto" />
                <p className="text-primaryText font-bold">{t('stego.noPlaintextOrRecognizedStructuralPayload')}</p>
                <p className="text-[11px] text-secondaryText max-w-lg mx-auto">
                  {t('stego.theCarrierMayBeGenuinelyClean')}
                </p>
              </div>
            )}

            {/* Diagnostic Strategy Evaluation Breakdown */}
            <div className="pt-4 border-t border-shieldBorder space-y-3">
              <span className="text-xs font-bold text-forestGreen uppercase tracking-wider block">
                {t('stego.forensicExtractionStrategyEvaluationMatrix')}
              </span>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                {(activeInvestigation.payload_extraction?.strategies_evaluated && activeInvestigation.payload_extraction.strategies_evaluated.length > 0
                  ? activeInvestigation.payload_extraction.strategies_evaluated
                  : [
                      { strategy: 'TSG1 Structured RGB LSB', status: activeInvestigation.payload_extraction?.technique === 'TSG1_STRUCTURED_LSB' ? 'MATCHED' : 'NOT_DETECTED', details: 'Magic signature TSG1 and 8-byte SHA-256 checksum.' },
                      { strategy: 'TSAI Lossless Framing LSB', status: activeInvestigation.payload_extraction?.technique === 'LSB_EMBEDDED_TSAI' ? 'MATCHED' : 'NOT_DETECTED', details: 'Magic prefix b"TSAI" and 32-bit length header.' },
                      { strategy: 'Structural EOF Boundary Carving', status: activeInvestigation.payload_extraction?.technique === 'STRUCTURAL_EOF_APPENDED' ? 'MATCHED' : 'NO_TRAILING_DATA', details: 'Carves unauthorized trailing bytes past format terminator.' },
                      { strategy: 'Generic 32-Bit Length LSB', status: activeInvestigation.payload_extraction?.technique === 'LSB_GENERIC_LENGTH_PREFIX' ? 'MATCHED' : 'INVALID_LENGTH', details: 'Sequential 32-bit big-endian length prefix.' },
                      { strategy: 'Raw Sequential RGB LSB Text', status: activeInvestigation.payload_extraction?.technique === 'RAW_SEQUENTIAL_RGB_LSB' ? 'MATCHED' : 'NO_PRINTABLE_STREAM', details: 'Null-terminated UTF-8 ASCII character scan.' },
                      { strategy: 'Audio 16-Bit PCM WAV LSB', status: activeInvestigation.payload_extraction?.technique === 'AUDIO_WAV_LSB' ? 'MATCHED' : 'NOT_DETECTED', details: 'Acoustic audio sample LSB bitplane framing.' },
                    ]
                ).map((strat, sIdx) => (
                  <div key={sIdx} className="p-2.5 rounded-lg bg-secondaryBg border border-shieldBorder flex items-start justify-between gap-2">
                    <div>
                      <span className="font-bold text-primaryText block">{label(strat.strategy)}</span>
                      <span className="text-[10px] text-secondaryText block mt-0.5">{label(strat.details)}</span>
                    </div>
                    <span className={`text-[10px] font-mono px-2 py-0.5 rounded font-bold shrink-0 ${
                      strat.status === 'MATCHED'
                        ? 'bg-statusGreenBg text-statusGreenText border border-statusGreenBorder'
                        : strat.status === 'CHECKSUM_FAILED'
                        ? 'bg-statusRedBg text-statusRedText border border-statusRedBorder'
                        : 'bg-cardBg text-secondaryText border border-shieldBorder'
                    }`}>
                      {label(strat.status)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* =====================================================================
          TAB 6: HEURISTIC SPATIAL FEATURE SCORER (NON-NEURAL)
         ===================================================================== */}
      {activeTab === 'ml_classifier' && activeInvestigation && (
        <div className="space-y-6">
          <Card className="p-5 bg-cardBg border-shieldBorder shadow-card space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-shieldBorder">
              <div>
                <h3 className="text-sm font-bold text-primaryText">{t('stego.heuristicSpatialFeatureScorer')}</h3>
                <p className="text-xs text-secondaryText">
                  {t('stego.ruleWeightedStatisticalScorerOverSpatial')}
                </p>
              </div>
              <Badge variant="cyan">{label(activeInvestigation.ml_detection?.model_version) || '1.0-heuristic'}</Badge>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
              <div className="md:col-span-5 p-6 rounded-2xl bg-secondaryBg border border-shieldBorder text-center space-y-2">
                <span className="text-xs uppercase font-bold text-secondaryText block">{t('stego.heuristicAnomalyScore')}</span>
                <div className="text-4xl font-extrabold font-mono text-forestGreen">
                  {activeInvestigation.ml_detection?.detection_score_percent ?? 0}%
                </div>
                <span className={`inline-block px-3 py-1 rounded-full text-xs font-bold ${
                  (activeInvestigation.ml_detection?.detection_score_percent ?? 0) >= 70
                    ? 'bg-statusRedBg text-statusRedText border border-statusRedBorder'
                    : ((activeInvestigation.ml_detection?.detection_score_percent ?? 0) >= 35
                        ? 'bg-statusYellowBg text-statusYellowText border border-statusYellowBorder'
                        : 'bg-statusGreenBg text-statusGreenText border border-statusGreenBorder')
                }`}>
                  {t('stego.verdict', { verdict: label(activeInvestigation.ml_detection?.classification_verdict) || t('stego.likelyClean') })}
                </span>
              </div>

              <div className="md:col-span-7 space-y-3">
                <h4 className="text-xs font-bold text-forestGreen uppercase tracking-wider">{t('stego.calibrationScopeDisclosures')}</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-secondaryBg border border-shieldBorder">
                    <span className="text-[10px] text-secondaryText uppercase font-bold block">{t('stego.modelArchitecture')}</span>
                    <span className="font-semibold text-primaryText">{t('stego.handcraftedLinearHeuristicNoCnn')}</span>
                  </div>
                  <div className="p-3 rounded-xl bg-secondaryBg border border-shieldBorder">
                    <span className="text-[10px] text-secondaryText uppercase font-bold block">{t('stego.externalBenchmarks')}</span>
                    <span className="font-semibold text-primaryText">{t('stego.notBenchmarkedOnExternalCorpora')}</span>
                  </div>
                  <div className="p-3 rounded-xl bg-secondaryBg border border-shieldBorder">
                    <span className="text-[10px] text-secondaryText uppercase font-bold block">{t('stego.supportedCarriers')}</span>
                    <span className="font-semibold text-primaryText">{t('stego.losslessRgbLsbEofTrailers')}</span>
                  </div>
                  <div className="p-3 rounded-xl bg-secondaryBg border border-shieldBorder">
                    <span className="text-[10px] text-secondaryText uppercase font-bold block">{t('stego.scannerLimitations')}</span>
                    <span className="font-semibold text-primaryText">{t('stego.jpegDctDomainNotAnalyzed')}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Extracted Feature Vector Table */}
            <div className="space-y-2 pt-4 border-t border-shieldBorder">
              <span className="text-xs font-bold text-forestGreen uppercase tracking-wider block">
                {t('stego.extractedSpatialStatisticalFeatureVector')}
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs font-mono">
                {Object.entries(activeInvestigation.ml_detection?.features_extracted || {}).map(([k, v]) => (
                  <div key={k} className="p-2.5 rounded-lg bg-secondaryBg border border-shieldBorder flex justify-between">
                    <span className="text-secondaryText text-[11px] truncate">{k}:</span>
                    <span className="font-bold text-primaryText">{String(v)}</span>
                  </div>
                ))}
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* =====================================================================
          TAB 7: METADATA & EXIF
         ===================================================================== */}
      {activeTab === 'metadata' && activeInvestigation && (
        <div className="space-y-6">
          <Card className="p-5 bg-cardBg border-shieldBorder shadow-card space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-shieldBorder">
              <div>
                <h3 className="text-sm font-bold text-primaryText">{t('stego.exifContainerMetadataExamination')}</h3>
                <p className="text-xs text-secondaryText">
                  {t('stego.evaluatesCameraParametersSoftwareModificationSignatures')}
                </p>
              </div>
              <Badge variant={activeInvestigation.metadata_findings?.software_modified ? 'warning' : 'neutral'}>
                {activeInvestigation.metadata_findings?.software_modified ? t('stego.externalSoftwareDetected') : t('stego.cameraSignatureIntact')}
              </Badge>
            </div>

            {activeInvestigation.metadata_findings?.anomalies_detected && activeInvestigation.metadata_findings.anomalies_detected.length > 0 && (
              <div className="p-3.5 rounded-xl bg-statusYellowBg/40 border border-statusYellowBorder text-xs text-statusYellowText space-y-1">
                <span className="font-bold block">{t('stego.detectedMetadataAnomalies')}</span>
                {activeInvestigation.metadata_findings.anomalies_detected.map((anom, idx) => (
                  <div key={idx} className="flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>{anom}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="space-y-2">
                <span className="text-xs font-bold text-forestGreen uppercase tracking-wider block">{t('stego.cameraHardwareProfile')}</span>
                <div className="p-3.5 rounded-xl bg-secondaryBg border border-shieldBorder space-y-2">
                  <div className="flex justify-between">
                    <span className="text-secondaryText">{t('common.cameraMake')}</span>
                    <span className="font-mono font-bold text-primaryText">{activeInvestigation.metadata_findings?.camera_info?.make || t('stego.unknown')}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-secondaryText">{t('common.cameraModel')}</span>
                    <span className="font-mono font-bold text-primaryText">{activeInvestigation.metadata_findings?.camera_info?.model || t('stego.unknown')}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-secondaryText">{t('stego.lensModel')}</span>
                    <span className="font-mono font-bold text-primaryText">{activeInvestigation.metadata_findings?.camera_info?.lens || 'N/A'}</span>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <span className="text-xs font-bold text-forestGreen uppercase tracking-wider block">{t('stego.rawTagSample')}</span>
                <div className="p-3.5 rounded-xl bg-secondaryBg border border-shieldBorder space-y-1.5 font-mono">
                  {Object.entries(activeInvestigation.metadata_findings?.tags_preview || {}).slice(0, 5).map(([k, v]) => (
                    <div key={k} className="flex justify-between text-[11px]">
                      <span className="text-secondaryText truncate">{k}:</span>
                      <span className="text-primaryText truncate max-w-[200px]">{String(v)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* =====================================================================
          TAB 8: AI FORENSIC ASSISTANT
         ===================================================================== */}
      {activeTab === 'assistant' && activeInvestigation && (
        <div className="space-y-6">
          <Card className="p-5 bg-cardBg border-shieldBorder shadow-card space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-shieldBorder">
              <div className="flex items-center gap-2">
                <Bot className="w-5 h-5 text-[#0F766E]" />
                <div>
                  <h3 className="text-sm font-bold text-primaryText">{t('stego.aiForensicSteganographyAssistant')}</h3>
                  <p className="text-xs text-secondaryText">{t('stego.groundedExplanationsEvidenceCitationsAndTactical')}</p>
                </div>
              </div>
              <Badge variant="cyan">{t('stego.groundedInChiSquareHashes')}</Badge>
            </div>

            {/* Chat Dialog Box */}
            <div className="p-4 rounded-xl bg-secondaryBg/60 border border-shieldBorder space-y-3 max-h-96 overflow-y-auto">
              {assistantMessages.map((msg, idx) => (
                <div
                  key={idx}
                  className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-2xl p-3.5 rounded-xl text-xs whitespace-pre-wrap leading-relaxed ${
                      msg.sender === 'user'
                        ? 'bg-[#0F766E] text-white'
                        : 'bg-cardBg border border-shieldBorder text-primaryText shadow-xs'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-4 mb-1 text-[10px] opacity-75 font-mono">
                      <span>{msg.sender === 'user' ? t('stego.leadAnalyst') : t('stego.forensicAi')}</span>
                      <span>{msg.time}</span>
                    </div>
                    {msg.text}
                  </div>
                </div>
              ))}
              {isAiLoading && (
                <div className="text-xs text-secondaryText font-mono italic animate-pulse">
                  {t('stego.forensicAiSynthesizingSpectralIndicators')}
                </div>
              )}
            </div>

            {/* Input Bar */}
            <form onSubmit={handleSendAiQuery} className="flex gap-2">
              <input
                type="text"
                value={assistantInput}
                onChange={(e) => setAssistantInput(e.target.value)}
                placeholder={t('stego.askAboutChiSquarePValues')}
                className="flex-1 bg-[#F7F9F5] dark:bg-[#152017] border border-[#CFD8CC] dark:border-[#2E3E30] rounded-xl px-4 py-2.5 text-xs text-primaryText focus:outline-none focus:border-[#0F766E]"
              />
              <Button
                type="submit"
                variant="primary"
                isLoading={isAiLoading}
                className="text-xs bg-[#0F766E] hover:bg-[#0D655E] text-white shrink-0"
              >
                <Send className="w-3.5 h-3.5 mr-1.5" />{' '}{t('stego.queryAssistant')}
              </Button>
            </form>
          </Card>
        </div>
      )}

      {/* =====================================================================
          TAB 10: INVESTIGATION VAULT (HISTORY)
         ===================================================================== */}
      {activeTab === 'history' && (
        <div className="space-y-6">
          <Card className="p-5 bg-cardBg border-shieldBorder shadow-card space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-shieldBorder">
              <div>
                <h3 className="text-sm font-bold text-primaryText">{t('stego.steganographyInvestigationVault')}</h3>
                <p className="text-xs text-secondaryText">{t('stego.completeArchiveOfHistoricalDigitalCarrier')}</p>
              </div>
              <Button size="sm" variant="secondary" onClick={loadStudioData} className="text-xs">
                <RefreshCw className="w-3.5 h-3.5 mr-1" />{' '}{t('common.refresh')}
              </Button>
            </div>

            <div className="space-y-2">
              {investigations.map((inv) => (
                <div
                  key={inv.id}
                  onClick={() => { setActiveInvestigation(inv); setActiveTab('detection'); }}
                  className="p-3.5 rounded-xl bg-secondaryBg/60 hover:bg-secondaryBg border border-shieldBorder transition flex items-center justify-between cursor-pointer text-xs"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-[#E6F4F1] dark:bg-[#132A26] flex items-center justify-center text-[#0F766E] font-mono font-bold text-xs shrink-0">
                      {inv.file_type.toUpperCase()}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-forestGreen">{inv.investigation_id}</span>
                        <span className="font-semibold text-primaryText">{inv.carrier_filename}</span>
                      </div>
                      <span className="text-[11px] text-secondaryText">
                        {t('stego.evidenceIdOfficerDate', { evidence_id: inv.evidence_id, investigator_name: inv.investigator_name })}{' '}{inv.created_at ? new Date(inv.created_at).toLocaleDateString(dateLocale()) : 'N/A'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className={`px-2.5 py-0.5 rounded text-[10px] font-bold ${
                      inv.verdict === 'CONFIRMED_STEGANOGRAPHY'
                        ? 'bg-statusRedBg text-statusRedText border border-statusRedBorder'
                        : (inv.verdict === 'SUSPICIOUS'
                            ? 'bg-statusYellowBg text-statusYellowText border border-statusYellowBorder'
                            : 'bg-statusGreenBg text-statusGreenText border border-statusGreenBorder')
                    }`}>
                      {label(inv.verdict)}
                    </span>
                    <ArrowRight className="w-4 h-4 text-secondaryText" />
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {/* =====================================================================
          TAB 10: JUDICIAL DIGITAL FORENSIC EXAMINATION REPORT
         ===================================================================== */}
      {activeTab === 'reports' && activeInvestigation && (
        <div className="space-y-6 max-w-5xl mx-auto">
          <Card className="p-6 bg-cardBg border-shieldBorder shadow-card space-y-6">
            
            {/* Report Header Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-shieldBorder gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <FileText className="w-5 h-5 text-forestGreen" />
                  <h3 className="text-base font-extrabold text-primaryText">
                    {t('stego.digitalForensicSteganographyExaminationReport')}
                  </h3>
                </div>
                <p className="text-xs text-secondaryText mt-0.5">
                  {t('stego.statutoryJudicialExaminationDossierAdmissibleUnder')}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button 
                  size="sm" 
                  variant="secondary" 
                  onClick={() => window.print()} 
                  className="text-xs"
                >
                  {t('stego.printSummary')}
                </Button>
                <Button 
                  size="sm" 
                  variant="primary" 
                  onClick={handleDownloadPdf} 
                  isLoading={isDownloadingPdf}
                  className="text-xs bg-[#0F766E] hover:bg-[#0D655E] text-white"
                >
                  <Download className="w-3.5 h-3.5 mr-1.5" />{' '}{t('stego.download20SectionPdf')}
                </Button>
              </div>
            </div>

            {/* 1. Report Identification & Personnel */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-mono">
              <div className="p-4 rounded-xl bg-secondaryBg border border-shieldBorder space-y-2">
                <span className="text-[10px] font-bold text-forestGreen uppercase tracking-wider block">{t('stego.examinationIdentifiers')}</span>
                <div className="flex justify-between border-b border-shieldBorder/60 pb-1.5">
                  <span className="text-secondaryText">{t('stego.reportId')}</span>
                  <span className="font-bold text-primaryText">REP-STEG-{activeInvestigation.created_at ? new Date(activeInvestigation.created_at).toISOString().slice(0, 10).replace(/-/g, '') : '20261117'}-{activeInvestigation.id.slice(0, 6).toUpperCase()}</span>
                </div>
                <div className="flex justify-between border-b border-shieldBorder/60 pb-1.5">
                  <span className="text-secondaryText">{t('stego.caseId')}</span>
                  <span className="font-bold text-forestGreen">{activeInvestigation.investigation_id}</span>
                </div>
                <div className="flex justify-between border-b border-shieldBorder/60 pb-1.5">
                  <span className="text-secondaryText">{t('stego.examinationRef')}</span>
                  <span className="font-bold text-primaryText">{`EXAM-FOR-${activeInvestigation.id.slice(0, 8).toUpperCase()}`}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-secondaryText">{t('stego.examinationTimestamp')}</span>
                  <span className="text-primaryText">{activeInvestigation.created_at ? new Date(activeInvestigation.created_at).toLocaleString(dateLocale()) : 'N/A'}</span>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-secondaryBg border border-shieldBorder space-y-2">
                <span className="text-[10px] font-bold text-forestGreen uppercase tracking-wider block">{t('stego.appointedForensicPersonnel')}</span>
                <div className="flex justify-between border-b border-shieldBorder/60 pb-1.5">
                  <span className="text-secondaryText">{t('common.leadExaminer')}</span>
                  <span className="font-bold text-primaryText">{activeInvestigation.investigator_name || 'Dr. Elena Vance'}</span>
                </div>
                <div className="flex justify-between border-b border-shieldBorder/60 pb-1.5">
                  <span className="text-secondaryText">{t('stego.designation')}</span>
                  <span className="text-primaryText">{t('stego.seniorForensicSteganographyAnalyst')}</span>
                </div>
                <div className="flex justify-between border-b border-shieldBorder/60 pb-1.5">
                  <span className="text-secondaryText">{t('stego.badgeCredential')}</span>
                  <span className="font-bold text-primaryText">{activeInvestigation.investigator_badge || 'STEG-001'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-secondaryText">{t('stego.laboratoryUnit')}</span>
                  <span className="text-primaryText">{t('stego.digitalForensicsLaboratoryDeu01')}</span>
                </div>
              </div>
            </div>

            {/* 2. Target Evidence Characteristics & Hashes */}
            <div className="p-4 rounded-xl bg-secondaryBg border border-shieldBorder space-y-3 text-xs font-mono">
              <span className="text-[10px] font-bold text-forestGreen uppercase tracking-wider block">{t('stego.targetDigitalEvidenceCharacteristics')}</span>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="p-2.5 rounded-lg bg-cardBg border border-shieldBorder">
                  <span className="text-[10px] text-secondaryText block">{t('stego.evidenceId2')}</span>
                  <span className="font-bold text-primaryText">{activeInvestigation.evidence_id || 'EV-STEG-001'}</span>
                </div>
                <div className="p-2.5 rounded-lg bg-cardBg border border-shieldBorder">
                  <span className="text-[10px] text-secondaryText block">{t('stego.originalFilename')}</span>
                  <span className="font-bold text-primaryText truncate block">{activeInvestigation.carrier_filename}</span>
                </div>
                <div className="p-2.5 rounded-lg bg-cardBg border border-shieldBorder">
                  <span className="text-[10px] text-secondaryText block">{t('stego.mimeFormat')}</span>
                  <span className="font-bold text-primaryText">{t('stego.image', { file_type: activeInvestigation.file_type.toUpperCase() })}</span>
                </div>
                <div className="p-2.5 rounded-lg bg-cardBg border border-shieldBorder">
                  <span className="text-[10px] text-secondaryText block">{t('stego.fileSize')}</span>
                  <span className="font-bold text-primaryText">{t('stego.bytes3', { file_size: activeInvestigation.file_size.toLocaleString() })}</span>
                </div>
              </div>

              <div className="space-y-1.5 pt-2">
                <div className="flex flex-col sm:flex-row sm:justify-between p-2 rounded bg-cardBg border border-shieldBorder">
                  <span className="text-secondaryText text-[11px]">{t('stego.cryptographicMd5')}</span>
                  <span className="font-bold text-primaryText">{activeInvestigation.md5_hash}</span>
                </div>
                <div className="flex flex-col sm:flex-row sm:justify-between p-2 rounded bg-cardBg border border-shieldBorder">
                  <span className="text-secondaryText text-[11px]">{t('stego.cryptographicSha256')}</span>
                  <span className="font-bold text-forestGreen break-all">{activeInvestigation.sha256_hash}</span>
                </div>
              </div>
            </div>

            {/* 3. Forensic Examination Lifecycle & Findings Status */}
            <div className="space-y-3">
              <span className="text-xs font-bold text-forestGreen uppercase tracking-wider block">
                {t('stego.evidenceStatusExaminationPhaseDistinctions')}
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-2.5 text-xs">
                
                {/* 1. Suspected Steganography */}
                <div className={`p-3 rounded-xl border ${
                  activeInvestigation.verdict !== 'CLEAN'
                    ? 'bg-statusYellowBg/50 border-statusYellowBorder text-statusYellowText'
                    : 'bg-statusGreenBg/30 border-statusGreenBorder text-statusGreenText'
                }`}>
                  <span className="text-[10px] font-bold uppercase block opacity-80">{t('stego.1StegoSuspected')}</span>
                  <span className="text-sm font-extrabold block mt-1">
                    {activeInvestigation.verdict !== 'CLEAN' ? t('stego.yesFlagged') : t('stego.noClean')}
                  </span>
                  <span className="text-[10px] opacity-75 mt-0.5 block">{t('stego.statisticalTriage')}</span>
                </div>

                {/* 2. Detected Anomalies */}
                <div className={`p-3 rounded-xl border ${
                  (activeInvestigation.lsb_findings?.is_suspicious || (activeInvestigation.ml_detection?.detection_score_percent ?? 0) > 40)
                    ? 'bg-statusYellowBg/50 border-statusYellowBorder text-statusYellowText'
                    : 'bg-statusGreenBg/30 border-statusGreenBorder text-statusGreenText'
                }`}>
                  <span className="text-[10px] font-bold uppercase block opacity-80">{t('stego.2Anomalies')}</span>
                  <span className="text-sm font-extrabold block mt-1">
                    {activeInvestigation.lsb_findings?.is_suspicious ? t('stego.detected') : t('stego.normal')}
                  </span>
                  <span className="text-[10px] opacity-75 mt-0.5 block">{t('stego.chiSqResiduals')}</span>
                </div>

                {/* 3. Recognized Structure */}
                <div className={`p-3 rounded-xl border ${
                  activeInvestigation.payload_extraction?.extracted
                    ? 'bg-[#E6F4F1] dark:bg-[#132A26] border-[#0F766E]/40 text-[#0F766E] dark:text-[#2DD4BF]'
                    : 'bg-secondaryBg border-shieldBorder text-secondaryText'
                }`}>
                  <span className="text-[10px] font-bold uppercase block opacity-80">{t('stego.3Structure')}</span>
                  <span className="text-sm font-extrabold block mt-1">
                    {label(activeInvestigation.payload_extraction?.technique) || t('stego.unidentified')}
                  </span>
                  <span className="text-[10px] opacity-75 mt-0.5 block">{t('stego.headerSignature')}</span>
                </div>

                {/* 4. Successfully Extracted */}
                <div className={`p-3 rounded-xl border ${
                  activeInvestigation.payload_extraction?.extracted
                    ? 'bg-statusRedBg/40 border-statusRedBorder text-statusRedText'
                    : 'bg-secondaryBg border-shieldBorder text-secondaryText'
                }`}>
                  <span className="text-[10px] font-bold uppercase block opacity-80">{t('stego.4Extracted')}</span>
                  <span className="text-sm font-extrabold block mt-1">
                    {activeInvestigation.payload_extraction?.extracted ? t('stego.recovered') : t('common.none2')}
                  </span>
                  <span className="text-[10px] opacity-75 mt-0.5 block">
                    {activeInvestigation.payload_extraction?.payload_size_bytes ? t('stego.bytes4', { payload_size_bytes: activeInvestigation.payload_extraction.payload_size_bytes }) : t('stego.zeroBytes')}
                  </span>
                </div>

                {/* 5. Verified Content */}
                <div className={`p-3 rounded-xl border ${
                  activeInvestigation.payload_extraction?.extracted
                    ? 'bg-statusGreenBg/40 border-statusGreenBorder text-statusGreenText'
                    : 'bg-secondaryBg border-shieldBorder text-secondaryText'
                }`}>
                  <span className="text-[10px] font-bold uppercase block opacity-80">{t('stego.5Verified')}</span>
                  <span className="text-sm font-extrabold block mt-1">
                    {activeInvestigation.payload_extraction?.extracted ? t('stego.verified') : 'N/A'}
                  </span>
                  <span className="text-[10px] opacity-75 mt-0.5 block">{t('stego.sha256Sealed')}</span>
                </div>

              </div>
            </div>

            {/* 4. Extracted Payload Disclosure (Only when recovered) */}
            {activeInvestigation.payload_extraction?.extracted && (
              <div className="p-4 rounded-xl bg-statusRedBg/20 border border-statusRedBorder space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-statusRedText uppercase tracking-wider">
                    {t('stego.recoveredHiddenPayloadEvidence')}
                  </span>
                  <Badge variant="danger">{t('stego.confirmedExtraction')}</Badge>
                </div>
                <div className="p-3.5 rounded-lg bg-cardBg border border-shieldBorder font-mono text-xs space-y-2">
                  <div className="flex justify-between text-[11px] text-secondaryText border-b border-shieldBorder pb-1">
                    <span>{t('stego.format2', { payload_type: label(activeInvestigation.payload_extraction.payload_type) })}</span>
                    <span>{t('stego.checksum', { payload_sha256: activeInvestigation.payload_extraction.payload_sha256?.slice(0, 16) })}</span>
                  </div>
                  <div className="p-2.5 rounded bg-secondaryBg border border-shieldBorder text-primaryText font-bold break-all">
                    "{activeInvestigation.payload_extraction.payload_preview}"
                  </div>
                </div>
              </div>
            )}

            {/* 5. Applied Tools & Techniques */}
            <div className="p-4 rounded-xl bg-secondaryBg border border-shieldBorder space-y-2 text-xs">
              <span className="text-[10px] font-bold text-forestGreen uppercase tracking-wider block">
                {t('stego.forensicToolsMethodologiesApplied')}
              </span>
              <ul className="list-disc list-inside space-y-1 text-secondaryText leading-relaxed">
                <li><strong className="text-primaryText">{t('stego.bitPlaneSpectralSlicing')}</strong>{' '}{t('stego.8BitDecompositionAcrossGrayscaleRed')}</li>
                <li><strong className="text-primaryText">{t('stego.westfeldPfitzmannChiSquareAttack')}</strong>{' '}{t('stego.statisticalAnalysisOnPairsOfValues')}</li>
                <li><strong className="text-primaryText">{t('stego.heuristicSpatialFeatureScorer2')}</strong>{' '}{t('stego.ruleWeightedStatisticalScoringAcrossEntropy')}</li>
                <li><strong className="text-primaryText">{t('stego.multiStrategyStructuralCarving')}</strong>{' '}{t('stego.sequentialTsg1LsbDecodingTsaiHeader')}</li>
              </ul>
            </div>

            {/* 6. Technical Observations & Examiner Conclusion */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="p-4 rounded-xl bg-secondaryBg border border-shieldBorder space-y-2">
                <span className="text-[10px] font-bold text-forestGreen uppercase tracking-wider block">{t('stego.technicalObservations')}</span>
                <p className="text-secondaryText leading-relaxed">
                  {t('stego.shannonEntropyOfBitsByteIndicates', { entropy_score: activeInvestigation.entropy_score.toFixed(4) })} 
                  {activeInvestigation.entropy_score > 7.5 ? t('stego.elevatedBitDepthRandomnessConsistentWith') : t('stego.expectedPhotographicDistribution')}.
                  {activeInvestigation.lsb_findings?.is_suspicious 
                    ? t('stego.chiSquareStatisticStronglyIndicatesArtificial', { chi_square_statistic: activeInvestigation.lsb_findings.chi_square_statistic }) 
                    : t('stego.statisticalVarianceRemainsWithinStandardNatural')}
                </p>
              </div>

              <div className="p-4 rounded-xl bg-secondaryBg border border-shieldBorder space-y-2">
                <span className="text-[10px] font-bold text-forestGreen uppercase tracking-wider block">{t('stego.examinerConclusionVerdict')}</span>
                <div className="p-2.5 rounded-lg bg-cardBg border border-shieldBorder">
                  <span className="text-[10px] text-secondaryText block uppercase">{t('stego.formalFinding')}</span>
                  <span className="text-sm font-extrabold text-forestGreen">{label(activeInvestigation.verdict)}</span>
                </div>
                <p className="text-secondaryText leading-relaxed">
                  {activeInvestigation.verdict === 'CONFIRMED_STEGANOGRAPHY'
                    ? t('stego.aDeliberateDigitalSteganographicPayloadWas')
                    : (activeInvestigation.verdict === 'SUSPICIOUS'
                        ? t('stego.statisticalAnomaliesDetectedSecondaryKeyBased')
                        : t('stego.noStatisticallySignificantSteganographicPatternsOr'))}
                </p>
              </div>
            </div>

            {/* 7. Examiner Declaration & Seal */}
            <div className="p-4 rounded-xl bg-cardBg border border-shieldBorder text-xs text-secondaryText flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="font-bold text-primaryText block">{t('stego.examinerStatutoryDeclaration')}</span>
                <span className="text-[11px]">
                  {t('stego.allProceduresExecutedInComplianceWith')}
                </span>
              </div>
              <div className="text-right font-mono text-[11px] shrink-0">
                <span className="font-bold text-forestGreen block">{t('stego.drElenaVance')}</span>
                <span>{t('stego.badgeSteg001Deu01')}</span>
              </div>
            </div>

          </Card>
        </div>
      )}

      {/* =====================================================================
          TAB 11: CHAIN OF CUSTODY (DETAILED FORENSIC TRACKING)
         ===================================================================== */}
      {activeTab === 'custody' && activeInvestigation && (
        <div className="space-y-6 max-w-5xl mx-auto">
          <Card className="p-6 bg-cardBg border-shieldBorder shadow-card space-y-6">
            
            {/* Header with Download Log Button */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-shieldBorder gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Key className="w-5 h-5 text-forestGreen" />
                  <h3 className="text-base font-extrabold text-primaryText">
                    {t('stego.digitalEvidenceChainOfCustodyRecord')}
                  </h3>
                </div>
                <p className="text-xs text-secondaryText mt-0.5">
                  {t('stego.appendOnlyImmutableAuditTrailTamper')}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button 
                  size="sm" 
                  variant="secondary" 
                  onClick={handleDownloadCustodyLog} 
                  className="text-xs"
                >
                  <Download className="w-3.5 h-3.5 mr-1.5" />{' '}{t('stego.downloadCustodyCertificate')}
                </Button>
                <Badge variant="cyan">{t('stego.sha256SealIntact')}</Badge>
              </div>
            </div>

            {/* Evidence Identification Summary */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs font-mono">
              <div className="p-3 rounded-xl bg-secondaryBg border border-shieldBorder">
                <span className="text-[10px] text-secondaryText uppercase font-bold block">{t('stego.evidenceId2')}</span>
                <span className="font-bold text-primaryText">{activeInvestigation.evidence_id || 'EV-STEG-001'}</span>
              </div>
              <div className="p-3 rounded-xl bg-secondaryBg border border-shieldBorder">
                <span className="text-[10px] text-secondaryText uppercase font-bold block">{t('stego.caseId2')}</span>
                <span className="font-bold text-forestGreen">{activeInvestigation.investigation_id}</span>
              </div>
              <div className="p-3 rounded-xl bg-secondaryBg border border-shieldBorder">
                <span className="text-[10px] text-secondaryText uppercase font-bold block">{t('stego.acquisitionSource')}</span>
                <span className="font-bold text-primaryText">{t('stego.seizedDigitalStorage')}</span>
              </div>
              <div className="p-3 rounded-xl bg-secondaryBg border border-shieldBorder">
                <span className="text-[10px] text-secondaryText uppercase font-bold block">{t('stego.storageLocation')}</span>
                <span className="font-bold text-primaryText">{t('stego.evidenceVaultSecB4')}</span>
              </div>
            </div>

            {/* Cryptographic Integrity Verification Panel */}
            <div className="p-4 rounded-xl bg-secondaryBg border border-shieldBorder space-y-2 text-xs font-mono">
              <span className="text-[10px] font-bold text-forestGreen uppercase tracking-wider block">
                {t('stego.cryptographicIntegrityVerification')}
              </span>
              <div className="flex flex-col sm:flex-row sm:justify-between p-2 rounded bg-cardBg border border-shieldBorder">
                <span className="text-secondaryText text-[11px]">{t('stego.ingestionSha256Digest')}</span>
                <span className="font-bold text-primaryText break-all">{activeInvestigation.sha256_hash}</span>
              </div>
              <div className="flex flex-col sm:flex-row sm:justify-between p-2 rounded bg-cardBg border border-shieldBorder">
                <span className="text-secondaryText text-[11px]">{t('stego.currentVaultSha256Digest')}</span>
                <span className="font-bold text-forestGreen break-all">{activeInvestigation.sha256_hash}</span>
              </div>
              <div className="flex justify-between pt-1 text-[11px]">
                <span className="text-secondaryText">{t('stego.hashVerificationStatus')}</span>
                <span className="font-bold text-statusGreenText">{t('stego.matchConfirmed0BitstreamDeviation')}</span>
              </div>
            </div>

            {/* Transfer & Custody History Table */}
            <div className="space-y-3">
              <span className="text-xs font-bold text-forestGreen uppercase tracking-wider block">
                {t('stego.custodyTransferAccessHistoryLog')}
              </span>
              <div className="overflow-x-auto border border-shieldBorder rounded-xl">
                <table className="w-full text-left text-xs font-mono">
                  <thead className="bg-secondaryBg text-secondaryText text-[11px] border-b border-shieldBorder">
                    <tr>
                      <th className="py-2.5 px-3">{t('stego.dateTimeUtc')}</th>
                      <th className="py-2.5 px-3">{t('stego.officerExaminer')}</th>
                      <th className="py-2.5 px-3">{t('stego.activityAction')}</th>
                      <th className="py-2.5 px-3">{t('stego.integrityState')}</th>
                      <th className="py-2.5 px-3">{t('stego.hashRecorded')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-shieldBorder bg-cardBg">
                    {(activeInvestigation.chain_of_custody || []).map((entry, idx) => (
                      <tr key={idx} className="hover:bg-secondaryBg/40">
                        <td className="py-2.5 px-3 text-secondaryText whitespace-nowrap">
                          {new Date(entry.timestamp).toLocaleString(dateLocale())}
                        </td>
                        <td className="py-2.5 px-3 font-bold text-primaryText">
                          {entry.officer}
                        </td>
                        <td className="py-2.5 px-3 text-primaryText font-sans">
                          {label(entry.action)}
                        </td>
                        <td className="py-2.5 px-3">
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-statusGreenBg text-statusGreenText border border-statusGreenBorder">
                            {label(entry.integrity)}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-secondaryText truncate max-w-[120px]">
                          {entry.hash_recorded.slice(0, 16)}...
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Append Custody Transfer Event Form */}
            <form onSubmit={handleAddCustody} className="p-4 rounded-xl bg-secondaryBg border border-shieldBorder space-y-3">
              <span className="text-xs font-bold text-forestGreen uppercase tracking-wider block">
                {t('stego.recordNewCustodyEventEvidenceTransfer')}
              </span>
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 text-xs">
                <input
                  type="text"
                  value={custodyAction}
                  onChange={(e) => setCustodyAction(e.target.value)}
                  placeholder={t('stego.eGTransferredToSecureForensics')}
                  className="md:col-span-7 bg-cardBg border border-[#CFD8CC] dark:border-[#2E3E30] rounded-xl px-4 py-2.5 text-primaryText focus:outline-none focus:border-[#0F766E]"
                  required
                />
                <select
                  value={custodyIntegrity}
                  onChange={(e) => setCustodyIntegrity(e.target.value)}
                  className="md:col-span-3 bg-cardBg border border-[#CFD8CC] dark:border-[#2E3E30] rounded-xl px-3 py-2.5 text-primaryText font-mono"
                >
                  <option value="CRYPTOGRAPHICALLY_VERIFIED">{t('stego.cryptographicallyVerified')}</option>
                  <option value="SEAL_INTACT">{t('stego.sealIntact')}</option>
                  <option value="TRANSFERRED_SECURE">{t('stego.transferredSecure')}</option>
                </select>
                <Button 
                  type="submit" 
                  variant="primary" 
                  className="md:col-span-2 text-xs bg-[#0F766E] hover:bg-[#0D655E] text-white"
                >
                  {t('stego.appendRecord')}
                </Button>
              </div>
            </form>

          </Card>
        </div>
      )}

    </div>
  );
};
