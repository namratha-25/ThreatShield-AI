"""
The weekly scam digest: what this system saw in the last 7 days, without personal data.

Scans and complaints are reduced to a scam type and red flags from the fixed lists below. Only those
keys are counted, so a name, number, UPI ID or piece of a message can never reach a digest.
"""
import json
import logging
import re
from collections import Counter
from datetime import datetime, timedelta, timezone
from typing import List, Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.app.database import AsyncSessionLocal
from backend.app.models.complaint import CitizenComplaint
from backend.app.models.scam_alert import ScamScanStat
from backend.app.services.demo_complaint import LABEL

logger = logging.getLogger("threatshield.scam_digest")
IST = timezone(timedelta(hours=5, minutes=30))
DAYS = 7

# key: (pattern, English, Telugu, Hindi). The first pattern that matches wins, so specific types come first.
SCAM_TYPES = {
    "arrest": (r"digital arrest|arrest warrant|\bcbi\b|customs officer|డిజిటల్ అరెస్ట్|అరెస్ట్|गिरफ़्तार|गिरफ्तार|अरेस्ट",
               "Fake police or digital arrest call", "నకిలీ పోలీస్ లేదా డిజిటల్ అరెస్ట్ కాల్",
               "नकली पुलिस या डिजिटल अरेस्ट कॉल"),
    "electricity": (r"electricity|power (?:cut|supply|bill)|current bill|విద్యుత్|కరెంట్|కరెంటు|बिजली",
                    "Electricity bill threat", "కరెంట్ బిల్లు బెదిరింపు", "बिजली बिल की धमकी"),
    "job": (r"\bjobs?\b|recruitment|part[- ]?time|work from home|offer letter|ఉద్యోగ|జాబ్|పార్ట్ ?టైమ్|नौकरी|जॉब|पार्ट[- ]?टाइम",
            "Fake job or part-time work", "నకిలీ ఉద్యోగం లేదా పార్ట్‌టైమ్ పని", "नकली नौकरी या पार्ट-टाइम काम"),
    "prize": (r"lottery|lucky draw|\bprize|you(?: have|'ve)? won|\bkbc\b|లాటరీ|బహుమతి|లక్కీ|लॉटरी|इनाम|लकी ड्रॉ",
              "Lottery or prize scam", "లాటరీ లేదా బహుమతి మోసం", "लॉटरी या इनाम की ठगी"),
    "parcel": (r"parcel|courier|customs (?:duty|fee)|delivery fee|పార్సెల్|కొరియర్|पार्सल|कूरियर|कोरियर",
               "Fake parcel or courier message", "నకిలీ పార్సెల్ లేదా కొరియర్ సందేశం", "नकली पार्सल या कूरियर मैसेज"),
    "loan": (r"\bloans?\b|లోన్|రుణ|लोन|कर्ज़|कर्ज", "Loan scam", "లోన్ మోసం", "लोन की ठगी"),
    "identity": (r"identity theft|sim[- ]?swap|సిమ్ స్వాప్|सिम स्वैप", "Identity theft or SIM swap", "గుర్తింపు దొంగతనం లేదా సిమ్ స్వాప్",
                 "पहचान की चोरी या सिम स्वैप"),
    "impersonation": (r"deepfake|voice clon|impersonat|డీప్‌?ఫేక్|डीप ?फ\u093c?ेक", "Deepfake or impersonation", "డీప్‌ఫేక్ లేదా వేరొకరిలా నటించే మోసం",
                      "डीपफेक या किसी और का रूप धरना"),
    "malware": (r"malware|\.apk\b|steganograph|anydesk|teamviewer", "Harmful file or app", "హానికరమైన ఫైల్ లేదా యాప్", "नुकसान पहुँचाने वाली फ़ाइल या ऐप"),
    "bank_kyc": (r"\bkyc\b|account (?:will be |is |has been )?(?:blocked|suspended|frozen)|net ?banking|కేవైసీ|ఖాతా బ్లాక్|केवाईसी|खाता .{0,12}ब्लॉक",
                 "Fake bank or KYC message", "నకిలీ బ్యాంక్ లేదా KYC సందేశం", "नकली बैंक या KYC मैसेज"),
    "upi": (r"\bupi\b|refund|collect request|cashback|qr code|యూపీఐ|రీఫండ్|यूपीआई|रिफंड", "UPI payment or refund scam", "UPI చెల్లింపు లేదా రీఫండ్ మోసం",
            "UPI भुगतान या रिफंड की ठगी"),
    "link": (r"phishing|https?://|www\.", "Phishing message or link", "ఫిషింగ్ సందేశం లేదా లింక్", "नकली मैसेज या लिंक"),
    "other": (r"(?!)", "Other scam", "ఇతర మోసం", "दूसरी ठगी"),
}

RED_FLAGS = {
    "urgent": (r"urgent|immediate|within \d+ (?:minutes?|hours?)|\btonight\b|\btoday\b|వెంటనే|అత్యవసర|ఈ ?రోజే|ఈ రాత్రి|तुरंत|तत्काल|फौरन|आज ही|आज रात",
               "urgent / immediately", "వెంటనే / అత్యవసరం", "तुरंत / तत्काल"),
    "blocked": (r"\bblock(?:ed)?\b|suspen|disconnect|cut off|deactivat|బ్లాక్|కట్ చేయ|నిలిపివేయ|ब्लॉक|काट दी|काट दिया|बंद हो",
                "blocked / disconnected", "బ్లాక్ / కట్ చేస్తాం", "ब्लॉक / काट देंगे"),
    "kyc": (r"\bkyc\b|కేవైసీ|केवाईसी", "KYC", "KYC", "KYC"),
    "otp": (r"\botp\b|one[- ]time password|ఓటీపీ|ओटीपी", "OTP", "OTP", "OTP"),
    "pin": (r"\bupi pin\b|\bpin\b|పిన్|पिन", "UPI PIN", "UPI పిన్", "UPI PIN"),
    "refund": (r"refund|cashback|రీఫండ్|క్యాష్‌?బ్యాక్|रिफंड|कैशबैक", "refund / cashback", "రీఫండ్ / క్యాష్‌బ్యాక్", "रिफंड / कैशबैक"),
    "prize": (r"\bprize|lottery|\bwon\b|బహుమతి|లాటరీ|इनाम|लॉटरी", "prize / lottery", "బహుమతి / లాటరీ", "इनाम / लॉटरी"),
    "deposit": (r"deposit|registration fee|processing fee|verification fee|security fee|డిపాజిట్|ఫీజు|डिपॉज़िट|डिपॉजिट|फ़ीस|फीस",
                "deposit / fee", "డిపాజిట్ / ఫీజు", "जमा राशि / फ़ीस"),
    "job": (r"\bjobs?\b|earn|part[- ]?time|ఉద్యోగ|సంపాదించ|नौकरी|कमाएँ|कमाएं|कमाई", "job / earn money", "ఉద్యోగం / డబ్బు సంపాదించండి", "नौकरी / पैसे कमाएँ"),
    "free": (r"\bfree\b|ఉచిత|मुफ़्त|मुफ्त", "free", "ఉచితం", "मुफ़्त"),
    "link": (r"https?://|www\.|click|లింక్|लिंक", "click this link", "ఈ లింక్ నొక్కండి", "इस लिंक पर क्लिक करें"),
    "arrest": (r"arrest|\bpolice\b|court|అరెస్ట్|పోలీస్|गिरफ़्तार|गिरफ्तार|अरेस्ट|पुलिस", "police / arrest", "పోలీస్ / అరెస్ట్", "पुलिस / गिरफ्तारी"),
}

ACTIONS = {
    "en": ["Never share an OTP, PIN or password. You never need a UPI PIN to receive money.",
           "Do not open links in unexpected messages. Type the official website address yourself.",
           "If you lost money, call 1930 at once or report it at cybercrime.gov.in."],
    "te": ["OTP, పిన్ లేదా పాస్‌వర్డ్ ఎవరికీ చెప్పకండి. డబ్బు అందుకోవడానికి UPI పిన్ అవసరం లేదు.",
           "అనుకోని సందేశాల్లోని లింక్‌లు తెరవకండి. అధికారిక వెబ్‌సైట్ చిరునామాను మీరే టైప్ చేయండి.",
           "డబ్బు పోతే వెంటనే 1930కి కాల్ చేయండి లేదా cybercrime.gov.in లో ఫిర్యాదు చేయండి."],
    "hi": ["OTP, PIN या पासवर्ड किसी को न बताएँ। पैसे पाने के लिए UPI PIN की ज़रूरत नहीं होती।",
           "अचानक आए मैसेज के लिंक न खोलें। आधिकारिक वेबसाइट का पता खुद टाइप करें।",
           "पैसे चले जाएँ तो तुरंत 1930 पर कॉल करें या cybercrime.gov.in पर शिकायत करें।"],
}


def scam_type(text: str, default: str = "other") -> str:
    return next((key for key, entry in SCAM_TYPES.items() if re.search(entry[0], text, re.IGNORECASE)), default)


def red_flags(text: str) -> List[str]:
    return [key for key, entry in RED_FLAGS.items() if re.search(entry[0], text, re.IGNORECASE)]


async def record_scan(kind: str, text: str, verdict: str) -> None:
    """Counts a risky scan. Runs after the answer was sent, and never makes a scan fail."""
    if verdict not in ("dangerous", "suspicious"):
        return
    try:
        stat = ScamScanStat(
            kind=kind,
            scam_type="malware" if kind == "file" else scam_type(text),
            flags_json=json.dumps([] if kind == "file" else red_flags(text)),
        )
        async with AsyncSessionLocal() as db:
            db.add(stat)
            await db.commit()
    except Exception as exc:
        logger.warning("A scan was not counted for the weekly digest: %s", type(exc).__name__)


def _complaint_type(complaint: CitizenComplaint) -> str:
    # The category can be too general ("UPI Payment Fraud", "Phishing"), so the description decides then
    by_category = scam_type(complaint.incident_type or "")
    if by_category in ("upi", "link", "other"):
        by_text = scam_type(complaint.description or "")
        return by_category if by_text in ("other", "link") else by_text
    return by_category


async def build_digest(db: AsyncSession, now: Optional[datetime] = None) -> Optional[dict]:
    """The digest in every language, or None if nothing was reported in the last 7 days."""
    now = now or datetime.now(timezone.utc)
    since = now - timedelta(days=DAYS)
    scans = (await db.execute(select(ScamScanStat).where(
        ScamScanStat.created_at >= since, ScamScanStat.created_at <= now))).scalars().all()
    complaints = [c for c in (await db.execute(select(CitizenComplaint).where(
        CitizenComplaint.created_at >= since, CitizenComplaint.created_at <= now, CitizenComplaint.status != "REJECTED"
    ))).scalars() if not (c.description or "").startswith(LABEL)]
    if not scans and not complaints:
        return None

    types = Counter(s.scam_type for s in scans) + Counter(_complaint_type(c) for c in complaints)
    flags = Counter(key for s in scans for key in json.loads(s.flags_json))
    flags.update(key for c in complaints for key in red_flags(c.description or ""))
    first, last = since.astimezone(IST).strftime("%d-%m-%Y"), now.astimezone(IST).strftime("%d-%m-%Y")

    def top(counts: Counter, names: dict, column: int) -> List[dict]:
        ranked = sorted((item for item in counts.items() if item[0] in names), key=lambda item: (-item[1], item[0]))
        return [{"label": names[key][column], "count": count} for key, count in ranked[:5]]

    return {
        "en": {
            "title": f"Weekly scam digest, {first} to {last}",
            "description": f"In the last {DAYS} days, the Threat Scanner found {len(scans)} risky item{'' if len(scans) == 1 else 's'} "
                           f"and citizens filed {len(complaints)} complaint{'' if len(complaints) == 1 else 's'}. "
                           "These scams were the most common.",
            "types": top(types, SCAM_TYPES, 1), "words": top(flags, RED_FLAGS, 1), "actions": ACTIONS["en"],
        },
        "te": {
            "title": f"ఈ వారం మోసాల సారాంశం, {first} నుండి {last} వరకు",
            "description": f"గత {DAYS} రోజుల్లో థ్రెట్ స్కానర్ గుర్తించిన ప్రమాదకర అంశాలు: {len(scans)}. పౌరులు చేసిన ఫిర్యాదులు: {len(complaints)}. "
                           "ఎక్కువగా కనిపించిన మోసాలు ఇవి.",
            "types": top(types, SCAM_TYPES, 2), "words": top(flags, RED_FLAGS, 2), "actions": ACTIONS["te"],
        },
        "hi": {
            "title": f"इस हफ़्ते की ठगी का सार, {first} से {last} तक",
            "description": f"पिछले {DAYS} दिनों में खतरा स्कैनर ने {len(scans)} खतरनाक चीज़ें पकड़ीं। नागरिकों की शिकायतें: {len(complaints)}। "
                           "सबसे आम ठगी ये थीं।",
            "types": top(types, SCAM_TYPES, 3), "words": top(flags, RED_FLAGS, 3), "actions": ACTIONS["hi"],
        },
    }
