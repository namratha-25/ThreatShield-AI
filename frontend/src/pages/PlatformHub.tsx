import React from 'react';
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
  Scale
} from 'lucide-react';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { BrandLogo } from '../components/ui/BrandLogo';
import { useAuth } from '../context/AuthContext';
import { Role } from '../types';

export const PlatformHub: React.FC = () => {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();

  const handlePortalEnter = (_role: Role, targetPath: string) => {
    if (isAuthenticated) {
      navigate(targetPath);
    } else {
      navigate(`/login?redirect=${encodeURIComponent(targetPath)}`);
    }
  };

  return (
    <div className="py-6 max-w-7xl mx-auto px-4 space-y-10">

      {/* Hero Section */}
      <div className="text-center space-y-4 max-w-3xl mx-auto pt-4 flex flex-col items-center">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-secondaryBg border border-shieldBorder text-electricCyan text-xs font-mono uppercase tracking-wider font-semibold">
          <Sparkles className="w-3.5 h-3.5" />
          Cybersecurity, Fintech & Digital Trust
        </div>
        <div className="py-2">
          <BrandLogo size="xl" layout="stacked" showTagline={true} />
        </div>
        <p className="text-sm text-secondaryText max-w-2xl mx-auto leading-relaxed">
          An integrated cyber operations and digital investigation platform featuring interactive simulated investigations,
          playable digital crime scenes, 100% in-browser password entropy tools, and public digital fraud defenses.
        </p>

        {/* Quick Portal Switcher */}
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <Button
            variant="primary"
            size="md"
            onClick={() => handlePortalEnter('cyber_defense', '/defense')}
          >
            <Shield className="w-4 h-4 mr-1.5" /> Launch Cyber Defense
          </Button>
          <Button
            variant="secondary"
            size="md"
            onClick={() => handlePortalEnter('steganography_analyst', '/steganography')}
            className="border-[#0F766E]/40 text-[#0F766E] dark:text-[#2DD4BF] hover:bg-[#E6F4F1] dark:hover:bg-[#132A26]"
          >
            <Eye className="w-4 h-4 mr-1.5" /> Steganography Studio
          </Button>
          <Button
            variant="violet"
            size="md"
            onClick={() => handlePortalEnter('digital_forensics', '/forensics')}
          >
            <FileSearch className="w-4 h-4 mr-1.5" /> Digital Forensics Lab
          </Button>
          <Button
            variant="secondary"
            size="md"
            onClick={() => navigate('/safety')}
          >
            <HelpCircle className="w-4 h-4 mr-1.5" /> Public Cyber Safety
          </Button>
        </div>
      </div>

      {/* GUIDED HACKATHON DEMO STORYLINE BANNER */}
      <div className="p-6 rounded-2xl bg-gradient-to-br from-cardBg via-secondaryBg/40 to-cardBg border-2 border-[#B8C4B0] dark:border-[#3D4E43] shadow-card space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between pb-3 border-b border-shieldBorder gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-[#DCE5D4] dark:bg-[#27372C] text-forestGreen font-bold">
                <Sparkles className="w-4 h-4" />
              </span>
              <h2 className="text-lg font-bold text-forestGreen">
                End-to-End Cybercrime Investigation Storyline
              </h2>
              <Badge variant="cyan">Connected Multi-Portal Workflow</Badge>
            </div>
            <p className="text-xs text-secondaryText">
              Follow the real-life progression of a connected UPI job scam and cyber extortion case across all three portals:
            </p>
          </div>
          <div className="text-xs font-mono text-secondaryText bg-cardBg px-3 py-1.5 rounded-lg border border-shieldBorder shrink-0">
            Target Case: <strong className="text-forestGreen font-bold">CAS-2026-7820</strong> (Operation Apex Phish)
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

      {/* Live System Telemetry Bar */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 p-4 rounded-xl bg-cardBg border border-shieldBorder shadow-card">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-secondaryBg border border-shieldBorder flex items-center justify-center text-electricCyan shrink-0">
            <Activity className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs text-secondaryText font-medium">SOC Threat Detection</div>
            <div className="text-sm font-bold text-primaryText">128 Incidents Logged</div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-statusGreenBg border border-statusGreenBorder flex items-center justify-center text-statusGreenText shrink-0">
            <CheckCircle className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs text-secondaryText font-medium">Simulated Containment</div>
            <div className="text-sm font-bold text-statusGreenText">93% Mitigated (119 Rules)</div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-statusPurpleBg border border-statusPurpleBorder flex items-center justify-center text-statusPurpleText shrink-0">
            <Gamepad2 className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs text-secondaryText font-medium">Crime Simulator</div>
            <div className="text-sm font-bold text-statusPurpleText">2 Playable Cases Inside</div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-statusRedBg border border-statusRedBorder flex items-center justify-center text-statusRedText shrink-0">
            <PhoneCall className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs text-secondaryText font-medium">National Helpline</div>
            <div className="text-sm font-bold text-statusRedText">1930 / cybercrime.gov.in</div>
          </div>
        </div>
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
                  Hardware write-blocker ingestion, bit-stream disk imaging, SHA-256 seal integrity, and playable crime simulations.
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
                  8-bit plane decomposition, Chi-Square PoV attacks, ML residual scoring, audio WAV analysis, and payload carving.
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
              <CheckCircle className="w-4 h-4 text-shieldViolet" /> ISO/IEC 27037 Custody Integrity
            </div>
            <p>Every seized digital artifact and evidence item is hashed using SHA-256 with an immutable audit log trail.</p>
          </div>
          <div className="space-y-1 p-3.5 rounded-lg bg-cardBg border border-shieldBorder shadow-sm">
            <div className="font-semibold text-primaryText flex items-center gap-1.5">
              <CheckCircle className="w-4 h-4 text-shieldSuccess" /> Statutory Helpline Integration
            </div>
            <p>Direct citizen routing to the Indian National Cybercrime Helpline 1930 and cybercrime.gov.in e-FIR portal.</p>
          </div>
        </div>
      </Card>

    </div>
  );
};
