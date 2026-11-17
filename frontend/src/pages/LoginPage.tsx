import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Shield,
  Lock,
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
  Key,
  Layers
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { BrandLogo } from '../components/ui/BrandLogo';
import { Role } from '../types';

interface DepartmentCredential {
  id: string;
  name: string;
  division: string;
  roleKey: string;
  email: string;
  passwordHint: string;
  icon: React.ReactNode;
  accentColor: string;
  bgLight: string;
  bgDark: string;
  borderColor: string;
}

export const LoginPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'citizen' | 'official'>('citizen');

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

  const redirectForRole = (role: Role) => {
    if (role === 'steganography_analyst') {
      navigate('/steganography');
    } else if (role === 'cyber_defense' || role === 'supervisor' || role === 'soc_analyst') {
      navigate('/defense');
    } else if (role === 'digital_forensics') {
      navigate('/forensics');
    } else {
      navigate('/safety');
    }
  };

  // --- Citizen Mobile OTP Handlers ---
  const handleSendOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    // Validate 10 digits
    const cleaned = mobileNumber.replace(/\D/g, '');
    if (cleaned.length !== 10) {
      setError('Please enter a valid 10-digit Indian mobile number (e.g. 9876543210).');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await citizenSendOtp(cleaned);
      setOtpSent(true);
      setOtp('123456'); // Pre-fill demo OTP for tester convenience
      setOtpHint(res.demo_otp || '123456');
      setSuccessMsg(`OTP sent to +91 ${cleaned.slice(0, 3)}****${cleaned.slice(-3)}. (Demo code: 123456)`);
    } catch (err: any) {
      setError(err.message || 'Failed to dispatch verification OTP.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!otp || otp.length < 4) {
      setError('Please enter the 6-digit verification code.');
      return;
    }

    setIsSubmitting(true);
    try {
      const user = await citizenVerifyOtp(mobileNumber, otp);
      redirectForRole(user.role);
    } catch (err: any) {
      setError(err.message || 'Verification failed. Please check code.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // --- Law Enforcement / Official Handlers ---
  const handleStandardSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password.trim()) {
      setError('Please provide both official email and secure password.');
      return;
    }

    setIsSubmitting(true);
    try {
      const user = await login(email.trim(), password);
      redirectForRole(user.role);
    } catch (err: any) {
      setError(err.message || 'Authentication failed. Please verify official email and password.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDepartmentSelect = (dept: DepartmentCredential) => {
    setEmail(dept.email);
    setPassword(dept.passwordHint);
    setError(null);
    setSuccessMsg(`Selected ${dept.name}. Click "Sign In to Terminal" or "Quick Enter" to proceed.`);
  };

  const handleOfficialDemoLogin = async (roleOrBadge: string) => {
    setError(null);
    setIsSubmitting(true);
    try {
      const user = await demoLogin(roleOrBadge);
      redirectForRole(user.role);
    } catch (err: any) {
      setError(err.message || `Failed to authenticate role`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const departments: DepartmentCredential[] = [
    {
      id: 'cybercrime',
      name: 'Cybercrime Investigation',
      division: 'Investigation Division',
      roleKey: 'cybercrime_investigation',
      email: 'inv001@threatshield.demo',
      passwordHint: 'TS-Inv001-2026!',
      icon: <Shield className="w-5 h-5 text-[#3D5A45] dark:text-[#8BB094]" />,
      accentColor: 'text-[#3D5A45] dark:text-[#8BB094]',
      bgLight: 'bg-[#E8EFE5]',
      bgDark: 'dark:bg-[#263729]',
      borderColor: 'hover:border-[#3D5A45]'
    },
    {
      id: 'soc',
      name: 'Security Operations Centre (SOC)',
      division: 'SOC Division',
      roleKey: 'security_operations_centre',
      email: 'soc001@threatshield.demo',
      passwordHint: 'TS-Soc001-2026!',
      icon: <Activity className="w-5 h-5 text-[#2563EB] dark:text-[#60A5FA]" />,
      accentColor: 'text-[#2563EB] dark:text-[#60A5FA]',
      bgLight: 'bg-[#EBF3FC]',
      bgDark: 'dark:bg-[#1B2B38]',
      borderColor: 'hover:border-[#2563EB]'
    },
    {
      id: 'command',
      name: 'Investigation Command',
      division: 'Command Desk',
      roleKey: 'investigation_command',
      email: 'supervisor@threatshield.demo',
      passwordHint: 'TS-Supervisor-Demo-2026!',
      icon: <Scale className="w-5 h-5 text-[#D97706] dark:text-[#FBBF24]" />,
      accentColor: 'text-[#D97706] dark:text-[#FBBF24]',
      bgLight: 'bg-[#FEF3C7]',
      bgDark: 'dark:bg-[#382F1B]',
      borderColor: 'hover:border-[#D97706]'
    },
    {
      id: 'forensics',
      name: 'Digital Forensics Laboratory',
      division: 'Forensics Lab',
      roleKey: 'digital_forensics_laboratory',
      email: 'forensics@threatshield.demo',
      passwordHint: 'TS-Forensics-Demo-2026!',
      icon: <FileSearch className="w-5 h-5 text-[#7C3AED] dark:text-[#A78BFA]" />,
      accentColor: 'text-[#7C3AED] dark:text-[#A78BFA]',
      bgLight: 'bg-[#F5F3FF]',
      bgDark: 'dark:bg-[#2D1B38]',
      borderColor: 'hover:border-[#7C3AED]'
    },
    {
      id: 'steganography',
      name: 'Steganography Studio',
      division: 'Stego Studio',
      roleKey: 'steganography_studio',
      email: 'stego@threatshield.demo',
      passwordHint: 'TS-Stego-Demo-2026!',
      icon: <Layers className="w-5 h-5 text-[#0F766E] dark:text-[#2DD4BF]" />,
      accentColor: 'text-[#0F766E] dark:text-[#2DD4BF]',
      bgLight: 'bg-[#E6F4F1]',
      bgDark: 'dark:bg-[#132A26]',
      borderColor: 'hover:border-[#0F766E]'
    }
  ];

  return (
    <div className="py-8 max-w-5xl mx-auto px-4">
      {/* Brand Header */}
      <div className="text-center mb-8 flex flex-col items-center">
        <BrandLogo size="lg" layout="stacked" showTagline={true} className="mb-2" />
        <p className="text-xs sm:text-sm text-[#4A5D4E] dark:text-[#A2B5A5] max-w-xl mx-auto font-medium tracking-wide">
          Secure Unified Authentication & Casework Command
        </p>
      </div>

      {/* Main Tabs */}
      <div className="flex justify-center mb-6">
        <div className="inline-flex p-1 rounded-xl bg-[#E8EFE5] dark:bg-[#1C261F] border border-[#CFD8CC] dark:border-[#2D3C30]">
          <button
            type="button"
            onClick={() => { setActiveTab('citizen'); setError(null); setSuccessMsg(null); }}
            className={`flex items-center gap-2 px-6 py-2.5 rounded-lg text-xs font-bold transition ${
              activeTab === 'citizen'
                ? 'bg-white dark:bg-[#253528] text-[#1B3322] dark:text-[#E2EDE3] shadow-sm'
                : 'text-[#4A5D4E] dark:text-[#8D9F90] hover:text-[#1B3322] dark:hover:text-[#C5D5C7]'
            }`}
          >
            <Smartphone className="w-4 h-4 text-[#3D5A45]" />
            Citizen Mobile Access (Victim / Complainant)
          </button>
          <button
            type="button"
            onClick={() => { setActiveTab('official'); setError(null); setSuccessMsg(null); }}
            className={`flex items-center gap-2 px-6 py-2.5 rounded-lg text-xs font-bold transition ${
              activeTab === 'official'
                ? 'bg-white dark:bg-[#253528] text-[#1B3322] dark:text-[#E2EDE3] shadow-sm'
                : 'text-[#4A5D4E] dark:text-[#8D9F90] hover:text-[#1B3322] dark:hover:text-[#C5D5C7]'
            }`}
          >
            <ShieldCheck className="w-4 h-4 text-[#3D5A45]" />
            Department-Based Official Login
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

      {/* TAB 1: CITIZEN MOBILE LOGIN */}
      {activeTab === 'citizen' && (
        <div className="max-w-xl mx-auto">
          <Card className="p-8 bg-white dark:bg-[#1B261D] border-[#CFD8CC] dark:border-[#2E3E30] shadow-sm">
            <div className="text-center mb-6">
              <div className="w-12 h-12 rounded-xl bg-[#E8EFE5] dark:bg-[#263729] flex items-center justify-center text-[#3D5A45] dark:text-[#8BB094] mx-auto mb-3 shadow-xs">
                <Smartphone className="w-6 h-6" />
              </div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#E8EFE5] dark:bg-[#243527] border border-[#CFD8CC] dark:border-[#2F4233] text-[11px] font-semibold text-[#3D5A45] dark:text-[#A7C7AD] mb-2">
                <BrandLogo size="xs" showTagline={false} />
                <span className="text-[#3D5A45]/40 dark:text-[#A7C7AD]/40">•</span>
                <span>Citizen Portal</span>
              </div>
              <h2 className="text-xl font-extrabold text-[#1B3322] dark:text-[#E2EDE3]">
                Track Your Cybercrime Complaint
              </h2>
              <p className="text-xs text-[#5E7262] dark:text-[#8FA192] mt-1.5 max-w-md mx-auto leading-relaxed">
                Securely access your registered complaints, investigation updates, and private communication with your assigned investigation officer.
              </p>
            </div>

            <div className="my-6 border-t border-[#CFD8CC]/60 dark:border-[#2E3E30]" />

            {!otpSent ? (
              <form onSubmit={handleSendOtp} className="space-y-5">
                <div>
                  <label className="block text-xs font-bold text-[#3D5A45] dark:text-[#8BB094] uppercase tracking-wider mb-2">
                    Enter Registered Mobile Number
                  </label>
                  <div className="relative flex items-center shadow-xs rounded-lg">
                    <div className="absolute left-3.5 font-mono text-sm font-bold text-[#3D5A45] dark:text-[#8BB094] select-none border-r border-[#CFD8CC] dark:border-[#2E3E30] pr-3 flex items-center gap-1.5">
                      <span>🇮🇳</span>
                      <span>+91</span>
                    </div>
                    <input
                      type="tel"
                      maxLength={10}
                      value={mobileNumber}
                      onChange={(e) => setMobileNumber(e.target.value.replace(/\D/g, ''))}
                      placeholder="9876543210"
                      className="w-full bg-[#F7F9F5] dark:bg-[#152017] border border-[#CFD8CC] dark:border-[#2E3E30] rounded-lg pl-24 pr-4 py-3 text-base text-[#1B3322] dark:text-[#E2EDE3] placeholder-[#8FA192] focus:outline-none focus:border-[#3D5A45] dark:focus:border-[#8BB094] focus:ring-1 focus:ring-[#3D5A45] font-mono tracking-wider font-semibold"
                      required
                      autoFocus
                    />
                  </div>
                  <div className="flex items-center justify-between mt-2">
                    <span className="text-[11px] text-[#5E7262] dark:text-[#8FA192]">
                      Standard 10-digit Indian mobile number
                    </span>
                    <span className="text-[11px] text-[#3D5A45] dark:text-[#8BB094] font-medium">
                      Demo OTP: 123456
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
                  Send Verification OTP <ArrowRight className="w-4 h-4 ml-2" />
                </Button>
              </form>
            ) : (
              <form onSubmit={handleVerifyOtp} className="space-y-5">
                <div className="p-3.5 rounded-xl bg-[#F7F9F5] dark:bg-[#152017] border border-[#CFD8CC] dark:border-[#2E3E30] flex items-center justify-between text-xs">
                  <div>
                    <span className="text-[#5E7262] dark:text-[#8FA192] block text-[10px] font-semibold uppercase tracking-wider">
                      Verifying Mobile
                    </span>
                    <span className="font-mono font-bold text-sm text-[#1B3322] dark:text-[#E2EDE3]">
                      +91 {mobileNumber}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setOtpSent(false)}
                    className="text-xs text-[#3D5A45] dark:text-[#8BB094] hover:underline font-bold px-2 py-1 rounded bg-[#E8EFE5] dark:bg-[#263729]"
                  >
                    Change Number
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#3D5A45] dark:text-[#8BB094] uppercase tracking-wider mb-2">
                    Enter 6-Digit OTP Code
                  </label>
                  <div className="relative">
                    <KeyRound className="w-5 h-5 text-[#5E7262] absolute left-3.5 top-3.5" />
                    <input
                      type="text"
                      maxLength={6}
                      value={otp}
                      onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                      placeholder="123456"
                      className="w-full bg-[#F7F9F5] dark:bg-[#152017] border border-[#CFD8CC] dark:border-[#2E3E30] rounded-lg pl-11 pr-4 py-3 text-lg text-[#1B3322] dark:text-[#E2EDE3] placeholder-[#8FA192] focus:outline-none focus:border-[#3D5A45] dark:focus:border-[#8BB094] focus:ring-1 focus:ring-[#3D5A45] font-mono tracking-widest text-center font-bold"
                      required
                      autoFocus
                    />
                  </div>
                  <div className="flex items-center justify-between mt-2 text-xs text-[#5E7262] dark:text-[#8FA192]">
                    <span>Verification Code: <strong className="font-mono text-[#3D5A45] dark:text-[#8BB094]">{otpHint || '123456'}</strong></span>
                    <button
                      type="button"
                      onClick={() => handleSendOtp()}
                      className="text-[#3D5A45] dark:text-[#8BB094] hover:underline font-semibold"
                    >
                      Resend Code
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
                  Verify & Access Complainant Dashboard <ArrowRight className="w-4 h-4 ml-2" />
                </Button>
              </form>
            )}

            <div className="mt-8 pt-5 border-t border-[#CFD8CC]/60 dark:border-[#2E3E30] flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left">
              <span className="text-[11px] text-[#5E7262] dark:text-[#8FA192] flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#3D5A45] dark:text-[#8BB094] shrink-0" />
                Protected by End-to-End Complainant Privacy Isolation
              </span>
              <button
                type="button"
                onClick={() => navigate('/safety')}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-[#3D5A45] dark:text-[#8BB094] hover:underline"
              >
                <FileText className="w-3.5 h-3.5" />
                Register New Complaint
              </button>
            </div>
          </Card>
        </div>
      )}

      {/* TAB 2: LAW ENFORCEMENT & COMMAND LOGIN */}
      {activeTab === 'official' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start max-w-5xl mx-auto">
          {/* Credentials Form */}
          <div className="lg:col-span-5">
            <Card className="p-6 bg-white dark:bg-[#1B261D] border-[#CFD8CC] dark:border-[#2E3E30] shadow-sm">
              <div className="flex items-center gap-2.5 mb-1">
                <div className="w-9 h-9 rounded-lg bg-[#E8EFE5] dark:bg-[#263729] flex items-center justify-center text-[#3D5A45] dark:text-[#8BB094]">
                  <Lock className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-[#1B3322] dark:text-[#E2EDE3]">
                    Official Personnel Terminal
                  </h2>
                  <p className="text-xs text-[#5E7262] dark:text-[#8FA192]">
                    Cybercrime investigation unit & supervisory access
                  </p>
                </div>
              </div>

              <div className="my-5 border-t border-[#CFD8CC]/50 dark:border-[#2E3E30]" />

              <form onSubmit={handleStandardSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[#3D5A45] dark:text-[#8BB094] uppercase tracking-wider mb-1.5">
                    Official Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#5E7262] absolute left-3.5 top-3" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="inv001@threatshield.demo"
                      className="w-full bg-[#F7F9F5] dark:bg-[#152017] border border-[#CFD8CC] dark:border-[#2E3E30] rounded-lg pl-10 pr-4 py-2.5 text-sm text-[#1B3322] dark:text-[#E2EDE3] placeholder-[#8FA192] focus:outline-none focus:border-[#3D5A45] dark:focus:border-[#8BB094] focus:ring-1 focus:ring-[#3D5A45] font-mono"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#3D5A45] dark:text-[#8BB094] uppercase tracking-wider mb-1.5">
                    Secure Password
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
                  Sign In to Terminal <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
                </Button>
              </form>

              <div className="mt-5 pt-4 border-t border-[#CFD8CC]/50 dark:border-[#2E3E30] text-center">
                <span className="text-[11px] text-[#5E7262] dark:text-[#8FA192] font-mono">
                  Environment: Local Async SQLite • JWT HS256 Protected
                </span>
              </div>
            </Card>
          </div>

          {/* Department-Based Credentials & Quick Access */}
          <div className="lg:col-span-7 space-y-3">
            <div className="p-3.5 rounded-xl bg-[#E8EFE5] dark:bg-[#1C261F] border border-[#CFD8CC] dark:border-[#2D3C30] flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-[#1B3322] dark:text-[#E2EDE3] uppercase tracking-wider">
                    Official Department Logins
                  </span>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#3D5A45] text-white">
                    5 Operational Divisions
                  </span>
                </div>
                <p className="text-[11px] text-[#5E7262] dark:text-[#8FA192] mt-0.5">
                  Select a department to populate credentials, or click Quick Enter to sign in directly.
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
                    <div className="flex items-center gap-3 mt-1 text-[11px] text-[#5E7262] dark:text-[#8FA192] font-mono">
                      <span>{dept.email}</span>
                      <span>•</span>
                      <span className="text-[#889B8B] dark:text-[#6E8271]">{dept.passwordHint}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                  <button
                    type="button"
                    onClick={() => handleDepartmentSelect(dept)}
                    title="Copy to login fields"
                    className="p-1.5 rounded-lg border border-[#CFD8CC] dark:border-[#2E3E30] hover:bg-[#E8EFE5] dark:hover:bg-[#253528] text-xs text-[#3D5A45] dark:text-[#8BB094] transition"
                  >
                    <Key className="w-3.5 h-3.5" />
                  </button>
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
                    Quick Enter <ArrowRight className="w-3 h-3 ml-1" />
                  </Button>
                </div>
              </div>
            ))}

          </div>
        </div>
      )}
    </div>
  );
};
