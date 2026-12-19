"""
Stores the phones, UPI IDs and links found in cases and their evidence.

Cases are created in many places, so their text is read by a database event that covers all of
them. Evidence files are read explicitly by the upload code, because parsing a document is slow
and has to run outside the event loop. Extraction never makes creating a case or an upload fail.
Never log the entities or the text: they are personal data.
"""
import asyncio
import email
import email.policy
import html
import io
import json
import logging
import re
import zipfile
from typing import Any, Iterator, List, Optional

from sqlalchemy import event, insert, select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.app.models.case import Case
from backend.app.models.case_entity import CaseEntity
from backend.app.models.safety import ScamAnalysis
from backend.app.services.entity_extractor import extract_entities

logger = logging.getLogger("threatshield.entities")

MAX_CASE_CHARS = 100_000
MAX_FILE_CHARS = 1_000_000
MAX_XML_BYTES = 10_000_000      # per part of an Office file, against zip bombs
MAX_PDF_PAGES = 200
FILE_TIMEOUT_SECONDS = 20
TEXT_FILES = {"txt", "csv", "tsv", "log", "json", "xml", "md", "vcf"}
TYPES = {"phones": "phone", "upi_ids": "upi_id", "urls": "url"}


def _rows(case_id: str, text: str, source_type: str, source_id: str, source_name: Optional[str]) -> List[dict]:
    return [
        {"case_id": case_id, "entity_type": TYPES[kind], "value": value,
         "source_type": source_type, "source_id": source_id, "source_name": source_name}
        for kind, values in extract_entities(text).items() for value in values
    ]


# --- Case text ---

def _identifiers(value: Any, key: str = "") -> Iterator[str]:
    if isinstance(value, dict):
        for k, v in value.items():
            yield from _identifiers(v, str(k))
    elif isinstance(value, list):
        for v in value:
            yield from _identifiers(v, key)
    elif isinstance(value, (str, int)):
        # The field name tells that an ID is a UPI ID even if its bank handle is not on our list.
        yield f"UPI {value}" if "vpa" in key.lower() or "upi" in key.lower() else str(value)


def _case_text(case: Case) -> str:
    # affected_assets is left out: it describes the victim.
    parts = [case.title, case.description, case.primary_suspect]
    try:
        parts += _identifiers(json.loads(case.suspect_identifiers or "{}"))
    except ValueError:
        pass
    return "\n".join(p for p in parts if p)


def _store_on_insert(connection, case_id: str, text: str, source_type: str, source_id: str, name: str) -> None:
    try:
        rows = _rows(case_id, text[:MAX_CASE_CHARS], source_type, source_id, name)
    except Exception as exc:
        logger.warning("Entity extraction failed for %s %s (%s)", source_type, source_id, type(exc).__name__)
        return
    if rows:
        connection.execute(insert(CaseEntity), rows)


def store_case_entities(connection, case: Case) -> None:
    _store_on_insert(connection, case.id, _case_text(case), "case", case.id, "Case details")


def store_message_entities(connection, analysis: ScamAnalysis) -> None:
    if analysis.case_id:
        _store_on_insert(connection, analysis.case_id, analysis.message_text or "", "message", analysis.id, "Reported message")


@event.listens_for(Case, "after_insert")
def _case_created(mapper, connection, case: Case) -> None:
    store_case_entities(connection, case)


@event.listens_for(ScamAnalysis, "after_insert")
def _message_saved(mapper, connection, analysis: ScamAnalysis) -> None:
    store_message_entities(connection, analysis)


# --- Evidence files ---

def _decode(data: bytes) -> str:
    if data.startswith((b"\xff\xfe", b"\xfe\xff")):
        return data.decode("utf-16", errors="ignore")
    return data.decode("utf-8-sig", errors="ignore")


def _html_text(source: str) -> str:
    source = re.sub(r"<!--.*?-->|<(script|style)\b.*?</\1\s*>", " ", source, flags=re.IGNORECASE | re.DOTALL)
    source = re.sub(r"<a\b[^>]*?\bhref\s*=\s*[\"']?([^\"'\s>]+)[^>]*>", r" \1 ", source, flags=re.IGNORECASE)
    return html.unescape(re.sub(r"<[^>]*>", " ", source))


def _email_text(data: bytes) -> str:
    message = email.message_from_bytes(data, policy=email.policy.default)
    parts = [str(message.get(name, "")) for name in ("From", "Reply-To", "Subject")]
    for part in message.walk():
        if part.get_content_type() in ("text/plain", "text/html"):
            body = (part.get_payload(decode=True) or b"").decode(_charset(part), errors="ignore")
            parts.append(_html_text(body) if part.get_content_type() == "text/html" else body)
    return "\n".join(parts)


def _charset(part) -> str:
    name = part.get_content_charset() or "utf-8"
    try:
        "".encode(name)
        return name
    except LookupError:
        return "utf-8"


def _office_text(data: bytes) -> str:
    """Word and Excel files are zip archives of XML."""
    parts = []
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        for name in archive.namelist():
            links = re.fullmatch(r"(?:word|xl/worksheets)/_rels/[^/]+\.rels", name)
            if not links and not re.fullmatch(
                    r"word/(?:document|comments|footnotes|endnotes|header\d*|footer\d*)\.xml|xl/sharedStrings\.xml|xl/worksheets/[^/]+\.xml", name):
                continue
            with archive.open(name) as fh:
                xml = fh.read(MAX_XML_BYTES).decode("utf-8", errors="ignore")
            if links:
                parts += [html.unescape(t) for t in re.findall(r"Target=\"((?:https?|upi):[^\"]+)\"", xml)]
            else:
                xml = re.sub(r"</w:p>|</si>|</c>|</row>", "\n", xml)
                xml = re.sub(r"<w:(?:tab|br|cr)\b[^>]*>", " ", xml)
                parts.append(html.unescape(re.sub(r"<[^>]*>", "", xml)))
            if sum(map(len, parts)) > MAX_FILE_CHARS:
                break
    return "\n".join(parts)


def _pdf_text(data: bytes) -> str:
    from pypdf import PdfReader
    parts, size = [], 0
    for page in PdfReader(io.BytesIO(data)).pages[:MAX_PDF_PAGES]:
        parts.append(page.extract_text() or "")
        size += len(parts[-1])
        if size > MAX_FILE_CHARS:
            break
    return "\n".join(parts)


def read_text(filename: str, data: bytes) -> Optional[str]:
    """The text of a document, or None for a type without readable text (images, archives, .doc, .xls)."""
    ending = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
    if ending in TEXT_FILES:
        return _decode(data)
    if ending in ("htm", "html"):
        return _html_text(_decode(data))
    if ending == "eml":
        return _email_text(data)
    if ending in ("docx", "xlsx"):
        return _office_text(data)
    if ending == "pdf":
        return _pdf_text(data)
    return None


async def store_file_entities(db: AsyncSession, case_id: str, filename: str, data: bytes, source_type: str, source_id: str) -> None:
    """Adds the entities of an evidence file to the session. The caller commits."""
    def work() -> List[dict]:
        text = read_text(filename, data)
        return _rows(case_id, text[:MAX_FILE_CHARS], source_type, source_id, filename) if text else []

    try:
        rows = await asyncio.wait_for(asyncio.to_thread(work), FILE_TIMEOUT_SECONDS)
    except Exception as exc:    # damaged or hostile documents: the evidence itself is still kept
        logger.warning("No entities read from %s %s (%s)", source_type, source_id, type(exc).__name__)
        return
    db.add_all(CaseEntity(**row) for row in rows)


# --- Reading ---

async def get_case_entities(db: AsyncSession, case: Case) -> dict:
    rows = (await db.execute(
        select(CaseEntity).where(CaseEntity.case_id == case.id).order_by(CaseEntity.created_at, CaseEntity.value)
    )).scalars().all()
    merged: dict = {}
    for row in rows:
        item = merged.setdefault((row.entity_type, row.value), {"type": row.entity_type, "value": row.value, "sources": []})
        item["sources"].append({
            "type": row.source_type, "id": row.source_id, "name": row.source_name,
            "found_at": row.created_at.isoformat() if row.created_at else None,
        })
    return {
        "case_id": case.id, "case_number": case.case_number,
        **{kind: [value for type_, value in merged if type_ == name] for kind, name in TYPES.items()},
        "entities": list(merged.values()), "total": len(merged),
    }
