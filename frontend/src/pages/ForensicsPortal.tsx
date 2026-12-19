import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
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

import { apiRequest, errorText } from '../api/client';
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
  ForensicInvestigation,
  ForensicReportData,
  IntegrityVerificationResult,
  ForensicDatabaseAnalytics
} from '../types';
import { useLabel, dateLocale, currentLang } from '../i18n';

const NO_DATA = 'No data recorded';

type PlanItem = NonNullable<ForensicInvestigation['stage_2_plan']['checklist']>[number];

// A to-do list to start from. Nothing here is done until the examiner says so.
const SUGGESTED_PLAN: PlanItem[] = [
  { id: 't1', task: 'Acquire the original files', status: 'pending' },
  { id: 't2', task: 'Verify the SHA-256 of every stored file', status: 'pending' },
  { id: 't3', task: 'Read the EXIF metadata, camera model and GPS coordinates', status: 'pending' },
  { id: 't4', task: 'Screen the files for hidden payloads', status: 'pending' },
  { id: 't5', task: 'Put the events from all sources in order', status: 'pending' },
  { id: 't6', task: 'Write the forensic report', status: 'pending' }
];

const screeningLabel = (anomaly?: boolean) =>
  anomaly == null ? NO_DATA : anomaly ? 'ANOMALY DETECTED' : 'NO ANOMALY FOUND';

const recordedList = (items: string[] | undefined, noData: string) => items?.length ? (
  <ul className="list-disc list-inside space-y-1 text-secondaryText">
    {items.map(item => <li key={item}>{item}</li>)}
  </ul>
) : <p className="text-secondaryText">{noData}</p>;

export const ForensicsPortal: React.FC = () => {
  const label = useLabel();
  const noData = label(NO_DATA);
  const { t } = useTranslation();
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
  const [reportData, setReportData] = useState<ForensicReportData | null>(null);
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
  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [transferAction, setTransferAction] = useState('Custody transfer');
  const [transferTransferee, setTransferTransferee] = useState('');
  const [transferLocation, setTransferLocation] = useState('');
  const [transferReason, setTransferReason] = useState('');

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

  // Stages 5 to 8 show the saved records. The server hashes every stored file again for this.
  const investigationId = activeInvestigation?.id;
  const fetchReportData = async () => {
    if (!investigationId) return;
    try {
      setReportData(await apiRequest<ForensicReportData>(`/forensics/investigations/${investigationId}/report-data`));
    } catch (err) {
      setReportData(null);
      console.error('Failed to load the report records:', err);
    }
  };
  useEffect(() => {
    if (activeStageNum >= 5) fetchReportData();
  }, [investigationId, activeStageNum]);

  const caseEvidence = evidenceList.filter(e => e.case_id === activeInvestigation?.case_id);
  const openTransferModal = () => {
    if (!caseEvidence.some(e => e.id === selectedEvidence?.id)) setSelectedEvidence(caseEvidence[0]);
    setTransferModalOpen(true);
  };
  const findings = Object.entries(reportData?.findings || {}).filter(([, value]) => Array.isArray(value) ? value.length : value);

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
    const targetCaseId = activeInvestigation?.case_id || uploadCaseId || (casesList[0]?.id || 'active');
    setIsUploadingEvidence(true);
    try {
      const formData = new FormData();
      formData.append('case_id', targetCaseId);
      formData.append('notes', 'Uploaded through the forensics portal');
      formData.append('file', file);
      const res = await apiRequest<any>('/forensics/evidence/upload', {
        method: 'POST',
        body: formData
      });
      alert(t('forensics.evidenceArtifactSuccessfullyIngestedAssignedEvidence', { filename: res.filename, id: res.id, file_hash_sha256: res.file_hash_sha256?.slice(0, 24) }));
      await fetchEvidenceItems();
      await fetchActiveInvestigation();
      fetchDatabaseAnalytics();
    } catch (err: any) {
      alert(t('forensics.evidenceUploadFailed', { message: err.message }));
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
      stageData = { evidence_ids: caseEvidence.map(e => e.id) };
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
      alert(t('forensics.failedToSaveStage', { message: err.message }));
    } finally {
      setIsSavingStage(false);
    }
  };

  // Close Investigation Handler
  const handleCloseInvestigation = async () => {
    if (!activeInvestigation) return;
    try {
      const formData = new FormData();
      formData.append('closure_reason', closureReason.trim());
      const updated = await apiRequest<ForensicInvestigation>(
        `/forensics/investigations/${activeInvestigation.id}/close`,
        {
          method: 'POST',
          body: formData
        }
      );
      setActiveInvestigation(updated);
      setClosureModalOpen(false);
      alert(t('forensics.forensicInvestigationClosed'));
      fetchDatabaseAnalytics();
    } catch (err: any) {
      alert(t('forensics.failedToCloseInvestigation', { message: err.message }));
    }
  };

  // Integrity Verification Handler
  const handleVerifyIntegrity = async (evidence: EvidenceItem) => {
    setIsVerifyingIntegrity(true);
    setIntegrityResult(null);
    try {
      const res = await apiRequest<IntegrityVerificationResult>('/forensics/evidence/verify-integrity', {
        method: 'POST',
        body: JSON.stringify({ evidence_id: evidence.id })
      });
      setIntegrityResult(res);
      fetchDatabaseAnalytics();
    } catch (err: any) {
      alert(t('forensics.integrityVerificationFailed', { message: err.message }));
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
          transferee_name: transferTransferee,
          dest_location: transferLocation || undefined,
          reason: transferReason
        })
      });
      setTransferModalOpen(false);
      fetchReportData();
      fetchDatabaseAnalytics();
      alert(t('forensics.chainOfCustodyLedgerUpdatedWith'));
    } catch (err: any) {
      alert(t('forensics.failedToRecordCustodyTransfer', { message: err.message }));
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
      alert(t('forensics.metadataExtractionFailed', { message: err.message }));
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
      alert(t('forensics.inspectionFailed', { message: err.message }));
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
          alert(t('forensics.pleaseEnterTextToComputeCryptographic'));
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
          alert(t('forensics.pleaseSelectAFileToCompute'));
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
      alert(t('forensics.hashCalculationFailed', { message: err.message }));
    } finally {
      setIsCalculatingHash(false);
    }
  };

  // Download Hash Report
  const handleDownloadHashReport = () => {
    if (!hashResult) return;
    const lines = [
      t('forensics.threatshieldAiDigitalForensicsHashReport'),
      t('forensics.generated', { toISOString: hashResult.timestamp || new Date().toISOString() }),
      t('forensics.inputSource', { source_identifier: hashResult.source_identifier }),
      t('forensics.inputType', { input_type: hashResult.input_type.toUpperCase() }),
      t('forensics.filePayloadSizeBytes', { length_bytes: hashResult.length_bytes }),
      `========================================================================`,
      t('forensics.md5Digest', { md5: hashResult.md5 }),
      t('forensics.sha1Digest', { sha1: hashResult.sha1 }),
      t('forensics.sha256Digest', { sha256: hashResult.sha256 }),
      t('forensics.sha512Digest', { sha512: hashResult.sha512 }),
      `========================================================================`,
      t('forensics.verificationRequest', { expected_hash: hashResult.expected_hash ? t('forensics.yes') : t('common.none2') }),
      ...(hashResult.expected_hash ? [
        t('forensics.expectedDigest', { expected_hash: hashResult.expected_hash }),
        t('forensics.matchStatus', { verification_match: hashResult.verification_match ? t('forensics.matchVerified') : t('forensics.mismatchDetected') }),
        t('forensics.matchedAlgorithm', { matched_algorithm: hashResult.matched_algorithm || 'N/A' }),
        t('forensics.verificationVerdict', { verification_message: hashResult.verification_message || 'N/A' })
      ] : []),
      `========================================================================`,
      t('forensics.createdBy', { name: user?.full_name || noData })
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
      alert(t('forensics.cipherExecutionFailed', { message: err.message }));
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
          ...(token ? { 'Accept-Language': currentLang(), Authorization: `Bearer ${token}` } : {})
        }
      });
      if (!res.ok) {
        if (res.status === 401) {
          throw new Error(t('forensics.authenticationRequiredOrSessionExpiredPlease'));
        }
        if (res.status === 403) {
          throw new Error(t('forensics.accessDeniedYouDoNotHave'));
        }
        const errJson = await res.json().catch(() => null);
        throw new Error(errorText(errJson?.detail, t('forensics.failedToDownloadPdfReportHttp', { status: res.status })));
      }
      const blob = await res.blob();
      let downloadFilename = `DF_Forensic_Report_${activeInvestigation.case_number || activeInvestigation.id.slice(0, 8)}.pdf`;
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
      alert(t('forensics.pdfDownloadFailed', { message: err.message }));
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
      complaint_reference_id: ref.reference_id,
      title: `${ref.incident_type}: ${ref.victim_name}`,
      complainant: ref.victim_name,
      contact: ref.contact_phone || ref.contact_email || '',
      reporting_source: t('forensics.citizenPortal', { reference_id: ref.reference_id }),
      allegation: ref.description,
      reported_loss: ref.financial_loss_amount ? `₹${ref.financial_loss_amount.toLocaleString()}` : '',
      incident_date: ref.incident_date || '',
      priority: 'high'
    };
    setActiveInvestigation({
      ...activeInvestigation,
      title: `[FORENSICS] ${ref.incident_type}: ${ref.victim_name}`,
      allegation: ref.description,
      stage_1_intake: updatedIntake
    });
    alert(t('forensics.referralHasBeenPopulatedIntoCase', { reference_id: ref.reference_id, victim_name: ref.victim_name }));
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
                {t('common.digitalForensics')}
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-brand font-extrabold text-forestGreen tracking-tight">
              {t('common.digitalForensicsLaboratory')}
            </h1>
            <p className="text-xs text-secondaryText mt-0.5">
              {t('forensics.evidenceIntakeMetadataAndGpsInspection')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {dbAnalytics && (
            <span className="text-[11px] font-mono text-secondaryText hidden md:inline-block">
              {t('forensics.vault')}{' '}<strong className="text-primaryText">{t('forensics.items', { total_evidence_vault_items: dbAnalytics.total_evidence_vault_items })}</strong> ({dbAnalytics.vault_storage_formatted})
            </span>
          )}
          <Button 
            variant="outline" 
            size="sm" 
            onClick={() => { fetchActiveInvestigation(); fetchEvidenceItems(); fetchDatabaseAnalytics(); fetchCitizenReferrals(); }}
            className="text-xs"
          >
            <RefreshCw className="w-3.5 h-3.5 mr-1" />{' '}{t('common.refreshVault')}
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
          {t('forensics.8StageForensicWorkbench')}
          {activeInvestigation && (
            <span className="ml-1 text-[10px] px-1.5 py-0.2 rounded bg-white/20 text-white font-mono">
              {t('forensics.stage8', { activeStageNum })}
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
          {t('forensics.digitalEvidenceOrganiser', { count: evidenceList.length })}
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
          {t('forensics.metadataArtifactInspector')}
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
          {t('forensics.forensicCiphersHashing')}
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
          {t('forensics.caseNotesSupervisorInstructions')}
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
                  {t('forensics.forensicCase')}
                </span>
                {activeInvestigation?.is_closed ? (
                  <Badge variant="success">{t('common.closed')}</Badge>
                ) : (
                  <Badge variant="warning">{t('forensics.underActiveForensicExamination')}</Badge>
                )}
                <Badge variant="danger">{t('forensics.priority', { priority: label(activeInvestigation?.priority) || t('forensics.notRecorded') })}</Badge>
              </div>
              <h2 className="text-lg font-extrabold text-forestGreen mt-1.5">
                {activeInvestigation?.title || noData}
              </h2>
              <div className="text-xs text-secondaryText mt-1 flex items-center gap-4 flex-wrap">
                <span>{t('forensics.case')}{' '}<strong className="text-primaryText font-mono">{activeInvestigation?.case_number || noData}</strong></span>
                <span>{t('common.leadExaminer')}{' '}<strong className="text-primaryText">{activeInvestigation?.investigator_name || noData}</strong></span>
                <span>{t('forensics.type')}{' '}<strong className="text-primaryText">{label(activeInvestigation?.case_type) || noData}</strong></span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {activeInvestigation?.is_closed ? (
                <Badge variant="success" className="px-3 py-1">{t('forensics.caseClosed')}</Badge>
              ) : (
                <Button variant="danger" size="sm" onClick={() => setClosureModalOpen(true)} className="text-xs">
                  <CheckCircle className="w-3.5 h-3.5 mr-1" />{' '}{t('forensics.closeInvestigation')}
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
                      <span className="text-[10px] font-mono font-bold text-secondaryText">{t('forensics.stage', { stageNum })}</span>
                      {isCompleted ? (
                        <Check className="w-3 h-3 text-statusGreenText" />
                      ) : isCurrent ? (
                        <span className="w-2 h-2 rounded-full bg-[#0F766E] animate-ping" />
                      ) : null}
                    </div>
                    <div className="text-xs font-semibold mt-1 truncate">
                      {label(name).replace(/^\d+\. /, '')}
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
                  {t('forensics.stageOf8', { activeStageNum })}
                </span>
                <h3 className="text-base font-extrabold text-primaryText mt-0.5">
                  {label(STAGE_NAMES[activeStageNum - 1])}
                </h3>
              </div>
              <div className="flex items-center gap-2">
                {stageSaveSuccess && (
                  <span className="text-xs text-statusGreenText flex items-center gap-1 font-medium font-mono">
                    <Check className="w-3.5 h-3.5" />{' '}{t('forensics.stageProgressPersisted')}
                  </span>
                )}
                <Button 
                  variant="outline" 
                  size="sm" 
                  onClick={() => handleSaveStage(false)}
                  disabled={isSavingStage}
                  className="text-xs"
                >
                  {isSavingStage ? t('forensics.saving') : t('forensics.saveDraft')}
                </Button>
                <Button 
                  variant="primary" 
                  size="sm" 
                  onClick={() => handleSaveStage(true)}
                  disabled={isSavingStage}
                  className="text-xs bg-[#0F766E] hover:bg-[#0D655E] text-white"
                >
                  {t('forensics.saveAdvance')}{' '}<ArrowRight className="w-3.5 h-3.5 ml-1" />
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
                        {t('forensics.incomingCitizenComplaintReferralsQueue', { count: citizenReferrals.length })}
                      </h4>
                    </div>
                    <Button 
                      size="sm" 
                      variant="secondary" 
                      onClick={fetchCitizenReferrals} 
                      disabled={isLoadingReferrals}
                      className="text-xs py-1"
                    >
                      <RefreshCw className={`w-3 h-3 mr-1 ${isLoadingReferrals ? 'animate-spin' : ''}`} />{' '}{t('forensics.refreshReferrals')}
                    </Button>
                  </div>
                  <p className="text-xs text-secondaryText">
                    {t('forensics.complaintsClassifiedByAutomatedSocTriage')}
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
                              <span className="font-semibold text-primaryText">{label(ref.incident_type)}</span>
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
                            {t('forensics.intakeIntoDocket')}
                          </Button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="p-4 text-center text-xs text-secondaryText font-mono bg-cardBg rounded-lg border border-shieldBorder">
                      {t('forensics.noPendingCitizenReferralsInThe')}
                    </div>
                  )}
                </div>

                {/* Case Registration Dossier Form */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div>
                    <label className="text-xs font-semibold text-primaryText block mb-1">{t('forensics.investigationCaseNumberDocketId')}</label>
                    <input
                      type="text"
                      value={activeInvestigation.case_number || noData}
                      readOnly
                      className="w-full bg-secondaryBg/60 border border-shieldBorder rounded-xl px-3 py-2 text-secondaryText font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-primaryText block mb-1">{t('common.caseTitle')}</label>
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
                    <label className="text-xs font-semibold text-primaryText block mb-1">{t('forensics.complainantVictimName')}</label>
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
                    <label className="text-xs font-semibold text-primaryText block mb-1">{t('forensics.reportingSource')}</label>
                    <input
                      type="text"
                      value={activeInvestigation.stage_1_intake?.reporting_source || ''}
                      onChange={e => setActiveInvestigation({
                        ...activeInvestigation,
                        stage_1_intake: { ...activeInvestigation.stage_1_intake, reporting_source: e.target.value }
                      })}
                      className="w-full bg-secondaryBg border border-shieldBorder rounded-xl px-3 py-2 text-primaryText"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-primaryText block mb-1">{t('common.assignedInvestigator')}</label>
                    <input
                      type="text"
                      value={activeInvestigation.investigator_name || noData}
                      readOnly
                      className="w-full bg-secondaryBg/60 border border-shieldBorder rounded-xl px-3 py-2 text-secondaryText"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-primaryText block mb-1">{t('forensics.investigationPriority')}</label>
                    <select
                      value={activeInvestigation.priority || 'high'}
                      onChange={e => setActiveInvestigation({
                        ...activeInvestigation,
                        priority: e.target.value,
                        stage_1_intake: { ...activeInvestigation.stage_1_intake, priority: e.target.value }
                      })}
                      className="w-full bg-secondaryBg border border-shieldBorder rounded-xl px-3 py-2 text-primaryText"
                    >
                      <option value="critical">{t('forensics.criticalPriority')}</option>
                      <option value="high">{t('forensics.highPriority')}</option>
                      <option value="medium">{t('forensics.mediumPriority')}</option>
                      <option value="low">{t('forensics.lowPriority')}</option>
                    </select>
                  </div>
                  <div className="md:col-span-2">
                    <label className="text-xs font-semibold text-primaryText block mb-1">{t('forensics.incidentAllegationNarrative')}</label>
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
                    {t('forensics.examinationPlan')}
                  </span>
                  <p className="text-secondaryText">
                    {activeInvestigation.stage_2_plan?.checklist ? t('forensics.updateEachTaskAsYouWork') : t('forensics.thisIsASuggestedListChange')}
                  </p>
                </div>

                {/* Interactive Objectives Checklist */}
                <div className="space-y-3">
                  <span className="text-xs font-bold text-forestGreen uppercase tracking-wider block">
                    {t('forensics.investigationPlanObjectivesActionItems')}
                  </span>
                  <div className="space-y-2">
                    {(activeInvestigation.stage_2_plan?.checklist || SUGGESTED_PLAN).map((item: any, i: number) => (
                      <div key={item.id || i} className="p-3.5 bg-secondaryBg border border-shieldBorder rounded-xl flex items-center justify-between gap-3 text-xs">
                        <div className="flex-1">
                          <span className="font-bold text-primaryText block">{label(item.task)}</span>
                          {item.reason && <span className="text-[11px] text-secondaryText mt-0.5 block">{item.reason}</span>}
                        </div>
                        <select
                          value={item.status}
                          onChange={e => {
                            const updated = (activeInvestigation.stage_2_plan?.checklist || SUGGESTED_PLAN).map((row, n) =>
                              n === i ? { ...row, status: e.target.value as PlanItem['status'] } : row);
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
                          <option value="pending">{t('common.pending')}</option>
                          <option value="in_progress">{t('common.inProgress')}</option>
                          <option value="completed">{t('common.completed')}</option>
                          <option value="na">N/A</option>
                        </select>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Evidence Requirements & Investigative Questions */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="p-4 rounded-xl bg-secondaryBg border border-shieldBorder space-y-2">
                    <span className="font-bold text-forestGreen uppercase tracking-wider block">{t('forensics.evidentiaryRequirements')}</span>
                    {recordedList(activeInvestigation.stage_2_plan?.evidence_requirements, noData)}
                  </div>

                  <div className="p-4 rounded-xl bg-secondaryBg border border-shieldBorder space-y-2">
                    <span className="font-bold text-forestGreen uppercase tracking-wider block">{t('forensics.investigativeQuestions')}</span>
                    {recordedList(activeInvestigation.stage_2_plan?.key_questions, noData)}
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
                      {t('forensics.clickToUploadSeizedDigitalEvidence')}
                    </span>
                    <span className="text-xs text-secondaryText block mt-1">
                      {t('forensics.supportedFormatsJpgPngPdfDocx')}
                    </span>
                  </div>
                </div>

                {isUploadingEvidence && (
                  <div className="p-3.5 rounded-xl bg-[#E6F4F1] dark:bg-[#132A26] border border-[#0F766E]/30 text-xs text-[#0F766E] flex items-center gap-2 justify-center font-mono">
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>{t('forensics.storingTheFileAndCalculatingIts')}</span>
                  </div>
                )}

                {/* Evidence Inventory Table */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-forestGreen uppercase tracking-wider block">
                      {t('forensics.seizedEvidenceInventoryItems', { count: evidenceList.length })}
                    </span>
                    <Button size="sm" variant="outline" onClick={fetchEvidenceItems} className="text-xs py-1">
                      <RefreshCw className="w-3 h-3 mr-1" />{' '}{t('common.refresh')}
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
                          <span>{t('forensics.mime', { mime_type: ev.mime_type || 'application/octet-stream' })}</span>
                          <span>{t('forensics.sizeBytes', { file_size_bytes: ev.file_size_bytes?.toLocaleString() })}</span>
                        </div>
                        <div className="space-y-1 pt-1 border-t border-shieldBorder/60">
                          <div className="text-[11px] text-secondaryText truncate">
                            {t('common.sha256')}{' '}<strong className="text-forestGreen">{ev.file_hash_sha256}</strong>
                          </div>
                          <div className="text-[11px] text-secondaryText truncate">
                            {t('forensics.sha512')}{' '}<strong className="text-primaryText">{ev.file_hash_sha512 ? `${ev.file_hash_sha512.slice(0, 24)}...` : t('forensics.computedOnDemand')}</strong>
                          </div>
                        </div>
                        <div className="flex items-center justify-between pt-2 border-t border-shieldBorder/60">
                          <Button size="sm" variant="outline" onClick={() => handleVerifyIntegrity(ev)} disabled={isVerifyingIntegrity} className="text-[11px] py-1">
                            {t('forensics.verifyDigest')}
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
                      {integrityResult.comparison_filename}: <strong>{integrityResult.is_match ? t('common.matched') : t('forensics.failed')}</strong>. {integrityResult.explanation}.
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
                    {t('forensics.selectDigitalArtifactForStaticMetadata')}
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
                          {t('forensics.cameraCaptureDeviceProfile')}
                        </span>
                        <div className="space-y-1.5">
                          <div className="flex justify-between border-b border-shieldBorder/60 pb-1">
                            <span className="text-secondaryText">{t('common.cameraMake')}</span>
                            <span className="font-bold text-primaryText">{selectedEvidence.metadata?.exif?.Make || selectedEvidence.metadata?.camera_info?.make || noData}</span>
                          </div>
                          <div className="flex justify-between border-b border-shieldBorder/60 pb-1">
                            <span className="text-secondaryText">{t('common.cameraModel')}</span>
                            <span className="font-bold text-primaryText">{selectedEvidence.metadata?.exif?.Model || selectedEvidence.metadata?.camera_info?.model || 'N/A'}</span>
                          </div>
                          <div className="flex justify-between border-b border-shieldBorder/60 pb-1">
                            <span className="text-secondaryText">{t('forensics.captureTimestamp')}</span>
                            <span className="font-bold text-primaryText">{selectedEvidence.metadata?.exif?.DateTimeOriginal || selectedEvidence.metadata?.exif?.DateTime || t('forensics.notEmbedded')}</span>
                          </div>
                          <div className="flex justify-between border-b border-shieldBorder/60 pb-1">
                            <span className="text-secondaryText">{t('forensics.dimensions')}</span>
                            <span className="text-primaryText">
                              {selectedEvidence.metadata?.image_details?.dimensions 
                                ? `${selectedEvidence.metadata.image_details.dimensions[0]} x ${selectedEvidence.metadata.image_details.dimensions[1]} px` 
                                : noData}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-secondaryText">{t('forensics.softwareEditor')}</span>
                            <span className="text-primaryText">{selectedEvidence.metadata?.exif?.Software || t('forensics.noneRecorded')}</span>
                          </div>
                        </div>
                      </div>

                      {/* GPS Geolocation Panel */}
                      <div className="p-4 rounded-xl bg-secondaryBg border border-shieldBorder space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-forestGreen uppercase tracking-wider block font-sans">
                            {t('forensics.gpsGeolocationCoordinates')}
                          </span>
                          <MapPin className="w-4 h-4 text-forestGreen" />
                        </div>
                        
                        {selectedEvidence.metadata?.gps?.latitude != null && selectedEvidence.metadata?.gps?.longitude != null ? (
                          <div className="space-y-2">
                            <div className="p-3 bg-cardBg rounded-lg border border-shieldBorder space-y-1">
                              <div className="flex justify-between">
                                <span className="text-secondaryText">{t('forensics.latitude')}</span>
                                <strong className="text-forestGreen">{selectedEvidence.metadata.gps.latitude.toFixed(6)}°</strong>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-secondaryText">{t('forensics.longitude')}</span>
                                <strong className="text-forestGreen">{selectedEvidence.metadata.gps.longitude.toFixed(6)}°</strong>
                              </div>
                              {selectedEvidence.metadata.gps.altitude != null && (
                                <div className="flex justify-between">
                                  <span className="text-secondaryText">{t('forensics.altitude')}</span>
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
                                {t('forensics.viewLocationOnOpenstreetmap')}{' '}<ExternalLink className="w-3 h-3" />
                              </a>
                            </div>
                          </div>
                        ) : (
                          <div className="p-4 rounded-lg bg-cardBg border border-shieldBorder text-center space-y-1">
                            <span className="text-secondaryText text-xs block">
                              {t('forensics.noGpsGeolocationMetadataFoundIn')}
                            </span>
                            <span className="text-[10px] text-secondaryText/75 block">
                              {t('forensics.cameraDidNotEmbedGpsCoordinates')}
                            </span>
                          </div>
                        )}
                      </div>

                    </div>

                    {/* Document & File Signature Properties */}
                    <div className="p-4 rounded-xl bg-secondaryBg border border-shieldBorder space-y-3 text-xs font-mono">
                      <span className="font-bold text-forestGreen uppercase tracking-wider block font-sans">
                        {t('forensics.containerVerificationShannonEntropy')}
                      </span>
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                        <div className="p-3 bg-cardBg rounded border border-shieldBorder">
                          <span className="text-secondaryText block text-[10px]">{t('forensics.shannonEntropy')}</span>
                          <strong className="text-primaryText text-sm">{selectedEvidence.entropy_score != null ? `${selectedEvidence.entropy_score.toFixed(3)} / 8.000` : noData}</strong>
                        </div>
                        <div className="p-3 bg-cardBg rounded border border-shieldBorder">
                          <span className="text-secondaryText block text-[10px]">{t('forensics.fileTypeMatchesExtension')}</span>
                          <strong className="text-primaryText text-sm">
                            {selectedEvidence.metadata?.signature ? (selectedEvidence.metadata.signature.extension_matches_signature ? t('forensics.yes') : t('forensics.no')) : noData}
                          </strong>
                        </div>
                        <div className="p-3 bg-cardBg rounded border border-shieldBorder">
                          <span className="text-secondaryText block text-[10px]">{t('forensics.stegoScreening')}</span>
                          <strong className="text-primaryText text-sm">
                            {label(screeningLabel(selectedEvidence.stego_analysis?.is_suspicious))}
                          </strong>
                        </div>
                        <div className="p-3 bg-cardBg rounded border border-shieldBorder">
                          <span className="text-secondaryText block text-[10px]">{t('forensics.deepfakeScreening')}</span>
                          <strong className="text-primaryText text-sm">
                            {label(screeningLabel(selectedEvidence.deepfake_analysis?.anomaly_detected))}
                          </strong>
                        </div>
                      </div>
                    </div>

                  </div>
                ) : (
                  <div className="p-8 text-center text-xs text-secondaryText font-mono bg-secondaryBg rounded-xl border border-shieldBorder">
                    {t('forensics.noEvidenceArtifactSelectedIngestEvidence')}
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
                    {t('forensics.crossSourceChronologicalEventCorrelation')}
                  </span>
                  <p className="text-secondaryText">
                    {t('forensics.eventsSavedForThisInvestigationAnd')}
                  </p>
                </div>

                <div className="p-5 rounded-xl bg-secondaryBg border border-shieldBorder space-y-4">
                  {reportData?.timeline.length ? (
                    <div className="space-y-3 relative before:absolute before:left-3 before:top-2 before:bottom-2 before:w-0.5 before:bg-[#0F766E]/40">
                      {reportData.timeline.map((item, i) => (
                        <div key={i} className="pl-8 relative text-xs space-y-0.5 font-mono">
                          <span className="w-2.5 h-2.5 rounded-full bg-[#0F766E] absolute left-2 top-1" />
                          <span className="text-[#0F766E] dark:text-[#2DD4BF] text-[11px] font-bold block">
                            {item.time || item.timestamp || noData} — {label(item.source) || noData}
                          </span>
                          <span className="text-primaryText font-sans">{label(item.event) || noData}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-secondaryText">{noData}</p>
                  )}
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
                    {t('forensics.analysisOfCompetingHypothesesAch')}
                  </span>
                  <p className="text-secondaryText">
                    {t('forensics.hypothesesSavedForThisInvestigationWith')}
                  </p>
                </div>

                <div className="space-y-3">
                  {reportData?.hypotheses.length ? reportData.hypotheses.map((row, i) => (
                    <div key={i} className="p-4 bg-secondaryBg border border-shieldBorder rounded-xl text-xs space-y-2">
                      <div className="flex items-center justify-between gap-3">
                        <strong className="text-primaryText font-bold">{row.hypothesis || row.statement || noData}</strong>
                        <Badge variant="outline">{label(row.verdict) || noData}</Badge>
                      </div>
                      <p className="text-secondaryText leading-relaxed">{row.reasoning || noData}</p>
                    </div>
                  )) : (
                    <p className="text-xs text-secondaryText">{noData}</p>
                  )}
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
                    {t('forensics.recordedFindings')}
                  </span>
                  {findings.length ? (
                    <dl className="space-y-3 text-primaryText leading-relaxed">
                      {findings.map(([name, value]) => (
                        <div key={name}>
                          <dt className="font-bold capitalize">{label(name)}</dt>
                          {(Array.isArray(value) ? value : [value]).map((line, i) => (
                            <dd key={i}>{typeof line === 'object' ? JSON.stringify(line) : String(line)}</dd>
                          ))}
                        </div>
                      ))}
                    </dl>
                  ) : (
                    <p className="text-secondaryText">{noData}</p>
                  )}
                </div>
              </div>
            )}

            {/* ============================================================== */}
            {/* STAGE 8: REPORT                                                */}
            {/* ============================================================== */}
            {activeStageNum === 8 && activeInvestigation && (
              <div className="space-y-6">
                
                {/* Report view */}
                <div className="bg-secondaryBg border border-shieldBorder p-6 rounded-2xl space-y-5 text-xs">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-shieldBorder pb-4 gap-3">
                    <div>
                      <h4 className="text-base font-extrabold text-primaryText">
                        {t('forensics.digitalForensicExaminationReport')}
                      </h4>
                      <span className="text-secondaryText text-[11px]">
                        {reportData ? t('forensics.onlyRecordedDataIsShown', { report_id: reportData.report_id }) : t('forensics.loadingTheRecords')}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button size="sm" variant="secondary" onClick={() => window.print()} className="text-xs">
                        <Printer className="w-3.5 h-3.5 mr-1" />{' '}{t('forensics.printReport')}
                      </Button>
                      <Button 
                        size="sm" 
                        variant="primary" 
                        onClick={handleDownloadOfficialPdf}
                        isLoading={isDownloadingPdf}
                        className="text-xs bg-[#0F766E] hover:bg-[#0D655E] text-white"
                      >
                        <Download className="w-3.5 h-3.5 mr-1.5" />{' '}{t('common.downloadPdf')}
                      </Button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3 font-mono text-[11px]">
                    <div className="p-2.5 bg-cardBg rounded border border-shieldBorder">
                      <span className="text-secondaryText block text-[10px]">{t('forensics.caseNumber')}</span>
                      <strong className="text-forestGreen">{reportData?.case_number || noData}</strong>
                    </div>
                    <div className="p-2.5 bg-cardBg rounded border border-shieldBorder">
                      <span className="text-secondaryText block text-[10px]">{t('forensics.assignedInvestigator')}</span>
                      <strong className="text-primaryText">{activeInvestigation.investigator_name || noData}</strong>
                    </div>
                    <div className="p-2.5 bg-cardBg rounded border border-shieldBorder">
                      <span className="text-secondaryText block text-[10px]">{t('forensics.dateOfReport')}</span>
                      <strong className="text-primaryText">{reportData?.generated_at.slice(0, 10) || noData}</strong>
                    </div>
                    <div className="p-2.5 bg-cardBg rounded border border-shieldBorder">
                      <span className="text-secondaryText block text-[10px]">{t('forensics.hashCheckOfStoredFiles')}</span>
                      <strong className={reportData?.integrity.failed ? 'text-statusRedText' : 'text-primaryText'}>
                        {reportData?.integrity.total ? t('forensics.ofMatched', { matched: reportData.integrity.matched, total: reportData.integrity.total }) : noData}
                      </strong>
                    </div>
                  </div>

                  <div className="space-y-1 text-primaryText">
                    {reportData?.evidence.length ? reportData.evidence.map(ev => (
                      <p key={ev.id}>
                        <strong>{ev.filename}</strong>:{' '}
                        <span className={ev.integrity.passed ? 'text-statusGreenText' : 'text-statusRedText'}>
                          {ev.integrity.passed ? t('common.matched') : t('forensics.failed')}. {ev.integrity.detail}
                        </span>
                      </p>
                    )) : (
                      <p className="text-secondaryText">{t('forensics.evidenceNone', { noData })}</p>
                    )}
                  </div>
                </div>

                {/* Embedded Chain of Custody Ledger */}
                <div className="bg-cardBg border border-shieldBorder p-6 rounded-2xl shadow-card space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-shieldBorder">
                    <div>
                      <div className="flex items-center gap-2">
                        <Clock className="w-4 h-4 text-forestGreen" />
                        <h4 className="text-sm font-bold text-primaryText">{t('common.chainOfCustody')}</h4>
                      </div>
                      <p className="text-xs text-secondaryText mt-0.5">
                        {t('forensics.recordedCustodyEventsForTheEvidence')}
                      </p>
                    </div>
                    <Button size="sm" variant="outline" onClick={openTransferModal} disabled={!caseEvidence.length} className="text-xs">
                      <Plus className="w-3.5 h-3.5 mr-1" />{' '}{t('forensics.recordCustodyTransfer')}
                    </Button>
                  </div>

                  <div className="border border-shieldBorder rounded-xl overflow-x-auto">
                    <table className="w-full text-left text-xs font-mono">
                      <thead className="bg-secondaryBg text-secondaryText border-b border-shieldBorder text-[11px]">
                        <tr>
                          <th className="p-2.5">{t('forensics.timestamp')}</th>
                          <th className="p-2.5">{t('common.evidence')}</th>
                          <th className="p-2.5">{t('forensics.actionTaken')}</th>
                          <th className="p-2.5">{t('forensics.recordedByTransferee')}</th>
                          <th className="p-2.5">{t('forensics.location')}</th>
                          <th className="p-2.5">{t('forensics.hashCheck')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-shieldBorder">
                        {!reportData?.chain_of_custody.length ? (
                          <tr>
                            <td colSpan={6} className="p-4 text-center text-secondaryText font-sans">{noData}</td>
                          </tr>
                        ) : (
                          reportData.chain_of_custody.map((rec, i) => (
                            <tr key={rec.id || i} className="bg-cardBg">
                              <td className="p-2.5 text-secondaryText whitespace-nowrap">
                                {new Date(rec.timestamp).toLocaleString(dateLocale())}
                              </td>
                              <td className="p-2.5 text-primaryText font-sans">{rec.filename}</td>
                              <td className="p-2.5 text-primaryText font-sans font-medium">{label(rec.action)}</td>
                              <td className="p-2.5 font-bold text-forestGreen">
                                {rec.performed_by_name}{rec.transferee_name ? ` → ${rec.transferee_name}` : ''}
                              </td>
                              <td className="p-2.5 text-secondaryText">{rec.dest_location || noData}</td>
                              <td className="p-2.5">
                                <span className={`px-2 py-0.5 rounded text-[10px] font-bold border whitespace-nowrap ${
                                  rec.integrity_check === 'matched' ? 'bg-statusGreenBg text-statusGreenText border-statusGreenBorder'
                                    : rec.integrity_check === 'failed' ? 'bg-statusRedBg text-statusRedText border-statusRedBorder'
                                    : 'bg-secondaryBg text-secondaryText border-shieldBorder'
                                }`}>
                                  {rec.integrity_check === 'matched' ? t('common.matched') : rec.integrity_check === 'failed' ? t('forensics.failed') : t('common.notChecked')}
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
                <h3 className="text-base font-extrabold text-primaryText">{t('forensics.digitalEvidenceVaultOrganiser')}</h3>
                <p className="text-xs text-secondaryText mt-0.5">
                  {t('forensics.browseSeizedDigitalEvidenceContainersRun')}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="primary" onClick={() => fileInputRef.current?.click()} className="text-xs bg-[#0F766E] hover:bg-[#0D655E] text-white">
                  <UploadCloud className="w-3.5 h-3.5 mr-1.5" />{' '}{t('forensics.ingestNewEvidence')}
                </Button>
              </div>
            </div>

            {/* Filter & Search Bar */}
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-secondaryText absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder={t('forensics.searchByFilenameEvidenceIdOr')}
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
                <option value="all">{t('forensics.allMediaCategories')}</option>
                <option value="media_image">{t('forensics.mediaImageCarriers')}</option>
                <option value="document">{t('forensics.documentsContracts')}</option>
                <option value="chat_export">{t('forensics.chatTelemetryExports')}</option>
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
                      <span>{t('forensics.bytes', { file_size_bytes: ev.file_size_bytes?.toLocaleString() })}</span>
                    </div>
                    <div className="text-[11px] text-secondaryText truncate">
                      {t('common.sha256')}{' '}<strong className="text-forestGreen">{ev.file_hash_sha256.slice(0, 20)}...</strong>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-shieldBorder/60">
                      <Button size="sm" variant="outline" onClick={() => handleVerifyIntegrity(ev)} disabled={isVerifyingIntegrity} className="text-[11px] py-1">
                        {t('forensics.auditIntegrity')}
                      </Button>
                      <Button size="sm" variant="secondary" onClick={() => { setSelectedEvidence(ev); setActiveTab('exif'); }} className="text-[11px] py-1">
                        {t('forensics.inspectExif')}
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
                <h3 className="text-base font-extrabold text-primaryText">{t('forensics.metadataArtifactInspector')}</h3>
              </div>
              <p className="text-xs text-secondaryText mt-0.5">
                {t('forensics.uploadAuthenticFilesJpgPngPdf')}
              </p>
            </div>

            {/* Live File Upload & Extraction */}
            <div className="p-5 rounded-2xl bg-secondaryBg border border-shieldBorder space-y-4">
              <span className="text-xs font-bold text-forestGreen uppercase tracking-wider block">
                {t('forensics.liveFileInspection')}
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
                  <span>{t('forensics.parsingContainerMarkersConvertingGpsDms')}</span>
                </div>
              )}

              {realMetadataResult && (
                <div className="p-5 bg-cardBg rounded-xl border border-shieldBorder space-y-4 text-xs font-mono">
                  
                  {/* File & Hashes Header */}
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    <div className="p-3 bg-secondaryBg rounded-lg border border-shieldBorder">
                      <span className="text-secondaryText block text-[10px] uppercase">{t('forensics.fileName')}</span>
                      <strong className="text-primaryText truncate block">{realMetadataResult.filename}</strong>
                      <span className="text-secondaryText text-[10px]">{t('forensics.kb', { file_size_bytes: (realMetadataResult.file_size_bytes / 1024).toFixed(1) })}</span>
                    </div>
                    <div className="p-3 bg-secondaryBg rounded-lg border border-shieldBorder">
                      <span className="text-secondaryText block text-[10px] uppercase">{t('forensics.mimeSignature')}</span>
                      <strong className="text-[#0F766E] truncate block">{realMetadataResult.mime_type}</strong>
                      <span className="text-secondaryText text-[10px]">{label(realMetadataResult.detected_signature)}</span>
                    </div>
                    <div className="p-3 bg-secondaryBg rounded-lg border border-shieldBorder">
                      <span className="text-secondaryText block text-[10px] uppercase">{t('forensics.extensionMatch')}</span>
                      <Badge variant={realMetadataResult.extension_matches_signature ? 'success' : 'danger'}>
                        {realMetadataResult.extension_matches_signature ? t('forensics.authentic') : t('forensics.extensionMismatch')}
                      </Badge>
                    </div>
                    <div className="p-3 bg-secondaryBg rounded-lg border border-shieldBorder">
                      <span className="text-secondaryText block text-[10px] uppercase">{t('forensics.shannonEntropy')}</span>
                      <strong className="text-forestGreen block">{realMetadataResult.entropy?.toFixed(3)} / 8.000</strong>
                      <span className="text-secondaryText text-[10px]">
                        {realMetadataResult.entropy > 7.5 ? t('forensics.elevatedHighRandomness') : t('forensics.normalData')}
                      </span>
                    </div>
                  </div>

                  {/* Hashes */}
                  <div className="p-3.5 bg-secondaryBg rounded-lg border border-shieldBorder space-y-1">
                    <div>{t('common.sha256')}{' '}<strong className="text-forestGreen select-all">{realMetadataResult.sha256}</strong></div>
                    <div>{t('forensics.md5')}{' '}<strong className="text-primaryText select-all">{realMetadataResult.md5}</strong></div>
                  </div>

                  {/* EXIF Status */}
                  <div className="p-3.5 bg-secondaryBg rounded-lg border border-shieldBorder flex items-center justify-between gap-2">
                    <div>
                      <span className="text-secondaryText text-[10px] uppercase block">{t('forensics.exifDirectoryStatus')}</span>
                      <span className="text-primaryText">{label(realMetadataResult.exif_status)}</span>
                    </div>
                    <Badge variant={realMetadataResult.has_exif ? 'success' : 'neutral'}>
                      {realMetadataResult.has_exif ? t('forensics.exifTagsDetected') : t('forensics.noExifTags')}
                    </Badge>
                  </div>

                  {/* GPS Geolocation Coordinates Panel */}
                  <div className="p-3.5 bg-secondaryBg rounded-lg border border-shieldBorder space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-secondaryText text-[10px] uppercase font-bold">{t('forensics.gpsGeolocationCoordinates')}</span>
                      <Badge variant={realMetadataResult.gps?.has_gps ? 'warning' : 'neutral'}>
                        {realMetadataResult.gps?.has_gps ? t('forensics.geotagPresent') : t('forensics.noGpsData')}
                      </Badge>
                    </div>
                    {realMetadataResult.gps?.has_gps ? (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 text-[11px]">
                        <div className="p-2 rounded bg-cardBg border border-shieldBorder">
                          <span className="text-secondaryText block text-[10px]">{t('forensics.decimalLatitude')}</span>
                          <strong className="text-forestGreen">{realMetadataResult.gps.latitude} ({realMetadataResult.gps.latitude_ref})</strong>
                        </div>
                        <div className="p-2 rounded bg-cardBg border border-shieldBorder">
                          <span className="text-secondaryText block text-[10px]">{t('forensics.decimalLongitude')}</span>
                          <strong className="text-forestGreen">{realMetadataResult.gps.longitude} ({realMetadataResult.gps.longitude_ref})</strong>
                        </div>
                        <div className="p-2 rounded bg-cardBg border border-shieldBorder flex flex-col justify-between">
                          <span className="text-secondaryText block text-[10px]">{t('forensics.coordinatesMap')}</span>
                          <div className="flex items-center justify-between gap-2">
                            <strong className="text-primaryText truncate">{realMetadataResult.gps.coordinates_str}</strong>
                            {realMetadataResult.gps.map_url && (
                              <a
                                href={realMetadataResult.gps.map_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-electricCyan underline font-semibold shrink-0"
                              >
                                {t('forensics.map')}
                              </a>
                            )}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <p className="text-[11px] text-secondaryText">
                        {realMetadataResult.gps?.message || t('forensics.noGpsGeolocationMetadataFoundIn')}
                      </p>
                    )}
                  </div>

                  {/* Extracted EXIF Table */}
                  {realMetadataResult.has_exif && Object.keys(realMetadataResult.exif || {}).length > 0 && (
                    <div className="space-y-2">
                      <span className="text-secondaryText text-[10px] uppercase block font-bold">{t('forensics.extractedExifTags')}</span>
                      <div className="max-h-56 overflow-y-auto border border-shieldBorder rounded-xl bg-secondaryBg p-2">
                        <table className="w-full text-left text-[11px]">
                          <thead className="text-secondaryText border-b border-shieldBorder">
                            <tr>
                              <th className="p-1.5">{t('forensics.tag')}</th>
                              <th className="p-1.5">{t('forensics.value')}</th>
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
                      <strong className="text-forestGreen block">{t('forensics.forensicObservations')}</strong>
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
                {t('forensics.directMagicBytesHeaderDiagnostics')}
              </span>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="file"
                  onChange={e => setSigFile(e.target.files?.[0] || null)}
                  className="bg-cardBg border border-shieldBorder rounded-xl px-4 py-2 text-xs text-primaryText flex-1"
                />
                <Button size="sm" variant="primary" onClick={handleInspectFileSignature} disabled={!sigFile || isInspectingSig} className="text-xs bg-[#0F766E] hover:bg-[#0D655E] text-white">
                  {isInspectingSig ? t('forensics.readingMagicBytes') : t('forensics.diagnoseMagicBytes')}
                </Button>
              </div>

              {sigResult && (
                <div className="p-4 bg-cardBg rounded-xl border border-shieldBorder text-xs space-y-2 font-mono">
                  <div>{t('forensics.detectedFormat')}{' '}<strong className="text-forestGreen">{sigResult.detected_type}</strong></div>
                  <div>{t('forensics.detectedMime')}{' '}<strong className="text-primaryText">{sigResult.detected_mime}</strong></div>
                  <div>{t('forensics.magicBytesHex')}{' '}<strong className="text-forestGreen">{sigResult.magic_bytes_hex}</strong></div>
                  <div>{t('forensics.extensionMatch2')}{' '}<strong className={sigResult.extension_matches_signature ? 'text-statusGreenText' : 'text-statusRedText'}>
                    {sigResult.extension_matches_signature ? t('forensics.authentic') : t('forensics.formatSpoofingDetected')}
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
                    {t('forensics.forensicCryptographicHashingVerificationTool')}
                  </h3>
                </div>
                <p className="text-xs text-secondaryText mt-0.5">
                  {t('forensics.computeAuthenticMd5Sha1Sha')}
                </p>
              </div>
              {hashResult && (
                <Button size="sm" variant="secondary" onClick={handleDownloadHashReport} className="text-xs">
                  <Download className="w-3.5 h-3.5 mr-1.5" />{' '}{t('forensics.downloadHashReport')}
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
                {t('forensics.hashTextPayload')}
              </button>
              <button
                onClick={() => setHashInputMode('file')}
                className={`px-4 py-2 rounded-xl text-xs font-semibold transition ${
                  hashInputMode === 'file'
                    ? 'bg-[#0F766E] text-white'
                    : 'bg-secondaryBg text-secondaryText hover:text-primaryText'
                }`}
              >
                {t('forensics.hashSeizedFile')}
              </button>
            </div>

            {/* Input Form */}
            <div className="p-5 rounded-2xl bg-secondaryBg border border-shieldBorder space-y-4">
              
              {hashInputMode === 'text' ? (
                <div>
                  <label className="text-xs font-bold text-forestGreen uppercase tracking-wider block mb-1">
                    {t('forensics.inputTextEvidenceString')}
                  </label>
                  <textarea
                    rows={3}
                    value={hashInputText}
                    onChange={(e) => setHashInputText(e.target.value)}
                    placeholder={t('forensics.enterTextOrRawPayloadTo')}
                    className="w-full bg-cardBg border border-shieldBorder rounded-xl p-3 text-xs text-primaryText font-mono focus:outline-none focus:border-[#0F766E]"
                  />
                </div>
              ) : (
                <div>
                  <label className="text-xs font-bold text-forestGreen uppercase tracking-wider block mb-1">
                    {t('forensics.selectFileToHash')}
                  </label>
                  <input
                    type="file"
                    onChange={(e) => setHashUploadedFile(e.target.files?.[0] || null)}
                    className="w-full bg-cardBg border border-shieldBorder rounded-xl px-4 py-2.5 text-xs text-primaryText"
                  />
                  {hashUploadedFile && (
                    <span className="text-[11px] text-secondaryText font-mono mt-1 block">
                      {t('forensics.selectedKb', { name: hashUploadedFile.name, size: (hashUploadedFile.size / 1024).toFixed(1) })}
                    </span>
                  )}
                </div>
              )}

              {/* Optional Expected Hash for Verification */}
              <div>
                <label className="text-xs font-bold text-forestGreen uppercase tracking-wider block mb-1">
                  {t('forensics.expectedDigestForIntegrityVerificationOptional')}
                </label>
                <input
                  type="text"
                  value={hashExpectedDigest}
                  onChange={(e) => setHashExpectedDigest(e.target.value)}
                  placeholder={t('forensics.pasteExpectedMd5Sha1Sha')}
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
                  {isCalculatingHash ? t('forensics.computingCryptographicHashes') : t('forensics.calculateHashesVerify')}
                </Button>
              </div>

            </div>

            {/* Hash Calculation Results Display */}
            {hashResult && (
              <div className="p-6 bg-cardBg rounded-2xl border border-shieldBorder shadow-card space-y-4 font-mono text-xs">
                
                <div className="flex items-center justify-between border-b border-shieldBorder pb-3 font-sans">
                  <span className="font-bold text-forestGreen uppercase tracking-wider text-xs">
                    {t('forensics.cryptographicDigestOutput')}
                  </span>
                  <span className="text-secondaryText text-[11px]">
                    {t('forensics.sizeBytes2', { length_bytes: hashResult.length_bytes, toLocaleTimeString: new Date(hashResult.timestamp).toLocaleTimeString(dateLocale()) })}
                  </span>
                </div>

                {/* Verification Verdict Banner if expected hash was provided */}
                {hashResult.verification_match !== null && (
                  <div className={`p-3.5 rounded-xl border text-xs font-sans ${
                    hashResult.verification_match
                      ? 'bg-statusGreenBg text-statusGreenText border-statusGreenBorder'
                      : 'bg-statusRedBg text-statusRedText border-statusRedBorder'
                  }`}>
                    <strong>{t('forensics.verificationResult')}</strong> {hashResult.verification_message}
                  </div>
                )}

                {/* Hash Table with Copy Buttons */}
                <div className="space-y-2.5">
                  
                  {/* MD5 */}
                  <div className="p-3 bg-secondaryBg rounded-xl border border-shieldBorder flex items-center justify-between gap-3">
                    <div className="overflow-hidden">
                      <span className="text-[10px] text-secondaryText uppercase block font-bold">{t('forensics.md5128Bit')}</span>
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
                      <span className="text-[10px] text-secondaryText uppercase block font-bold">{t('forensics.sha1160Bit')}</span>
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
                      <span className="text-[10px] text-forestGreen uppercase block font-bold">{t('forensics.sha256256BitRecommendedForensic')}</span>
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
                      <span className="text-[10px] text-primaryText uppercase block font-bold">{t('forensics.sha512512BitMaximumSecurity')}</span>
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
                {t('forensics.quickCipherEncodingUtilityBase64Hex')}
              </span>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="text-secondaryText block mb-1">{t('forensics.encodingCipherType')}</label>
                  <select
                    value={cipherType}
                    onChange={e => setCipherType(e.target.value as any)}
                    className="w-full bg-secondaryBg border border-shieldBorder rounded-xl px-3 py-2 text-primaryText"
                  >
                    <option value="base64">{t('forensics.base64')}</option>
                    <option value="hex">{t('forensics.hexadecimal')}</option>
                    <option value="caesar">{t('forensics.caesarRotation')}</option>
                  </select>
                </div>
                <div>
                  <label className="text-secondaryText block mb-1">{t('forensics.direction')}</label>
                  <select
                    value={cipherAction}
                    onChange={e => setCipherAction(e.target.value as any)}
                    className="w-full bg-secondaryBg border border-shieldBorder rounded-xl px-3 py-2 text-primaryText"
                  >
                    <option value="encode">{t('forensics.encode')}</option>
                    <option value="decode">{t('forensics.decode')}</option>
                  </select>
                </div>
              </div>

              <div>
                <input
                  type="text"
                  value={cipherInput}
                  onChange={e => setCipherInput(e.target.value)}
                  placeholder={t('forensics.enterTokenToEncodeDecode')}
                  className="w-full bg-secondaryBg border border-shieldBorder rounded-xl px-4 py-2 text-xs text-primaryText font-mono"
                />
              </div>

              <div className="flex justify-end">
                <Button size="sm" variant="secondary" onClick={handleRunCipherTool} className="text-xs">
                  {t('forensics.runConversion')}
                </Button>
              </div>

              {cipherOutput && (
                <div className="p-3.5 bg-secondaryBg rounded-xl border border-shieldBorder font-mono text-xs text-primaryText break-all">
                  {t('forensics.result')}{' '}<strong>{cipherOutput.output || cipherOutput.result}</strong>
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
              <h3 className="text-base font-extrabold text-primaryText">{t('forensics.forensicCaseDocketNotesCollaboration')}</h3>
              <p className="text-xs text-secondaryText mt-0.5">
                {t('forensics.secureInternalCaseCommunicationsThreadBetween')}
              </p>
            </div>
            {activeInvestigation.case_id ? (
              <CaseConversationThread identifier={activeInvestigation.case_id} isCaseView={true} />
            ) : (
              <div className="p-8 text-center text-xs text-secondaryText font-mono">
                {t('forensics.noCaseIdCurrentlyLinkedTo')}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Closure Confirmation Modal */}
      <Modal
        isOpen={closureModalOpen}
        onClose={() => setClosureModalOpen(false)}
        title={t('forensics.closeInvestigation')}
      >
        <div className="space-y-4 text-xs">
          <p className="text-secondaryText">
            {t('forensics.thisMarksTheInvestigationAsClosed')}
          </p>
          <div>
            <label className="text-xs font-semibold text-primaryText block mb-1">{t('forensics.formalReasonForClosure')}</label>
            <input
              type="text"
              value={closureReason}
              onChange={(e) => setClosureReason(e.target.value)}
              placeholder={t('forensics.eGExaminationComplete')}
              className="w-full bg-secondaryBg border border-shieldBorder rounded-xl px-4 py-2.5 text-xs text-primaryText"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-shieldBorder">
            <Button size="sm" variant="outline" onClick={() => setClosureModalOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button size="sm" variant="danger" onClick={handleCloseInvestigation} disabled={!closureReason.trim()}>
              {t('forensics.confirmCloseDocket')}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Record Custody Transfer Modal */}
      <Modal
        isOpen={transferModalOpen}
        onClose={() => setTransferModalOpen(false)}
        title={t('forensics.recordEvidenceCustodyTransferTransaction')}
      >
        <div className="space-y-4 text-xs">
          <div>
            <label className="text-xs font-semibold text-primaryText block mb-1">{t('common.evidence')}</label>
            <select
              value={selectedEvidence?.id || ''}
              onChange={(e) => setSelectedEvidence(evidenceList.find(ev => ev.id === e.target.value) || null)}
              className="w-full bg-secondaryBg border border-shieldBorder rounded-xl px-4 py-2 text-primaryText"
            >
              {caseEvidence.map(ev => <option key={ev.id} value={ev.id}>{ev.filename}</option>)}
            </select>
          </div>
          <div>
            <label className="text-xs font-semibold text-primaryText block mb-1">{t('forensics.transferActionPurpose')}</label>
            <input
              type="text"
              value={transferAction}
              onChange={(e) => setTransferAction(e.target.value)}
              className="w-full bg-secondaryBg border border-shieldBorder rounded-xl px-4 py-2 text-primaryText"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-primaryText block mb-1">{t('forensics.transfereeReceivingCustodian')}</label>
            <input
              type="text"
              value={transferTransferee}
              onChange={(e) => setTransferTransferee(e.target.value)}
              className="w-full bg-secondaryBg border border-shieldBorder rounded-xl px-4 py-2 text-primaryText"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-primaryText block mb-1">{t('forensics.destinationStorageLocation')}</label>
            <input
              type="text"
              value={transferLocation}
              onChange={(e) => setTransferLocation(e.target.value)}
              className="w-full bg-secondaryBg border border-shieldBorder rounded-xl px-4 py-2 text-primaryText"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-primaryText block mb-1">{t('forensics.reason')}</label>
            <input
              type="text"
              value={transferReason}
              onChange={(e) => setTransferReason(e.target.value)}
              className="w-full bg-secondaryBg border border-shieldBorder rounded-xl px-4 py-2 text-primaryText"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-shieldBorder">
            <Button size="sm" variant="outline" onClick={() => setTransferModalOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button size="sm" variant="primary" onClick={handleAddCustodyTransfer} disabled={!transferTransferee.trim() || !transferAction.trim()} className="bg-[#0F766E] hover:bg-[#0D655E] text-white">
              {t('forensics.commitToLedger')}
            </Button>
          </div>
        </div>
      </Modal>

    </div>
  );
};
