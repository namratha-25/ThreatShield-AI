import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Activity, Search, RefreshCw, ShieldCheck, AlertTriangle } from 'lucide-react';
import { apiRequest } from '../api/client';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { BrandLogo } from '../components/ui/BrandLogo';
import { useLabel, dateLocale } from '../i18n';

interface ChainVerificationResult {
  status: string;
  chain_valid: boolean;
  verified_count: number;
  total_chained?: number;
  legacy_unchained_count?: number;
  tampered_records: Array<{ id: string; sequence_num: number; action: string }>;
  head_hash: string | null;
  message: string;
}

/** "filename: a.pdf, case: CAS-1" */
const detailsText = (details: Record<string, unknown> | null) =>
  Object.entries(details || {})
    .filter(([, value]) => value !== null && value !== '')
    .map(([key, value]) => `${key.replace(/_/g, ' ')}: ${typeof value === 'object' ? JSON.stringify(value) : value}`)
    .join(', ');

export const AuditPortal: React.FC = () => {
  const label = useLabel();
  const { t } = useTranslation();
  const [logs, setLogs] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [chainStatus, setChainStatus] = useState<ChainVerificationResult | null>(null);
  const [isVerifyingChain, setIsVerifyingChain] = useState(false);
  const [logsError, setLogsError] = useState('');
  const [chainError, setChainError] = useState('');

  useEffect(() => {
    fetchAuditLogs();
    verifyChain();
  }, []);

  const fetchAuditLogs = async () => {
    setIsLoading(true);
    try {
      const data = await apiRequest<any[]>('/audit/logs?limit=500');
      setLogs(data);
      setLogsError('');
    } catch (err: any) {
      setLogsError(t('audit.theAuditLogCouldNotBe', { message: err.message }));
    } finally {
      setIsLoading(false);
    }
  };

  const verifyChain = async () => {
    setIsVerifyingChain(true);
    try {
      const data = await apiRequest<ChainVerificationResult>('/audit/verify-chain');
      setChainStatus(data);
      setChainError('');
    } catch (err: any) {
      // An old "verified" banner must not stay on screen when the check itself failed
      setChainStatus(null);
      setChainError(t('audit.theHashChainCouldNotBe', { message: err.message }));
    } finally {
      setIsVerifyingChain(false);
    }
  };

  const filteredLogs = logs.filter((log) => {
    const term = searchTerm.toLowerCase();
    return (
      log.action.toLowerCase().includes(term) ||
      (log.user_email && log.user_email.toLowerCase().includes(term)) ||
      log.resource_type.toLowerCase().includes(term) ||
      (log.resource_id || '').toLowerCase().includes(term) ||
      (log.user_role || '').toLowerCase().includes(term) ||
      detailsText(log.details).toLowerCase().includes(term)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-shieldBorder">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <BrandLogo size="xs" showTagline={false} />
            <span className="text-secondaryText/40">•</span>
            <Badge variant="cyan">{t('audit.hashChainedAuditLedger')}</Badge>
          </div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-brand font-extrabold text-primaryText flex items-center gap-2.5">
              <Activity className="w-6 h-6 text-electricCyan shrink-0" />
              <span>{t('audit.platformAuditTrailSecurityLedger')}</span>
            </h1>
          </div>
          <p className="text-xs text-secondaryText mt-1">
            {t('audit.tamperEvidentAuditRecordsLinkingSequential')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="primary" onClick={verifyChain} isLoading={isVerifyingChain}>
            <ShieldCheck className="w-3.5 h-3.5 mr-1" />{' '}{t('audit.verifyHashChain')}
          </Button>
          <Button size="sm" variant="secondary" onClick={fetchAuditLogs} isLoading={isLoading}>
            <RefreshCw className="w-3.5 h-3.5 mr-1" />{' '}{t('audit.refreshLedger')}
          </Button>
        </div>
      </div>

      {[chainError, logsError].filter(Boolean).map((message) => (
        <div key={message} role="alert" className="p-4 rounded-xl border text-xs bg-statusRedBg border-statusRedBorder text-statusRedText">{message}</div>
      ))}

      {/* Hash-Chain Verification Status Banner */}
      {chainStatus && (
        <div
          className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
            chainStatus.chain_valid
              ? 'bg-statusGreenBg border-statusGreenBorder text-statusGreenText'
              : 'bg-statusRedBg border-statusRedBorder text-statusRedText'
          }`}
        >
          <div className="flex items-start sm:items-center gap-2.5">
            {chainStatus.chain_valid ? (
              <ShieldCheck className="w-5 h-5 shrink-0 mt-0.5 sm:mt-0" />
            ) : (
              <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 sm:mt-0" />
            )}
            <div>
              <div className="font-bold uppercase tracking-wider">
                {chainStatus.chain_valid ? t('audit.hashChainIntact') : t('audit.hashChainBroken')}: {label(chainStatus.status)}
              </div>
              <p className="text-[11px] opacity-90 mt-0.5">{chainStatus.message}</p>
            </div>
          </div>
          {chainStatus.head_hash && (
            <div className="font-mono text-[10px] bg-cardBg/70 px-2.5 py-1.5 rounded border border-shieldBorder text-primaryText">
              {t('audit.headHash', { head_hash: chainStatus.head_hash.slice(0, 16) })}
            </div>
          )}
        </div>
      )}

      <Card className="p-4 sm:p-5 border-shieldBorder space-y-4 bg-cardBg shadow-card">
        <div className="flex items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-secondaryText absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={t('audit.filterByActionUserRoleTarget')}
              className="w-full bg-inputBg border border-shieldBorder rounded-lg pl-9 pr-4 py-2 text-xs text-primaryText font-mono placeholder-secondaryText focus:outline-none focus:border-electricCyan"
            />
          </div>
        </div>

        <div className="overflow-x-auto rounded-lg border border-shieldBorder">
          <table className="w-full text-left text-xs font-mono">
            <thead>
              <tr className="border-b border-shieldBorder bg-secondaryBg text-secondaryText uppercase tracking-wider text-[10px]">
                <th className="py-2.5 px-3">{t('audit.seq')}</th>
                <th className="py-2.5 px-3">{t('audit.time')}</th>
                <th className="py-2.5 px-3">{t('audit.user')}</th>
                <th className="py-2.5 px-3">{t('audit.role')}</th>
                <th className="py-2.5 px-3">{t('audit.action')}</th>
                <th className="py-2.5 px-3">{t('common.target')}</th>
                <th className="py-2.5 px-3">{t('audit.details')}</th>
                <th className="py-2.5 px-3">{t('audit.ipOrigin')}</th>
                <th className="py-2.5 px-3">{t('audit.entryHashSha256')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-shieldBorder/50 bg-cardBg">
              {filteredLogs.map((log) => (
                <tr key={log.id} className="hover:bg-secondaryBg transition">
                  <td className="py-2.5 px-3 text-secondaryText whitespace-nowrap">
                    {log.sequence_num ? `#${log.sequence_num}` : '—'}
                  </td>
                  <td className="py-2.5 px-3 text-secondaryText whitespace-nowrap">
                    {new Date(log.timestamp).toLocaleString(dateLocale())}
                  </td>
                  <td className="py-2.5 px-3 text-primaryText font-medium whitespace-nowrap">
                    {log.user_email || 'anonymous'}
                  </td>
                  <td className="py-2.5 px-3">
                    <span className="px-1.5 py-0.5 rounded bg-secondaryBg border border-shieldBorder text-[10px] text-primaryText font-semibold">
                      {label(log.user_role)}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-electricCyan font-bold whitespace-nowrap">
                    {log.action}
                  </td>
                  <td className="py-2.5 px-3 text-secondaryText whitespace-nowrap" title={log.resource_id || ''}>
                    <span className="block text-[10px]">{label(log.resource_type)}</span>
                    <span className="block max-w-[15rem] truncate text-primaryText">{log.resource_id || '—'}</span>
                  </td>
                  <td className="py-2.5 px-3 text-secondaryText" title={detailsText(log.details)}>
                    <span className="block max-w-[18rem] truncate">{detailsText(log.details) || '—'}</span>
                  </td>
                  <td className="py-2.5 px-3 text-secondaryText">
                    {log.ip_address || '127.0.0.1'}
                  </td>
                  <td className="py-2.5 px-3 text-secondaryText whitespace-nowrap" title={log.entry_hash || ''}>
                    {log.entry_hash ? `${log.entry_hash.slice(0, 14)}...` : t('audit.legacyUnchained')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
};
