import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLanguageChange } from '../i18n';
import { useNavigate } from 'react-router-dom';
import {
  Shield,
  Lock,
  User,
  Mail,
  Eye,
  EyeOff,
  ArrowRight,
  ShieldCheck,
  FileSearch,
  Smartphone,
  KeyRound,
  AlertCircle,
  CheckCircle2,
  Activity,
  Scale,
  FileText,
  Layers
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../api/client';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { BrandLogo } from '../components/ui/BrandLogo';
import { Role } from '../types';

interface DepartmentRoleOption {
  id: string;
  name: string;
  division: string;
  roleKey: string;
  email: string;
  icon: React.ReactNode;
  accentColor: string;
  bgLight: string;
  bgDark: string;
  borderColor: string;
}

interface AuthConfigResponse {
  demo_mode: boolean;
  environment: string;
  database_backend: string;
  seeded_demo_citizen_mobile: string | null;
}

export const LoginPage: React.FC = () => {
  const { t } = useTranslation();
  useLanguageChange(() => { setError(null); setSuccessMsg(null); });
  const [activeTab, setActiveTab] = useState<'citizen' | 'official'>('citizen');

  // Auth mode config fetched from backend
  const [demoMode, setDemoMode] = useState<boolean>(false);
  const [databaseBackend, setDatabaseBackend] = useState<string>('PostgreSQL / Relational DB');
  const [seededDemoMobile, setSeededDemoMobile] = useState<string | null>(null);

  // Citizen state
  const [mobileNumber, setMobileNumber] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpHint, setOtpHint] = useState<string | null>(null);

  // Official state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { login, demoLogin, citizenSendOtp, citizenVerifyOtp } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    let mounted = true;
    apiRequest<AuthConfigResponse>('/auth/config')
      .then((cfg) => {
        if (!mounted) return;
        const envDemoOverride = (import.meta as any)?.env?.VITE_DEMO_MODE;
        const resolvedDemo =
          envDemoOverride === 'false' ? false : Boolean(cfg.demo_mode);
        setDemoMode(resolvedDemo);
        if (cfg.database_backend) {
          setDatabaseBackend(cfg.database_backend);
        }
        setSeededDemoMobile(cfg.seeded_demo_citizen_mobile || null);
      })
      .catch(() => {
        if (!mounted) return;
        setDemoMode(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const redirectForRole = (role: Role) => {
    if (role === 'steganography_analyst') {
      navigate('/steganography');
    } else if (role === 'investigator' || role === 'cyber_defense' || role === 'supervisor' || role === 'soc_analyst') {
      navigate('/defense');
    } else if (role === 'digital_forensics') {
      navigate('/forensics');
    } else if (role === 'admin') {
      navigate('/audit');
    } else {
      navigate('/safety');
    }
  };

  // --- Citizen Mobile OTP Handlers ---
  const handleSendOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setOtpHint(null);

    const cleaned = mobileNumber.replace(/\D/g, '');
    if (cleaned.length !== 10 || !/^[6-9]\d{9}$/.test(cleaned)) {
      setError(t('login.pleaseEnterAValid10Digit'));
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await citizenSendOtp(cleaned);
      setOtpSent(true);
      setOtp('');
      if (demoMode && res.demo_otp) {
        setOtpHint(res.demo_otp);
        setSuccessMsg(res.message);
      } else {
        setOtpHint(null);
        setSuccessMsg(res.message);
      }
    } catch (err: any) {
      setError(err.message || t('login.failedToGenerateVerificationOtp'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!/^\d{6}$/.test(otp.trim())) {
      setError(t('login.pleaseEnterThe6DigitVerification'));
      return;
    }

    setIsSubmitting(true);
    try {
      const user = await citizenVerifyOtp(mobileNumber, otp.trim());
      redirectForRole(user.role);
    } catch (err: any) {
      setError(err.message || t('login.verificationFailedPleaseCheckTheCode'));
    } finally {
      setIsSubmitting(false);
    }
  };

  // --- Law Enforcement / Official Handlers ---
  const handleStandardSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password.trim()) {
      setError(t('login.pleaseProvideBothOfficialEmailAnd'));
      return;
    }

    setIsSubmitting(true);
    try {
      const user = await login(email.trim(), password);
      redirectForRole(user.role);
    } catch (err: any) {
      setError(err.message || t('login.invalidEmailOrPasswordCredentials'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOfficialDemoLogin = async (roleOrBadge: string) => {
    if (!demoMode) return;
    setError(null);
    setIsSubmitting(true);
    try {
      const user = await demoLogin(roleOrBadge);
      redirectForRole(user.role);
    } catch (err: any) {
      setError(err.message || t('login.failedToAuthenticateDemoRole'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const mainRoles = [
    { key: 'citizen', label: t('login.citizen'), hint: t('login.ownComplaintsAndAwareness'), icon: <User className="w-4 h-4" /> },
    { key: 'investigator', label: t('login.investigator'), hint: t('login.casesAndInvestigationTools'), icon: <Shield className="w-4 h-4" /> },
    { key: 'admin', label: t('login.admin'), hint: t('login.everythingWithTheAuditTrail'), icon: <Lock className="w-4 h-4" /> }
  ];

  const departments: DepartmentRoleOption[] = [
    {
      id: 'cybercrime',
      name: t('login.cybercrimeInvestigation'),
      division: t('login.investigationDivision'),
      roleKey: 'cybercrime_investigation',
      email: 'inv001@threatshield.demo',
      icon: <Shield className="w-5 h-5 text-[#3D5A45] dark:text-[#8BB094]" />,
      accentColor: 'text-[#3D5A45] dark:text-[#8BB094]',
      bgLight: 'bg-[#E8EFE5]',
      bgDark: 'dark:bg-[#263729]',
      borderColor: 'hover:border-[#3D5A45]'
    },
    {
      id: 'soc',
      name: t('login.securityOperationsCentreSoc'),
      division: t('login.socDivision'),
      roleKey: 'security_operations_centre',
      email: 'soc001@threatshield.demo',
      icon: <Activity className="w-5 h-5 text-[#2563EB] dark:text-[#60A5FA]" />,
      accentColor: 'text-[#2563EB] dark:text-[#60A5FA]',
      bgLight: 'bg-[#EBF3FC]',
      bgDark: 'dark:bg-[#1B2B38]',
      borderColor: 'hover:border-[#2563EB]'
    },
    {
      id: 'command',
      name: t('login.investigationCommand'),
      division: t('login.commandDesk'),
      roleKey: 'investigation_command',
      email: 'supervisor@threatshield.demo',
      icon: <Scale className="w-5 h-5 text-[#D97706] dark:text-[#FBBF24]" />,
      accentColor: 'text-[#D97706] dark:text-[#FBBF24]',
      bgLight: 'bg-[#FEF3C7]',
      bgDark: 'dark:bg-[#382F1B]',
      borderColor: 'hover:border-[#D97706]'
    },
    {
      id: 'forensics',
      name: t('login.digitalForensicsLaboratory'),
      division: t('login.forensicsLab'),
      roleKey: 'digital_forensics_laboratory',
      email: 'forensics@threatshield.demo',
      icon: <FileSearch className="w-5 h-5 text-[#7C3AED] dark:text-[#A78BFA]" />,
      accentColor: 'text-[#7C3AED] dark:text-[#A78BFA]',
      bgLight: 'bg-[#F5F3FF]',
      bgDark: 'dark:bg-[#2D1B38]',
      borderColor: 'hover:border-[#7C3AED]'
    },
    {
      id: 'steganography',
      name: t('login.steganographyStudio'),
      division: t('login.stegoStudio'),
      roleKey: 'steganography_studio',
      email: 'stego@threatshield.demo',
      icon: <Layers className="w-5 h-5 text-[#0F766E] dark:text-[#2DD4BF]" />,
      accentColor: 'text-[#0F766E] dark:text-[#2DD4BF]',
      bgLight: 'bg-[#E6F4F1]',
      bgDark: 'dark:bg-[#132A26]',
      borderColor: 'hover:border-[#0F766E]'
    }
  ];

  return (
    <div className="py-6 sm:py-8 max-w-5xl mx-auto px-3 sm:px-4">
      {/* Brand Header */}
      <div className="text-center mb-6 sm:mb-8 flex flex-col items-center">
        <BrandLogo size="lg" layout="stacked" showTagline={true} className="mb-2" />
        <p className="text-xs sm:text-sm text-[#4A5D4E] dark:text-[#A2B5A5] max-w-xl mx-auto font-medium tracking-wide">
          {t('login.secureUnifiedAuthenticationCaseworkCommand')}
        </p>
      </div>

      {/* Main Tabs */}
      <div className="flex justify-center mb-6">
        <div className="inline-flex flex-wrap sm:flex-nowrap justify-center p-1 rounded-xl bg-[#E8EFE5] dark:bg-[#1C261F] border border-[#CFD8CC] dark:border-[#2D3C30] gap-1 max-w-full">
          <button
            type="button"
            onClick={() => { setActiveTab('citizen'); setError(null); setSuccessMsg(null); }}
            className={`flex items-center justify-center gap-2 px-4 sm:px-6 py-2.5 rounded-lg text-xs font-bold transition ${
              activeTab === 'citizen'
                ? 'bg-white dark:bg-[#253528] text-[#1B3322] dark:text-[#E2EDE3] shadow-sm'
                : 'text-[#4A5D4E] dark:text-[#8D9F90] hover:text-[#1B3322] dark:hover:text-[#C5D5C7]'
            }`}
          >
            <Smartphone className="w-4 h-4 text-[#3D5A45] shrink-0" />
            <span>{t('login.citizenMobileAccess')}</span>
          </button>
          <button
            type="button"
            onClick={() => { setActiveTab('official'); setError(null); setSuccessMsg(null); }}
            className={`flex items-center justify-center gap-2 px-4 sm:px-6 py-2.5 rounded-lg text-xs font-bold transition ${
              activeTab === 'official'
                ? 'bg-white dark:bg-[#253528] text-[#1B3322] dark:text-[#E2EDE3] shadow-sm'
                : 'text-[#4A5D4E] dark:text-[#8D9F90] hover:text-[#1B3322] dark:hover:text-[#C5D5C7]'
            }`}
          >
            <ShieldCheck className="w-4 h-4 text-[#3D5A45] shrink-0" />
            <span>{t('login.departmentOfficialLogin')}</span>
          </button>
        </div>
      </div>

      {/* Error & Success Alerts */}
      {error && (
        <div className="max-w-xl mx-auto mb-5 p-3 rounded-xl bg-[#FDF2F2] dark:bg-[#2D1B1B] border border-[#F8B4B4] dark:border-[#5C2B2B] flex items-start gap-2.5 text-xs text-[#9B1C1C] dark:text-[#F8B4B4] font-medium shadow-sm">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}
      {successMsg && (
        <div className="max-w-xl mx-auto mb-5 p-3 rounded-xl bg-[#F0FDF4] dark:bg-[#1B2D20] border border-[#BBF7D0] dark:border-[#2D5A36] flex items-start gap-2.5 text-xs text-[#166534] dark:text-[#86EFAC] font-medium shadow-sm">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* One-click login for the three main roles (demo mode only) */}
      {demoMode && (
        <section aria-label={t('login.quickDemoLogin')} className="max-w-2xl mx-auto mb-6">
          <p className="text-center text-xs font-semibold text-[#5E7262] dark:text-[#8FA192] mb-2">{t('login.quickDemoLogin')}</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {mainRoles.map((role) => (
              <button
                key={role.key}
                type="button"
                disabled={isSubmitting}
                onClick={() => handleOfficialDemoLogin(role.key)}
                className="p-3 rounded-xl bg-white dark:bg-[#1B261D] border border-[#CFD8CC] dark:border-[#2E3E30] hover:border-[#3D5A45] text-left text-[#1B3322] dark:text-[#E2EDE3] transition disabled:opacity-60"
              >
                <span className="flex items-center gap-2 text-sm font-bold">{role.icon} {role.label}</span>
                <span className="block mt-0.5 text-[11px] text-[#5E7262] dark:text-[#8FA192]">{role.hint}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* TAB 1: CITIZEN MOBILE LOGIN */}
      {activeTab === 'citizen' && (
        <div className="max-w-xl mx-auto">
          <Card className="p-6 sm:p-8 bg-white dark:bg-[#1B261D] border-[#CFD8CC] dark:border-[#2E3E30] shadow-sm">
            <div className="text-center mb-6">
              <div className="w-12 h-12 rounded-xl bg-[#E8EFE5] dark:bg-[#263729] flex items-center justify-center text-[#3D5A45] dark:text-[#8BB094] mx-auto mb-3 shadow-xs">
                <Smartphone className="w-6 h-6" />
              </div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#E8EFE5] dark:bg-[#243527] border border-[#CFD8CC] dark:border-[#2F4233] text-[11px] font-semibold text-[#3D5A45] dark:text-[#A7C7AD] mb-2">
                <BrandLogo size="xs" showTagline={false} />
                <span className="text-[#3D5A45]/40 dark:text-[#A7C7AD]/40">•</span>
                <span>{t('login.citizenPortal')}</span>
              </div>
              <h2 className="text-xl font-extrabold text-[#1B3322] dark:text-[#E2EDE3]">
                {t('login.trackYourCybercrimeComplaint')}
              </h2>
              <p className="text-xs text-[#5E7262] dark:text-[#8FA192] mt-1.5 max-w-md mx-auto leading-relaxed">
                {t('login.securelyAccessYourRegisteredComplaintsInvestigation')}
              </p>
            </div>

            <div className="my-6 border-t border-[#CFD8CC]/60 dark:border-[#2E3E30]" />

            {!otpSent ? (
              <form onSubmit={handleSendOtp} className="space-y-5">
                <div>
                  <div className="flex items-center justify-between mb-2 gap-2">
                    <label className="block text-xs font-bold text-[#3D5A45] dark:text-[#8BB094] uppercase tracking-wider">
                      {t('login.enterRegisteredMobileNumber')}
                    </label>
                    {demoMode && seededDemoMobile && (
                      <button
                        type="button"
                        onClick={() => setMobileNumber(seededDemoMobile)}
                        className="text-[11px] font-semibold text-[#3D5A45] dark:text-[#8BB094] hover:underline"
                      >
                        {t('login.useTestNumber')}
                      </button>
                    )}
                  </div>
                  <div className="relative flex items-center shadow-xs rounded-lg">
                    <div className="absolute left-3.5 font-mono text-sm font-bold text-[#3D5A45] dark:text-[#8BB094] select-none border-r border-[#CFD8CC] dark:border-[#2E3E30] pr-3 flex items-center gap-1.5">
                      <span>+91</span>
                    </div>
                    <input
                      type="tel"
                      maxLength={10}
                      value={mobileNumber}
                      onChange={(e) => setMobileNumber(e.target.value.replace(/\D/g, ''))}
                      placeholder="9876543210"
                      className="w-full bg-[#F7F9F5] dark:bg-[#152017] border border-[#CFD8CC] dark:border-[#2E3E30] rounded-lg pl-16 pr-4 py-3 text-base text-[#1B3322] dark:text-[#E2EDE3] placeholder-[#8FA192] focus:outline-none focus:border-[#3D5A45] dark:focus:border-[#8BB094] focus:ring-1 focus:ring-[#3D5A45] font-mono tracking-wider font-semibold"
                      required
                      autoFocus
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mt-2">
                    <span className="text-[11px] text-[#5E7262] dark:text-[#8FA192]">
                      {t('login.standard10DigitIndianMobileNumber')}
                    </span>
                  </div>
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  isLoading={isSubmitting}
                  className="w-full bg-[#3D5A45] hover:bg-[#2E4534] text-white font-semibold text-sm py-3 shadow-xs"
                >
                  {t('login.sendVerificationOtp')}{' '}<ArrowRight className="w-4 h-4 ml-2" />
                </Button>
              </form>
            ) : (
              <form onSubmit={handleVerifyOtp} className="space-y-5">
                <div className="p-3.5 rounded-xl bg-[#F7F9F5] dark:bg-[#152017] border border-[#CFD8CC] dark:border-[#2E3E30] flex items-center justify-between text-xs">
                  <div>
                    <span className="text-[#5E7262] dark:text-[#8FA192] block text-[10px] font-semibold uppercase tracking-wider">
                      {t('login.verifyingMobile')}
                    </span>
                    <span className="font-mono font-bold text-sm text-[#1B3322] dark:text-[#E2EDE3]">
                      +91 {mobileNumber}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => { setOtpSent(false); setOtp(''); setOtpHint(null); }}
                    className="text-xs text-[#3D5A45] dark:text-[#8BB094] hover:underline font-bold px-2 py-1 rounded bg-[#E8EFE5] dark:bg-[#263729]"
                  >
                    {t('login.changeNumber')}
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#3D5A45] dark:text-[#8BB094] uppercase tracking-wider mb-2">
                    {t('login.enter6DigitOtpCode')}
                  </label>
                  <div className="relative">
                    <KeyRound className="w-5 h-5 text-[#5E7262] absolute left-3.5 top-3.5" />
                    <input
                      type="text"
                      maxLength={6}
                      value={otp}
                      onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                      placeholder="••••••"
                      className="w-full bg-[#F7F9F5] dark:bg-[#152017] border border-[#CFD8CC] dark:border-[#2E3E30] rounded-lg pl-11 pr-4 py-3 text-lg text-[#1B3322] dark:text-[#E2EDE3] placeholder-[#8FA192] focus:outline-none focus:border-[#3D5A45] dark:focus:border-[#8BB094] focus:ring-1 focus:ring-[#3D5A45] font-mono tracking-widest text-center font-bold"
                      required
                      autoFocus
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mt-2 text-xs text-[#5E7262] dark:text-[#8FA192]">
                    {demoMode && otpHint ? (
                      <span>
                        {t('login.demoOtpSimulated')}{' '}
                        <strong className="font-mono text-[#3D5A45] dark:text-[#8BB094] select-all">{otpHint}</strong>
                      </span>
                    ) : (
                      <span>{t('login.enterThe6DigitOtpIssued')}</span>
                    )}
                    <button
                      type="button"
                      onClick={() => handleSendOtp()}
                      className="text-[#3D5A45] dark:text-[#8BB094] hover:underline font-semibold"
                    >
                      {t('login.resendCode')}
                    </button>
                  </div>
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  isLoading={isSubmitting}
                  className="w-full bg-[#3D5A45] hover:bg-[#2E4534] text-white font-semibold text-sm py-3 shadow-xs"
                >
                  {t('login.verifyAccessComplainantDashboard')}{' '}<ArrowRight className="w-4 h-4 ml-2" />
                </Button>
              </form>
            )}

            <div className="mt-8 pt-5 border-t border-[#CFD8CC]/60 dark:border-[#2E3E30] flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left">
              <span className="text-[11px] text-[#5E7262] dark:text-[#8FA192] flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#3D5A45] dark:text-[#8BB094] shrink-0" />
                {t('login.protectedByEndToEndComplainant')}
              </span>
              <button
                type="button"
                onClick={() => navigate('/safety')}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-[#3D5A45] dark:text-[#8BB094] hover:underline"
              >
                <FileText className="w-3.5 h-3.5" />
                {t('login.registerNewComplaint')}
              </button>
            </div>
          </Card>
        </div>
      )}

      {/* TAB 2: LAW ENFORCEMENT & COMMAND LOGIN */}
      {activeTab === 'official' && (
        <div className={`grid grid-cols-1 ${demoMode ? 'lg:grid-cols-12' : 'max-w-md mx-auto'} gap-6 items-start`}>
          {/* Credentials Form */}
          <div className={demoMode ? 'lg:col-span-5' : 'w-full'}>
            <Card className="p-6 bg-white dark:bg-[#1B261D] border-[#CFD8CC] dark:border-[#2E3E30] shadow-sm">
              <div className="flex items-center gap-2.5 mb-1">
                <div className="w-9 h-9 rounded-lg bg-[#E8EFE5] dark:bg-[#263729] flex items-center justify-center text-[#3D5A45] dark:text-[#8BB094]">
                  <Lock className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-[#1B3322] dark:text-[#E2EDE3]">
                    {t('login.officialPersonnelTerminal')}
                  </h2>
                  <p className="text-xs text-[#5E7262] dark:text-[#8FA192]">
                    {t('login.cybercrimeInvestigationUnitSupervisoryAccess')}
                  </p>
                </div>
              </div>

              <div className="my-5 border-t border-[#CFD8CC]/50 dark:border-[#2E3E30]" />

              <form onSubmit={handleStandardSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[#3D5A45] dark:text-[#8BB094] uppercase tracking-wider mb-1.5">
                    {t('login.officialEmailAddress')}
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#5E7262] absolute left-3.5 top-3" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="officer@agency.gov"
                      className="w-full bg-[#F7F9F5] dark:bg-[#152017] border border-[#CFD8CC] dark:border-[#2E3E30] rounded-lg pl-10 pr-4 py-2.5 text-sm text-[#1B3322] dark:text-[#E2EDE3] placeholder-[#8FA192] focus:outline-none focus:border-[#3D5A45] dark:focus:border-[#8BB094] focus:ring-1 focus:ring-[#3D5A45] font-mono"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#3D5A45] dark:text-[#8BB094] uppercase tracking-wider mb-1.5">
                    {t('login.securePassword')}
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#5E7262] absolute left-3.5 top-3" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••••••"
                      className="w-full bg-[#F7F9F5] dark:bg-[#152017] border border-[#CFD8CC] dark:border-[#2E3E30] rounded-lg pl-10 pr-10 py-2.5 text-sm text-[#1B3322] dark:text-[#E2EDE3] placeholder-[#8FA192] focus:outline-none focus:border-[#3D5A45] dark:focus:border-[#8BB094] focus:ring-1 focus:ring-[#3D5A45] font-mono"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3.5 top-3 text-[#5E7262] hover:text-[#1B3322] dark:hover:text-[#E2EDE3] transition"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  isLoading={isSubmitting}
                  className="w-full bg-[#3D5A45] hover:bg-[#2E4534] text-white font-semibold text-xs py-2.5 shadow-xs"
                >
                  {t('login.signInToTerminal')}{' '}<ArrowRight className="w-3.5 h-3.5 ml-1.5" />
                </Button>
              </form>

              <div className="mt-5 pt-4 border-t border-[#CFD8CC]/50 dark:border-[#2E3E30] text-center">
                <span className="text-[11px] text-[#5E7262] dark:text-[#8FA192] font-mono">
                  {t('login.backendJwtHs256RateLimited5', { databaseBackend })}
                </span>
              </div>
            </Card>
          </div>

          {/* Controlled Demo Mode Quick Access (hidden completely when DEMO_MODE is off; zero passwords printed) */}
          {demoMode && (
            <div className="lg:col-span-7 space-y-3">
              <div className="p-3.5 rounded-xl bg-[#E8EFE5] dark:bg-[#1C261F] border border-[#CFD8CC] dark:border-[#2D3C30] flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold text-[#1B3322] dark:text-[#E2EDE3] uppercase tracking-wider">
                      {t('login.controlledDemoPortalAccess')}
                    </span>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#3D5A45] text-white">
                      {t('login.demoModeEnabled')}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#5E7262] dark:text-[#8FA192] mt-0.5">
                    {t('login.selectADepartmentalDivisionBelowTo')}
                  </p>
                </div>
              </div>

              {departments.map((dept) => (
                <div
                  key={dept.id}
                  className={`p-3.5 rounded-xl bg-white dark:bg-[#1B261D] border border-[#CFD8CC] dark:border-[#2E3E30] ${dept.borderColor} transition flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm`}
                >
                  <div className="flex items-start sm:items-center gap-3">
                    <div className={`w-9 h-9 rounded-lg ${dept.bgLight} ${dept.bgDark} flex items-center justify-center shrink-0 mt-0.5 sm:mt-0`}>
                      {dept.icon}
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-xs text-[#1B3322] dark:text-[#E2EDE3]">
                          {dept.name}
                        </span>
                        <span className={`font-mono text-[10px] font-bold ${dept.accentColor} ${dept.bgLight} ${dept.bgDark} px-2 py-0.5 rounded`}>
                          {dept.division}
                        </span>
                      </div>
                      <div className="mt-1 text-[11px] text-[#5E7262] dark:text-[#8FA192] font-mono">
                        <span>{dept.email}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                    <Button
                      size="sm"
                      variant={dept.id === 'cybercrime' ? 'primary' : 'secondary'}
                      onClick={() => handleOfficialDemoLogin(dept.roleKey)}
                      isLoading={isSubmitting}
                      className={`text-xs font-semibold ${
                        dept.id === 'cybercrime'
                          ? 'bg-[#3D5A45] hover:bg-[#2E4534] text-white'
                          : 'border-[#CFD8CC] dark:border-[#2E3E30]'
                      }`}
                    >
                      {t('login.quickEnter')}{' '}<ArrowRight className="w-3 h-3 ml-1" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
