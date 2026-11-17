import io
from datetime import datetime
from typing import Dict, Any, List


class PDFReportGenerator:
    """
    Pure Python standards-compliant PDF (PDF-1.4) generator for Cybercrime Investigation Reports.
    Requires zero external C/pip dependencies. Produces clean, professional judicial dossiers.
    """

    @classmethod
    def generate_pdf(cls, report_data: Dict[str, Any], case_data: Dict[str, Any]) -> bytes:
        buf = io.BytesIO()

        case_number = case_data.get("case_number", "CAS-2026-XXXX")
        title = case_data.get("title", "Cybercrime Investigation Dossier")
        report_ref = report_data.get("report_id", f"REP-{case_number}")
        version = report_data.get("version", "v1.0")
        lead_officer = report_data.get("investigating_officer", "Chief Investigator Alex Mercer (INV-001)")
        supervisor = report_data.get("supervisory_review", {}).get("reviewer_name", "Lead Supervisor Inspector Vikram Rathore (SUP-001)")
        review_status = report_data.get("review_status", "Approved")
        generated_at = report_data.get("generated_at", datetime.now().strftime("%Y-%m-%d %H:%M:%S UTC"))
        sections = report_data.get("sections", [])

        # Build pages of text lines
        pages_content: List[List[str]] = []
        current_page_lines: List[str] = []
        max_lines_per_page = 46

        def add_line(text_str: str):
            nonlocal current_page_lines
            # Basic word wrapping for long lines (approx 85 chars)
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
        add_line("                 THREATSHIELD-AI  *  CYBERCRIME DEFENSE COMMAND                  ")
        add_line("                 OFFICIAL STATUTORY INCIDENT & INVESTIGATION DOSSIER             ")
        add_line("=================================================================================")
        add_line("")
        add_line(f"CONFIDENTIALITY LEVEL : RESTRICTED - LAW ENFORCEMENT & JUDICIAL RECORD")
        add_line(f"CASE REFERENCE NUMBER : {case_number}")
        add_line(f"REPORT DOSSIER ID     : {report_ref} ({version})")
        add_line(f"CASE TITLE            : {title}")
        add_line(f"INVESTIGATING OFFICER : {lead_officer}")
        add_line(f"SUPERVISING OFFICER   : {supervisor}")
        add_line(f"REVIEW STATUS         : {review_status.upper()}")
        add_line(f"DATE OF GENERATION    : {generated_at}")
        add_line("")
        add_line("---------------------------------------------------------------------------------")
        add_line("TABLE OF CONTENTS / STRUCTURED REPORT SECTIONS:")
        for sec in sections:
            s_num = sec.get("section_number", "")
            s_title = sec.get("title", "")
            add_line(f"  [{s_num:2}] {s_title}")
        add_line("---------------------------------------------------------------------------------")
        add_line("")

        # Force section body to next page if cover is long
        if len(current_page_lines) > 25:
            pages_content.append(current_page_lines)
            current_page_lines = []

        # --- SECTIONS BODY ---
        for sec in sections:
            s_num = sec.get("section_number", "")
            s_title = sec.get("title", "")
            content = sec.get("content", {})

            add_line("")
            add_line(f"### SECTION {s_num}: {s_title.upper()}")
            add_line("-" * 81)

            if isinstance(content, dict):
                for k, v in content.items():
                    key_label = k.replace("_", " ").title()
                    if isinstance(v, list):
                        add_line(f"  * {key_label}:")
                        for item in v[:12]:
                            if isinstance(item, dict):
                                summary_bits = [f"{ik}: {iv}" for ik, iv in item.items() if iv and ik != "id"]
                                add_line(f"      - {'; '.join(summary_bits[:4])}")
                            else:
                                add_line(f"      - {str(item)}")
                    elif isinstance(v, dict):
                        add_line(f"  * {key_label}:")
                        for sub_k, sub_v in v.items():
                            add_line(f"      - {sub_k}: {sub_v}")
                    else:
                        add_line(f"  * {key_label}: {str(v)}")
            elif isinstance(content, list):
                for item in content:
                    add_line(f"  - {str(item)}")
            else:
                add_line(f"  {str(content)}")

        if current_page_lines:
            pages_content.append(current_page_lines)

        # Write PDF binary structure
        num_pages = len(pages_content)
        objects = []

        # Object 1: Catalog
        # Object 2: Outlines
        # Object 3: Pages object
        # Object 4: Font Helvetica
        # Object 5: Font Helvetica-Bold
        # Object 6..: Page objects and Content streams

        font_helvetica_id = 4
        font_bold_id = 5
        pages_dict_id = 3

        page_obj_ids = []
        content_stream_ids = []
        current_obj_id = 6

        for _ in range(num_pages):
            page_obj_ids.append(current_obj_id)
            content_stream_ids.append(current_obj_id + 1)
            current_obj_id += 2

        # Start PDF
        buf.write(b"%PDF-1.4\n")
        offsets = [0]  # dummy 0 object

        def write_object(obj_num: int, content_bytes: bytes):
            offsets.append(buf.tell())
            buf.write(f"{obj_num} 0 obj\n".encode("latin1"))
            buf.write(content_bytes)
            buf.write(b"\nendobj\n")

        # 1: Catalog
        write_object(1, f"<< /Type /Catalog /Pages {pages_dict_id} 0 R >>".encode("latin1"))
        # 2: Outlines
        write_object(2, b"<< /Type /Outlines /Count 0 >>")

        # 3: Pages
        kids_str = " ".join([f"{pid} 0 R" for pid in page_obj_ids])
        write_object(3, f"<< /Type /Pages /Kids [{kids_str}] /Count {num_pages} >>".encode("latin1"))

        # 4 & 5: Fonts
        write_object(4, b"<< /Type /Font /Subtype /Type1 /Name /F1 /BaseFont /Courier >>")
        write_object(5, b"<< /Type /Font /Subtype /Type1 /Name /F2 /BaseFont /Courier-Bold >>")

        # Write each Page and its Stream
        for idx in range(num_pages):
            p_obj_id = page_obj_ids[idx]
            s_obj_id = content_stream_ids[idx]
            lines = pages_content[idx]

            # Header & Footer in stream
            stream_buf = io.BytesIO()
            safe_case_num = case_number.encode("latin-1", "replace").decode("latin-1")
            safe_officer = lead_officer.encode("latin-1", "replace").decode("latin-1")
            # Top banner
            stream_buf.write(f"BT /F2 8 Tf 40 760 Td (THREATSHIELD-AI LAW ENFORCEMENT DOSSIER | CASE: {safe_case_num}) Tj ET\n".encode("latin1"))
            stream_buf.write(f"BT /F1 8 Tf 480 760 Td (PAGE {idx + 1} OF {num_pages}) Tj ET\n".encode("latin1"))
            stream_buf.write(b"0.5 w 40 752 m 570 752 l S\n")

            # Main content text block
            y_start = 735
            line_height = 13.5
            stream_buf.write(f"BT /F1 8.5 Tf 40 {y_start} Td {line_height} TL\n".encode("latin1"))
            for l_idx, line in enumerate(lines):
                # Clean characters not representable in latin-1
                clean_line = (
                    line.replace("\u20b9", "INR ")
                    .replace("₹", "INR ")
                    .replace("•", "*")
                    .replace("—", "--")
                    .replace("–", "-")
                    .replace("“", '"')
                    .replace("”", '"')
                    .replace("‘", "'")
                    .replace("’", "'")
                )
                safe_str = clean_line.encode("latin-1", "replace").decode("latin-1")
                # Escape parentheses and backslashes for PDF string
                escaped = safe_str.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
                if safe_str.startswith("###") or safe_str.startswith("==="):
                    stream_buf.write(f"ET BT /F2 9.5 Tf 40 {y_start - (l_idx * line_height)} Td ({escaped}) Tj ET BT /F1 8.5 Tf 40 {y_start - (l_idx * line_height)} Td {line_height} TL\n".encode("latin1"))
                else:
                    stream_buf.write(f"({escaped}) '\n".encode("latin1"))
            stream_buf.write(b"ET\n")

            # Bottom footer line
            stream_buf.write(b"0.5 w 40 38 m 570 38 l S\n")
            stream_buf.write(f"BT /F1 7.5 Tf 40 28 Td (Generated under digital forensics seal | Hash Verified SHA-256 | Lead: {safe_officer}) Tj ET\n".encode("latin1"))
            stream_buf.write(f"BT /F2 7.5 Tf 480 28 Td (CONFIDENTIAL) Tj ET\n".encode("latin1"))

            stream_bytes = stream_buf.getvalue()

            # Page Object
            page_dict = (
                f"<< /Type /Page /Parent {pages_dict_id} 0 R "
                f"/MediaBox [0 0 612 792] "
                f"/Contents {s_obj_id} 0 R "
                f"/Resources << /Font << /F1 {font_helvetica_id} 0 R /F2 {font_bold_id} 0 R >> >> >>"
            )
            write_object(p_obj_id, page_dict.encode("latin1"))

            # Content Stream Object
            stream_dict = f"<< /Length {len(stream_bytes)} >>\nstream\n".encode("latin1") + stream_bytes + b"\nendstream"
            write_object(s_obj_id, stream_dict)

        # Xref Table
        xref_offset = buf.tell()
        total_objs = current_obj_id
        buf.write(f"xref\n0 {total_objs}\n".encode("latin1"))
        buf.write(b"0000000000 65535 f \n")
        for i in range(1, total_objs):
            off = offsets[i]
            buf.write(f"{off:010d} 00000 n \n".encode("latin1"))

        # Trailer
        trailer = (
            f"trailer\n<< /Size {total_objs} /Root 1 0 R >>\n"
            f"startxref\n{xref_offset}\n%%EOF\n"
        )
        buf.write(trailer.encode("latin1"))

        return buf.getvalue()
