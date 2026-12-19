import math
import unicodedata
from datetime import date
from pathlib import Path
from typing import Dict, Any, List

from fpdf import FPDF
from fpdf.enums import MethodReturnValue, XPos, YPos

from backend.app.services.case_report import NO_DATA

FONT_DIR = Path(__file__).resolve().parent.parent / "content" / "fonts"


class PDFReportGenerator(FPDF):
    """
    Case report: first the records of the case (details, evidence with hashes, extracted
    entities, links to other cases), then the sections of the generated report.

    Case text can be Telugu or Hindi, so it uses the same embedded fonts as the certificate below.
    """

    INK = (27, 51, 34)
    SOFT = (73, 87, 77)
    LINE = (184, 196, 176)
    MAX_PER_TYPE = 300      # a bank statement can contain thousands of UPI IDs
    MAX_ITEMS = 12
    ENTITY_NAMES = {"phone": "Phone numbers", "upi_id": "UPI IDs", "url": "Links", "file_hash": "Identical files (SHA-256)"}

    def __init__(self, case_number: str):
        super().__init__(format="A4")
        self.case_number = case_number
        for family, name in (("noto", "NotoSansTelugu"), ("deva", "NotoSansDevanagari")):
            self.add_font(family, "", FONT_DIR / f"{name}-Regular.ttf")
            self.add_font(family, "B", FONT_DIR / f"{name}-Bold.ttf")
        self.set_margins(18, 22, 18)
        self.set_auto_page_break(True, 18)
        self.set_title(f"ThreatShield-AI case report {case_number}")
        self.set_lang("en-IN")

    @classmethod
    def generate_pdf(cls, report: Dict[str, Any], records: Dict[str, Any]) -> bytes:
        pdf = cls(records["details"]["Case number"])
        pdf.add_page()
        pdf._line("ThreatShield-AI case report", 18, True)
        pdf._line(f"Report {report.get('report_id', '')} {report.get('version', '')} | Status: {report.get('review_status') or 'Draft'}", 9, color=cls.SOFT)
        pdf._line(f"Sections A to D show the case records as of {records['exported_at']}.", 9, color=cls.SOFT)
        pdf._details(records["details"])
        pdf._evidence(records["evidence"])
        pdf._entities(records["entities"])
        pdf._links(records["links"])
        pdf._narrative(report)
        return bytes(pdf.output())

    # --- text helpers ---

    def header(self) -> None:
        self.set_y(10)
        self._line(f"{self.case_number} | Confidential", 8, color=self.SOFT)
        self.set_draw_color(*self.LINE)
        self.line(self.l_margin, 17, self.w - self.r_margin, 17)
        self.set_y(self.t_margin)

    def footer(self) -> None:
        self.set_y(-13)
        self._line(f"Page {self.page_no()}", 8, color=self.SOFT)

    def _line(self, text: Any, size: float = 10, bold: bool = False, indent: float = 0, color=INK) -> None:
        text = str(text).replace("\r\n", "\n").replace("\t", " ")
        deva = any("\u0900" <= ch <= "\u097f" for ch in text) and not any("\u0c00" <= ch <= "\u0c7f" for ch in text)
        self.set_font("deva" if deva else "noto", "B" if bold else "", size)
        known = self.current_font.cmap
        # Invisible characters are dropped, and those no font has (emoji) are shown as "?"
        text = "".join(ch if ch == "\n" or ord(ch) in known else "" if unicodedata.category(ch)[0] == "C" else "?" for ch in text)
        if text.isascii():
            self.set_text_shaping(False)
        else:
            self.set_text_shaping(True, script="deva" if deva else "telu" if any("\u0c00" <= ch <= "\u0c7f" for ch in text) else "latn")
        self.set_text_color(*color)
        self.set_x(self.l_margin + indent)
        self.multi_cell(0, size * 0.3528 * 1.5, text or " ", align="L", new_x=XPos.LMARGIN, new_y=YPos.NEXT)

    def _heading(self, text: str) -> None:
        if self.get_y() > self.h - 50:
            self.add_page()
        self.ln(4)
        self._line(text, 13, True)
        self.ln(1)

    # --- case records ---

    def _details(self, details: Dict[str, Any]) -> None:
        self._heading("A. Case details")
        for name, value in details.items():
            self._line(f"{name}: {value or NO_DATA}")

    def _evidence(self, evidence: List[dict]) -> None:
        self._heading("B. Evidence and SHA-256 hashes")
        if not evidence:
            self._line(f"{NO_DATA}. No evidence has been added to this case.")
        for number, item in enumerate(evidence, 1):
            self._line(f"{number}. {item['name']}", 10, True)
            self._line(f"SHA-256: {item['sha256']}", 9, indent=5)
            self._line(f"{item['kind'] or 'Other'}, {item['size'] or 0} bytes, added {item['added']} by {item['added_by'] or 'unknown'}{' (demo data)' if item.get('demo') else ''}", 9, indent=5, color=self.SOFT)
        if evidence:
            self._line("The hashes were calculated when each file was added.", 9, color=self.SOFT)

    def _entities(self, entities: List[dict]) -> None:
        self._heading("C. Extracted entities")
        if not entities:
            self._line(f"{NO_DATA}. No phone numbers, UPI IDs or links were found in the case text or its readable files.")
            return
        for kind in ("phone", "upi_id", "url"):
            found = [e for e in entities if e["type"] == kind]
            if found:
                self._line(f"{self.ENTITY_NAMES[kind]} ({len(found)})", 10, True)
            for entity in found[:self.MAX_PER_TYPE]:
                sources = ", ".join(dict.fromkeys(s["name"] or s["type"] for s in entity["sources"]))
                self._line(f"{entity['value']} (found in: {sources})", 9.5, indent=5)
            if len(found) > self.MAX_PER_TYPE:
                self._line(f"... and {len(found) - self.MAX_PER_TYPE} more, listed in the application", 9.5, indent=5)
        self._line("Found automatically. They can belong to the victim or to other people who are not suspects.", 9, color=self.SOFT)

    def _links(self, links: Dict[str, Any]) -> None:
        self._heading("D. Cross-case links")
        if not links["correlations"]:
            self._line(f"{NO_DATA}. Nothing in this case appears in another case.")
            return
        titles = {c["case_number"]: c["title"] for c in links["correlated_cases"]}
        for kind, name in self.ENTITY_NAMES.items():
            shared = [c for c in links["correlations"] if c["type"] == kind]
            if shared:
                self._line(name, 10, True)
            for item in shared:
                self._line(item["value"], 9.5, indent=5)
                for number in item["linked_cases"]:
                    if number in titles:
                        self._line(f"also in {number}: {titles[number]}", 9, indent=10, color=self.SOFT)
        hidden = links["total_shared_entities"] - len(links["correlations"])
        if hidden > 0:
            self._line(f"... and {hidden} more shared items, listed in the application", 9.5)
        self._line("A shared item is a lead, not proof that the same person is behind both cases.", 9, color=self.SOFT)

    # --- generated report ---

    def _narrative(self, report: Dict[str, Any]) -> None:
        self.add_page()
        self._line("Report sections", 16, True)
        if report.get("notice"):
            self._line(report["notice"])
        if report.get("custom_notes"):
            self._line(f"Investigator's notes: {report['custom_notes']}")
        for section in report.get("sections", []):
            self._heading(str(section.get("title", "")))
            content = section.get("content", {})
            for key, value in content.items() if isinstance(content, dict) else [("", content)]:
                label = key.replace("_", " ").capitalize()
                if value in (None, "", [], {}):
                    value = NO_DATA
                if not isinstance(value, (dict, list)):
                    self._line(f"{label}: {value}" if label else value, 9.5)
                    continue
                self._line(label, 9.5, True)
                entries = [f"{k}: {v}" for k, v in value.items()] if isinstance(value, dict) else value
                for entry in entries[:self.MAX_ITEMS]:
                    if isinstance(entry, dict):
                        entry = "; ".join(f"{k.replace('_', ' ')}: {v}" for k, v in entry.items() if v)
                    self._line(f"- {entry}", 9, indent=5)
                if len(entries) > self.MAX_ITEMS:
                    self._line(f"... and {len(entries) - self.MAX_ITEMS} more", 9, indent=5)


class QuizCertificatePDF:
    """
    Cyber Awareness Quiz certificate: page 1 is the certificate, page 2 the weak spots.

    Noto Sans Telugu is embedded, and HarfBuzz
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
    MONTHS_HI = ["जनवरी", "फ़रवरी", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अगस्त",
                 "सितंबर", "अक्टूबर", "नवंबर", "दिसंबर"]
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
        "hi": {
            "title": "साइबर जागरूकता प्रमाणपत्र",
            "presented": "यह प्रमाणपत्र दिया जाता है",
            "anonymous": "साइबर सुरक्षा सीखने वाले",
            "completed": "को 20 सवालों का साइबर सुरक्षा क्विज़ पूरा करने पर",
            "date": "तारीख",
            "id": "प्रमाणपत्र नंबर",
            "weak": "जिन बातों पर ध्यान देना है",
            "scores": "हर विषय का स्कोर",
            "lessons": "ये याद रखें",
            "perfect": "इस बार कोई कमी नहीं: सारे जवाब सही थे। जो सीखा है, अपने परिवार को भी बताएँ।",
            "help": "पैसे गए या कोई संदिग्ध कॉल आई? तुरंत 1930 पर कॉल करें या cybercrime.gov.in पर शिकायत करें",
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
        doc.pdf.set_lang(f"{lang}-IN")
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
        months = {"te": self.MONTHS_TE, "hi": self.MONTHS_HI}.get(lang)
        when = f"{day.day} {months[day.month - 1]} {day.year}" if months else f"{day.day} {day:%B %Y}"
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
