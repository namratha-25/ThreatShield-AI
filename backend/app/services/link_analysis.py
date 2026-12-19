"""
Links cases that share a phone number, UPI ID, link or identical file.

Values are compared exactly as entity_extractor stored them. For links that means no scheme and
no www., so http://www.x.com/pay and https://x.com/pay match, but x.com/pay and x.com/help do not.
"""
from collections import defaultdict
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import distinct, func, literal, select, union_all
from sqlalchemy.ext.asyncio import AsyncSession

from backend.app.models.case import Case
from backend.app.models.case_entity import CaseEntity
from backend.app.models.case_file import CaseFile
from backend.app.models.forensics import EvidenceItem

MAX_ENTITIES = 100      # the ones shared by most cases; "total_shared_entities" counts all
NAMES = {"phone": "Phone number", "upi_id": "UPI ID", "url": "Link", "file_hash": "Identical file"}


async def find_linked_cases(db: AsyncSession, case: Optional[Case] = None) -> dict:
    """What is shared between cases. With a case: only what that case shares with others."""
    seen = union_all(
        select(CaseEntity.entity_type.label("type"), CaseEntity.value.label("value"),
               CaseEntity.case_id.label("case_id"), CaseEntity.source_name.label("source")),
        *(select(literal("file_hash"), model.file_hash_sha256, model.case_id, model.filename) for model in (CaseFile, EvidenceItem)),
    ).subquery()
    cases = func.count(distinct(seen.c.case_id))
    shared = select(seen.c.type, seen.c.value, cases.label("cases")).group_by(seen.c.type, seen.c.value).having(cases > 1)
    if case is not None:
        own = select(seen.c.type, seen.c.value).where(seen.c.case_id == case.id).distinct().subquery()
        shared = shared.join(own, (own.c.type == seen.c.type) & (own.c.value == seen.c.value))
    total = (await db.execute(select(func.count()).select_from(shared.subquery()))).scalar_one()
    top = shared.order_by(cases.desc(), seen.c.type, seen.c.value).limit(MAX_ENTITIES).subquery()

    rows = (await db.execute(
        select(top.c.type, top.c.value, Case.id, Case.case_number, Case.title, Case.severity, seen.c.source)
        .join(seen, (seen.c.type == top.c.type) & (seen.c.value == top.c.value))
        .join(Case, Case.id == seen.c.case_id)
        .order_by(top.c.cases.desc(), top.c.type, top.c.value, Case.case_number, seen.c.source)
    )).all()

    nodes, edges, correlations = {}, {}, {}
    by_case = defaultdict(list)
    for kind, value, case_id, number, title, severity, source in rows:
        entity_id = f"{kind}:{value}"
        nodes.setdefault(case_id, {"id": case_id, "type": "case", "label": number, "title": title, "severity": severity})
        nodes.setdefault(entity_id, {"id": entity_id, "type": kind, "label": value})
        edge = edges.setdefault((entity_id, case_id), {
            "source": entity_id, "target": case_id, "relation": NAMES[kind], "found_in": []})
        if source and source not in edge["found_in"]:
            edge["found_in"].append(source)
        item = correlations.setdefault(entity_id, {"type": kind, "value": value, "linked_cases": []})
        if number not in item["linked_cases"]:
            item["linked_cases"].append(number)
            by_case[case_id].append(value)

    return {
        "case_number": case.case_number if case is not None else None,
        "total_shared_entities": total,
        "graph": {"nodes": list(nodes.values()), "edges": list(edges.values())},
        "correlations": list(correlations.values()),
        "correlated_cases": [
            {"case_number": node["label"], "title": node["title"], "shared_indicators": by_case[node["id"]]}
            for node in nodes.values() if node["type"] == "case" and (case is None or node["id"] != case.id)
        ],
        "generated_at": datetime.now(timezone.utc).isoformat(),
    }
