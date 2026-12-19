"""
Extracts entities from cases, reported messages and evidence files saved before extraction existed.

    python -m backend.scripts.backfill_entities

Safe to run again: whatever already has entities is skipped. Prints counts only, never the values.
"""
import asyncio
from pathlib import Path

from sqlalchemy import select

from backend.app.database import AsyncSessionLocal, Base, engine
from backend.app.models import Case, CaseEntity, CaseFile, EvidenceItem, ScamAnalysis
from backend.app.services.entity_service import store_case_entities, store_file_entities, store_message_entities


async def backfill() -> int:
    async with engine.begin() as connection:
        await connection.run_sync(Base.metadata.create_all)
    async with AsyncSessionLocal() as db:
        done = {tuple(row) for row in await db.execute(select(CaseEntity.source_type, CaseEntity.source_id))}
        before = len((await db.execute(select(CaseEntity.id))).all())
        connection = await db.connection()
        for case in (await db.execute(select(Case))).scalars():
            if ("case", case.id) not in done:
                await connection.run_sync(store_case_entities, case)
        for message in (await db.execute(select(ScamAnalysis))).scalars():
            if ("message", message.id) not in done:
                await connection.run_sync(store_message_entities, message)
        for model, kind in ((CaseFile, "case_file"), (EvidenceItem, "evidence")):
            for item in (await db.execute(select(model))).scalars():
                path = Path(item.file_path)
                if (kind, item.id) not in done and path.is_file():
                    await store_file_entities(db, item.case_id, item.filename, path.read_bytes(), kind, item.id)
        await db.commit()
        return len((await db.execute(select(CaseEntity.id))).all()) - before


async def main() -> None:
    print(f"Added {await backfill()} entities.")
    await engine.dispose()


if __name__ == "__main__":
    asyncio.run(main())
