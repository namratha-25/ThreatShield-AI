import React, { useState, useEffect } from 'react';
import { 
  FileText, 
  Printer, 
  RefreshCw, 
  History
} from 'lucide-react';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { BrandLogo } from '../ui/BrandLogo';

interface InvestigationReportViewProps {
  caseData: any;
  onReportGenerated?: (updatedCase: any) => void;
}

export const InvestigationReportView: React.FC<InvestigationReportViewProps> = ({
  caseData,
  onReportGenerated
}) => {
  const [report, setReport] = useState<any | null>(null);
  const [reportsHistory, setReportsHistory] = useState<any[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [customNotes, setCustomNotes] = useState('');
  const [selectedReportIndex, setSelectedReportIndex] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (caseData?.id) {
      fetchReportsHistory();
    }
  }, [caseData?.id]);

  const fetchReportsHistory = async () => {
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`/api/cases/${caseData.id}/reports`, {
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) }
      });
      if (res.ok) {
        const data = await res.json();
        const list = data.reports || [];
        setReportsHistory(list);
        if (list.length > 0) {
          setReport(list[0]);
          setSelectedReportIndex(0);
        } else {
          setReport(null);
        }
      }
    } catch (e) {
      console.error('Failed to load reports history:', e);
    }
  };

  const handleGenerateReport = async () => {
    setIsGenerating(true);
    setError(null);

    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`/api/cases/${caseData.id}/report`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          custom_notes: customNotes.trim() || undefined
        })
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({ detail: 'Failed to generate report' }));
        throw new Error(errData.detail || 'Failed to generate investigation report');
      }

      const generated = await res.json();
      setReport(generated);

      // Re-fetch case to update state in parent
      const resCase = await fetch(`/api/cases/${caseData.id}`, {
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) }
      });
      if (resCase.ok) {
        const updated = await resCase.json();
        if (onReportGenerated) onReportGenerated(updated);
      }

      fetchReportsHistory();
      setCustomNotes('');
    } catch (err: any) {
      setError(err.message || 'Error generating report');
    } finally {
      setIsGenerating(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const sections: any[] = report?.sections || [];

  return (
    <div className="space-y-6">
      {/* Action Header */}
      <div className="bg-cardBg border border-shieldBorder rounded-xl shadow-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-secondaryBg text-electricCyan">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-primaryText flex items-center gap-2">
                13-Section Incident Investigation Report
                {report && <Badge variant="cyan">{report.version || 'v1.0'}</Badge>}
              </h3>
              <p className="text-xs text-secondaryText">
                Complete, judicial-standard forensic documentation synthesized directly from verified database records
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {report && (
            <Button
              variant="outline"
              size="sm"
              onClick={handlePrint}
              className="gap-1.5 text-xs"
            >
              <Printer className="w-3.5 h-3.5" /> Print / Export to PDF
            </Button>
          )}

          <Button
            variant="primary"
            size="sm"
            onClick={handleGenerateReport}
            disabled={isGenerating}
            className="gap-1.5 text-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isGenerating ? 'animate-spin' : ''}`} />
            {report ? 'Regenerate 13-Section Report' : 'Compile 13-Section Report'}
          </Button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-statusRedBg border border-statusRedBorder text-xs text-shieldCritical">
          {error}
        </div>
      )}

      {/* History Selector if Multiple Versions Exist */}
      {reportsHistory.length > 1 && (
        <div className="p-3 rounded-lg bg-secondaryBg/30 border border-shieldBorder flex items-center justify-between text-xs">
          <span className="font-semibold text-secondaryText flex items-center gap-1.5">
            <History className="w-4 h-4 text-electricCyan" /> Report Versions ({reportsHistory.length} archived)
          </span>
          <div className="flex items-center gap-2">
            {reportsHistory.map((r, idx) => (
              <button
                key={idx}
                onClick={() => {
                  setSelectedReportIndex(idx);
                  setReport(r);
                }}
                className={`px-2.5 py-1 rounded text-xs font-semibold border transition ${
                  selectedReportIndex === idx
                    ? 'bg-electricCyan text-white border-electricCyan'
                    : 'bg-cardBg text-secondaryText border-shieldBorder hover:text-primaryText'
                }`}
              >
                {r.version || `v1.${reportsHistory.length - idx}`} ({new Date(r.generated_at).toLocaleTimeString()})
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Report Preview */}
      {!report ? (
        <div className="py-16 text-center space-y-4 border border-dashed border-shieldBorder rounded-xl bg-cardBg">
          <FileText className="w-12 h-12 text-electricCyan mx-auto opacity-70" />
          <div className="space-y-1">
            <h4 className="text-base font-bold text-primaryText">
              No Investigation Report Compiled Yet
            </h4>
            <p className="text-xs text-secondaryText max-w-md mx-auto">
              Compile the formal 13-section report populated from Case {caseData.case_number}'s telemetry, seized evidence items, recon table, and AI findings.
            </p>
          </div>
          <div className="max-w-md mx-auto px-4">
            <input
              type="text"
              placeholder="Optional custom investigator notes for report preface..."
              value={customNotes}
              onChange={(e) => setCustomNotes(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-lg bg-inputBg border border-shieldBorder text-primaryText focus:outline-none focus:border-electricCyan mb-3"
            />
            <Button variant="primary" size="sm" onClick={handleGenerateReport} disabled={isGenerating}>
              Compile Report Now
            </Button>
          </div>
        </div>
      ) : (
        <div className="bg-cardBg border border-shieldBorder rounded-xl shadow-card overflow-hidden print:border-none print:shadow-none p-6 sm:p-10 space-y-8 font-serif text-primaryText">
          
          {/* SECTION 1: COVER PAGE & CASE DETAILS */}
          <div className="border-b-2 border-shieldBorder pb-8 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-shieldBorder/60 pb-4 gap-3">
              <BrandLogo size="sm" showTagline={true} />
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-bold text-electricCyan uppercase">
                  Digital Forensics & SOC Division
                </span>
                <span className="text-secondaryText">•</span>
                <span className="font-mono text-secondaryText text-xs uppercase tracking-wider">
                  {sections[0]?.content?.classification || 'CONFIDENTIAL // LAW ENFORCEMENT'}
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <span className="font-sans text-xs uppercase tracking-widest text-secondaryText font-bold">
                Cyber Incident Investigation & Technical Forensic Report
              </span>
              <h1 className="text-2xl sm:text-3xl font-bold font-sans tracking-tight text-primaryText">
                {caseData.title}
              </h1>
              <p className="text-sm font-sans text-secondaryText">
                Formal Incident Dossier for Reference ID: <strong className="text-primaryText font-mono">{caseData.case_number}</strong>
              </p>
            </div>

            {/* Metadata Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-4 rounded-xl bg-secondaryBg/30 border border-shieldBorder font-sans text-xs">
              <div>
                <span className="text-secondaryText text-[11px] block">Case Identifier</span>
                <span className="font-mono font-bold text-primaryText">{caseData.case_number}</span>
              </div>
              <div>
                <span className="text-secondaryText text-[11px] block">Linked Complaint</span>
                <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                  {sections[0]?.content?.linked_complaint_id || 'Not Linked'}
                </span>
              </div>
              <div>
                <span className="text-secondaryText text-[11px] block">Incident Priority</span>
                <span className="font-bold text-primaryText uppercase">{caseData.severity || 'HIGH'}</span>
              </div>
              <div>
                <span className="text-secondaryText text-[11px] block">Investigation Status</span>
                <span className="font-bold text-electricCyan uppercase">{caseData.investigation_status || 'New'}</span>
              </div>
              <div>
                <span className="text-secondaryText text-[11px] block">Lead Investigator</span>
                <span className="font-medium text-primaryText">{caseData.assigned_investigator || 'Alex Mercer'}</span>
              </div>
              <div>
                <span className="text-secondaryText text-[11px] block">Report Date</span>
                <span className="font-mono text-secondaryText">{new Date(report.generated_at).toLocaleDateString()}</span>
              </div>
              <div className="col-span-2">
                <span className="text-secondaryText text-[11px] block">Report Reference Number</span>
                <span className="font-mono text-[11px] text-secondaryText">{report.report_id}</span>
              </div>
            </div>
          </div>

          {/* SECTION 2: EXECUTIVE SUMMARY */}
          <section className="space-y-3">
            <h2 className="text-lg font-bold font-sans text-primaryText border-b border-shieldBorder pb-1 flex items-center gap-2">
              <span className="font-mono text-electricCyan text-sm font-semibold">02.</span> Executive Summary
            </h2>
            <p className="text-xs sm:text-sm leading-relaxed text-secondaryText font-sans">
              {sections[1]?.content?.summary_text}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-lg bg-secondaryBg/20 border border-shieldBorder text-xs font-sans">
              <div>
                <span className="text-secondaryText text-[11px]">Primary Threat Vector:</span>
                <div className="font-semibold text-primaryText">{sections[1]?.content?.primary_threat_vector}</div>
              </div>
              <div>
                <span className="text-secondaryText text-[11px]">Investigative Disposition:</span>
                <div className="font-semibold text-primaryText">{sections[1]?.content?.disposition}</div>
              </div>
            </div>
          </section>

          {/* SECTION 3: INCIDENT BACKGROUND */}
          <section className="space-y-3">
            <h2 className="text-lg font-bold font-sans text-primaryText border-b border-shieldBorder pb-1 flex items-center gap-2">
              <span className="font-mono text-electricCyan text-sm font-semibold">03.</span> Incident Background
            </h2>
            <div className="text-xs sm:text-sm leading-relaxed text-secondaryText font-sans space-y-2">
              <p><strong>Reporting Origin:</strong> {sections[2]?.content?.origin}</p>
              <p><strong>Impacted Assets / Victims:</strong> {sections[2]?.content?.victim_details}</p>
              <p><strong>Initial Intake Details:</strong> {sections[2]?.content?.initial_description}</p>
            </div>
          </section>

          {/* SECTION 4: SCOPE AND AUTHORIZATION */}
          <section className="space-y-3">
            <h2 className="text-lg font-bold font-sans text-primaryText border-b border-shieldBorder pb-1 flex items-center gap-2">
              <span className="font-mono text-electricCyan text-sm font-semibold">04.</span> Scope and Authorization
            </h2>
            <div className="text-xs sm:text-sm leading-relaxed text-secondaryText font-sans space-y-2">
              <p><strong>Investigative Scope:</strong> {sections[3]?.content?.investigation_scope}</p>
              <p><strong>Statutory & Organizational Mandate:</strong> {sections[3]?.content?.legal_mandate}</p>
              <p><strong>Investigator Authorization:</strong> {sections[3]?.content?.authorization_level}</p>
            </div>
          </section>

          {/* SECTION 5: INVESTIGATION METHODOLOGY */}
          <section className="space-y-3">
            <h2 className="text-lg font-bold font-sans text-primaryText border-b border-shieldBorder pb-1 flex items-center gap-2">
              <span className="font-mono text-electricCyan text-sm font-semibold">05.</span> Investigation Methodology
            </h2>
            <p className="text-xs sm:text-sm leading-relaxed text-secondaryText font-sans">
              All processes adhered strictly to <strong>{sections[4]?.content?.standards_adherence}</strong> for non-destructive digital artifact preservation.
            </p>
            <ul className="list-disc list-inside text-xs text-secondaryText font-sans space-y-1 pl-2">
              {sections[4]?.content?.core_principles?.map((p: string, i: number) => (
                <li key={i}>{p}</li>
              ))}
            </ul>
          </section>

          {/* SECTION 6: TOOLS AND TECHNIQUES USED */}
          <section className="space-y-3">
            <h2 className="text-lg font-bold font-sans text-primaryText border-b border-shieldBorder pb-1 flex items-center gap-2">
              <span className="font-mono text-electricCyan text-sm font-semibold">06.</span> Tools and Techniques Used
            </h2>
            <div className="overflow-x-auto rounded-lg border border-shieldBorder font-sans text-xs">
              <table className="w-full text-left">
                <thead className="bg-secondaryBg text-secondaryText uppercase text-[10px]">
                  <tr>
                    <th className="p-2.5">Tool / Technology</th>
                    <th className="p-2.5">Investigative Purpose</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-shieldBorder/50 bg-cardBg">
                  {sections[5]?.content?.tools_inventory?.map((t: any, i: number) => (
                    <tr key={i}>
                      <td className="p-2.5 font-bold text-primaryText">{t.tool}</td>
                      <td className="p-2.5 text-secondaryText">{t.purpose}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* SECTION 7: TECHNICAL FINDINGS */}
          <section className="space-y-3">
            <h2 className="text-lg font-bold font-sans text-primaryText border-b border-shieldBorder pb-1 flex items-center gap-2">
              <span className="font-mono text-electricCyan text-sm font-semibold">07.</span> Technical Findings
            </h2>
            <div className="space-y-3 font-sans text-xs">
              <div>
                <h4 className="text-xs font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider mb-1">
                  Confirmed Facts (Evidentiary Proof)
                </h4>
                <ul className="list-disc list-inside text-secondaryText space-y-1 pl-2">
                  {sections[6]?.content?.confirmed_facts?.map((f: string, i: number) => (
                    <li key={i}>{f}</li>
                  ))}
                </ul>
              </div>

              <div>
                <h4 className="text-xs font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wider mb-1">
                  Suspicious Indicators (IOC Signatures)
                </h4>
                <ul className="list-disc list-inside text-secondaryText space-y-1 pl-2">
                  {sections[6]?.content?.suspicious_indicators?.map((f: string, i: number) => (
                    <li key={i}>{f}</li>
                  ))}
                </ul>
              </div>

              <div>
                <h4 className="text-xs font-bold text-purple-600 dark:text-purple-400 uppercase tracking-wider mb-1">
                  Hypotheses Requiring Further Forensic Verification
                </h4>
                <ul className="list-disc list-inside text-secondaryText space-y-1 pl-2">
                  {sections[6]?.content?.hypotheses_under_investigation?.map((f: string, i: number) => (
                    <li key={i}>{f}</li>
                  ))}
                </ul>
              </div>
            </div>
          </section>

          {/* SECTION 8: EVIDENCE AND TIMELINE CORRELATION */}
          <section className="space-y-3">
            <h2 className="text-lg font-bold font-sans text-primaryText border-b border-shieldBorder pb-1 flex items-center gap-2">
              <span className="font-mono text-electricCyan text-sm font-semibold">08.</span> Evidence and Timeline Correlation
            </h2>
            <div className="overflow-x-auto rounded-lg border border-shieldBorder font-sans text-xs">
              <table className="w-full text-left font-mono text-[11px]">
                <thead className="bg-secondaryBg text-secondaryText uppercase text-[10px]">
                  <tr>
                    <th className="p-2.5">Item ID</th>
                    <th className="p-2.5">Artifact Name</th>
                    <th className="p-2.5">SHA-256 Hash</th>
                    <th className="p-2.5">Source Origin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-shieldBorder/50 bg-cardBg">
                  {sections[7]?.content?.evidence_items?.map((ev: any, i: number) => (
                    <tr key={i}>
                      <td className="p-2.5 font-bold text-primaryText">{ev.item_id}</td>
                      <td className="p-2.5 font-sans text-xs text-primaryText">{ev.filename}</td>
                      <td className="p-2.5 text-secondaryText truncate max-w-xs">{ev.sha256}</td>
                      <td className="p-2.5 font-sans text-xs text-secondaryText">{ev.source_origin}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* SECTION 9: AI-ASSISTED ANALYSIS */}
          <section className="space-y-3">
            <h2 className="text-lg font-bold font-sans text-primaryText border-b border-shieldBorder pb-1 flex items-center gap-2">
              <span className="font-mono text-electricCyan text-sm font-semibold">09.</span> AI-Assisted Analysis
            </h2>
            <div className="p-3 rounded-lg bg-secondaryBg/20 border border-shieldBorder font-sans text-xs text-secondaryText mb-2">
              {sections[8]?.content?.ai_engine_notice}
            </div>
            <div className="space-y-2 font-sans text-xs">
              {sections[8]?.content?.recommendations_reviewed?.map((r: any, i: number) => (
                <div key={i} className="p-2.5 rounded border border-shieldBorder/70 bg-cardBg space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-primaryText">{r.category}: {r.finding}</span>
                    <Badge variant={r.decision === 'accept' ? 'success' : r.decision === 'reject' ? 'critical' : 'warning'}>
                      {r.decision?.toUpperCase()}
                    </Badge>
                  </div>
                  {r.investigator_notes && (
                    <p className="text-[11px] text-secondaryText italic">Notes: "{r.investigator_notes}"</p>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* SECTION 10: RISK AND IMPACT ASSESSMENT */}
          <section className="space-y-3">
            <h2 className="text-lg font-bold font-sans text-primaryText border-b border-shieldBorder pb-1 flex items-center gap-2">
              <span className="font-mono text-electricCyan text-sm font-semibold">10.</span> Risk and Impact Assessment
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-lg bg-secondaryBg/20 border border-shieldBorder font-sans text-xs">
              <div>
                <span className="text-secondaryText text-[11px]">Impact Classification:</span>
                <div className="font-semibold text-primaryText">{sections[9]?.content?.impact_category}</div>
              </div>
              <div>
                <span className="text-secondaryText text-[11px]">Severity Rating:</span>
                <div className="font-bold text-shieldCritical">{sections[9]?.content?.severity_score}</div>
              </div>
              <div>
                <span className="text-secondaryText text-[11px]">Blast Radius:</span>
                <div className="text-secondaryText">{sections[9]?.content?.blast_radius}</div>
              </div>
            </div>
          </section>

          {/* SECTION 11: RESPONSE AND RECOMMENDATIONS */}
          <section className="space-y-3">
            <h2 className="text-lg font-bold font-sans text-primaryText border-b border-shieldBorder pb-1 flex items-center gap-2">
              <span className="font-mono text-electricCyan text-sm font-semibold">11.</span> Response and Recommendations
            </h2>
            <div className="space-y-2 font-sans text-xs">
              <h4 className="font-bold text-primaryText uppercase text-[11px]">Immediate Containment Countermeasures:</h4>
              <ul className="list-disc list-inside text-secondaryText space-y-1 pl-2">
                {sections[10]?.content?.immediate_countermeasures?.map((m: string, i: number) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
              <h4 className="font-bold text-primaryText uppercase text-[11px] pt-2">Long-Term Remediation:</h4>
              <ul className="list-disc list-inside text-secondaryText space-y-1 pl-2">
                {sections[10]?.content?.preventive_remediations?.map((m: string, i: number) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
            </div>
          </section>

          {/* SECTION 12: CONCLUSION */}
          <section className="space-y-3">
            <h2 className="text-lg font-bold font-sans text-primaryText border-b border-shieldBorder pb-1 flex items-center gap-2">
              <span className="font-mono text-electricCyan text-sm font-semibold">12.</span> Conclusion
            </h2>
            <p className="text-xs sm:text-sm leading-relaxed text-secondaryText font-sans">
              {sections[11]?.content?.investigative_disposition}
            </p>
            <div className="pt-4 border-t border-shieldBorder flex items-center justify-between font-sans text-xs">
              <div>
                <span className="text-secondaryText text-[11px]">Lead Forensic Examiner Signoff:</span>
                <div className="font-bold text-primaryText">{sections[11]?.content?.lead_investigator_signoff}</div>
              </div>
              <div className="text-right">
                <span className="text-secondaryText text-[11px]">Signoff Timestamp:</span>
                <div className="font-mono text-secondaryText">{sections[11]?.content?.signoff_timestamp}</div>
              </div>
            </div>
          </section>

          {/* SECTION 13: APPENDICES */}
          <section className="space-y-3 border-t-2 border-shieldBorder pt-6">
            <h2 className="text-lg font-bold font-sans text-primaryText border-b border-shieldBorder pb-1 flex items-center gap-2">
              <span className="font-mono text-electricCyan text-sm font-semibold">13.</span> Appendices & Legal Disclaimer
            </h2>
            <p className="text-xs font-sans text-secondaryText leading-relaxed">
              {sections[12]?.content?.disclaimer}
            </p>
          </section>

        </div>
      )}
    </div>
  );
};
