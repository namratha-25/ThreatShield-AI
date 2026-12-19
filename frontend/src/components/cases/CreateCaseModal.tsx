import React, { useState } from 'react';
import { currentLang } from '../../i18n';
import { useTranslation } from 'react-i18next';
import { X, ShieldAlert } from 'lucide-react';
import { Button } from '../ui/Button';
import { errorText } from '../../api/client';

interface CreateCaseModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCaseCreated: (newCase: any) => void;
  defaultPortal?: string;
}

export const CreateCaseModal: React.FC<CreateCaseModalProps> = ({
  isOpen,
  onClose,
  onCaseCreated,
  defaultPortal = 'cyber_defense'
}) => {
  const { t } = useTranslation();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [portalType, setPortalType] = useState(defaultPortal);
  const [severity, setSeverity] = useState('high');
  const [category, setCategory] = useState('financial_cybercrime');
  const [affectedAssets, setAffectedAssets] = useState('');
  const [primarySuspect, setPrimarySuspect] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim()) {
      setError(t('newcase.titleAndDescriptionAreRequired'));
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      const token = localStorage.getItem('token');
      const res = await fetch('/api/cases', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Accept-Language': currentLang(), Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim(),
          portal_type: portalType,
          severity,
          category,
          affected_assets: affectedAssets.trim() || undefined,
          primary_suspect: primarySuspect.trim() || undefined
        })
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({ detail: t('common.failedToCreateCase') }));
        throw new Error(errorText(errData.detail, t('common.failedToCreateCase')));
      }

      const data = await res.json();
      onCaseCreated(data.case);
      onClose();
    } catch (err: any) {
      setError(err.message || t('newcase.errorCreatingCase'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
      <div className="relative w-full max-w-xl bg-cardBg border border-shieldBorder rounded-xl shadow-2xl p-6 overflow-hidden">
        
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-shieldBorder">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-secondaryBg text-electricCyan">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-primaryText">{t('newcase.registerNewCybercrimeCase')}</h3>
              <p className="text-xs text-secondaryText">{t('newcase.initializes9StageInvestigationLedgerUnder')}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-secondaryText hover:text-primaryText hover:bg-secondaryBg transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="mt-4 p-3 rounded-lg bg-statusRedBg border border-statusRedBorder text-xs text-shieldCritical">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-primaryText mb-1">
              {t('common.caseTitle')}{' '}<span className="text-shieldCritical">*</span>
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t('newcase.eGOperationApexPhishExecutive')}
              className="w-full px-3 py-2 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText focus:outline-none focus:border-electricCyan"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-primaryText mb-1">{t('newcase.portalDomain')}</label>
              <select
                value={portalType}
                onChange={(e) => setPortalType(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText focus:outline-none focus:border-electricCyan"
              >
                <option value="cyber_defense">{t('newcase.cyberDefense')}</option>
                <option value="digital_forensics">{t('common.digitalForensics')}</option>
                <option value="public_safety">{t('newcase.publicSafety')}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-primaryText mb-1">{t('common.severity')}</label>
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText focus:outline-none focus:border-electricCyan"
              >
                <option value="low">{t('common.low')}</option>
                <option value="medium">{t('common.medium')}</option>
                <option value="high">{t('common.high')}</option>
                <option value="critical">{t('common.critical')}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-primaryText mb-1">{t('newcase.category')}</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText focus:outline-none focus:border-electricCyan"
              >
                <option value="financial_cybercrime">{t('newcase.financialCybercrime')}</option>
                <option value="upi_fraud">{t('newcase.upiPaymentFraud')}</option>
                <option value="account_takeover">{t('newcase.accountTakeover')}</option>
                <option value="phishing">{t('newcase.phishingImpersonation')}</option>
                <option value="ransomware">{t('newcase.ransomwareExtortion')}</option>
                <option value="network_intrusion">{t('newcase.networkIntrusion')}</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-primaryText mb-1">{t('newcase.affectedAssetsEntities')}</label>
              <input
                type="text"
                value={affectedAssets}
                onChange={(e) => setAffectedAssets(e.target.value)}
                placeholder={t('newcase.eGTalentHrServerVictim')}
                className="w-full px-3 py-2 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText focus:outline-none focus:border-electricCyan"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-primaryText mb-1">{t('newcase.primarySuspectIoc')}</label>
              <input
                type="text"
                value={primarySuspect}
                onChange={(e) => setPrimarySuspect(e.target.value)}
                placeholder={t('newcase.eGQuickrefunder99Okaxis')}
                className="w-full px-3 py-2 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText focus:outline-none focus:border-electricCyan"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-primaryText mb-1">
              {t('newcase.caseDescriptionInitialEvidenceNotes')}{' '}<span className="text-shieldCritical">*</span>
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              placeholder={t('newcase.outlineTheIncidentOriginReportedFinancial')}
              className="w-full px-3 py-2 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText focus:outline-none focus:border-electricCyan"
              required
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-shieldBorder">
            <Button type="button" variant="ghost" onClick={onClose} disabled={isSubmitting}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" variant="primary" disabled={isSubmitting}>
              {isSubmitting ? t('newcase.openingCase') : t('newcase.formallyOpenCase')}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
