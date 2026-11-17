import React, { useState, useEffect } from 'react';
import { ShieldAlert, X, AlertCircle } from 'lucide-react';
import { Button } from '../ui/Button';

interface SupervisorCaseModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCaseCreated: (newCase: any) => void;
  supervisorName?: string;
}

export const SupervisorCaseModal: React.FC<SupervisorCaseModalProps> = ({
  isOpen,
  onClose,
  onCaseCreated,
  supervisorName = 'Lead Supervisor Inspector Vikram Rathore'
}) => {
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
  const [investigators, setInvestigators] = useState<any[]>([
    { badge_number: 'INV-001', full_name: 'Chief Investigator Alex Mercer', role: 'cyber_defense', email: 'inv001@threatshield.demo' },
    { badge_number: 'INV-002', full_name: 'Cyber Detective Priya Sharma', role: 'cyber_defense', email: 'inv002@threatshield.demo' },
    { badge_number: 'INV-003', full_name: 'Digital Crime Investigator Marcus Vance', role: 'digital_forensics', email: 'inv003@threatshield.demo' },
  ]);
  const [dueDate, setDueDate] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/auth/investigators')
      .then(res => res.ok ? res.json() : null)
      .then(data => {
        if (data && data.investigators && data.investigators.length > 0) {
          setInvestigators(data.investigators);
        }
      })
      .catch(() => {});
  }, []);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim()) {
      setError('Case title and incident description are required.');
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      const token = localStorage.getItem('token') || localStorage.getItem('threatshield_token');
      const ips = suspectIps.split(',').map(s => s.trim()).filter(Boolean);
      const domains = suspectDomains.split(',').map(s => s.trim()).filter(Boolean);
      const hashes = suspectHashes.split(',').map(s => s.trim()).filter(Boolean);
      const inv = investigators.find(i => i.badge_number === selectedBadge) || investigators[0];

      const res = await fetch('/api/cases', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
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
          assigned_investigator: inv.full_name,
          assigned_investigator_name: inv.full_name,
          assigned_investigator_badge: inv.badge_number,
          assigned_by_name: supervisorName,
          due_date: dueDate || undefined,
          initial_status: 'Newly Assigned'
        })
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: 'Failed to create case' }));
        throw new Error(err.detail || 'Failed to create case');
      }

      const data = await res.json();
      onCaseCreated(data.case);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Error registering case');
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
            <div className="p-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-primaryText">Register & Assign New Investigation Case</h3>
              <p className="text-xs text-secondaryText">Supervisory Directive & Case Assignment Console</p>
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
          {error && (
            <div className="p-3 rounded-lg bg-statusRedBg border border-statusRedBorder text-xs text-statusRedText flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-primaryText mb-1">
              Case Title <span className="text-shieldCritical">*</span>
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Operation DarkTide: Ransomware & Cross-Border Extortion"
              className="w-full px-3 py-2 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText focus:outline-none focus:border-electricCyan"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-primaryText mb-1">
              Incident Narrative / Allegation Summary <span className="text-shieldCritical">*</span>
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Detailed description of initial victim report, observed indicators, breached infrastructure, and loss metrics..."
              rows={3}
              className="w-full px-3 py-2 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText focus:outline-none focus:border-electricCyan resize-none"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-primaryText mb-1">Crime Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText focus:outline-none focus:border-electricCyan"
              >
                <option value="financial_cybercrime">Financial Cybercrime & Phishing</option>
                <option value="state_sponsored_espionage">State-Sponsored Espionage</option>
                <option value="ransomware_extortion">Ransomware & Extortion</option>
                <option value="data_exfiltration">Data Exfiltration & Insider Threat</option>
                <option value="wire_fraud">Wire Fraud & Payment Gateway Breach</option>
                <option value="identity_theft">Executive Impersonation / Deepfake</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-primaryText mb-1">Priority Severity</label>
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText focus:outline-none focus:border-electricCyan"
              >
                <option value="critical">Critical (Immediate Response)</option>
                <option value="high">High (Statutory Escalation)</option>
                <option value="medium">Medium (Standard Triage)</option>
                <option value="low">Low (Routine Monitoring)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-primaryText mb-1">Impacted / Affected Assets</label>
              <input
                type="text"
                value={affectedAssets}
                onChange={(e) => setAffectedAssets(e.target.value)}
                placeholder="e.g., Core Payroll DB, AWS VPC Peering Bastion"
                className="w-full px-3 py-2 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText focus:outline-none focus:border-electricCyan"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-primaryText mb-1">Primary Suspect / Actor</label>
              <input
                type="text"
                value={primarySuspect}
                onChange={(e) => setPrimarySuspect(e.target.value)}
                placeholder="e.g., Threat Syndicate APT-44 (Viper Group)"
                className="w-full px-3 py-2 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText focus:outline-none focus:border-electricCyan"
              />
            </div>
          </div>

          {/* Suspect Identifiers */}
          <div className="p-3 rounded-xl bg-secondaryBg/40 border border-shieldBorder space-y-3">
            <span className="text-[11px] font-bold text-primaryText uppercase tracking-wider block">
              Suspect Identifiers (Comma-separated)
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[10px] text-secondaryText mb-1">C2 IP Addresses</label>
                <input
                  type="text"
                  value={suspectIps}
                  onChange={(e) => setSuspectIps(e.target.value)}
                  placeholder="198.51.100.22, 203.0.113.77"
                  className="w-full px-2.5 py-1.5 rounded-lg bg-inputBg border border-shieldBorder text-[11px] font-mono text-primaryText focus:outline-none focus:border-electricCyan"
                />
              </div>
              <div>
                <label className="block text-[10px] text-secondaryText mb-1">Malicious Domains</label>
                <input
                  type="text"
                  value={suspectDomains}
                  onChange={(e) => setSuspectDomains(e.target.value)}
                  placeholder="update-syncer-corp.net"
                  className="w-full px-2.5 py-1.5 rounded-lg bg-inputBg border border-shieldBorder text-[11px] font-mono text-primaryText focus:outline-none focus:border-electricCyan"
                />
              </div>
              <div>
                <label className="block text-[10px] text-secondaryText mb-1">Known Malware Hashes</label>
                <input
                  type="text"
                  value={suspectHashes}
                  onChange={(e) => setSuspectHashes(e.target.value)}
                  placeholder="e3b0c44298fc..."
                  className="w-full px-2.5 py-1.5 rounded-lg bg-inputBg border border-shieldBorder text-[11px] font-mono text-primaryText focus:outline-none focus:border-electricCyan"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-primaryText mb-1">Assign Lead Investigator</label>
              <select
                value={selectedBadge}
                onChange={(e) => setSelectedBadge(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText focus:outline-none focus:border-electricCyan"
              >
                {investigators.map((i) => (
                  <option key={i.badge_number} value={i.badge_number}>
                    {i.badge_number}: {i.full_name} ({i.role?.replace('_', ' ')})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-primaryText mb-1">Statutory Due Date</label>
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
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              isLoading={isSubmitting}
            >
              Register & Dispatch Assignment
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
