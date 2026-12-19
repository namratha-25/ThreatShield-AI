import React from 'react';
import { useTranslation } from 'react-i18next';
import { 
  Shield, 
  Award, 
  Briefcase, 
  Key, 
  CheckCircle2, 
  Building2, 
  Crosshair, 
  Lock,
  ChevronRight,
  X,
  Eye
} from 'lucide-react';
import { useLabel } from '../../i18n';
import { User } from '../../types';
import { Card } from '../ui/Card';
import { BrandLogo } from '../ui/BrandLogo';

interface PersonnelProfileCardProps {
  user: User;
  onSelectCase?: (caseId: string) => void;
  onClose?: () => void;
  variant?: 'modal' | 'banner' | 'embedded';
}

export const PersonnelProfileCard: React.FC<PersonnelProfileCardProps> = ({
  user,
  onSelectCase,
  onClose,
  variant = 'embedded'
}) => {
  const { t } = useTranslation();
  const label = useLabel();
  // Friendly role titles and badge styling
  const roleThemes = {
    cyber_defense: {
      badgeColor: 'bg-[#3D5A45] text-white',
      accentBg: 'bg-[#E8EFE5] dark:bg-[#1C261F]',
      border: 'border-[#3D5A45]/30 dark:border-[#789A80]/30',
      icon: Shield,
      division: 'Cybercrime Investigation Division',
      defaultDesignation: 'Chief Cybercrime Investigator & Incident Lead',
      defaultSpecialization: 'Financial Fraud, UPI Scams & Telegram Syndicates',
      defaultBadge: 'INV-001'
    },
    soc_analyst: {
      badgeColor: 'bg-[#2563EB] text-white',
      accentBg: 'bg-[#EBF3FC] dark:bg-[#1B2B38]',
      border: 'border-[#2563EB]/30 dark:border-[#3B82F6]/30',
      icon: Crosshair,
      division: 'Security Operations Centre (SOC)',
      defaultDesignation: 'Senior SOC Incident Responder',
      defaultSpecialization: 'Threat Intelligence & Network Ingress Triage',
      defaultBadge: 'SOC-001'
    },
    supervisor: {
      badgeColor: 'bg-[#D97706] text-white',
      accentBg: 'bg-[#FEF3C7] dark:bg-[#382F1B]',
      border: 'border-[#D97706]/30 dark:border-[#F59E0B]/30',
      icon: Award,
      division: 'Investigation Command & Supervisory Operations',
      defaultDesignation: 'Inspector General & Investigation Commander',
      defaultSpecialization: 'Investigation Command & Caseload Balancing',
      defaultBadge: 'SUP-001'
    },
    digital_forensics: {
      badgeColor: 'bg-[#7C3AED] text-white',
      accentBg: 'bg-[#F5F3FF] dark:bg-[#2D1B38]',
      border: 'border-[#7C3AED]/30 dark:border-[#8B5CF6]/30',
      icon: Key,
      division: 'Digital Forensics Laboratory',
      defaultDesignation: 'Chief Forensic Scientist & Laboratory Director',
      defaultSpecialization: 'Digital Media Examination & Malware Steganography',
      defaultBadge: 'FOR-001'
    },
    steganography_analyst: {
      badgeColor: 'bg-[#0F766E] text-white',
      accentBg: 'bg-[#E6F4F1] dark:bg-[#132A26]',
      border: 'border-[#0F766E]/30 dark:border-[#2DD4BF]/30',
      icon: Eye,
      division: 'Steganography Studio',
      defaultDesignation: 'Chief Steganography & Spectral Intelligence Analyst',
      defaultSpecialization: 'Deep Carrier Steganalysis, ML Feature Scoring & Hidden Payload Extraction',
      defaultBadge: 'STEG-001'
    },
    citizen: {
      badgeColor: 'bg-[#166534] text-white',
      accentBg: 'bg-[#F0FDF4] dark:bg-[#1B2D20]',
      border: 'border-[#166534]/30',
      icon: Shield,
      division: t('profile.publicCyberSafetyPortal'),
      defaultDesignation: t('profile.verifiedCitizenComplainant'),
      defaultSpecialization: t('profile.publicGrievanceReporting'),
      defaultBadge: t('profile.citizen')
    },
    investigator: {
      badgeColor: 'bg-[#3D5A45] text-white',
      accentBg: 'bg-[#E8EFE5] dark:bg-[#1C261F]',
      border: 'border-[#3D5A45]/30 dark:border-[#789A80]/30',
      icon: Shield,
      division: 'Cybercrime Investigation Division',
      defaultDesignation: 'General Investigator',
      defaultSpecialization: 'General Cybercrime Investigation',
      defaultBadge: 'INVESTIGATOR'
    },
    admin: {
      badgeColor: 'bg-[#4B5563] text-white',
      accentBg: 'bg-[#F3F4F6] dark:bg-[#1F2937]',
      border: 'border-[#4B5563]/30',
      icon: Lock,
      division: 'System Administration',
      defaultDesignation: 'Platform System Administrator',
      defaultSpecialization: 'Access Control & Audit Infrastructure',
      defaultBadge: 'ADMIN-01'
    }
  };

  const theme = roleThemes[user.role] || roleThemes.cyber_defense;
  const RoleIcon = theme.icon;

  const designation = label(user.designation) || label(theme.defaultDesignation);
  const personnelId = user.badge_number || theme.defaultBadge;
  const department = label(user.department) || label(theme.division);
  const specialization = label(user.specialization) || label(theme.defaultSpecialization);
  const assignedCount = user.assigned_cases_count !== undefined ? user.assigned_cases_count : (user.assigned_cases?.length || 0);
  const permissions = user.permissions && user.permissions.length > 0 ? user.permissions : [
    'cases:read_assigned',
    'evidence:intake',
    'timeline:edit',
    'report:synthesize'
  ];

  // Friendly permission labels
  const formatPermissionLabel = (perm: string) => {
    const map: Record<string, string> = {
      'cases:read_all': t('profile.fullDepartmentCaseloadRead'),
      'cases:read_assigned': t('profile.assignedCaseManagement'),
      'cases:assign_specialist': t('profile.specialistCaseAssignment'),
      'cases:assign': t('profile.caseloadAllocation'),
      'cases:approve_closure': t('profile.dossierClosureAuthorization'),
      'cases:update_stage': t('profile.workflowProgression'),
      'directives:issue': t('profile.officialDirectivesIssuance'),
      'dossier:review': t('profile.judicialDossierReview'),
      'audit:view': t('profile.tamperEvidentAuditInspection'),
      'staff:manage': t('profile.personnelCommand'),
      'evidence:intake': t('profile.simulatedWriteBlockerIntake'),
      'evidence:chain_of_custody': t('profile.chainOfCustodyCertification'),
      'timeline:edit': t('profile.investigationTimelineSequencing'),
      'report:synthesize': t('profile.reportSynthesis'),
      'containment:simulate': t('profile.simulatedFirewallContainment'),
      'citizen:communicate': t('profile.privateComplainantChannel'),
      'telemetry:read': t('profile.ingressTelemetrySyslogs'),
      'alerts:triage': t('profile.alertSeverityTriageP1P4'),
      'ioc:blacklist': t('profile.iocBlacklistingDefenseRules'),
      'syslog:correlate': t('profile.syslogEventCorrelation'),
      'firewall:simulate': t('profile.firewallPolicySimulation'),
      'incident:escalate': t('profile.leadInvestigatorEscalation'),
      'hardware:write_block': t('profile.physicalWriteBlockEnforcement'),
      'hash:verify_sha256': t('profile.sha256HashSealIntegrity'),
      'chain_of_custody:certify': t('profile.forensicCustodyCertification'),
      'steganography:screen': t('profile.steganographyExifScreening'),
      'stego:upload_carrier': t('profile.carrierEvidenceIngestion'),
      'stego:detect_lsb': t('profile.lsbStatisticalSteganalysis'),
      'stego:bitplane_analyze': t('profile.bitPlaneDecomposition'),
      'stego:extract_payload': t('profile.hiddenPayloadCarving'),
      'stego:ml_classify': t('profile.mlSpatialResidualClassification'),
      'stego:audio_analyze': t('profile.acousticWavPcmSteganalysis'),
      'stego:report_generate': t('profile.forensicStegoDossierSynthesis'),
      'crime_scene:reconstruct': t('profile.crimeSceneTimelineReconstruction'),
      'complaints:file': t('profile.complaintRegistration'),
      'complaints:track_own': t('profile.privateComplaintTracking'),
      'evidence:upload_supplementary': t('profile.supplementaryEvidenceIntake'),
      'officer:message_own': t('profile.directOfficerCommunication')
    };
    return map[perm] || perm.replace(':', ' • ').replace('_', ' ');
  };

  const isModal = variant === 'modal';

  return (
    <Card className={`p-5 bg-cardBg border ${theme.border} shadow-card rounded-2xl ${isModal ? 'max-w-4xl w-full mx-auto' : ''}`}>
      {/* Header with Warrant Badge */}
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 pb-4 border-b border-shieldBorder">
        <div className="flex items-start gap-3.5">
          <div className={`p-3.5 rounded-2xl ${theme.accentBg} text-forestGreen border ${theme.border} shadow-sm shrink-0`}>
            <RoleIcon className="w-7 h-7 text-[#3D5A45] dark:text-[#789A80]" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-extrabold text-forestGreen tracking-tight">
                {user.full_name}
              </h2>
              <span className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-bold ${theme.badgeColor} shadow-xs`}>
                {t('profile.id', { personnelId })}
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#166534] dark:text-[#86EFAC] bg-[#F0FDF4] dark:bg-[#1B2D20] px-2 py-0.5 rounded-full border border-[#BBF7D0] dark:border-[#2D5A36]">
                <CheckCircle2 className="w-3 h-3" />{' '}{t('profile.activeAuthenticatedDuty')}
              </span>
            </div>
            <p className="text-xs font-semibold text-primaryText mt-0.5">
              {label(designation)}
            </p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1 text-[11px] text-secondaryText">
              <span className="flex items-center gap-1.5 py-0.5">
                <BrandLogo size="xs" showTagline={false} />
              </span>
              <span className="flex items-center gap-1">
                <Building2 className="w-3 h-3 text-secondaryText" />
                <strong className="text-primaryText font-medium">{t('profile.department')}:</strong> {label(department)}
              </span>
              <span className="flex items-center gap-1">
                <Crosshair className="w-3 h-3 text-secondaryText" />
                <strong className="text-primaryText font-medium">{t('profile.specialization')}:</strong> {label(specialization)}
              </span>
            </div>
          </div>
        </div>

        {/* Assigned Cases Summary Badge + Close Action */}
        <div className="flex items-center gap-2">
          <div className="flex items-center md:flex-col md:items-end justify-between gap-2 p-3 rounded-xl bg-secondaryBg border border-shieldBorder shrink-0">
            <span className="text-[10px] uppercase font-bold text-secondaryText tracking-wider">
              {t('profile.assignedActiveCases')}
            </span>
            <div className="flex items-center gap-2">
              <span className="text-xl font-extrabold font-mono text-forestGreen">
                {assignedCount}
              </span>
              <span className="text-[10px] text-secondaryText font-medium">
                {user.role === 'supervisor' ? t('profile.supervised') : t('profile.inDocket')}
              </span>
            </div>
          </div>
          {onClose && (
            <button
              onClick={onClose}
              className="p-2 rounded-xl text-secondaryText hover:text-primaryText hover:bg-secondaryBg border border-transparent hover:border-shieldBorder transition shrink-0"
              title={t('profile.closeProfile')}
              aria-label={t('profile.closeProfile')}
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      {/* Middle Row: Assigned Cases Links & Security Permissions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-4">
        
        {/* Left Column: Assigned Cases Snippet */}
        <div className="lg:col-span-5 space-y-2">
          <span className="text-xs font-bold text-forestGreen uppercase tracking-wider flex items-center gap-1.5">
            <Briefcase className="w-3.5 h-3.5 text-[#3D5A45]" />
            {t('profile.activeCaseDocket', { assignedCount })}
          </span>
          
          {user.assigned_cases && user.assigned_cases.length > 0 ? (
            <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
              {user.assigned_cases.map((c) => (
                <div 
                  key={c.id}
                  onClick={() => onSelectCase && onSelectCase(c.id)}
                  className="p-2.5 rounded-xl bg-secondaryBg/70 hover:bg-secondaryBg border border-shieldBorder transition flex items-center justify-between cursor-pointer group text-xs"
                >
                  <div className="truncate pr-2">
                    <span className="font-mono font-bold text-forestGreen mr-2">
                      {c.case_number}
                    </span>
                    <span className="text-primaryText font-medium truncate">
                      {c.title}
                    </span>
                  </div>
                  <ChevronRight className="w-3.5 h-3.5 text-secondaryText group-hover:text-forestGreen shrink-0 transition-transform group-hover:translate-x-0.5" />
                </div>
              ))}
            </div>
          ) : (
            <div className="p-3 rounded-xl bg-secondaryBg/40 border border-shieldBorder/60 text-xs text-secondaryText text-center font-mono">
              {user.role === 'supervisor' 
                ? t('profile.supervisoryOversightAppliesAcrossAllDepartment')
                : t('profile.noPendingCasesCurrentlyAssignedTo')}
            </div>
          )}
        </div>

        {/* Right Column: Granted Permissions */}
        <div className="lg:col-span-7 space-y-2">
          <span className="text-xs font-bold text-forestGreen uppercase tracking-wider flex items-center gap-1.5">
            <Key className="w-3.5 h-3.5 text-[#3D5A45]" />
            {t('profile.warrantAccessPermissions', { count: permissions.length })}
          </span>
          <div className="flex flex-wrap gap-1.5">
            {permissions.map((perm) => (
              <span 
                key={perm}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#E8EFE5] dark:bg-[#1E2B21] text-[#1B3322] dark:text-[#A8C7AF] border border-[#CFD8CC] dark:border-[#2F4233] shadow-2xs"
              >
                <CheckCircle2 className="w-3 h-3 text-[#3D5A45] dark:text-[#8BB094] shrink-0" />
                {formatPermissionLabel(perm)}
              </span>
            ))}
          </div>
        </div>

      </div>
    </Card>
  );
};
