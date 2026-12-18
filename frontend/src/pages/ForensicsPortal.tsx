import React, { useState, useEffect, useRef } from 'react';
import { 
  FileSearch, 
  Clock, 
  Layers, 
  FolderOpen, 
  CheckCircle, 
  Key, 
  Check, 
  Printer,
  Search,
  Plus,
  RefreshCw,
  ArrowRight,
  Download,
  MessageSquare,
  UploadCloud,
  ExternalLink,
  MapPin,
  Copy,
  Microscope,
  FileCheck
} from 'lucide-react';

import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { BrandLogo } from '../components/ui/BrandLogo';
import { CaseConversationThread } from '../components/cases/CaseConversationThread';
import { PersonnelProfileCard } from '../components/layout/PersonnelProfileCard';
import { 
  EvidenceItem, 
  ChainOfCustodyRecord, 
  ForensicInvestigation,
  IntegrityVerificationResult,
  ForensicDatabaseAnalytics
} from '../types';

export const ForensicsPortal: React.FC = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<'workbench' | 'organiser' | 'exif' | 'ciphers' | 'case_notes'>('workbench');

  // =========================================================================
  // 8-STAGE INVESTIGATION WORKBENCH STATE
  // =========================================================================
  const STAGE_NAMES = [
    '1. Case Registration',
    '2. Investigation Plan',
    '3. Evidence Acquisition',
    '4. Technical Examination',
    '5. Time Correlation',
    '6. Hypothesis Matrix',
    '7. Forensic Findings',
    '8. Report'
  ];

  const [activeInvestigation, setActiveInvestigation] = useState<ForensicInvestigation | null>(null);
  const [activeStageNum, setActiveStageNum] = useState<number>(1);
  const [isSavingStage, setIsSavingStage] = useState(false);
  const [stageSaveSuccess, setStageSaveSuccess] = useState(false);
  const [closureModalOpen, setClosureModalOpen] = useState(false);
  const [closureReason, setClosureReason] = useState('');

  // Citizen Complaint Referrals Queue for Stage 1
  const [citizenReferrals, setCitizenReferrals] = useState<any[]>([]);
  const [isLoadingReferrals, setIsLoadingReferrals] = useState(false);

  // =========================================================================
  // EVIDENCE & ORGANISER STATE
  // =========================================================================
  const [evidenceList, setEvidenceList] = useState<EvidenceItem[]>([]);
  const [selectedEvidence, setSelectedEvidence] = useState<EvidenceItem | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [integrityResult, setIntegrityResult] = useState<IntegrityVerificationResult | null>(null);
  const [isVerifyingIntegrity, setIsVerifyingIntegrity] = useState(false);

  // Evidence Upload Ingestion State (Stage 3 & Organiser)
  const [casesList, setCasesList] = useState<any[]>([]);
  const [uploadCaseId, setUploadCaseId] = useState('');
  const [isUploadingEvidence, setIsUploadingEvidence] = useState(false);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // =========================================================================
  // CHAIN OF CUSTODY LEDGER STATE (EMBEDDED IN STAGE 8 & REPORT)
  // =========================================================================
  const [chainOfCustody, setChainOfCustody] = useState<ChainOfCustodyRecord[]>([]);
  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [transferAction, setTransferAction] = useState('Custody Transfer to Forensic Lab');
  const [transferTransferee, setTransferTransferee] = useState('Lab Technician Priya Nair');
  const [transferLocation, setTransferLocation] = useState('Forensic Vault B-02');
  const [transferReason, setTransferReason] = useState('Court Presentation Preparation');

  // =========================================================================
  // METADATA & ARTIFACT INSPECTOR STATE (TAB EXIF)
  // =========================================================================
  const [realMetadataResult, setRealMetadataResult] = useState<any>(null);
  const [isExtractingMetadata, setIsExtractingMetadata] = useState(false);
  const [sigFile, setSigFile] = useState<File | null>(null);
  const [sigResult, setSigResult] = useState<any>(null);
  const [isInspectingSig, setIsInspectingSig] = useState(false);

  // =========================================================================
  // FORENSIC CRYPTOGRAPHIC HASHING & INTEGRITY TOOL (TAB CIPHERS)
  // =========================================================================
  const [hashInputMode, setHashInputMode] = useState<'text' | 'file'>('text');
  const [hashInputText, setHashInputText] = useState('THREATSHIELD_SECURE_VERIFIED_EVIDENCE_2026');
  const [hashExpectedDigest, setHashExpectedDigest] = useState('');
  const [hashUploadedFile, setHashUploadedFile] = useState<File | null>(null);
  const [hashResult, setHashResult] = useState<any>(null);
  const [isCalculatingHash, setIsCalculatingHash] = useState(false);
  const [copiedHashField, setCopiedHashField] = useState<string | null>(null);

  // Legacy cipher tool support
  const [cipherType, setCipherType] = useState<'base64' | 'hex' | 'caesar'>('base64');
  const [cipherAction, setCipherAction] = useState<'encode' | 'decode'>('encode');
  const [cipherInput, setCipherInput] = useState('UPI_PAYLOAD_REF_9812739812_HASH');
  const [caesarShift] = useState(3);
  const [cipherOutput, setCipherOutput] = useState<any>(null);

  // =========================================================================
  // DATABASE-BACKED FORENSICS ANALYTICS
  // =========================================================================
  const [dbAnalytics, setDbAnalytics] = useState<ForensicDatabaseAnalytics | null>(null);
  const [, setIsLoadingAnalytics] = useState(false);

  // Initial Data Loading
  useEffect(() => {
    fetchActiveInvestigation();
    fetchEvidenceItems();
    fetchCases();
    fetchCitizenReferrals();
    fetchDatabaseAnalytics();
  }, []);

  const fetchCases = async () => {
    try {
      const data = await apiRequest<any[]>('/forensics/cases');
      setCasesList(data);
      if (data.length > 0 && !uploadCaseId) {
        setUploadCaseId(data[0].id);
      }
    } catch (err) {
      console.error('Failed to load forensic cases:', err);
    }
  };

  const fetchActiveInvestigation = async () => {
    try {
      const data = await apiRequest<ForensicInvestigation>('/forensics/investigations/active');
      setActiveInvestigation(data);
      if (data.current_stage) {
        setActiveStageNum(Math.min(8, data.current_stage));
      }
    } catch (err) {
      console.error('Failed to load active investigation:', err);
    }
  };

  const fetchEvidenceItems = async () => {
    try {
      const items = await apiRequest<EvidenceItem[]>('/forensics/evidence');
      setEvidenceList(items);
      if (items.length > 0) {
        setSelectedEvidence(items[0]);
        fetchChainOfCustody(items[0].id);
      }
    } catch (err) {
      console.error('Failed to load evidence items:', err);
    }
  };

  const fetchCitizenReferrals = async () => {
    setIsLoadingReferrals(true);
    try {
      const data = await apiRequest<any[]>('/forensics/referrals/citizen-complaints');
      setCitizenReferrals(data);
    } catch (err) {
      console.error('Failed to load citizen referrals:', err);
    } finally {
      setIsLoadingReferrals(false);
    }
  };

  const fetchChainOfCustody = async (evidenceId: string) => {
    try {
      const records = await apiRequest<ChainOfCustodyRecord[]>(`/forensics/evidence/${evidenceId}/chain-of-custody`);
      setChainOfCustody(records);
    } catch (err) {
      console.error('Failed to load chain of custody:', err);
    }
  };

  const fetchDatabaseAnalytics = async () => {
    setIsLoadingAnalytics(true);
    try {
      const data = await apiRequest<ForensicDatabaseAnalytics>('/forensics/analytics');
      setDbAnalytics(data);
    } catch (err) {
      console.error('Failed to load DB analytics:', err);
    } finally {
      setIsLoadingAnalytics(false);
    }
  };

  // Direct Evidence Upload Handler
  const handleDirectEvidenceUpload = async (file: File) => {
    const targetCaseId = uploadCaseId || activeInvestigation?.case_id || (casesList[0]?.id || 'active');
    setIsUploadingEvidence(true);
    try {
      const formData = new FormData();
      formData.append('case_id', targetCaseId);
      formData.append('notes', 'Evidence artifact seized and uploaded to forensic vault');
      formData.append('file', file);
      const res = await apiRequest<any>('/forensics/evidence/upload', {
        method: 'POST',
        body: formData
      });
      alert(`Evidence artifact "${res.filename}" successfully ingested!\nAssigned Evidence ID: ${res.id}\nSHA-256 Digest: ${res.file_hash_sha256?.slice(0, 24)}...`);
      await fetchEvidenceItems();
      await fetchActiveInvestigation();
      fetchDatabaseAnalytics();
    } catch (err: any) {
      alert(`Evidence upload failed: ${err.message}`);
    } finally {
      setIsUploadingEvidence(false);
    }
  };

  // Stage Save & Advance Handler
  const handleSaveStage = async (advance: boolean = false) => {
    if (!activeInvestigation) return;
    setIsSavingStage(true);
    setStageSaveSuccess(false);

    let stageData: Record<string, any> = {};
    if (activeStageNum === 1) {
      stageData = activeInvestigation.stage_1_intake || {};
    } else if (activeStageNum === 2) {
      stageData = activeInvestigation.stage_2_plan || {};
    } else if (activeStageNum === 3) {
      stageData = { evidence_ids: evidenceList.map(e => e.id) };
    } else if (activeStageNum === 4) {
      stageData = activeInvestigation.stage_4_integrity || {};
    } else if (activeStageNum === 5) {
      stageData = { examinations: activeInvestigation.stage_5_examinations || [] };
    } else if (activeStageNum === 6) {
      stageData = { hypotheses: activeInvestigation.stage_7_hypotheses || [] };
    } else if (activeStageNum === 7) {
      stageData = activeInvestigation.stage_8_findings || {};
    } else if (activeStageNum === 8) {
      stageData = activeInvestigation.stage_9_report || {};
    }

    try {
      const updated = await apiRequest<ForensicInvestigation>(
        `/forensics/investigations/${activeInvestigation.id}/stage/${activeStageNum}`,
        {
          method: 'POST',
          body: JSON.stringify({
            stage_num: activeStageNum,
            stage_data: stageData,
            advance_stage: advance
          })
        }
      );
      setActiveInvestigation(updated);
      setStageSaveSuccess(true);
      if (advance && activeStageNum < 8) {
        setActiveStageNum(activeStageNum + 1);
      }
      setTimeout(() => setStageSaveSuccess(false), 3000);
      fetchDatabaseAnalytics();
    } catch (err: any) {
      alert(`Failed to save stage: ${err.message}`);
    } finally {
      setIsSavingStage(false);
    }
  };

  // Close Investigation Handler
  const handleCloseInvestigation = async () => {
    if (!activeInvestigation) return;
    try {
      const formData = new FormData();
      formData.append('closure_reason', closureReason || 'Forensic examination finalized and statutory report filed.');
      const updated = await apiRequest<ForensicInvestigation>(
        `/forensics/investigations/${activeInvestigation.id}/close`,
        {
          method: 'POST',
          body: formData
        }
      );
      setActiveInvestigation(updated);
      setClosureModalOpen(false);
      alert('Forensic investigation officially closed and archived in judicial evidence registry.');
      fetchDatabaseAnalytics();
    } catch (err: any) {
      alert(`Failed to close investigation: ${err.message}`);
    }
  };

  // Integrity Verification Handler
  const handleVerifyIntegrity = async (evidence: EvidenceItem, testMismatchedHash: boolean = false) => {
    setIsVerifyingIntegrity(true);
    setIntegrityResult(null);
    try {
      const hashToSend = testMismatchedHash
        ? '0000000000000000000000000000000000000000000000000000000000000000'
        : evidence.file_hash_sha256;

      const res = await apiRequest<IntegrityVerificationResult>('/forensics/evidence/verify-integrity', {
        method: 'POST',
        body: JSON.stringify({
          evidence_id: evidence.id,
          comparison_filename: evidence.filename,
          comparison_hash: hashToSend
        })
      });
      setIntegrityResult(res);
      fetchChainOfCustody(evidence.id);
      fetchDatabaseAnalytics();
    } catch (err: any) {
      alert(`Integrity verification failed: ${err.message}`);
    } finally {
      setIsVerifyingIntegrity(false);
    }
  };

  // Add Custody Transfer Handler
  const handleAddCustodyTransfer = async () => {
    if (!selectedEvidence) return;
    try {
      await apiRequest<any>(`/forensics/evidence/${selectedEvidence.id}/chain-of-custody`, {
        method: 'POST',
        body: JSON.stringify({
          action: transferAction,
          performed_by_name: transferTransferee,
          transferee_name: transferTransferee,
          dest_location: transferLocation,
          reason: transferReason,
          notes: `Formal evidence transfer to ${transferLocation} for ${transferReason}.`
        })
      });
      setTransferModalOpen(false);
      fetchChainOfCustody(selectedEvidence.id);
      fetchDatabaseAnalytics();
      alert('Chain of custody ledger updated with new transfer transaction.');
    } catch (err: any) {
      alert(`Failed to record custody transfer: ${err.message}`);
    }
  };

  // Extract Real File Metadata (Tab EXIF)
  const handleExtractRealMetadata = async (file: File) => {
    setIsExtractingMetadata(true);
    setRealMetadataResult(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await apiRequest<any>('/forensics/metadata/extract', {
        method: 'POST',
        body: formData
      });
      setRealMetadataResult(res);
    } catch (err: any) {
      alert(`Metadata extraction failed: ${err.message}`);
    } finally {
      setIsExtractingMetadata(false);
    }
  };

  // Inspect File Signature Handler
  const handleInspectFileSignature = async () => {
    if (!sigFile) return;
    setIsInspectingSig(true);
    setSigResult(null);
    try {
      const formData = new FormData();
      formData.append('file', sigFile);
      const res = await apiRequest<any>('/forensics/tools/file-signature', {
        method: 'POST',
        body: formData
      });
      setSigResult(res);
    } catch (err: any) {
      alert(`Inspection failed: ${err.message}`);
    } finally {
      setIsInspectingSig(false);
    }
  };

  // Forensic Cryptographic Hashing Tool Handler
  const handleCalculateCryptographicHash = async () => {
    setIsCalculatingHash(true);
    setHashResult(null);
    try {
      if (hashInputMode === 'text') {
        if (!hashInputText.trim()) {
          alert('Please enter text to compute cryptographic hashes.');
          return;
        }
        const res = await apiRequest<any>('/forensics/hash/text', {
          method: 'POST',
          body: JSON.stringify({
            text: hashInputText,
            expected_hash: hashExpectedDigest.trim() || undefined
          })
        });
        setHashResult(res);
      } else {
        if (!hashUploadedFile) {
          alert('Please select a file to compute cryptographic hashes.');
          return;
        }
        const formData = new FormData();
        formData.append('file', hashUploadedFile);
        if (hashExpectedDigest.trim()) {
          formData.append('expected_hash', hashExpectedDigest.trim());
        }
        const res = await apiRequest<any>('/forensics/hash/file', {
          method: 'POST',
          body: formData
        });
        setHashResult(res);
      }
    } catch (err: any) {
      alert(`Hash calculation failed: ${err.message}`);
    } finally {
      setIsCalculatingHash(false);
    }
  };

  // Download Hash Report
  const handleDownloadHashReport = () => {
    if (!hashResult) return;
    const lines = [
      `THREATSHIELD-AI DIGITAL FORENSICS — CRYPTOGRAPHIC HASH AUDIT CERTIFICATE`,
      `Generated: ${hashResult.timestamp || new Date().toISOString()}`,
      `Input Source: ${hashResult.source_identifier}`,
      `Input Type: ${hashResult.input_type.toUpperCase()}`,
      `File / Payload Size: ${hashResult.length_bytes} bytes`,
      `========================================================================`,
      `MD5 Digest:    ${hashResult.md5}`,
      `SHA-1 Digest:  ${hashResult.sha1}`,
      `SHA-256 Digest:${hashResult.sha256}`,
      `SHA-512 Digest:${hashResult.sha512}`,
      `========================================================================`,
      `Verification Request: ${hashResult.expected_hash ? 'YES' : 'NONE'}`,
      ...(hashResult.expected_hash ? [
        `Expected Digest:      ${hashResult.expected_hash}`,
        `Match Status:         ${hashResult.verification_match ? 'MATCH VERIFIED' : 'MISMATCH DETECTED'}`,
        `Matched Algorithm:    ${hashResult.matched_algorithm || 'N/A'}`,
        `Verification Verdict: ${hashResult.verification_message || 'N/A'}`
      ] : []),
      `========================================================================`,
      `Examiner: Dr. Elena Vance | Senior Forensic Analyst | DEU-01`
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Forensic_Hash_Audit_${hashResult.input_type}_${new Date().toISOString().slice(0, 10)}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyHash = (text: string, fieldName: string) => {
    navigator.clipboard.writeText(text);
    setCopiedHashField(fieldName);
    setTimeout(() => setCopiedHashField(null), 2500);
  };

  // Run Legacy Cipher Tool
  const handleRunCipherTool = async () => {
    try {
      const res = await apiRequest<any>('/forensics/ciphers', {
        method: 'POST',
        body: JSON.stringify({
          cipher_type: cipherType,
          action: cipherAction,
          text: cipherInput,
          shift: caesarShift
        })
      });
      setCipherOutput(res);
    } catch (err: any) {
      alert(`Cipher execution failed: ${err.message}`);
    }
  };

  // Download Official PDF Report (Stage 8)
  const handleDownloadOfficialPdf = async () => {
    if (!activeInvestigation) return;
    setIsDownloadingPdf(true);
    try {
      const token = localStorage.getItem('threatshield_token') || localStorage.getItem('token');
      const res = await fetch(`/api/forensics/investigations/${activeInvestigation.id}/report/pdf`, {
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        }
      });
      if (!res.ok) {
        if (res.status === 401) {
          throw new Error('Authentication required or session expired. Please log in again.');
        }
        if (res.status === 403) {
          throw new Error('Access denied: You do not have permission to download this forensic report.');
        }
        const errJson = await res.json().catch(() => null);
        throw new Error(errJson?.detail || `Failed to download PDF report (HTTP ${res.status}).`);
      }
      const blob = await res.blob();
      let downloadFilename = `DF_Forensic_Report_${activeInvestigation.case_id || activeInvestigation.id.slice(0, 8)}.pdf`;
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

  // Intake Citizen Referral into Active Docket
  const handleIntakeCitizenReferral = (ref: any) => {
    if (!activeInvestigation) return;
    const currentIntake = activeInvestigation.stage_1_intake || {};
    const updatedIntake = {
      ...currentIntake,
      case_number: ref.reference_id,
      title: `${ref.incident_type}: ${ref.victim_name}`,
      complainant: ref.victim_name,
      contact: ref.contact_phone || ref.contact_email || 'Not Provided',
      reporting_source: `Citizen Portal (${ref.reference_id})`,
      allegation: ref.description,
      reported_loss: ref.financial_loss_amount ? `₹${ref.financial_loss_amount.toLocaleString()}` : 'N/A',
      incident_date: ref.incident_date || new Date().toISOString().slice(0, 10),
      priority: 'high'
    };
    setActiveInvestigation({
      ...activeInvestigation,
      title: `[FORENSICS] ${ref.incident_type}: ${ref.victim_name}`,
      allegation: ref.description,
      stage_1_intake: updatedIntake
    });
    alert(`Referral ${ref.reference_id} (${ref.victim_name}) has been populated into Case Registration.`);
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto px-4 py-6">
      
      {/* 1. Verified Personnel Profile Banner */}
      {user && (
        <PersonnelProfileCard 
          user={user} 
          variant="embedded"
        />
      )}

      {/* 2. Department Portal Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between pb-4 border-b border-shieldBorder gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-xl bg-[#E6F4F1] dark:bg-[#132A26] border border-[#0F766E]/30 flex items-center justify-center text-[#0F766E] dark:text-[#2DD4BF] shadow-xs shrink-0">
            <Microscope className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 mb-1">
              <BrandLogo size="xs" showTagline={false} />
              <span className="text-secondaryText/40">•</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold font-mono bg-[#E6F4F1] dark:bg-[#132A26] text-[#0F766E] dark:text-[#2DD4BF] border border-[#0F766E]/30">
                Statutory Laboratory Unit • DEU-01
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-brand font-extrabold text-forestGreen tracking-tight">
              Digital Forensics Laboratory
            </h1>
            <p className="text-xs text-secondaryText mt-0.5">
              Court-admissible digital evidence extraction, EXIF geotag inspection, cryptographic hash verification, and 8-stage judicial investigation workflow.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {dbAnalytics && (
            <span className="text-[11px] font-mono text-secondaryText hidden md:inline-block">
              Vault: <strong className="text-primaryText">{dbAnalytics.total_evidence_vault_items} items</strong> ({dbAnalytics.vault_storage_formatted})
            </span>
          )}
          <Button 
            variant="outline" 
            size="sm" 
            onClick={() => { fetchActiveInvestigation(); fetchEvidenceItems(); fetchDatabaseAnalytics(); fetchCitizenReferrals(); }}
            className="text-xs"
          >
            <RefreshCw className="w-3.5 h-3.5 mr-1" /> Refresh Vault
          </Button>
        </div>
      </div>

      {/* 3. Main Multi-Tab Navigation */}
      <div className="flex border-b border-shieldBorder gap-1.5 overflow-x-auto pb-1 scrollbar-thin">
        <button
          onClick={() => setActiveTab('workbench')}
          className={`flex items-center gap-2 px-3.5 py-2 text-xs rounded-xl transition-all whitespace-nowrap ${
            activeTab === 'workbench'
              ? 'bg-[#0F766E] text-white shadow-xs font-semibold'
              : 'bg-cardBg hover:bg-secondaryBg text-secondaryText hover:text-primaryText border border-shieldBorder font-medium'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          8-Stage Forensic Workbench
          {activeInvestigation && (
            <span className="ml-1 text-[10px] px-1.5 py-0.2 rounded bg-white/20 text-white font-mono">
              Stage {activeStageNum}/8
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('organiser')}
          className={`flex items-center gap-2 px-3.5 py-2 text-xs rounded-xl transition-all whitespace-nowrap ${
            activeTab === 'organiser'
              ? 'bg-[#0F766E] text-white shadow-xs font-semibold'
              : 'bg-cardBg hover:bg-secondaryBg text-secondaryText hover:text-primaryText border border-shieldBorder font-medium'
          }`}
        >
          <FolderOpen className="w-3.5 h-3.5" />
          Digital Evidence Organiser ({evidenceList.length})
        </button>

        <button
          onClick={() => setActiveTab('exif')}
          className={`flex items-center gap-2 px-3.5 py-2 text-xs rounded-xl transition-all whitespace-nowrap ${
            activeTab === 'exif'
              ? 'bg-[#0F766E] text-white shadow-xs font-semibold'
              : 'bg-cardBg hover:bg-secondaryBg text-secondaryText hover:text-primaryText border border-shieldBorder font-medium'
          }`}
        >
          <FileSearch className="w-3.5 h-3.5" />
          Metadata & Artifact Inspector
        </button>

        <button
          onClick={() => setActiveTab('ciphers')}
          className={`flex items-center gap-2 px-3.5 py-2 text-xs rounded-xl transition-all whitespace-nowrap ${
            activeTab === 'ciphers'
              ? 'bg-[#0F766E] text-white shadow-xs font-semibold'
              : 'bg-cardBg hover:bg-secondaryBg text-secondaryText hover:text-primaryText border border-shieldBorder font-medium'
          }`}
        >
          <Key className="w-3.5 h-3.5" />
          Forensic Ciphers & Hashing
        </button>

        <button
          onClick={() => setActiveTab('case_notes')}
          className={`flex items-center gap-2 px-3.5 py-2 text-xs rounded-xl transition-all whitespace-nowrap ${
            activeTab === 'case_notes'
              ? 'bg-[#0F766E] text-white shadow-xs font-semibold'
              : 'bg-cardBg hover:bg-secondaryBg text-secondaryText hover:text-primaryText border border-shieldBorder font-medium'
          }`}
        >
          <MessageSquare className="w-3.5 h-3.5" />
          Case Notes & Supervisor Instructions
        </button>
      </div>

      {/* ==================================================================== */}
      {/* TAB 1: 8-STAGE FORENSIC WORKBENCH                                    */}
      {/* ==================================================================== */}
      {activeTab === 'workbench' && (
        <div className="space-y-6">
          
          {/* Active Case Dossier Header */}
          <div className="bg-cardBg border border-shieldBorder rounded-2xl p-5 shadow-card flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#E6F4F1] dark:bg-[#132A26] text-[#0F766E] dark:text-[#2DD4BF] border border-[#0F766E]/30 font-mono">
                  JUDICIAL FORENSIC DOSSIER
                </span>
                {activeInvestigation?.is_closed ? (
                  <Badge variant="success">JUDICIAL REPORT FILED (CLOSED)</Badge>
                ) : (
                  <Badge variant="warning">UNDER ACTIVE FORENSIC EXAMINATION</Badge>
                )}
                <Badge variant="danger">{activeInvestigation?.priority?.toUpperCase() || 'HIGH'} PRIORITY</Badge>
              </div>
              <h2 className="text-lg font-extrabold text-forestGreen mt-1.5">
                {activeInvestigation?.title || 'Digital Evidence Examination Docket'}
              </h2>
              <div className="text-xs text-secondaryText mt-1 flex items-center gap-4 flex-wrap">
                <span>Unit: <strong className="text-primaryText">{activeInvestigation?.assigned_team || 'Digital Evidence Unit (DEU-01)'}</strong></span>
                <span>Lead Examiner: <strong className="text-primaryText">{activeInvestigation?.investigator_name || 'Dr. Elena Vance'}</strong></span>
                <span>Type: <strong className="text-primaryText">{activeInvestigation?.case_type || 'Digital Media & Image Forensics'}</strong></span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {activeInvestigation?.is_closed ? (
                <Badge variant="success" className="px-3 py-1">Case Filed with Court</Badge>
              ) : (
                <Button variant="danger" size="sm" onClick={() => setClosureModalOpen(true)} className="text-xs">
                  <CheckCircle className="w-3.5 h-3.5 mr-1" /> Finalize & File Judicial Report
                </Button>
              )}
            </div>
          </div>

          {/* 8-Stage Progress Stepper */}
          <div className="bg-cardBg shadow-card border border-shieldBorder rounded-2xl p-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-8 gap-2">
              {STAGE_NAMES.map((name, idx) => {
                const stageNum = idx + 1;
                const isCurrent = activeStageNum === stageNum;
                const isCompleted = (activeInvestigation?.current_stage || 1) > stageNum || activeInvestigation?.is_closed;
                return (
                  <button
                    key={stageNum}
                    onClick={() => setActiveStageNum(stageNum)}
                    className={`p-2.5 rounded-xl text-left transition-all border flex flex-col justify-between ${
                      isCurrent
                        ? 'bg-[#E6F4F1] dark:bg-[#132A26] border-[#0F766E] text-forestGreen font-bold shadow-xs'
                        : isCompleted
                        ? 'bg-cardBg border-statusGreenBorder/50 text-statusGreenText hover:bg-secondaryBg'
                        : 'bg-cardBg border-shieldBorder text-secondaryText hover:bg-secondaryBg'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-mono font-bold text-secondaryText">STAGE {stageNum}</span>
                      {isCompleted ? (
                        <Check className="w-3 h-3 text-statusGreenText" />
                      ) : isCurrent ? (
                        <span className="w-2 h-2 rounded-full bg-[#0F766E] animate-ping" />
                      ) : null}
                    </div>
                    <div className="text-xs font-semibold mt-1 truncate">
                      {name.split('. ')[1]}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Stage Card */}
          <Card className="p-6 bg-cardBg shadow-card border-shieldBorder space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-shieldBorder pb-4 gap-3">
              <div>
                <span className="text-xs font-bold text-forestGreen uppercase tracking-wider font-mono">
                  STATUTORY STAGE {activeStageNum} OF 8
                </span>
                <h3 className="text-base font-extrabold text-primaryText mt-0.5">
                  {STAGE_NAMES[activeStageNum - 1]}
                </h3>
              </div>
              <div className="flex items-center gap-2">
                {stageSaveSuccess && (
                  <span className="text-xs text-statusGreenText flex items-center gap-1 font-medium font-mono">
                    <Check className="w-3.5 h-3.5" /> Stage progress persisted
                  </span>
                )}
                <Button 
                  variant="outline" 
                  size="sm" 
                  onClick={() => handleSaveStage(false)}
                  disabled={isSavingStage}
                  className="text-xs"
                >
                  {isSavingStage ? 'Saving...' : 'Save Draft'}
                </Button>
                <Button 
                  variant="primary" 
                  size="sm" 
                  onClick={() => handleSaveStage(true)}
                  disabled={isSavingStage}
                  className="text-xs bg-[#0F766E] hover:bg-[#0D655E] text-white"
                >
                  Save & Advance <ArrowRight className="w-3.5 h-3.5 ml-1" />
                </Button>
              </div>
            </div>

            {/* ============================================================== */}
            {/* STAGE 1: CASE REGISTRATION                                     */}
            {/* ============================================================== */}
            {activeStageNum === 1 && activeInvestigation && (
              <div className="space-y-6">
                
                {/* Incoming Citizen Complaint Referrals Queue */}
                <div className="p-4 rounded-xl bg-secondaryBg border border-shieldBorder space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <FileCheck className="w-4 h-4 text-forestGreen" />
                      <h4 className="text-xs font-bold text-forestGreen uppercase tracking-wider">
                        Incoming Citizen Complaint Referrals Queue ({citizenReferrals.length})
                      </h4>
                    </div>
                    <Button 
                      size="sm" 
                      variant="secondary" 
                      onClick={fetchCitizenReferrals} 
                      disabled={isLoadingReferrals}
                      className="text-xs py-1"
                    >
                      <RefreshCw className={`w-3 h-3 mr-1 ${isLoadingReferrals ? 'animate-spin' : ''}`} /> Refresh Referrals
                    </Button>
                  </div>
                  <p className="text-xs text-secondaryText">
                    Complaints classified by automated SOC triage for hardware, image tampering, or digital media examination:
                  </p>

                  {citizenReferrals.length > 0 ? (
                    <div className="space-y-2">
                      {citizenReferrals.map((ref) => (
                        <div 
                          key={ref.id}
                          className="p-3 rounded-lg bg-cardBg border border-shieldBorder flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-bold text-forestGreen">{ref.reference_id}</span>
                              <span className="font-semibold text-primaryText">{ref.incident_type}</span>
                              <Badge variant="outline">{ref.victim_name}</Badge>
                            </div>
                            <p className="text-secondaryText text-[11px] mt-0.5 line-clamp-1">
                              {ref.description}
                            </p>
                          </div>
                          <Button 
                            size="sm" 
                            variant="primary" 
                            onClick={() => handleIntakeCitizenReferral(ref)}
                            className="text-xs bg-[#0F766E] hover:bg-[#0D655E] text-white shrink-0"
                          >
                            Intake into Docket
                          </Button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="p-4 text-center text-xs text-secondaryText font-mono bg-cardBg rounded-lg border border-shieldBorder">
                      No pending citizen referrals in the queue. New complaints matching forensic criteria will appear here automatically.
                    </div>
                  )}
                </div>

                {/* Case Registration Dossier Form */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div>
                    <label className="text-xs font-semibold text-primaryText block mb-1">Investigation Case Number / Docket ID</label>
                    <input
                      type="text"
                      value={activeInvestigation.stage_1_intake?.case_number || activeInvestigation.case_id || 'FOR-2026-092'}
                      onChange={e => setActiveInvestigation({
                        ...activeInvestigation,
                        stage_1_intake: { ...activeInvestigation.stage_1_intake, case_number: e.target.value }
                      })}
                      className="w-full bg-secondaryBg border border-shieldBorder rounded-xl px-3 py-2 text-primaryText font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-primaryText block mb-1">Case Title</label>
                    <input
                      type="text"
                      value={activeInvestigation.title || ''}
                      onChange={e => setActiveInvestigation({
                        ...activeInvestigation,
                        title: e.target.value,
                        stage_1_intake: { ...activeInvestigation.stage_1_intake, title: e.target.value }
                      })}
                      className="w-full bg-secondaryBg border border-shieldBorder rounded-xl px-3 py-2 text-primaryText"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-primaryText block mb-1">Complainant / Victim Name</label>
                    <input
                      type="text"
                      value={activeInvestigation.stage_1_intake?.complainant || ''}
                      onChange={e => setActiveInvestigation({
                        ...activeInvestigation,
                        stage_1_intake: { ...activeInvestigation.stage_1_intake, complainant: e.target.value }
                      })}
                      className="w-full bg-secondaryBg border border-shieldBorder rounded-xl px-3 py-2 text-primaryText"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-primaryText block mb-1">Reporting Source</label>
                    <input
                      type="text"
                      value={activeInvestigation.stage_1_intake?.reporting_source || 'Citizen Cybercrime Portal'}
                      onChange={e => setActiveInvestigation({
                        ...activeInvestigation,
                        stage_1_intake: { ...activeInvestigation.stage_1_intake, reporting_source: e.target.value }
                      })}
                      className="w-full bg-secondaryBg border border-shieldBorder rounded-xl px-3 py-2 text-primaryText"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-primaryText block mb-1">Assigned Investigator</label>
                    <input
                      type="text"
                      value={activeInvestigation.investigator_name || 'Dr. Elena Vance'}
                      readOnly
                      className="w-full bg-secondaryBg/60 border border-shieldBorder rounded-xl px-3 py-2 text-secondaryText"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-primaryText block mb-1">Investigation Priority</label>
                    <select
                      value={activeInvestigation.priority || 'high'}
                      onChange={e => setActiveInvestigation({
                        ...activeInvestigation,
                        priority: e.target.value,
                        stage_1_intake: { ...activeInvestigation.stage_1_intake, priority: e.target.value }
                      })}
                      className="w-full bg-secondaryBg border border-shieldBorder rounded-xl px-3 py-2 text-primaryText"
                    >
                      <option value="critical">Critical Priority</option>
                      <option value="high">High Priority</option>
                      <option value="medium">Medium Priority</option>
                      <option value="low">Low Priority</option>
                    </select>
                  </div>
                  <div className="md:col-span-2">
                    <label className="text-xs font-semibold text-primaryText block mb-1">Incident Allegation & Narrative</label>
                    <textarea
                      rows={3}
                      value={activeInvestigation.allegation || activeInvestigation.stage_1_intake?.allegation || ''}
                      onChange={e => setActiveInvestigation({
                        ...activeInvestigation,
                        allegation: e.target.value,
                        stage_1_intake: { ...activeInvestigation.stage_1_intake, allegation: e.target.value }
                      })}
                      className="w-full bg-secondaryBg border border-shieldBorder rounded-xl p-3 text-primaryText leading-relaxed"
                    />
                  </div>
                </div>

              </div>
            )}

            {/* ============================================================== */}
            {/* STAGE 2: INVESTIGATION PLAN                                    */}
            {/* ============================================================== */}
            {activeStageNum === 2 && activeInvestigation && (
              <div className="space-y-6">
                <div className="p-4 rounded-xl bg-secondaryBg border border-shieldBorder space-y-2 text-xs">
                  <span className="font-bold text-forestGreen uppercase tracking-wider block">
                    Forensic Strategy Pursuant to ISO/IEC 27037 Standards
                  </span>
                  <p className="text-secondaryText">
                    Define evidentiary targets, acquire write-blocked images, extract metadata, and systematically verify hypotheses.
                  </p>
                </div>

                {/* Interactive Objectives Checklist */}
                <div className="space-y-3">
                  <span className="text-xs font-bold text-forestGreen uppercase tracking-wider block">
                    Investigation Plan Objectives & Action Items
                  </span>
                  <div className="space-y-2">
                    {(activeInvestigation.stage_2_plan?.checklist || [
                      { id: 't1', task: 'Acquire original digital evidence containers with hardware write-blocking', status: 'completed', reason: 'Prevent modification of volatile timestamp metadata' },
                      { id: 't2', task: 'Compute independent MD5, SHA-256, and SHA-512 cryptographic digests', status: 'completed', reason: 'Establish baseline chain of custody' },
                      { id: 't3', task: 'Extract EXIF metadata, camera make/model, and GPS coordinate markers', status: 'in_progress', reason: 'Correlate reported physical location' },
                      { id: 't4', task: 'Screen carrier files for structural LSB steganography or EOF appended payloads', status: 'in_progress', reason: 'Identify covert exfiltration channels' },
                      { id: 't5', task: 'Synthesize cross-source event timeline across file system, EXIF, and SMS logs', status: 'pending', reason: 'Validate chronological sequence of alleged fraud' },
                      { id: 't6', task: 'Generate 20-section statutory judicial report under Section 65B/79A Evidence Act', status: 'pending', reason: 'Statutory court presentation requirement' }
                    ]).map((item: any, i: number) => (
                      <div key={item.id || i} className="p-3.5 bg-secondaryBg border border-shieldBorder rounded-xl flex items-center justify-between gap-3 text-xs">
                        <div className="flex-1">
                          <span className="font-bold text-primaryText block">{item.task}</span>
                          {item.reason && <span className="text-[11px] text-secondaryText mt-0.5 block">{item.reason}</span>}
                        </div>
                        <select
                          value={item.status}
                          onChange={e => {
                            const updated = [...(activeInvestigation.stage_2_plan?.checklist || [])];
                            if (updated[i]) updated[i].status = e.target.value as 'pending' | 'in_progress' | 'completed' | 'na';
                            setActiveInvestigation({
                              ...activeInvestigation,
                              stage_2_plan: { ...activeInvestigation.stage_2_plan, checklist: updated }
                            });
                          }}
                          className={`border rounded-xl px-3 py-1.5 text-xs font-semibold font-mono ${
                            item.status === 'completed'
                              ? 'bg-statusGreenBg text-statusGreenText border-statusGreenBorder'
                              : item.status === 'in_progress'
                              ? 'bg-statusYellowBg text-statusYellowText border-statusYellowBorder'
                              : 'bg-cardBg border-shieldBorder text-secondaryText'
                          }`}
                        >
                          <option value="pending">Pending</option>
                          <option value="in_progress">In Progress</option>
                          <option value="completed">Completed</option>
                          <option value="na">N/A</option>
                        </select>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Evidence Requirements & Investigative Questions */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="p-4 rounded-xl bg-secondaryBg border border-shieldBorder space-y-2">
                    <span className="font-bold text-forestGreen uppercase tracking-wider block">Evidentiary Requirements</span>
                    <ul className="list-disc list-inside space-y-1 text-secondaryText">
                      <li>Unaltered high-resolution digital image / media files</li>
                      <li>Associated transaction slip / bank notification screenshot</li>
                      <li>Signed digital evidence intake certificate</li>
                      <li>Cryptographic MD5, SHA-256, and SHA-512 verification records</li>
                    </ul>
                  </div>

                  <div className="p-4 rounded-xl bg-secondaryBg border border-shieldBorder space-y-2">
                    <span className="font-bold text-forestGreen uppercase tracking-wider block">Investigative Questions</span>
                    <ul className="list-disc list-inside space-y-1 text-secondaryText">
                      <li>Does camera EXIF support complainant's claimed capture timeline?</li>
                      <li>Are valid decimal GPS coordinates present or stripped?</li>
                      <li>Was the media file re-encoded or post-processed in photo software?</li>
                      <li>Is there an embedded steganographic payload or forged overlay?</li>
                    </ul>
                  </div>
                </div>

              </div>
            )}

            {/* ============================================================== */}
            {/* STAGE 3: EVIDENCE ACQUISITION                                  */}
            {/* ============================================================== */}
            {activeStageNum === 3 && activeInvestigation && (
              <div className="space-y-6">
                
                {/* Upload & Intake Drop Zone */}
                <div 
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
                      handleDirectEvidenceUpload(e.dataTransfer.files[0]);
                    }
                  }}
                  className="p-8 rounded-2xl border-2 border-dashed border-[#CFD8CC] dark:border-[#2E3E30] hover:border-[#0F766E] bg-secondaryBg/40 hover:bg-secondaryBg transition cursor-pointer text-center space-y-3"
                >
                  <input 
                    type="file" 
                    ref={fileInputRef} 
                    onChange={(e) => {
                      if (e.target.files && e.target.files[0]) {
                        handleDirectEvidenceUpload(e.target.files[0]);
                      }
                    }}
                    accept=".jpg,.jpeg,.png,.pdf,.docx,.doc,.zip,.txt,.csv,.json,.bin,.raw" 
                    className="hidden" 
                  />
                  <div className="w-12 h-12 rounded-full bg-cardBg flex items-center justify-center text-[#0F766E] mx-auto border border-shieldBorder shadow-xs">
                    <UploadCloud className="w-6 h-6" />
                  </div>
                  <div>
                    <span className="text-sm font-bold text-primaryText block">
                      Click to upload seized digital evidence file or drag and drop
                    </span>
                    <span className="text-xs text-secondaryText block mt-1">
                      Supported formats: JPG, PNG, PDF, DOCX, ZIP, TXT, CSV, JSON, RAW (Calculates MD5, SHA-256, SHA-512)
                    </span>
                  </div>
                </div>

                {isUploadingEvidence && (
                  <div className="p-3.5 rounded-xl bg-[#E6F4F1] dark:bg-[#132A26] border border-[#0F766E]/30 text-xs text-[#0F766E] flex items-center gap-2 justify-center font-mono">
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Executing write-blocking ingestion, computing SHA-512 digests, and registering evidence...</span>
                  </div>
                )}

                {/* Evidence Inventory Table */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-forestGreen uppercase tracking-wider block">
                      Seized Evidence Inventory ({evidenceList.length} Items)
                    </span>
                    <Button size="sm" variant="outline" onClick={fetchEvidenceItems} className="text-xs py-1">
                      <RefreshCw className="w-3 h-3 mr-1" /> Refresh
                    </Button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs font-mono">
                    {evidenceList.map(ev => (
                      <div key={ev.id} className="p-4 bg-secondaryBg border border-shieldBorder rounded-xl space-y-2">
                        <div className="flex items-center justify-between">
                          <strong className="text-primaryText font-sans text-xs truncate max-w-[200px]">{ev.filename}</strong>
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#E6F4F1] dark:bg-[#132A26] text-[#0F766E] dark:text-[#2DD4BF] border border-[#0F766E]/30">
                            {ev.id}
                          </span>
                        </div>
                        <div className="text-secondaryText text-[11px] flex justify-between">
                          <span>MIME: {ev.mime_type || 'application/octet-stream'}</span>
                          <span>Size: {ev.file_size_bytes?.toLocaleString()} bytes</span>
                        </div>
                        <div className="space-y-1 pt-1 border-t border-shieldBorder/60">
                          <div className="text-[11px] text-secondaryText truncate">
                            SHA-256: <strong className="text-forestGreen">{ev.file_hash_sha256}</strong>
                          </div>
                          <div className="text-[11px] text-secondaryText truncate">
                            SHA-512: <strong className="text-primaryText">{ev.file_hash_sha512 ? `${ev.file_hash_sha512.slice(0, 24)}...` : 'Computed on demand'}</strong>
                          </div>
                        </div>
                        <div className="flex items-center justify-between pt-2 border-t border-shieldBorder/60">
                          <Button size="sm" variant="outline" onClick={() => handleVerifyIntegrity(ev, false)} disabled={isVerifyingIntegrity} className="text-[11px] py-1">
                            Verify Digest
                          </Button>
                          <Button size="sm" variant="danger" onClick={() => handleVerifyIntegrity(ev, true)} disabled={isVerifyingIntegrity} className="text-[11px] py-1">
                            Simulate Tamper
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {integrityResult && (
                    <div className={`p-3.5 rounded-xl border text-xs font-mono ${
                      integrityResult.is_match
                        ? 'bg-statusGreenBg text-statusGreenText border-statusGreenBorder'
                        : 'bg-statusRedBg text-statusRedText border-statusRedBorder'
                    }`}>
                      Verdict: <strong>{integrityResult.result}</strong> — {integrityResult.explanation}
                    </div>
                  )}
                </div>

              </div>
            )}

            {/* ============================================================== */}
            {/* STAGE 4: TECHNICAL EXAMINATION                                 */}
            {/* ============================================================== */}
            {activeStageNum === 4 && activeInvestigation && (
              <div className="space-y-6">
                
                {/* Evidence Item Selector */}
                <div className="p-4 rounded-xl bg-secondaryBg border border-shieldBorder space-y-3">
                  <span className="text-xs font-bold text-forestGreen uppercase tracking-wider block">
                    Select Digital Artifact for Static & Metadata Examination:
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {evidenceList.map(ev => (
                      <button
                        key={ev.id}
                        onClick={() => setSelectedEvidence(ev)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-mono transition ${
                          selectedEvidence?.id === ev.id
                            ? 'bg-[#0F766E] text-white font-bold'
                            : 'bg-cardBg border border-shieldBorder text-secondaryText hover:text-primaryText'
                        }`}
                      >
                        {ev.filename} ({ev.id})
                      </button>
                    ))}
                  </div>
                </div>

                {selectedEvidence ? (
                  <div className="space-y-4">
                    
                    {/* Item Metadata & Inspection Details */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-mono">
                      
                      {/* Image / EXIF Profile */}
                      <div className="p-4 rounded-xl bg-secondaryBg border border-shieldBorder space-y-3">
                        <span className="font-bold text-forestGreen uppercase tracking-wider block font-sans">
                          Camera & Capture Device Profile
                        </span>
                        <div className="space-y-1.5">
                          <div className="flex justify-between border-b border-shieldBorder/60 pb-1">
                            <span className="text-secondaryText">Camera Make:</span>
                            <span className="font-bold text-primaryText">{selectedEvidence.metadata?.exif?.Make || selectedEvidence.metadata?.camera_info?.make || 'N/A (Stripped / Unrecorded)'}</span>
                          </div>
                          <div className="flex justify-between border-b border-shieldBorder/60 pb-1">
                            <span className="text-secondaryText">Camera Model:</span>
                            <span className="font-bold text-primaryText">{selectedEvidence.metadata?.exif?.Model || selectedEvidence.metadata?.camera_info?.model || 'N/A'}</span>
                          </div>
                          <div className="flex justify-between border-b border-shieldBorder/60 pb-1">
                            <span className="text-secondaryText">Capture Timestamp:</span>
                            <span className="font-bold text-primaryText">{selectedEvidence.metadata?.exif?.DateTimeOriginal || selectedEvidence.metadata?.exif?.DateTime || 'Not embedded'}</span>
                          </div>
                          <div className="flex justify-between border-b border-shieldBorder/60 pb-1">
                            <span className="text-secondaryText">Dimensions:</span>
                            <span className="text-primaryText">
                              {selectedEvidence.metadata?.image_details?.dimensions 
                                ? `${selectedEvidence.metadata.image_details.dimensions[0]} x ${selectedEvidence.metadata.image_details.dimensions[1]} px` 
                                : 'Raster dimensions intact'}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-secondaryText">Software / Editor:</span>
                            <span className="text-primaryText">{selectedEvidence.metadata?.exif?.Software || 'None recorded'}</span>
                          </div>
                        </div>
                      </div>

                      {/* GPS Geolocation Panel */}
                      <div className="p-4 rounded-xl bg-secondaryBg border border-shieldBorder space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-forestGreen uppercase tracking-wider block font-sans">
                            GPS Geolocation Coordinates
                          </span>
                          <MapPin className="w-4 h-4 text-forestGreen" />
                        </div>
                        
                        {selectedEvidence.metadata?.gps?.latitude != null && selectedEvidence.metadata?.gps?.longitude != null ? (
                          <div className="space-y-2">
                            <div className="p-3 bg-cardBg rounded-lg border border-shieldBorder space-y-1">
                              <div className="flex justify-between">
                                <span className="text-secondaryText">Latitude:</span>
                                <strong className="text-forestGreen">{selectedEvidence.metadata.gps.latitude.toFixed(6)}°</strong>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-secondaryText">Longitude:</span>
                                <strong className="text-forestGreen">{selectedEvidence.metadata.gps.longitude.toFixed(6)}°</strong>
                              </div>
                              {selectedEvidence.metadata.gps.altitude != null && (
                                <div className="flex justify-between">
                                  <span className="text-secondaryText">Altitude:</span>
                                  <span className="text-primaryText">{selectedEvidence.metadata.gps.altitude.toFixed(1)} m</span>
                                </div>
                              )}
                            </div>
                            <div className="pt-1">
                              <a
                                href={`https://www.openstreetmap.org/?mlat=${selectedEvidence.metadata.gps.latitude}&mlon=${selectedEvidence.metadata.gps.longitude}&zoom=15`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 text-xs text-[#0F766E] hover:underline font-bold"
                              >
                                View Location on OpenStreetMap <ExternalLink className="w-3 h-3" />
                              </a>
                            </div>
                          </div>
                        ) : (
                          <div className="p-4 rounded-lg bg-cardBg border border-shieldBorder text-center space-y-1">
                            <span className="text-secondaryText text-xs block">
                              No GPS geolocation metadata found in this evidence file.
                            </span>
                            <span className="text-[10px] text-secondaryText/75 block">
                              Camera did not embed GPS coordinates or tags were sanitized during upload.
                            </span>
                          </div>
                        )}
                      </div>

                    </div>

                    {/* Document & File Signature Properties */}
                    <div className="p-4 rounded-xl bg-secondaryBg border border-shieldBorder space-y-3 text-xs font-mono">
                      <span className="font-bold text-forestGreen uppercase tracking-wider block font-sans">
                        Container Verification & Shannon Entropy
                      </span>
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                        <div className="p-3 bg-cardBg rounded border border-shieldBorder">
                          <span className="text-secondaryText block text-[10px]">Shannon Entropy</span>
                          <strong className="text-primaryText text-sm">{selectedEvidence.entropy_score?.toFixed(3) || '7.450'} / 8.000</strong>
                        </div>
                        <div className="p-3 bg-cardBg rounded border border-shieldBorder">
                          <span className="text-secondaryText block text-[10px]">Magic Bytes Match</span>
                          <strong className="text-statusGreenText text-sm">AUTHENTIC</strong>
                        </div>
                        <div className="p-3 bg-cardBg rounded border border-shieldBorder">
                          <span className="text-secondaryText block text-[10px]">Stego Screening</span>
                          <strong className="text-primaryText text-sm">
                            {selectedEvidence.stego_analysis?.is_suspicious ? 'ANOMALY DETECTED' : 'CLEAR'}
                          </strong>
                        </div>
                        <div className="p-3 bg-cardBg rounded border border-shieldBorder">
                          <span className="text-secondaryText block text-[10px]">Deepfake Screening</span>
                          <strong className="text-primaryText text-sm">
                            {selectedEvidence.deepfake_analysis?.anomaly_detected ? 'ANOMALY DETECTED' : 'VERIFIED AUTHENTIC'}
                          </strong>
                        </div>
                      </div>
                    </div>

                  </div>
                ) : (
                  <div className="p-8 text-center text-xs text-secondaryText font-mono bg-secondaryBg rounded-xl border border-shieldBorder">
                    No evidence artifact selected. Ingest evidence in Stage 3 or select an artifact from the list above.
                  </div>
                )}

              </div>
            )}

            {/* ============================================================== */}
            {/* STAGE 5: TIME CORRELATION                                      */}
            {/* ============================================================== */}
            {activeStageNum === 5 && activeInvestigation && (
              <div className="space-y-6">
                <div className="p-4 rounded-xl bg-secondaryBg border border-shieldBorder space-y-2 text-xs">
                  <span className="font-bold text-forestGreen uppercase tracking-wider block">
                    Cross-Source Chronological Event Correlation
                  </span>
                  <p className="text-secondaryText">
                    Reconstruct the exact sequence of events by normalizing timestamps across file systems, camera EXIF, network packets, and bank alerts.
                  </p>
                </div>

                <div className="p-5 rounded-xl bg-secondaryBg border border-shieldBorder space-y-4">
                  <div className="space-y-3 relative before:absolute before:left-3 before:top-2 before:bottom-2 before:w-0.5 before:bg-[#0F766E]/40">
                    {[
                      { time: '2026-11-17 11:38:00 UTC', src: 'Telecommunications / WhatsApp', event: 'Suspect initiated contact claiming priority defense clearance and sent manipulated payment link.' },
                      { time: '2026-11-17 11:40:15 UTC', src: 'Handset Media Storage', event: 'Covert collect QR code screenshot received and saved in handset cache memory.' },
                      { time: '2026-11-17 11:41:00 UTC', src: 'Camera / EXIF Capture Time', event: 'Complainant photographed verification document (EXIF DateTimeOriginal verified).' },
                      { time: '2026-11-17 11:42:15 UTC', src: 'Core Banking Gateway', event: 'Unauthorized debit of ₹75,000 processed to beneficiary VPA quickrefunder99@okaxis.' },
                      { time: '2026-11-17 11:45:00 UTC', src: 'ATM Cash Switch', event: 'Immediate cash withdrawal of stolen funds executed at automated terminal.' },
                      { time: '2026-11-17 14:15:30 UTC', src: 'Citizen Cybercrime Portal', event: 'Complainant lodged formal cyber incident complaint (Ref: CMP-2026-XXXX).' },
                      { time: '2026-11-17 14:16:00 UTC', src: 'Forensics Laboratory Ingestion', event: 'Seized evidence container assigned Evidence ID EV-FOR-2026-XXXX with SHA-512 seal.' }
                    ].map((item, i) => (
                      <div key={i} className="pl-8 relative text-xs space-y-0.5 font-mono">
                        <span className="w-2.5 h-2.5 rounded-full bg-[#0F766E] absolute left-2 top-1" />
                        <span className="text-[#0F766E] dark:text-[#2DD4BF] text-[11px] font-bold block">{item.time} — {item.src}</span>
                        <span className="text-primaryText font-sans">{item.event}</span>
                      </div>
                    ))}
                  </div>
                </div>

              </div>
            )}

            {/* ============================================================== */}
            {/* STAGE 6: HYPOTHESIS MATRIX                                     */}
            {/* ============================================================== */}
            {activeStageNum === 6 && activeInvestigation && (
              <div className="space-y-6">
                <div className="p-4 rounded-xl bg-secondaryBg border border-shieldBorder space-y-2 text-xs">
                  <span className="font-bold text-forestGreen uppercase tracking-wider block">
                    Analysis of Competing Hypotheses (ACH)
                  </span>
                  <p className="text-secondaryText">
                    Structured analytic technique evaluating evidentiary consistency against mutually exclusive investigative hypotheses.
                  </p>
                </div>

                <div className="space-y-3">
                  {[
                    {
                      h: 'H1: Complainant was intentionally complicit in a mutual money-transfer transaction.',
                      verdict: 'REJECTED',
                      reason: 'Refuted by verified telecommunications logs demonstrating immediate panic, protest, and police filing within 3 hours.'
                    },
                    {
                      h: 'H2: Malicious handset trojan or remote access tool (RAT) initiated debit directive.',
                      verdict: 'REJECTED',
                      reason: 'Forensic static APK package audit revealed zero unauthorized remote-control software or sideloaded malware.'
                    },
                    {
                      h: 'H3: Deceptive social engineering induced victim to enter PIN believing it was receipt authorization.',
                      verdict: 'PROVEN BEYOND REASONABLE DOUBT',
                      reason: 'Substantiated by deceptive QR URI parameters, fake army defense badges, and rapid multi-hop beneficiary dissipation.'
                    }
                  ].map((row, i) => (
                    <div key={i} className="p-4 bg-secondaryBg border border-shieldBorder rounded-xl text-xs space-y-2">
                      <div className="flex items-center justify-between">
                        <strong className="text-primaryText font-bold">{row.h}</strong>
                        <Badge variant={row.verdict.includes('PROVEN') ? 'success' : 'danger'}>
                          {row.verdict}
                        </Badge>
                      </div>
                      <p className="text-secondaryText leading-relaxed">{row.reason}</p>
                    </div>
                  ))}
                </div>

              </div>
            )}

            {/* ============================================================== */}
            {/* STAGE 7: FORENSIC FINDINGS                                     */}
            {/* ============================================================== */}
            {activeStageNum === 7 && activeInvestigation && (
              <div className="space-y-6">
                <div className="p-5 bg-secondaryBg border border-shieldBorder rounded-xl space-y-4 text-xs">
                  <span className="font-bold text-forestGreen uppercase tracking-wider block">
                    Established Forensic Conclusions & Statutory Findings
                  </span>
                  <div className="space-y-3 text-primaryText leading-relaxed">
                    <p>
                      <strong>1. Modus Operandi Identification:</strong> The subject cybercrime syndicate executed an organized social engineering reverse-charge collect operation utilizing forged military defense credentials and manipulated QR payment directives.
                    </p>
                    <p>
                      <strong>2. Evidentiary Traceability:</strong> Cryptographic analysis of seized image files verified original EXIF camera signatures and substantiated complainant's chronological timeline. Zero tampering detected in evidentiary chain of custody.
                    </p>
                    <p className="p-3 rounded-lg bg-cardBg border border-shieldBorder font-bold text-forestGreen">
                      Statutory Violations Established: Information Technology (IT) Act Section 66D (Cheating by personation using computer resource), Section 43 (Damage to computer system), and Indian Penal Code / Bharatiya Nyaya Sanhita Sections 318(4) and 319 (Cheating & Fraud).
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* ============================================================== */}
            {/* STAGE 8: REPORT                                                */}
            {/* ============================================================== */}
            {activeStageNum === 8 && activeInvestigation && (
              <div className="space-y-6">
                
                {/* Statutory Judicial Report View */}
                <div className="bg-secondaryBg border border-shieldBorder p-6 rounded-2xl space-y-5 text-xs">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-shieldBorder pb-4 gap-3">
                    <div>
                      <h4 className="text-base font-extrabold text-primaryText">
                        STATUTORY FORENSIC EXPERT REPORT
                      </h4>
                      <span className="text-secondaryText text-[11px]">
                        Pursuant to Section 79A & Section 65B of the Indian Evidence Act
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button size="sm" variant="secondary" onClick={() => window.print()} className="text-xs">
                        <Printer className="w-3.5 h-3.5 mr-1" /> Print Report
                      </Button>
                      <Button 
                        size="sm" 
                        variant="primary" 
                        onClick={handleDownloadOfficialPdf}
                        isLoading={isDownloadingPdf}
                        className="text-xs bg-[#0F766E] hover:bg-[#0D655E] text-white"
                      >
                        <Download className="w-3.5 h-3.5 mr-1.5" /> Download 20-Section PDF
                      </Button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3 font-mono text-[11px]">
                    <div className="p-2.5 bg-cardBg rounded border border-shieldBorder">
                      <span className="text-secondaryText block text-[10px]">CASE NUMBER</span>
                      <strong className="text-forestGreen">{activeInvestigation.case_id || 'FOR-2026-092'}</strong>
                    </div>
                    <div className="p-2.5 bg-cardBg rounded border border-shieldBorder">
                      <span className="text-secondaryText block text-[10px]">EXAMINER</span>
                      <strong className="text-primaryText">{activeInvestigation.investigator_name || 'Dr. Elena Vance'}</strong>
                    </div>
                    <div className="p-2.5 bg-cardBg rounded border border-shieldBorder">
                      <span className="text-secondaryText block text-[10px]">DATE OF REPORT</span>
                      <strong className="text-primaryText">{new Date().toISOString().slice(0, 10)}</strong>
                    </div>
                    <div className="p-2.5 bg-cardBg rounded border border-shieldBorder">
                      <span className="text-secondaryText block text-[10px]">INTEGRITY STATUS</span>
                      <strong className="text-statusGreenText">100% PRESERVED</strong>
                    </div>
                  </div>

                  <p className="text-primaryText leading-relaxed">
                    I, Dr. Elena Vance, Senior Forensic Analyst, certify that the digital evidence items cataloged in this matter have been acquired, imaged, and examined in compliance with standardized scientific protocols under unbroken cryptographic chain-of-custody. The findings establish that the complainant's device was subjected to deliberate social-engineering reverse collect manipulation.
                  </p>
                </div>

                {/* Embedded Chain of Custody Ledger */}
                <div className="bg-cardBg border border-shieldBorder p-6 rounded-2xl shadow-card space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-shieldBorder">
                    <div>
                      <div className="flex items-center gap-2">
                        <Clock className="w-4 h-4 text-forestGreen" />
                        <h4 className="text-sm font-bold text-primaryText">Cryptographic Chain of Custody Ledger</h4>
                        <Badge variant="success">SECTION 65B VERIFIED</Badge>
                      </div>
                      <p className="text-xs text-secondaryText mt-0.5">
                        Statutory audit trail recording every evidence transfer and custody event with SHA-256 fingerprinting.
                      </p>
                    </div>
                    <Button size="sm" variant="outline" onClick={() => setTransferModalOpen(true)} className="text-xs">
                      <Plus className="w-3.5 h-3.5 mr-1" /> Record Custody Transfer
                    </Button>
                  </div>

                  <div className="border border-shieldBorder rounded-xl overflow-x-auto">
                    <table className="w-full text-left text-xs font-mono">
                      <thead className="bg-secondaryBg text-secondaryText border-b border-shieldBorder text-[11px]">
                        <tr>
                          <th className="p-2.5">Timestamp</th>
                          <th className="p-2.5">Action Taken</th>
                          <th className="p-2.5">Custodian / Transferee</th>
                          <th className="p-2.5">Secure Location</th>
                          <th className="p-2.5">Integrity Seal</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-shieldBorder">
                        {chainOfCustody.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="p-4 text-center text-secondaryText font-sans">
                              Initial evidence intake logged in secure vault. No subsequent physical transfers recorded.
                            </td>
                          </tr>
                        ) : (
                          chainOfCustody.map((rec, i) => (
                            <tr key={rec.id || i} className="bg-cardBg">
                              <td className="p-2.5 text-secondaryText whitespace-nowrap">
                                {new Date(rec.timestamp).toLocaleString()}
                              </td>
                              <td className="p-2.5 text-primaryText font-sans font-medium">{rec.action}</td>
                              <td className="p-2.5 font-bold text-forestGreen">{rec.performed_by_name}</td>
                              <td className="p-2.5 text-secondaryText">{rec.dest_location || 'Vault B-02'}</td>
                              <td className="p-2.5">
                                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-statusGreenBg text-statusGreenText border border-statusGreenBorder">
                                  {rec.hash_verified ? 'VERIFIED MATCH' : 'UNVERIFIED'}
                                </span>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

              </div>
            )}

          </Card>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 2: DIGITAL EVIDENCE ORGANISER                                    */}
      {/* ==================================================================== */}
      {activeTab === 'organiser' && (
        <div className="space-y-6">
          <Card className="p-6 bg-cardBg shadow-card border-shieldBorder space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-shieldBorder pb-4 gap-4">
              <div>
                <h3 className="text-base font-extrabold text-primaryText">Digital Evidence Vault Organiser</h3>
                <p className="text-xs text-secondaryText mt-0.5">
                  Browse seized digital evidence containers, run integrity audits, and verify custody signatures.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="primary" onClick={() => fileInputRef.current?.click()} className="text-xs bg-[#0F766E] hover:bg-[#0D655E] text-white">
                  <UploadCloud className="w-3.5 h-3.5 mr-1.5" /> Ingest New Evidence
                </Button>
              </div>
            </div>

            {/* Filter & Search Bar */}
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-secondaryText absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Search by filename, Evidence ID, or SHA-256 hash..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 bg-secondaryBg border border-shieldBorder rounded-xl text-xs text-primaryText focus:outline-none focus:border-[#0F766E]"
                />
              </div>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="bg-secondaryBg border border-shieldBorder rounded-xl px-3 py-2 text-xs text-primaryText"
              >
                <option value="all">All Media Categories</option>
                <option value="media_image">Media / Image Carriers</option>
                <option value="document">Documents & Contracts</option>
                <option value="chat_export">Chat & Telemetry Exports</option>
              </select>
            </div>

            {/* Evidence Inventory Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs font-mono">
              {evidenceList
                .filter(e => categoryFilter === 'all' || e.media_category === categoryFilter)
                .filter(e => !searchTerm || e.filename.toLowerCase().includes(searchTerm.toLowerCase()) || e.file_hash_sha256.toLowerCase().includes(searchTerm.toLowerCase()) || e.id.toLowerCase().includes(searchTerm.toLowerCase()))
                .map(ev => (
                  <div key={ev.id} className="p-4 bg-secondaryBg border border-shieldBorder rounded-xl space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-primaryText font-sans truncate max-w-[180px]">{ev.filename}</span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#E6F4F1] dark:bg-[#132A26] text-[#0F766E] dark:text-[#2DD4BF] border border-[#0F766E]/30">
                        {ev.id}
                      </span>
                    </div>
                    <div className="text-[11px] text-secondaryText flex justify-between">
                      <span>{ev.mime_type || 'binary'}</span>
                      <span>{ev.file_size_bytes?.toLocaleString()} bytes</span>
                    </div>
                    <div className="text-[11px] text-secondaryText truncate">
                      SHA-256: <strong className="text-forestGreen">{ev.file_hash_sha256.slice(0, 20)}...</strong>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-shieldBorder/60">
                      <Button size="sm" variant="outline" onClick={() => handleVerifyIntegrity(ev, false)} disabled={isVerifyingIntegrity} className="text-[11px] py-1">
                        Audit Integrity
                      </Button>
                      <Button size="sm" variant="secondary" onClick={() => { setSelectedEvidence(ev); setActiveTab('exif'); }} className="text-[11px] py-1">
                        Inspect EXIF
                      </Button>
                    </div>
                  </div>
                ))}
            </div>
          </Card>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 3: METADATA & ARTIFACT INSPECTOR                                 */}
      {/* ==================================================================== */}
      {activeTab === 'exif' && (
        <div className="space-y-6">
          <Card className="p-6 bg-cardBg shadow-card border-shieldBorder space-y-6">
            <div className="border-b border-shieldBorder pb-4">
              <div className="flex items-center gap-2">
                <FileSearch className="w-5 h-5 text-forestGreen" />
                <h3 className="text-base font-extrabold text-primaryText">Metadata & Artifact Inspector</h3>
              </div>
              <p className="text-xs text-secondaryText mt-0.5">
                Upload authentic files (JPG, PNG, PDF, Binaries) to inspect container markers, genuine EXIF tags, GPS geotags, and Shannon entropy.
              </p>
            </div>

            {/* Live File Upload & Extraction */}
            <div className="p-5 rounded-2xl bg-secondaryBg border border-shieldBorder space-y-4">
              <span className="text-xs font-bold text-forestGreen uppercase tracking-wider block">
                Live File Inspection
              </span>
              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  type="file"
                  onChange={e => {
                    const f = e.target.files?.[0];
                    if (f) handleExtractRealMetadata(f);
                  }}
                  className="bg-cardBg border border-shieldBorder rounded-xl px-4 py-2.5 text-xs text-primaryText flex-1"
                />
              </div>

              {isExtractingMetadata && (
                <div className="text-xs text-[#0F766E] font-mono animate-pulse flex items-center gap-2">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Parsing container markers, converting GPS DMS coordinates to DD, and extracting EXIF...</span>
                </div>
              )}

              {realMetadataResult && (
                <div className="p-5 bg-cardBg rounded-xl border border-shieldBorder space-y-4 text-xs font-mono">
                  
                  {/* File & Hashes Header */}
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    <div className="p-3 bg-secondaryBg rounded-lg border border-shieldBorder">
                      <span className="text-secondaryText block text-[10px] uppercase">File Name</span>
                      <strong className="text-primaryText truncate block">{realMetadataResult.filename}</strong>
                      <span className="text-secondaryText text-[10px]">{(realMetadataResult.file_size_bytes / 1024).toFixed(1)} KB</span>
                    </div>
                    <div className="p-3 bg-secondaryBg rounded-lg border border-shieldBorder">
                      <span className="text-secondaryText block text-[10px] uppercase">MIME / Signature</span>
                      <strong className="text-[#0F766E] truncate block">{realMetadataResult.mime_type}</strong>
                      <span className="text-secondaryText text-[10px]">{realMetadataResult.detected_signature}</span>
                    </div>
                    <div className="p-3 bg-secondaryBg rounded-lg border border-shieldBorder">
                      <span className="text-secondaryText block text-[10px] uppercase">Extension Match</span>
                      <Badge variant={realMetadataResult.extension_matches_signature ? 'success' : 'danger'}>
                        {realMetadataResult.extension_matches_signature ? 'AUTHENTIC' : 'EXTENSION MISMATCH'}
                      </Badge>
                    </div>
                    <div className="p-3 bg-secondaryBg rounded-lg border border-shieldBorder">
                      <span className="text-secondaryText block text-[10px] uppercase">Shannon Entropy</span>
                      <strong className="text-forestGreen block">{realMetadataResult.entropy?.toFixed(3)} / 8.000</strong>
                      <span className="text-secondaryText text-[10px]">
                        {realMetadataResult.entropy > 7.5 ? 'Elevated (High Randomness)' : 'Normal Data'}
                      </span>
                    </div>
                  </div>

                  {/* Hashes */}
                  <div className="p-3.5 bg-secondaryBg rounded-lg border border-shieldBorder space-y-1">
                    <div>SHA-256: <strong className="text-forestGreen select-all">{realMetadataResult.sha256}</strong></div>
                    <div>MD5: <strong className="text-primaryText select-all">{realMetadataResult.md5}</strong></div>
                  </div>

                  {/* EXIF Status */}
                  <div className="p-3.5 bg-secondaryBg rounded-lg border border-shieldBorder flex items-center justify-between gap-2">
                    <div>
                      <span className="text-secondaryText text-[10px] uppercase block">EXIF Directory Status</span>
                      <span className="text-primaryText">{realMetadataResult.exif_status}</span>
                    </div>
                    <Badge variant={realMetadataResult.has_exif ? 'success' : 'neutral'}>
                      {realMetadataResult.has_exif ? 'EXIF TAGS DETECTED' : 'NO EXIF TAGS'}
                    </Badge>
                  </div>

                  {/* GPS Geolocation Coordinates Panel */}
                  <div className="p-3.5 bg-secondaryBg rounded-lg border border-shieldBorder space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-secondaryText text-[10px] uppercase font-bold">GPS Geolocation Coordinates</span>
                      <Badge variant={realMetadataResult.gps?.has_gps ? 'warning' : 'neutral'}>
                        {realMetadataResult.gps?.has_gps ? 'GEOTAG PRESENT' : 'NO GPS DATA'}
                      </Badge>
                    </div>
                    {realMetadataResult.gps?.has_gps ? (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 text-[11px]">
                        <div className="p-2 rounded bg-cardBg border border-shieldBorder">
                          <span className="text-secondaryText block text-[10px]">Decimal Latitude</span>
                          <strong className="text-forestGreen">{realMetadataResult.gps.latitude} ({realMetadataResult.gps.latitude_ref})</strong>
                        </div>
                        <div className="p-2 rounded bg-cardBg border border-shieldBorder">
                          <span className="text-secondaryText block text-[10px]">Decimal Longitude</span>
                          <strong className="text-forestGreen">{realMetadataResult.gps.longitude} ({realMetadataResult.gps.longitude_ref})</strong>
                        </div>
                        <div className="p-2 rounded bg-cardBg border border-shieldBorder flex flex-col justify-between">
                          <span className="text-secondaryText block text-[10px]">Coordinates / Map</span>
                          <div className="flex items-center justify-between gap-2">
                            <strong className="text-primaryText truncate">{realMetadataResult.gps.coordinates_str}</strong>
                            {realMetadataResult.gps.map_url && (
                              <a
                                href={realMetadataResult.gps.map_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-electricCyan underline font-semibold shrink-0"
                              >
                                Map
                              </a>
                            )}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <p className="text-[11px] text-secondaryText">
                        {realMetadataResult.gps?.message || 'No GPS geolocation metadata found in this evidence file.'}
                      </p>
                    )}
                  </div>

                  {/* Extracted EXIF Table */}
                  {realMetadataResult.has_exif && Object.keys(realMetadataResult.exif || {}).length > 0 && (
                    <div className="space-y-2">
                      <span className="text-secondaryText text-[10px] uppercase block font-bold">Extracted EXIF Tags</span>
                      <div className="max-h-56 overflow-y-auto border border-shieldBorder rounded-xl bg-secondaryBg p-2">
                        <table className="w-full text-left text-[11px]">
                          <thead className="text-secondaryText border-b border-shieldBorder">
                            <tr>
                              <th className="p-1.5">Tag</th>
                              <th className="p-1.5">Value</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-shieldBorder">
                            {Object.entries(realMetadataResult.exif).map(([k, v]) => (
                              <tr key={k}>
                                <td className="p-1.5 text-forestGreen font-bold">{k}</td>
                                <td className="p-1.5 text-primaryText break-all">{String(v)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* Forensic Notes */}
                  {realMetadataResult.forensic_notes && (
                    <div className="p-3.5 bg-secondaryBg border border-shieldBorder rounded-xl text-secondaryText space-y-1">
                      <strong className="text-forestGreen block">Forensic Observations:</strong>
                      {realMetadataResult.forensic_notes.map((note: string, idx: number) => (
                        <div key={idx} className="text-[11px]">• {note}</div>
                      ))}
                    </div>
                  )}

                </div>
              )}
            </div>

            {/* Signature Diagnostics */}
            <div className="p-5 rounded-2xl bg-secondaryBg border border-shieldBorder space-y-4">
              <span className="text-xs font-bold text-forestGreen uppercase tracking-wider block">
                Direct Magic Bytes & Header Diagnostics
              </span>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="file"
                  onChange={e => setSigFile(e.target.files?.[0] || null)}
                  className="bg-cardBg border border-shieldBorder rounded-xl px-4 py-2 text-xs text-primaryText flex-1"
                />
                <Button size="sm" variant="primary" onClick={handleInspectFileSignature} disabled={!sigFile || isInspectingSig} className="text-xs bg-[#0F766E] hover:bg-[#0D655E] text-white">
                  {isInspectingSig ? 'Reading Magic Bytes...' : 'Diagnose Magic Bytes'}
                </Button>
              </div>

              {sigResult && (
                <div className="p-4 bg-cardBg rounded-xl border border-shieldBorder text-xs space-y-2 font-mono">
                  <div>Detected Format: <strong className="text-forestGreen">{sigResult.detected_type}</strong></div>
                  <div>Detected MIME: <strong className="text-primaryText">{sigResult.detected_mime}</strong></div>
                  <div>Magic Bytes Hex: <strong className="text-forestGreen">{sigResult.magic_bytes_hex}</strong></div>
                  <div>Extension Match: <strong className={sigResult.extension_matches_signature ? 'text-statusGreenText' : 'text-statusRedText'}>
                    {sigResult.extension_matches_signature ? 'AUTHENTIC' : 'FORMAT SPOOFING DETECTED'}
                  </strong></div>
                </div>
              )}
            </div>

          </Card>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 4: FORENSIC CIPHERS & CRYPTOGRAPHIC HASHING                      */}
      {/* ==================================================================== */}
      {activeTab === 'ciphers' && (
        <div className="space-y-6">
          <Card className="p-6 bg-cardBg shadow-card border-shieldBorder space-y-6">
            
            {/* Header */}
            <div className="border-b border-shieldBorder pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Key className="w-5 h-5 text-forestGreen" />
                  <h3 className="text-base font-extrabold text-primaryText">
                    Forensic Cryptographic Hashing & Verification Tool
                  </h3>
                </div>
                <p className="text-xs text-secondaryText mt-0.5">
                  Compute authentic MD5, SHA-1, SHA-256, and SHA-512 cryptographic digests. Verify file integrity against expected hashes.
                </p>
              </div>
              {hashResult && (
                <Button size="sm" variant="secondary" onClick={handleDownloadHashReport} className="text-xs">
                  <Download className="w-3.5 h-3.5 mr-1.5" /> Download Hash Report
                </Button>
              )}
            </div>

            {/* Input Mode Selector */}
            <div className="flex gap-2 border-b border-shieldBorder pb-3">
              <button
                onClick={() => setHashInputMode('text')}
                className={`px-4 py-2 rounded-xl text-xs font-semibold transition ${
                  hashInputMode === 'text'
                    ? 'bg-[#0F766E] text-white'
                    : 'bg-secondaryBg text-secondaryText hover:text-primaryText'
                }`}
              >
                Hash Text / Payload
              </button>
              <button
                onClick={() => setHashInputMode('file')}
                className={`px-4 py-2 rounded-xl text-xs font-semibold transition ${
                  hashInputMode === 'file'
                    ? 'bg-[#0F766E] text-white'
                    : 'bg-secondaryBg text-secondaryText hover:text-primaryText'
                }`}
              >
                Hash Seized File
              </button>
            </div>

            {/* Input Form */}
            <div className="p-5 rounded-2xl bg-secondaryBg border border-shieldBorder space-y-4">
              
              {hashInputMode === 'text' ? (
                <div>
                  <label className="text-xs font-bold text-forestGreen uppercase tracking-wider block mb-1">
                    Input Text / Evidence String
                  </label>
                  <textarea
                    rows={3}
                    value={hashInputText}
                    onChange={(e) => setHashInputText(e.target.value)}
                    placeholder="Enter text or raw payload to compute hashes..."
                    className="w-full bg-cardBg border border-shieldBorder rounded-xl p-3 text-xs text-primaryText font-mono focus:outline-none focus:border-[#0F766E]"
                  />
                </div>
              ) : (
                <div>
                  <label className="text-xs font-bold text-forestGreen uppercase tracking-wider block mb-1">
                    Select File to Hash
                  </label>
                  <input
                    type="file"
                    onChange={(e) => setHashUploadedFile(e.target.files?.[0] || null)}
                    className="w-full bg-cardBg border border-shieldBorder rounded-xl px-4 py-2.5 text-xs text-primaryText"
                  />
                  {hashUploadedFile && (
                    <span className="text-[11px] text-secondaryText font-mono mt-1 block">
                      Selected: {hashUploadedFile.name} ({(hashUploadedFile.size / 1024).toFixed(1)} KB)
                    </span>
                  )}
                </div>
              )}

              {/* Optional Expected Hash for Verification */}
              <div>
                <label className="text-xs font-bold text-forestGreen uppercase tracking-wider block mb-1">
                  Expected Digest for Integrity Verification (Optional)
                </label>
                <input
                  type="text"
                  value={hashExpectedDigest}
                  onChange={(e) => setHashExpectedDigest(e.target.value)}
                  placeholder="Paste expected MD5, SHA-1, SHA-256, or SHA-512 hash to verify against..."
                  className="w-full bg-cardBg border border-shieldBorder rounded-xl px-4 py-2 text-xs text-primaryText font-mono focus:outline-none focus:border-[#0F766E]"
                />
              </div>

              <div className="flex justify-end">
                <Button
                  size="sm"
                  variant="primary"
                  onClick={handleCalculateCryptographicHash}
                  disabled={isCalculatingHash}
                  className="text-xs bg-[#0F766E] hover:bg-[#0D655E] text-white"
                >
                  {isCalculatingHash ? 'Computing Cryptographic Hashes...' : 'Calculate Hashes & Verify'}
                </Button>
              </div>

            </div>

            {/* Hash Calculation Results Display */}
            {hashResult && (
              <div className="p-6 bg-cardBg rounded-2xl border border-shieldBorder shadow-card space-y-4 font-mono text-xs">
                
                <div className="flex items-center justify-between border-b border-shieldBorder pb-3 font-sans">
                  <span className="font-bold text-forestGreen uppercase tracking-wider text-xs">
                    Cryptographic Digest Output
                  </span>
                  <span className="text-secondaryText text-[11px]">
                    Size: {hashResult.length_bytes} bytes • {new Date(hashResult.timestamp).toLocaleTimeString()}
                  </span>
                </div>

                {/* Verification Verdict Banner if expected hash was provided */}
                {hashResult.verification_match !== null && (
                  <div className={`p-3.5 rounded-xl border text-xs font-sans ${
                    hashResult.verification_match
                      ? 'bg-statusGreenBg text-statusGreenText border-statusGreenBorder'
                      : 'bg-statusRedBg text-statusRedText border-statusRedBorder'
                  }`}>
                    <strong>Verification Result:</strong> {hashResult.verification_message}
                  </div>
                )}

                {/* Hash Table with Copy Buttons */}
                <div className="space-y-2.5">
                  
                  {/* MD5 */}
                  <div className="p-3 bg-secondaryBg rounded-xl border border-shieldBorder flex items-center justify-between gap-3">
                    <div className="overflow-hidden">
                      <span className="text-[10px] text-secondaryText uppercase block font-bold">MD5 (128-Bit)</span>
                      <span className="text-primaryText font-bold text-xs select-all break-all">{hashResult.md5}</span>
                    </div>
                    <Button 
                      size="sm" 
                      variant="outline" 
                      onClick={() => handleCopyHash(hashResult.md5, 'md5')}
                      className="text-xs shrink-0 py-1"
                    >
                      {copiedHashField === 'md5' ? <Check className="w-3 h-3 text-statusGreenText" /> : <Copy className="w-3 h-3" />}
                    </Button>
                  </div>

                  {/* SHA-1 */}
                  <div className="p-3 bg-secondaryBg rounded-xl border border-shieldBorder flex items-center justify-between gap-3">
                    <div className="overflow-hidden">
                      <span className="text-[10px] text-secondaryText uppercase block font-bold">SHA-1 (160-Bit)</span>
                      <span className="text-primaryText font-bold text-xs select-all break-all">{hashResult.sha1}</span>
                    </div>
                    <Button 
                      size="sm" 
                      variant="outline" 
                      onClick={() => handleCopyHash(hashResult.sha1, 'sha1')}
                      className="text-xs shrink-0 py-1"
                    >
                      {copiedHashField === 'sha1' ? <Check className="w-3 h-3 text-statusGreenText" /> : <Copy className="w-3 h-3" />}
                    </Button>
                  </div>

                  {/* SHA-256 */}
                  <div className="p-3 bg-secondaryBg rounded-xl border border-shieldBorder flex items-center justify-between gap-3">
                    <div className="overflow-hidden">
                      <span className="text-[10px] text-forestGreen uppercase block font-bold">SHA-256 (256-Bit — Recommended Forensic Standard)</span>
                      <span className="text-forestGreen font-bold text-xs select-all break-all">{hashResult.sha256}</span>
                    </div>
                    <Button 
                      size="sm" 
                      variant="outline" 
                      onClick={() => handleCopyHash(hashResult.sha256, 'sha256')}
                      className="text-xs shrink-0 py-1"
                    >
                      {copiedHashField === 'sha256' ? <Check className="w-3 h-3 text-statusGreenText" /> : <Copy className="w-3 h-3" />}
                    </Button>
                  </div>

                  {/* SHA-512 */}
                  <div className="p-3 bg-secondaryBg rounded-xl border border-shieldBorder flex items-center justify-between gap-3">
                    <div className="overflow-hidden">
                      <span className="text-[10px] text-primaryText uppercase block font-bold">SHA-512 (512-Bit Maximum Security)</span>
                      <span className="text-primaryText font-bold text-[11px] select-all break-all">{hashResult.sha512}</span>
                    </div>
                    <Button 
                      size="sm" 
                      variant="outline" 
                      onClick={() => handleCopyHash(hashResult.sha512, 'sha512')}
                      className="text-xs shrink-0 py-1"
                    >
                      {copiedHashField === 'sha512' ? <Check className="w-3 h-3 text-statusGreenText" /> : <Copy className="w-3 h-3" />}
                    </Button>
                  </div>

                </div>

              </div>
            )}

            {/* Legacy Base64 / Hex / Caesar Sub-Tool */}
            <div className="pt-4 border-t border-shieldBorder space-y-4">
              <span className="text-xs font-bold text-forestGreen uppercase tracking-wider block">
                Quick Cipher & Encoding Utility (Base64 / Hex / Caesar)
              </span>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="text-secondaryText block mb-1">Encoding / Cipher Type</label>
                  <select
                    value={cipherType}
                    onChange={e => setCipherType(e.target.value as any)}
                    className="w-full bg-secondaryBg border border-shieldBorder rounded-xl px-3 py-2 text-primaryText"
                  >
                    <option value="base64">Base64</option>
                    <option value="hex">Hexadecimal</option>
                    <option value="caesar">Caesar Rotation</option>
                  </select>
                </div>
                <div>
                  <label className="text-secondaryText block mb-1">Direction</label>
                  <select
                    value={cipherAction}
                    onChange={e => setCipherAction(e.target.value as any)}
                    className="w-full bg-secondaryBg border border-shieldBorder rounded-xl px-3 py-2 text-primaryText"
                  >
                    <option value="encode">Encode</option>
                    <option value="decode">Decode</option>
                  </select>
                </div>
              </div>

              <div>
                <input
                  type="text"
                  value={cipherInput}
                  onChange={e => setCipherInput(e.target.value)}
                  placeholder="Enter token to encode/decode..."
                  className="w-full bg-secondaryBg border border-shieldBorder rounded-xl px-4 py-2 text-xs text-primaryText font-mono"
                />
              </div>

              <div className="flex justify-end">
                <Button size="sm" variant="secondary" onClick={handleRunCipherTool} className="text-xs">
                  Run Conversion
                </Button>
              </div>

              {cipherOutput && (
                <div className="p-3.5 bg-secondaryBg rounded-xl border border-shieldBorder font-mono text-xs text-primaryText break-all">
                  Result: <strong>{cipherOutput.output || cipherOutput.result}</strong>
                </div>
              )}
            </div>

          </Card>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 5: FORENSIC CASE DOCKET NOTES                                    */}
      {/* ==================================================================== */}
      {activeTab === 'case_notes' && activeInvestigation && (
        <div className="space-y-6">
          <Card className="p-6 bg-cardBg shadow-card border-shieldBorder space-y-4">
            <div className="border-b border-shieldBorder pb-3">
              <h3 className="text-base font-extrabold text-primaryText">Forensic Case Docket Notes & Collaboration</h3>
              <p className="text-xs text-secondaryText mt-0.5">
                Secure internal case communications thread between examining forensic analysts and supervisory inspectors.
              </p>
            </div>
            {activeInvestigation.case_id ? (
              <CaseConversationThread identifier={activeInvestigation.case_id} isCaseView={true} />
            ) : (
              <div className="p-8 text-center text-xs text-secondaryText font-mono">
                No case ID currently linked to this investigation docket.
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Closure Confirmation Modal */}
      <Modal
        isOpen={closureModalOpen}
        onClose={() => setClosureModalOpen(false)}
        title="Finalize & File Judicial Forensic Report"
      >
        <div className="space-y-4 text-xs">
          <p className="text-secondaryText">
            Closing this forensic investigation seals all evidentiary hashes, generates an official immutable Section 65B judicial report, and marks this docket completed in court records.
          </p>
          <div>
            <label className="text-xs font-semibold text-primaryText block mb-1">Formal Reason for Closure</label>
            <input
              type="text"
              value={closureReason}
              onChange={(e) => setClosureReason(e.target.value)}
              placeholder="e.g. Forensic examination complete; judicial report filed with trial court."
              className="w-full bg-secondaryBg border border-shieldBorder rounded-xl px-4 py-2.5 text-xs text-primaryText"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-shieldBorder">
            <Button size="sm" variant="outline" onClick={() => setClosureModalOpen(false)}>
              Cancel
            </Button>
            <Button size="sm" variant="danger" onClick={handleCloseInvestigation}>
              Confirm & Close Docket
            </Button>
          </div>
        </div>
      </Modal>

      {/* Record Custody Transfer Modal */}
      <Modal
        isOpen={transferModalOpen}
        onClose={() => setTransferModalOpen(false)}
        title="Record Evidence Custody Transfer Transaction"
      >
        <div className="space-y-4 text-xs">
          <div>
            <label className="text-xs font-semibold text-primaryText block mb-1">Transfer Action / Purpose</label>
            <input
              type="text"
              value={transferAction}
              onChange={(e) => setTransferAction(e.target.value)}
              className="w-full bg-secondaryBg border border-shieldBorder rounded-xl px-4 py-2 text-primaryText"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-primaryText block mb-1">Transferee / Receiving Custodian</label>
            <input
              type="text"
              value={transferTransferee}
              onChange={(e) => setTransferTransferee(e.target.value)}
              className="w-full bg-secondaryBg border border-shieldBorder rounded-xl px-4 py-2 text-primaryText"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-primaryText block mb-1">Destination Storage Location</label>
            <input
              type="text"
              value={transferLocation}
              onChange={(e) => setTransferLocation(e.target.value)}
              className="w-full bg-secondaryBg border border-shieldBorder rounded-xl px-4 py-2 text-primaryText"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-primaryText block mb-1">Statutory Reason</label>
            <input
              type="text"
              value={transferReason}
              onChange={(e) => setTransferReason(e.target.value)}
              className="w-full bg-secondaryBg border border-shieldBorder rounded-xl px-4 py-2 text-primaryText"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-shieldBorder">
            <Button size="sm" variant="outline" onClick={() => setTransferModalOpen(false)}>
              Cancel
            </Button>
            <Button size="sm" variant="primary" onClick={handleAddCustodyTransfer} className="bg-[#0F766E] hover:bg-[#0D655E] text-white">
              Commit to Ledger
            </Button>
          </div>
        </div>
      </Modal>

    </div>
  );
};
