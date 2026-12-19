import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Rich } from '../components/ui/Rich';
import { currentLang, dateLocale, useLabel, useLanguageChange } from '../i18n';
import { Link, useSearchParams } from 'react-router-dom';
import { 
  ShieldCheck, 
  AlertTriangle, 
  PhoneCall, 
  CreditCard, 
  ArrowRight, 
  Bell,
  Sparkles, 
  FolderHeart, 
  Lock, 
  Key, 
  Globe, 
  Eye, 
  EyeOff, 
  Award, 
  CheckCircle, 
  AlertOctagon, 
  Check, 
  Zap, 
  Shield,
  Mic,
  Image as ImageIcon,
  RefreshCw,
  FileText,
  Search,
  ShieldAlert,
  Send,
  Clock,
  User,
  Microscope
} from 'lucide-react';

import { apiRequest } from '../api/client';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { FilePicker } from '../components/ui/FilePicker';
import { Button } from '../components/ui/Button';
import { BrandLogo } from '../components/ui/BrandLogo';
import { CaseConversationThread } from '../components/cases/CaseConversationThread';
import { AwarenessQuiz } from '../components/safety/AwarenessQuiz';
import { ScamAlerts } from '../components/safety/ScamAlerts';
import { ThreatScanner } from '../components/safety/ThreatScanner';
import { LiveScamRoom } from '../components/safety/LiveScamRoom';
import type { ComplaintPrefill } from '../components/safety/scamRoom';
import { ScamResult, UPISafetyResult, Case, URLCheckResult } from '../types';
import { useAuth } from '../context/AuthContext';

export const PublicSafetyPortal: React.FC = () => {
  const { t } = useTranslation();
  const label = useLabel();
  const { user, isAuthenticated } = useAuth();
  const [activeTab, setActiveTab] = useState<'threat_scanner' | 'scam_alerts' | 'scam_checker' | 'password_strength' | 'url_detector' | 'upi_shield' | 'deepfake_screen' | 'audio_screen' | 'game' | 'deepfake_guide' | 'my_cases' | 'file_complaint' | 'track_complaint'>('scam_checker');

  // The notification bell links to /safety?tab=alerts
  const [searchParams, setSearchParams] = useSearchParams();
  useEffect(() => {
    const tab = searchParams.get('tab');
    if (tab === 'alerts' || tab === 'scanner') {
      setActiveTab(tab === 'alerts' ? 'scam_alerts' : 'threat_scanner');
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  // Citizen Authentication & Complaints State
  const [citizenComplaints, setCitizenComplaints] = useState<any[]>([]);
  const [isLoadingComplaints, setIsLoadingComplaints] = useState(false);

  // Scam Checker State
  const [messageText, setMessageText] = useState('');
  const [saveToCases, setSaveToCases] = useState(true);
  const [isScanning, setIsScanning] = useState(false);
  const [scanResult, setScanResult] = useState<ScamResult | null>(null);

  // Password Strength Analyser State (100% Client-Side)
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [passwordMetrics, setPasswordMetrics] = useState<any>(null);

  // Fake Website / URL Detector State
  const [urlInput, setUrlInput] = useState('http://sbi-kyc-verify-portal.xyz/pan-update.php');
  const [isCheckingURL, setIsCheckingURL] = useState(false);
  const [urlResult, setUrlResult] = useState<URLCheckResult | null>(null);

  // Real Deepfake Image Screening State
  const [deepfakeFile, setDeepfakeFile] = useState<File | null>(null);
  const [deepfakeResult, setDeepfakeResult] = useState<any>(null);
  const [isScreeningDeepfake, setIsScreeningDeepfake] = useState(false);

  // Real Synthetic Audio / Voice Cloning Screening State
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [audioResult, setAudioResult] = useState<any>(null);
  const [isScreeningAudio, setIsScreeningAudio] = useState(false);

  // UPI Fraud Shield State
  const [upiStage, setUpiStage] = useState<'before' | 'during' | 'after'>('before');
  const [transactionDirection, setTransactionDirection] = useState<'receiving' | 'sending'>('receiving');
  const [vpaMessage, setVpaMessage] = useState('');
  const [isKnownContact, setIsKnownContact] = useState(false);
  const [upiResult, setUpiResult] = useState<UPISafetyResult | null>(null);
  const [isAnalyzingUPI, setIsAnalyzingUPI] = useState(false);

  // Citizen Saved Cases
  const [myCases, setMyCases] = useState<Case[]>([]);

  useEffect(() => {
    // Initialize default password evaluation
    evaluatePassword('');
  }, []);

  useEffect(() => {
    if (isAuthenticated) {
      fetchCitizenComplaints();
      if (user?.role === 'citizen') fetchMyCases();
    }
  }, [isAuthenticated, user]);

  useEffect(() => {
    if (user) {
      if (!victimName && user.full_name) setVictimName(user.full_name);
      if (!contactPhone && user.mobile_number) setContactPhone(user.mobile_number);
      if (!contactEmail && user.email) setContactEmail(user.email);
    }
  }, [user]);

  const fetchCitizenComplaints = async () => {
    setIsLoadingComplaints(true);
    try {
      const data = await apiRequest<{ complaints: any[] }>('/complaints');
      const list = data.complaints || [];
      setCitizenComplaints(list);
      if (list.length > 0 && !trackedComplaint) {
        setTrackQuery(list[0].reference_id);
        handleTrackComplaint(list[0].reference_id);
      }
    } catch (err) {
      console.error('Failed to load citizen complaints:', err);
    } finally {
      setIsLoadingComplaints(false);
    }
  };

  const fetchMyCases = async () => {
    try {
      const casesData = await apiRequest<Case[]>('/safety/my-cases');
      setMyCases(casesData);
    } catch {
      // Unauthenticated citizen
    }
  };

  // Citizen Complaint Filing State
  const [complaintType, setComplaintType] = useState('Job / Recruitment Fraud');
  const [victimName, setVictimName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [suspectPhone, setSuspectPhone] = useState('');
  const [suspectVpa, setSuspectVpa] = useState('');
  const [suspectUrl, setSuspectUrl] = useState('');
  const [financialLoss, setFinancialLoss] = useState<number>(0);
  const [complaintDescription, setComplaintDescription] = useState('');
  const [incidentDate, setIncidentDate] = useState('2026-10-24');
  const [discoveryDate, setDiscoveryDate] = useState('2026-10-24');
  const [paymentMode, setPaymentMode] = useState('UPI');
  const [transactionId, setTransactionId] = useState('');
  const [bankName, setBankName] = useState('');
  const [consentDeclaration, setConsentDeclaration] = useState(true);
  const [isSubmittingComplaint, setIsSubmittingComplaint] = useState(false);
  const [submittedComplaint, setSubmittedComplaint] = useState<any>(null);

  // Citizen Complaint Tracking State
  const [trackQuery, setTrackQuery] = useState('');
  const [isTracking, setIsTracking] = useState(false);
  const [trackedComplaint, setTrackedComplaint] = useState<any>(null);
  const [trackError, setTrackError] = useState<string | null>(null);

  // Supplementary Evidence Upload State
  const [supplementaryFile, setSupplementaryFile] = useState<File | null>(null);
  const [evidenceDescription, setEvidenceDescription] = useState('');
  const [isUploadingEvidence, setIsUploadingEvidence] = useState(false);
  const [evidenceUploadSuccess, setEvidenceUploadSuccess] = useState<string | null>(null);

  const handleSubmitComplaint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!victimName.trim() || !complaintDescription.trim()) {
      alert(t('safety.pleaseFillInYourNameAnd'));
      return;
    }
    if (!consentDeclaration) {
      alert(t('safety.mandatoryConsentDeclarationMustBeAccepted'));
      return;
    }
    setIsSubmittingComplaint(true);
    setSubmittedComplaint(null);
    try {
      const res = await apiRequest<any>('/complaints', {
        method: 'POST',
        body: JSON.stringify({
          incident_type: complaintType,
          victim_name: victimName,
          contact_email: contactEmail || undefined,
          contact_phone: contactPhone || undefined,
          suspect_phone: suspectPhone || undefined,
          suspect_vpa: suspectVpa || undefined,
          suspect_url: suspectUrl || undefined,
          financial_loss_amount: Number(financialLoss) || 0,
          description: complaintDescription,
          incident_date: incidentDate || undefined,
          discovery_date: discoveryDate || undefined,
          payment_mode: paymentMode || undefined,
          transaction_id: transactionId || undefined,
          bank_name: bankName || undefined,
          consent_declaration: consentDeclaration
        })
      });
      setSubmittedComplaint(res);
      setTrackQuery(res.reference_id);
      await fetchCitizenComplaints();
      handleTrackComplaint(res.reference_id);
    } catch (err: any) {
      alert(err.message || t('safety.failedToSubmitComplaint'));
    } finally {
      setIsSubmittingComplaint(false);
    }
  };

  const handleTrackComplaint = async (queryRef?: string) => {
    const ref = queryRef || trackQuery;
    if (!ref.trim()) return;
    setIsTracking(true);
    setTrackError(null);
    try {
      setTrackedComplaint(await apiRequest<any>(`/complaints/${encodeURIComponent(ref.trim())}/tracking`));
    } catch (err: any) {
      setTrackError(err.message || t('safety.complaintNotFoundVerifyYourReference'));
      setTrackedComplaint(null);
    } finally {
      setIsTracking(false);
    }
  };

  const handleSupplementaryEvidenceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trackedComplaint || !supplementaryFile) return;
    setIsUploadingEvidence(true);
    setEvidenceUploadSuccess(null);
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('threatshield_token');
      const formData = new FormData();
      formData.append('file', supplementaryFile);
      formData.append('description', evidenceDescription.trim() || 'Citizen supplementary submission');

      const res = await fetch(`/api/complaints/${encodeURIComponent(trackedComplaint.reference_id)}/evidence`, {
        method: 'POST',
        headers: { 'Accept-Language': currentLang(), ...(token ? { 'Accept-Language': currentLang(), Authorization: `Bearer ${token}` } : {}) },
        body: formData
      });

      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(typeof body?.detail === 'string' ? body.detail : t('safety.failedToAttachEvidence'));
      }

      setEvidenceUploadSuccess(t('safety.supplementaryEvidenceUploadedAndSha256'));
      setSupplementaryFile(null);
      setEvidenceDescription('');
      // Refresh tracking
      await handleTrackComplaint(trackedComplaint.reference_id);
    } catch (err: any) {
      alert(err.message || t('safety.evidenceUploadFailed'));
    } finally {
      setIsUploadingEvidence(false);
    }
  };

  const loadJobScamDemoComplaint = () => {
    setComplaintType('Job / Recruitment Fraud');
    setVictimName('Rahul Verma');
    setContactEmail('rahul.verma@example.com');
    setContactPhone('+91 98765 43210');
    setSuspectPhone('+91 98765 01234');
    setSuspectVpa('quickrefunder99@okaxis');
    setSuspectUrl('https://apex-careers-portal.xyz/offer-letter');
    setFinancialLoss(25000);
    setIncidentDate('2026-10-24');
    setDiscoveryDate('2026-10-24');
    setPaymentMode('UPI');
    setTransactionId('UPI/2026/982133814');
    setBankName('State Bank of India');
    setConsentDeclaration(true);
    setComplaintDescription(
      'Offered remote data entry job at Apex Global. Asked to pay ₹25,000 security deposit via UPI to quickrefunder99@okaxis before receiving company laptop. Received fake offer letter. Scammer went silent afterward.'
    );
  };

  const loadForensicsDemoComplaint = () => {
    setComplaintType('Suspicious Digital Evidence and Image Manipulation Investigation');
    setVictimName('Ananya Sen');
    setContactEmail('ananya.sen@example.com');
    setContactPhone('+91 98110 54321');
    setSuspectPhone('+91 98220 98765');
    setSuspectVpa('digitalmule99@okaxis');
    setSuspectUrl('https://secure-vault-share.xyz/tampered-evidence.png');
    setFinancialLoss(50000);
    setIncidentDate('2026-11-15');
    setDiscoveryDate('2026-11-16');
    setPaymentMode('UPI');
    setTransactionId('UPI/2026/782199042');
    setBankName('HDFC Bank');
    setConsentDeclaration(true);
    setComplaintDescription(
      'Suspect provided altered digital image evidence and manipulated payment slip screenshots with stripped EXIF and forged transaction stamps. Complainant was coerced into sending ₹50,000 based on fraudulent visual proof. Requires forensic device examination, image manipulation analysis, metadata extraction, and GPS geotag verification by Digital Forensics Laboratory.'
    );
  };

  // ----------------------------------------------------
  // Password Strength Analyser (100% In-Browser)
  // ----------------------------------------------------
  const evaluatePassword = (pass: string) => {
    setPasswordInput(pass);
    if (!pass) {
      setPasswordMetrics(null);
      return;
    }

    const length = pass.length;
    const hasLower = /[a-z]/.test(pass);
    const hasUpper = /[A-Z]/.test(pass);
    const hasNumber = /[0-9]/.test(pass);
    const hasSymbol = /[^a-zA-Z0-9]/.test(pass);

    let charsetSize = 0;
    if (hasLower) charsetSize += 26;
    if (hasUpper) charsetSize += 26;
    if (hasNumber) charsetSize += 10;
    if (hasSymbol) charsetSize += 33;

    // Shannon entropy bits = length * log2(charsetSize)
    const entropy = charsetSize > 0 ? Math.round(length * Math.log2(charsetSize)) : 0;

    // Check common weak dictionary patterns
    const commonPatterns = ['password', '123456', 'admin', 'qwerty', 'welcome', 'threatshield', 'login'];
    const containsCommon = commonPatterns.some(p => pass.toLowerCase().includes(p));

    let score = 0; // 0-100
    if (length >= 8) score += 20;
    if (length >= 12) score += 20;
    if (length >= 16) score += 10;
    if (hasLower && hasUpper) score += 15;
    if (hasNumber) score += 15;
    if (hasSymbol) score += 20;
    if (containsCommon) score = Math.max(10, score - 35);

    let tier = 'Very Weak';
    let color = '#ef4444';
    let crackTime = 'Instantly (less than 1 millisecond)';

    if (score >= 85) {
      tier = 'Excellent (Bulletproof)';
      color = '#10b981';
      crackTime = 'Several centuries on GPU cluster';
    } else if (score >= 65) {
      tier = 'Strong';
      color = '#3b82f6';
      crackTime = 'Several months to years';
    } else if (score >= 45) {
      tier = 'Moderate';
      color = '#f59e0b';
      crackTime = 'A few hours to days';
    } else if (score >= 25) {
      tier = 'Weak';
      color = '#f97316';
      crackTime = 'A few seconds to minutes';
    }

    setPasswordMetrics({
      entropy,
      score,
      tier,
      color,
      crackTime,
      hasLower,
      hasUpper,
      hasNumber,
      hasSymbol,
      length,
      containsCommon
    });
  };

  const generatePassphrase = () => {
    const wordList = [
      'falcon', 'sapphire', 'quantum', 'glacier', 'orbit', 'matrix', 'velvet', 'nebula',
      'timber', 'shield', 'cobalt', 'thunder', 'whisper', 'canyon', 'horizon', 'beacon'
    ];
    const picked: string[] = [];
    for (let i = 0; i < 4; i++) {
      picked.push(wordList[Math.floor(Math.random() * wordList.length)]);
    }
    const num = Math.floor(Math.random() * 90) + 10;
    const symbol = ['!', '@', '#', '$', '%'][Math.floor(Math.random() * 5)];
    const generated = `${picked.join('-')}-${num}${symbol}`;
    evaluatePassword(generated);
  };

  // ----------------------------------------------------
  // Fake Website / URL Detector
  // ----------------------------------------------------
  const handleCheckURL = async (urlToCheck?: string) => {
    const target = urlToCheck || urlInput;
    if (!target.trim()) return;
    setIsCheckingURL(true);
    setUrlResult(null);
    try {
      const res = await apiRequest<URLCheckResult>('/safety/url-check', {
        method: 'POST',
        body: JSON.stringify({ url: target })
      });
      setUrlResult(res);
    } catch (err: any) {
      alert(err.message || t('safety.urlInspectionFailed'));
    } finally {
      setIsCheckingURL(false);
    }
  };

  // ----------------------------------------------------
  // Scam Message Scanner
  // ----------------------------------------------------
  const handleScanMessage = async (save = saveToCases) => {
    if (!messageText.trim()) return;
    setIsScanning(true);
    setScanResult(null);
    try {
      const res = await apiRequest<ScamResult>('/safety/scan', {
        method: 'POST',
        body: JSON.stringify({
          message_text: messageText,
          source_channel: 'text',
          save_to_cases: save
        })
      });
      setScanResult(res);
      if (save) fetchMyCases();
    } catch (err: any) {
      alert(err.message || t('safety.scanFailed'));
    } finally {
      setIsScanning(false);
    }
  };

  // ----------------------------------------------------
  // Deepfake Image Screening Handler
  // ----------------------------------------------------
  const handleScreenDeepfake = async (targetFile?: File) => {
    const fileToScreen = targetFile || deepfakeFile;
    if (!fileToScreen) {
      alert(t('safety.pleaseSelectAnImageFileTo'));
      return;
    }
    setIsScreeningDeepfake(true);
    setDeepfakeResult(null);
    try {
      const formData = new FormData();
      formData.append('file', fileToScreen);
      const res = await apiRequest<any>('/safety/deepfake-screen', {
        method: 'POST',
        body: formData
      });
      setDeepfakeResult(res);
    } catch (err: any) {
      alert(err.message || t('safety.deepfakeScreeningFailed'));
    } finally {
      setIsScreeningDeepfake(false);
    }
  };

  // ----------------------------------------------------
  // Synthetic Audio Screening Handler
  // ----------------------------------------------------
  const handleScreenAudio = async (targetFile?: File) => {
    const fileToScreen = targetFile || audioFile;
    if (!fileToScreen) {
      alert(t('safety.pleaseSelectAnAudioRecordingTo'));
      return;
    }
    setIsScreeningAudio(true);
    setAudioResult(null);
    try {
      const formData = new FormData();
      formData.append('file', fileToScreen);
      const res = await apiRequest<any>('/safety/audio-screen', {
        method: 'POST',
        body: formData
      });
      setAudioResult(res);
    } catch (err: any) {
      alert(err.message || t('safety.syntheticAudioScreeningFailed'));
    } finally {
      setIsScreeningAudio(false);
    }
  };

  // ----------------------------------------------------
  // UPI Context Analyzer
  // ----------------------------------------------------
  const handleAnalyzeUPI = async () => {
    setIsAnalyzingUPI(true);
    setUpiResult(null);
    try {
      const res = await apiRequest<UPISafetyResult>('/safety/upi-analyze', {
        method: 'POST',
        body: JSON.stringify({
          message_or_vpa: vpaMessage || 'Payment transaction verification',
          transaction_direction: transactionDirection,
          is_known_contact: isKnownContact,
          context_type: 'qr_or_collect'
        })
      });
      setUpiResult(res);
    } catch (err: any) {
      alert(err.message || t('safety.upiAnalysisFailed'));
    } finally {
      setIsAnalyzingUPI(false);
    }
  };

  // Live Scam Room: open the complaint form pre-filled from the checked message
  const handleScamRoomComplaint = (prefill: ComplaintPrefill) => {
    const today = new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD in local time
    setComplaintType(prefill.incidentType);
    setComplaintDescription(prefill.description);
    setSuspectVpa(prefill.suspectVpa || '');
    setSuspectPhone(prefill.suspectPhone || '');
    setSuspectUrl(prefill.suspectUrl || '');
    setIncidentDate(today);
    setDiscoveryDate(today);
    setActiveTab('file_complaint');
    window.scrollTo({ top: 0 });
  };

  // These texts come from the server, so ask for them again in the new language.
  useLanguageChange(() => {
    if (user?.role === 'citizen') fetchMyCases();
    if (trackedComplaint) handleTrackComplaint(trackedComplaint.reference_id);
    if (scanResult) handleScanMessage(false);
    if (urlResult) handleCheckURL();
    if (upiResult) handleAnalyzeUPI();
    if (deepfakeResult) handleScreenDeepfake();
    if (audioResult) handleScreenAudio();
    setTrackError(null);
    setEvidenceUploadSuccess(null);
  });

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between pb-4 border-b border-shieldBorder gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <BrandLogo size="xs" showTagline={false} />
            <span className="text-secondaryText/40">•</span>
            <Badge variant="success">{t('safety.freePublicCitizenUtility')}</Badge>
          </div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-7 h-7 text-emerald-500" />
            <h1 className="text-2xl font-brand font-extrabold tracking-tight text-primaryText">{t('safety.aiPublicCyberSafetyPortal')}</h1>
          </div>
          <p className="text-secondaryText text-sm mt-1">
            {t('safety.empoweringCitizensAgainstDigitalFraudUpi')}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <a
            href="tel:1930"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-statusRedBg text-statusRedText border border-statusRedBorder text-xs font-bold hover:opacity-90 transition-colors"
          >
            <PhoneCall className="w-3.5 h-3.5" />{' '}{t('safety.helpline1930')}
          </a>
        </div>
      </div>

      {/* Complainant Dashboard (Visible when logged in as citizen) */}
      {isAuthenticated && user?.role === 'citizen' && (
        <Card className="p-5 bg-white dark:bg-[#1C261F] border-[#CFD8CC] dark:border-[#2E3E30] shadow-sm">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-[#CFD8CC]/50 dark:border-[#2E3E30]">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#E8EFE5] dark:bg-[#253728] flex items-center justify-center text-[#3D5A45] dark:text-[#8BB094] font-bold text-base">
                <User className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-bold text-[#1B3322] dark:text-[#E2EDE3]">
                    {t('safety.welcome', { full_name: user.full_name || t('safety.complainant') })}
                  </h2>
                  <Badge variant="cyan" className="text-[10px]">
                    {t('safety.verifiedCitizenSession')}
                  </Badge>
                </div>
                <p className="text-xs text-[#5E7262] dark:text-[#8FA192] font-mono mt-0.5">
                  {t('safety.complainantMobile91', { mobile_number: user.mobile_number || 'N/A' })}{' '}{user.email && <span className="break-all">• {user.email}</span>}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setActiveTab('file_complaint')}
                className="text-xs font-semibold"
              >
                <FileText className="w-3.5 h-3.5 mr-1 text-[#3D5A45]" />{' '}{t('safety.fileNewIncident')}
              </Button>
            </div>
          </div>

          {/* List of Registered Complaints */}
          <div className="pt-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#1B3322] dark:text-[#E2EDE3] uppercase tracking-wider">
                {t('safety.myRegisteredCybercrimeComplaints', { count: citizenComplaints.length })}
              </span>
              {isLoadingComplaints && (
                <span className="text-xs text-[#5E7262] font-mono animate-pulse">{t('safety.syncingComplaints')}</span>
              )}
            </div>

            {citizenComplaints.length === 0 ? (
              <div className="p-4 rounded-xl border border-dashed border-[#CFD8CC] dark:border-[#2E3E30] text-center text-xs text-[#5E7262]">
                {t('safety.noActiveCybercrimeComplaintsRegisteredUnder', { mobile_number: user.mobile_number })}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {citizenComplaints.map((c) => {
                  const isCurrentlyTracked = trackedComplaint?.reference_id === c.reference_id && activeTab === 'track_complaint';
                  return (
                    <div
                      key={c.id || c.reference_id}
                      onClick={() => {
                        setTrackQuery(c.reference_id);
                        handleTrackComplaint(c.reference_id);
                        setActiveTab('track_complaint');
                      }}
                      className={`p-3.5 rounded-xl border transition cursor-pointer text-xs ${
                        isCurrentlyTracked
                          ? 'bg-[#E8EFE5] dark:bg-[#202E23] border-[#3D5A45] dark:border-[#8BB094] shadow-sm ring-1 ring-[#3D5A45]'
                          : 'bg-[#F7F9F5] dark:bg-[#152017] border-[#CFD8CC] dark:border-[#2E3E30] hover:border-[#3D5A45]'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="font-mono font-bold text-[#3D5A45] dark:text-[#8BB094]">
                          {c.reference_id}
                        </span>
                        <Badge variant="cyan" className="text-[10px]">
                          {label(c.citizen_status || c.status || 'Active')}
                        </Badge>
                      </div>
                      <div className="font-bold text-[#1B3322] dark:text-[#E2EDE3] break-words">
                        {label(c.incident_type || c.category || 'Cybercrime Report')}
                      </div>
                      <div className="flex items-center justify-between mt-2 text-[11px] text-[#5E7262] dark:text-[#8FA192]">
                        <span>{t('safety.loss', { financial_loss_amount: c.financial_loss_amount?.toLocaleString('en-IN') || '0' })}</span>
                        <span className="text-[#3D5A45] dark:text-[#8BB094] font-semibold hover:underline flex items-center gap-1">
                          {t('safety.trackDialogue')}{' '}<ArrowRight className="w-3 h-3" />
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </Card>
      )}

      {/* Main Tab Navigation - Responsive Multi-Line Wrapping Pills (zero overlap on desktop & 390px mobile) */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-shieldBorder pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('file_complaint')}
          className={`flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'file_complaint'
              ? 'bg-[#DCE5D4] dark:bg-[#27372C] text-forestGreen border border-forestGreen/50 font-bold shadow-xs'
              : 'text-secondaryText hover:text-primaryText hover:bg-secondaryBg border border-transparent'
          }`}
        >
          <FileText className="w-3.5 h-3.5 text-forestGreen shrink-0" />
          <span>{t('safety.fileCybercrimeComplaint')}</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveTab('track_complaint');
            if (!trackedComplaint) {
              const targetRef = citizenComplaints.length > 0 ? citizenComplaints[0].reference_id : trackQuery;
              if (targetRef) handleTrackComplaint(targetRef);
            }
          }}
          className={`flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'track_complaint'
              ? 'bg-[#DCE5D4] dark:bg-[#27372C] text-forestGreen border border-forestGreen/50 font-bold shadow-xs'
              : 'text-secondaryText hover:text-primaryText hover:bg-secondaryBg border border-transparent'
          }`}
        >
          <Search className="w-3.5 h-3.5 text-forestGreen shrink-0" />
          <span>{t('safety.trackMyComplaint')}</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('threat_scanner')}
          className={`flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'threat_scanner'
              ? 'bg-[#DCE5D4] dark:bg-[#27372C] text-forestGreen border border-forestGreen/50 font-bold shadow-xs'
              : 'text-secondaryText hover:text-primaryText hover:bg-secondaryBg border border-transparent'
          }`}
        >
          <Shield className="w-3.5 h-3.5 shrink-0" />
          <span>{t('safety.threatScanner')}</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('scam_alerts')}
          className={`flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'scam_alerts'
              ? 'bg-[#DCE5D4] dark:bg-[#27372C] text-forestGreen border border-forestGreen/50 font-bold shadow-xs'
              : 'text-secondaryText hover:text-primaryText hover:bg-secondaryBg border border-transparent'
          }`}
        >
          <Bell className="w-3.5 h-3.5 shrink-0" />
          <span>{t('safety.scamAlerts')}</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('scam_checker')}
          className={`flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'scam_checker'
              ? 'bg-[#DCE5D4] dark:bg-[#27372C] text-forestGreen border border-forestGreen/50 font-bold shadow-xs'
              : 'text-secondaryText hover:text-primaryText hover:bg-secondaryBg border border-transparent'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5 shrink-0" />
          <span>{t('safety.aiScamPhishingChecker')}</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('password_strength')}
          className={`flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'password_strength'
              ? 'bg-[#DCE5D4] dark:bg-[#27372C] text-forestGreen border border-forestGreen/50 font-bold shadow-xs'
              : 'text-secondaryText hover:text-primaryText hover:bg-secondaryBg border border-transparent'
          }`}
        >
          <Lock className="w-3.5 h-3.5 shrink-0" />
          <span>{t('safety.passwordStrengthAnalyser')}</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('url_detector')}
          className={`flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'url_detector'
              ? 'bg-[#DCE5D4] dark:bg-[#27372C] text-forestGreen border border-forestGreen/50 font-bold shadow-xs'
              : 'text-secondaryText hover:text-primaryText hover:bg-secondaryBg border border-transparent'
          }`}
        >
          <Globe className="w-3.5 h-3.5 shrink-0" />
          <span>{t('safety.fakeWebsiteUrlDetector')}</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('upi_shield')}
          className={`flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'upi_shield'
              ? 'bg-[#DCE5D4] dark:bg-[#27372C] text-forestGreen border border-forestGreen/50 font-bold shadow-xs'
              : 'text-secondaryText hover:text-primaryText hover:bg-secondaryBg border border-transparent'
          }`}
        >
          <CreditCard className="w-3.5 h-3.5 shrink-0" />
          <span>{t('safety.3StageUpiFraudShield')}</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('deepfake_screen')}
          className={`flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'deepfake_screen'
              ? 'bg-[#DCE5D4] dark:bg-[#27372C] text-forestGreen border border-forestGreen/50 font-bold shadow-xs'
              : 'text-secondaryText hover:text-primaryText hover:bg-secondaryBg border border-transparent'
          }`}
        >
          <ImageIcon className="w-3.5 h-3.5 shrink-0" />
          <span>{t('safety.deepfakeImageScreening')}</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('audio_screen')}
          className={`flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'audio_screen'
              ? 'bg-[#DCE5D4] dark:bg-[#27372C] text-forestGreen border border-forestGreen/50 font-bold shadow-xs'
              : 'text-secondaryText hover:text-primaryText hover:bg-secondaryBg border border-transparent'
          }`}
        >
          <Mic className="w-3.5 h-3.5 shrink-0" />
          <span>{t('safety.voiceCloneCheckExperimental')}</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('game')}
          className={`flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'game'
              ? 'bg-[#DCE5D4] dark:bg-[#27372C] text-forestGreen border border-forestGreen/50 font-bold shadow-xs'
              : 'text-secondaryText hover:text-primaryText hover:bg-secondaryBg border border-transparent'
          }`}
        >
          <Award className="w-3.5 h-3.5 shrink-0" />
          <span>{t('safety.cyberAwarenessGame')}</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('deepfake_guide')}
          className={`flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'deepfake_guide'
              ? 'bg-[#DCE5D4] dark:bg-[#27372C] text-forestGreen border border-forestGreen/50 font-bold shadow-xs'
              : 'text-secondaryText hover:text-primaryText hover:bg-secondaryBg border border-transparent'
          }`}
        >
          <Zap className="w-3.5 h-3.5 shrink-0" />
          <span>{t('safety.deepfakeVoiceGuide')}</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('my_cases')}
          className={`flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'my_cases'
              ? 'bg-[#DCE5D4] dark:bg-[#27372C] text-forestGreen border border-forestGreen/50 font-bold shadow-xs'
              : 'text-secondaryText hover:text-primaryText hover:bg-secondaryBg border border-transparent'
          }`}
        >
          <FolderHeart className="w-3.5 h-3.5 shrink-0" />
          <span>{t('safety.mySafetyReports', { count: myCases.length })}</span>
        </button>
      </div>

      {/* TAB: CITIZEN CYBERCRIME COMPLAINT FILING */}
      {activeTab === 'file_complaint' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <Card className="lg:col-span-2 p-6 border-shieldBorder bg-cardBg shadow-card space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-shieldBorder gap-2">
                <div>
                  <h3 className="text-base font-bold text-primaryText flex items-center gap-2">
                    <FileText className="w-5 h-5 text-emerald-500" />
                    {t('safety.formalCybercrimeIncidentReport')}
                  </h3>
                  <p className="text-xs text-secondaryText mt-0.5">
                    {t('safety.submissionsAreTransmittedDirectlyToThe')}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={loadJobScamDemoComplaint}
                    className="text-xs gap-1.5"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-statusYellowText" />
                    {t('safety.preFillCyberDefenseDemoJob')}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={loadForensicsDemoComplaint}
                    className="text-xs gap-1.5 bg-[#E6F4F1] dark:bg-[#132A26] border-[#0F766E]/40 text-[#0F766E] dark:text-[#2DD4BF]"
                  >
                    <Microscope className="w-3.5 h-3.5 text-[#0F766E]" />
                    {t('safety.preFillDigitalForensicsDemoAltered')}
                  </Button>
                </div>
              </div>

              {submittedComplaint ? (
                <div className="p-6 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-center space-y-4">
                  <div className="w-12 h-12 mx-auto rounded-full bg-emerald-500/20 text-emerald-500 flex items-center justify-center">
                    <CheckCircle className="w-6 h-6" />
                  </div>
                  <div>
                    <h4 className="text-lg font-bold text-primaryText">{t('safety.complaintSuccessfullyRegistered')}</h4>
                    <p className="text-xs text-secondaryText mt-1">{t('safety.yourOfficialCybercrimeIncidentReferenceNumber')}</p>
                    <div className="text-2xl font-mono font-bold text-emerald-500 mt-2 select-all">
                      {submittedComplaint.reference_id}
                    </div>
                  </div>
                  <p className="text-xs text-primaryText max-w-md mx-auto">
                    {t('safety.pleaseRetainThisReferenceNumberOur')}
                  </p>
                  <div className="flex justify-center gap-3 pt-2">
                    <Button
                      variant="primary"
                      onClick={() => {
                        setActiveTab('track_complaint');
                        handleTrackComplaint(submittedComplaint.reference_id);
                      }}
                      className="gap-2 text-xs"
                    >
                      <Search className="w-4 h-4" />
                      {t('safety.trackStatusOpenDialogue')}
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => {
                        setSubmittedComplaint(null);
                        setVictimName('');
                        setComplaintDescription('');
                        setFinancialLoss(0);
                      }}
                      className="text-xs"
                    >
                      {t('safety.fileAnotherReport')}
                    </Button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmitComplaint} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs font-semibold text-secondaryText uppercase tracking-wider block mb-1">
                        {t('safety.incidentClassification')}
                      </label>
                      <select
                        value={complaintType}
                        onChange={(e) => setComplaintType(e.target.value)}
                        className="w-full bg-inputBg border border-shieldBorder rounded px-3 py-2 text-xs text-primaryText focus:outline-none focus:border-electricCyan"
                      >
                        <option value="Job / Recruitment Fraud">{t('safety.jobRecruitmentAdvanceFeeFraud')}</option>
                        <option value="UPI Payment Fraud">{t('safety.upiCollectQrCodePaymentTrap')}</option>
                        <option value="Phishing / Deceptive Message">{t('safety.phishingSmsWhatsappSocialEngineering')}</option>
                        <option value="Steganographic / Covert Malware">{t('safety.steganographicCarrierCovertMalwareExfil')}</option>
                        <option value="Deepfake Extortion / Impersonation">{t('safety.deepfakeVideoVoiceCloneExtortion')}</option>
                        <option value="Identity Theft / SIM Swap">{t('safety.identityTheftUnauthorizedSimSwap')}</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-secondaryText uppercase tracking-wider block mb-1">
                        {t('safety.complainantFullName')}
                      </label>
                      <input
                        type="text"
                        required
                        placeholder={t('safety.eGRahulVerma')}
                        value={victimName}
                        onChange={(e) => setVictimName(e.target.value)}
                        className="w-full bg-inputBg border border-shieldBorder rounded px-3 py-2 text-xs text-primaryText focus:outline-none focus:border-electricCyan"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs font-semibold text-secondaryText uppercase tracking-wider block mb-1">
                        {t('safety.contactPhoneVictim')}
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. +91 98765 43210"
                        value={contactPhone}
                        onChange={(e) => setContactPhone(e.target.value)}
                        className="w-full bg-inputBg border border-shieldBorder rounded px-3 py-2 text-xs text-primaryText focus:outline-none focus:border-electricCyan"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-secondaryText uppercase tracking-wider block mb-1">
                        {t('safety.contactEmailVictim')}
                      </label>
                      <input
                        type="email"
                        placeholder={t('safety.eGRahulVermaExampleCom')}
                        value={contactEmail}
                        onChange={(e) => setContactEmail(e.target.value)}
                        className="w-full bg-inputBg border border-shieldBorder rounded px-3 py-2 text-xs text-primaryText focus:outline-none focus:border-electricCyan"
                      />
                    </div>
                  </div>

                  <div className="p-3.5 rounded bg-secondaryBg/40 border border-shieldBorder space-y-3">
                    <span className="text-xs font-bold uppercase tracking-wider text-primaryText flex items-center gap-1.5">
                      <ShieldAlert className="w-3.5 h-3.5 text-statusYellowText" />
                      {t('safety.knownSuspectIndicatorsIfKnown')}
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="text-[11px] text-secondaryText block mb-1">{t('safety.suspectPhoneWhatsapp')}</label>
                        <input
                          type="text"
                          placeholder="+91 98765 01234"
                          value={suspectPhone}
                          onChange={(e) => setSuspectPhone(e.target.value)}
                          className="w-full bg-inputBg border border-shieldBorder rounded px-2.5 py-1.5 text-xs text-primaryText font-mono"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] text-secondaryText block mb-1">{t('safety.suspectUpiIdVpa')}</label>
                        <input
                          type="text"
                          placeholder="quickrefunder99@okaxis"
                          value={suspectVpa}
                          onChange={(e) => setSuspectVpa(e.target.value)}
                          className="w-full bg-inputBg border border-shieldBorder rounded px-2.5 py-1.5 text-xs text-primaryText font-mono"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] text-secondaryText block mb-1">{t('safety.suspectUrlDomain')}</label>
                        <input
                          type="text"
                          placeholder="https://apex-careers-portal.xyz"
                          value={suspectUrl}
                          onChange={(e) => setSuspectUrl(e.target.value)}
                          className="w-full bg-inputBg border border-shieldBorder rounded px-2.5 py-1.5 text-xs text-primaryText font-mono"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs font-semibold text-secondaryText uppercase tracking-wider block mb-1">
                        {t('safety.incidentDate')}
                      </label>
                      <input
                        type="date"
                        value={incidentDate}
                        onChange={(e) => setIncidentDate(e.target.value)}
                        className="w-full bg-inputBg border border-shieldBorder rounded px-3 py-2 text-xs text-primaryText focus:outline-none focus:border-electricCyan"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-secondaryText uppercase tracking-wider block mb-1">
                        {t('safety.incidentDiscoveryDate')}
                      </label>
                      <input
                        type="date"
                        value={discoveryDate}
                        onChange={(e) => setDiscoveryDate(e.target.value)}
                        className="w-full bg-inputBg border border-shieldBorder rounded px-3 py-2 text-xs text-primaryText focus:outline-none focus:border-electricCyan"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="text-xs font-semibold text-secondaryText uppercase tracking-wider block mb-1">
                        {t('safety.paymentTransactionMode')}
                      </label>
                      <select
                        value={paymentMode}
                        onChange={(e) => setPaymentMode(e.target.value)}
                        className="w-full bg-inputBg border border-shieldBorder rounded px-3 py-2 text-xs text-primaryText focus:outline-none focus:border-electricCyan"
                      >
                        <option value="UPI">{t('safety.upiQrCode')}</option>
                        <option value="Net Banking">{t('safety.netBankingImpsNeft')}</option>
                        <option value="Debit/Credit Card">{t('safety.debitCreditCard')}</option>
                        <option value="Cryptocurrency">{t('safety.cryptocurrency')}</option>
                        <option value="Cash / Wallet">{t('safety.mobileWalletCash')}</option>
                        <option value="None">{t('safety.noneNonFinancial')}</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-secondaryText uppercase tracking-wider block mb-1">
                        {t('safety.transactionIdUtrNumber')}
                      </label>
                      <input
                        type="text"
                        placeholder={t('safety.eGUpi2026982133814')}
                        value={transactionId}
                        onChange={(e) => setTransactionId(e.target.value)}
                        className="w-full bg-inputBg border border-shieldBorder rounded px-3 py-2 text-xs font-mono text-primaryText focus:outline-none focus:border-electricCyan"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-secondaryText uppercase tracking-wider block mb-1">
                        {t('safety.victimBankName')}
                      </label>
                      <input
                        type="text"
                        placeholder={t('safety.eGStateBankOfIndia')}
                        value={bankName}
                        onChange={(e) => setBankName(e.target.value)}
                        className="w-full bg-inputBg border border-shieldBorder rounded px-3 py-2 text-xs text-primaryText focus:outline-none focus:border-electricCyan"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="text-xs font-semibold text-secondaryText uppercase tracking-wider block mb-1">
                        {t('safety.financialLossInr')}
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="100"
                        placeholder="e.g. 25000"
                        value={financialLoss || ''}
                        onChange={(e) => setFinancialLoss(Number(e.target.value))}
                        className="w-full bg-inputBg border border-shieldBorder rounded px-3 py-2 text-xs font-mono text-primaryText focus:outline-none focus:border-electricCyan"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="text-xs font-semibold text-secondaryText uppercase tracking-wider block mb-1">
                        {t('safety.incidentNarrativeModusOperandi')}
                      </label>
                      <textarea
                        rows={3}
                        required
                        placeholder={t('safety.detailHowTheFraudOccurredWhat')}
                        value={complaintDescription}
                        onChange={(e) => setComplaintDescription(e.target.value)}
                        className="w-full bg-inputBg border border-shieldBorder rounded px-3 py-2 text-xs text-primaryText focus:outline-none focus:border-electricCyan"
                      />
                    </div>
                  </div>

                  {/* AI Triage Classification Live Preview */}
                  <div className="p-3.5 rounded-xl bg-[#EBF0E7] dark:bg-[#222C25] border border-[#B8C4B0] dark:border-[#3D4E43] space-y-1.5 text-xs">
                    <div className="flex items-center gap-2 text-forestGreen font-bold">
                      <Sparkles className="w-4 h-4" />
                      <span>{t('safety.liveAiTriageRoutingPreview')}</span>
                    </div>
                    <div className="text-secondaryText text-[11px] leading-relaxed">
                      {t('safety.basedOnKeywordsInYourReport')}{' '}
                      <strong className="text-primaryText font-mono">
                        {complaintType.includes('Deepfake') || complaintType.includes('Steganographic')
                          ? t('safety.aiDigitalForensicsPortalMediaHardware')
                          : t('safety.aiCyberDefensePortalFinancialCybercrime')}
                      </strong>
                    </div>
                  </div>

                  {/* Consent & Declaration */}
                  <div className="pt-2">
                    <label className="flex items-start gap-2.5 text-xs text-primaryText cursor-pointer">
                      <input
                        type="checkbox"
                        checked={consentDeclaration}
                        onChange={(e) => setConsentDeclaration(e.target.checked)}
                        className="rounded border-shieldBorder text-electricCyan mt-0.5"
                        required
                      />
                      <span className="text-[11px] text-secondaryText leading-relaxed">
                        {t('safety.iHerebyDeclareThatTheParticulars')}
                      </span>
                    </label>
                  </div>

                  <div className="flex justify-end gap-3 pt-3 border-t border-shieldBorder">
                    <Button
                      type="submit"
                      variant="primary"
                      disabled={isSubmittingComplaint}
                      className="gap-2"
                    >
                      {isSubmittingComplaint ? (
                        <>
                          <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                          {t('safety.registeringComplaint')}
                        </>
                      ) : (
                        <>
                          <Send className="w-4 h-4" />
                          {t('safety.submitOfficialCybercrimeComplaint')}
                        </>
                      )}
                    </Button>
                  </div>
                </form>
              )}
            </Card>

            <div className="space-y-4">
              <Card className="p-5 border-shieldBorder bg-cardBg shadow-card space-y-3">
                <div className="flex items-center gap-2 pb-2 border-b border-shieldBorder text-emerald-500 font-bold text-sm">
                  <ShieldCheck className="w-4 h-4" />
                  {t('safety.whatHappensNext')}
                </div>
                <div className="space-y-2.5 text-xs text-secondaryText leading-relaxed">
                  <div className="flex items-start gap-2">
                    <span className="font-bold text-primaryText shrink-0">1.</span>
                    <span><Rich text={t('safety.automatedTriageIndicatorsVpasIpsUrls')} /></span>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="font-bold text-primaryText shrink-0">2.</span>
                    <span><Rich text={t('safety.casePromotionWhenAThresholdOf')} /></span>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="font-bold text-primaryText shrink-0">3.</span>
                    <span><Rich text={t('safety.secureCitizenChannelTrackRealTime')} /></span>
                  </div>
                </div>
              </Card>

              <Card className="p-5 border-shieldBorder bg-secondaryBg/40 shadow-card space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-statusRedText flex items-center gap-1.5">
                  <PhoneCall className="w-3.5 h-3.5" />
                  {t('safety.urgentFraudHotline')}
                </div>
                <p className="text-xs text-primaryText">
                  <Rich text={t('safety.ifThisTransactionOccurredWithinThe')} />
                </p>
              </Card>
            </div>
          </div>
        </div>
      )}

      {/* TAB: CITIZEN COMPLAINT TRACKING & DIALOGUE */}
      {activeTab === 'track_complaint' && (
        <div className="space-y-6">
          <Card className="p-6 border-shieldBorder bg-cardBg shadow-card space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-shieldBorder gap-3">
              <div>
                <h3 className="text-base font-bold text-primaryText flex items-center gap-2">
                  <Search className="w-5 h-5 text-blue-500" />
                  {t('safety.officialComplaintTrackingInvestigatorDialogue')}
                </h3>
                <p className="text-xs text-secondaryText mt-0.5">
                  {t('safety.enterYourReferenceIdEG')}
                </p>
              </div>
              {citizenComplaints.length > 0 ? (
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs text-secondaryText">{t('safety.myFilings')}</span>
                  {citizenComplaints.slice(0, 3).map((c) => (
                    <button
                      key={c.reference_id}
                      type="button"
                      onClick={() => {
                        setTrackQuery(c.reference_id);
                        handleTrackComplaint(c.reference_id);
                      }}
                      className="px-2.5 py-1 text-xs font-mono font-bold rounded bg-[#E8EFE5] dark:bg-[#202E23] text-[#3D5A45] dark:text-[#8BB094] border border-[#CFD8CC] dark:border-[#2E3E30] hover:border-[#3D5A45] transition"
                    >
                      {c.reference_id}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-secondaryText">{t('safety.sampleTrack')}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setTrackQuery('CMP-2026-4491');
                      handleTrackComplaint('CMP-2026-4491');
                    }}
                    className="px-2.5 py-1 text-xs font-mono font-medium rounded bg-secondaryBg hover:bg-shieldBorder text-primaryText transition-colors"
                  >
                    CMP-2026-4491
                  </button>
                </div>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-2 max-w-xl">
              <input
                type="text"
                placeholder={t('safety.enterReferenceIdEGCmp')}
                value={trackQuery}
                onChange={(e) => setTrackQuery(e.target.value)}
                className="flex-1 bg-inputBg border border-shieldBorder rounded px-3 py-2 text-xs font-mono text-primaryText focus:outline-none focus:border-electricCyan"
              />
              <Button
                variant="primary"
                onClick={() => handleTrackComplaint()}
                disabled={isTracking || !trackQuery.trim()}
                className="text-xs gap-1.5"
              >
                {isTracking ? (
                  <>
                    <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    {t('safety.querying')}
                  </>
                ) : (
                  <>
                    <Search className="w-3.5 h-3.5" />{' '}{t('safety.trackStatus')}
                  </>
                )}
              </Button>
            </div>

            {trackError && (
              <div className="p-3 rounded bg-statusRedBg border border-statusRedBorder text-xs text-statusRedText flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{trackError}</span>
              </div>
            )}

            {trackedComplaint && (
              <div className="space-y-6 pt-2">
                {/* 11-Stage Citizen Status Stepper */}
                <div className="p-5 rounded-2xl bg-secondaryBg/40 border border-shieldBorder space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-shieldBorder">
                    <div>
                      <span className="text-[10px] font-mono uppercase font-bold text-secondaryText tracking-wider block">{t('safety.officialCaseTrackingDossier')}</span>
                      <h4 className="text-sm font-bold text-primaryText flex items-center gap-2 mt-0.5">
                        <span className="text-forestGreen font-mono">{trackedComplaint.reference_id}</span>
                        <span>•</span>
                        <span>{label(trackedComplaint.category || trackedComplaint.incident_type)}</span>
                      </h4>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="cyan">
                        {label(trackedComplaint.citizen_status || trackedComplaint.status) || t('safety.noDataRecorded')}
                      </Badge>
                    </div>
                  </div>

                  {/* Visual 11-Stage Pipeline */}
                  <div className="space-y-2">
                    <span className="text-[11px] font-bold text-secondaryText uppercase tracking-wider block">
                      {t('safety.11StageCitizenTransparencyTracker')}
                    </span>
                    <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2 text-[10px]">
                      {[
                        'Complaint Submitted',
                        'Complaint Received',
                        'Initial Assessment',
                        'Case Assigned',
                        'Investigation in Progress',
                        'Additional Information Required',
                        'Evidence Under Review',
                        'Referred to Relevant Investigation Unit',
                        'Investigation Review',
                        'Action or Outcome Recorded',
                        'Case Closed'
                      ].map((st, idx) => {
                        const current = trackedComplaint.citizen_status || '';
                        const isMatch = current.toLowerCase() === st.toLowerCase();
                        return (
                          <div
                            key={idx}
                            className={`p-2 rounded-lg border text-center transition ${
                              isMatch
                                ? 'bg-[#DCE5D4] dark:bg-[#27372C] border-[#344C38] dark:border-[#789A80] text-[#1B3322] dark:text-[#A8C7AF] font-bold shadow-sm'
                                : 'bg-cardBg border-shieldBorder text-secondaryText'
                            }`}
                          >
                            <span className="font-mono block text-[9px] text-secondaryText mb-0.5">{t('safety.step', { n: idx + 1 })}</span>
                            <span className="leading-tight block break-words">{label(st)}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Latest recorded update */}
                  <div className="p-3.5 rounded-xl bg-cardBg border border-shieldBorder space-y-1 text-xs">
                    <span className="font-bold text-primaryText uppercase text-[11px] block">{t('safety.latestUpdate')}</span>
                    {trackedComplaint.status_updates?.length > 0 ? (() => {
                      const latest = trackedComplaint.status_updates[trackedComplaint.status_updates.length - 1];
                      return (
                        <p className="text-secondaryText leading-relaxed">
                          <strong className="text-primaryText">{latest.title}</strong>
                          {latest.timestamp && ` (${new Date(latest.timestamp).toLocaleString(dateLocale())})`}
                          <span className="block">{latest.message}</span>
                        </p>
                      );
                    })() : (
                      <p className="text-secondaryText leading-relaxed">{t('safety.noDataRecorded')}</p>
                    )}
                  </div>
                </div>

                {/* Status overview metrics */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4 p-4 rounded-xl bg-secondaryBg/50 border border-shieldBorder">
                  <div>
                    <span className="text-[10px] uppercase font-bold text-secondaryText tracking-wider block">{t('safety.complainant')}</span>
                    <div className="text-xs font-medium text-primaryText mt-1 flex items-center gap-1.5 font-mono">
                      <User className="w-3.5 h-3.5 text-secondaryText" />
                      {trackedComplaint.complainant_name_masked || trackedComplaint.victim_name}
                    </div>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-secondaryText tracking-wider block">{t('safety.assignedDepartment')}</span>
                    <div className="text-xs font-bold text-primaryText mt-1 break-words">
                      {label(trackedComplaint.assigned_case?.unit || trackedComplaint.assigned_unit) || t('safety.noDataRecorded')}
                    </div>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-secondaryText tracking-wider block">{t('safety.assignedInvestigationUnit')}</span>
                    <div className="text-xs font-mono font-bold text-[#3D5A45] dark:text-[#8BB094] mt-1">
                      {label(trackedComplaint.assigned_case?.assigned_officer) || t('safety.noDataRecorded')}
                    </div>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-secondaryText tracking-wider block">{t('safety.reportedLoss')}</span>
                    <div className="text-base font-mono font-bold text-emerald-500 mt-0.5">
                      ₹{trackedComplaint.financial_loss_amount?.toLocaleString('en-IN') || '0'}
                    </div>
                  </div>
                </div>

                {/* Citizen Notifications History */}
                {trackedComplaint.status_updates?.length > 0 && (
                  <div className="p-4 rounded-xl bg-cardBg border border-shieldBorder space-y-2 text-xs">
                    <span className="font-bold text-primaryText uppercase text-[11px] block">{t('safety.allUpdates')}</span>
                    <div className="space-y-1.5">
                      {trackedComplaint.status_updates.map((notif: any, nIdx: number) => (
                        <div key={nIdx} className="p-2.5 rounded-lg bg-secondaryBg/40 border border-shieldBorder/60 flex items-start justify-between gap-2">
                          <div>
                            <span className="font-semibold text-primaryText">{notif.title}</span>
                            <p className="text-secondaryText text-[11px] mt-0.5">{notif.message}</p>
                          </div>
                          <span className="text-[10px] text-secondaryText font-mono shrink-0">
                            {notif.timestamp ? new Date(notif.timestamp).toLocaleDateString(dateLocale()) : ''}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Supplementary Evidence Upload */}
                <div className="p-4 rounded-xl bg-cardBg border border-shieldBorder space-y-3 text-xs">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-400" />
                    <span className="font-bold text-primaryText uppercase text-[11px]">{t('safety.submitSupplementaryEvidence')}</span>
                  </div>
                  <p className="text-secondaryText text-[11px]">
                    {t('safety.haveAdditionalScreenshotsBankTransferReceipts')}
                  </p>

                  {evidenceUploadSuccess && (
                    <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 font-semibold text-[11px]">
                      {evidenceUploadSuccess}
                    </div>
                  )}

                  {!isAuthenticated ? (
                    <p className="text-secondaryText">
                      {t('safety.logInWithTheMobileNumber')}{' '}
                      <Link to="/login" className="font-bold text-electricCyan underline">{t('safety.logIn')}</Link>
                    </p>
                  ) : (
                  <form onSubmit={handleSupplementaryEvidenceSubmit} className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <FilePicker
                          file={supplementaryFile}
                          onChange={(e) => setSupplementaryFile(e.target.files ? e.target.files[0] : null)}
                          required
                        />
                      </div>
                      <div>
                        <input
                          type="text"
                          placeholder={t('safety.evidenceDescriptionEGScreenshotOf')}
                          value={evidenceDescription}
                          onChange={(e) => setEvidenceDescription(e.target.value)}
                          className="w-full bg-inputBg border border-shieldBorder rounded px-3 py-1.5 text-xs text-primaryText"
                        />
                      </div>
                    </div>
                    <Button
                      type="submit"
                      size="sm"
                      variant="primary"
                      isLoading={isUploadingEvidence}
                      className="text-xs font-semibold"
                    >
                      {t('safety.attachSupplementaryFile')}
                    </Button>
                  </form>
                  )}
                </div>

                {/* Promoted Case Link Banner if active */}
                {trackedComplaint.assigned_case && (
                  <div className="p-4 rounded-xl bg-blue-500/10 border border-blue-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <Badge variant="info">{t('safety.openedAsACase')}</Badge>
                        <span className="text-xs font-mono font-bold text-primaryText">{trackedComplaint.assigned_case.case_number}</span>
                      </div>
                      <div className="text-[11px] text-secondaryText">
                        <Rich text={t('safety.statusAndUnit', {
                          status: label(trackedComplaint.citizen_status) || t('safety.noDataRecorded'),
                          unit: label(trackedComplaint.assigned_case.unit) || t('safety.noDataRecorded'),
                        })} />
                      </div>
                    </div>
                  </div>
                )}

                {/* Dialogue Thread */}
                <div className="pt-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-secondaryText mb-3 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-blue-500" />
                    {t('safety.officialCommunicationsProgressUpdates')}
                  </h4>
                  <CaseConversationThread identifier={trackedComplaint.reference_id} />
                </div>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* THREAT SCANNER */}
      {activeTab === 'threat_scanner' && <ThreatScanner />}

      {/* WEEKLY SCAM ALERTS */}
      {activeTab === 'scam_alerts' && <ScamAlerts />}

      {/* TAB 1: AI SCAM CHECKER */}
      {activeTab === 'scam_checker' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <Card className="p-5 border-shieldBorder bg-cardBg shadow-card space-y-4">
              <div className="pb-2 border-b border-shieldBorder">
                <h3 className="text-sm font-bold text-primaryText flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-emerald-400" />{' '}{t('safety.multiFactorScamScanner')}
                </h3>
                <p className="text-xs text-secondaryText mt-0.5">{t('safety.pasteSuspiciousSmsWhatsappMessageTelegram')}</p>
              </div>

              <div>
                <span className="text-xs font-semibold text-secondaryText uppercase tracking-wider block mb-1">
                  {t('safety.presetScenarios')}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    onClick={() => setMessageText("Dear Customer, your electricity connection will be suspended tonight at 9:30 PM because your bill payment is pending. Immediately call officer at 9811223344 or click http://bill-update-desk.xyz.")}
                    className="px-2 py-1 rounded bg-[#DCE5D4] hover:bg-[#C8D5BD] border border-shieldBorder text-[11px] text-primaryText"
                  >
                    {t('safety.electricityThreat')}
                  </button>
                  <button
                    onClick={() => setMessageText("Part-Time Job Opportunity! Earn Rs. 3500 - 5000 daily from home by simply liking YouTube videos. Pay a refundable Rs. 500 registration fee to start. Contact recruiter on Telegram @TaskManagerBonus.")}
                    className="px-2 py-1 rounded bg-[#DCE5D4] hover:bg-[#C8D5BD] border border-shieldBorder text-[11px] text-primaryText"
                  >
                    {t('safety.telegramJobScam')}
                  </button>
                  <button
                    onClick={() => setMessageText("SBI Alert: Your NetBanking account is blocked. Update Pan Card immediately at http://sbi-kyc-verify-portal.xyz/pan.php to restore access.")}
                    className="px-2 py-1 rounded bg-[#DCE5D4] hover:bg-[#C8D5BD] border border-shieldBorder text-[11px] text-primaryText"
                  >
                    {t('safety.sbiKycPhish')}
                  </button>
                </div>
              </div>

              <div>
                <textarea
                  rows={6}
                  className="w-full bg-inputBg border border-shieldBorder rounded p-2.5 text-xs text-primaryText placeholder-secondaryText focus:outline-none focus:border-electricCyan leading-relaxed"
                  placeholder={t('safety.pasteTextMessageHere')}
                  value={messageText}
                  onChange={(e) => setMessageText(e.target.value)}
                />
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="saveCaseCheck"
                  checked={saveToCases}
                  onChange={(e) => setSaveToCases(e.target.checked)}
                  className="rounded bg-cardBg border-shieldBorder text-emerald-600 focus:ring-0"
                />
                <label htmlFor="saveCaseCheck" className="text-xs text-secondaryText select-none">
                  {t('safety.saveScanResultToMySafety')}
                </label>
              </div>

              <Button
                className="w-full"
                variant="primary"
                disabled={isScanning || !messageText.trim()}
                onClick={() => handleScanMessage()}
              >
                {isScanning ? t('safety.analyzingHeuristics') : t('safety.scanMessageForScamIndicators')}
              </Button>
            </Card>

            <div className="lg:col-span-2 space-y-4">
              <Card className="p-6 border-shieldBorder bg-cardBg shadow-card space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-shieldBorder">
                  <h3 className="text-sm font-bold text-primaryText flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-400" />{' '}{t('safety.aiThreatAssessment')}
                  </h3>
                  {scanResult && (
                    <Badge variant={scanResult.verdict === 'scam' ? 'danger' : scanResult.verdict === 'suspicious' ? 'warning' : 'success'}>
                      {label(scanResult.verdict)} ({scanResult.risk_score} / 100)
                    </Badge>
                  )}
                </div>

                {!scanResult ? (
                  <div className="p-12 text-center text-secondaryText space-y-2">
                    <Sparkles className="w-10 h-10 text-gray-600 mx-auto" />
                    <p className="text-xs">{t('safety.pasteAnySuspiciousMessageOnThe')}</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="p-3.5 rounded bg-cardBg border border-shieldBorder text-xs text-primaryText leading-relaxed">
                      <strong>{t('safety.aiExplanation')}</strong> {scanResult.explanation}
                    </div>

                    {scanResult.reasons.filter(r => r.source === 'classifier').map(r => (
                      <div key={r.source} className="p-3 rounded border border-shieldBorder text-xs text-primaryText">
                        <p>{r.detail}</p>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {r.terms.map(term => <Badge key={term} variant="neutral">{term}</Badge>)}
                        </div>
                      </div>
                    ))}

                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-secondaryText mb-2">
                        {t('safety.flaggedSuspectTokens', { count: scanResult.suspect_indicators.length })}
                      </h4>
                      <div className="space-y-2">
                        {scanResult.suspect_indicators.map((ind, i) => (
                          <div key={i} className="p-2.5 rounded bg-[#DCE5D4]/50 border border-shieldBorder/60 text-xs flex items-start gap-2">
                            <AlertTriangle className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" />
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-statusRedText font-semibold">"{ind.text_snippet}"</span>
                                <Badge variant="neutral">{label(ind.category)}</Badge>
                              </div>
                              <p className="text-primaryText mt-1">{ind.description}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-400 mb-1.5">
                        {t('safety.citizenActionRecommendations')}
                      </h4>
                      <ul className="list-disc pl-4 space-y-1 text-xs text-primaryText">
                        {scanResult.recommended_actions.map((act, i) => (
                          <li key={i}>{act}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="p-3 rounded bg-blue-950/20 border border-blue-900/30 text-[11px] text-blue-300">
                      <strong>{t('safety.uncertaintyBounds')}</strong> {scanResult.uncertainty_limitations}
                    </div>

                    <div className="pt-3 border-t border-shieldBorder flex justify-end">
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => {
                          setComplaintType('Phishing / Deceptive Message');
                          setComplaintDescription(t('safety.suspiciousMessageEvaluatedByThreatshieldAi', { messageText, risk_tier: label(scanResult.risk_tier), risk_score: scanResult.risk_score, explanation: scanResult.explanation }));
                          setActiveTab('file_complaint');
                        }}
                        className="gap-2 text-xs"
                      >
                        <ShieldAlert className="w-4 h-4" />
                        {t('safety.fileFormalCybercrimeComplaintWithLaw')}
                      </Button>
                    </div>
                  </div>
                )}
              </Card>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: IN-BROWSER PASSWORD STRENGTH ANALYSER */}
      {activeTab === 'password_strength' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <Card className="p-5 border-shieldBorder bg-cardBg shadow-card space-y-4">
              <div className="pb-2 border-b border-shieldBorder">
                <div className="flex items-center gap-2">
                  <Lock className="w-5 h-5 text-emerald-400" />
                  <h3 className="text-base font-bold text-primaryText">{t('safety.100InBrowserPasswordAnalyser')}</h3>
                </div>
                <p className="text-xs text-secondaryText mt-1">
                  {t('safety.zeroNetworkTransmissionEvaluatedExclusivelyIn')}
                </p>
              </div>

              <div>
                <label className="text-xs font-semibold text-secondaryText uppercase tracking-wider block mb-1">
                  {t('safety.testPassword')}
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    placeholder={t('safety.enterPassphraseToTest')}
                    className="w-full bg-inputBg border border-shieldBorder rounded px-3 py-2 pr-10 text-xs font-mono text-primaryText placeholder-secondaryText focus:outline-none focus:border-electricCyan"
                    value={passwordInput}
                    onChange={(e) => evaluatePassword(e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-2.5 top-2.5 text-secondaryText hover:text-primaryText"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex gap-2">
                <Button size="sm" variant="outline" className="w-full" onClick={generatePassphrase}>
                  <Key className="w-3.5 h-3.5 mr-1" />{' '}{t('safety.generateMemorablePassphrase')}
                </Button>
              </div>

              <div className="p-3 rounded bg-emerald-950/20 border border-emerald-800/40 text-[11px] text-emerald-300 leading-relaxed">
                <Rich text={t('safety.privacyGuaranteeThisToolNeverTransmits')} />
              </div>
            </Card>

            <div className="lg:col-span-2 space-y-4">
              <Card className="p-6 border-shieldBorder bg-cardBg shadow-card space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-shieldBorder">
                  <h3 className="text-sm font-bold text-primaryText flex items-center gap-2">
                    <Shield className="w-4 h-4 text-emerald-400" />{' '}{t('safety.entropyBruteForceAssessment')}
                  </h3>
                  {passwordMetrics && (
                    <Badge variant="neutral" style={{ color: passwordMetrics.color, borderColor: passwordMetrics.color }}>
                      {label(passwordMetrics.tier)}
                    </Badge>
                  )}
                </div>

                {!passwordMetrics ? (
                  <div className="p-12 text-center text-secondaryText space-y-2">
                    <Lock className="w-10 h-10 text-gray-600 mx-auto" />
                    <p className="text-xs">{t('safety.typeAPasswordOrGenerateA')}</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {/* Visual Strength Meter */}
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs">
                        <span className="text-secondaryText">{t('safety.entropyScore')}</span>
                        <span className="font-mono font-bold" style={{ color: passwordMetrics.color }}>
                          {t('safety.bitsOfEntropy100', { entropy: passwordMetrics.entropy, score: passwordMetrics.score })}
                        </span>
                      </div>
                      <div className="w-full bg-[#DCE5D4] h-3 rounded-full overflow-hidden">
                        <div
                          className="h-full transition-all duration-300 rounded-full"
                          style={{
                            width: `${passwordMetrics.score}%`,
                            backgroundColor: passwordMetrics.color
                          }}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="p-3.5 rounded bg-cardBg border border-shieldBorder space-y-1">
                        <span className="text-xs text-secondaryText">{t('safety.estimatedBruteForceCrackTime')}</span>
                        <div className="text-base font-bold text-primaryText font-mono">{label(passwordMetrics.crackTime)}</div>
                        <div className="text-[10px] text-secondaryText">{t('safety.assuming100BillionHashesSecCluster')}</div>
                      </div>

                      <div className="p-3.5 rounded bg-cardBg border border-shieldBorder space-y-1">
                        <span className="text-xs text-secondaryText">{t('safety.passwordLength')}</span>
                        <div className="text-base font-bold text-primaryText font-mono">{t('safety.characters', { count: passwordMetrics.length })}</div>
                        <div className="text-[10px] text-secondaryText">{t('safety.nistRecommends14Chars')}</div>
                      </div>
                    </div>

                    {/* Character Variety Checklist */}
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-secondaryText mb-2">{t('safety.characterVarietyChecklist')}</h4>
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
                        <div className={`p-2 rounded border flex items-center gap-1.5 ${passwordMetrics.hasLower ? 'border-emerald-800 bg-emerald-950/20 text-emerald-300' : 'border-shieldBorder text-secondaryText'}`}>
                          {passwordMetrics.hasLower ? <Check className="w-3.5 h-3.5" /> : '✗'}{' '}{t('safety.lowercaseAZ')}
                        </div>
                        <div className={`p-2 rounded border flex items-center gap-1.5 ${passwordMetrics.hasUpper ? 'border-emerald-800 bg-emerald-950/20 text-emerald-300' : 'border-shieldBorder text-secondaryText'}`}>
                          {passwordMetrics.hasUpper ? <Check className="w-3.5 h-3.5" /> : '✗'}{' '}{t('safety.uppercaseAZ')}
                        </div>
                        <div className={`p-2 rounded border flex items-center gap-1.5 ${passwordMetrics.hasNumber ? 'border-emerald-800 bg-emerald-950/20 text-emerald-300' : 'border-shieldBorder text-secondaryText'}`}>
                          {passwordMetrics.hasNumber ? <Check className="w-3.5 h-3.5" /> : '✗'}{' '}{t('safety.numbers09')}
                        </div>
                        <div className={`p-2 rounded border flex items-center gap-1.5 ${passwordMetrics.hasSymbol ? 'border-emerald-800 bg-emerald-950/20 text-emerald-300' : 'border-shieldBorder text-secondaryText'}`}>
                          {passwordMetrics.hasSymbol ? <Check className="w-3.5 h-3.5" /> : '✗'}{' '}{t('safety.symbols')}
                        </div>
                      </div>
                    </div>

                    {passwordMetrics.containsCommon && (
                      <div className="p-3 rounded bg-statusRedBg border border-statusRedBorder text-xs text-statusRedText flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 shrink-0 text-statusRedText" />
                        <span>{t('safety.warningContainsEasilyGuessedDictionaryPatterns')}</span>
                      </div>
                    )}
                  </div>
                )}
              </Card>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: FAKE WEBSITE & SUSPICIOUS URL DETECTOR */}
      {activeTab === 'url_detector' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <Card className="p-5 border-shieldBorder bg-cardBg shadow-card space-y-4">
              <div className="pb-2 border-b border-shieldBorder">
                <h3 className="text-sm font-bold text-primaryText flex items-center gap-2">
                  <Globe className="w-4 h-4 text-emerald-400" />{' '}{t('safety.suspiciousUrlDetector')}
                </h3>
                <p className="text-xs text-secondaryText mt-0.5">{t('safety.inspectLookalikeDomainsDeceptiveSubdomainsAnd')}</p>
              </div>

              <div>
                <span className="text-xs font-semibold text-secondaryText uppercase tracking-wider block mb-1">
                  {t('safety.presetTestDomains')}
                </span>
                <div className="space-y-1.5">
                  {[
                    { name: t('safety.genuineStateBankOfIndia'), url: 'https://onlinesbi.sbi/' },
                    { name: t('safety.fakeSbiKycScam'), url: 'http://sbi-kyc-verify-portal.xyz/pan-update.php' },
                    { name: t('safety.spoofedPaypalPhish'), url: 'https://paypal.com.account-security-alert.top/verify' },
                    { name: t('safety.rawIpHosting'), url: 'http://194.26.29.112:8080/netbanking' },
                    { name: t('safety.ssrfAttackLocalhost'), url: 'http://localhost:8080/admin/api' },
                    { name: t('safety.privateIp127001'), url: 'http://127.0.0.1:5000/internal' },
                    { name: t('safety.privateSubnet19216811'), url: 'http://192.168.1.1/gateway' }
                  ].map((s, i) => (
                    <button
                      key={i}
                      onClick={() => {
                        setUrlInput(s.url);
                        handleCheckURL(s.url);
                      }}
                      className="w-full text-left p-2 rounded bg-[#DCE5D4]/60 hover:bg-secondaryBg text-xs text-primaryText border border-shieldBorder/60 flex justify-between items-center"
                    >
                      <span className="truncate">{s.name}</span>
                      <ArrowRight className="w-3 h-3 text-secondaryText shrink-0 ml-1" />
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-secondaryText uppercase tracking-wider block mb-1">
                  {t('safety.websiteUrl')}
                </label>
                <input
                  type="text"
                  className="w-full bg-inputBg border border-shieldBorder rounded px-2.5 py-2 text-xs font-mono text-primaryText placeholder-secondaryText focus:outline-none focus:border-electricCyan"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                />
              </div>

              <Button
                className="w-full"
                variant="primary"
                disabled={isCheckingURL || !urlInput.trim()}
                onClick={() => handleCheckURL()}
              >
                {isCheckingURL ? t('safety.evaluatingStructure') : t('safety.inspectUrlSafety')}
              </Button>
            </Card>

            <div className="lg:col-span-2 space-y-4">
              <Card className="p-6 border-shieldBorder bg-cardBg shadow-card space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-shieldBorder">
                  <h3 className="text-sm font-bold text-primaryText flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-400" />{' '}{t('safety.domainSafetyVerification')}
                  </h3>
                  {urlResult && (
                    <Badge variant={urlResult.verdict === 'DANGEROUS' ? 'danger' : urlResult.verdict === 'SUSPICIOUS' ? 'warning' : 'success'}>
                      {t('safety.risk100', { verdict: label(urlResult.verdict), risk_score: urlResult.risk_score })}
                    </Badge>
                  )}
                </div>

                {!urlResult ? (
                  <div className="p-12 text-center text-secondaryText space-y-2">
                    <Globe className="w-10 h-10 text-gray-600 mx-auto" />
                    <p className="text-xs">{t('safety.clickAnySampleUrlOrEnter')}</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {/* Structure Breakdown */}
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs font-mono">
                      <div className="p-2 rounded bg-cardBg border border-shieldBorder">
                        <span className="text-secondaryText block text-[10px]">{t('safety.protocol')}</span>
                        <span className={urlResult.parsed_structure.scheme === 'https' ? 'text-emerald-400' : 'text-statusRedText'}>
                          {urlResult.parsed_structure.scheme.toUpperCase()}
                        </span>
                      </div>
                      <div className="p-2 rounded bg-cardBg border border-shieldBorder">
                        <span className="text-secondaryText block text-[10px]">{t('safety.hostname')}</span>
                        <span className="text-primaryText truncate block">{urlResult.parsed_structure.hostname}</span>
                      </div>
                      <div className="p-2 rounded bg-cardBg border border-shieldBorder">
                        <span className="text-secondaryText block text-[10px]">{t('safety.rootDomain')}</span>
                        <span className="text-yellow-400 truncate block">{urlResult.parsed_structure.root_domain}</span>
                      </div>
                      <div className="p-2 rounded bg-cardBg border border-shieldBorder">
                        <span className="text-secondaryText block text-[10px]">{t('safety.ipHost')}</span>
                        <span className={urlResult.parsed_structure.is_ip_address ? 'text-statusRedText' : 'text-secondaryText'}>
                          {urlResult.parsed_structure.is_ip_address ? t('safety.yesBareIp') : t('safety.noDns')}
                        </span>
                      </div>
                    </div>

                    {/* SSRF / Private IP Protection Banner */}
                    {urlResult.flags_detected.some(f => f.factor.includes('SSRF') || f.factor.includes('Loopback') || f.factor.includes('Private')) && (
                      <div className="p-3.5 rounded-lg bg-statusRedBg border-2 border-statusRedBorder text-xs text-statusRedText flex items-start gap-3 animate-fade-in">
                        <AlertOctagon className="w-5 h-5 text-statusRedText shrink-0 mt-0.5" />
                        <div className="space-y-1">
                          <strong className="block text-statusRedText font-bold uppercase tracking-wide">
                            {t('safety.criticalSsrfInternalIntranetHostBlocked')}
                          </strong>
                          <p className="text-[11px] text-statusRedText leading-relaxed">
                            {t('safety.targetHostnameResolvesToPrivateIntranet')}
                          </p>
                        </div>
                      </div>
                    )}

                    {/* Flagged Anomaly Factors */}
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-secondaryText mb-2">
                        {t('safety.warningSigns', { count: urlResult.flags_detected.length })}
                      </h4>
                      {urlResult.flags_detected.length === 0 ? (
                        <div className="p-3 rounded bg-emerald-950/20 border border-emerald-800/40 text-xs text-emerald-300">
                          {t('safety.noProminentPhishingHeuristicsTriggeredOn')}
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {urlResult.flags_detected.map((f, i) => (
                            <div key={i} className="p-2.5 rounded bg-statusRedBg border border-statusRedBorder text-xs space-y-0.5">
                              <div className="flex items-center justify-between">
                                <span className="font-bold text-statusRedText">{f.factor}</span>
                                <Badge variant="danger">{label(f.severity)}</Badge>
                              </div>
                              <p className="text-primaryText text-[11px] leading-relaxed">{f.detail}</p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Educational HTTPS Caveat Box */}
                    <div className="p-3 rounded bg-yellow-950/20 border border-yellow-800/40 text-xs text-yellow-200 leading-relaxed">
                      {urlResult.https_caveat}
                    </div>
                  </div>
                )}
              </Card>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: 3-STAGE UPI FRAUD SHIELD */}
      {activeTab === 'upi_shield' && (
        <div className="space-y-6">
          <div className="p-4 rounded-lg bg-statusRedBg border border-statusRedBorder text-xs text-statusRedText flex items-start gap-2.5">
            <AlertOctagon className="w-5 h-5 text-statusRedText shrink-0 mt-0.5" />
            <div>
              <div className="font-bold text-sm text-statusRedText">{t('safety.theCardinalRuleOfUpi')}</div>
              <p className="mt-0.5">
                <Rich text={t('safety.enteringYourUpiPinIsStrictly')} />
              </p>
            </div>
          </div>

          <div className="flex border-b border-shieldBorder gap-2">
            {[
              { id: 'before', label: t('safety.stage1BeforePaymentPrevention') },
              { id: 'during', label: t('safety.stage2DuringTransactionVerification') },
              { id: 'after', label: t('safety.stage3AfterFraudGoldenHour') }
            ].map(stg => (
              <button
                key={stg.id}
                onClick={() => setUpiStage(stg.id as any)}
                className={`px-4 py-2 text-xs font-semibold rounded-t transition-all ${
                  upiStage === stg.id ? 'bg-[#DCE5D4] dark:bg-[#27372C] text-forestGreen border-b-2 border-forestGreen font-bold' : 'text-secondaryText hover:text-primaryText'
                }`}
              >
                {stg.label}
              </button>
            ))}
          </div>

          {upiStage === 'before' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
              <LiveScamRoom onFileComplaint={handleScamRoomComplaint} />

              <Card className="p-5 border-shieldBorder bg-cardBg shadow-card space-y-3">
                <h4 className="text-sm font-bold text-primaryText flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-blue-400" />{' '}{t('safety.interactiveUpiContextCheck')}
                </h4>
                <div>
                  <label className="text-xs text-secondaryText block mb-1">{t('safety.transactionDirection')}</label>
                  <select
                    className="w-full bg-inputBg border border-shieldBorder rounded p-2 text-xs text-primaryText placeholder-secondaryText"
                    value={transactionDirection}
                    onChange={(e) => setTransactionDirection(e.target.value as any)}
                  >
                    <option value="receiving">{t('safety.iAmReceivingMoneyEG')}</option>
                    <option value="sending">{t('safety.iAmSendingMoney')}</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs text-secondaryText block mb-1">{t('safety.messageOrVpaSnippet')}</label>
                  <input
                    type="text"
                    placeholder={t('safety.eGScanQrToAccept')}
                    className="w-full bg-inputBg border border-shieldBorder rounded p-2 text-xs font-mono text-primaryText placeholder-secondaryText"
                    value={vpaMessage}
                    onChange={(e) => setVpaMessage(e.target.value)}
                  />
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="isKnownContactCheck"
                    checked={isKnownContact}
                    onChange={(e) => setIsKnownContact(e.target.checked)}
                    className="rounded bg-cardBg border-shieldBorder text-emerald-600 focus:ring-0"
                  />
                  <label htmlFor="isKnownContactCheck" className="text-xs text-secondaryText select-none">
                    {t('safety.recipientIsInMySavedPhone')}
                  </label>
                </div>
                <Button 
                  className="w-full" 
                  size="sm" 
                  variant="primary" 
                  disabled={isAnalyzingUPI}
                  onClick={handleAnalyzeUPI}
                >
                  {isAnalyzingUPI ? t('safety.evaluatingRules') : t('safety.analyzePaymentSafety')}
                </Button>

                {upiResult && (
                  <div className="p-3 rounded bg-statusRedBg border border-statusRedBorder text-xs text-statusRedText space-y-2">
                    <div className="font-bold">{label(upiResult.risk_verdict)}</div>
                    <p>{upiResult.primary_warning}</p>
                    <div className="pt-1">
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => {
                          setComplaintType('UPI Payment Fraud');
                          setSuspectVpa(vpaMessage || 'quickrefunder99@okaxis');
                          setComplaintDescription(t('safety.suspiciousUpiTransactionAttemptWarning', { vpaMessage: vpaMessage || t('safety.flaggedVpa'), primary_warning: upiResult.primary_warning }));
                          setActiveTab('file_complaint');
                        }}
                        className="w-full text-xs gap-1.5"
                      >
                        <ShieldAlert className="w-3.5 h-3.5" />{' '}{t('safety.fileOfficialUpiFraudReport')}
                      </Button>
                    </div>
                  </div>
                )}
              </Card>
            </div>
          )}

          {upiStage === 'during' && (
            <Card className="p-6 border-shieldBorder bg-cardBg shadow-card space-y-4">
              <h4 className="text-sm font-bold text-primaryText">{t('safety.duringPaymentStopIfYouSee')}</h4>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                <div className="p-3.5 rounded bg-cardBg border border-shieldBorder space-y-1">
                  <div className="font-bold text-statusRedText">{t('safety.pinPromptOnReceive')}</div>
                  <p className="text-secondaryText">{t('safety.ifYourUpiAppPromptsEnter')}</p>
                </div>
                <div className="p-3.5 rounded bg-cardBg border border-shieldBorder space-y-1">
                  <div className="font-bold text-yellow-400">{t('safety.remoteScreenSharingApp')}</div>
                  <p className="text-secondaryText">{t('safety.neverInstallAnydeskTeamviewerOrRustdesk')}</p>
                </div>
                <div className="p-3.5 rounded bg-cardBg border border-shieldBorder space-y-1">
                  <div className="font-bold text-blue-400">{t('safety.collectRequestDisguisedAsToken')}</div>
                  <p className="text-secondaryText">{t('safety.scammersSendCollectRequestsOf50')}</p>
                </div>
              </div>
            </Card>
          )}

          {upiStage === 'after' && (
            <Card className="p-6 border-shieldBorder bg-cardBg shadow-card space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-shieldBorder">
                <h4 className="text-sm font-bold text-primaryText flex items-center gap-2">
                  <PhoneCall className="w-4 h-4 text-statusRedText" />{' '}{t('safety.theGoldenHourProtocolFirst60')}
                </h4>
                <Badge variant="danger">{t('safety.actImmediately')}</Badge>
              </div>
              <p className="text-xs text-primaryText leading-relaxed">
                {t('safety.ifMoneyWasDebitedWithoutAuthorization')}
              </p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                <div className="p-4 rounded bg-statusRedBg border border-statusRedBorder text-statusRedText space-y-2">
                  <span className="font-bold text-sm block">{t('safety.1Call1930Helpline')}</span>
                  <p><Rich text={t('safety.dialTheNationalCybercrimeReportingPortal')} /></p>
                </div>
                <div className="p-4 rounded bg-cardBg border border-shieldBorder text-primaryText space-y-2">
                  <span className="font-bold text-sm block">{t('safety.2FileFormalEFir')}</span>
                  <p><Rich text={t('safety.visitCybercrimeGovInWithin24')} /></p>
                </div>
                <div className="p-4 rounded bg-cardBg border border-shieldBorder text-primaryText space-y-2">
                  <span className="font-bold text-sm block">{t('safety.3BlockBankAccount')}</span>
                  <p>{t('safety.callYourBanks24x7TollFree')}</p>
                </div>
              </div>
            </Card>
          )}
        </div>
      )}

      {/* TAB: DEEPFAKE IMAGE SCREENING */}
      {activeTab === 'deepfake_screen' && (
        <div className="space-y-6">
          <Card className="p-6 border-shieldBorder bg-cardBg shadow-card space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between pb-4 border-b border-shieldBorder gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <ImageIcon className="w-6 h-6 text-purple-400" />
                  <h3 className="text-lg font-bold text-primaryText">{t('safety.forensicDeepfakeImageScreening')}</h3>
                </div>
                <p className="text-xs text-secondaryText mt-1">
                  {t('safety.inspectSuspectedAiGeneratedImageryAnd')}
                </p>
              </div>
              <Badge variant="outline" className="border-purple-500/40 text-purple-300">
                {t('safety.probabilisticHeuristicScreening')}
              </Badge>
            </div>

            {/* Presets & File Upload Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="space-y-4">
                <div className="p-4 bg-cardBg border border-shieldBorder rounded-xl space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-secondaryText">
                    {t('safety.uploadImageToScreen')}
                  </h4>
                  <p className="text-xs text-secondaryText">
                    {t('safety.supportsJpgPngWebpAndBmp')}
                  </p>
                  <FilePicker
                    accept="image/*"
                    file={deepfakeFile}
                    onChange={e => {
                      const f = e.target.files?.[0];
                      if (f) {
                        setDeepfakeFile(f);
                        setDeepfakeResult(null);
                      }
                    }}
                  />
                  <Button
                    variant="primary"
                    size="sm"
                    className="w-full"
                    disabled={!deepfakeFile || isScreeningDeepfake}
                    onClick={() => handleScreenDeepfake()}
                  >
                    {isScreeningDeepfake ? (
                      <span className="flex items-center justify-center gap-2">
                        <RefreshCw className="w-4 h-4 animate-spin" />{' '}{t('safety.screeningSensorCompressionArtifacts')}
                      </span>
                    ) : (
                      t('safety.executeDeepfakeScreening')
                    )}
                  </Button>
                </div>

                <div className="p-4 bg-cardBg border border-shieldBorder rounded-xl space-y-2 text-xs">
                  <span className="font-semibold text-primaryText block">{t('safety.commonDeepfakeIndicators')}</span>
                  <ul className="text-secondaryText text-[11px] space-y-1 list-disc list-inside">
                    <li>{t('safety.unnaturalPupilReflectionsAsymmetricalIrisGeometry')}</li>
                    <li>{t('safety.warpsOrBlurredSkinBoundariesAround')}</li>
                    <li>{t('safety.missingCameraHardwareExifTagsMake')}</li>
                    <li>{t('safety.flatCompressionPlanesInErrorLevel')}</li>
                  </ul>
                </div>
              </div>

              {/* Result Diagnostics */}
              <div className="lg:col-span-2">
                {deepfakeResult ? (
                  <div className="p-5 bg-cardBg border border-shieldBorder rounded-xl space-y-5 animate-fade-in text-xs font-mono">
                    {/* Header Verdict */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-shieldBorder">
                      <div>
                        <span className="text-secondaryText text-[10px] uppercase block">{t('safety.automatedVerdict')}</span>
                        <div className="text-lg font-bold text-primaryText flex items-center gap-2 mt-0.5">
                          <Badge
                            variant={
                              deepfakeResult.verdict === 'AI-generated'
                                ? 'danger'
                                : deepfakeResult.verdict === 'likely manipulated'
                                ? 'warning'
                                : deepfakeResult.verdict === 'inconclusive'
                                ? 'neutral'
                                : 'success'
                            }
                            className="text-xs px-2.5 py-1"
                          >
                            {label(deepfakeResult.verdict)}
                          </Badge>
                        </div>
                      </div>
                      <div className="sm:text-right">
                        <span className="text-secondaryText text-[10px] uppercase block">{t('safety.heuristicScreeningTier')}</span>
                        <span className="text-sm font-bold text-indigo-400">
                          {deepfakeResult.confidence_score > 0
                            ? `${(deepfakeResult.confidence_score * 100).toFixed(0)}% (${label(deepfakeResult.confidence_tier)})`
                            : t('safety.heuristicTier', { confidence_tier: label(deepfakeResult.confidence_tier) })}
                        </span>
                      </div>
                    </div>

                    {/* Metadata & ELA Grid */}
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                      <div className="p-3 bg-cardBg rounded border border-shieldBorder">
                        <span className="text-secondaryText text-[10px] block uppercase">{t('safety.dimensions')}</span>
                        <strong className="text-primaryText text-xs block">
                          {deepfakeResult.dimensions?.width} × {deepfakeResult.dimensions?.height}
                        </strong>
                        <span className="text-secondaryText text-[10px]">{t('safety.container', { format: deepfakeResult.format })}</span>
                      </div>

                      <div className="p-3 bg-cardBg rounded border border-shieldBorder">
                        <span className="text-secondaryText text-[10px] block uppercase">{t('safety.fileSize')}</span>
                        <strong className="text-primaryText text-xs block">
                          {t('safety.kb', { file_size_bytes: (deepfakeResult.file_size_bytes / 1024).toFixed(1) })}
                        </strong>
                        <span className="text-secondaryText text-[10px] truncate block">{deepfakeResult.filename}</span>
                      </div>

                      <div className="p-3 bg-cardBg rounded border border-shieldBorder">
                        <span className="text-secondaryText text-[10px] block uppercase">{t('safety.elaVariance')}</span>
                        <strong className="text-statusYellowText text-xs block">
                          {deepfakeResult.ela_variance?.toFixed(2)}
                        </strong>
                        <span className="text-secondaryText text-[10px]">
                          {deepfakeResult.ela_variance > 38 ? t('safety.spliceAnomaly') : deepfakeResult.ela_variance < 3 ? t('safety.syntheticFlat') : t('safety.naturalSensor')}
                        </span>
                      </div>

                      <div className="p-3 bg-cardBg rounded border border-shieldBorder">
                        <span className="text-secondaryText text-[10px] block uppercase">{t('safety.provenanceTags')}</span>
                        <strong className="text-emerald-400 text-xs block">
                          {t('safety.found', { metadata_tags_found: deepfakeResult.metadata_tags_found?.length || 0 })}
                        </strong>
                        <span className="text-secondaryText text-[10px]">
                          {deepfakeResult.metadata_tags_found?.length > 0 ? t('safety.tagsExtracted') : t('safety.strippedNone')}
                        </span>
                      </div>
                    </div>

                    {/* Provenance Tags Details */}
                    {deepfakeResult.metadata_tags_found && deepfakeResult.metadata_tags_found.length > 0 && (
                      <div className="p-3 bg-cardBg rounded border border-shieldBorder space-y-1">
                        <span className="text-secondaryText text-[10px] uppercase block font-sans font-bold">{t('safety.identifiedContainerMetadata')}</span>
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {deepfakeResult.metadata_tags_found.map((tag: string, i: number) => (
                            <span key={i} className="px-2 py-0.5 rounded bg-[#FAF5FF] text-[11px] text-[#6B46C1] border border-shieldBorder">
                              {tag}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Observed Anomalies */}
                    <div className="space-y-2">
                      <span className="text-secondaryText text-[10px] uppercase block font-sans font-bold">
                        {t('safety.observedForensicAnomaliesHeuristicFindings')}
                      </span>
                      <div className="space-y-1.5">
                        {deepfakeResult.observed_anomalies?.map((anom: string, i: number) => (
                          <div key={i} className="p-2.5 bg-cardBg rounded border border-shieldBorder text-primaryText text-xs leading-relaxed flex items-start gap-2">
                            <span className="text-purple-400 font-bold">•</span>
                            <span>{anom}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Honest Forensic Disclaimer */}
                    <div className="p-3 bg-statusYellowBg border border-statusYellowBorder rounded-lg text-statusYellowText text-[11px] leading-relaxed font-sans">
                      <div className="flex items-center gap-1.5 font-bold text-statusYellowText mb-0.5">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>{t('safety.investigativeEthicsAdmissibilityDisclaimer')}</span>
                      </div>
                      {deepfakeResult.disclaimer}
                    </div>
                  </div>
                ) : (
                  <div className="p-12 text-center text-secondaryText border border-shieldBorder rounded-xl bg-cardBg space-y-3">
                    <ImageIcon className="w-12 h-12 text-gray-700 mx-auto" />
                    <div className="text-sm font-semibold text-secondaryText">{t('safety.noImageScreenedYet')}</div>
                    <p className="text-xs text-secondaryText max-w-sm mx-auto">
                      {t('safety.selectOrDropAPhotographicFile')}
                    </p>
                  </div>
                )}
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* TAB: VOICE CLONING / SYNTHETIC AUDIO SCREENING */}
      {activeTab === 'audio_screen' && (
        <div className="space-y-6">
          <Card className="p-6 border-shieldBorder bg-cardBg shadow-card space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between pb-4 border-b border-shieldBorder gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <Mic className="w-6 h-6 text-statusRedText" />
                  <h3 className="text-lg font-bold text-primaryText">{t('safety.voiceCloneCheckExperimental')}</h3>
                </div>
                <p className="text-xs text-secondaryText mt-1">
                  {t('safety.looksForUnusualSilenceAndLoudness')}
                </p>
              </div>
              <Badge variant="outline" className="border-statusRedBorder text-statusRedText">
                {t('safety.experimental')}
              </Badge>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="space-y-4">
                <div className="p-4 bg-cardBg border border-shieldBorder rounded-xl space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-secondaryText">
                    {t('safety.uploadAudioRecording')}
                  </h4>
                  <p className="text-xs text-secondaryText">
                    {t('safety.uploadA16BitWavRecording')}
                  </p>
                  <FilePicker
                    accept="audio/*"
                    file={audioFile}
                    onChange={e => {
                      const f = e.target.files?.[0];
                      if (f) {
                        setAudioFile(f);
                        setAudioResult(null);
                      }
                    }}
                  />
                  <Button
                    variant="primary"
                    size="sm"
                    className="w-full"
                    disabled={!audioFile || isScreeningAudio}
                    onClick={() => handleScreenAudio()}
                  >
                    {isScreeningAudio ? (
                      <span className="flex items-center justify-center gap-2">
                        <RefreshCw className="w-4 h-4 animate-spin" />{' '}{t('safety.checking')}
                      </span>
                    ) : (
                      t('safety.analyzeAudioRecording')
                    )}
                  </Button>
                </div>

                <div className="p-4 bg-cardBg border border-shieldBorder rounded-xl space-y-2 text-xs">
                  <span className="font-semibold text-statusRedText block">{t('safety.criticalEmergencyAdvice')}</span>
                  <p className="text-primaryText text-[11px] leading-relaxed">
                    {t('safety.ifYouReceiveAFranticCall')}
                  </p>
                  <ul className="text-secondaryText text-[11px] space-y-1 list-disc list-inside">
                    <li><strong>{t('safety.hangUpImmediately')}</strong></li>
                    <li>{t('safety.callBackDirectlyOnTheirKnown')}</li>
                    <li>{t('safety.askAPreArrangedFamilySafe')}</li>
                  </ul>
                </div>
              </div>

              {/* Result Diagnostics */}
              <div className="lg:col-span-2">
                {audioResult ? (
                  <div className="p-5 bg-cardBg border border-shieldBorder rounded-xl space-y-5 animate-fade-in text-xs font-mono">
                    {/* Header Verdict */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-shieldBorder">
                      <div>
                        <span className="text-secondaryText text-[10px] uppercase block">{t('safety.experimentalResult')}</span>
                        <div className="text-lg font-bold text-primaryText flex items-center gap-2 mt-0.5">
                          <Badge
                            variant={audioResult.flagged ? 'warning' : 'neutral'}
                            className="text-xs px-2.5 py-1"
                          >
                            {label(audioResult.verdict)}
                          </Badge>
                        </div>
                      </div>
                    </div>

                    {/* Audio Metrics */}
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                      <div className="p-3 bg-cardBg rounded border border-shieldBorder">
                        <span className="text-secondaryText text-[10px] block uppercase">{t('safety.duration')}</span>
                        <strong className="text-primaryText text-xs block">
                          {audioResult.duration_seconds ?? 'N/A'} s
                        </strong>
                        <span className="text-secondaryText text-[10px]">{t('safety.channelS', { channels: audioResult.channels ?? 'N/A' })}</span>
                      </div>

                      <div className="p-3 bg-cardBg rounded border border-shieldBorder">
                        <span className="text-secondaryText text-[10px] block uppercase">{t('safety.sampleRate')}</span>
                        <strong className="text-primaryText text-xs block">
                          {t('safety.hz', { sample_rate: audioResult.sample_rate ?? 'N/A' })}
                        </strong>
                        <span className="text-secondaryText text-[10px]">{t('safety.acousticBandwidth')}</span>
                      </div>

                      <div className="p-3 bg-cardBg rounded border border-shieldBorder">
                        <span className="text-secondaryText text-[10px] block uppercase">{t('safety.silenceRatio')}</span>
                        <strong className="text-statusYellowText text-xs block">
                          {audioResult.silence_ratio != null ? `${(audioResult.silence_ratio * 100).toFixed(1)}%` : 'N/A'}
                        </strong>
                        <span className="text-secondaryText text-[10px]">{t('safety.pauseDensity')}</span>
                      </div>

                      <div className="p-3 bg-cardBg rounded border border-shieldBorder">
                        <span className="text-secondaryText text-[10px] block uppercase">{t('safety.containerSize')}</span>
                        <strong className="text-indigo-300 text-xs block">
                          {t('safety.kb', { file_size_bytes: (audioResult.file_size_bytes / 1024).toFixed(1) })}
                        </strong>
                        <span className="text-secondaryText text-[10px] truncate block">{audioResult.filename}</span>
                      </div>
                    </div>

                    {/* Checks Performed */}
                    {audioResult.acoustic_checks?.length > 0 && (
                      <div className="p-3 bg-cardBg rounded border border-shieldBorder space-y-1.5">
                        <span className="text-secondaryText text-[10px] uppercase block font-sans font-bold">
                          {t('safety.checksPerformed')}
                        </span>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1 font-sans text-xs">
                          {audioResult.acoustic_checks.map((chk: string, i: number) => (
                            <div key={i} className="flex items-center gap-2 text-primaryText">
                              <CheckCircle className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                              <span>{chk}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Observed Anomalies */}
                    <div className="space-y-2">
                      <span className="text-secondaryText text-[10px] uppercase block font-sans font-bold">
                        {t('safety.observations')}
                      </span>
                      <div className="space-y-1.5">
                        {audioResult.observed_anomalies?.map((anom: string, i: number) => (
                          <div key={i} className="p-2.5 bg-cardBg rounded border border-shieldBorder text-primaryText text-xs leading-relaxed flex items-start gap-2">
                            <span className="text-statusRedText font-bold">•</span>
                            <span>{anom}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Honest Acoustic Disclaimer */}
                    <div className="p-3 bg-statusYellowBg border border-statusYellowBorder rounded-lg text-statusYellowText text-[11px] leading-relaxed font-sans">
                      <div className="flex items-center gap-1.5 font-bold mb-0.5">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>{t('safety.experimentalCheck')}</span>
                      </div>
                      {audioResult.disclaimer}
                    </div>
                  </div>
                ) : (
                  <div className="p-12 text-center text-secondaryText border border-shieldBorder rounded-xl bg-cardBg space-y-3">
                    <Mic className="w-12 h-12 text-gray-700 mx-auto" />
                    <div className="text-sm font-semibold text-secondaryText">{t('safety.noAudioRecordingAnalyzed')}</div>
                    <p className="text-xs text-secondaryText max-w-sm mx-auto">
                      {t('safety.uploadAnAudioFileOnThe')}
                    </p>
                  </div>
                )}
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* TAB 5: CYBER AWARENESS GAME. Only hidden, so switching tabs doesn't lose a quiz in progress. */}
      <div hidden={activeTab !== 'game'}>
        <AwarenessQuiz />
      </div>

      {/* TAB 6: DEEPFAKE AWARENESS GUIDE */}
      {activeTab === 'deepfake_guide' && (
        <div className="space-y-6">
          <Card className="p-6 border-shieldBorder bg-cardBg shadow-card space-y-4">
            <div className="flex items-center gap-2 pb-2 border-b border-shieldBorder">
              <Zap className="w-5 h-5 text-yellow-400" />
              <h3 className="text-base font-bold text-primaryText">{t('safety.citizenGuideToSpottingDeepfakesAi')}</h3>
            </div>
            <p className="text-xs text-primaryText leading-relaxed">
              {t('safety.cyberExtortionistsAreIncreasinglyUsing3')}
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div className="p-4 rounded bg-cardBg border border-shieldBorder space-y-2">
                <div className="font-bold text-yellow-400 text-sm">{t('safety.1TheFamilySafeWord')}</div>
                <p className="text-secondaryText">
                  {t('safety.agreeOnAPrivateOfflineSecret')}
                </p>
              </div>
              <div className="p-4 rounded bg-cardBg border border-shieldBorder space-y-2">
                <div className="font-bold text-emerald-400 text-sm">{t('safety.2The30SecondPauseCall')}</div>
                <p className="text-secondaryText">
                  {t('safety.neverTransferMoneyInAState')}
                </p>
              </div>
              <div className="p-4 rounded bg-cardBg border border-shieldBorder space-y-2">
                <div className="font-bold text-blue-400 text-sm">{t('safety.3VisualAudioGlitchSpotting')}</div>
                <p className="text-secondaryText">
                  {t('safety.lookForUnnaturalTeethRenderingEye')}
                </p>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* TAB 7: CITIZEN SAVED REPORTS */}
      {activeTab === 'my_cases' && (
        <div className="space-y-4">
          <h3 className="text-sm font-bold uppercase tracking-wider text-primaryText">
            {t('safety.mySavedReportsIncidentHistory', { count: myCases.length })}
          </h3>
          {myCases.length === 0 ? (
            <Card className="p-12 text-center text-secondaryText">
              <FolderHeart className="w-8 h-8 mx-auto mb-2 text-gray-600" />
              {t('safety.noSavedSafetyReportsYetScan')}
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {myCases.map(c => (
                <Card key={c.id} className="p-4 border-shieldBorder bg-cardBg shadow-card space-y-2">
                  <div className="flex justify-between items-start">
                    <span className="text-xs font-mono text-emerald-400">{c.case_number}</span>
                    <Badge variant={c.severity === 'critical' ? 'danger' : 'warning'}>{label(c.severity)}</Badge>
                  </div>
                  <h4 className="text-sm font-semibold text-primaryText">{c.title}</h4>
                  <p className="text-xs text-secondaryText line-clamp-2">{c.description}</p>
                  <div className="text-[10px] text-secondaryText pt-1 border-t border-shieldBorder">
                    {t('safety.logged', { date: new Date(c.created_at).toLocaleDateString(dateLocale()) })}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
