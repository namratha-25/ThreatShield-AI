import React, { useState, useEffect } from 'react';
import { Rich } from '../ui/Rich';
import { useTranslation } from 'react-i18next';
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
import { useLabel, dateLocale, currentLang } from '../../i18n';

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
  const label = useLabel();
  const { t } = useTranslation();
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
        headers: { ...(token ? { 'Accept-Language': currentLang(), Authorization: `Bearer ${token}` } : {}) }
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
          ...(token ? { 'Accept-Language': currentLang(), Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({})
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: t('creport.reportSynthesisFailed') }));
        throw new Error(errorText(err.detail, t('creport.failedToSynthesizeInvestigationReport')));
      }

      const generated = await res.json();
      setReport(generated);
      setSuccessMsg(t('creport.report13Created'));
      // Refresh case data
      const refreshRes = await fetch(`/api/cases/${caseId}`, {
        headers: { ...(token ? { 'Accept-Language': currentLang(), Authorization: `Bearer ${token}` } : {}) }
      });
      if (refreshRes.ok && onCaseUpdated) {
        const cdata = await refreshRes.json();
        onCaseUpdated(cdata);
      }
    } catch (err: any) {
      setError(err.message || t('creport.errorGeneratingReport'));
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
          ...(token ? { 'Accept-Language': currentLang(), Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({})
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: t('creport.reportSynthesisFailed') }));
        throw new Error(errorText(err.detail, t('creport.failedToSynthesize15SectionJudicial')));
      }

      const generated = await res.json();
      setReport(generated);
      setSuccessMsg(t('creport.report15Created'));
      // Refresh case data
      const refreshRes = await fetch(`/api/cases/${caseId}`, {
        headers: { ...(token ? { 'Accept-Language': currentLang(), Authorization: `Bearer ${token}` } : {}) }
      });
      if (refreshRes.ok && onCaseUpdated) {
        const cdata = await refreshRes.json();
        onCaseUpdated(cdata);
      }
    } catch (err: any) {
      setError(err.message || t('creport.errorGeneratingReport'));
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
        headers: { ...(token ? { 'Accept-Language': currentLang(), Authorization: `Bearer ${token}` } : {}) }
      });
      if (!res.ok) {
        throw new Error(t('creport.failedToDownloadPdfReport'));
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
      setError(e.message || t('creport.pdfDownloadFailed'));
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
          ...(token ? { 'Accept-Language': currentLang(), Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          report_id: report.report_id,
          notes: submitNotes.trim() || undefined
        })
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: t('creport.failedToSubmitReportForReview') }));
        throw new Error(errorText(err.detail, t('creport.failedToSubmitReport')));
      }

      setIsSubmitReviewOpen(false);
      setSubmitNotes('');
      setSuccessMsg(t('creport.reportSubmittedForSupervisoryReview'));

      // Refresh case
      const refreshRes = await fetch(`/api/cases/${caseId}`, {
        headers: { ...(token ? { 'Accept-Language': currentLang(), Authorization: `Bearer ${token}` } : {}) }
      });
      if (refreshRes.ok && onCaseUpdated) {
        const cdata = await refreshRes.json();
        onCaseUpdated(cdata);
      }
    } catch (err: any) {
      setError(err.message || t('creport.submissionFailed'));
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
          ...(token ? { 'Accept-Language': currentLang(), Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          decision: supervisorDecision,
          supervisor_notes: supervisorNotes.trim()
        })
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: t('creport.reviewDecisionFailed') }));
        throw new Error(errorText(err.detail, t('creport.reviewFailed')));
      }

      const result = await res.json();
      setIsSupervisorReviewOpen(false);
      setSupervisorNotes('');
      setSuccessMsg(
        supervisorDecision === 'approved'
          ? t('creport.investigationReportApprovedCaseMarkedAs')
          : t('creport.reportReturnedToAssignedInvestigatorWith')
      );

      if (result.case && onCaseUpdated) {
        onCaseUpdated(result.case);
      }
    } catch (err: any) {
      setError(err.message || t('creport.errorProcessingReviewDecision'));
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
                {t('creport.investigationReport')}
              </h3>
            </div>
            <p className="text-xs text-secondaryText mt-0.5">
              {t('creport.builtOnlyFromWhatIsRecorded')}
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
                <Download className="w-3.5 h-3.5" />{' '}{t('common.downloadPdf')}
              </Button>
            )}

            <Button
              variant="secondary"
              size="sm"
              onClick={handlePrint}
              disabled={!report}
              className="text-xs font-semibold flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" />{' '}{t('creport.printDossier')}
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={handleGenerateReport}
              isLoading={isGenerating}
              className="text-xs font-semibold flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />{' '}{t('creport.standard13Sec')}
            </Button>

            <Button
              variant="primary"
              size="sm"
              onClick={handleGenerate15SectionReport}
              isLoading={isGenerating}
              className="text-xs font-semibold flex items-center gap-1.5"
            >
              <FileText className="w-3.5 h-3.5" />{' '}{t('creport.create15SectionReport')}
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
                <span className="text-secondaryText">{t('creport.reviewStatus')}{' '}</span>
                <span className="font-semibold text-primaryText">
                  {label(report.review_status) || label(report.supervisory_review?.review_status) || t('creport.draftPendingSubmission')}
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
                  <Send className="w-3.5 h-3.5" />{' '}{t('creport.submitForSupervisoryReview')}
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
                  <UserCheck className="w-3.5 h-3.5" />{' '}{t('creport.supervisorSignOffReviewDecision')}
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
            <Badge variant="cyan" className="mb-2">{t('creport.confidential')}</Badge>
            <h2 className="text-xl font-brand font-extrabold text-primaryText tracking-tight">
              {t('creport.cybercrimeInvestigationForensicIncidentDossier')}
            </h2>
            <p className="text-xs text-secondaryText font-mono mt-1">
              {t('creport.caseReferenceLine', { number: caseData?.case_number, investigator: caseData?.assigned_investigator_name || t('common.noDataRecorded'), date: new Date(report.generated_at).toLocaleString(dateLocale()) })}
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
                        {t('creport.section', { section_number: sec.section_number })}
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
                                    {label(key)}:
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
                                  {label(key)}:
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
          <h4 className="text-sm font-bold text-primaryText mb-1">{t('creport.noReportYet')}</h4>
          <p className="max-w-md mx-auto text-secondaryText mb-4">
            {t('creport.createAReportFromTheEvidence')}
          </p>
          <Button
            variant="primary"
            size="sm"
            onClick={handleGenerateReport}
            isLoading={isGenerating}
          >
            {t('creport.create13SectionReport')}
          </Button>
        </div>
      )}

      {/* Submit for Review Modal */}
      {isSubmitReviewOpen && (
        <Modal
          isOpen={isSubmitReviewOpen}
          onClose={() => setIsSubmitReviewOpen(false)}
          title={t('creport.submitInvestigationReportForSupervisoryReview')}
        >
          <form onSubmit={handleSubmitForReview} className="space-y-4">
            <p className="text-xs text-secondaryText leading-relaxed">
              <Rich text={t('creport.thisWillSubmitTheCase')} />
            </p>
            <div>
              <label className="block text-xs font-semibold text-primaryText mb-1">{t('creport.investigatorBriefingNotesForSupervisor')}</label>
              <textarea
                value={submitNotes}
                onChange={(e) => setSubmitNotes(e.target.value)}
                placeholder={t('creport.eGForensicArtifactsSealedSha')}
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
                {t('common.cancel')}
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                isLoading={isSubmittingReview}
              >
                {t('creport.submitForSignOff')}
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
          title={t('creport.supervisoryReportReviewSignOff')}
        >
          <form onSubmit={handleSupervisorReviewDecision} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-primaryText mb-2">{t('creport.supervisoryDetermination')}</label>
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
                    <div className="font-bold text-xs">{t('creport.approveCloseCase')}</div>
                    <div className="text-[10px] opacity-75">{t('creport.fullJudicialRigorVerified')}</div>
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
                    <div className="font-bold text-xs">{t('creport.returnWithRevisions')}</div>
                    <div className="text-[10px] opacity-75">{t('creport.furtherInvestigationRequired')}</div>
                  </div>
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-primaryText mb-1">
                {t('creport.supervisorFeedbackEndorsementNotes')}{' '}<span className="text-shieldCritical">*</span>
              </label>
              <textarea
                value={supervisorNotes}
                onChange={(e) => setSupervisorNotes(e.target.value)}
                placeholder={t('creport.eGForensicChainOfCustody')}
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
                {t('common.cancel')}
              </Button>
              <Button
                type="submit"
                variant={supervisorDecision === 'approved' ? 'primary' : 'violet'}
                size="sm"
                isLoading={isReviewing}
              >
                {t('creport.confirmSupervisoryDetermination')}
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};
