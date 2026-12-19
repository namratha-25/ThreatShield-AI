import React, { useState } from 'react';
import { Rich } from '../ui/Rich';
import { useTranslation } from 'react-i18next';
import { 
  Terminal, 
  Info, 
  Play
} from 'lucide-react';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { errorText } from '../../api/client';
import { dateLocale, currentLang } from '../../i18n';

interface ReconnaissanceConsoleProps {
  caseData: any;
  onReconUpdated: (updatedCase: any) => void;
}

export const ReconnaissanceConsole: React.FC<ReconnaissanceConsoleProps> = ({
  caseData,
  onReconUpdated
}) => {
  const { t } = useTranslation();
  const suspectIds = caseData.suspect_identifiers && typeof caseData.suspect_identifiers === 'object'
    ? caseData.suspect_identifiers
    : {};
  const defaultDomain = (suspectIds.domains && suspectIds.domains[0]) || 'secure-apex-login.com';

  const [target, setTarget] = useState(defaultDomain);
  const [selectedOperation, setSelectedOperation] = useState('DNS Resolution (dig +short A)');
  const [investigatorNotes, setInvestigatorNotes] = useState('');
  const [scopeConfirmed, setScopeConfirmed] = useState(true);
  const [isExecuting, setIsExecuting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!caseData) return null;

  const reconRecords: any[] = Array.isArray(caseData.recon_results) ? caseData.recon_results : [];

  const handleExecuteRecon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!target.trim()) {
      setError(t('recon.targetIpDomainOrHostnameIs'));
      return;
    }
    if (!scopeConfirmed) {
      setError(t('recon.youMustConfirmThatTheTarget'));
      return;
    }

    setIsExecuting(true);
    setError(null);

    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`/api/cases/${caseData.id}/recon`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Accept-Language': currentLang(), Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          target: target.trim(),
          command: selectedOperation,
          notes: investigatorNotes.trim() || undefined,
          scope_confirmed: scopeConfirmed
        })
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({ detail: t('recon.failedToRecordReconnaissance') }));
        throw new Error(errorText(errData.detail, t('recon.failedToRecordReconnaissance')));
      }

      // Refresh case data
      const resCase = await fetch(`/api/cases/${caseData.id}`, {
        headers: { ...(token ? { 'Accept-Language': currentLang(), Authorization: `Bearer ${token}` } : {}) }
      });
      if (resCase.ok) {
        const updated = await resCase.json();
        onReconUpdated(updated);
      }
      setInvestigatorNotes('');
    } catch (err: any) {
      setError(err.message || t('recon.errorExecutingReconnaissance'));
    } finally {
      setIsExecuting(false);
    }
  };

  return (
    <div className="bg-cardBg border border-shieldBorder rounded-xl shadow-card p-5 space-y-5">
      {/* Header and Scope Notice */}
      <div className="space-y-3 pb-4 border-b border-shieldBorder">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-secondaryBg text-electricCyan">
              <Terminal className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-primaryText flex items-center gap-2">
                {t('recon.authorizedReconnaissanceScanningEnumeration')}
                <Badge variant="cyan">{t('recon.safeSimulation')}</Badge>
              </h3>
              <p className="text-xs text-secondaryText">
                {t('recon.passiveNetworkEnumerationDomainAttributionAnd', { case_number: caseData.case_number })}
              </p>
            </div>
          </div>
          <span className="text-xs text-secondaryText font-mono">
            {t('recon.recordsLogged')}{' '}<strong className="text-primaryText">{reconRecords.length}</strong>
          </span>
        </div>

        {/* Investigative Limitations Banner */}
        <div className="p-3.5 rounded-lg bg-secondaryBg/40 border border-shieldBorder text-xs text-secondaryText flex items-start gap-3 leading-relaxed">
          <Info className="w-4 h-4 text-statusYellowText shrink-0 mt-0.5" />
          <div>
            <strong className="text-primaryText font-semibold">{t('recon.investigativeEvidentiaryPrinciple')}</strong>{' '}
            <Rich text={t('recon.observationsDoNotProveAnIntrusion')} />
          </div>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-statusRedBg border border-statusRedBorder text-xs text-shieldCritical">
          {error}
        </div>
      )}

      {/* Execution Form */}
      <form onSubmit={handleExecuteRecon} className="space-y-4 p-4 rounded-xl bg-secondaryBg/20 border border-shieldBorder">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold text-primaryText mb-1">
              {t('recon.targetIdentifierHostIpDomain')}{' '}<span className="text-shieldCritical">*</span>
            </label>
            <input
              type="text"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              placeholder={t('recon.eGSecureApexLoginCom')}
              className="w-full px-3 py-2 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText font-mono focus:outline-none focus:border-electricCyan"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-primaryText mb-1">
              {t('recon.reconnaissanceEnumerationOperation')}
            </label>
            <select
              value={selectedOperation}
              onChange={(e) => setSelectedOperation(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText font-mono focus:outline-none focus:border-electricCyan"
            >
              <option value="DNS Resolution (dig +short A)">{t('recon.dnsResolutionDigShortA')}</option>
              <option value="WHOIS Registry Lookup (whois)">{t('recon.whoisRegistryLookupWhois')}</option>
              <option value="TLS/SSL Certificate Inspection (openssl)">{t('recon.tlsSslCertificateInspectionOpenssl')}</option>
              <option value="Service Port Probe (nmap -sS -p 80,443,22)">{t('recon.servicePortProbeNmapSsP')}</option>
              <option value="HTTP Security Headers Analysis (curl -I)">{t('recon.httpSecurityHeadersAnalysisCurlI')}</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-primaryText mb-1">
              {t('recon.investigatorContextNotes')}
            </label>
            <input
              type="text"
              value={investigatorNotes}
              onChange={(e) => setInvestigatorNotes(e.target.value)}
              placeholder={t('recon.eGCrossReferencingPhishingSms')}
              className="w-full px-3 py-2 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText focus:outline-none focus:border-electricCyan"
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
          <label className="flex items-center gap-2 cursor-pointer text-xs text-secondaryText">
            <input
              type="checkbox"
              checked={scopeConfirmed}
              onChange={(e) => setScopeConfirmed(e.target.checked)}
              className="rounded bg-inputBg border-shieldBorder text-electricCyan focus:ring-0"
            />
            <span>
              {t('recon.iConfirmThisTargetIsStrictly', { case_number: caseData.case_number })}
            </span>
          </label>

          <Button
            type="submit"
            variant="primary"
            size="sm"
            disabled={isExecuting}
            className="gap-1.5 shrink-0"
          >
            <Play className={`w-3.5 h-3.5 ${isExecuting ? 'animate-spin' : ''}`} />
            {isExecuting ? t('recon.probing') : t('recon.executeAuthorizedRecon')}
          </Button>
        </div>
      </form>

      {/* Structured Table: Target | Command / Operation | Time | Output | Result */}
      <div className="space-y-2">
        <h4 className="text-xs font-bold text-primaryText uppercase tracking-wider">
          {t('recon.reconnaissanceEnumerationAuditLogEntries', { count: reconRecords.length })}
        </h4>

        {reconRecords.length === 0 ? (
          <div className="p-8 text-center text-xs text-secondaryText border border-dashed border-shieldBorder rounded-lg">
            {t('recon.noReconnaissanceRecordsLoggedYetEnter')}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-shieldBorder">
            <table className="w-full text-left text-xs font-mono">
              <thead>
                <tr className="border-b border-shieldBorder bg-secondaryBg text-secondaryText uppercase tracking-wider text-[10px]">
                  <th className="py-2.5 px-3">{t('common.target')}</th>
                  <th className="py-2.5 px-3">{t('recon.commandOperation')}</th>
                  <th className="py-2.5 px-3">{t('recon.timeUtc')}</th>
                  <th className="py-2.5 px-3">{t('recon.rawOutputSummary')}</th>
                  <th className="py-2.5 px-3">{t('recon.investigativeInterpretation')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-shieldBorder/50 bg-cardBg">
                {reconRecords.map((item: any, idx: number) => (
                  <tr key={item.id || idx} className="hover:bg-secondaryBg/30 transition">
                    <td className="py-2.5 px-3 font-semibold text-primaryText whitespace-nowrap">
                      {item.target}
                    </td>
                    <td className="py-2.5 px-3 text-secondaryText whitespace-nowrap">
                      {item.command}
                    </td>
                    <td className="py-2.5 px-3 text-secondaryText whitespace-nowrap text-[11px]">
                      {new Date(item.timestamp).toLocaleTimeString(dateLocale())}
                    </td>
                    <td className="py-2.5 px-3 max-w-xs">
                      <pre className="p-1.5 rounded bg-secondaryBg/60 text-[10px] text-primaryText overflow-x-auto whitespace-pre-wrap font-mono">
                        {item.raw_output}
                      </pre>
                    </td>
                    <td className="py-2.5 px-3 space-y-1">
                      <div className="text-primaryText font-sans text-xs">
                        {item.interpretation}
                      </div>
                      <div className="text-[10px] text-statusYellowText dark:text-statusYellowText font-sans italic">
                        {item.disclaimer}
                      </div>
                      {item.investigator_notes && (
                        <div className="text-[10px] text-secondaryText font-sans">
                          {t('recon.notes', { investigator_notes: item.investigator_notes })}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
