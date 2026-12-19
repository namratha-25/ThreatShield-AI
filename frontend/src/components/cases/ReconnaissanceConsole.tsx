import React, { useState } from 'react';
import { 
  Terminal, 
  Info, 
  Play
} from 'lucide-react';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { errorText } from '../../api/client';

interface ReconnaissanceConsoleProps {
  caseData: any;
  onReconUpdated: (updatedCase: any) => void;
}

export const ReconnaissanceConsole: React.FC<ReconnaissanceConsoleProps> = ({
  caseData,
  onReconUpdated
}) => {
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
      setError('Target IP, domain, or hostname is required.');
      return;
    }
    if (!scopeConfirmed) {
      setError('You must confirm that the target falls within authorized incident response scope.');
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
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          target: target.trim(),
          command: selectedOperation,
          notes: investigatorNotes.trim() || undefined,
          scope_confirmed: scopeConfirmed
        })
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({ detail: 'Failed to record reconnaissance' }));
        throw new Error(errorText(errData.detail, 'Failed to record reconnaissance'));
      }

      // Refresh case data
      const resCase = await fetch(`/api/cases/${caseData.id}`, {
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) }
      });
      if (resCase.ok) {
        const updated = await resCase.json();
        onReconUpdated(updated);
      }
      setInvestigatorNotes('');
    } catch (err: any) {
      setError(err.message || 'Error executing reconnaissance');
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
                Authorized Reconnaissance, Scanning & Enumeration
                <Badge variant="cyan">Safe Simulation</Badge>
              </h3>
              <p className="text-xs text-secondaryText">
                Passive network enumeration, domain attribution, and certificate analysis for Case {caseData.case_number}
              </p>
            </div>
          </div>
          <span className="text-xs text-secondaryText font-mono">
            Records logged: <strong className="text-primaryText">{reconRecords.length}</strong>
          </span>
        </div>

        {/* Investigative Limitations Banner */}
        <div className="p-3.5 rounded-lg bg-secondaryBg/40 border border-shieldBorder text-xs text-secondaryText flex items-start gap-3 leading-relaxed">
          <Info className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
          <div>
            <strong className="text-primaryText font-semibold">Investigative Evidentiary Principle:</strong>{' '}
            Observations obtained via network probing or certificate parsing confirm current service reachability only. 
            An open port, valid certificate, or ping response does <em>NOT</em> prove a system intrusion, compromise, or malicious payload execution without correlated process logs.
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
              Target Identifier (Host / IP / Domain) <span className="text-shieldCritical">*</span>
            </label>
            <input
              type="text"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              placeholder="e.g., secure-apex-login.com or 198.51.100.24"
              className="w-full px-3 py-2 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText font-mono focus:outline-none focus:border-electricCyan"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-primaryText mb-1">
              Reconnaissance / Enumeration Operation
            </label>
            <select
              value={selectedOperation}
              onChange={(e) => setSelectedOperation(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText font-mono focus:outline-none focus:border-electricCyan"
            >
              <option value="DNS Resolution (dig +short A)">DNS Resolution (dig +short A)</option>
              <option value="WHOIS Registry Lookup (whois)">WHOIS Registry Lookup (whois)</option>
              <option value="TLS/SSL Certificate Inspection (openssl)">TLS/SSL Certificate Inspection (openssl)</option>
              <option value="Service Port Probe (nmap -sS -p 80,443,22)">Service Port Probe (nmap -sS -p 80,443,22)</option>
              <option value="HTTP Security Headers Analysis (curl -I)">HTTP Security Headers Analysis (curl -I)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-primaryText mb-1">
              Investigator Context Notes
            </label>
            <input
              type="text"
              value={investigatorNotes}
              onChange={(e) => setInvestigatorNotes(e.target.value)}
              placeholder="e.g., Cross-referencing phishing SMS URL"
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
              I confirm this target is strictly within the authorized scope of Case {caseData.case_number}.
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
            {isExecuting ? 'Probing...' : 'Execute Authorized Recon'}
          </Button>
        </div>
      </form>

      {/* Structured Table: Target | Command / Operation | Time | Output | Result */}
      <div className="space-y-2">
        <h4 className="text-xs font-bold text-primaryText uppercase tracking-wider">
          Reconnaissance & Enumeration Audit Log ({reconRecords.length} entries)
        </h4>

        {reconRecords.length === 0 ? (
          <div className="p-8 text-center text-xs text-secondaryText border border-dashed border-shieldBorder rounded-lg">
            No reconnaissance records logged yet. Enter a target domain or IP above to execute safe passive analysis.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-shieldBorder">
            <table className="w-full text-left text-xs font-mono">
              <thead>
                <tr className="border-b border-shieldBorder bg-secondaryBg text-secondaryText uppercase tracking-wider text-[10px]">
                  <th className="py-2.5 px-3">Target</th>
                  <th className="py-2.5 px-3">Command / Operation</th>
                  <th className="py-2.5 px-3">Time (UTC)</th>
                  <th className="py-2.5 px-3">Raw Output Summary</th>
                  <th className="py-2.5 px-3">Investigative Interpretation</th>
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
                      {new Date(item.timestamp).toLocaleTimeString()}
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
                      <div className="text-[10px] text-amber-600 dark:text-amber-400 font-sans italic">
                        {item.disclaimer}
                      </div>
                      {item.investigator_notes && (
                        <div className="text-[10px] text-secondaryText font-sans">
                          Notes: {item.investigator_notes}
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
