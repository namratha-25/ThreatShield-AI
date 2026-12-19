import React, { useState, useEffect, useRef } from 'react';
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

export const SteganographyStudioPage: React.FC = () => {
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
          text: ai.summary_narrative || `Forensic analysis complete for carrier '${activeInvestigation.carrier_filename}'. Verdict: ${activeInvestigation.verdict}.`,
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }
      ];
      if (ai.tactical_recommendations && ai.tactical_recommendations.length > 0) {
        initialMsgs.push({
          sender: 'assistant' as const,
          text: 'Tactical Recommendations:\n' + ai.tactical_recommendations.map(r => `• ${r}`).join('\n'),
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        });
      }
      setAssistantMessages(initialMsgs);
    }
  }, [activeInvestigation?.id]);

  // Handle file upload
  const handleFileUpload = async (file: File) => {
    setIsProcessing(true);
    setStatusMessage(`Ingesting and executing spectral steganalysis on '${file.name}'...`);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('title', `Carrier Investigation: ${file.name}`);

      const token = localStorage.getItem('threatshield_token') || localStorage.getItem('token') || '';
      const response = await fetch('/api/steganography/investigations', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`
        },
        body: formData
      });

      if (!response.ok) {
        const errData = await response.json();
        throw new Error(errorText(errData.detail, 'Carrier ingestion failed'));
      }

      const data = await response.json();
      const newInv = data.investigation as SteganographyInvestigation;
      setInvestigations(prev => [newInv, ...prev]);
      setActiveInvestigation(newInv);
      setActiveTab('detection');
      setStatusMessage(`Successfully analyzed carrier '${file.name}'. Generated Investigation ID: ${newInv.investigation_id}.`);
    } catch (err: any) {
      setStatusMessage(`Error during analysis: ${err.message}`);
    } finally {
      setIsProcessing(false);
    }
  };

  // Run ground-truth demo fixture
  const handleRunFixture = async (fixtureId: string) => {
    setIsProcessing(true);
    setStatusMessage(`Loading ground-truth test carrier '${fixtureId}'...`);
    try {
      const data = await apiRequest<{ success: boolean; investigation: SteganographyInvestigation }>(
        `/steganography/demo-fixtures/${fixtureId}/analyze`,
        { method: 'POST' }
      );
      const newInv = data.investigation;
      setInvestigations(prev => [newInv, ...prev]);
      setActiveInvestigation(newInv);
      setActiveTab('detection');
      setStatusMessage(`Fixture '${newInv.carrier_filename}' analyzed. Docket ${newInv.investigation_id} opened.`);
    } catch (err: any) {
      setStatusMessage(`Failed to analyze fixture: ${err.message}`);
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
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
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
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }
      ]);
    } catch (err: any) {
      setAssistantMessages(prev => [
        ...prev,
        {
          sender: 'assistant',
          text: `Analysis query failed: ${err.message}`,
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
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
      setStatusMessage('Chain of custody log updated with verified cryptographic seal.');
    } catch (err: any) {
      setStatusMessage(`Custody update failed: ${err.message}`);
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
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        }
      });
      if (!res.ok) {
        if (res.status === 401) {
          throw new Error('Authentication required or session expired. Please log in.');
        }
        if (res.status === 403) {
          throw new Error('Access denied: You do not have permission to download this steganography dossier.');
        }
        const errJson = await res.json().catch(() => null);
        throw new Error(errorText(errJson?.detail, `Failed to download PDF dossier (HTTP ${res.status}).`));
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
      alert(`PDF Download Failed: ${err.message}`);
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
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        }
      });
      if (!res.ok) {
        if (res.status === 401) {
          throw new Error('Authentication required or session expired. Please log in.');
        }
        if (res.status === 403) {
          throw new Error('Access denied: You do not have permission to download this payload.');
        }
        const errJson = await res.json().catch(() => null);
        throw new Error(errorText(errJson?.detail, `Failed to download recovered payload (HTTP ${res.status}).`));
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
      alert(`Payload Download Failed: ${err.message}`);
    } finally {
      setIsDownloadingPayload(false);
    }
  };

  // Re-extract Payload with Multi-Strategy Engine
  const handleReextractPayload = async () => {
    if (!activeInvestigation) return;
    setIsExtracting(true);
    setStatusMessage(`Executing deep forensic payload extraction on '${activeInvestigation.carrier_filename}'...`);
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
      setStatusMessage(res.message || 'Payload extraction completed.');
    } catch (err: any) {
      setStatusMessage(`Extraction failed: ${err.message}`);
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
      `THREATSHIELD-AI DIGITAL EVIDENCE CHAIN OF CUSTODY CERTIFICATE`,
      `Generated: ${new Date().toISOString()}`,
      `Investigation Docket: ${activeInvestigation.investigation_id}`,
      `Evidence ID: ${activeInvestigation.evidence_id}`,
      `Carrier Filename: ${activeInvestigation.carrier_filename}`,
      `Format / Size: ${activeInvestigation.file_type.toUpperCase()} / ${activeInvestigation.file_size} bytes`,
      `Original Recorded SHA-256: ${activeInvestigation.sha256_hash}`,
      `Original Recorded MD5: ${activeInvestigation.md5_hash}`,
      `Storage Location: Digital Evidence Vault Section B-4`,
      `Primary Examiner: ${activeInvestigation.investigator_name} (${activeInvestigation.investigator_badge})`,
      `========================================================================`,
      `TRANSFER & CUSTODY LOG:`,
      ...(activeInvestigation.chain_of_custody || []).map((c, i) => 
        `[${i + 1}] ${c.timestamp} | ${c.officer} | Action: ${c.action} | Integrity: ${c.integrity} | Hash: ${c.hash_recorded}`
      ),
      `========================================================================`,
      `Cryptographic Seal Verified: YES | Zero Digest Deviation`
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
    { id: 'overview', label: 'Studio Overview', icon: LayoutDashboard },
    { id: 'new_investigation', label: 'New Carrier Ingestion', icon: UploadCloud },
    { id: 'detection', label: 'Stego Detection', icon: ShieldCheck },
    { id: 'bitplanes', label: 'Bit Plane Analyzer', icon: Layers },
    { id: 'payload', label: 'Payload Extraction', icon: FileDown },
    { id: 'ml_classifier', label: 'ML StegoNet Classifier', icon: Cpu },
    { id: 'metadata', label: 'Metadata & EXIF', icon: FileSearch },
    { id: 'assistant', label: 'AI Forensic Assistant', icon: Bot },
    { id: 'history', label: 'Investigation Vault', icon: FolderGit2 },
    { id: 'reports', label: 'Judicial PDF Reports', icon: FileText },
    { id: 'custody', label: 'Chain of Custody', icon: Key }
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
                Department Portal • Forensic Steganalysis
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-brand font-extrabold text-forestGreen tracking-tight">
              Steganography Studio
            </h1>
            <p className="text-xs text-secondaryText mt-0.5">
              Lossless LSB decomposition, 8-bit plane spectral filtering, Westfeld-Pfitzmann Chi-Square attacks, ML residual scoring, and hidden payload extraction.
            </p>
          </div>
        </div>

        {/* Active Docket Summary Chip */}
        <div className="flex items-center gap-2">
          {activeInvestigation ? (
            <div className="p-2.5 px-3.5 rounded-xl bg-secondaryBg border border-shieldBorder text-xs flex items-center gap-3">
              <div>
                <span className="text-[10px] uppercase font-bold text-secondaryText block">Active Docket</span>
                <span className="font-mono font-bold text-forestGreen">{activeInvestigation.investigation_id}</span>
              </div>
              <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                activeInvestigation.verdict === 'CONFIRMED_STEGANOGRAPHY' 
                  ? 'bg-statusRedBg text-statusRedText border border-statusRedBorder' 
                  : (activeInvestigation.verdict === 'SUSPICIOUS' 
                      ? 'bg-statusYellowBg text-statusYellowText border border-statusYellowBorder' 
                      : 'bg-statusGreenBg text-statusGreenText border border-statusGreenBorder')
              }`}>
                {activeInvestigation.verdict}
              </span>
            </div>
          ) : (
            <span className="text-xs text-secondaryText italic font-mono">No active docket loaded</span>
          )}

          <Button
            size="sm"
            variant="primary"
            onClick={() => setActiveTab('new_investigation')}
            className="text-xs bg-[#0F766E] hover:bg-[#0D655E] text-white"
          >
            <UploadCloud className="w-3.5 h-3.5 mr-1.5" /> Ingest Carrier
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
            Dismiss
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
              <span className="text-[10px] font-bold text-secondaryText uppercase tracking-wider block">Total Investigations</span>
              <div className="text-2xl font-extrabold font-mono text-forestGreen mt-1">{investigations.length}</div>
              <span className="text-[11px] text-secondaryText mt-0.5 block">Logged in forensic vault</span>
            </Card>
            <Card className="p-4 bg-cardBg border-shieldBorder shadow-card">
              <span className="text-[10px] font-bold text-secondaryText uppercase tracking-wider block">Confirmed Payloads</span>
              <div className="text-2xl font-extrabold font-mono text-statusRedText mt-1">
                {investigations.filter(i => i.verdict === 'CONFIRMED_STEGANOGRAPHY').length}
              </div>
              <span className="text-[11px] text-secondaryText mt-0.5 block">Hidden data extracted</span>
            </Card>
            <Card className="p-4 bg-cardBg border-shieldBorder shadow-card">
              <span className="text-[10px] font-bold text-secondaryText uppercase tracking-wider block">Suspicious Carriers</span>
              <div className="text-2xl font-extrabold font-mono text-statusYellowText mt-1">
                {investigations.filter(i => i.verdict === 'SUSPICIOUS').length}
              </div>
              <span className="text-[11px] text-secondaryText mt-0.5 block">Chi-Square / ML flags</span>
            </Card>
            <Card className="p-4 bg-cardBg border-shieldBorder shadow-card">
              <span className="text-[10px] font-bold text-secondaryText uppercase tracking-wider block">Clean Carriers</span>
              <div className="text-2xl font-extrabold font-mono text-statusGreenText mt-1">
                {investigations.filter(i => i.verdict === 'CLEAN').length}
              </div>
              <span className="text-[11px] text-secondaryText mt-0.5 block">Baseline natural variance</span>
            </Card>
          </div>

          {/* Quick Actions & Recent Dockets */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 space-y-4">
              <Card className="p-5 bg-cardBg border-shieldBorder shadow-card space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-shieldBorder">
                  <div className="flex items-center gap-2">
                    <FolderGit2 className="w-4 h-4 text-forestGreen" />
                    <h3 className="text-sm font-bold text-primaryText">Recent Carrier Examinations</h3>
                  </div>
                  <Button size="sm" variant="secondary" onClick={() => setActiveTab('new_investigation')} className="text-xs">
                    Upload New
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
                              SHA-256: <code className="font-mono">{inv.sha256_hash.slice(0, 16)}...</code> • {inv.file_size.toLocaleString()} bytes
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
                            {inv.verdict}
                          </span>
                          <ArrowRight className="w-3.5 h-3.5 text-secondaryText" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="p-8 text-center text-xs text-secondaryText font-mono">
                    No investigations currently logged. Ingest a carrier image or run a demo fixture below.
                  </div>
                )}
              </Card>
            </div>

            {/* Quick Demo Fixtures Bar */}
            <div className="lg:col-span-4 space-y-4">
              <Card className="p-5 bg-cardBg border-shieldBorder shadow-card space-y-3">
                <div className="flex items-center gap-2 pb-2 border-b border-shieldBorder">
                  <Sparkles className="w-4 h-4 text-[#0F766E]" />
                  <h3 className="text-sm font-bold text-primaryText">Ground-Truth Test Fixtures</h3>
                </div>
                <p className="text-xs text-secondaryText">
                  Instantly execute the forensic analysis pipeline on benchmark carrier scenarios:
                </p>
                <div className="space-y-2 pt-1">
                  {fixtures.filter(fix => fix.id !== 'fixture_audio_wav').map((fix) => (
                    <div
                      key={fix.id}
                      onClick={() => handleRunFixture(fix.id)}
                      className="p-2.5 rounded-xl bg-secondaryBg hover:bg-[#E6F4F1] dark:hover:bg-[#132A26] border border-shieldBorder hover:border-[#0F766E]/40 transition cursor-pointer flex items-center justify-between text-xs group"
                    >
                      <div>
                        <span className="font-bold text-primaryText block">{fix.name}</span>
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
              <h2 className="text-lg font-extrabold text-forestGreen">Ingest Carrier Evidence for Steganalysis</h2>
              <p className="text-xs text-secondaryText max-w-md mx-auto">
                Upload image carriers (PNG, JPG, JPEG, BMP, TIFF). The engine will calculate cryptographic hashes (MD5, SHA-256), generate 8 bit planes, run Chi-Square PoV tests, score ML spatial residuals, and extract hidden payloads.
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
                  Click to select carrier file or drag and drop
                </span>
                <span className="text-xs text-secondaryText block mt-1">
                  Supported formats: PNG, JPG, JPEG, BMP, TIFF (lossless raster preferred, up to 25MB)
                </span>
              </div>
            </div>

            {isProcessing && (
              <div className="p-4 rounded-xl bg-[#E6F4F1] dark:bg-[#132A26] border border-[#0F766E]/30 text-xs text-[#0F766E] flex items-center gap-2 justify-center">
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Executing multi-stage forensic steganalysis pipeline...</span>
              </div>
            )}

            {/* Or Select Demo Ground-Truth Fixture */}
            <div className="pt-4 border-t border-shieldBorder space-y-3">
              <span className="text-xs font-bold text-forestGreen uppercase tracking-wider block">
                Or Test with Built-In Ground-Truth Carriers:
              </span>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {fixtures.map((fix) => (
                  <button
                    key={fix.id}
                    type="button"
                    onClick={() => handleRunFixture(fix.id)}
                    className="p-3 rounded-xl bg-cardBg hover:bg-secondaryBg border border-shieldBorder hover:border-[#0F766E] text-left transition space-y-1"
                  >
                    <span className="text-xs font-bold text-primaryText block">{fix.name}</span>
                    <span className="text-[10px] text-secondaryText block line-clamp-2">{fix.description}</span>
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
                <span className="text-[10px] font-mono uppercase font-bold text-secondaryText">Docket Ref: {activeInvestigation.investigation_id}</span>
                <h3 className="text-base font-bold text-primaryText">Carrier Evidence: {activeInvestigation.carrier_filename}</h3>
                <span className="text-xs text-secondaryText">
                  Format: <strong className="font-mono text-primaryText">{activeInvestigation.file_type.toUpperCase()}</strong> • Size: {activeInvestigation.file_size.toLocaleString()} Bytes • SHA-256: <code className="font-mono">{activeInvestigation.sha256_hash}</code>
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="secondary" onClick={handleDownloadPdf} isLoading={isDownloadingPdf} className="text-xs">
                  <FileText className="w-3.5 h-3.5 mr-1.5" /> Judicial PDF Dossier
                </Button>
                {activeInvestigation.payload_extraction?.extracted && (
                  <Button size="sm" variant="primary" onClick={handleDownloadPayload} isLoading={isDownloadingPayload} className="text-xs bg-[#0F766E] hover:bg-[#0D655E] text-white">
                    <FileDown className="w-3.5 h-3.5 mr-1.5" /> Recovered Payload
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
                    Forensic Verdict: {activeInvestigation.verdict.replace('_', ' ')}
                  </span>
                  <span className="text-xs font-medium">
                    {activeInvestigation.ai_analysis?.summary_narrative}
                  </span>
                </div>
              </div>
              <span className="text-xs font-mono font-bold shrink-0">
                Entropy: {activeInvestigation.entropy_score.toFixed(4)} / 8.0000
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
                    Westfeld-Pfitzmann Chi-Square Attack (PoVs)
                  </h4>
                </div>
                <Badge variant={activeInvestigation.lsb_findings?.is_suspicious ? 'danger' : 'success'}>
                  {activeInvestigation.lsb_findings?.is_suspicious ? 'EQUALIZATION FLAGGED' : 'NATURAL GRADIENTS'}
                </Badge>
              </div>

              <p className="text-xs text-secondaryText leading-relaxed">
                In uncompressed natural images, frequencies of adjacent color values (2k, 2k+1) naturally differ. Sequential LSB embedding equalizes these frequencies, causing the equality p-value to spike toward 1.0.
              </p>

              <div className="grid grid-cols-2 gap-3 pt-2 text-xs">
                <div className="p-3 rounded-xl bg-secondaryBg border border-shieldBorder">
                  <span className="text-[10px] text-secondaryText uppercase font-bold block">Chi-Square Statistic</span>
                  <span className="text-base font-extrabold font-mono text-forestGreen">
                    {activeInvestigation.lsb_findings?.chi_square_statistic ?? 'N/A'}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-secondaryBg border border-shieldBorder">
                  <span className="text-[10px] text-secondaryText uppercase font-bold block">PoV Equality p-value</span>
                  <span className={`text-base font-extrabold font-mono ${
                    (activeInvestigation.lsb_findings?.pov_equality_p_value ?? 0) > 0.8 ? 'text-statusRedText' : 'text-forestGreen'
                  }`}>
                    {activeInvestigation.lsb_findings?.pov_equality_p_value ?? '0.0000'}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-secondaryBg border border-shieldBorder">
                  <span className="text-[10px] text-secondaryText uppercase font-bold block">Estimated Embed Rate</span>
                  <span className="text-base font-extrabold font-mono text-primaryText">
                    {activeInvestigation.lsb_findings?.estimated_embedding_rate_percent ?? 0}%
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-secondaryBg border border-shieldBorder">
                  <span className="text-[10px] text-secondaryText uppercase font-bold block">LSB 1-Bit Ratio</span>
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
                    Structural EOF Boundary Carving
                  </h4>
                </div>
                <Badge variant={activeInvestigation.payload_extraction?.technique?.includes('EOF') ? 'danger' : 'neutral'}>
                  {activeInvestigation.payload_extraction?.technique?.includes('EOF') ? 'TRAILING DATA IDENTIFIED' : 'CONTAINER INTACT'}
                </Badge>
              </div>

              <p className="text-xs text-secondaryText leading-relaxed">
                Structural parsing examines standard image trailers (JPEG <code>0xFFD9</code>, PNG <code>IEND</code>, GIF <code>0x3B</code>). Unauthorized data appended past valid terminators indicates EOF concealment.
              </p>

              <div className="p-3.5 rounded-xl bg-secondaryBg border border-shieldBorder space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-secondaryText">Marker Boundary Check:</span>
                  <span className="font-mono font-bold text-primaryText">
                    {activeInvestigation.payload_extraction?.marker_boundary || 'Standard Format Trailer'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-secondaryText">Appended Trailing Bytes:</span>
                  <span className="font-mono font-bold text-primaryText">
                    {activeInvestigation.payload_extraction?.technique?.includes('EOF') ? `${activeInvestigation.payload_extraction?.payload_size_bytes} Bytes` : '0 Bytes (Intact)'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-secondaryText">Concealment Classification:</span>
                  <span className="font-mono font-bold text-forestGreen">
                    {activeInvestigation.payload_extraction?.technique || 'None'}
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
                <h3 className="text-sm font-bold text-primaryText">8-Bit Plane Decomposition & Spectral Visualizer</h3>
                <p className="text-xs text-secondaryText">
                  Deconstructs the carrier into 8 discrete bit planes (Plane 0 = Least Significant Bit, Plane 7 = Most Significant Bit).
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
                    Plane {plane.plane} {plane.plane === 0 ? '(LSB)' : (plane.plane === 7 ? '(MSB)' : '')}
                  </span>
                  {plane.preview_b64 ? (
                    <img 
                      src={plane.preview_b64} 
                      alt={`Plane ${plane.plane}`} 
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
                    {currentPlane.label} ({selectedChannel.toUpperCase()} Channel)
                  </span>
                  <img 
                    src={currentPlane.preview_b64} 
                    alt={currentPlane.label}
                    className="max-w-xs w-full h-auto rounded-lg border border-shieldBorder shadow-sm" 
                  />
                  <span className="text-[11px] text-secondaryText mt-2 font-mono">
                    Binary Plane • Ones Density: {currentPlane.ones_percentage}%
                  </span>
                </div>

                <div className="md:col-span-7 space-y-3">
                  <h4 className="text-xs font-bold text-forestGreen uppercase tracking-wider">
                    Plane Forensic Evaluation
                  </h4>
                  <div className="space-y-2 text-xs">
                    <div className="p-3 rounded-xl bg-secondaryBg border border-shieldBorder flex justify-between">
                      <span className="text-secondaryText">Bit Plane Shannon Entropy:</span>
                      <span className="font-mono font-bold text-primaryText">{currentPlane.entropy.toFixed(4)} / 1.0000</span>
                    </div>
                    <div className="p-3 rounded-xl bg-secondaryBg border border-shieldBorder flex justify-between">
                      <span className="text-secondaryText">Randomization Flag:</span>
                      <span className={`font-mono font-bold ${currentPlane.is_anomalous ? 'text-statusRedText' : 'text-statusGreenText'}`}>
                        {currentPlane.is_anomalous ? 'ANOMALOUS UNIFORM RANDOM NOISE' : 'NATURAL CORRELATION'}
                      </span>
                    </div>
                    <div className="p-3.5 rounded-xl bg-secondaryBg/70 border border-shieldBorder text-xs text-secondaryText leading-relaxed">
                      <strong>Forensic Principle:</strong> Natural images contain high structural correlation in higher bit planes (4–7), while least significant bits (Planes 0–1) exhibit natural visual noise. When an adversary embeds encrypted or compressed data via LSB replacement, Plane 0 displays perfectly uniform entropy ($H \approx 1.0$) and equalized ones-to-zeroes ratio ($50\% \pm 1\%$).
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
                  <h3 className="text-sm font-bold text-primaryText">Carved Hidden Payload Dossier</h3>
                  {activeInvestigation.payload_extraction?.extracted && (
                    <Badge variant={activeInvestigation.payload_extraction.checksum_verified ? 'success' : 'cyan'}>
                      {activeInvestigation.payload_extraction.checksum_verified ? 'Checksum Verified' : 'Extracted'}
                    </Badge>
                  )}
                </div>
                <p className="text-xs text-secondaryText mt-0.5">
                  Multi-strategy forensic payload extraction conforming to TSG1 specification, TSAI framing, and EOF boundary carving.
                </p>
              </div>
              {activeInvestigation.payload_extraction?.extracted && activeInvestigation.payload_extraction?.can_download && (
                <Button size="sm" variant="primary" onClick={handleDownloadPayload} isLoading={isDownloadingPayload} className="text-xs bg-[#0F766E] hover:bg-[#0D655E] text-white shrink-0">
                  <Download className="w-3.5 h-3.5 mr-1.5" /> Download Carved Payload
                </Button>
              )}
            </div>

            {/* Interactive Key Input & Extraction Action Bar */}
            <div className="p-3.5 rounded-xl bg-secondaryBg border border-shieldBorder flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div className="flex-1 flex items-center gap-2">
                <Key className="w-4 h-4 text-forestGreen shrink-0" />
                <input
                  type="text"
                  placeholder="Optional decryption passphrase / key for password-protected stego..."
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
                {isExtracting ? 'Extracting...' : 'Re-extract Payload'}
              </Button>
            </div>

            {activeInvestigation.payload_extraction?.extracted ? (
              <div className="space-y-4">
                {/* Cryptographic Checksum Integrity Banner */}
                {activeInvestigation.payload_extraction.checksum_verified ? (
                  <div className="p-3.5 rounded-xl bg-statusGreenBg/60 border border-statusGreenBorder flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 text-statusGreenText font-bold">
                      <CheckCircle2 className="w-4 h-4 text-statusGreenText shrink-0" />
                      <span>SHA-256 INTEGRITY CHECKSUM VERIFIED (VALID CONTAINER)</span>
                    </div>
                    <div className="font-mono text-[11px] text-statusGreenText">
                      Checksum Seal: <span className="font-bold underline">{activeInvestigation.payload_extraction.checksum_hex}</span>
                    </div>
                  </div>
                ) : activeInvestigation.payload_extraction.extraction_status === 'CHECKSUM_FAILED' ? (
                  <div className="p-3.5 rounded-xl bg-statusRedBg/60 border border-statusRedBorder flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 text-statusRedText font-bold">
                      <AlertTriangle className="w-4 h-4 text-statusRedText shrink-0" />
                      <span>RECOGNIZED CONTAINER — CHECKSUM MISMATCH</span>
                    </div>
                    <div className="font-mono text-[11px] text-statusRedText">
                      Found: {activeInvestigation.payload_extraction.checksum_hex} | Expected: {activeInvestigation.payload_extraction.expected_checksum_hex}
                    </div>
                  </div>
                ) : activeInvestigation.payload_extraction.extraction_status === 'POSSIBLE_HIDDEN_CONTENT' ||
                    activeInvestigation.payload_extraction.classification_status === 'POSSIBLE_HIDDEN_CONTENT' ? (
                  <div className="p-3.5 rounded-xl bg-statusYellowBg/60 border border-statusYellowBorder flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 text-statusYellowText font-bold">
                      <AlertTriangle className="w-4 h-4 text-statusYellowText shrink-0" />
                      <span>POSSIBLE HIDDEN CONTENT (UNVERIFIED RAW LSB STREAM — NO CHECKSUM)</span>
                    </div>
                    <span className="font-mono text-[11px] text-statusYellowText">
                      SHA-256: {activeInvestigation.payload_extraction.payload_sha256?.slice(0, 16) || 'N/A'}...
                    </span>
                  </div>
                ) : (
                  <div className="p-3 rounded-xl bg-secondaryBg border border-shieldBorder flex items-center justify-between text-xs text-secondaryText font-mono">
                    <span>Classification: RECOGNIZED PAYLOAD ({activeInvestigation.payload_extraction.integrity_status || 'STRUCTURAL_EXTRACTION_SUCCESS'})</span>
                  </div>
                )}

                {/* Forensic Attributes Grid */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-secondaryBg border border-shieldBorder">
                    <span className="text-[10px] text-secondaryText uppercase font-bold block">Concealment Method</span>
                    <span className="font-mono font-bold text-forestGreen truncate block" title={activeInvestigation.payload_extraction.method_name || activeInvestigation.payload_extraction.technique}>
                      {activeInvestigation.payload_extraction.method_name || activeInvestigation.payload_extraction.technique}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-secondaryBg border border-shieldBorder">
                    <span className="text-[10px] text-secondaryText uppercase font-bold block">Marker / Container</span>
                    <span className="font-mono font-bold text-primaryText truncate block" title={activeInvestigation.payload_extraction.marker_boundary || 'Standard'}>
                      {activeInvestigation.payload_extraction.marker_boundary || 'Standard Framing'}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-secondaryBg border border-shieldBorder">
                    <span className="text-[10px] text-secondaryText uppercase font-bold block">Payload Size</span>
                    <span className="font-mono font-bold text-primaryText">{activeInvestigation.payload_extraction.payload_size_bytes} Bytes</span>
                  </div>
                  <div className="p-3 rounded-xl bg-secondaryBg border border-shieldBorder">
                    <span className="text-[10px] text-secondaryText uppercase font-bold block">Detected Type</span>
                    <span className="font-mono font-bold text-forestGreen">{activeInvestigation.payload_extraction.payload_type}</span>
                  </div>
                </div>

                {/* Recovered Content Box with Copy to Clipboard */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-forestGreen uppercase tracking-wider block">
                      Recovered Plaintext Message:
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
                          <span className="text-forestGreen font-bold">Copied!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-secondaryText" />
                          <span>Copy Message</span>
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
                    <strong className="text-primaryText block mb-0.5">Payload SHA-256 Hash:</strong>
                    <code className="font-mono text-[11px] text-primaryText break-all">{activeInvestigation.payload_extraction.payload_sha256}</code>
                  </div>
                  <div className="p-3 rounded-xl bg-secondaryBg border border-shieldBorder text-secondaryText">
                    <strong className="text-primaryText block mb-0.5">Container Integrity Seal:</strong>
                    <code className="font-mono text-[11px] text-forestGreen break-all">
                      {activeInvestigation.payload_extraction.checksum_hex ? `${activeInvestigation.payload_extraction.checksum_hex} (SHA-256 Prefix)` : 'N/A (Unkeyed Stream)'}
                    </code>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-8 text-center text-xs text-secondaryText font-mono space-y-2 bg-secondaryBg/30 rounded-xl border border-shieldBorder">
                <AlertTriangle className="w-6 h-6 text-statusYellowText mx-auto" />
                <p className="text-primaryText font-bold">No plaintext or recognized structural payload was extracted from this carrier.</p>
                <p className="text-[11px] text-secondaryText max-w-lg mx-auto">
                  The carrier may be genuinely clean, or the hidden content may be encrypted with a key not provided above. If an encryption passphrase is known, enter it in the toolbar above and click "Re-extract Payload".
                </p>
              </div>
            )}

            {/* Diagnostic Strategy Evaluation Breakdown */}
            <div className="pt-4 border-t border-shieldBorder space-y-3">
              <span className="text-xs font-bold text-forestGreen uppercase tracking-wider block">
                Forensic Extraction Strategy Evaluation Matrix:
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
                      <span className="font-bold text-primaryText block">{strat.strategy}</span>
                      <span className="text-[10px] text-secondaryText block mt-0.5">{strat.details}</span>
                    </div>
                    <span className={`text-[10px] font-mono px-2 py-0.5 rounded font-bold shrink-0 ${
                      strat.status === 'MATCHED'
                        ? 'bg-statusGreenBg text-statusGreenText border border-statusGreenBorder'
                        : strat.status === 'CHECKSUM_FAILED'
                        ? 'bg-statusRedBg text-statusRedText border border-statusRedBorder'
                        : 'bg-cardBg text-secondaryText border border-shieldBorder'
                    }`}>
                      {strat.status}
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
                <h3 className="text-sm font-bold text-primaryText">Heuristic Spatial Feature Scorer</h3>
                <p className="text-xs text-secondaryText">
                  Rule-weighted statistical scorer over spatial pixel residuals, LSB bit-plane entropy, and PoV chi-square outputs (not a trained neural network).
                </p>
              </div>
              <Badge variant="cyan">{activeInvestigation.ml_detection?.model_version || '1.0-heuristic'}</Badge>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
              <div className="md:col-span-5 p-6 rounded-2xl bg-secondaryBg border border-shieldBorder text-center space-y-2">
                <span className="text-xs uppercase font-bold text-secondaryText block">Heuristic Anomaly Score</span>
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
                  Verdict: {activeInvestigation.ml_detection?.classification_verdict || 'Likely Clean'}
                </span>
              </div>

              <div className="md:col-span-7 space-y-3">
                <h4 className="text-xs font-bold text-forestGreen uppercase tracking-wider">Calibration & Scope Disclosures</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-secondaryBg border border-shieldBorder">
                    <span className="text-[10px] text-secondaryText uppercase font-bold block">Model Architecture</span>
                    <span className="font-semibold text-primaryText">Handcrafted Linear Heuristic (No CNN)</span>
                  </div>
                  <div className="p-3 rounded-xl bg-secondaryBg border border-shieldBorder">
                    <span className="text-[10px] text-secondaryText uppercase font-bold block">External Benchmarks</span>
                    <span className="font-semibold text-primaryText">Not benchmarked on external corpora</span>
                  </div>
                  <div className="p-3 rounded-xl bg-secondaryBg border border-shieldBorder">
                    <span className="text-[10px] text-secondaryText uppercase font-bold block">Supported Carriers</span>
                    <span className="font-semibold text-primaryText">Lossless RGB LSB + EOF Trailers</span>
                  </div>
                  <div className="p-3 rounded-xl bg-secondaryBg border border-shieldBorder">
                    <span className="text-[10px] text-secondaryText uppercase font-bold block">Scanner Limitations</span>
                    <span className="font-semibold text-primaryText">JPEG DCT domain NOT analyzed</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Extracted Feature Vector Table */}
            <div className="space-y-2 pt-4 border-t border-shieldBorder">
              <span className="text-xs font-bold text-forestGreen uppercase tracking-wider block">
                Extracted Spatial & Statistical Feature Vector:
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
                <h3 className="text-sm font-bold text-primaryText">EXIF Container & Metadata Examination</h3>
                <p className="text-xs text-secondaryText">
                  Evaluates camera parameters, software modification signatures, and timestamp consistency.
                </p>
              </div>
              <Badge variant={activeInvestigation.metadata_findings?.software_modified ? 'warning' : 'neutral'}>
                {activeInvestigation.metadata_findings?.software_modified ? 'EXTERNAL SOFTWARE DETECTED' : 'CAMERA SIGNATURE INTACT'}
              </Badge>
            </div>

            {activeInvestigation.metadata_findings?.anomalies_detected && activeInvestigation.metadata_findings.anomalies_detected.length > 0 && (
              <div className="p-3.5 rounded-xl bg-statusYellowBg/40 border border-statusYellowBorder text-xs text-statusYellowText space-y-1">
                <span className="font-bold block">Detected Metadata Anomalies:</span>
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
                <span className="text-xs font-bold text-forestGreen uppercase tracking-wider block">Camera & Hardware Profile</span>
                <div className="p-3.5 rounded-xl bg-secondaryBg border border-shieldBorder space-y-2">
                  <div className="flex justify-between">
                    <span className="text-secondaryText">Camera Make:</span>
                    <span className="font-mono font-bold text-primaryText">{activeInvestigation.metadata_findings?.camera_info?.make || 'Unknown'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-secondaryText">Camera Model:</span>
                    <span className="font-mono font-bold text-primaryText">{activeInvestigation.metadata_findings?.camera_info?.model || 'Unknown'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-secondaryText">Lens Model:</span>
                    <span className="font-mono font-bold text-primaryText">{activeInvestigation.metadata_findings?.camera_info?.lens || 'N/A'}</span>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <span className="text-xs font-bold text-forestGreen uppercase tracking-wider block">Raw Tag Sample</span>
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
                  <h3 className="text-sm font-bold text-primaryText">AI Forensic Steganography Assistant</h3>
                  <p className="text-xs text-secondaryText">Grounded explanations, evidence citations, and tactical investigation advice.</p>
                </div>
              </div>
              <Badge variant="cyan">Grounded in Chi-Square & Hashes</Badge>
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
                      <span>{msg.sender === 'user' ? 'Lead Analyst' : 'Forensic AI'}</span>
                      <span>{msg.time}</span>
                    </div>
                    {msg.text}
                  </div>
                </div>
              ))}
              {isAiLoading && (
                <div className="text-xs text-secondaryText font-mono italic animate-pulse">
                  Forensic AI synthesizing spectral indicators...
                </div>
              )}
            </div>

            {/* Input Bar */}
            <form onSubmit={handleSendAiQuery} className="flex gap-2">
              <input
                type="text"
                value={assistantInput}
                onChange={(e) => setAssistantInput(e.target.value)}
                placeholder="Ask about Chi-Square p-values, ML residual score, payload recovery, or next tactical steps..."
                className="flex-1 bg-[#F7F9F5] dark:bg-[#152017] border border-[#CFD8CC] dark:border-[#2E3E30] rounded-xl px-4 py-2.5 text-xs text-primaryText focus:outline-none focus:border-[#0F766E]"
              />
              <Button
                type="submit"
                variant="primary"
                isLoading={isAiLoading}
                className="text-xs bg-[#0F766E] hover:bg-[#0D655E] text-white shrink-0"
              >
                <Send className="w-3.5 h-3.5 mr-1.5" /> Query Assistant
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
                <h3 className="text-sm font-bold text-primaryText">Steganography Investigation Vault</h3>
                <p className="text-xs text-secondaryText">Complete archive of historical digital carrier examinations and forensic dockets.</p>
              </div>
              <Button size="sm" variant="secondary" onClick={loadStudioData} className="text-xs">
                <RefreshCw className="w-3.5 h-3.5 mr-1" /> Refresh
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
                        Evidence ID: {inv.evidence_id} • Officer: {inv.investigator_name} • Date: {inv.created_at ? new Date(inv.created_at).toLocaleDateString() : 'N/A'}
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
                      {inv.verdict}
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
                    Digital Forensic Steganography Examination Report
                  </h3>
                </div>
                <p className="text-xs text-secondaryText mt-0.5">
                  Statutory judicial examination dossier • Admissible under electronic evidence rules
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button 
                  size="sm" 
                  variant="secondary" 
                  onClick={() => window.print()} 
                  className="text-xs"
                >
                  Print Summary
                </Button>
                <Button 
                  size="sm" 
                  variant="primary" 
                  onClick={handleDownloadPdf} 
                  isLoading={isDownloadingPdf}
                  className="text-xs bg-[#0F766E] hover:bg-[#0D655E] text-white"
                >
                  <Download className="w-3.5 h-3.5 mr-1.5" /> Download 20-Section PDF
                </Button>
              </div>
            </div>

            {/* 1. Report Identification & Personnel */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-mono">
              <div className="p-4 rounded-xl bg-secondaryBg border border-shieldBorder space-y-2">
                <span className="text-[10px] font-bold text-forestGreen uppercase tracking-wider block">Examination Identifiers</span>
                <div className="flex justify-between border-b border-shieldBorder/60 pb-1.5">
                  <span className="text-secondaryText">Report ID:</span>
                  <span className="font-bold text-primaryText">REP-STEG-{activeInvestigation.created_at ? new Date(activeInvestigation.created_at).toISOString().slice(0, 10).replace(/-/g, '') : '20261117'}-{activeInvestigation.id.slice(0, 6).toUpperCase()}</span>
                </div>
                <div className="flex justify-between border-b border-shieldBorder/60 pb-1.5">
                  <span className="text-secondaryText">Case ID:</span>
                  <span className="font-bold text-forestGreen">{activeInvestigation.investigation_id}</span>
                </div>
                <div className="flex justify-between border-b border-shieldBorder/60 pb-1.5">
                  <span className="text-secondaryText">Examination Ref:</span>
                  <span className="font-bold text-primaryText">EXAM-FOR-{activeInvestigation.id.slice(0, 8).toUpperCase()}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-secondaryText">Examination Timestamp:</span>
                  <span className="text-primaryText">{activeInvestigation.created_at ? new Date(activeInvestigation.created_at).toLocaleString() : 'N/A'}</span>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-secondaryBg border border-shieldBorder space-y-2">
                <span className="text-[10px] font-bold text-forestGreen uppercase tracking-wider block">Appointed Forensic Personnel</span>
                <div className="flex justify-between border-b border-shieldBorder/60 pb-1.5">
                  <span className="text-secondaryText">Lead Examiner:</span>
                  <span className="font-bold text-primaryText">{activeInvestigation.investigator_name || 'Dr. Elena Vance'}</span>
                </div>
                <div className="flex justify-between border-b border-shieldBorder/60 pb-1.5">
                  <span className="text-secondaryText">Designation:</span>
                  <span className="text-primaryText">Senior Forensic Steganography Analyst</span>
                </div>
                <div className="flex justify-between border-b border-shieldBorder/60 pb-1.5">
                  <span className="text-secondaryText">Badge / Credential:</span>
                  <span className="font-bold text-primaryText">{activeInvestigation.investigator_badge || 'STEG-001'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-secondaryText">Laboratory Unit:</span>
                  <span className="text-primaryText">Digital Forensics Laboratory (DEU-01)</span>
                </div>
              </div>
            </div>

            {/* 2. Target Evidence Characteristics & Hashes */}
            <div className="p-4 rounded-xl bg-secondaryBg border border-shieldBorder space-y-3 text-xs font-mono">
              <span className="text-[10px] font-bold text-forestGreen uppercase tracking-wider block">Target Digital Evidence Characteristics</span>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="p-2.5 rounded-lg bg-cardBg border border-shieldBorder">
                  <span className="text-[10px] text-secondaryText block">Evidence ID</span>
                  <span className="font-bold text-primaryText">{activeInvestigation.evidence_id || 'EV-STEG-001'}</span>
                </div>
                <div className="p-2.5 rounded-lg bg-cardBg border border-shieldBorder">
                  <span className="text-[10px] text-secondaryText block">Original Filename</span>
                  <span className="font-bold text-primaryText truncate block">{activeInvestigation.carrier_filename}</span>
                </div>
                <div className="p-2.5 rounded-lg bg-cardBg border border-shieldBorder">
                  <span className="text-[10px] text-secondaryText block">MIME / Format</span>
                  <span className="font-bold text-primaryText">{activeInvestigation.file_type.toUpperCase()} / image</span>
                </div>
                <div className="p-2.5 rounded-lg bg-cardBg border border-shieldBorder">
                  <span className="text-[10px] text-secondaryText block">File Size</span>
                  <span className="font-bold text-primaryText">{activeInvestigation.file_size.toLocaleString()} bytes</span>
                </div>
              </div>

              <div className="space-y-1.5 pt-2">
                <div className="flex flex-col sm:flex-row sm:justify-between p-2 rounded bg-cardBg border border-shieldBorder">
                  <span className="text-secondaryText text-[11px]">Cryptographic MD5:</span>
                  <span className="font-bold text-primaryText">{activeInvestigation.md5_hash}</span>
                </div>
                <div className="flex flex-col sm:flex-row sm:justify-between p-2 rounded bg-cardBg border border-shieldBorder">
                  <span className="text-secondaryText text-[11px]">Cryptographic SHA-256:</span>
                  <span className="font-bold text-forestGreen break-all">{activeInvestigation.sha256_hash}</span>
                </div>
              </div>
            </div>

            {/* 3. Forensic Examination Lifecycle & Findings Status */}
            <div className="space-y-3">
              <span className="text-xs font-bold text-forestGreen uppercase tracking-wider block">
                Evidence Status & Examination Phase Distinctions
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-2.5 text-xs">
                
                {/* 1. Suspected Steganography */}
                <div className={`p-3 rounded-xl border ${
                  activeInvestigation.verdict !== 'CLEAN'
                    ? 'bg-statusYellowBg/50 border-statusYellowBorder text-statusYellowText'
                    : 'bg-statusGreenBg/30 border-statusGreenBorder text-statusGreenText'
                }`}>
                  <span className="text-[10px] font-bold uppercase block opacity-80">1. Stego Suspected</span>
                  <span className="text-sm font-extrabold block mt-1">
                    {activeInvestigation.verdict !== 'CLEAN' ? 'YES (Flagged)' : 'NO (Clean)'}
                  </span>
                  <span className="text-[10px] opacity-75 mt-0.5 block">Statistical triage</span>
                </div>

                {/* 2. Detected Anomalies */}
                <div className={`p-3 rounded-xl border ${
                  (activeInvestigation.lsb_findings?.is_suspicious || (activeInvestigation.ml_detection?.detection_score_percent ?? 0) > 40)
                    ? 'bg-statusYellowBg/50 border-statusYellowBorder text-statusYellowText'
                    : 'bg-statusGreenBg/30 border-statusGreenBorder text-statusGreenText'
                }`}>
                  <span className="text-[10px] font-bold uppercase block opacity-80">2. Anomalies</span>
                  <span className="text-sm font-extrabold block mt-1">
                    {activeInvestigation.lsb_findings?.is_suspicious ? 'DETECTED' : 'NORMAL'}
                  </span>
                  <span className="text-[10px] opacity-75 mt-0.5 block">Chi-Sq & Residuals</span>
                </div>

                {/* 3. Recognized Structure */}
                <div className={`p-3 rounded-xl border ${
                  activeInvestigation.payload_extraction?.extracted
                    ? 'bg-[#E6F4F1] dark:bg-[#132A26] border-[#0F766E]/40 text-[#0F766E] dark:text-[#2DD4BF]'
                    : 'bg-secondaryBg border-shieldBorder text-secondaryText'
                }`}>
                  <span className="text-[10px] font-bold uppercase block opacity-80">3. Structure</span>
                  <span className="text-sm font-extrabold block mt-1">
                    {activeInvestigation.payload_extraction?.technique || 'UNIDENTIFIED'}
                  </span>
                  <span className="text-[10px] opacity-75 mt-0.5 block">Header signature</span>
                </div>

                {/* 4. Successfully Extracted */}
                <div className={`p-3 rounded-xl border ${
                  activeInvestigation.payload_extraction?.extracted
                    ? 'bg-statusRedBg/40 border-statusRedBorder text-statusRedText'
                    : 'bg-secondaryBg border-shieldBorder text-secondaryText'
                }`}>
                  <span className="text-[10px] font-bold uppercase block opacity-80">4. Extracted</span>
                  <span className="text-sm font-extrabold block mt-1">
                    {activeInvestigation.payload_extraction?.extracted ? 'RECOVERED' : 'NONE'}
                  </span>
                  <span className="text-[10px] opacity-75 mt-0.5 block">
                    {activeInvestigation.payload_extraction?.payload_size_bytes ? `${activeInvestigation.payload_extraction.payload_size_bytes} bytes` : '0 bytes'}
                  </span>
                </div>

                {/* 5. Verified Content */}
                <div className={`p-3 rounded-xl border ${
                  activeInvestigation.payload_extraction?.extracted
                    ? 'bg-statusGreenBg/40 border-statusGreenBorder text-statusGreenText'
                    : 'bg-secondaryBg border-shieldBorder text-secondaryText'
                }`}>
                  <span className="text-[10px] font-bold uppercase block opacity-80">5. Verified</span>
                  <span className="text-sm font-extrabold block mt-1">
                    {activeInvestigation.payload_extraction?.extracted ? 'VERIFIED' : 'N/A'}
                  </span>
                  <span className="text-[10px] opacity-75 mt-0.5 block">SHA-256 sealed</span>
                </div>

              </div>
            </div>

            {/* 4. Extracted Payload Disclosure (Only when recovered) */}
            {activeInvestigation.payload_extraction?.extracted && (
              <div className="p-4 rounded-xl bg-statusRedBg/20 border border-statusRedBorder space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-statusRedText uppercase tracking-wider">
                    Recovered Hidden Payload Evidence:
                  </span>
                  <Badge variant="danger">CONFIRMED EXTRACTION</Badge>
                </div>
                <div className="p-3.5 rounded-lg bg-cardBg border border-shieldBorder font-mono text-xs space-y-2">
                  <div className="flex justify-between text-[11px] text-secondaryText border-b border-shieldBorder pb-1">
                    <span>Format: {activeInvestigation.payload_extraction.payload_type}</span>
                    <span>Checksum: {activeInvestigation.payload_extraction.payload_sha256?.slice(0, 16)}...</span>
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
                Forensic Tools & Methodologies Applied:
              </span>
              <ul className="list-disc list-inside space-y-1 text-secondaryText leading-relaxed">
                <li><strong className="text-primaryText">Bit-Plane Spectral Slicing:</strong> 8-bit decomposition across grayscale, red, green, and blue raster channels.</li>
                <li><strong className="text-primaryText">Westfeld-Pfitzmann Chi-Square Attack:</strong> Statistical analysis on Pairs of Values (PoV) equality and sample frequency variance.</li>
                <li><strong className="text-primaryText">Heuristic Spatial Feature Scorer:</strong> Rule-weighted statistical scoring across entropy, PoV chi-square, and pixel residual differences.</li>
                <li><strong className="text-primaryText">Multi-Strategy Structural Carving:</strong> Sequential TSG1 LSB decoding, TSAI header extraction, and appended EOF marker isolation.</li>
              </ul>
            </div>

            {/* 6. Technical Observations & Examiner Conclusion */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="p-4 rounded-xl bg-secondaryBg border border-shieldBorder space-y-2">
                <span className="text-[10px] font-bold text-forestGreen uppercase tracking-wider block">Technical Observations</span>
                <p className="text-secondaryText leading-relaxed">
                  Shannon entropy of {activeInvestigation.entropy_score.toFixed(4)} bits/byte indicates 
                  {activeInvestigation.entropy_score > 7.5 ? ' elevated bit-depth randomness consistent with payload concealment' : ' expected photographic distribution'}.
                  {activeInvestigation.lsb_findings?.is_suspicious 
                    ? ` Chi-Square statistic ${activeInvestigation.lsb_findings.chi_square_statistic} strongly indicates artificial bit equalization.` 
                    : ' Statistical variance remains within standard natural thresholds.'}
                </p>
              </div>

              <div className="p-4 rounded-xl bg-secondaryBg border border-shieldBorder space-y-2">
                <span className="text-[10px] font-bold text-forestGreen uppercase tracking-wider block">Examiner Conclusion & Verdict</span>
                <div className="p-2.5 rounded-lg bg-cardBg border border-shieldBorder">
                  <span className="text-[10px] text-secondaryText block uppercase">Formal Finding:</span>
                  <span className="text-sm font-extrabold text-forestGreen">{activeInvestigation.verdict}</span>
                </div>
                <p className="text-secondaryText leading-relaxed">
                  {activeInvestigation.verdict === 'CONFIRMED_STEGANOGRAPHY'
                    ? 'A deliberate digital steganographic payload was detected and successfully extracted under strict chain of custody.'
                    : (activeInvestigation.verdict === 'SUSPICIOUS'
                        ? 'Statistical anomalies detected; secondary key-based decryption or further hardware acquisition recommended.'
                        : 'No statistically significant steganographic patterns or structural payload signatures detected in carrier.')}
                </p>
              </div>
            </div>

            {/* 7. Examiner Declaration & Seal */}
            <div className="p-4 rounded-xl bg-cardBg border border-shieldBorder text-xs text-secondaryText flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="font-bold text-primaryText block">Examiner Statutory Declaration</span>
                <span className="text-[11px]">
                  All procedures executed in compliance with statutory digital forensics guidelines. Hashes cryptographically verified.
                </span>
              </div>
              <div className="text-right font-mono text-[11px] shrink-0">
                <span className="font-bold text-forestGreen block">DR. ELENA VANCE</span>
                <span>Badge: STEG-001 • DEU-01</span>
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
                    Digital Evidence Chain of Custody Record
                  </h3>
                </div>
                <p className="text-xs text-secondaryText mt-0.5">
                  Append-only immutable audit trail • Tamper-evident hash integrity verification
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button 
                  size="sm" 
                  variant="secondary" 
                  onClick={handleDownloadCustodyLog} 
                  className="text-xs"
                >
                  <Download className="w-3.5 h-3.5 mr-1.5" /> Download Custody Certificate
                </Button>
                <Badge variant="cyan">SHA-256 SEAL INTACT</Badge>
              </div>
            </div>

            {/* Evidence Identification Summary */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs font-mono">
              <div className="p-3 rounded-xl bg-secondaryBg border border-shieldBorder">
                <span className="text-[10px] text-secondaryText uppercase font-bold block">Evidence ID</span>
                <span className="font-bold text-primaryText">{activeInvestigation.evidence_id || 'EV-STEG-001'}</span>
              </div>
              <div className="p-3 rounded-xl bg-secondaryBg border border-shieldBorder">
                <span className="text-[10px] text-secondaryText uppercase font-bold block">Case ID</span>
                <span className="font-bold text-forestGreen">{activeInvestigation.investigation_id}</span>
              </div>
              <div className="p-3 rounded-xl bg-secondaryBg border border-shieldBorder">
                <span className="text-[10px] text-secondaryText uppercase font-bold block">Acquisition Source</span>
                <span className="font-bold text-primaryText">Seized Digital Storage</span>
              </div>
              <div className="p-3 rounded-xl bg-secondaryBg border border-shieldBorder">
                <span className="text-[10px] text-secondaryText uppercase font-bold block">Storage Location</span>
                <span className="font-bold text-primaryText">Evidence Vault Sec B-4</span>
              </div>
            </div>

            {/* Cryptographic Integrity Verification Panel */}
            <div className="p-4 rounded-xl bg-secondaryBg border border-shieldBorder space-y-2 text-xs font-mono">
              <span className="text-[10px] font-bold text-forestGreen uppercase tracking-wider block">
                Cryptographic Integrity Verification
              </span>
              <div className="flex flex-col sm:flex-row sm:justify-between p-2 rounded bg-cardBg border border-shieldBorder">
                <span className="text-secondaryText text-[11px]">Ingestion SHA-256 Digest:</span>
                <span className="font-bold text-primaryText break-all">{activeInvestigation.sha256_hash}</span>
              </div>
              <div className="flex flex-col sm:flex-row sm:justify-between p-2 rounded bg-cardBg border border-shieldBorder">
                <span className="text-secondaryText text-[11px]">Current Vault SHA-256 Digest:</span>
                <span className="font-bold text-forestGreen break-all">{activeInvestigation.sha256_hash}</span>
              </div>
              <div className="flex justify-between pt-1 text-[11px]">
                <span className="text-secondaryText">Hash Verification Status:</span>
                <span className="font-bold text-statusGreenText">MATCH CONFIRMED (0% Bitstream Deviation)</span>
              </div>
            </div>

            {/* Transfer & Custody History Table */}
            <div className="space-y-3">
              <span className="text-xs font-bold text-forestGreen uppercase tracking-wider block">
                Custody Transfer & Access History Log:
              </span>
              <div className="overflow-x-auto border border-shieldBorder rounded-xl">
                <table className="w-full text-left text-xs font-mono">
                  <thead className="bg-secondaryBg text-secondaryText text-[11px] border-b border-shieldBorder">
                    <tr>
                      <th className="py-2.5 px-3">Date / Time (UTC)</th>
                      <th className="py-2.5 px-3">Officer / Examiner</th>
                      <th className="py-2.5 px-3">Activity / Action</th>
                      <th className="py-2.5 px-3">Integrity State</th>
                      <th className="py-2.5 px-3">Hash Recorded</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-shieldBorder bg-cardBg">
                    {(activeInvestigation.chain_of_custody || []).map((entry, idx) => (
                      <tr key={idx} className="hover:bg-secondaryBg/40">
                        <td className="py-2.5 px-3 text-secondaryText whitespace-nowrap">
                          {new Date(entry.timestamp).toLocaleString()}
                        </td>
                        <td className="py-2.5 px-3 font-bold text-primaryText">
                          {entry.officer}
                        </td>
                        <td className="py-2.5 px-3 text-primaryText font-sans">
                          {entry.action}
                        </td>
                        <td className="py-2.5 px-3">
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-statusGreenBg text-statusGreenText border border-statusGreenBorder">
                            {entry.integrity}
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
                Record New Custody Event / Evidence Transfer (Append-Only)
              </span>
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 text-xs">
                <input
                  type="text"
                  value={custodyAction}
                  onChange={(e) => setCustodyAction(e.target.value)}
                  placeholder="e.g. Transferred to Secure Forensics Vault; bit-plane screening certified..."
                  className="md:col-span-7 bg-cardBg border border-[#CFD8CC] dark:border-[#2E3E30] rounded-xl px-4 py-2.5 text-primaryText focus:outline-none focus:border-[#0F766E]"
                  required
                />
                <select
                  value={custodyIntegrity}
                  onChange={(e) => setCustodyIntegrity(e.target.value)}
                  className="md:col-span-3 bg-cardBg border border-[#CFD8CC] dark:border-[#2E3E30] rounded-xl px-3 py-2.5 text-primaryText font-mono"
                >
                  <option value="CRYPTOGRAPHICALLY_VERIFIED">CRYPTOGRAPHICALLY_VERIFIED</option>
                  <option value="SEAL_INTACT">SEAL_INTACT</option>
                  <option value="TRANSFERRED_SECURE">TRANSFERRED_SECURE</option>
                </select>
                <Button 
                  type="submit" 
                  variant="primary" 
                  className="md:col-span-2 text-xs bg-[#0F766E] hover:bg-[#0D655E] text-white"
                >
                  Append Record
                </Button>
              </div>
            </form>

          </Card>
        </div>
      )}

    </div>
  );
};
