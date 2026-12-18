import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  Shield, 
  FileSearch, 
  HelpCircle, 
  ArrowRight, 
  Sparkles, 
  Gamepad2, 
  Activity, 
  CheckCircle,
  PhoneCall,
  Network,
  Bot,
  ShieldAlert,
  Eye,
  Scale,
  Clock
} from 'lucide-react';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { BrandLogo } from '../components/ui/BrandLogo';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../api/client';
import { Role } from '../types';

interface PublicMetrics {
  total_cases: number;
  pending_cases: number;
  under_investigation_cases: number;
  resolved_cases: number;
  total_incidents: number;
  contained_incidents: number;
  active_firewall_rules: number;
  playable_crime_scenarios: number;
  playable_defense_scenarios: number;
  recent_activity: Array<{
    case_number: string;
    category: string;
    severity: string;
    status: string;
    updated_at: string | null;
  }>;
}

export const PlatformHub: React.FC = () => {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const [metrics, setMetrics] = useState<PublicMetrics | null>(null);
  const [metricsLoading, setMetricsLoading] = useState<boolean>(true);

  useEffect(() => {
    let mounted = true;
    apiRequest<PublicMetrics>('/intelligence/public-metrics')
      .then((data) => {
        if (mounted) setMetrics(data);
      })
      .catch(() => {
        if (mounted) setMetrics(null);
      })
      .finally(() => {
        if (mounted) setMetricsLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const handlePortalEnter = (_role: Role, targetPath: string) => {
    if (isAuthenticated) {
      navigate(targetPath);
    } else {
      navigate(`/login?redirect=${encodeURIComponent(targetPath)}`);
    }
  };

  return (
    <div className="py-4 sm:py-6 max-w-7xl mx-auto px-3 sm:px-4 space-y-8 sm:space-y-10 overflow-x-hidden">
      
      {/* Hero Section */}
      <div className="text-center space-y-4 max-w-3xl mx-auto pt-2 sm:pt-4 flex flex-col items-center">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-secondaryBg border border-shieldBorder text-electricCyan text-[11px] sm:text-xs font-mono uppercase tracking-wider font-semibold">
          <Sparkles className="w-3.5 h-3.5 shrink-0" />
          <span>Cybersecurity, Forensics & Digital Trust</span>
        </div>
        <div className="py-1 sm:py-2 max-w-full">
          <BrandLogo size="xl" layout="stacked" showTagline={true} />
        </div>
        <p className="text-xs sm:text-sm text-secondaryText max-w-2xl mx-auto leading-relaxed px-2">
          An integrated cyber operations and digital investigation platform featuring evidence-backed workflows,
          digital forensic hashing & EXIF/GPS inspection, spatial LSB steganography analysis, and citizen fraud defenses.
        </p>
        
        {/* Quick Portal Switcher */}
        <div className="flex flex-col sm:flex-row flex-wrap justify-center gap-2.5 sm:gap-3 pt-2 w-full sm:w-auto px-2 sm:px-0">
          <Button 
            variant="primary" 
            size="md"
            className="w-full sm:w-auto justify-center"
            onClick={() => handlePortalEnter('cyber_defense', '/defense')}
          >
            <Shield className="w-4 h-4 mr-1.5 shrink-0" /> Launch Cyber Defense
          </Button>
          <Button 
            variant="secondary" 
            size="md"
            onClick={() => handlePortalEnter('steganography_analyst', '/steganography')}
            className="w-full sm:w-auto justify-center border-[#0F766E]/40 text-[#0F766E] dark:text-[#2DD4BF] hover:bg-[#E6F4F1] dark:hover:bg-[#132A26]"
          >
            <Eye className="w-4 h-4 mr-1.5 shrink-0" /> Steganography Studio
          </Button>
          <Button 
            variant="violet" 
            size="md"
            className="w-full sm:w-auto justify-center"
            onClick={() => handlePortalEnter('digital_forensics', '/forensics')}
          >
            <FileSearch className="w-4 h-4 mr-1.5 shrink-0" /> Digital Forensics Lab
          </Button>
          <Button 
            variant="secondary" 
            size="md"
            className="w-full sm:w-auto justify-center"
            onClick={() => navigate('/safety')}
          >
            <HelpCircle className="w-4 h-4 mr-1.5 shrink-0" /> Public Cyber Safety
          </Button>
        </div>
      </div>

      {/* GUIDED DEMONSTRATION STORYLINE BANNER */}
      <div className="p-4 sm:p-6 rounded-2xl bg-gradient-to-br from-cardBg via-secondaryBg/40 to-cardBg border-2 border-[#B8C4B0] dark:border-[#3D4E43] shadow-card space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between pb-3 border-b border-shieldBorder gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="p-1.5 rounded-lg bg-[#DCE5D4] dark:bg-[#27372C] text-forestGreen font-bold shrink-0">
                <Sparkles className="w-4 h-4" />
              </span>
              <h2 className="text-base sm:text-lg font-bold text-forestGreen">
                End-to-End Cybercrime Investigation Storyline
              </h2>
              <Badge variant="cyan">Controlled Synthetic Case</Badge>
            </div>
            <p className="text-xs text-secondaryText">
              Follow the database-backed progression of our controlled synthetic UPI job scam case across portals:
            </p>
          </div>
          <div className="text-xs font-mono text-secondaryText bg-cardBg px-3 py-1.5 rounded-lg border border-shieldBorder shrink-0 self-start md:self-auto">
            Synthetic Case: <strong className="text-forestGreen font-bold">CAS-2026-7820</strong>
          </div>
        </div>

        {/* 6 Storyline Steps */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div 
            onClick={() => navigate('/safety')}
            className="p-3.5 rounded-xl bg-cardBg border border-shieldBorder hover:border-[#B8C4B0] dark:hover:border-[#3D4E43] transition cursor-pointer flex flex-col justify-between space-y-2 group"
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-forestGreen">Step 1 • Citizen</span>
                <PhoneCall className="w-3.5 h-3.5 text-secondaryText group-hover:text-forestGreen" />
              </div>
              <h4 className="text-xs font-bold text-primaryText mt-1">File Scam Report</h4>
              <p className="text-[11px] text-secondaryText mt-0.5">
                Rahul reports ₹25k job fee to <code className="text-forestGreen">quickrefunder99@okaxis</code> (CMP-2026-4491).
              </p>
            </div>
            <div className="text-[10px] font-semibold text-forestGreen flex items-center gap-0.5">
              Public Portal <ArrowRight className="w-3 h-3" />
            </div>
          </div>

          <div 
            onClick={() => handlePortalEnter('cyber_defense', '/defense')}
            className="p-3.5 rounded-xl bg-cardBg border border-shieldBorder hover:border-[#B8C4B0] dark:hover:border-[#3D4E43] transition cursor-pointer flex flex-col justify-between space-y-2 group"
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-forestGreen">Step 2 • SOC Triage</span>
                <Shield className="w-3.5 h-3.5 text-secondaryText group-hover:text-forestGreen" />
              </div>
              <h4 className="text-xs font-bold text-primaryText mt-1">Promote to Case</h4>
              <p className="text-[11px] text-secondaryText mt-0.5">
                Complaint promoted to active police case <strong className="text-primaryText">CAS-2026-7820</strong> in Defense SOC.
              </p>
            </div>
            <div className="text-[10px] font-semibold text-forestGreen flex items-center gap-0.5">
              Defense Portal <ArrowRight className="w-3 h-3" />
            </div>
          </div>

          <div 
            onClick={() => handlePortalEnter('digital_forensics', '/forensics')}
            className="p-3.5 rounded-xl bg-cardBg border border-shieldBorder hover:border-[#B8C4B0] dark:hover:border-[#3D4E43] transition cursor-pointer flex flex-col justify-between space-y-2 group"
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#5D5179] dark:text-[#9F92BD]">Step 3 • Forensics</span>
                <FileSearch className="w-3.5 h-3.5 text-secondaryText group-hover:text-[#5D5179]" />
              </div>
              <h4 className="text-xs font-bold text-primaryText mt-1">Decode Stego Carrier</h4>
              <p className="text-[11px] text-secondaryText mt-0.5">
                Extract hidden LSB payload <code className="text-[#5D5179] dark:text-[#9F92BD]">OPERATION SHADOWVAULT</code> from offer letter.
              </p>
            </div>
            <div className="text-[10px] font-semibold text-[#5D5179] dark:text-[#9F92BD] flex items-center gap-0.5">
              Forensics Portal <ArrowRight className="w-3 h-3" />
            </div>
          </div>

          <div 
            onClick={() => handlePortalEnter('cyber_defense', '/defense')}
            className="p-3.5 rounded-xl bg-cardBg border border-shieldBorder hover:border-[#B8C4B0] dark:hover:border-[#3D4E43] transition cursor-pointer flex flex-col justify-between space-y-2 group"
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-forestGreen">Step 4 • Syndicate</span>
                <Network className="w-3.5 h-3.5 text-secondaryText group-hover:text-forestGreen" />
              </div>
              <h4 className="text-xs font-bold text-primaryText mt-1">Cross-Case Correlation</h4>
              <p className="text-[11px] text-secondaryText mt-0.5">
                Engine links shared VPA & IP <code className="text-forestGreen">198.51.100.24</code> to ShadowVault (CAS-2026-9014).
              </p>
            </div>
            <div className="text-[10px] font-semibold text-forestGreen flex items-center gap-0.5">
              Intelligence Tab <ArrowRight className="w-3 h-3" />
            </div>
          </div>

          <div 
            onClick={() => handlePortalEnter('cyber_defense', '/defense')}
            className="p-3.5 rounded-xl bg-cardBg border border-shieldBorder hover:border-[#B8C4B0] dark:hover:border-[#3D4E43] transition cursor-pointer flex flex-col justify-between space-y-2 group"
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-forestGreen">Step 5 • AI Copilot</span>
                <Bot className="w-3.5 h-3.5 text-secondaryText group-hover:text-forestGreen" />
              </div>
              <h4 className="text-xs font-bold text-primaryText mt-1">AI Evidence Citations</h4>
              <p className="text-[11px] text-secondaryText mt-0.5">
                Query AI Detective: citations link directly to real seized files and SHA-256 hashes.
              </p>
            </div>
            <div className="text-[10px] font-semibold text-forestGreen flex items-center gap-0.5">
              Assistant Tab <ArrowRight className="w-3 h-3" />
            </div>
          </div>

          <div 
            onClick={() => handlePortalEnter('cyber_defense', '/defense')}
            className="p-3.5 rounded-xl bg-cardBg border border-shieldBorder hover:border-statusRedBorder transition cursor-pointer flex flex-col justify-between space-y-2 group"
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-statusRedText">Step 6 • Containment</span>
                <ShieldAlert className="w-3.5 h-3.5 text-secondaryText group-hover:text-statusRedText" />
              </div>
              <h4 className="text-xs font-bold text-primaryText mt-1">Simulate Neutralization</h4>
              <p className="text-[11px] text-secondaryText mt-0.5">
                Execute sandboxed IP block on <code className="text-statusRedText font-mono">198.51.100.24</code> with immutable audit trail.
              </p>
            </div>
            <div className="text-[10px] font-semibold text-statusRedText flex items-center gap-0.5">
              Containment Tab <ArrowRight className="w-3 h-3" />
            </div>
          </div>
        </div>
      </div>

      {/* Live Database Case & System Telemetry Bar */}
      <div className="space-y-3">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 p-4 rounded-xl bg-cardBg border border-shieldBorder shadow-card">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-secondaryBg border border-shieldBorder flex items-center justify-center text-electricCyan shrink-0">
              <Activity className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] text-secondaryText font-medium truncate">Total Cases (Live DB)</div>
              <div className="text-sm font-bold text-primaryText font-mono">
                {metricsLoading ? 'Loading...' : (metrics ? `${metrics.total_cases} Cases` : 'Unavailable')}
              </div>
              {metrics && (
                <div className="text-[10px] text-secondaryText truncate">
                  {metrics.pending_cases} Pending • {metrics.under_investigation_cases} Active • {metrics.resolved_cases} Resolved
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-statusGreenBg border border-statusGreenBorder flex items-center justify-center text-statusGreenText shrink-0">
              <CheckCircle className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] text-secondaryText font-medium truncate">SOC & Firewall State</div>
              <div className="text-sm font-bold text-statusGreenText font-mono">
                {metricsLoading ? 'Loading...' : (metrics ? `${metrics.total_incidents} Incidents • ${metrics.active_firewall_rules} Rules` : 'Unavailable')}
              </div>
              {metrics && (
                <div className="text-[10px] text-secondaryText truncate">
                  {metrics.contained_incidents} Simulated Contained
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-statusPurpleBg border border-statusPurpleBorder flex items-center justify-center text-statusPurpleText shrink-0">
              <Gamepad2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] text-secondaryText font-medium truncate">Crime Simulator</div>
              <div className="text-sm font-bold text-statusPurpleText font-mono">
                {metrics ? `${metrics.playable_crime_scenarios} Scenarios Inside` : '2 Scenarios Inside'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-statusRedBg border border-statusRedBorder flex items-center justify-center text-statusRedText shrink-0">
              <PhoneCall className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] text-secondaryText font-medium truncate">National Helpline</div>
              <div className="text-sm font-bold text-statusRedText truncate">1930 / cybercrime.gov.in</div>
            </div>
          </div>
        </div>

        {/* Live Recent Case Activity Strip */}
        {metrics && metrics.recent_activity && metrics.recent_activity.length > 0 && (
          <div className="p-3 rounded-xl bg-secondaryBg/40 border border-shieldBorder flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1 font-bold text-forestGreen uppercase text-[10px] tracking-wider shrink-0">
              <Clock className="w-3.5 h-3.5" /> Live Case Activity:
            </span>
            {metrics.recent_activity.map((act) => (
              <span
                key={act.case_number}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-cardBg border border-shieldBorder text-[11px] font-mono text-primaryText"
              >
                <strong className="text-forestGreen">{act.case_number}</strong>
                <span className="text-secondaryText">• {act.status}</span>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* FIVE OPERATIONAL DEPARTMENTS & CITIZEN PORTAL */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-primaryText">Operational Departments & Specialized Portals</h2>
            <p className="text-xs text-secondaryText">Select an operational department to enter its specialized workspace.</p>
          </div>
          <Badge variant="cyan">5 Specialized Departments</Badge>
        </div>

        {/* 5 Department Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          
          {/* 1. Cybercrime Investigation */}
          <Card className="p-5 bg-cardBg border-shieldBorder hover:border-[#3D5A45] shadow-card flex flex-col justify-between transition">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-[#E8EFE5] dark:bg-[#263729] flex items-center justify-center text-[#3D5A45] shadow-xs">
                  <Shield className="w-5 h-5" />
                </div>
                <Badge variant="cyan">Investigation Division</Badge>
              </div>
              <div>
                <h3 className="text-base font-bold text-primaryText">Cybercrime Investigation</h3>
                <p className="text-xs text-secondaryText mt-1">
                  Financial fraud syndicates, 12-stage guided investigation, USB evidence vault, and 15-section judicial dossier synthesis.
                </p>
              </div>
            </div>
            <div className="pt-4 mt-2 border-t border-shieldBorder">
              <Button 
                variant="primary" 
                className="w-full text-xs bg-[#3D5A45] hover:bg-[#2E4534] text-white"
                onClick={() => handlePortalEnter('cyber_defense', '/defense')}
              >
                Enter Cybercrime Investigation <ArrowRight className="w-3.5 h-3.5 ml-1" />
              </Button>
            </div>
          </Card>

          {/* 2. Security Operations Centre */}
          <Card className="p-5 bg-cardBg border-shieldBorder hover:border-[#2563EB] shadow-card flex flex-col justify-between transition">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-[#EBF3FC] dark:bg-[#1B2B38] flex items-center justify-center text-[#2563EB] shadow-xs">
                  <Activity className="w-5 h-5" />
                </div>
                <Badge variant="cyan">SOC Division</Badge>
              </div>
              <div>
                <h3 className="text-base font-bold text-primaryText">Security Operations Centre (SOC)</h3>
                <p className="text-xs text-secondaryText mt-1">
                  Tier-1 ingress telemetry, P1-P4 alert triage, suspicious IP/domain tracking, syslog correlation, and escalation.
                </p>
              </div>
            </div>
            <div className="pt-4 mt-2 border-t border-shieldBorder">
              <Button 
                variant="secondary" 
                className="w-full text-xs border-[#CFD8CC] dark:border-[#2E3E30]"
                onClick={() => handlePortalEnter('soc_analyst', '/defense')}
              >
                Enter SOC Workspace <ArrowRight className="w-3.5 h-3.5 ml-1" />
              </Button>
            </div>
          </Card>

          {/* 3. Investigation Command */}
          <Card className="p-5 bg-cardBg border-shieldBorder hover:border-[#D97706] shadow-card flex flex-col justify-between transition">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-lg bg-[#FEF3C7] dark:bg-[#382F1B] flex items-center justify-center text-[#D97706] shadow-xs">
                  <Scale className="w-5 h-5" />
                </div>
                <Badge variant="warning">Command Desk</Badge>
              </div>
              <div>
                <h3 className="text-base font-bold text-primaryText">Investigation Command</h3>
                <p className="text-xs text-secondaryText mt-1">
                  Supervisory caseload balancing, specialization-based officer assignment, official directives, and report approval.
                </p>
              </div>
            </div>
            <div className="pt-4 mt-2 border-t border-shieldBorder">
              <Button 
                variant="secondary" 
                className="w-full text-xs border-[#CFD8CC] dark:border-[#2E3E30]"
                onClick={() => handlePortalEnter('supervisor', '/defense')}
              >
                Enter Investigation Command <ArrowRight className="w-3.5 h-3.5 ml-1" />
              </Button>
            </div>
          </Card>

          {/* 4. Digital Forensics Laboratory */}
          <Card className="p-5 bg-cardBg border-shieldBorder hover:border-[#7C3AED] shadow-card flex flex-col justify-between transition">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-lg bg-[#F5F3FF] dark:bg-[#2D1B38] flex items-center justify-center text-[#7C3AED] shadow-xs">
                  <FileSearch className="w-5 h-5" />
                </div>
                <Badge variant="violet">Forensics Lab</Badge>
              </div>
              <div>
                <h3 className="text-base font-bold text-primaryText">Digital Forensics Laboratory</h3>
                <p className="text-xs text-secondaryText mt-1">
                  Simulated write-blocker evidence intake, EXIF/GPS parsing, SHA-256/SHA-512 verification, and crime timeline simulations.
                </p>
              </div>
            </div>
            <div className="pt-4 mt-2 border-t border-shieldBorder">
              <Button 
                variant="secondary" 
                className="w-full text-xs border-[#CFD8CC] dark:border-[#2E3E30]"
                onClick={() => handlePortalEnter('digital_forensics', '/forensics')}
              >
                Enter Digital Forensics <ArrowRight className="w-3.5 h-3.5 ml-1" />
              </Button>
            </div>
          </Card>

          {/* 5. Steganography Studio — NEW */}
          <Card className="p-5 bg-cardBg border-shieldBorder hover:border-[#0F766E] shadow-card flex flex-col justify-between transition">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-lg bg-[#E6F4F1] dark:bg-[#132A26] flex items-center justify-center text-[#0F766E] dark:text-[#2DD4BF] shadow-xs">
                  <Eye className="w-5 h-5" />
                </div>
                <span className="font-mono text-[10px] font-bold text-[#0F766E] dark:text-[#2DD4BF] bg-[#E6F4F1] dark:bg-[#132A26] px-2 py-0.5 rounded border border-[#0F766E]/30">
                  Stego Studio
                </span>
              </div>
              <div>
                <h3 className="text-base font-bold text-primaryText">Steganography Studio</h3>
                <p className="text-xs text-secondaryText mt-1">
                  8-bit plane decomposition, Chi-Square PoV inspection, spatial heuristic scoring, and TSG1 / generic LSB payload extraction.
                </p>
              </div>
            </div>
            <div className="pt-4 mt-2 border-t border-shieldBorder">
              <Button 
                variant="primary" 
                className="w-full text-xs bg-[#0F766E] hover:bg-[#0D655E] text-white"
                onClick={() => handlePortalEnter('steganography_analyst', '/steganography')}
              >
                Enter Steganography Studio <ArrowRight className="w-3.5 h-3.5 ml-1" />
              </Button>
            </div>
          </Card>

          {/* Public Cyber Safety & Citizen Grievance Portal */}
          <Card className="p-5 bg-cardBg border-shieldBorder hover:border-[#1E5E2E] shadow-card flex flex-col justify-between transition">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-lg bg-statusGreenBg flex items-center justify-center text-statusGreenText shadow-xs">
                  <HelpCircle className="w-5 h-5" />
                </div>
                <Badge variant="success">Citizen Safety</Badge>
              </div>
              <div>
                <h3 className="text-base font-bold text-primaryText">Public Cyber Safety</h3>
                <p className="text-xs text-secondaryText mt-1">
                  Public cybercrime reporting, 10-digit mobile tracking, 3-stage UPI fraud shield, and educational simulations.
                </p>
              </div>
            </div>
            <div className="pt-4 mt-2 border-t border-shieldBorder">
              <Button 
                variant="secondary" 
                className="w-full text-xs border-[#CFD8CC] dark:border-[#2E3E30]"
                onClick={() => navigate('/safety')}
              >
                Access Public Cyber Safety <ArrowRight className="w-3.5 h-3.5 ml-1" />
              </Button>
            </div>
          </Card>

        </div>
      </div>

      {/* Shared Platform Feature Matrix */}
      <Card className="p-6 bg-secondaryBg/40 border-shieldBorder space-y-4">
        <h3 className="text-sm font-bold text-primaryText uppercase tracking-wider">
          Unified Platform Architecture & Verification Standards
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-secondaryText">
          <div className="space-y-1 p-3.5 rounded-lg bg-cardBg border border-shieldBorder shadow-sm">
            <div className="font-semibold text-primaryText flex items-center gap-1.5">
              <CheckCircle className="w-4 h-4 text-electricCyan" /> Unified JWT Authentication
            </div>
            <p>Single sign-on architecture supporting role-based access for Cyber Defense, Digital Forensics, and Public Safety.</p>
          </div>
          <div className="space-y-1 p-3.5 rounded-lg bg-cardBg border border-shieldBorder shadow-sm">
            <div className="font-semibold text-primaryText flex items-center gap-1.5">
              <CheckCircle className="w-4 h-4 text-shieldViolet" /> Hash-Chained Audit & Evidence Seals
            </div>
            <p>Every seized digital artifact is hashed with SHA-256 and recorded in a SHA-256 hash-chained audit trail with verification support.</p>
          </div>
          <div className="space-y-1 p-3.5 rounded-lg bg-cardBg border border-shieldBorder shadow-sm">
            <div className="font-semibold text-primaryText flex items-center gap-1.5">
              <CheckCircle className="w-4 h-4 text-shieldSuccess" /> Statutory Helpline Integration
            </div>
            <p>Direct citizen routing to the Indian National Cybercrime Helpline 1930 and cybercrime.gov.in e-FIR portal.</p>
          </div>
        </div>
      </Card>

      {/* Methodology & How We Tested */}
      <Card className="p-6 bg-cardBg border-shieldBorder space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-primaryText uppercase tracking-wider">
              Methodology &amp; How We Tested (Observed Synthetic Evaluation)
            </h3>
            <p className="text-xs text-secondaryText mt-0.5">
              Measurements recorded directly against local backend modules using controlled synthetic inputs — zero fabricated external benchmarks.
            </p>
          </div>
          <span className="text-[11px] font-mono px-2.5 py-1 rounded bg-secondaryBg border border-shieldBorder text-secondaryText shrink-0">
            Scope: Internal Synthetic Test Harness
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-shieldBorder text-secondaryText">
                <th className="py-2 pr-3 font-semibold">Module Evaluated</th>
                <th className="py-2 pr-3 font-semibold">Dataset (Clean vs Positive)</th>
                <th className="py-2 pr-3 font-semibold">Observed Outcomes</th>
                <th className="py-2 font-semibold">Known Limitations &amp; Untested Scope</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-shieldBorder/60 text-primaryText">
              <tr>
                <td className="py-2.5 pr-3 font-semibold">Steganography LSB &amp; TSG1</td>
                <td className="py-2.5 pr-3 font-mono text-[11px]">n=8 PNG (4 clean, 2 TSG1, 2 raw LSB)</td>
                <td className="py-2.5 pr-3 font-mono text-[11px]">TP: 4/4 • TN: 4/4 • FP: 0 • FN: 0</td>
                <td className="py-2.5 text-secondaryText">PNG RGB LSB &amp; EOI carving only; no JPEG DCT extraction; BOSSbase/ALASKA2 corpora not tested.</td>
              </tr>
              <tr>
                <td className="py-2.5 pr-3 font-semibold">SOC Log Correlation Engine</td>
                <td className="py-2.5 pr-3 font-mono text-[11px]">n=6 logs (3 benign, 3 attack telemetry)</td>
                <td className="py-2.5 pr-3 font-mono text-[11px]">TP: 2/3 • TN: 3/3 • FP: 0 • FN: 1</td>
                <td className="py-2.5 text-secondaryText">Rule-correlated auth/shell engine; catches T1110→T1078 &amp; curl|bash; missed bespoke HTTP dump line outside rule set.</td>
              </tr>
              <tr>
                <td className="py-2.5 pr-3 font-semibold">Citizen Scam Scorer</td>
                <td className="py-2.5 pr-3 font-mono text-[11px]">n=6 texts (3 benign, 3 scam presets)</td>
                <td className="py-2.5 pr-3 font-mono text-[11px]">TP: 3/3 • TN: 3/3 • FP: 0 • FN: 0</td>
                <td className="py-2.5 text-secondaryText">Heuristic indicator weights (Telegram/UPI/KYC); relies on text keywords rather than OCR on images.</td>
              </tr>
              <tr>
                <td className="py-2.5 pr-3 font-semibold">EXIF GPS, Audit Chain &amp; RBAC</td>
                <td className="py-2.5 pr-3 font-mono text-[11px]">Pytest API integration &amp; 10-stage E2E</td>
                <td className="py-2.5 pr-3 font-mono text-[11px]">Verified decimal DMS, 429 limit, chain tamper alert</td>
                <td className="py-2.5 text-secondaryText">Live SMS gateway not configured (uses HMAC demo OTP in DEMO_MODE); hardware write-blocker labeled Simulated.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </Card>

    </div>
  );
};
