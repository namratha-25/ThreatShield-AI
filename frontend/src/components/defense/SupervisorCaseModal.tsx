import React, { useState } from 'react';
import { useLabel, currentLang } from '../../i18n';
import { useTranslation } from 'react-i18next';
import { ShieldAlert, X, AlertCircle } from 'lucide-react';
import { Button } from '../ui/Button';
import { investigatorLabel, useInvestigators } from '../../api/investigators';
import { errorText } from '../../api/client';

interface SupervisorCaseModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCaseCreated: (newCase: any) => void;
}

export const SupervisorCaseModal: React.FC<SupervisorCaseModalProps> = ({
  isOpen,
  onClose,
  onCaseCreated
}) => {
  const { t } = useTranslation();
  const label = useLabel();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('financial_cybercrime');
  const [severity, setSeverity] = useState('critical');
  const [affectedAssets, setAffectedAssets] = useState('');
  const [primarySuspect, setPrimarySuspect] = useState('');
  const [suspectIps, setSuspectIps] = useState('');
  const [suspectDomains, setSuspectDomains] = useState('');
  const [suspectHashes, setSuspectHashes] = useState('');
  const [selectedBadge, setSelectedBadge] = useState('INV-001');
  const { investigators, error: investigatorsError } = useInvestigators();
  const [dueDate, setDueDate] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim()) {
      setError(t('supcase.caseTitleAndIncidentDescriptionAre'));
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      const token = localStorage.getItem('token') || localStorage.getItem('threatshield_token');
      const ips = suspectIps.split(',').map(s => s.trim()).filter(Boolean);
      const domains = suspectDomains.split(',').map(s => s.trim()).filter(Boolean);
      const hashes = suspectHashes.split(',').map(s => s.trim()).filter(Boolean);

      const res = await fetch('/api/cases', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Accept-Language': currentLang(), Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim(),
          portal_type: 'cyber_defense',
          category,
          severity,
          affected_assets: affectedAssets.trim() || undefined,
          primary_suspect: primarySuspect.trim() || undefined,
          suspect_identifiers: {
            c2_ips: ips,
            malicious_domains: domains,
            hashes: hashes
          },
          assigned_investigator_badge: selectedBadge,
          due_date: dueDate || undefined,
          initial_status: 'Newly Assigned'
        })
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: t('common.failedToCreateCase') }));
        throw new Error(errorText(err.detail, t('common.failedToCreateCase')));
      }

      const data = await res.json();
      onCaseCreated(data.case);
      onClose();
    } catch (err: any) {
      setError(err.message || t('supcase.errorRegisteringCase'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-primaryText/40 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="bg-cardBg border border-shieldBorder w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-shieldBorder bg-secondaryBg">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-statusYellowBg border border-statusYellowBorder text-statusYellowText">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-primaryText">{t('supcase.registerAssignNewInvestigationCase')}</h3>
              <p className="text-xs text-secondaryText">{t('supcase.supervisoryDirectiveCaseAssignmentConsole')}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-secondaryText hover:text-primaryText p-1 rounded-lg hover:bg-cardBg transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 max-h-[80vh] overflow-y-auto space-y-4">
          {(error || investigatorsError) && (
            <div className="p-3 rounded-lg bg-statusRedBg border border-statusRedBorder text-xs text-statusRedText flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error || investigatorsError}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-primaryText mb-1">
              {t('common.caseTitle')}{' '}<span className="text-shieldCritical">*</span>
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t('supcase.eGOperationDarktideRansomwareCross')}
              className="w-full px-3 py-2 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText focus:outline-none focus:border-electricCyan"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-primaryText mb-1">
              {t('supcase.incidentNarrativeAllegationSummary')}{' '}<span className="text-shieldCritical">*</span>
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t('supcase.detailedDescriptionOfInitialVictimReport')}
              rows={3}
              className="w-full px-3 py-2 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText focus:outline-none focus:border-electricCyan resize-none"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-primaryText mb-1">{t('supcase.crimeCategory')}</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText focus:outline-none focus:border-electricCyan"
              >
                <option value="financial_cybercrime">{t('common.financialCybercrimePhishing')}</option>
                <option value="state_sponsored_espionage">{t('supcase.stateSponsoredEspionage')}</option>
                <option value="ransomware_extortion">{t('supcase.ransomwareExtortion')}</option>
                <option value="data_exfiltration">{t('supcase.dataExfiltrationInsiderThreat')}</option>
                <option value="wire_fraud">{t('supcase.wireFraudPaymentGatewayBreach')}</option>
                <option value="identity_theft">{t('supcase.executiveImpersonationDeepfake')}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-primaryText mb-1">{t('common.prioritySeverity')}</label>
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText focus:outline-none focus:border-electricCyan"
              >
                <option value="critical">{t('supcase.criticalImmediateResponse')}</option>
                <option value="high">{t('supcase.highStatutoryEscalation')}</option>
                <option value="medium">{t('supcase.mediumStandardTriage')}</option>
                <option value="low">{t('supcase.lowRoutineMonitoring')}</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-primaryText mb-1">{t('supcase.impactedAffectedAssets')}</label>
              <input
                type="text"
                value={affectedAssets}
                onChange={(e) => setAffectedAssets(e.target.value)}
                placeholder={t('supcase.eGCorePayrollDbAws')}
                className="w-full px-3 py-2 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText focus:outline-none focus:border-electricCyan"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-primaryText mb-1">{t('supcase.primarySuspectActor')}</label>
              <input
                type="text"
                value={primarySuspect}
                onChange={(e) => setPrimarySuspect(e.target.value)}
                placeholder={t('supcase.eGThreatSyndicateApt44')}
                className="w-full px-3 py-2 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText focus:outline-none focus:border-electricCyan"
              />
            </div>
          </div>

          {/* Suspect Identifiers */}
          <div className="p-3 rounded-xl bg-secondaryBg/40 border border-shieldBorder space-y-3">
            <span className="text-[11px] font-bold text-primaryText uppercase tracking-wider block">
              {t('supcase.suspectIdentifiersCommaSeparated')}
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[10px] text-secondaryText mb-1">{t('supcase.c2IpAddresses')}</label>
                <input
                  type="text"
                  value={suspectIps}
                  onChange={(e) => setSuspectIps(e.target.value)}
                  placeholder="198.51.100.22, 203.0.113.77"
                  className="w-full px-2.5 py-1.5 rounded-lg bg-inputBg border border-shieldBorder text-[11px] font-mono text-primaryText focus:outline-none focus:border-electricCyan"
                />
              </div>
              <div>
                <label className="block text-[10px] text-secondaryText mb-1">{t('supcase.maliciousDomains')}</label>
                <input
                  type="text"
                  value={suspectDomains}
                  onChange={(e) => setSuspectDomains(e.target.value)}
                  placeholder={t('common.updateSyncerCorpNet')}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-inputBg border border-shieldBorder text-[11px] font-mono text-primaryText focus:outline-none focus:border-electricCyan"
                />
              </div>
              <div>
                <label className="block text-[10px] text-secondaryText mb-1">{t('supcase.knownMalwareHashes')}</label>
                <input
                  type="text"
                  value={suspectHashes}
                  onChange={(e) => setSuspectHashes(e.target.value)}
                  placeholder={t('supcase.e3b0c44298fc')}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-inputBg border border-shieldBorder text-[11px] font-mono text-primaryText focus:outline-none focus:border-electricCyan"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-primaryText mb-1">{t('supcase.assignLeadInvestigator')}</label>
              <select
                value={selectedBadge}
                onChange={(e) => setSelectedBadge(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText focus:outline-none focus:border-electricCyan"
              >
                {investigators.map((i) => (
                  <option key={i.badge_number} value={i.badge_number}>{investigatorLabel(i, label)}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-primaryText mb-1">{t('common.statutoryDueDate')}</label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText focus:outline-none focus:border-electricCyan"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-4 border-t border-shieldBorder">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={onClose}
            >
              {t('common.cancel')}
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              isLoading={isSubmitting}
            >
              {t('supcase.registerDispatchAssignment')}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
