import React, { useState, useEffect } from 'react';
import { Activity, Search, RefreshCw } from 'lucide-react';
import { apiRequest } from '../api/client';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { BrandLogo } from '../components/ui/BrandLogo';

export const AuditPortal: React.FC = () => {
  const [logs, setLogs] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    fetchAuditLogs();
  }, []);

  const fetchAuditLogs = async () => {
    setIsLoading(true);
    try {
      const data = await apiRequest<any[]>('/audit/logs');
      setLogs(data);
    } catch (err) {
      console.error('Failed to load audit trail:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const filteredLogs = logs.filter((log) => {
    const term = searchTerm.toLowerCase();
    return (
      log.action.toLowerCase().includes(term) ||
      (log.user_email && log.user_email.toLowerCase().includes(term)) ||
      log.resource_type.toLowerCase().includes(term)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-shieldBorder">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <BrandLogo size="xs" showTagline={false} />
            <span className="text-secondaryText/40">•</span>
            <Badge variant="cyan">Immutable Ledger</Badge>
          </div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-brand font-extrabold text-primaryText flex items-center gap-2.5">
              <Activity className="w-6 h-6 text-electricCyan" />
              Platform Audit Trail & Security Ledger
            </h1>
          </div>
          <p className="text-xs text-secondaryText mt-1">
            Real-time audit records documenting all investigator actions, authentications, simulated containment, and evidence intake.
          </p>
        </div>

        <Button size="sm" variant="secondary" onClick={fetchAuditLogs} isLoading={isLoading}>
          <RefreshCw className="w-3.5 h-3.5 mr-1" /> Refresh Ledger
        </Button>
      </div>

      <Card className="p-5 border-shieldBorder space-y-4 bg-cardBg shadow-card">
        <div className="flex items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-secondaryText absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Filter audit records by action, investigator email, resource type..."
              className="w-full bg-inputBg border border-shieldBorder rounded-lg pl-9 pr-4 py-2 text-xs text-primaryText font-mono placeholder-secondaryText focus:outline-none focus:border-electricCyan"
            />
          </div>
        </div>

        <div className="overflow-x-auto rounded-lg border border-shieldBorder">
          <table className="w-full text-left text-xs font-mono">
            <thead>
              <tr className="border-b border-shieldBorder bg-secondaryBg text-secondaryText uppercase tracking-wider text-[10px]">
                <th className="py-2.5 px-3">Timestamp (UTC)</th>
                <th className="py-2.5 px-3">Investigator</th>
                <th className="py-2.5 px-3">Role</th>
                <th className="py-2.5 px-3">Action</th>
                <th className="py-2.5 px-3">Resource</th>
                <th className="py-2.5 px-3">IP Origin</th>
                <th className="py-2.5 px-3">Telemetry Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-shieldBorder/50 bg-cardBg">
              {filteredLogs.map((log) => (
                <tr key={log.id} className="hover:bg-secondaryBg transition">
                  <td className="py-2.5 px-3 text-secondaryText whitespace-nowrap">
                    {new Date(log.timestamp).toLocaleString()}
                  </td>
                  <td className="py-2.5 px-3 text-primaryText font-medium whitespace-nowrap">
                    {log.user_email || 'anonymous'}
                  </td>
                  <td className="py-2.5 px-3">
                    <span className="px-1.5 py-0.5 rounded bg-secondaryBg border border-shieldBorder text-[10px] text-primaryText font-semibold">
                      {log.user_role}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-electricCyan font-bold whitespace-nowrap">
                    {log.action}
                  </td>
                  <td className="py-2.5 px-3 text-secondaryText whitespace-nowrap">
                    {log.resource_type}
                  </td>
                  <td className="py-2.5 px-3 text-secondaryText">
                    {log.ip_address || '127.0.0.1'}
                  </td>
                  <td className="py-2.5 px-3 text-secondaryText max-w-xs truncate">
                    {JSON.stringify(log.details)}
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
