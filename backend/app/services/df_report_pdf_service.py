from datetime import datetime
from typing import Any, Dict

from backend.app.services.case_report import NO_DATA
from backend.app.services.pdf_service import PDFReportGenerator


class DigitalForensicsReportPDFGenerator(PDFReportGenerator):
    """The forensic report as a PDF. It prints the records from build_forensic_report and adds no findings of its own."""

    INTEGRITY = {"matched": "MATCHED", "mismatch": "FAILED: hash does not match", "missing": "FAILED: File missing",
                 "unreadable": "FAILED: File could not be read"}
    CUSTODY = {"matched": "hash matched", "failed": "hash check failed", "not_checked": "hash not checked"}

    @classmethod
    def generate_pdf(cls, report: Dict[str, Any]) -> bytes:
        pdf = cls(report["case_number"])
        pdf.set_title(f"Digital forensic examination report {report['case_number']}")
        pdf.add_page()
        pdf._line("Digital forensic examination report", 18, True)
        pdf._line(f"Report {report['report_id']}, generated {cls._when(report['generated_at'])} by {report['generated_by']}", 9, color=cls.SOFT)

        pdf._heading("1. Case details")
        for name, value in report["details"].items():
            pdf._line(f"{name}: {value or NO_DATA}")
        pdf._heading("2. Allegation")
        pdf._line(report["allegation"] or NO_DATA)
        pdf._heading("3. Examination objectives and plan")
        pdf._records(report["objectives"] + report["checklist"])
        pdf._heading("4. Evidence received")
        pdf._received(report["evidence"])
        pdf._heading("5. Evidence integrity")
        pdf._integrity(report)
        pdf._heading("6. Technical examination results")
        pdf._records(report["examinations"])
        pdf._heading("7. Timeline")
        pdf._records(report["timeline"])
        pdf._heading("8. Hypotheses")
        pdf._records(report["hypotheses"])
        pdf._heading("9. Findings")
        pdf._records([{k: v} for k, v in report["findings"].items() if v])
        pdf._heading("10. Chain of custody")
        pdf._custody(report["chain_of_custody"])
        return bytes(pdf.output())

    @staticmethod
    def _when(value: Any) -> str:
        try:
            return f"{datetime.fromisoformat(value):%Y-%m-%d %H:%M} UTC"
        except (TypeError, ValueError):
            return str(value or NO_DATA)

    def _records(self, records: list) -> None:
        if not records:
            self._line(NO_DATA)
        for record in records:
            if isinstance(record, dict):
                record = "; ".join(
                    f"{k.replace('_', ' ')}: {', '.join(map(str, v)) if isinstance(v, list) else v}"
                    for k, v in record.items() if v not in (None, "", [], {}) and k != "id"
                )
            self._line(f"- {record}", 9.5, indent=3)

    def _received(self, evidence: list) -> None:
        if not evidence:
            self._line(NO_DATA)
        for number, item in enumerate(evidence, 1):
            self._line(f"{number}. {item['filename']}{' (demo data)' if item['is_demo'] else ''}", 10, True)
            self._line(f"Evidence ID: {item['id']}", 9, indent=5)
            entropy = f"{item['entropy_score']:.3f} bits per byte" if item["entropy_score"] is not None else NO_DATA
            self._line(f"Type: {item['mime_type'] or NO_DATA}. Size: {item['file_size_bytes'] or 0} bytes. Entropy: {entropy}", 9, indent=5)
            self._line(f"Metadata: {'; '.join(f'{k}: {v}' for k, v in item['metadata'].items()) or NO_DATA}", 9, indent=5)

    def _integrity(self, report: Dict[str, Any]) -> None:
        if not report["evidence"]:
            self._line(NO_DATA)
            return
        result = report["integrity"]
        self._line(f"Each stored file was hashed again at {self._when(result['checked_at'])} and compared with the SHA-256 recorded at intake. "
                   f"{result['matched']} of {result['total']} matched.")
        for number, item in enumerate(report["evidence"], 1):
            check = item["integrity"]
            self._line(f"{number}. {item['filename']}: {self.INTEGRITY[check['status']]}", 10, True)
            self._line(f"Recorded SHA-256: {item['file_hash_sha256']}", 9, indent=5)
            self._line(f"Calculated SHA-256: {check['calculated_hash'] or 'none'}", 9, indent=5)

    def _custody(self, records: list) -> None:
        if not records:
            self._line(NO_DATA)
        for item in records:
            self._line(f"{self._when(item['timestamp'])}: {item['action']}, {item['filename']}", 9.5, True)
            parts = [f"By {item['performed_by_name']}", item["transferee_name"] and f"to {item['transferee_name']}",
                     item["dest_location"] and f"location: {item['dest_location']}", item["reason"] and f"reason: {item['reason']}",
                     self.CUSTODY[item["integrity_check"]]]
            self._line("; ".join(p for p in parts if p), 9, indent=5)
            if item["notes"]:
                self._line(item["notes"], 9, indent=5, color=self.SOFT)
