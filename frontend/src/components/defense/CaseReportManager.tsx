import React, { useState, useEffect } from 'react';
import { 
  FileText, 
  Printer, 
  RefreshCw, 
  CheckCircle2, 
  AlertTriangle, 
  Send, 
  ChevronDown, 
  ChevronUp, 
  UserCheck, 
  RotateCcw,
  Download
} from 'lucide-react';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { BrandLogo } from '../ui/BrandLogo';
import { errorText } from '../../api/client';

interface CaseReportManagerProps {
  caseId: string;
  caseData: any;
  currentUserRole?: string;
  onCaseUpdated?: (updatedCase: any) => void;
}

export const CaseReportManager: React.FC<CaseReportManagerProps> = ({
  caseId,
  caseData,
  currentUserRole = 'cyber_defense',
  onCaseUpdated
}) => {
  const [report, setReport] = useState<any | null>(null);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Supervisory Review states
  const [isSubmitReviewOpen, setIsSubmitReviewOpen] = useState<boolean>(false);
  const [submitNotes, setSubmitNotes] = useState<string>('');
  const [isSubmittingReview, setIsSubmittingReview] = useState<boolean>(false);

  const [isSupervisorReviewOpen, setIsSupervisorReviewOpen] = useState<boolean>(false);
  const [supervisorDecision, setSupervisorDecision] = useState<'approved' | 'returned'>('approved');
  const [supervisorNotes, setSupervisorNotes] = useState<string>('');
  const [isReviewing, setIsReviewing] = useState<boolean>(false);

  // Section accordions
  const [expandedSections, setExpandedSections] = useState<Record<number, boolean>>({
    1: true,
    2: true,
    5: true,
    6: true,
    13: true
  });

  const isSupervisor = currentUserRole === 'supervisor';
  const reportsList = Array.isArray(caseData?.reports) ? caseData.reports : [];

  useEffect(() => {
    if (reportsList.length > 0) {
      setReport(reportsList[0]); // newest first
    } else {
      fetchLatestReport();
    }
  }, [caseId, caseData]);

  const fetchLatestReport = async () => {
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('threatshield_token');
      const res = await fetch(`/api/cases/${caseId}/reports`, {
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) }
      });
      if (res.ok) {
        const data = await res.json();
        const list = data.reports || [];
        if (list.length > 0) {
          setReport(list[0]);
        }
      }
    } catch (e) {
      console.error('Failed to load reports:', e);
    }
  };

  const handleGenerateReport = async () => {
    setIsGenerating(true);
    setError(null);
    setSuccessMsg(null);

    try {
      const token = localStorage.getItem('token') || localStorage.getItem('threatshield_token');
      const res = await fetch(`/api/cases/${caseId}/report`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({})
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: 'Report synthesis failed' }));
        throw new Error(errorText(err.detail, 'Failed to synthesize investigation report'));
      }

      const generated = await res.json();
      setReport(generated);
      setSuccessMsg('13-section report created from the case records.');
      // Refresh case data
      const refreshRes = await fetch(`/api/cases/${caseId}`, {
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) }
      });
      if (refreshRes.ok && onCaseUpdated) {
        const cdata = await refreshRes.json();
        onCaseUpdated(cdata);
      }
    } catch (err: any) {
      setError(err.message || 'Error generating report');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleGenerate15SectionReport = async () => {
    setIsGenerating(true);
    setError(null);
    setSuccessMsg(null);

    try {
      const token = localStorage.getItem('token') || localStorage.getItem('threatshield_token');
      const res = await fetch(`/api/cases/${caseId}/report/formal-15`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({})
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: 'Report synthesis failed' }));
        throw new Error(errorText(err.detail, 'Failed to synthesize 15-section judicial report'));
      }

      const generated = await res.json();
      setReport(generated);
      setSuccessMsg('15-section report created from the case records.');
      // Refresh case data
      const refreshRes = await fetch(`/api/cases/${caseId}`, {
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) }
      });
      if (refreshRes.ok && onCaseUpdated) {
        const cdata = await refreshRes.json();
        onCaseUpdated(cdata);
      }
    } catch (err: any) {
      setError(err.message || 'Error generating report');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDownloadPDF = async () => {
    const reportId = report?.report_id || report?.id || 'latest';
    setIsDownloadingPdf(true);
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('threatshield_token');
      const res = await fetch(`/api/cases/${caseId}/reports/${reportId}/pdf`, {
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) }
      });
      if (!res.ok) {
        throw new Error('Failed to download PDF report');
      }
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ThreatShield_Report_${caseData.case_number || caseId}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (e: any) {
      setError(e.message || 'PDF download failed');
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const handleSubmitForReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!report?.report_id) return;

    setIsSubmittingReview(true);
    setError(null);

    try {
      const token = localStorage.getItem('token') || localStorage.getItem('threatshield_token');
      const res = await fetch(`/api/cases/${caseId}/report/submit-review`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          report_id: report.report_id,
          notes: submitNotes.trim() || undefined
        })
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: 'Failed to submit report for review' }));
        throw new Error(errorText(err.detail, 'Failed to submit report'));
      }

      setIsSubmitReviewOpen(false);
      setSubmitNotes('');
      setSuccessMsg('Report submitted for supervisory review.');

      // Refresh case
      const refreshRes = await fetch(`/api/cases/${caseId}`, {
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) }
      });
      if (refreshRes.ok && onCaseUpdated) {
        const cdata = await refreshRes.json();
        onCaseUpdated(cdata);
      }
    } catch (err: any) {
      setError(err.message || 'Submission failed');
    } finally {
      setIsSubmittingReview(false);
    }
  };

  const handleSupervisorReviewDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!report?.report_id) return;

    setIsReviewing(true);
    setError(null);

    try {
      const token = localStorage.getItem('token') || localStorage.getItem('threatshield_token');
      const res = await fetch(`/api/cases/${caseId}/report/${report.report_id}/supervisor-review`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          decision: supervisorDecision,
          supervisor_notes: supervisorNotes.trim()
        })
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: 'Review decision failed' }));
        throw new Error(errorText(err.detail, 'Review failed'));
      }

      const result = await res.json();
      setIsSupervisorReviewOpen(false);
      setSupervisorNotes('');
      setSuccessMsg(
        supervisorDecision === 'approved'
          ? 'Investigation Report Approved! Case marked as Completed under judicial standards.'
          : 'Report returned to Assigned Investigator with revision directives.'
      );

      if (result.case && onCaseUpdated) {
        onCaseUpdated(result.case);
      }
    } catch (err: any) {
      setError(err.message || 'Error processing review decision');
    } finally {
      setIsReviewing(false);
    }
  };

  const toggleSection = (secNum: number) => {
    setExpandedSections(prev => ({ ...prev, [secNum]: !prev[secNum] }));
  };

  const handlePrint = () => {
    window.print();
  };

  const sections = report?.sections || [];

  return (
    <div className="space-y-6">
      {/* Controls Header */}
      <div className="p-5 rounded-2xl bg-cardBg border border-shieldBorder shadow-card space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <FileText className="w-5 h-5 text-electricCyan" />
              <h3 className="text-sm font-bold text-primaryText uppercase tracking-wider">
                Investigation Report
              </h3>
            </div>
            <p className="text-xs text-secondaryText mt-0.5">
              Built only from what is recorded for this case. Sections without records say "No data recorded".
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {report && (
              <Button
                variant="primary"
                size="sm"
                onClick={handleDownloadPDF}
                isLoading={isDownloadingPdf}
                className="text-xs font-semibold flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" /> Download PDF
              </Button>
            )}

            <Button
              variant="secondary"
              size="sm"
              onClick={handlePrint}
              disabled={!report}
              className="text-xs font-semibold flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" /> Print Dossier
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={handleGenerateReport}
              isLoading={isGenerating}
              className="text-xs font-semibold flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Standard 13-Sec
            </Button>

            <Button
              variant="primary"
              size="sm"
              onClick={handleGenerate15SectionReport}
              isLoading={isGenerating}
              className="text-xs font-semibold flex items-center gap-1.5"
            >
              <FileText className="w-3.5 h-3.5" /> Create 15-Section Report
            </Button>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-statusRedBg border border-statusRedBorder text-xs text-statusRedText flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {successMsg && (
          <div className="p-3 rounded-lg bg-statusGreenBg border border-statusGreenBorder text-xs text-statusGreenText flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Supervisory Workflow Action Bar */}
        {report && (
          <div className="p-4 rounded-xl bg-secondaryBg/40 border border-shieldBorder flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Badge variant="cyan" className="font-mono">
                {report.version || 'v1.0'}
              </Badge>
              <div className="text-xs">
                <span className="text-secondaryText">Review Status: </span>
                <span className="font-semibold text-primaryText">
                  {report.review_status || report.supervisory_review?.review_status || 'Draft (Pending Submission)'}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {/* Investigator Action: Submit for Review */}
              {!isSupervisor && (
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => setIsSubmitReviewOpen(true)}
                  className="text-xs font-semibold flex items-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" /> Submit for Supervisory Review
                </Button>
              )}

              {/* Supervisor Action: Review Decision */}
              {isSupervisor && (
                <Button
                  size="sm"
                  variant="violet"
                  onClick={() => setIsSupervisorReviewOpen(true)}
                  className="text-xs font-semibold flex items-center gap-1.5"
                >
                  <UserCheck className="w-3.5 h-3.5" /> Supervisor Sign-Off & Review Decision
                </Button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Report Body */}
      {report ? (
        <div className="p-6 rounded-2xl bg-cardBg border border-shieldBorder shadow-card space-y-4 print:border-none print:shadow-none print:p-0">
          {/* Header Banner */}
          <div className="text-center pb-6 border-b border-shieldBorder flex flex-col items-center">
            <BrandLogo size="md" layout="stacked" showTagline={true} className="mb-3" />
            <Badge variant="cyan" className="mb-2">Confidential</Badge>
            <h2 className="text-xl font-brand font-extrabold text-primaryText tracking-tight">
              CYBERCRIME INVESTIGATION & FORENSIC INCIDENT DOSSIER
            </h2>
            <p className="text-xs text-secondaryText font-mono mt-1">
              Case Reference: {caseData?.case_number} • Assigned Investigator: {caseData?.assigned_investigator_name || 'No data recorded'} • Generated: {new Date(report.generated_at).toLocaleString()}
            </p>
          </div>

          {report.notice && (
            <p className="p-3 rounded-lg bg-statusYellowBg border border-statusYellowBorder text-xs text-statusYellowText">{report.notice}</p>
          )}

          {/* Sections List */}
          <div className="space-y-3">
            {sections.map((sec: any) => {
              const isExpanded = !!expandedSections[sec.section_number];

              return (
                <div
                  key={sec.section_number}
                  className="rounded-xl bg-secondaryBg/20 border border-shieldBorder/80 overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => toggleSection(sec.section_number)}
                    className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-secondaryBg/40 transition"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-electricCyan">
                        Section {sec.section_number}.
                      </span>
                      <span className="text-xs font-bold text-primaryText">{sec.title}</span>
                    </div>
                    {isExpanded ? (
                      <ChevronUp className="w-4 h-4 text-secondaryText" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-secondaryText" />
                    )}
                  </button>

                  {isExpanded && (
                    <div className="p-4 pt-1 border-t border-shieldBorder/40 text-xs text-secondaryText leading-relaxed space-y-2">
                      {typeof sec.content === 'string' ? (
                        <p className="whitespace-pre-wrap">{sec.content}</p>
                      ) : (
                        <div className="space-y-2">
                          {Object.entries(sec.content || {}).map(([key, val]: [string, any]) => {
                            if (typeof val === 'object' && val !== null) {
                              return (
                                <div key={key} className="p-2.5 rounded-lg bg-inputBg border border-shieldBorder/40">
                                  <span className="font-semibold text-primaryText text-[11px] uppercase tracking-wider block mb-1">
                                    {key.replace(/_/g, ' ')}:
                                  </span>
                                  <pre className="text-[10px] font-mono whitespace-pre-wrap overflow-x-auto text-secondaryText">
                                    {JSON.stringify(val, null, 2)}
                                  </pre>
                                </div>
                              );
                            }
                            return (
                              <div key={key} className="flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-2">
                                <span className="font-semibold text-primaryText capitalize text-[11px] shrink-0 min-w-36">
                                  {key.replace(/_/g, ' ')}:
                                </span>
                                <span className="text-secondaryText font-mono text-xs">{String(val)}</span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="p-12 text-center text-secondaryText text-xs bg-cardBg border border-shieldBorder rounded-2xl shadow-card">
          <FileText className="w-12 h-12 mx-auto mb-3 opacity-30 text-electricCyan" />
          <h4 className="text-sm font-bold text-primaryText mb-1">No Report Yet</h4>
          <p className="max-w-md mx-auto text-secondaryText mb-4">
            Create a report from the evidence, findings, links and status changes recorded for this case.
          </p>
          <Button
            variant="primary"
            size="sm"
            onClick={handleGenerateReport}
            isLoading={isGenerating}
          >
            Create 13-Section Report
          </Button>
        </div>
      )}

      {/* Submit for Review Modal */}
      {isSubmitReviewOpen && (
        <Modal
          isOpen={isSubmitReviewOpen}
          onClose={() => setIsSubmitReviewOpen(false)}
          title="Submit Investigation Report for Supervisory Review"
        >
          <form onSubmit={handleSubmitForReview} className="space-y-4">
            <p className="text-xs text-secondaryText leading-relaxed">
              This will transition the case to <span className="font-bold text-statusYellowText">Submitted for Supervisory Review</span> and notify the supervisor.
            </p>
            <div>
              <label className="block text-xs font-semibold text-primaryText mb-1">Investigator Briefing / Notes for Supervisor</label>
              <textarea
                value={submitNotes}
                onChange={(e) => setSubmitNotes(e.target.value)}
                placeholder="e.g., Forensic artifacts sealed, SHA-256 verified, primary suspect identified. Requesting formal sign-off for closure."
                rows={4}
                className="w-full px-3 py-2 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText focus:outline-none focus:border-electricCyan resize-none"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-shieldBorder">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setIsSubmitReviewOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                isLoading={isSubmittingReview}
              >
                Submit for Sign-off
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Supervisor Review Modal */}
      {isSupervisorReviewOpen && (
        <Modal
          isOpen={isSupervisorReviewOpen}
          onClose={() => setIsSupervisorReviewOpen(false)}
          title="Supervisory Report Review & Sign-Off"
        >
          <form onSubmit={handleSupervisorReviewDecision} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-primaryText mb-2">Supervisory Determination</label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setSupervisorDecision('approved')}
                  className={`p-3 rounded-xl border text-left transition flex items-center gap-2 ${
                    supervisorDecision === 'approved'
                      ? 'bg-statusGreenBg text-statusGreenText border-statusGreenBorder ring-1 ring-statusGreenBorder'
                      : 'bg-secondaryBg text-secondaryText border-shieldBorder'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4 text-shieldSuccess" />
                  <div>
                    <div className="font-bold text-xs">Approve & Close Case</div>
                    <div className="text-[10px] opacity-75">Full judicial rigor verified</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setSupervisorDecision('returned')}
                  className={`p-3 rounded-xl border text-left transition flex items-center gap-2 ${
                    supervisorDecision === 'returned'
                      ? 'bg-statusYellowBg text-statusYellowText border-statusYellowBorder ring-1 ring-statusYellowBorder'
                      : 'bg-secondaryBg text-secondaryText border-shieldBorder'
                  }`}
                >
                  <RotateCcw className="w-4 h-4 text-statusYellowText" />
                  <div>
                    <div className="font-bold text-xs">Return with Revisions</div>
                    <div className="text-[10px] opacity-75">Further investigation required</div>
                  </div>
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-primaryText mb-1">
                Supervisor Feedback & Endorsement Notes <span className="text-shieldCritical">*</span>
              </label>
              <textarea
                value={supervisorNotes}
                onChange={(e) => setSupervisorNotes(e.target.value)}
                placeholder="e.g., Forensic chain of custody verified. All SHA-256 digests correlate with bank KYC records. Approved for judicial filing."
                rows={4}
                className="w-full px-3 py-2 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText focus:outline-none focus:border-electricCyan resize-none"
                required
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-shieldBorder">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setIsSupervisorReviewOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant={supervisorDecision === 'approved' ? 'primary' : 'violet'}
                size="sm"
                isLoading={isReviewing}
              >
                Confirm Supervisory Determination
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};
