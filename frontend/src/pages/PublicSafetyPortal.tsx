import React, { useState, useEffect } from 'react';
import { 
  ShieldCheck, 
  AlertTriangle, 
  PhoneCall, 
  CreditCard, 
  ArrowRight, 
  Sparkles, 
  FolderHeart, 
  Lock, 
  Key, 
  Globe, 
  Eye, 
  EyeOff, 
  Award, 
  CheckCircle, 
  RotateCcw, 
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
import { Button } from '../components/ui/Button';
import { BrandLogo } from '../components/ui/BrandLogo';
import { CaseConversationThread } from '../components/cases/CaseConversationThread';
import { ScamResult, UPISafetyResult, Case, URLCheckResult, GameLevel, GameEvaluationResult } from '../types';
import { useAuth } from '../context/AuthContext';

export const PublicSafetyPortal: React.FC = () => {
  const { user, isAuthenticated } = useAuth();
  const [activeTab, setActiveTab] = useState<'scam_checker' | 'password_strength' | 'url_detector' | 'upi_shield' | 'deepfake_screen' | 'audio_screen' | 'game' | 'deepfake_guide' | 'my_cases' | 'file_complaint' | 'track_complaint'>('scam_checker');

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
  const [checkedChecklist, setCheckedChecklist] = useState<Record<number, boolean>>({});

  // Playable Cyber Awareness Game State
  const [gameLevels, setGameLevels] = useState<GameLevel[]>([]);
  const [currentGameIdx, setCurrentGameIdx] = useState(0);
  const [userGameAnswers, setUserGameAnswers] = useState<Record<string, string>>({});
  const [selectedGameChoice, setSelectedGameChoice] = useState<string | null>(null);
  const [showHint, setShowHint] = useState(false);
  const [gameFinished, setGameFinished] = useState(false);
  const [gameEvaluation, setGameEvaluation] = useState<GameEvaluationResult | null>(null);

  // Citizen Saved Cases
  const [myCases, setMyCases] = useState<Case[]>([]);

  useEffect(() => {
    fetchGameLevels();
    fetchMyCases();
    // Initialize default password evaluation
    evaluatePassword('');
  }, []);

  useEffect(() => {
    if (isAuthenticated) {
      fetchCitizenComplaints();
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

  const fetchGameLevels = async () => {
    try {
      const data = await apiRequest<GameLevel[]>('/safety/game/levels');
      setGameLevels(data);
    } catch (err) {
      console.error('Failed to load game levels:', err);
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
      alert('Please fill in your name and a description of the incident.');
      return;
    }
    if (!consentDeclaration) {
      alert('Mandatory consent declaration must be accepted to submit an official complaint.');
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
      alert(err.message || 'Failed to submit complaint');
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
      // First try the enhanced citizen tracking endpoint
      try {
        const res = await apiRequest<any>(`/complaints/${encodeURIComponent(ref.trim())}/tracking`);
        setTrackedComplaint(res);
        return;
      } catch {
        // Fallback to standard endpoint
        const fallbackRes = await apiRequest<any>(`/complaints/${encodeURIComponent(ref.trim())}`);
        setTrackedComplaint(fallbackRes);
      }
    } catch (err: any) {
      setTrackError(err.message || 'Complaint not found. Verify your reference ID.');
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
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: formData
      });

      if (!res.ok) {
        throw new Error('Failed to attach evidence');
      }

      setEvidenceUploadSuccess('Supplementary evidence uploaded and SHA-256 seal computed.');
      setSupplementaryFile(null);
      setEvidenceDescription('');
      // Refresh tracking
      await handleTrackComplaint(trackedComplaint.reference_id);
    } catch (err: any) {
      alert(err.message || 'Evidence upload failed');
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
      alert(err.message || 'URL inspection failed');
    } finally {
      setIsCheckingURL(false);
    }
  };

  // ----------------------------------------------------
  // Scam Message Scanner
  // ----------------------------------------------------
  const handleScanMessage = async () => {
    if (!messageText.trim()) return;
    setIsScanning(true);
    setScanResult(null);
    try {
      const res = await apiRequest<ScamResult>('/safety/scan', {
        method: 'POST',
        body: JSON.stringify({
          message_text: messageText,
          source_channel: 'text',
          save_to_cases: saveToCases
        })
      });
      setScanResult(res);
      if (saveToCases) fetchMyCases();
    } catch (err: any) {
      alert(err.message || 'Scan failed');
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
      alert('Please select an image file to screen.');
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
      alert(err.message || 'Deepfake screening failed');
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
      alert('Please select an audio recording to screen.');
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
      alert(err.message || 'Synthetic audio screening failed');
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
      alert(err.message || 'UPI analysis failed');
    } finally {
      setIsAnalyzingUPI(false);
    }
  };

  // ----------------------------------------------------
  // Cyber Awareness Game Handlers
  // ----------------------------------------------------
  const handleSelectGameOption = (optionId: string) => {
    if (selectedGameChoice) return;
    setSelectedGameChoice(optionId);
    const lvl = gameLevels[currentGameIdx];
    const newAnswers = { ...userGameAnswers, [lvl.level.toString()]: optionId };
    setUserGameAnswers(newAnswers);
  };

  const handleNextGameLevel = async () => {
    if (currentGameIdx < gameLevels.length - 1) {
      setCurrentGameIdx(prev => prev + 1);
      setSelectedGameChoice(null);
      setShowHint(false);
    } else {
      // Evaluate Game
      try {
        const res = await apiRequest<GameEvaluationResult>('/safety/game/evaluate', {
          method: 'POST',
          body: JSON.stringify({ answers: userGameAnswers })
        });
        setGameEvaluation(res);
        setGameFinished(true);
      } catch (err: any) {
        alert(err.message || 'Evaluation failed');
      }
    }
  };

  const handleResetGame = () => {
    setCurrentGameIdx(0);
    setUserGameAnswers({});
    setSelectedGameChoice(null);
    setShowHint(false);
    setGameFinished(false);
    setGameEvaluation(null);
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between pb-4 border-b border-shieldBorder gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <BrandLogo size="xs" showTagline={false} />
            <span className="text-secondaryText/40">•</span>
            <Badge variant="success">Free Public Citizen Utility</Badge>
          </div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-7 h-7 text-emerald-500" />
            <h1 className="text-2xl font-brand font-extrabold tracking-tight text-primaryText">AI Public Cyber Safety Portal</h1>
          </div>
          <p className="text-secondaryText text-sm mt-1">
            Empowering citizens against digital fraud, UPI collect traps, phishing URLs, and deceptive social engineering.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <a
            href="tel:1930"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600/20 text-red-400 border border-red-500/40 text-xs font-bold hover:bg-red-600/30 transition-colors"
          >
            <PhoneCall className="w-3.5 h-3.5" /> Helpline: 1930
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
                  <h3 className="text-sm font-bold text-[#1B3322] dark:text-[#E2EDE3]">
                    Welcome, {user.full_name || 'Complainant'}
                  </h3>
                  <Badge variant="cyan" className="text-[10px]">
                    Verified Citizen Session
                  </Badge>
                </div>
                <p className="text-xs text-[#5E7262] dark:text-[#8FA192] font-mono mt-0.5">
                  Complainant Mobile: +91 {user.mobile_number || 'N/A'} {user.email && `• ${user.email}`}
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
                <FileText className="w-3.5 h-3.5 mr-1 text-[#3D5A45]" /> File New Incident
              </Button>
            </div>
          </div>

          {/* List of Registered Complaints */}
          <div className="pt-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#1B3322] dark:text-[#E2EDE3] uppercase tracking-wider">
                My Registered Cybercrime Complaints ({citizenComplaints.length})
              </span>
              {isLoadingComplaints && (
                <span className="text-xs text-[#5E7262] font-mono animate-pulse">Syncing complaints...</span>
              )}
            </div>

            {citizenComplaints.length === 0 ? (
              <div className="p-4 rounded-xl border border-dashed border-[#CFD8CC] dark:border-[#2E3E30] text-center text-xs text-[#5E7262]">
                No active cybercrime complaints registered under mobile +91 {user.mobile_number}.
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
                          {c.citizen_status || c.status || 'Active'}
                        </Badge>
                      </div>
                      <div className="font-bold text-[#1B3322] dark:text-[#E2EDE3] truncate">
                        {c.incident_type || c.category || 'Cybercrime Report'}
                      </div>
                      <div className="flex items-center justify-between mt-2 text-[11px] text-[#5E7262] dark:text-[#8FA192]">
                        <span>Loss: ₹{c.financial_loss_amount?.toLocaleString() || '0'}</span>
                        <span className="text-[#3D5A45] dark:text-[#8BB094] font-semibold hover:underline flex items-center gap-1">
                          Track & Dialogue <ArrowRight className="w-3 h-3" />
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
          <span>File Cybercrime Complaint</span>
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
          <span>Track My Complaint</span>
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
          <span>AI Scam & Phishing Checker</span>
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
          <span>Password Strength Analyser</span>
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
          <span>Fake Website & URL Detector</span>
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
          <span>3-Stage UPI Fraud Shield</span>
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
          <span>Deepfake Image Screening</span>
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
          <span>Voice Cloning Screening</span>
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
          <span>Cyber Awareness Game</span>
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
          <span>Deepfake & Voice Guide</span>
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
          <span>My Safety Reports ({myCases.length})</span>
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
                    Formal Cybercrime Incident Report
                  </h3>
                  <p className="text-xs text-secondaryText mt-0.5">
                    Submissions are transmitted directly to the Law Enforcement Incident Response Queue.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={loadJobScamDemoComplaint}
                    className="text-xs gap-1.5"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                    Pre-fill Cyber Defense Demo (Job Scam)
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={loadForensicsDemoComplaint}
                    className="text-xs gap-1.5 bg-[#E6F4F1] dark:bg-[#132A26] border-[#0F766E]/40 text-[#0F766E] dark:text-[#2DD4BF]"
                  >
                    <Microscope className="w-3.5 h-3.5 text-[#0F766E]" />
                    Pre-fill Digital Forensics Demo (Altered Image)
                  </Button>
                </div>
              </div>

              {submittedComplaint ? (
                <div className="p-6 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-center space-y-4">
                  <div className="w-12 h-12 mx-auto rounded-full bg-emerald-500/20 text-emerald-500 flex items-center justify-center">
                    <CheckCircle className="w-6 h-6" />
                  </div>
                  <div>
                    <h4 className="text-lg font-bold text-primaryText">Complaint Successfully Registered</h4>
                    <p className="text-xs text-secondaryText mt-1">Your official cybercrime incident reference number is:</p>
                    <div className="text-2xl font-mono font-bold text-emerald-500 mt-2 select-all">
                      {submittedComplaint.reference_id}
                    </div>
                  </div>
                  <p className="text-xs text-primaryText max-w-md mx-auto">
                    Please retain this reference number. Our cyber defense triage unit has logged this incident and correlated suspect indicators across regional jurisdictions.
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
                      Track Status & Open Dialogue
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
                      File Another Report
                    </Button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmitComplaint} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs font-semibold text-secondaryText uppercase tracking-wider block mb-1">
                        Incident Classification
                      </label>
                      <select
                        value={complaintType}
                        onChange={(e) => setComplaintType(e.target.value)}
                        className="w-full bg-inputBg border border-shieldBorder rounded px-3 py-2 text-xs text-primaryText focus:outline-none focus:border-electricCyan"
                      >
                        <option value="Job / Recruitment Fraud">Job / Recruitment Advance-Fee Fraud</option>
                        <option value="UPI Payment Fraud">UPI Collect / QR Code Payment Trap</option>
                        <option value="Phishing / Deceptive Message">Phishing / SMS / WhatsApp Social Engineering</option>
                        <option value="Steganographic / Covert Malware">Steganographic Carrier / Covert Malware Exfil</option>
                        <option value="Deepfake Extortion / Impersonation">Deepfake Video / Voice Clone Extortion</option>
                        <option value="Identity Theft / SIM Swap">Identity Theft / Unauthorized SIM Swap</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-secondaryText uppercase tracking-wider block mb-1">
                        Complainant Full Name *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Rahul Verma"
                        value={victimName}
                        onChange={(e) => setVictimName(e.target.value)}
                        className="w-full bg-inputBg border border-shieldBorder rounded px-3 py-2 text-xs text-primaryText focus:outline-none focus:border-electricCyan"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs font-semibold text-secondaryText uppercase tracking-wider block mb-1">
                        Contact Phone (Victim)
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
                        Contact Email (Victim)
                      </label>
                      <input
                        type="email"
                        placeholder="e.g. rahul.verma@example.com"
                        value={contactEmail}
                        onChange={(e) => setContactEmail(e.target.value)}
                        className="w-full bg-inputBg border border-shieldBorder rounded px-3 py-2 text-xs text-primaryText focus:outline-none focus:border-electricCyan"
                      />
                    </div>
                  </div>

                  <div className="p-3.5 rounded bg-secondaryBg/40 border border-shieldBorder space-y-3">
                    <span className="text-xs font-bold uppercase tracking-wider text-primaryText flex items-center gap-1.5">
                      <ShieldAlert className="w-3.5 h-3.5 text-amber-500" />
                      Known Suspect Indicators (If Known)
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="text-[11px] text-secondaryText block mb-1">Suspect Phone / WhatsApp</label>
                        <input
                          type="text"
                          placeholder="+91 98765 01234"
                          value={suspectPhone}
                          onChange={(e) => setSuspectPhone(e.target.value)}
                          className="w-full bg-inputBg border border-shieldBorder rounded px-2.5 py-1.5 text-xs text-primaryText font-mono"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] text-secondaryText block mb-1">Suspect UPI ID / VPA</label>
                        <input
                          type="text"
                          placeholder="quickrefunder99@okaxis"
                          value={suspectVpa}
                          onChange={(e) => setSuspectVpa(e.target.value)}
                          className="w-full bg-inputBg border border-shieldBorder rounded px-2.5 py-1.5 text-xs text-primaryText font-mono"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] text-secondaryText block mb-1">Suspect URL / Domain</label>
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
                        Incident Date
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
                        Incident Discovery Date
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
                        Payment / Transaction Mode
                      </label>
                      <select
                        value={paymentMode}
                        onChange={(e) => setPaymentMode(e.target.value)}
                        className="w-full bg-inputBg border border-shieldBorder rounded px-3 py-2 text-xs text-primaryText focus:outline-none focus:border-electricCyan"
                      >
                        <option value="UPI">UPI / QR Code</option>
                        <option value="Net Banking">Net Banking (IMPS/NEFT)</option>
                        <option value="Debit/Credit Card">Debit / Credit Card</option>
                        <option value="Cryptocurrency">Cryptocurrency</option>
                        <option value="Cash / Wallet">Mobile Wallet / Cash</option>
                        <option value="None">None / Non-Financial</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-secondaryText uppercase tracking-wider block mb-1">
                        Transaction ID / UTR Number
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. UPI/2026/982133814"
                        value={transactionId}
                        onChange={(e) => setTransactionId(e.target.value)}
                        className="w-full bg-inputBg border border-shieldBorder rounded px-3 py-2 text-xs font-mono text-primaryText focus:outline-none focus:border-electricCyan"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-secondaryText uppercase tracking-wider block mb-1">
                        Victim Bank Name
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. State Bank of India"
                        value={bankName}
                        onChange={(e) => setBankName(e.target.value)}
                        className="w-full bg-inputBg border border-shieldBorder rounded px-3 py-2 text-xs text-primaryText focus:outline-none focus:border-electricCyan"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="text-xs font-semibold text-secondaryText uppercase tracking-wider block mb-1">
                        Financial Loss (INR ₹)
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
                        Incident Narrative & Modus Operandi *
                      </label>
                      <textarea
                        rows={3}
                        required
                        placeholder="Detail how the fraud occurred, what instructions the suspect gave, dates, and amounts..."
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
                      <span>Live AI Triage Routing Preview</span>
                    </div>
                    <div className="text-secondaryText text-[11px] leading-relaxed">
                      Based on keywords in your report, this complaint will automatically route to:{' '}
                      <strong className="text-primaryText font-mono">
                        {complaintType.includes('Deepfake') || complaintType.includes('Steganographic')
                          ? 'AI Digital Forensics Portal (Media & Hardware Lab)'
                          : 'AI Cyber Defense Portal (Financial Cybercrime SOC)'}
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
                        I hereby declare that the particulars furnished above are true and complete to the best of my knowledge and belief. I authorize cybercrime law enforcement investigators to coordinate with banking entities, payment aggregators, and regulatory authorities for transaction freezing and evidentiary preservation.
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
                          Registering Complaint...
                        </>
                      ) : (
                        <>
                          <Send className="w-4 h-4" />
                          Submit Official Cybercrime Complaint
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
                  What Happens Next?
                </div>
                <div className="space-y-2.5 text-xs text-secondaryText leading-relaxed">
                  <div className="flex items-start gap-2">
                    <span className="font-bold text-primaryText shrink-0">1.</span>
                    <span><strong>Automated Triage:</strong> Indicators (VPAs, IPs, URLs) are cross-referenced across pending syndicate investigations.</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="font-bold text-primaryText shrink-0">2.</span>
                    <span><strong>Case Promotion:</strong> When a threshold of evidence is met, investigators promote your complaint into an active prosecution file.</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="font-bold text-primaryText shrink-0">3.</span>
                    <span><strong>Secure Citizen Channel:</strong> Track real-time progress and receive official updates via the "Track My Complaint" tab.</span>
                  </div>
                </div>
              </Card>

              <Card className="p-5 border-shieldBorder bg-secondaryBg/40 shadow-card space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-red-500 flex items-center gap-1.5">
                  <PhoneCall className="w-3.5 h-3.5" />
                  Urgent Fraud Hotline
                </div>
                <p className="text-xs text-primaryText">
                  If this transaction occurred within the last 2 hours, dial <strong>1930</strong> immediately to request a temporary lien hold on the recipient bank account.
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
                  Official Complaint Tracking & Investigator Dialogue
                </h3>
                <p className="text-xs text-secondaryText mt-0.5">
                  Enter your reference ID (e.g., CMP-2026-4491) to check live status and communicate with the assigned investigation unit.
                </p>
              </div>
              {citizenComplaints.length > 0 ? (
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs text-secondaryText">My Filings:</span>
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
                  <span className="text-xs text-secondaryText">Sample Track:</span>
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

            <div className="flex gap-2 max-w-xl">
              <input
                type="text"
                placeholder="Enter Reference ID (e.g. CMP-2026-4491)"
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
                    Querying...
                  </>
                ) : (
                  <>
                    <Search className="w-3.5 h-3.5" /> Track Status
                  </>
                )}
              </Button>
            </div>

            {trackError && (
              <div className="p-3 rounded bg-red-500/10 border border-red-500/30 text-xs text-red-400 flex items-center gap-2">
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
                      <span className="text-[10px] font-mono uppercase font-bold text-secondaryText tracking-wider block">Official Case Tracking Dossier</span>
                      <h4 className="text-sm font-bold text-primaryText flex items-center gap-2 mt-0.5">
                        <span className="text-forestGreen font-mono">{trackedComplaint.reference_id}</span>
                        <span>•</span>
                        <span>{trackedComplaint.category || trackedComplaint.incident_type}</span>
                      </h4>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="cyan">
                        {trackedComplaint.citizen_status || trackedComplaint.status?.toUpperCase() || 'Investigation in Progress'}
                      </Badge>
                    </div>
                  </div>

                  {/* Visual 11-Stage Pipeline */}
                  <div className="space-y-2">
                    <span className="text-[11px] font-bold text-secondaryText uppercase tracking-wider block">
                      11-Stage Citizen Transparency Tracker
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
                        'Referred to Relevant Unit',
                        'Investigation Review',
                        'Outcome Recorded',
                        'Case Closed'
                      ].map((st, idx) => {
                        const current = trackedComplaint.citizen_status || '';
                        const isMatch = current.toLowerCase().includes(st.toLowerCase().slice(0, 8));
                        return (
                          <div
                            key={idx}
                            className={`p-2 rounded-lg border text-center transition ${
                              isMatch
                                ? 'bg-[#DCE5D4] dark:bg-[#27372C] border-[#344C38] dark:border-[#789A80] text-[#1B3322] dark:text-[#A8C7AF] font-bold shadow-sm'
                                : 'bg-cardBg border-shieldBorder text-secondaryText'
                            }`}
                          >
                            <span className="font-mono block text-[9px] text-secondaryText mb-0.5">Step {idx + 1}</span>
                            <span className="leading-tight block truncate">{st}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Current stage description & Next steps */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 text-xs">
                    <div className="p-3.5 rounded-xl bg-cardBg border border-shieldBorder space-y-1">
                      <span className="font-bold text-primaryText uppercase text-[11px] block">Current Stage Overview</span>
                      <p className="text-secondaryText leading-relaxed">
                        {trackedComplaint.current_stage_description || 'Your incident is actively being triaged by authorized cyber defense and forensics personnel.'}
                      </p>
                    </div>
                    <div className="p-3.5 rounded-xl bg-cardBg border border-shieldBorder space-y-1">
                      <span className="font-bold text-primaryText uppercase text-[11px] block">Next Expected Steps</span>
                      <p className="text-secondaryText leading-relaxed">
                        {trackedComplaint.next_expected_steps || 'Technical indicator correlation across banking systems and evidentiary examination.'}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Status overview metrics */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4 p-4 rounded-xl bg-secondaryBg/50 border border-shieldBorder">
                  <div>
                    <span className="text-[10px] uppercase font-bold text-secondaryText tracking-wider block">Complainant</span>
                    <div className="text-xs font-medium text-primaryText mt-1 flex items-center gap-1.5 font-mono">
                      <User className="w-3.5 h-3.5 text-secondaryText" />
                      {trackedComplaint.complainant_name_masked || trackedComplaint.victim_name}
                    </div>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-secondaryText tracking-wider block">Assigned Department</span>
                    <div className="text-xs font-bold text-primaryText mt-1 truncate">
                      {trackedComplaint.assigned_department || 'Cyber Defense SOC & Digital Forensics'}
                    </div>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-secondaryText tracking-wider block">Assigned Investigation Unit</span>
                    <div className="text-xs font-mono font-bold text-[#3D5A45] dark:text-[#8BB094] mt-1">
                      {trackedComplaint.assigned_badge_masked || 'Assigned Investigation Officer'}
                    </div>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-secondaryText tracking-wider block">Reported Loss</span>
                    <div className="text-base font-mono font-bold text-emerald-500 mt-0.5">
                      ₹{trackedComplaint.financial_loss_amount?.toLocaleString() || '0'}
                    </div>
                  </div>
                </div>

                {/* Citizen Notifications History */}
                {trackedComplaint.citizen_notifications && trackedComplaint.citizen_notifications.length > 0 && (
                  <div className="p-4 rounded-xl bg-cardBg border border-shieldBorder space-y-2 text-xs">
                    <span className="font-bold text-primaryText uppercase text-[11px] block">Official Citizen Notifications</span>
                    <div className="space-y-1.5">
                      {trackedComplaint.citizen_notifications.map((notif: any, nIdx: number) => (
                        <div key={nIdx} className="p-2.5 rounded-lg bg-secondaryBg/40 border border-shieldBorder/60 flex items-start justify-between gap-2">
                          <div>
                            <span className="font-semibold text-primaryText">{notif.title}</span>
                            <p className="text-secondaryText text-[11px] mt-0.5">{notif.message}</p>
                          </div>
                          <span className="text-[10px] text-secondaryText font-mono shrink-0">
                            {notif.timestamp ? new Date(notif.timestamp).toLocaleDateString() : ''}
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
                    <span className="font-bold text-primaryText uppercase text-[11px]">Submit Supplementary Evidence</span>
                  </div>
                  <p className="text-secondaryText text-[11px]">
                    Have additional screenshots, bank transfer receipts, WhatsApp transcripts, or suspect audio recordings? Upload them securely to your complaint dossier.
                  </p>

                  {evidenceUploadSuccess && (
                    <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 font-semibold text-[11px]">
                      {evidenceUploadSuccess}
                    </div>
                  )}

                  <form onSubmit={handleSupplementaryEvidenceSubmit} className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <input
                          type="file"
                          onChange={(e) => setSupplementaryFile(e.target.files ? e.target.files[0] : null)}
                          className="w-full text-xs text-secondaryText file:mr-2 file:py-1 file:px-2.5 file:rounded file:border-0 file:text-xs file:bg-secondaryBg file:text-electricCyan"
                          required
                        />
                      </div>
                      <div>
                        <input
                          type="text"
                          placeholder="Evidence description: e.g. Screenshot of payment confirmation"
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
                      Attach Supplementary File
                    </Button>
                  </form>
                </div>

                {/* Promoted Case Link Banner if active */}
                {trackedComplaint.assigned_case && (
                  <div className="p-4 rounded-xl bg-blue-500/10 border border-blue-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <Badge variant="info">PROMOTED TO LAW ENFORCEMENT CASE</Badge>
                        <span className="text-xs font-mono font-bold text-primaryText">{trackedComplaint.assigned_case.case_number}</span>
                      </div>
                      <div className="text-xs font-semibold text-primaryText">{trackedComplaint.assigned_case.title}</div>
                      <div className="text-[11px] text-secondaryText">
                        Active Lifecycle Stage: <strong className="text-primaryText uppercase">{trackedComplaint.assigned_case.lifecycle_stage}</strong> | Assigned Unit: Cyber Defense & Forensics SOC
                      </div>
                    </div>
                    <div className="text-xs font-medium text-blue-400 flex items-center gap-1 shrink-0">
                      <CheckCircle className="w-4 h-4 text-emerald-500" /> Formal Investigation Active
                    </div>
                  </div>
                )}

                {/* Dialogue Thread */}
                <div className="pt-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-secondaryText mb-3 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-blue-500" />
                    Official Communications & Progress Updates
                  </h4>
                  <CaseConversationThread identifier={trackedComplaint.reference_id} />
                </div>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* TAB 1: AI SCAM CHECKER */}
      {activeTab === 'scam_checker' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <Card className="p-5 border-shieldBorder bg-cardBg shadow-card space-y-4">
              <div className="pb-2 border-b border-shieldBorder">
                <h3 className="text-sm font-bold text-primaryText flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-emerald-400" /> Multi-Factor Scam Scanner
                </h3>
                <p className="text-xs text-secondaryText mt-0.5">Paste suspicious SMS, WhatsApp message, Telegram job offer, or email.</p>
              </div>

              <div>
                <span className="text-xs font-semibold text-secondaryText uppercase tracking-wider block mb-1">
                  Preset Scenarios
                </span>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    onClick={() => setMessageText("Dear Customer, your electricity connection will be suspended tonight at 9:30 PM because your bill payment is pending. Immediately call officer at 9811223344 or click http://bill-update-desk.xyz.")}
                    className="px-2 py-1 rounded bg-[#DCE5D4] hover:bg-[#C8D5BD] border border-shieldBorder text-[11px] text-primaryText"
                  >
                    Electricity Threat
                  </button>
                  <button
                    onClick={() => setMessageText("Part-Time Job Opportunity! Earn Rs. 3500 - 5000 daily from home by simply liking YouTube videos. Pay a refundable Rs. 500 registration fee to start. Contact recruiter on Telegram @TaskManagerBonus.")}
                    className="px-2 py-1 rounded bg-[#DCE5D4] hover:bg-[#C8D5BD] border border-shieldBorder text-[11px] text-primaryText"
                  >
                    Telegram Job Scam
                  </button>
                  <button
                    onClick={() => setMessageText("SBI Alert: Your NetBanking account is blocked. Update Pan Card immediately at http://sbi-kyc-verify-portal.xyz/pan.php to restore access.")}
                    className="px-2 py-1 rounded bg-[#DCE5D4] hover:bg-[#C8D5BD] border border-shieldBorder text-[11px] text-primaryText"
                  >
                    SBI KYC Phish
                  </button>
                </div>
              </div>

              <div>
                <textarea
                  rows={6}
                  className="w-full bg-inputBg border border-shieldBorder rounded p-2.5 text-xs text-primaryText placeholder-secondaryText focus:outline-none focus:border-electricCyan leading-relaxed"
                  placeholder="Paste text message here..."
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
                  Save scan result to My Safety Reports
                </label>
              </div>

              <Button
                className="w-full"
                variant="primary"
                disabled={isScanning || !messageText.trim()}
                onClick={handleScanMessage}
              >
                {isScanning ? 'Analyzing Heuristics...' : 'Scan Message for Scam Indicators'}
              </Button>
            </Card>

            <div className="lg:col-span-2 space-y-4">
              <Card className="p-6 border-shieldBorder bg-cardBg shadow-card space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-shieldBorder">
                  <h3 className="text-sm font-bold text-primaryText flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-400" /> AI Threat Assessment
                  </h3>
                  {scanResult && (
                    <Badge variant={scanResult.risk_tier === 'critical' || scanResult.risk_tier === 'high' ? 'danger' : 'success'}>
                      {scanResult.risk_tier.toUpperCase()} RISK ({scanResult.risk_score} / 100)
                    </Badge>
                  )}
                </div>

                {!scanResult ? (
                  <div className="p-12 text-center text-secondaryText space-y-2">
                    <Sparkles className="w-10 h-10 text-gray-600 mx-auto" />
                    <p className="text-xs">Paste any suspicious message on the left to extract deceptive markers and psychological triggers.</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="p-3.5 rounded bg-cardBg border border-shieldBorder text-xs text-primaryText leading-relaxed">
                      <strong>AI Explanation:</strong> {scanResult.explanation}
                    </div>

                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-secondaryText mb-2">
                        Flagged Suspect Tokens ({scanResult.suspect_indicators.length})
                      </h4>
                      <div className="space-y-2">
                        {scanResult.suspect_indicators.map((ind, i) => (
                          <div key={i} className="p-2.5 rounded bg-[#DCE5D4]/50 border border-shieldBorder/60 text-xs flex items-start gap-2">
                            <AlertTriangle className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" />
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-red-400 font-semibold">"{ind.text_snippet}"</span>
                                <Badge variant="neutral">{ind.category}</Badge>
                              </div>
                              <p className="text-primaryText mt-1">{ind.description}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-400 mb-1.5">
                        Citizen Action Recommendations
                      </h4>
                      <ul className="list-disc pl-4 space-y-1 text-xs text-primaryText">
                        {scanResult.recommended_actions.map((act, i) => (
                          <li key={i}>{act}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="p-3 rounded bg-blue-950/20 border border-blue-900/30 text-[11px] text-blue-300">
                      <strong>Uncertainty Bounds:</strong> {scanResult.uncertainty_limitations}
                    </div>

                    <div className="pt-3 border-t border-shieldBorder flex justify-end">
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => {
                          setComplaintType('Phishing / Deceptive Message');
                          setComplaintDescription(`Suspicious message evaluated by ThreatShield AI:\n\n"${messageText}"\n\nAI Risk: ${scanResult.risk_tier.toUpperCase()} (${scanResult.risk_score}/100)\nExplanation: ${scanResult.explanation}`);
                          setActiveTab('file_complaint');
                        }}
                        className="gap-2 text-xs"
                      >
                        <ShieldAlert className="w-4 h-4" />
                        File Formal Cybercrime Complaint with Law Enforcement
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
                  <h3 className="text-base font-bold text-primaryText">100% In-Browser Password Analyser</h3>
                </div>
                <p className="text-xs text-secondaryText mt-1">
                  Zero network transmission. Evaluated exclusively in your local browser sandbox.
                </p>
              </div>

              <div>
                <label className="text-xs font-semibold text-secondaryText uppercase tracking-wider block mb-1">
                  Test Password
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Enter passphrase to test..."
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
                  <Key className="w-3.5 h-3.5 mr-1" /> Generate Memorable Passphrase
                </Button>
              </div>

              <div className="p-3 rounded bg-emerald-950/20 border border-emerald-800/40 text-[11px] text-emerald-300 leading-relaxed">
                <strong>Privacy Guarantee:</strong> This tool NEVER transmits or stores your input. Check the network inspector — 0 network requests are made.
              </div>
            </Card>

            <div className="lg:col-span-2 space-y-4">
              <Card className="p-6 border-shieldBorder bg-cardBg shadow-card space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-shieldBorder">
                  <h3 className="text-sm font-bold text-primaryText flex items-center gap-2">
                    <Shield className="w-4 h-4 text-emerald-400" /> Entropy & Brute-Force Assessment
                  </h3>
                  {passwordMetrics && (
                    <Badge variant="neutral" style={{ color: passwordMetrics.color, borderColor: passwordMetrics.color }}>
                      {passwordMetrics.tier}
                    </Badge>
                  )}
                </div>

                {!passwordMetrics ? (
                  <div className="p-12 text-center text-secondaryText space-y-2">
                    <Lock className="w-10 h-10 text-gray-600 mx-auto" />
                    <p className="text-xs">Type a password or generate a passphrase on the left to measure entropy bits.</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {/* Visual Strength Meter */}
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs">
                        <span className="text-secondaryText">Entropy Score</span>
                        <span className="font-mono font-bold" style={{ color: passwordMetrics.color }}>
                          {passwordMetrics.entropy} Bits of Entropy ({passwordMetrics.score}/100)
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
                        <span className="text-xs text-secondaryText">Estimated Brute Force Crack Time:</span>
                        <div className="text-base font-bold text-primaryText font-mono">{passwordMetrics.crackTime}</div>
                        <div className="text-[10px] text-secondaryText">Assuming 100 Billion hashes/sec cluster</div>
                      </div>

                      <div className="p-3.5 rounded bg-cardBg border border-shieldBorder space-y-1">
                        <span className="text-xs text-secondaryText">Password Length:</span>
                        <div className="text-base font-bold text-primaryText font-mono">{passwordMetrics.length} Characters</div>
                        <div className="text-[10px] text-secondaryText">NIST recommends &gt;= 14 chars</div>
                      </div>
                    </div>

                    {/* Character Variety Checklist */}
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-secondaryText mb-2">Character Variety Checklist</h4>
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
                        <div className={`p-2 rounded border flex items-center gap-1.5 ${passwordMetrics.hasLower ? 'border-emerald-800 bg-emerald-950/20 text-emerald-300' : 'border-shieldBorder text-secondaryText'}`}>
                          {passwordMetrics.hasLower ? <Check className="w-3.5 h-3.5" /> : '✗'} Lowercase (a-z)
                        </div>
                        <div className={`p-2 rounded border flex items-center gap-1.5 ${passwordMetrics.hasUpper ? 'border-emerald-800 bg-emerald-950/20 text-emerald-300' : 'border-shieldBorder text-secondaryText'}`}>
                          {passwordMetrics.hasUpper ? <Check className="w-3.5 h-3.5" /> : '✗'} Uppercase (A-Z)
                        </div>
                        <div className={`p-2 rounded border flex items-center gap-1.5 ${passwordMetrics.hasNumber ? 'border-emerald-800 bg-emerald-950/20 text-emerald-300' : 'border-shieldBorder text-secondaryText'}`}>
                          {passwordMetrics.hasNumber ? <Check className="w-3.5 h-3.5" /> : '✗'} Numbers (0-9)
                        </div>
                        <div className={`p-2 rounded border flex items-center gap-1.5 ${passwordMetrics.hasSymbol ? 'border-emerald-800 bg-emerald-950/20 text-emerald-300' : 'border-shieldBorder text-secondaryText'}`}>
                          {passwordMetrics.hasSymbol ? <Check className="w-3.5 h-3.5" /> : '✗'} Symbols (!@#$)
                        </div>
                      </div>
                    </div>

                    {passwordMetrics.containsCommon && (
                      <div className="p-3 rounded bg-red-950/20 border border-red-900/40 text-xs text-red-300 flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 shrink-0 text-red-400" />
                        <span>Warning: Contains easily guessed dictionary patterns (e.g. '123456', 'admin', 'password').</span>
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
                  <Globe className="w-4 h-4 text-emerald-400" /> Suspicious URL Detector
                </h3>
                <p className="text-xs text-secondaryText mt-0.5">Inspect lookalike domains, deceptive subdomains, and risky TLDs without visiting them.</p>
              </div>

              <div>
                <span className="text-xs font-semibold text-secondaryText uppercase tracking-wider block mb-1">
                  Preset Test Domains
                </span>
                <div className="space-y-1.5">
                  {[
                    { name: 'Genuine State Bank of India', url: 'https://onlinesbi.sbi/' },
                    { name: 'Fake SBI KYC Scam', url: 'http://sbi-kyc-verify-portal.xyz/pan-update.php' },
                    { name: 'Spoofed PayPal Phish', url: 'https://paypal.com.account-security-alert.top/verify' },
                    { name: 'Raw IP Hosting', url: 'http://194.26.29.112:8080/netbanking' },
                    { name: 'SSRF Attack (Localhost)', url: 'http://localhost:8080/admin/api' },
                    { name: 'Private IP 127.0.0.1 (Loopback)', url: 'http://127.0.0.1:5000/internal' },
                    { name: 'Private Subnet 192.168.1.1', url: 'http://192.168.1.1/gateway' }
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
                  Website URL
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
                {isCheckingURL ? 'Evaluating Structure...' : 'Inspect URL Safety'}
              </Button>
            </Card>

            <div className="lg:col-span-2 space-y-4">
              <Card className="p-6 border-shieldBorder bg-cardBg shadow-card space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-shieldBorder">
                  <h3 className="text-sm font-bold text-primaryText flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-400" /> Domain Safety Verification
                  </h3>
                  {urlResult && (
                    <Badge variant={urlResult.verdict === 'DANGEROUS' ? 'danger' : urlResult.verdict === 'SUSPICIOUS' ? 'warning' : 'success'}>
                      {urlResult.verdict} (Risk: {urlResult.risk_score} / 100)
                    </Badge>
                  )}
                </div>

                {!urlResult ? (
                  <div className="p-12 text-center text-secondaryText space-y-2">
                    <Globe className="w-10 h-10 text-gray-600 mx-auto" />
                    <p className="text-xs">Click any sample URL or enter a domain on the left to verify authenticity.</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {/* Structure Breakdown */}
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs font-mono">
                      <div className="p-2 rounded bg-cardBg border border-shieldBorder">
                        <span className="text-secondaryText block text-[10px]">Protocol:</span>
                        <span className={urlResult.parsed_structure.scheme === 'https' ? 'text-emerald-400' : 'text-red-400'}>
                          {urlResult.parsed_structure.scheme.toUpperCase()}
                        </span>
                      </div>
                      <div className="p-2 rounded bg-cardBg border border-shieldBorder">
                        <span className="text-secondaryText block text-[10px]">Hostname:</span>
                        <span className="text-primaryText truncate block">{urlResult.parsed_structure.hostname}</span>
                      </div>
                      <div className="p-2 rounded bg-cardBg border border-shieldBorder">
                        <span className="text-secondaryText block text-[10px]">Root Domain:</span>
                        <span className="text-yellow-400 truncate block">{urlResult.parsed_structure.root_domain}</span>
                      </div>
                      <div className="p-2 rounded bg-cardBg border border-shieldBorder">
                        <span className="text-secondaryText block text-[10px]">IP Host?:</span>
                        <span className={urlResult.parsed_structure.is_ip_address ? 'text-red-400' : 'text-secondaryText'}>
                          {urlResult.parsed_structure.is_ip_address ? 'YES (Bare IP)' : 'No (DNS)'}
                        </span>
                      </div>
                    </div>

                    {/* SSRF / Private IP Protection Banner */}
                    {urlResult.flags_detected.some(f => f.factor.includes('SSRF') || f.factor.includes('Loopback') || f.factor.includes('Private')) && (
                      <div className="p-3.5 rounded-lg bg-rose-950/40 border-2 border-rose-500 text-xs text-rose-200 flex items-start gap-3 animate-fade-in">
                        <AlertOctagon className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                        <div className="space-y-1">
                          <strong className="block text-rose-300 font-bold uppercase tracking-wide">
                            CRITICAL SSRF / INTERNAL INTRANET HOST BLOCKED
                          </strong>
                          <p className="text-[11px] text-rose-200/90 leading-relaxed">
                            Target hostname resolves to private intranet space, local loopback (RFC 1122), or reserved internal hardware (RFC 1918). ThreatShield-AI prevents outbound Server-Side Request Forgery (SSRF) and protects internal network topology from adversarial reconnaissance.
                          </p>
                        </div>
                      </div>
                    )}

                    {/* Flagged Anomaly Factors */}
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-secondaryText mb-2">
                        Heuristic Flags ({urlResult.flags_detected.length})
                      </h4>
                      {urlResult.flags_detected.length === 0 ? (
                        <div className="p-3 rounded bg-emerald-950/20 border border-emerald-800/40 text-xs text-emerald-300">
                          ✓ No prominent phishing heuristics triggered on this domain structure.
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {urlResult.flags_detected.map((f, i) => (
                            <div key={i} className="p-2.5 rounded bg-red-950/20 border border-red-900/40 text-xs space-y-0.5">
                              <div className="flex items-center justify-between">
                                <span className="font-bold text-red-300">{f.factor}</span>
                                <Badge variant="danger">{f.severity}</Badge>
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
          <div className="p-4 rounded-lg bg-red-950/20 border border-red-900/40 text-xs text-red-200 flex items-start gap-2.5">
            <AlertOctagon className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold text-sm text-red-300">THE CARDINAL RULE OF UPI:</div>
              <p className="mt-0.5">
                Entering your UPI PIN is strictly for <strong>DEBITING / SENDING</strong> money. You <strong>NEVER</strong> need to enter a UPI PIN, scan a QR code, or approve a collect request to receive money or get a refund.
              </p>
            </div>
          </div>

          <div className="flex border-b border-shieldBorder gap-2">
            {[
              { id: 'before', label: 'Stage 1: Before Payment (Prevention)' },
              { id: 'during', label: 'Stage 2: During Transaction (Verification)' },
              { id: 'after', label: 'Stage 3: After Fraud (Golden Hour Response)' }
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
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <Card className="p-5 border-shieldBorder bg-cardBg shadow-card space-y-3">
                <h4 className="text-sm font-bold text-primaryText flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-shieldSuccess" /> Pre-Payment Verification Checklist
                </h4>
                <div className="space-y-2 text-xs text-primaryText">
                  {[
                    'Did an online marketplace buyer claim they sent money via QR code? (99.9% Fraud)',
                    'Verify the merchant VPA name matches their genuine registered business.',
                    'Check for misspelled handles like @okaxis-refund or @ybl-claim.',
                    'Remember: Genuine refunds never require reverse scan authorization.'
                  ].map((item, idx) => (
                    <label key={idx} className="flex items-start gap-2 p-2 rounded bg-cardBg border border-shieldBorder cursor-pointer">
                      <input
                        type="checkbox"
                        checked={!!checkedChecklist[idx]}
                        onChange={() => setCheckedChecklist({ ...checkedChecklist, [idx]: !checkedChecklist[idx] })}
                        className="mt-0.5 rounded text-emerald-600 focus:ring-0"
                      />
                      <span>{item}</span>
                    </label>
                  ))}
                </div>
              </Card>

              <Card className="p-5 border-shieldBorder bg-cardBg shadow-card space-y-3">
                <h4 className="text-sm font-bold text-primaryText flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-blue-400" /> Interactive UPI Context Check
                </h4>
                <div>
                  <label className="text-xs text-secondaryText block mb-1">Transaction Direction</label>
                  <select
                    className="w-full bg-inputBg border border-shieldBorder rounded p-2 text-xs text-primaryText placeholder-secondaryText"
                    value={transactionDirection}
                    onChange={(e) => setTransactionDirection(e.target.value as any)}
                  >
                    <option value="receiving">I am RECEIVING money (e.g. Selling on OLX/Marketplace)</option>
                    <option value="sending">I am SENDING money</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs text-secondaryText block mb-1">Message or VPA snippet</label>
                  <input
                    type="text"
                    placeholder="e.g. Scan QR to accept ₹5,000 refund"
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
                    Recipient is in my saved phone contacts
                  </label>
                </div>
                <Button 
                  className="w-full" 
                  size="sm" 
                  variant="primary" 
                  disabled={isAnalyzingUPI}
                  onClick={handleAnalyzeUPI}
                >
                  {isAnalyzingUPI ? 'Evaluating Rules...' : 'Analyze Payment Safety'}
                </Button>

                {upiResult && (
                  <div className="p-3 rounded bg-red-950/20 border border-red-900/40 text-xs text-red-200 space-y-2">
                    <div className="font-bold">{upiResult.risk_verdict}</div>
                    <p>{upiResult.primary_warning}</p>
                    <div className="pt-1">
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => {
                          setComplaintType('UPI Payment Fraud');
                          setSuspectVpa(vpaMessage || 'quickrefunder99@okaxis');
                          setComplaintDescription(`Suspicious UPI transaction attempt: ${vpaMessage || 'Flagged VPA'}. Warning: ${upiResult.primary_warning}`);
                          setActiveTab('file_complaint');
                        }}
                        className="w-full text-xs gap-1.5"
                      >
                        <ShieldAlert className="w-3.5 h-3.5" /> File Official UPI Fraud Report
                      </Button>
                    </div>
                  </div>
                )}
              </Card>
            </div>
          )}

          {upiStage === 'during' && (
            <Card className="p-6 border-shieldBorder bg-cardBg shadow-card space-y-4">
              <h4 className="text-sm font-bold text-primaryText">During Payment: Stop If You See These Red Flags</h4>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                <div className="p-3.5 rounded bg-cardBg border border-shieldBorder space-y-1">
                  <div className="font-bold text-red-400">PIN Prompt on "Receive"</div>
                  <p className="text-secondaryText">If your UPI app prompts "Enter 4/6 digit UPI PIN to pay", money WILL leave your account immediately.</p>
                </div>
                <div className="p-3.5 rounded bg-cardBg border border-shieldBorder space-y-1">
                  <div className="font-bold text-yellow-400">Remote Screen Sharing App</div>
                  <p className="text-secondaryText">Never install AnyDesk, TeamViewer, or RustDesk on request of anyone claiming to be bank customer care.</p>
                </div>
                <div className="p-3.5 rounded bg-cardBg border border-shieldBorder space-y-1">
                  <div className="font-bold text-blue-400">Collect Request Disguised as Token</div>
                  <p className="text-secondaryText">Scammers send collect requests of ₹50,000 titled 'RefundToken_50000'. Approving it debits ₹50,000.</p>
                </div>
              </div>
            </Card>
          )}

          {upiStage === 'after' && (
            <Card className="p-6 border-shieldBorder bg-cardBg shadow-card space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-shieldBorder">
                <h4 className="text-sm font-bold text-primaryText flex items-center gap-2">
                  <PhoneCall className="w-4 h-4 text-red-400" /> The "Golden Hour" Protocol (First 60 Minutes)
                </h4>
                <Badge variant="danger">ACT IMMEDIATELY</Badge>
              </div>
              <p className="text-xs text-primaryText leading-relaxed">
                If money was debited without authorization, immediate action within 1 hour gives the highest chance of freezing the fraudster's mule bank account:
              </p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                <div className="p-4 rounded bg-red-950/20 border border-red-800 text-red-200 space-y-2">
                  <span className="font-bold text-sm block">1. Call 1930 Helpline</span>
                  <p>Dial the National Cybercrime Reporting Portal helpline <strong>1930</strong> immediately with your bank transaction reference ID.</p>
                </div>
                <div className="p-4 rounded bg-cardBg border border-shieldBorder text-primaryText space-y-2">
                  <span className="font-bold text-sm block">2. File Formal E-FIR</span>
                  <p>Visit <strong>cybercrime.gov.in</strong> within 24 hours to register an online complaint with bank SMS screenshots and UPI Ref.</p>
                </div>
                <div className="p-4 rounded bg-cardBg border border-shieldBorder text-primaryText space-y-2">
                  <span className="font-bold text-sm block">3. Block Bank Account</span>
                  <p>Call your bank's 24x7 toll-free fraud number to freeze your debit card and reset netbanking credentials.</p>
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
                  <h3 className="text-lg font-bold text-primaryText">Forensic Deepfake Image Screening</h3>
                </div>
                <p className="text-xs text-secondaryText mt-1">
                  Inspect suspected AI-generated imagery and synthetic faces using Error Level Analysis (ELA), camera sensor noise heuristics, and metadata provenance.
                </p>
              </div>
              <Badge variant="outline" className="border-purple-500/40 text-purple-300">
                Probabilistic Heuristic Screening
              </Badge>
            </div>

            {/* Presets & File Upload Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="space-y-4">
                <div className="p-4 bg-cardBg border border-shieldBorder rounded-xl space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-secondaryText">
                    Upload Image to Screen
                  </h4>
                  <p className="text-xs text-secondaryText">
                    Supports JPG, PNG, WEBP, and BMP formats. Recommended: uncompressed original photos.
                  </p>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={e => {
                      const f = e.target.files?.[0];
                      if (f) {
                        setDeepfakeFile(f);
                        setDeepfakeResult(null);
                      }
                    }}
                    className="w-full text-xs text-secondaryText file:mr-3 file:py-2 file:px-4 file:rounded file:border-0 file:text-xs file:font-semibold file:bg-gray-800 file:text-primaryText hover:file:bg-gray-700 bg-cardBg border border-shieldBorder rounded p-1"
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
                        <RefreshCw className="w-4 h-4 animate-spin" /> Screening Sensor & Compression Artifacts...
                      </span>
                    ) : (
                      'Execute Deepfake Screening'
                    )}
                  </Button>
                </div>

                <div className="p-4 bg-cardBg border border-shieldBorder rounded-xl space-y-2 text-xs">
                  <span className="font-semibold text-primaryText block">Common Deepfake Indicators:</span>
                  <ul className="text-secondaryText text-[11px] space-y-1 list-disc list-inside">
                    <li>Unnatural pupil reflections & asymmetrical iris geometry</li>
                    <li>Warps or blurred skin boundaries around hair and ears</li>
                    <li>Missing camera hardware EXIF tags (Make, Model, F-Number)</li>
                    <li>Flat compression planes in Error Level Analysis (&lt;3.0 ELA)</li>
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
                        <span className="text-secondaryText text-[10px] uppercase block">Automated Verdict</span>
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
                            {deepfakeResult.verdict.toUpperCase()}
                          </Badge>
                        </div>
                      </div>
                      <div className="sm:text-right">
                        <span className="text-secondaryText text-[10px] uppercase block">Heuristic Screening Tier</span>
                        <span className="text-sm font-bold text-indigo-400">
                          {deepfakeResult.confidence_score > 0
                            ? `${(deepfakeResult.confidence_score * 100).toFixed(0)}% (${deepfakeResult.confidence_tier})`
                            : `${deepfakeResult.confidence_tier} HEURISTIC TIER`}
                        </span>
                      </div>
                    </div>

                    {/* Metadata & ELA Grid */}
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                      <div className="p-3 bg-cardBg rounded border border-shieldBorder">
                        <span className="text-secondaryText text-[10px] block uppercase">Dimensions</span>
                        <strong className="text-primaryText text-xs block">
                          {deepfakeResult.dimensions?.width} × {deepfakeResult.dimensions?.height}
                        </strong>
                        <span className="text-secondaryText text-[10px]">{deepfakeResult.format} Container</span>
                      </div>

                      <div className="p-3 bg-cardBg rounded border border-shieldBorder">
                        <span className="text-secondaryText text-[10px] block uppercase">File Size</span>
                        <strong className="text-primaryText text-xs block">
                          {(deepfakeResult.file_size_bytes / 1024).toFixed(1)} KB
                        </strong>
                        <span className="text-secondaryText text-[10px] truncate block">{deepfakeResult.filename}</span>
                      </div>

                      <div className="p-3 bg-cardBg rounded border border-shieldBorder">
                        <span className="text-secondaryText text-[10px] block uppercase">ELA Variance</span>
                        <strong className="text-amber-400 text-xs block">
                          {deepfakeResult.ela_variance?.toFixed(2)}
                        </strong>
                        <span className="text-secondaryText text-[10px]">
                          {deepfakeResult.ela_variance > 38 ? 'Splice Anomaly' : deepfakeResult.ela_variance < 3 ? 'Synthetic Flat' : 'Natural Sensor'}
                        </span>
                      </div>

                      <div className="p-3 bg-cardBg rounded border border-shieldBorder">
                        <span className="text-secondaryText text-[10px] block uppercase">Provenance Tags</span>
                        <strong className="text-emerald-400 text-xs block">
                          {deepfakeResult.metadata_tags_found?.length || 0} Found
                        </strong>
                        <span className="text-secondaryText text-[10px]">
                          {deepfakeResult.metadata_tags_found?.length > 0 ? 'Tags Extracted' : 'Stripped / None'}
                        </span>
                      </div>
                    </div>

                    {/* Provenance Tags Details */}
                    {deepfakeResult.metadata_tags_found && deepfakeResult.metadata_tags_found.length > 0 && (
                      <div className="p-3 bg-cardBg rounded border border-shieldBorder space-y-1">
                        <span className="text-secondaryText text-[10px] uppercase block font-sans font-bold">Identified Container Metadata:</span>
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
                        Observed Forensic Anomalies & Heuristic Findings:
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
                    <div className="p-3 bg-amber-950/20 border border-amber-900/40 rounded-lg text-amber-200/90 text-[11px] leading-relaxed font-sans">
                      <div className="flex items-center gap-1.5 font-bold text-amber-300 mb-0.5">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>Investigative Ethics & Admissibility Disclaimer</span>
                      </div>
                      {deepfakeResult.disclaimer}
                    </div>
                  </div>
                ) : (
                  <div className="p-12 text-center text-secondaryText border border-shieldBorder rounded-xl bg-cardBg space-y-3">
                    <ImageIcon className="w-12 h-12 text-gray-700 mx-auto" />
                    <div className="text-sm font-semibold text-secondaryText">No Image Screened Yet</div>
                    <p className="text-xs text-secondaryText max-w-sm mx-auto">
                      Select or drop a photographic file on the left to initiate Error Level Analysis, hardware noise checks, and AI generator signature inspection.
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
                  <Mic className="w-6 h-6 text-rose-400" />
                  <h3 className="text-lg font-bold text-primaryText">Voice Cloning & Synthetic Audio Screening</h3>
                </div>
                <p className="text-xs text-secondaryText mt-1">
                  Screen suspicious voice notes and emergency phone call recordings for neural vocoder artifacts, artificial silence ratio, and spectral energy ceilings.
                </p>
              </div>
              <Badge variant="outline" className="border-rose-500/40 text-rose-300">
                Acoustic Heuristic Engine
              </Badge>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="space-y-4">
                <div className="p-4 bg-cardBg border border-shieldBorder rounded-xl space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-secondaryText">
                    Upload Audio Recording
                  </h4>
                  <p className="text-xs text-secondaryText">
                    Upload voice note or phone call recording (.wav, .mp3, .ogg, .m4a). Minimum 1.0 second recommended.
                  </p>
                  <input
                    type="file"
                    accept="audio/*"
                    onChange={e => {
                      const f = e.target.files?.[0];
                      if (f) {
                        setAudioFile(f);
                        setAudioResult(null);
                      }
                    }}
                    className="w-full text-xs text-secondaryText file:mr-3 file:py-2 file:px-4 file:rounded file:border-0 file:text-xs file:font-semibold file:bg-gray-800 file:text-primaryText hover:file:bg-gray-700 bg-cardBg border border-shieldBorder rounded p-1"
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
                        <RefreshCw className="w-4 h-4 animate-spin" /> Analyzing Acoustic Cadence & Noise Floor...
                      </span>
                    ) : (
                      'Analyze Audio Recording'
                    )}
                  </Button>
                </div>

                <div className="p-4 bg-cardBg border border-shieldBorder rounded-xl space-y-2 text-xs">
                  <span className="font-semibold text-rose-300 block">Critical Emergency Advice:</span>
                  <p className="text-primaryText text-[11px] leading-relaxed">
                    If you receive a frantic call claiming a family member is arrested or hospitalized and demanding immediate money:
                  </p>
                  <ul className="text-secondaryText text-[11px] space-y-1 list-disc list-inside">
                    <li><strong>Hang up immediately.</strong></li>
                    <li>Call back directly on their known personal phone number.</li>
                    <li>Ask a pre-arranged family &apos;Safe Word&apos; that AI cannot guess.</li>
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
                        <span className="text-secondaryText text-[10px] uppercase block">Acoustic Analysis Verdict</span>
                        <div className="text-lg font-bold text-primaryText flex items-center gap-2 mt-0.5">
                          <Badge
                            variant={
                              audioResult.verdict?.includes('synthetic') || audioResult.verdict?.includes('cloned')
                                ? 'danger'
                                : audioResult.verdict?.includes('suspicious')
                                ? 'warning'
                                : audioResult.verdict?.includes('inconclusive')
                                ? 'neutral'
                                : 'success'
                            }
                            className="text-xs px-2.5 py-1"
                          >
                            {audioResult.verdict?.toUpperCase()}
                          </Badge>
                        </div>
                      </div>
                      <div className="sm:text-right">
                        <span className="text-secondaryText text-[10px] uppercase block">Confidence Tier</span>
                        <span className="text-sm font-bold text-rose-300">
                          {(audioResult.confidence_score * 100).toFixed(0)}% ({audioResult.confidence_tier} CONFIDENCE)
                        </span>
                      </div>
                    </div>

                    {/* Audio Metrics */}
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                      <div className="p-3 bg-cardBg rounded border border-shieldBorder">
                        <span className="text-secondaryText text-[10px] block uppercase">Duration</span>
                        <strong className="text-primaryText text-xs block">
                          {audioResult.audio_metadata?.duration_sec || 'N/A'} s
                        </strong>
                        <span className="text-secondaryText text-[10px]">{audioResult.audio_metadata?.channels} Channel(s)</span>
                      </div>

                      <div className="p-3 bg-cardBg rounded border border-shieldBorder">
                        <span className="text-secondaryText text-[10px] block uppercase">Sample Rate</span>
                        <strong className="text-primaryText text-xs block">
                          {audioResult.audio_metadata?.sample_rate_hz || 'N/A'} Hz
                        </strong>
                        <span className="text-secondaryText text-[10px]">Acoustic Bandwidth</span>
                      </div>

                      <div className="p-3 bg-cardBg rounded border border-shieldBorder">
                        <span className="text-secondaryText text-[10px] block uppercase">Silence Ratio</span>
                        <strong className="text-amber-400 text-xs block">
                          {audioResult.audio_metadata?.silence_ratio !== undefined ? `${(audioResult.audio_metadata.silence_ratio * 100).toFixed(1)}%` : 'N/A'}
                        </strong>
                        <span className="text-secondaryText text-[10px]">Pause Density</span>
                      </div>

                      <div className="p-3 bg-cardBg rounded border border-shieldBorder">
                        <span className="text-secondaryText text-[10px] block uppercase">Container Size</span>
                        <strong className="text-indigo-300 text-xs block">
                          {(audioResult.file_size_bytes / 1024).toFixed(1)} KB
                        </strong>
                        <span className="text-secondaryText text-[10px] truncate block">{audioResult.filename}</span>
                      </div>
                    </div>

                    {/* Checks Performed */}
                    {audioResult.checks_performed && audioResult.checks_performed.length > 0 && (
                      <div className="p-3 bg-cardBg rounded border border-shieldBorder space-y-1.5">
                        <span className="text-secondaryText text-[10px] uppercase block font-sans font-bold">
                          Acoustic Diagnostics Performed:
                        </span>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1 font-sans text-xs">
                          {audioResult.checks_performed.map((chk: string, i: number) => (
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
                        Acoustic Findings & Behavioral Observations:
                      </span>
                      <div className="space-y-1.5">
                        {audioResult.observed_anomalies?.map((anom: string, i: number) => (
                          <div key={i} className="p-2.5 bg-cardBg rounded border border-shieldBorder text-primaryText text-xs leading-relaxed flex items-start gap-2">
                            <span className="text-rose-400 font-bold">•</span>
                            <span>{anom}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Honest Acoustic Disclaimer */}
                    <div className="p-3 bg-amber-950/20 border border-amber-900/40 rounded-lg text-amber-200/90 text-[11px] leading-relaxed font-sans">
                      <div className="flex items-center gap-1.5 font-bold text-amber-300 mb-0.5">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>Acoustic Screening & Telephony Limitation Notice</span>
                      </div>
                      {audioResult.disclaimer}
                    </div>
                  </div>
                ) : (
                  <div className="p-12 text-center text-secondaryText border border-shieldBorder rounded-xl bg-cardBg space-y-3">
                    <Mic className="w-12 h-12 text-gray-700 mx-auto" />
                    <div className="text-sm font-semibold text-secondaryText">No Audio Recording Analyzed</div>
                    <p className="text-xs text-secondaryText max-w-sm mx-auto">
                      Upload an audio file on the left to screen for voice cloning, unnatural silence gaps, and neural synthesis signatures.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* TAB 5: PLAYABLE CYBER AWARENESS GAME */}
      {activeTab === 'game' && (
        <div className="space-y-6">
          {gameLevels.length > 0 && !gameFinished && (
            <Card className="p-6 border-shieldBorder bg-cardBg shadow-card space-y-6">
              <div className="flex items-center justify-between pb-3 border-b border-shieldBorder">
                <div>
                  <div className="text-xs font-mono text-emerald-400 uppercase tracking-wider">
                    Level {gameLevels[currentGameIdx].level} of {gameLevels.length}
                  </div>
                  <h3 className="text-xl font-bold text-primaryText mt-1">
                    {gameLevels[currentGameIdx].title}
                  </h3>
                </div>
                <div className="text-right">
                  <Badge variant="neutral">Level {currentGameIdx + 1}/{gameLevels.length}</Badge>
                </div>
              </div>

              {/* Psychological Trigger Banner */}
              <div className="p-3 rounded bg-purple-950/20 border border-purple-900/40 text-xs text-purple-200">
                <strong>Psychological Hook Explored:</strong> {gameLevels[currentGameIdx].psychological_trigger}
              </div>

              {/* Scenario Narrative */}
              <div className="p-4 rounded bg-cardBg border border-shieldBorder text-sm text-primaryText leading-relaxed font-sans">
                {gameLevels[currentGameIdx].scenario}
              </div>

              {/* Options */}
              <div className="space-y-2.5">
                {gameLevels[currentGameIdx].options.map((opt) => {
                  const isChosen = selectedGameChoice === opt.id;
                  let style = 'border-shieldBorder bg-cardBg shadow-card hover:border-shieldBorder text-primaryText';
                  if (selectedGameChoice) {
                    if (opt.is_correct) {
                      style = 'border-emerald-500 bg-emerald-950/30 text-emerald-200';
                    } else if (isChosen) {
                      style = 'border-red-500 bg-red-950/30 text-red-200';
                    }
                  }

                  return (
                    <button
                      key={opt.id}
                      disabled={!!selectedGameChoice}
                      onClick={() => handleSelectGameOption(opt.id)}
                      className={`w-full text-left p-3.5 rounded-lg border text-xs transition-all flex items-start gap-3 ${style}`}
                    >
                      <span className="font-bold text-secondaryText shrink-0 mt-0.5">{opt.id}.</span>
                      <span className="flex-1">{opt.text}</span>
                    </button>
                  );
                })}
              </div>

              {/* Consequence Feedback */}
              {selectedGameChoice && (
                <div className="p-4 rounded-lg bg-[#DCE5D4]/60 border border-shieldBorder text-xs leading-relaxed space-y-2">
                  <div className="font-bold text-primaryText">Consequence of Your Decision:</div>
                  <p className="text-primaryText">
                    {gameLevels[currentGameIdx].options.find(o => o.id === selectedGameChoice)?.consequence}
                  </p>
                  <div className="p-2 rounded bg-emerald-950/30 border border-emerald-800/40 text-emerald-300 text-[11px]">
                    <strong>Key Defense Takeaway:</strong> {gameLevels[currentGameIdx].learning_takeaway}
                  </div>
                </div>
              )}

              {/* Hint Box */}
              {showHint && (
                <div className="p-3 rounded bg-blue-950/20 border border-blue-900/30 text-xs text-blue-300">
                  <strong>Investigator Hint:</strong> {gameLevels[currentGameIdx].hint}
                </div>
              )}

              {/* Controls */}
              <div className="flex items-center justify-between pt-4 border-t border-shieldBorder">
                <Button size="sm" variant="outline" onClick={() => setShowHint(!showHint)}>
                  {showHint ? 'Hide Hint' : 'Show Defense Hint'}
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  disabled={!selectedGameChoice}
                  onClick={handleNextGameLevel}
                >
                  {currentGameIdx === gameLevels.length - 1 ? 'Finish & Generate Report Card' : 'Next Level'} <ArrowRight className="w-3.5 h-3.5 ml-1" />
                </Button>
              </div>
            </Card>
          )}

          {/* Game Report Card */}
          {gameFinished && gameEvaluation && (
            <Card className="p-8 border-shieldBorder bg-cardBg shadow-card space-y-6">
              <div className="flex items-center justify-between pb-4 border-b border-shieldBorder">
                <div>
                  <div className="flex items-center gap-2">
                    <Award className="w-6 h-6 text-yellow-400" />
                    <h3 className="text-xl font-bold text-primaryText">Citizen Cyber Safety Report Card</h3>
                  </div>
                  <p className="text-xs text-secondaryText mt-0.5">Evaluation of your psychological defense instincts against real-world scams.</p>
                </div>
                <div className="text-2xl font-bold text-emerald-400 font-mono">
                  {gameEvaluation.total_score} / {gameEvaluation.max_score} PTS ({gameEvaluation.score_percentage}%)
                </div>
              </div>

              <div className="p-4 rounded-lg bg-[#DCE5D4]/50 border border-shieldBorder space-y-1">
                <div className="text-xs text-secondaryText">Awarded Defense Badge:</div>
                <div className="text-base font-bold text-primaryText" style={{ color: gameEvaluation.badge_color }}>
                  {gameEvaluation.badge}
                </div>
                <p className="text-xs text-primaryText mt-1">{gameEvaluation.verdict_summary}</p>
              </div>

              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-400 mb-2">Essential Rules to Remember</h4>
                <div className="space-y-1.5 text-xs text-primaryText">
                  {gameEvaluation.core_rules_to_remember.map((r, i) => (
                    <div key={i} className="p-2.5 rounded bg-cardBg border border-shieldBorder flex items-start gap-2">
                      <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      <span>{r}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-shieldBorder">
                <Button variant="outline" onClick={handleResetGame}>
                  <RotateCcw className="w-3.5 h-3.5 mr-1" /> Replay Game
                </Button>
              </div>
            </Card>
          )}
        </div>
      )}

      {/* TAB 6: DEEPFAKE AWARENESS GUIDE */}
      {activeTab === 'deepfake_guide' && (
        <div className="space-y-6">
          <Card className="p-6 border-shieldBorder bg-cardBg shadow-card space-y-4">
            <div className="flex items-center gap-2 pb-2 border-b border-shieldBorder">
              <Zap className="w-5 h-5 text-yellow-400" />
              <h3 className="text-base font-bold text-primaryText">Citizen Guide to Spotting Deepfakes & AI Voice Clones</h3>
            </div>
            <p className="text-xs text-primaryText leading-relaxed">
              Cyber extortionists are increasingly using 3-second audio clips scraped from social media reels to clone the voices of family members and claim fake kidnapping or police detention emergencies.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div className="p-4 rounded bg-cardBg border border-shieldBorder space-y-2">
                <div className="font-bold text-yellow-400 text-sm">1. The Family "Safe Word"</div>
                <p className="text-secondaryText">
                  Agree on a private, offline secret passphrase with close relatives (e.g., childhood pet's name). In any distress call demanding money, ask for the safe word.
                </p>
              </div>
              <div className="p-4 rounded bg-cardBg border border-shieldBorder space-y-2">
                <div className="font-bold text-emerald-400 text-sm">2. The 30-Second Pause & Call-Back</div>
                <p className="text-secondaryText">
                  Never transfer money in a state of panic. Hang up immediately, wait 30 seconds, and dial the relative directly on their regular phone number.
                </p>
              </div>
              <div className="p-4 rounded bg-cardBg border border-shieldBorder space-y-2">
                <div className="font-bold text-blue-400 text-sm">3. Visual & Audio Glitch Spotting</div>
                <p className="text-secondaryText">
                  Look for unnatural teeth rendering, eye blinking absence, and robotic audio cadence during video calls. Ask the caller to wave their hand across their face.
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
            My Saved Reports & Incident History ({myCases.length})
          </h3>
          {myCases.length === 0 ? (
            <Card className="p-12 text-center text-secondaryText">
              <FolderHeart className="w-8 h-8 mx-auto mb-2 text-gray-600" />
              No saved safety reports yet. Scan messages or URLs with the "Save to My Reports" checkbox enabled.
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {myCases.map(c => (
                <Card key={c.id} className="p-4 border-shieldBorder bg-cardBg shadow-card space-y-2">
                  <div className="flex justify-between items-start">
                    <span className="text-xs font-mono text-emerald-400">{c.case_number}</span>
                    <Badge variant={c.severity === 'critical' ? 'danger' : 'warning'}>{c.severity.toUpperCase()}</Badge>
                  </div>
                  <h4 className="text-sm font-semibold text-primaryText">{c.title}</h4>
                  <p className="text-xs text-secondaryText line-clamp-2">{c.description}</p>
                  <div className="text-[10px] text-secondaryText pt-1 border-t border-shieldBorder">
                    Logged: {new Date(c.created_at).toLocaleDateString()}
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
