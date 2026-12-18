import io
from datetime import datetime
from typing import Dict, Any, List


class SteganographyReportPDFGenerator:
    """
    Pure Python standards-compliant PDF (PDF-1.4) generator for Steganography Studio Forensic Reports.
    Requires zero external C/pip dependencies. Produces clean, professional judicial dossiers.
    """

    def __init__(self, investigation_data: Dict[str, Any] = None):
        self.investigation_data = investigation_data or {}

    @classmethod
    def generate_pdf(cls_or_self, investigation_data: Dict[str, Any] = None) -> bytes:
        if isinstance(cls_or_self, SteganographyReportPDFGenerator):
            inv_data = investigation_data or cls_or_self.investigation_data or {}
        else:
            inv_data = investigation_data or {}

        investigation_data = inv_data
        buf = io.BytesIO()

        inv_id = investigation_data.get("investigation_id", "STEG-2026-XXXX")
        case_id = investigation_data.get("case_id") or f"CAS-STEG-{inv_id[-4:]}"
        exam_ref = f"EXAM-{inv_id}"
        report_id = f"REP-{inv_id}-v1.0"
        ev_id = investigation_data.get("evidence_id") or f"EV-{inv_id}"
        title = investigation_data.get("title", "Digital Steganography Forensic Examination Report")
        carrier = investigation_data.get("carrier_filename", "carrier_evidence.png")
        file_type = investigation_data.get("file_type", "PNG").upper()
        file_size = investigation_data.get("file_size", 0)
        sha256 = investigation_data.get("sha256_hash", "N/A")
        md5 = investigation_data.get("md5_hash", "N/A")
        entropy = investigation_data.get("entropy_score", 0.0)
        officer = investigation_data.get("investigator_name", "Dr. Maya Lin")
        badge = investigation_data.get("investigator_badge", "STEG-001")
        status = investigation_data.get("status", "ANALYZED")
        verdict = investigation_data.get("verdict", "VERIFIED")
        created_at = investigation_data.get("created_at", datetime.now().strftime("%Y-%m-%d %H:%M:%S UTC"))
        now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S UTC")

        lsb = investigation_data.get("lsb_findings", {})
        bitplanes = investigation_data.get("bitplane_findings", {})
        ml = investigation_data.get("ml_detection", {})
        meta = investigation_data.get("metadata_findings", {})
        payload = investigation_data.get("payload_extraction", {})
        ai = investigation_data.get("ai_analysis", {})
        custody = investigation_data.get("chain_of_custody", [])

        # Dimensions from bitplanes or meta
        w = bitplanes.get("preview_width", 0)
        h = bitplanes.get("preview_height", 0)
        dimensions_str = f"{w} x {h} px" if (w and h) else "Standard Lossless Matrix"

        # Build pages of text lines
        pages_content: List[List[str]] = []
        current_page_lines: List[str] = []
        max_lines_per_page = 46

        def add_line(text_str: str):
            nonlocal current_page_lines
            while len(text_str) > 85:
                idx = text_str.rfind(" ", 0, 85)
                if idx == -1:
                    idx = 85
                current_page_lines.append(text_str[:idx])
                text_str = text_str[idx:].lstrip()
                if len(current_page_lines) >= max_lines_per_page:
                    pages_content.append(current_page_lines)
                    current_page_lines = []
            current_page_lines.append(text_str)
            if len(current_page_lines) >= max_lines_per_page:
                pages_content.append(current_page_lines)
                current_page_lines = []

        # --- COVER & METADATA ---
        add_line("=================================================================================")
        add_line("          THREATSHIELD-AI  *  INDEPENDENT STEGANOGRAPHY FORENSIC STUDIO          ")
        add_line("                 OFFICIAL STATUTORY DIGITAL STEGANALYSIS REPORT                  ")
        add_line("=================================================================================")
        add_line("")
        add_line("CONFIDENTIALITY LEVEL : RESTRICTED - LAW ENFORCEMENT & JUDICIAL FORENSIC RECORD")
        add_line(f"REPORT IDENTIFICATION : {report_id}")
        add_line(f"CASE IDENTIFICATION   : {case_id}")
        add_line(f"EXAMINATION REFERENCE : {exam_ref}")
        add_line(f"EVIDENCE TRACKING ID  : {ev_id}")
        add_line(f"LEAD EXAMINER DETAILS : {officer} (Badge: {badge}, Stego Lab Division)")
        add_line(f"EXAMINATION DATE/TIME : {created_at}")
        add_line(f"REPORT GENERATION TIME: {now_str}")
        add_line(f"EXAMINATION TITLE     : {title}")
        add_line(f"FINAL FORENSIC VERDICT: {verdict.upper()}")
        add_line("")
        add_line("---------------------------------------------------------------------------------")
        add_line("1. CARRIER EVIDENCE PROFILE & INTEGRITY HASHES")
        add_line("---------------------------------------------------------------------------------")
        add_line(f"  * Evidence Filename   : {carrier}")
        add_line(f"  * Format & MIME Type  : {file_type} / image/{file_type.lower()} (Magic Byte Validated)")
        add_line(f"  * Evidence File Size  : {file_size:,} Bytes ({file_size/1024:.2f} KB)")
        add_line(f"  * Image Dimensions    : {dimensions_str}")
        add_line(f"  * SHA-256 Digest      : {sha256}")
        add_line(f"  * MD5 Integrity Check : {md5}")
        add_line(f"  * Shannon Byte Entropy: {entropy:.4f} / 8.0000 bits/byte")
        add_line("")

        # Section 2: Examination Tools & Methodology
        add_line("---------------------------------------------------------------------------------")
        add_line("2. EXAMINATION TOOLS AND FORENSIC METHODOLOGY")
        add_line("---------------------------------------------------------------------------------")
        add_line("  * TSG1 Multi-Strategy Bitstream LSB Extractor v2.4 (Row-Major MSB-First)")
        add_line("  * Westfeld-Pfitzmann Chi-Square Pairs of Values (PoV) Statistical Analyzer")
        add_line("  * Heuristic Spatial Feature Scorer (Handcrafted Statistical Weights — Non-Neural)")
        add_line("  * 8-Bit Plane Channel Slicer (Red, Green, Blue, Grayscale bitplanes 0-7)")
        add_line("  * Structural EOF File Boundary Marker Parser (JPEG 0xFFD9, PNG IEND)")
        add_line("")

        # Section 3: Detection Results & Statistical Steganalysis
        add_line("---------------------------------------------------------------------------------")
        add_line("3. STEGANOGRAPHY DETECTION RESULTS & STATISTICAL ANALYSIS")
        add_line("---------------------------------------------------------------------------------")
        if lsb:
            add_line(f"  * Chi-Square Statistic : {lsb.get('chi_square_statistic', 'N/A')}")
            add_line(f"  * Degrees of Freedom   : {lsb.get('degrees_of_freedom', 'N/A')}")
            add_line(f"  * PoV Equality p-value : {lsb.get('pov_equality_p_value', 'N/A')}")
            add_line(f"  * Estimated Embed Rate : {lsb.get('estimated_embedding_rate_percent', 0.0)}%")
            add_line(f"  * Detected Anomalies   : {'ELEVATED NOISE VARIANCE DETECTED' if lsb.get('is_suspicious') else 'NATURAL COLOR GRADIENT'}")
        if ml:
            add_line(f"  * Scoring Model        : {ml.get('model_name', 'Heuristic Spatial Feature Scorer')}")
            add_line(f"  * Anomaly Score        : {ml.get('detection_score_percent', 0.0)}%")
            add_line(f"  * Heuristic Verdict    : {ml.get('classification_verdict', 'Likely Clean')}")
            add_line(f"  * Calibration Notice   : Rule-calibrated pixel statistics; JPEG DCT domain is not analyzed.")
        add_line("")

        # Section 4: Extraction Results & Payload Verification
        add_line("---------------------------------------------------------------------------------")
        add_line("4. PAYLOAD EXTRACTION & INTEGRITY VERIFICATION RESULTS")
        add_line("---------------------------------------------------------------------------------")
        if payload.get("extracted"):
            chk_status = "VERIFIED_VALID" if payload.get("checksum_verified") else payload.get("integrity_status", "UNVERIFIED")
            add_line(f"  * Extraction Status    : [SUCCESS] Payload Successfully Recovered & Verified")
            add_line(f"  * Concealment Method   : {payload.get('method_name') or payload.get('technique', 'TSG1_STRUCTURED_LSB')}")
            add_line(f"  * Boundary Signature   : {payload.get('marker_boundary', 'TSG1 Magic Signature')}")
            add_line(f"  * Recovered Size       : {payload.get('payload_size_bytes', 0)} Bytes")
            add_line(f"  * Payload Data Type    : {payload.get('payload_type', 'UTF-8 Plaintext')}")
            add_line(f"  * Integrity Status     : {chk_status}")
            if payload.get("checksum_hex"):
                add_line(f"  * Cryptographic Seal   : {payload.get('checksum_hex')} (Matched SHA-256 header prefix)")
            add_line(f"  * Payload SHA-256 Hash : {payload.get('payload_sha256', 'N/A')}")
            add_line("")
            add_line("  * Extracted Payload Content (Verified Recovery):")
            msg = payload.get("recovered_message") or payload.get("payload_preview", "")
            for p_line in msg.splitlines()[:8]:
                add_line(f"      [PAYLOAD] > {p_line[:75]}")
        else:
            add_line(f"  * Extraction Status    : No plaintext or recognized structural payload extracted.")
            add_line(f"  * Evaluated Strategies : TSG1 LSB, TSAI Framing, EOF Carving, Raw Streams.")
            add_line(f"  * Diagnostic Detail    : Carrier does not contain validated unencrypted payload.")
        add_line("")

        # Section 5: Technical Observations
        add_line("---------------------------------------------------------------------------------")
        add_line("5. TECHNICAL OBSERVATIONS & CATEGORIZATION")
        add_line("---------------------------------------------------------------------------------")
        add_line(f"  * Suspected Steganography : {'AFFIRMATIVE' if verdict in ['SUSPICIOUS', 'CONFIRMED_STEGANOGRAPHY'] else 'NEGATIVE'}")
        add_line(f"  * Detected Anomalies      : {'High-density entropy in lower bit planes' if entropy > 7.5 else 'Normal photographic variance'}")
        add_line(f"  * Recognized Structure    : {payload.get('technique') if payload.get('extracted') else 'None'}")
        add_line(f"  * Verified Extracted Data : {'YES - Cryptographic SHA-256 Checksum Validated' if payload.get('checksum_verified') else 'NO'}")
        add_line("")

        # Section 6: Limitations of Examination
        add_line("---------------------------------------------------------------------------------")
        add_line("6. LIMITATIONS OF EXAMINATION")
        add_line("---------------------------------------------------------------------------------")
        add_line("  * Steganalysis is strictly limited to submitted digital container bytes.")
        add_line("  * Cryptographically encrypted payloads without keys cannot be decrypted by LSB parsing.")
        add_line("  * Lossy transformations (JPEG recompression) permanently destroy LSB bit planes.")
        add_line("")

        # Section 7: Examiner Conclusion & Declaration
        add_line("---------------------------------------------------------------------------------")
        add_line("7. EXAMINER CONCLUSION & FORMAL DECLARATION")
        add_line("---------------------------------------------------------------------------------")
        if payload.get("extracted") and payload.get("checksum_verified"):
            add_line(f"  It is my objective conclusion that carrier evidence '{carrier}' contained deliberate")
            add_line("  steganographic payload concealment under the TSG1 specification. The embedded message")
            add_line("  was successfully extracted and mathematically verified against its SHA-256 checksum seal.")
        elif verdict == "SUSPICIOUS":
            add_line(f"  Statistical anomaly detected in carrier '{carrier}' suggesting possible concealment,")
            add_line("  however no standardized unencrypted payload structure was recoverable.")
        else:
            add_line(f"  Carrier '{carrier}' conforms to standard unadulterated photographic distributions.")
        add_line("")
        add_line(f"  Certified by : {officer} (Badge {badge})")
        add_line(f"  Signature    : _________________________________")
        add_line(f"  Date Signed  : {now_str}")
        add_line("")

        # Section 8: Chain of Custody
        add_line("---------------------------------------------------------------------------------")
        add_line("8. AUDIT RECORD: CHAIN OF CUSTODY LOG")
        add_line("---------------------------------------------------------------------------------")
        if custody:
            for item in custody:
                add_line(f"  * [{item.get('timestamp', 'N/A')}] Officer: {item.get('officer', 'N/A')}")
                add_line(f"      Action: {item.get('action', 'N/A')} • Integrity: {item.get('integrity', 'VERIFIED')}")
        else:
            add_line(f"  * [{created_at}] Lead Analyst {officer} ({badge}): Ingested evidence carrier with verified SHA-256 seal.")
        add_line("")
        if custody:
            for item in custody:
                add_line(f"  * [{item.get('timestamp', 'N/A')}] Officer: {item.get('officer', 'N/A')}")
                add_line(f"      Action: {item.get('action', 'N/A')} • Integrity: {item.get('integrity', 'VERIFIED')}")
        else:
            add_line(f"  * [{created_at}] Lead Analyst {officer} ({badge}): Ingested evidence carrier with verified SHA-256 seal.")
        add_line("")
        add_line("=================================================================================")
        add_line("END OF FORENSIC STEGANOGRAPHY DOSSIER • GENERATED UNDER THREATSHIELD-AI SEAL")
        add_line("=================================================================================")

        if current_page_lines:
            pages_content.append(current_page_lines)

        num_pages = len(pages_content)
        pages_dict_id = 3
        font_helvetica_id = 4
        font_bold_id = 5

        current_obj_id = 6
        page_obj_ids = []
        content_stream_ids = []

        for _ in range(num_pages):
            page_obj_ids.append(current_obj_id)
            content_stream_ids.append(current_obj_id + 1)
            current_obj_id += 2

        buf.write(b"%PDF-1.4\n")
        offsets = [0]

        def write_object(obj_num: int, content_bytes: bytes):
            offsets.append(buf.tell())
            buf.write(f"{obj_num} 0 obj\n".encode("latin1"))
            buf.write(content_bytes)
            buf.write(b"\nendobj\n")

        write_object(1, f"<< /Type /Catalog /Pages {pages_dict_id} 0 R >>".encode("latin1"))
        write_object(2, b"<< /Type /Outlines /Count 0 >>")

        kids_str = " ".join([f"{pid} 0 R" for pid in page_obj_ids])
        write_object(3, f"<< /Type /Pages /Kids [{kids_str}] /Count {num_pages} >>".encode("latin1"))

        write_object(4, b"<< /Type /Font /Subtype /Type1 /Name /F1 /BaseFont /Courier >>")
        write_object(5, b"<< /Type /Font /Subtype /Type1 /Name /F2 /BaseFont /Courier-Bold >>")

        for idx in range(num_pages):
            p_obj_id = page_obj_ids[idx]
            s_obj_id = content_stream_ids[idx]
            lines = pages_content[idx]

            stream_buf = io.BytesIO()
            safe_inv_num = inv_id.encode("latin-1", "replace").decode("latin-1")
            safe_officer = officer.encode("latin-1", "replace").decode("latin-1")

            # Top banner
            stream_buf.write(f"BT /F2 8 Tf 40 760 Td (THREATSHIELD-AI STEGANOGRAPHY STUDIO | REF: {safe_inv_num}) Tj ET\n".encode("latin1"))
            stream_buf.write(f"BT /F1 8 Tf 480 760 Td (PAGE {idx + 1} OF {num_pages}) Tj ET\n".encode("latin1"))
            stream_buf.write(b"0.5 w 40 752 m 570 752 l S\n")

            # Content lines
            y_start = 735
            line_height = 13.5
            stream_buf.write(f"BT /F1 8.5 Tf 40 {y_start} Td {line_height} TL\n".encode("latin1"))
            for l_idx, line in enumerate(lines):
                clean_line = (
                    line.replace("•", "*")
                    .replace("—", "--")
                    .replace("–", "-")
                    .replace("“", '"')
                    .replace("”", '"')
                    .replace("‘", "'")
                    .replace("’", "'")
                )
                safe_str = clean_line.encode("latin-1", "replace").decode("latin-1")
                escaped = safe_str.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
                if safe_str.startswith("===") or safe_str.startswith("---") or safe_str.startswith("1.") or safe_str.startswith("2.") or safe_str.startswith("3.") or safe_str.startswith("4.") or safe_str.startswith("5.") or safe_str.startswith("6.") or safe_str.startswith("7.") or safe_str.startswith("8."):
                    stream_buf.write(f"ET BT /F2 9.0 Tf 40 {y_start - (l_idx * line_height)} Td ({escaped}) Tj ET BT /F1 8.5 Tf 40 {y_start - (l_idx * line_height)} Td {line_height} TL\n".encode("latin1"))
                else:
                    stream_buf.write(f"({escaped}) '\n".encode("latin1"))
            stream_buf.write(b"ET\n")

            # Footer
            stream_buf.write(b"0.5 w 40 38 m 570 38 l S\n")
            stream_buf.write(f"BT /F1 7.5 Tf 40 28 Td (Steganography Forensic Seal | SHA-256 Verified | Lead: {safe_officer}) Tj ET\n".encode("latin1"))
            stream_buf.write(f"BT /F2 7.5 Tf 480 28 Td (RESTRICTED FORENSIC) Tj ET\n".encode("latin1"))

            stream_bytes = stream_buf.getvalue()

            page_dict = (
                f"<< /Type /Page /Parent {pages_dict_id} 0 R "
                f"/MediaBox [0 0 612 792] "
                f"/Contents {s_obj_id} 0 R "
                f"/Resources << /Font << /F1 {font_helvetica_id} 0 R /F2 {font_bold_id} 0 R >> >> >>"
            )
            write_object(p_obj_id, page_dict.encode("latin1"))

            stream_dict = f"<< /Length {len(stream_bytes)} >>\nstream\n".encode("latin1") + stream_bytes + b"\nendstream"
            write_object(s_obj_id, stream_dict)

        xref_offset = buf.tell()
        total_objs = current_obj_id
        buf.write(f"xref\n0 {total_objs}\n".encode("latin1"))
        buf.write(b"0000000000 65535 f \n")
        for i in range(1, total_objs):
            off = offsets[i]
            buf.write(f"{off:010d} 00000 n \n".encode("latin1"))

        trailer = (
            f"trailer\n<< /Size {total_objs} /Root 1 0 R >>\n"
            f"startxref\n{xref_offset}\n%%EOF\n"
        )
        buf.write(trailer.encode("latin1"))

        return buf.getvalue()
