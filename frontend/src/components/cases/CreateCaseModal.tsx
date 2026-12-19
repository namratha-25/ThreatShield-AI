import React, { useState } from 'react';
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
      setError('Title and description are required.');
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
          ...(token ? { Authorization: `Bearer ${token}` } : {})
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
        const errData = await res.json().catch(() => ({ detail: 'Failed to create case' }));
        throw new Error(errorText(errData.detail, 'Failed to create case'));
      }

      const data = await res.json();
      onCaseCreated(data.case);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Error creating case');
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
              <h3 className="text-base font-bold text-primaryText">Register New Cybercrime Case</h3>
              <p className="text-xs text-secondaryText">Initializes 9-stage investigation ledger under SOC custody</p>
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
              Case Title <span className="text-shieldCritical">*</span>
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Operation Apex Phish: Executive UPI Fraud"
              className="w-full px-3 py-2 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText focus:outline-none focus:border-electricCyan"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-primaryText mb-1">Portal Domain</label>
              <select
                value={portalType}
                onChange={(e) => setPortalType(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText focus:outline-none focus:border-electricCyan"
              >
                <option value="cyber_defense">Cyber Defense</option>
                <option value="digital_forensics">Digital Forensics</option>
                <option value="public_safety">Public Safety</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-primaryText mb-1">Severity</label>
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText focus:outline-none focus:border-electricCyan"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-primaryText mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText focus:outline-none focus:border-electricCyan"
              >
                <option value="financial_cybercrime">Financial Cybercrime</option>
                <option value="upi_fraud">UPI / Payment Fraud</option>
                <option value="account_takeover">Account Takeover</option>
                <option value="phishing">Phishing & Impersonation</option>
                <option value="ransomware">Ransomware / Extortion</option>
                <option value="network_intrusion">Network Intrusion</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-primaryText mb-1">Affected Assets / Entities</label>
              <input
                type="text"
                value={affectedAssets}
                onChange={(e) => setAffectedAssets(e.target.value)}
                placeholder="e.g., Talent HR Server, Victim Device"
                className="w-full px-3 py-2 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText focus:outline-none focus:border-electricCyan"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-primaryText mb-1">Primary Suspect / IOC</label>
              <input
                type="text"
                value={primarySuspect}
                onChange={(e) => setPrimarySuspect(e.target.value)}
                placeholder="e.g., quickrefunder99@okaxis"
                className="w-full px-3 py-2 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText focus:outline-none focus:border-electricCyan"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-primaryText mb-1">
              Case Description & Initial Evidence Notes <span className="text-shieldCritical">*</span>
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              placeholder="Outline the incident origin, reported financial loss, and preliminary digital artifacts..."
              className="w-full px-3 py-2 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText focus:outline-none focus:border-electricCyan"
              required
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-shieldBorder">
            <Button type="button" variant="ghost" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={isSubmitting}>
              {isSubmitting ? 'Opening Case...' : 'Formally Open Case'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
