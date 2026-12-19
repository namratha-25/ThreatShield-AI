import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Rich } from '../components/ui/Rich';
import { useLabel } from '../i18n';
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
import { SimulatedBadge } from '../components/ui/SimulatedBadge';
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
  const { t } = useTranslation();
  const label = useLabel();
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
          <span>{t('hub.cybersecurityForensicsDigitalTrust')}</span>
        </div>
        <div className="py-1 sm:py-2 max-w-full">
          <BrandLogo size="xl" layout="stacked" showTagline={true} />
        </div>
        <p className="text-xs sm:text-sm text-secondaryText max-w-2xl mx-auto leading-relaxed px-2">
          {t('hub.anIntegratedCyberOperationsAndDigital')}
        </p>
        
        {/* Quick Portal Switcher */}
        <div className="flex flex-col sm:flex-row flex-wrap justify-center gap-2.5 sm:gap-3 pt-2 w-full sm:w-auto px-2 sm:px-0">
          <Button 
            variant="primary" 
            size="md"
            className="w-full sm:w-auto justify-center"
            onClick={() => handlePortalEnter('cyber_defense', '/defense')}
          >
            <Shield className="w-4 h-4 mr-1.5 shrink-0" />{' '}{t('hub.launchCyberDefense')}
          </Button>
          <Button 
            variant="secondary" 
            size="md"
            onClick={() => handlePortalEnter('steganography_analyst', '/steganography')}
            className="w-full sm:w-auto justify-center border-[#0F766E]/40 text-[#0F766E] dark:text-[#2DD4BF] hover:bg-[#E6F4F1] dark:hover:bg-[#132A26]"
          >
            <Eye className="w-4 h-4 mr-1.5 shrink-0" />{' '}{t('hub.steganographyStudio')}
          </Button>
          <Button 
            variant="violet" 
            size="md"
            className="w-full sm:w-auto justify-center"
            onClick={() => handlePortalEnter('digital_forensics', '/forensics')}
          >
            <FileSearch className="w-4 h-4 mr-1.5 shrink-0" />{' '}{t('hub.digitalForensicsLab')}
          </Button>
          <Button 
            variant="secondary" 
            size="md"
            className="w-full sm:w-auto justify-center"
            onClick={() => navigate('/safety')}
          >
            <HelpCircle className="w-4 h-4 mr-1.5 shrink-0" />{' '}{t('hub.publicCyberSafety')}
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
                {t('hub.endToEndCybercrimeInvestigationStoryline')}
              </h2>
              <SimulatedBadge />
            </div>
            <p className="text-xs text-secondaryText">
              {t('hub.followAnInventedUpiJobScam')}
            </p>
          </div>
          <div className="text-xs font-mono text-secondaryText bg-cardBg px-3 py-1.5 rounded-lg border border-shieldBorder shrink-0 self-start md:self-auto">
            {t('hub.syntheticCase')}{' '}<strong className="text-forestGreen font-bold">CAS-2026-7820</strong>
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
                <span className="text-[10px] font-bold uppercase tracking-wider text-forestGreen">{t('hub.step1Citizen')}</span>
                <PhoneCall className="w-3.5 h-3.5 text-secondaryText group-hover:text-forestGreen" />
              </div>
              <h4 className="text-xs font-bold text-primaryText mt-1">{t('hub.fileScamReport')}</h4>
              <p className="text-[11px] text-secondaryText mt-0.5">
                <Rich text={t('hub.aaravReportsA42500Job')} />
              </p>
            </div>
            <div className="text-[10px] font-semibold text-forestGreen flex items-center gap-0.5">
              {t('hub.publicPortal')}{' '}<ArrowRight className="w-3 h-3" />
            </div>
          </div>

          <div 
            onClick={() => handlePortalEnter('cyber_defense', '/defense')}
            className="p-3.5 rounded-xl bg-cardBg border border-shieldBorder hover:border-[#B8C4B0] dark:hover:border-[#3D4E43] transition cursor-pointer flex flex-col justify-between space-y-2 group"
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-forestGreen">{t('hub.step2SocTriage')}</span>
                <Shield className="w-3.5 h-3.5 text-secondaryText group-hover:text-forestGreen" />
              </div>
              <h4 className="text-xs font-bold text-primaryText mt-1">{t('hub.promoteToCase')}</h4>
              <p className="text-[11px] text-secondaryText mt-0.5">
                <Rich text={t('hub.complaintBecomesDemoCaseCas2026')} />
              </p>
            </div>
            <div className="text-[10px] font-semibold text-forestGreen flex items-center gap-0.5">
              {t('hub.defensePortal')}{' '}<ArrowRight className="w-3 h-3" />
            </div>
          </div>

          <div 
            onClick={() => handlePortalEnter('digital_forensics', '/forensics')}
            className="p-3.5 rounded-xl bg-cardBg border border-shieldBorder hover:border-[#B8C4B0] dark:hover:border-[#3D4E43] transition cursor-pointer flex flex-col justify-between space-y-2 group"
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#5D5179] dark:text-[#9F92BD]">{t('hub.step3Forensics')}</span>
                <FileSearch className="w-3.5 h-3.5 text-secondaryText group-hover:text-[#5D5179]" />
              </div>
              <h4 className="text-xs font-bold text-primaryText mt-1">{t('hub.checkTheEvidence')}</h4>
              <p className="text-[11px] text-secondaryText mt-0.5">
                {t('hub.checkTheHashOfTheDemo')}
              </p>
            </div>
            <div className="text-[10px] font-semibold text-[#5D5179] dark:text-[#9F92BD] flex items-center gap-0.5">
              {t('hub.forensicsPortal')}{' '}<ArrowRight className="w-3 h-3" />
            </div>
          </div>

          <div 
            onClick={() => handlePortalEnter('cyber_defense', '/defense')}
            className="p-3.5 rounded-xl bg-cardBg border border-shieldBorder hover:border-[#B8C4B0] dark:hover:border-[#3D4E43] transition cursor-pointer flex flex-col justify-between space-y-2 group"
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-forestGreen">{t('hub.step4Syndicate')}</span>
                <Network className="w-3.5 h-3.5 text-secondaryText group-hover:text-forestGreen" />
              </div>
              <h4 className="text-xs font-bold text-primaryText mt-1">{t('hub.crossCaseCorrelation')}</h4>
              <p className="text-[11px] text-secondaryText mt-0.5">
                {t('hub.findCasesThatShareAPhone')}
              </p>
            </div>
            <div className="text-[10px] font-semibold text-forestGreen flex items-center gap-0.5">
              {t('hub.intelligenceTab')}{' '}<ArrowRight className="w-3 h-3" />
            </div>
          </div>

          <div 
            onClick={() => handlePortalEnter('cyber_defense', '/defense')}
            className="p-3.5 rounded-xl bg-cardBg border border-shieldBorder hover:border-[#B8C4B0] dark:hover:border-[#3D4E43] transition cursor-pointer flex flex-col justify-between space-y-2 group"
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-forestGreen">{t('hub.step5AiCopilot')}</span>
                <Bot className="w-3.5 h-3.5 text-secondaryText group-hover:text-forestGreen" />
              </div>
              <h4 className="text-xs font-bold text-primaryText mt-1">{t('hub.aiEvidenceCitations')}</h4>
              <p className="text-[11px] text-secondaryText mt-0.5">
                {t('hub.queryAiDetectiveAnswersCiteThe')}
              </p>
            </div>
            <div className="text-[10px] font-semibold text-forestGreen flex items-center gap-0.5">
              {t('hub.assistantTab')}{' '}<ArrowRight className="w-3 h-3" />
            </div>
          </div>

          <div 
            onClick={() => handlePortalEnter('cyber_defense', '/defense')}
            className="p-3.5 rounded-xl bg-cardBg border border-shieldBorder hover:border-statusRedBorder transition cursor-pointer flex flex-col justify-between space-y-2 group"
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-statusRedText">{t('hub.step6Containment')}</span>
                <ShieldAlert className="w-3.5 h-3.5 text-secondaryText group-hover:text-statusRedText" />
              </div>
              <h4 className="text-xs font-bold text-primaryText mt-1">{t('hub.practiseContainment')}</h4>
              <p className="text-[11px] text-secondaryText mt-0.5">
                <Rich text={t('hub.simulateBlocking1985110024')} />
              </p>
            </div>
            <div className="text-[10px] font-semibold text-statusRedText flex items-center gap-0.5">
              {t('hub.containmentTab')}{' '}<ArrowRight className="w-3 h-3" />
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
              <div className="text-[11px] text-secondaryText font-medium break-words">{t('hub.totalCasesLiveDb')}</div>
              <div className="text-sm font-bold text-primaryText font-mono">
                {metricsLoading ? t('hub.loading') : (metrics ? t('hub.cases', { total_cases: metrics.total_cases }) : t('hub.unavailable'))}
              </div>
              {metrics && (
                <div className="text-[10px] text-secondaryText break-words">
                  {t('hub.pendingActiveResolved', { pending_cases: metrics.pending_cases, under_investigation_cases: metrics.under_investigation_cases, resolved_cases: metrics.resolved_cases })}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-statusGreenBg border border-statusGreenBorder flex items-center justify-center text-statusGreenText shrink-0">
              <CheckCircle className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] text-secondaryText font-medium break-words">{t('hub.simulatedSocFirewall')}</div>
              <div className="text-sm font-bold text-statusGreenText font-mono">
                {metricsLoading ? t('hub.loading') : (metrics ? t('hub.incidentsRules', { total_incidents: metrics.total_incidents, active_firewall_rules: metrics.active_firewall_rules }) : t('hub.unavailable'))}
              </div>
              {metrics && (
                <div className="text-[10px] text-secondaryText break-words">
                  {t('hub.simulatedContained', { contained_incidents: metrics.contained_incidents })}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-statusPurpleBg border border-statusPurpleBorder flex items-center justify-center text-statusPurpleText shrink-0">
              <Gamepad2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] text-secondaryText font-medium break-words">{t('hub.crimeSimulator')}</div>
              <div className="text-sm font-bold text-statusPurpleText font-mono">
                {metrics ? t('hub.scenariosInside', { playable_crime_scenarios: metrics.playable_crime_scenarios }) : t('hub.2ScenariosInside')}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-statusRedBg border border-statusRedBorder flex items-center justify-center text-statusRedText shrink-0">
              <PhoneCall className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] text-secondaryText font-medium break-words">{t('hub.nationalHelpline')}</div>
              <div className="text-sm font-bold text-statusRedText break-words">1930 / cybercrime.gov.in</div>
            </div>
          </div>
        </div>

        {/* Live Recent Case Activity Strip */}
        {metrics && metrics.recent_activity && metrics.recent_activity.length > 0 && (
          <div className="p-3 rounded-xl bg-secondaryBg/40 border border-shieldBorder flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1 font-bold text-forestGreen uppercase text-[10px] tracking-wider shrink-0">
              <Clock className="w-3.5 h-3.5" />{' '}{t('hub.liveCaseActivity')}
            </span>
            {metrics.recent_activity.map((act) => (
              <span
                key={act.case_number}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-cardBg border border-shieldBorder text-[11px] font-mono text-primaryText"
              >
                <strong className="text-forestGreen">{act.case_number}</strong>
                <span className="text-secondaryText">• {label(act.status)}</span>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* FIVE OPERATIONAL DEPARTMENTS & CITIZEN PORTAL */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-primaryText">{t('hub.operationalDepartmentsSpecializedPortals')}</h2>
            <p className="text-xs text-secondaryText">{t('hub.selectAnOperationalDepartmentToEnter')}</p>
          </div>
          <Badge variant="cyan">{t('hub.5SpecializedDepartments')}</Badge>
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
                <Badge variant="cyan">{t('hub.investigationDivision')}</Badge>
              </div>
              <div>
                <h3 className="text-base font-bold text-primaryText">{t('hub.cybercrimeInvestigation')}</h3>
                <p className="text-xs text-secondaryText mt-1">
                  {t('hub.financialFraudSyndicates12StageGuided')}
                </p>
              </div>
            </div>
            <div className="pt-4 mt-2 border-t border-shieldBorder">
              <Button 
                variant="primary" 
                className="w-full text-xs bg-[#3D5A45] hover:bg-[#2E4534] text-white"
                onClick={() => handlePortalEnter('cyber_defense', '/defense')}
              >
                {t('hub.enterCybercrimeInvestigation')}{' '}<ArrowRight className="w-3.5 h-3.5 ml-1" />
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
                <Badge variant="cyan">{t('hub.socDivision')}</Badge>
              </div>
              <div>
                <h3 className="text-base font-bold text-primaryText">{t('hub.securityOperationsCentreSoc')}</h3>
                <p className="text-xs text-secondaryText mt-1">
                  {t('hub.trainingConsoleWithSampleAlertsAnd')}
                </p>
              </div>
            </div>
            <div className="pt-4 mt-2 border-t border-shieldBorder">
              <Button 
                variant="secondary" 
                className="w-full text-xs border-[#CFD8CC] dark:border-[#2E3E30]"
                onClick={() => handlePortalEnter('soc_analyst', '/defense')}
              >
                {t('hub.enterSocWorkspace')}{' '}<ArrowRight className="w-3.5 h-3.5 ml-1" />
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
                <Badge variant="warning">{t('hub.commandDesk')}</Badge>
              </div>
              <div>
                <h3 className="text-base font-bold text-primaryText">{t('hub.investigationCommand')}</h3>
                <p className="text-xs text-secondaryText mt-1">
                  {t('hub.supervisoryCaseloadBalancingSpecializationBasedOfficer')}
                </p>
              </div>
            </div>
            <div className="pt-4 mt-2 border-t border-shieldBorder">
              <Button 
                variant="secondary" 
                className="w-full text-xs border-[#CFD8CC] dark:border-[#2E3E30]"
                onClick={() => handlePortalEnter('supervisor', '/defense')}
              >
                {t('hub.enterInvestigationCommand')}{' '}<ArrowRight className="w-3.5 h-3.5 ml-1" />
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
                <Badge variant="violet">{t('hub.forensicsLab')}</Badge>
              </div>
              <div>
                <h3 className="text-base font-bold text-primaryText">{t('hub.digitalForensicsLaboratory')}</h3>
                <p className="text-xs text-secondaryText mt-1">
                  {t('hub.simulatedWriteBlockerEvidenceIntakeExif')}
                </p>
              </div>
            </div>
            <div className="pt-4 mt-2 border-t border-shieldBorder">
              <Button 
                variant="secondary" 
                className="w-full text-xs border-[#CFD8CC] dark:border-[#2E3E30]"
                onClick={() => handlePortalEnter('digital_forensics', '/forensics')}
              >
                {t('hub.enterDigitalForensics')}{' '}<ArrowRight className="w-3.5 h-3.5 ml-1" />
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
                  {t('hub.stegoStudio')}
                </span>
              </div>
              <div>
                <h3 className="text-base font-bold text-primaryText">{t('hub.steganographyStudio')}</h3>
                <p className="text-xs text-secondaryText mt-1">
                  {t('hub.8BitPlaneDecompositionChiSquare')}
                </p>
              </div>
            </div>
            <div className="pt-4 mt-2 border-t border-shieldBorder">
              <Button 
                variant="primary" 
                className="w-full text-xs bg-[#0F766E] hover:bg-[#0D655E] text-white"
                onClick={() => handlePortalEnter('steganography_analyst', '/steganography')}
              >
                {t('hub.enterSteganographyStudio')}{' '}<ArrowRight className="w-3.5 h-3.5 ml-1" />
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
                <Badge variant="success">{t('hub.citizenSafety')}</Badge>
              </div>
              <div>
                <h3 className="text-base font-bold text-primaryText">{t('hub.publicCyberSafety')}</h3>
                <p className="text-xs text-secondaryText mt-1">
                  {t('hub.publicCybercrimeReporting10DigitMobile')}
                </p>
              </div>
            </div>
            <div className="pt-4 mt-2 border-t border-shieldBorder">
              <Button 
                variant="secondary" 
                className="w-full text-xs border-[#CFD8CC] dark:border-[#2E3E30]"
                onClick={() => navigate('/safety')}
              >
                {t('hub.accessPublicCyberSafety')}{' '}<ArrowRight className="w-3.5 h-3.5 ml-1" />
              </Button>
            </div>
          </Card>

        </div>
      </div>

      {/* Shared Platform Feature Matrix */}
      <Card className="p-6 bg-secondaryBg/40 border-shieldBorder space-y-4">
        <h3 className="text-sm font-bold text-primaryText uppercase tracking-wider">
          {t('hub.unifiedPlatformArchitectureVerificationStandards')}
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-secondaryText">
          <div className="space-y-1 p-3.5 rounded-lg bg-cardBg border border-shieldBorder shadow-sm">
            <div className="font-semibold text-primaryText flex items-center gap-1.5">
              <CheckCircle className="w-4 h-4 text-electricCyan" />{' '}{t('hub.unifiedJwtAuthentication')}
            </div>
            <p>{t('hub.singleSignOnArchitectureSupportingRole')}</p>
          </div>
          <div className="space-y-1 p-3.5 rounded-lg bg-cardBg border border-shieldBorder shadow-sm">
            <div className="font-semibold text-primaryText flex items-center gap-1.5">
              <CheckCircle className="w-4 h-4 text-shieldViolet" />{' '}{t('hub.hashChainedAuditEvidenceSeals')}
            </div>
            <p>{t('hub.everySeizedDigitalArtifactIsHashed')}</p>
          </div>
          <div className="space-y-1 p-3.5 rounded-lg bg-cardBg border border-shieldBorder shadow-sm">
            <div className="font-semibold text-primaryText flex items-center gap-1.5">
              <CheckCircle className="w-4 h-4 text-shieldSuccess" />{' '}{t('hub.statutoryHelplineIntegration')}
            </div>
            <p>{t('hub.directCitizenRoutingToTheIndian')}</p>
          </div>
        </div>
      </Card>

      {/* Methodology & How We Tested */}
      <Card className="p-6 bg-cardBg border-shieldBorder space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-primaryText uppercase tracking-wider">
              {t('hub.methodologyHowWeTestedObservedSynthetic')}
            </h3>
            <p className="text-xs text-secondaryText mt-0.5">
              {t('hub.measurementsRecordedDirectlyAgainstLocalBackend')}
            </p>
          </div>
          <span className="text-[11px] font-mono px-2.5 py-1 rounded bg-secondaryBg border border-shieldBorder text-secondaryText shrink-0">
            {t('hub.scopeInternalSyntheticTestHarness')}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-shieldBorder text-secondaryText">
                <th className="py-2 pr-3 font-semibold">{t('hub.moduleEvaluated')}</th>
                <th className="py-2 pr-3 font-semibold">{t('hub.datasetCleanVsPositive')}</th>
                <th className="py-2 pr-3 font-semibold">{t('hub.observedOutcomes')}</th>
                <th className="py-2 font-semibold">{t('hub.knownLimitationsUntestedScope')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-shieldBorder/60 text-primaryText">
              <tr>
                <td className="py-2.5 pr-3 font-semibold">{t('hub.steganographyLsbTsg1')}</td>
                <td className="py-2.5 pr-3 font-mono text-[11px]">{t('hub.n8Png4Clean2')}</td>
                <td className="py-2.5 pr-3 font-mono text-[11px]">{t('hub.tp44Tn44')}</td>
                <td className="py-2.5 text-secondaryText">{t('hub.pngRgbLsbEoiCarvingOnly')}</td>
              </tr>
              <tr>
                <td className="py-2.5 pr-3 font-semibold">{t('hub.socLogCorrelationEngine')}</td>
                <td className="py-2.5 pr-3 font-mono text-[11px]">{t('hub.n6Logs3Benign3')}</td>
                <td className="py-2.5 pr-3 font-mono text-[11px]">{t('hub.tp23Tn33')}</td>
                <td className="py-2.5 text-secondaryText">{t('hub.ruleCorrelatedAuthShellEngineCatches')}</td>
              </tr>
              <tr>
                <td className="py-2.5 pr-3 font-semibold">{t('hub.citizenScamScorer')}</td>
                <td className="py-2.5 pr-3 font-mono text-[11px]">{t('hub.n6Texts3Benign3')}</td>
                <td className="py-2.5 pr-3 font-mono text-[11px]">{t('hub.tp33Tn33')}</td>
                <td className="py-2.5 text-secondaryText">{t('hub.heuristicIndicatorWeightsTelegramUpiKyc')}</td>
              </tr>
              <tr>
                <td className="py-2.5 pr-3 font-semibold">{t('hub.exifGpsAuditChainRbac')}</td>
                <td className="py-2.5 pr-3 font-mono text-[11px]">{t('hub.pytestApiIntegration10StageE2e')}</td>
                <td className="py-2.5 pr-3 font-mono text-[11px]">{t('hub.verifiedDecimalDms429LimitChain')}</td>
                <td className="py-2.5 text-secondaryText">{t('hub.liveSmsGatewayNotConfiguredUses')}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </Card>

    </div>
  );
};
