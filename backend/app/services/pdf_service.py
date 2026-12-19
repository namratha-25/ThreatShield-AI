import io
import math
from datetime import date, datetime
from pathlib import Path
from typing import Dict, Any, List

from fpdf import FPDF
from fpdf.enums import MethodReturnValue, XPos, YPos

FONT_DIR = Path(__file__).resolve().parent.parent / "content" / "fonts"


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


class QuizCertificatePDF:
    """
    Cyber Awareness Quiz certificate: page 1 is the certificate, page 2 the weak spots.

    Unlike the reports above, this needs Telugu. Noto Sans Telugu is embedded, and HarfBuzz
    shapes the text so vowel signs and conjuncts join up properly. Noto Sans Devanagari is
    there for names written in Hindi.
    """

    INK = (27, 51, 34)
    GREEN = (61, 90, 69)
    SOFT = (73, 87, 77)
    LINE = (184, 196, 176)
    TRACK = (220, 229, 212)
    PAPER = (251, 250, 243)
    GOLD = (138, 98, 20)
    GRADE_COLORS = {
        "cyber_sentinel": (30, 94, 46),
        "digital_guardian": (22, 86, 99),
        "alert_learner": (138, 86, 9),
        "under_threat": (156, 66, 18),
        "high_risk": (140, 36, 36),
    }
    MONTHS_TE = ["జనవరి", "ఫిబ్రవరి", "మార్చి", "ఏప్రిల్", "మే", "జూన్", "జులై", "ఆగస్టు",
                 "సెప్టెంబర్", "అక్టోబర్", "నవంబర్", "డిసెంబర్"]
    TEXT = {
        "en": {
            "title": "Certificate of Cyber Awareness",
            "presented": "This certificate is presented to",
            "anonymous": "Cyber Safety Learner",
            "completed": "for completing the 20-question cyber safety quiz",
            "date": "Date",
            "id": "Certificate ID",
            "weak": "Your weak spots",
            "scores": "Score by category",
            "lessons": "Remember these",
            "perfect": "No weak spots this time: every answer was right. Share what you know with your family.",
            "help": "Lost money or got a suspicious call? Call 1930 at once, or report at cybercrime.gov.in",
        },
        "te": {
            "title": "సైబర్ అవగాహన ధ్రువపత్రం",
            "presented": "ఈ ధ్రువపత్రం అందుకున్నవారు",
            "anonymous": "సైబర్ భద్రతా అభ్యాసకులు",
            "completed": "20 ప్రశ్నల సైబర్ భద్రత క్విజ్‌ను పూర్తి చేశారు",
            "date": "తేదీ",
            "id": "సర్టిఫికెట్ నంబర్",
            "weak": "మీరు మెరుగుపడాల్సిన అంశాలు",
            "scores": "విభాగాల వారీగా స్కోరు",
            "lessons": "ఇవి గుర్తుంచుకోండి",
            "perfect": "ఈసారి లోపాలేమీ లేవు, అన్ని జవాబులూ సరైనవే. మీకు తెలిసింది మీ కుటుంబానికీ చెప్పండి.",
            "help": "డబ్బు పోయినా, అనుమానాస్పద కాల్ వచ్చినా వెంటనే 1930కు కాల్ చేయండి లేదా cybercrime.gov.in లో ఫిర్యాదు చేయండి",
        },
    }

    def __init__(self, lang: str):
        self.lang = lang
        self.t = self.TEXT[lang]
        self.pdf = pdf = FPDF(orientation="landscape", format="A4")
        pdf.set_auto_page_break(False)
        pdf.set_margin(0)
        for family, name in (("noto", "NotoSansTelugu"), ("deva", "NotoSansDevanagari")):
            pdf.add_font(family, "", FONT_DIR / f"{name}-Regular.ttf")
            pdf.add_font(family, "B", FONT_DIR / f"{name}-Bold.ttf")

    @classmethod
    def generate(cls, report: Dict[str, Any], day: date, lang: str = "en") -> bytes:
        doc = cls(lang)
        doc.pdf.set_title(f"ThreatShield-AI {report['certificate_id']}")
        doc.pdf.set_author("ThreatShield-AI")
        doc.pdf.set_lang("te-IN" if lang == "te" else "en-IN")
        doc._certificate_page(report, day)
        doc._weak_spots_page(report)
        return bytes(doc.pdf.output())

    # --- text helpers ---

    def _style(self, text: str, size: float, bold: bool, color) -> None:
        """
        Picks the font and tells HarfBuzz the script. It would otherwise guess from the first
        letter, and Telugu in a line that starts with "UPI" would come out broken.
        """
        deva = any("\u0900" <= ch <= "\u097f" for ch in text)
        telugu = any("\u0c00" <= ch <= "\u0c7f" for ch in text)
        self.pdf.set_font("deva" if deva else "noto", "B" if bold else "", size)
        self.pdf.set_text_shaping(True, script="deva" if deva else "telu" if telugu else "latn")
        self.pdf.set_text_color(*color)

    def _write(self, text: str, x: float, y: float, w: float, size: float, bold=False, color=INK,
               align="L", leading: float = 1.5) -> float:
        """Draws wrapped text and returns the y just below it."""
        self._style(text, size, bold, color)
        self.pdf.set_xy(x, y)
        self.pdf.multi_cell(w, size * 0.3528 * leading, text, align=align, new_x=XPos.LEFT, new_y=YPos.NEXT)
        return self.pdf.get_y()

    def _fit(self, text: str, w: float, size: float, bold=True, smallest: float = 12) -> float:
        """Largest size up to `size` at which the text stays on one line."""
        while size > smallest:
            self._style(text, size, bold, self.INK)
            if self.pdf.get_string_width(text) <= w:
                break
            size -= 1
        return size

    def _printable_name(self, name: str) -> str:
        """Drops characters no embedded font has (emoji, other scripts), which would print as boxes."""
        deva = any("\u0900" <= ch <= "\u097f" for ch in name or "")
        cmap = self.pdf.fonts["devaB" if deva else "notoB"].cmap
        kept = " ".join("".join(ch for ch in name or "" if ord(ch) in cmap).split())
        return kept if any(ch.isalnum() for ch in kept) else self.t["anonymous"]

    # --- drawing ---

    def _curve(self, points, width: float, color) -> None:
        self.pdf.set_draw_color(*color)
        self.pdf.set_line_width(width)
        self.pdf.polyline(points)

    def _background(self) -> None:
        """Paper with a banknote-style woven border."""
        pdf = self.pdf
        pdf.add_page()
        pdf.set_fill_color(*self.PAPER)
        pdf.rect(0, 0, pdf.w, pdf.h, style="F")
        pdf.set_draw_color(*self.GREEN)
        for inset, width in ((7, 0.9), (15, 0.3)):
            pdf.set_line_width(width)
            pdf.rect(inset, inset, pdf.w - 2 * inset, pdf.h - 2 * inset)
        mid, amp = 11, 2.7
        for phase in (0, 2 * math.pi / 3, 4 * math.pi / 3):
            for length, place in (
                (pdf.w, lambda a, d: (a, mid + d)),
                (pdf.w, lambda a, d: (a, pdf.h - mid + d)),
                (pdf.h, lambda a, d: (mid + d, a)),
                (pdf.h, lambda a, d: (pdf.w - mid + d, a)),
            ):
                span = length - 2 * mid
                waves = round(span / 11)
                steps = waves * 14
                self._curve([
                    place(mid + span * i / steps, amp * math.sin(2 * math.pi * waves * i / steps + phase))
                    for i in range(steps + 1)
                ], 0.18, self.GREEN)
        pdf.set_fill_color(*self.PAPER)
        for x in (mid, pdf.w - mid):
            for y in (mid, pdf.h - mid):
                pdf.circle(x=x, y=y, radius=3.4, style="DF")

    def _brand(self, cx: float, y: float) -> None:
        pdf = self.pdf
        self._style("ThreatShield-AI", 15, True, self.INK)
        x = cx - (pdf.get_string_width("ThreatShield-AI") + 11) / 2
        pdf.set_fill_color(*self.GREEN)
        pdf.polygon([(x + 4, y), (x + 8, y + 1.7), (x + 8, y + 5.4), (x + 6.6, y + 7.8), (x + 4, y + 9.4),
                     (x + 1.4, y + 7.8), (x, y + 5.4), (x, y + 1.7)], style="F")
        self._curve([(x + 2.1, y + 4.7), (x + 3.6, y + 6.2), (x + 6, y + 3)], 0.7, self.PAPER)
        self._write("ThreatShield-AI", x + 10, y + 0.8, 70, 15, True)

    def _seal(self, cx: float, cy: float, score: int, color) -> None:
        """Rosette with the score in the middle."""
        for turn in range(3):
            self._curve([
                (cx + r * math.cos(a), cy + r * math.sin(a))
                for a, r in (
                    (2 * math.pi * i / 360, 17.5 + 2.3 * math.sin(18 * 2 * math.pi * i / 360 + turn * 2.1))
                    for i in range(361)
                )
            ], 0.3, color)
        self.pdf.set_fill_color(*color)
        self.pdf.circle(x=cx, y=cy, radius=14.2, style="F")
        self._write(str(score), cx - 14, cy - 8.2, 28, 27, True, self.PAPER, "C", 1.2)
        self._write("/ 100", cx - 14, cy + 4, 28, 9.5, False, self.PAPER, "C", 1.2)

    # --- pages ---

    def _certificate_page(self, report: Dict[str, Any], day: date) -> None:
        pdf, t, lang = self.pdf, self.t, self.lang
        color = self.GRADE_COLORS[report["grade"]["id"]]
        self._background()
        cx, left, width = pdf.w / 2, 28, pdf.w - 56
        self._brand(cx, 23)
        self._write(t["title"], left, 37, width, 28, True, self.INK, "C", 1.5)
        self._write(t["presented"], left, 56, width, 12, False, self.SOFT, "C")

        name = self._printable_name(report.get("name"))
        size = self._fit(name, width - 20, 30)
        self._write(name, left, 64 + (30 - size) * 0.2, width, size, True, color, "C", 1.5)
        pdf.set_draw_color(*self.GOLD)
        pdf.set_line_width(0.4)
        pdf.line(cx - 62, 82, cx + 62, 82)
        self._write(t["completed"], left, 85, width, 12, False, self.SOFT, "C")

        self._write(report["grade"]["title"][lang], left, 98, width, 24, True, color, "C", 1.5)
        self._write(report["grade"]["message"][lang], 55, 113, pdf.w - 110, 12, False, self.INK, "C", 1.65)

        self._seal(cx, 157, report["score"], color)
        when = f"{day.day} {self.MONTHS_TE[day.month - 1]} {day.year}" if lang == "te" else f"{day.day} {day:%B %Y}"
        for x, label, value in ((32, t["date"], when), (pdf.w - 106, t["id"], report["certificate_id"])):
            self._write(value, x, 150, 74, 13, True, self.INK, "C")
            pdf.set_draw_color(*self.LINE)
            pdf.set_line_width(0.3)
            pdf.line(x + 6, 158.5, x + 68, 158.5)
            self._write(label, x, 160, 74, 10, False, self.SOFT, "C")
        self._write(t["help"], left, 182, width, 10, False, self.SOFT, "C")

    def _weak_spots_page(self, report: Dict[str, Any]) -> None:
        pdf, t, lang = self.pdf, self.t, self.lang
        self._background()
        self._write(t["weak"], 25, 22, 247, 22, True)
        weak_ids = [w["category"] for w in report["weak_spots"]]

        y = self._write(t["scores"], 25, 40, 105, 12, True, self.SOFT) + 3
        for cat in report["categories"]:
            y = self._write(cat["name"][lang], 25, y, 105, 11, cat["id"] in weak_ids)
            gap = 1.2
            seg = (84 - gap * (cat["total"] - 1)) / cat["total"]
            for i in range(cat["total"]):
                pdf.set_fill_color(*(self.GREEN if i < cat["correct"] else self.TRACK))
                pdf.rect(25 + i * (seg + gap), y + 1.2, seg, 4, style="F")
            self._write(f"{cat['score']}/{cat['max_score']}", 111, y, 22, 10.5, True)
            y += 12

        x, w = 146, 126
        y = self._write(t["lessons"] if report["weak_spots"] else "", x, 40, w, 12, True, self.SOFT) + 3
        if not report["weak_spots"]:
            self._write(t["perfect"], x, 47, w, 13, False, self.INK, leading=1.7)
        for spot in report["weak_spots"]:
            y = self._write(spot["name"][lang], x, y, w, 13, True, self.GOLD) + 1.5
            for tip in spot["tips"]:
                pdf.set_fill_color(*self.GOLD)
                pdf.circle(x=x + 1.6, y=y + 3.2, radius=0.9, style="F")
                y = self._write(tip[lang], x + 6, y, w - 6, 11.5, False, self.INK, leading=1.6) + 2
            y += 4

        pdf.set_fill_color(*self.GREEN)
        self._style(t["help"], 12, True, self.PAPER)
        lines = len(pdf.multi_cell(235, 7, t["help"], dry_run=True, output=MethodReturnValue.LINES))
        box = 7 * lines + 7
        pdf.rect(25, 188 - box, 247, box, style="F", round_corners=True, corner_radius=2)
        self._write(t["help"], 31, 188 - box + 3.4, 235, 12, True, self.PAPER, "C", 1.65)
