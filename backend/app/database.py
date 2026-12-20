import os
import uuid
from pathlib import Path
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from sqlalchemy.orm import declarative_base
from sqlalchemy.pool import NullPool
from backend.app.config import settings

# Ensure data and uploads directories exist
# On Vercel these are under /tmp (the only writable place) and only used for scratch files
Path(settings.DATA_DIR).mkdir(parents=True, exist_ok=True)
Path(settings.UPLOAD_DIR).mkdir(parents=True, exist_ok=True)

# Normalize Postgres URL for asyncpg if user passes postgres:// or postgresql://
db_url = settings.DATABASE_URL
if db_url.startswith("postgres://"):
    db_url = db_url.replace("postgres://", "postgresql+asyncpg://", 1)
elif db_url.startswith("postgresql://") and "+asyncpg" not in db_url:
    db_url = db_url.replace("postgresql://", "postgresql+asyncpg://", 1)

def engine_settings(url: str, on_vercel: bool):
    """The URL, connect arguments and engine options for this database and platform."""
    options = {}
    connect_args = {"check_same_thread": False} if "sqlite" in url else {}
    if url.startswith("postgresql+asyncpg://"):
        # asyncpg does not understand ?sslmode=require, which Supabase connection strings carry
        parts = urlsplit(url)
        query = dict(parse_qsl(parts.query))
        sslmode = query.pop("sslmode", None)
        url = urlunsplit(parts._replace(query=urlencode(query)))
        if sslmode in ("require", "verify-ca", "verify-full"):
            connect_args["ssl"] = "require"
    if on_vercel:
        # The Supabase transaction pooler (pgbouncer) hands a different connection to every
        # transaction, so prepared statements break. A pool inside a short-lived function only holds
        # connections open, so every request opens its own and the pooler does the pooling.
        connect_args.update(statement_cache_size=0, prepared_statement_cache_size=0,
                            prepared_statement_name_func=lambda: f"__asyncpg_{uuid.uuid4()}__")
        options["poolclass"] = NullPool
    return url, connect_args, options


db_url, connect_args, engine_options = engine_settings(db_url, settings.on_vercel)

# Create engine
engine = create_async_engine(
    db_url,
    echo=False,
    hide_parameters=True,  # a database error must not write password hashes or personal data to the log
    connect_args=connect_args,
    **engine_options,
)

# Async session factory
AsyncSessionLocal = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autoflush=False,
    autocommit=False
)

Base = declarative_base()


def run_safe_migrations(sync_conn):
    """
    Checks existing tables and applies non-destructive ALTER TABLE ADD COLUMN
    for any missing fields across SQLite and PostgreSQL dialects.
    """
    import logging
    from sqlalchemy import text, inspect
    logger = logging.getLogger("threatshield.migrations")
    dialect_name = sync_conn.dialect.name
    is_sqlite = dialect_name == "sqlite"

    def get_existing_columns(table_name: str) -> set:
        insp = inspect(sync_conn)
        if not insp.has_table(table_name):
            return set()
        return {col["name"] for col in insp.get_columns(table_name)}

    def add_missing_columns(table_name: str, cols: list):
        try:
            existing = get_existing_columns(table_name)
            if not existing:
                return
            for col_name, col_def in cols:
                if col_name not in existing:
                    clean_def = col_def
                    if not is_sqlite:
                        clean_def = (
                            col_def.replace("BOOLEAN DEFAULT 0", "BOOLEAN DEFAULT FALSE")
                            .replace("BOOLEAN DEFAULT 1", "BOOLEAN DEFAULT TRUE")
                            .replace("DATETIME", "TIMESTAMP")
                        )
                    sync_conn.execute(text(f"ALTER TABLE {table_name} ADD COLUMN {col_name} {clean_def};"))
                    logger.info(f"Migrated {table_name} table: added {col_name}")
        except Exception as e:
            logger.warning(f"{table_name} migration notice: {e}")

    incident_cols = [
        ("description", "TEXT"),
        ("category", "VARCHAR DEFAULT 'API Abuse & Lateral Movement'"),
        ("detection_source", "VARCHAR DEFAULT 'Cloudflare WAF & Linux Syslog'"),
        ("affected_asset", "VARCHAR DEFAULT 'prod-k8s-cluster-04 / API Gateway'"),
        ("discovery_time", "VARCHAR"),
        ("investigator_name", "VARCHAR DEFAULT 'Chief Investigator Alex Mercer'"),
        ("current_stage", "INTEGER DEFAULT 1"),
        ("is_closed", "BOOLEAN DEFAULT 0"),
        ("stage_status_json", "TEXT DEFAULT '{}'"),
        ("scope_assessment_json", "TEXT DEFAULT '{}'"),
        ("evidence_links_json", "TEXT DEFAULT '[]'"),
        ("technical_analysis_json", "TEXT DEFAULT '{}'"),
        ("attack_path_json", "TEXT DEFAULT '{}'"),
        ("containment_decision_json", "TEXT DEFAULT '{}'"),
        ("target_host", "VARCHAR DEFAULT '10.0.40.15 (Apex Financial Internal Lab)'"),
        ("scope_target", "VARCHAR DEFAULT 'Authorized Penetration Testing Lab'"),
        ("stage_1_recon_json", "TEXT DEFAULT '{}'"),
        ("stage_2_portscan_json", "TEXT DEFAULT '{}'"),
        ("stage_3_enumeration_json", "TEXT DEFAULT '{}'"),
        ("stage_4_vuln_analysis_json", "TEXT DEFAULT '{}'"),
        ("stage_5_attack_path_json", "TEXT DEFAULT '{}'"),
        ("stage_6_exploitation_json", "TEXT DEFAULT '{}'"),
        ("stage_7_post_exploitation_json", "TEXT DEFAULT '{}'"),
        ("stage_8_report_json", "TEXT DEFAULT '{}'"),
        ("updated_at", "DATETIME")
    ]
    add_missing_columns("incidents", incident_cols)

    evidence_cols = [
        ("source_origin", "VARCHAR DEFAULT 'Seized Target Device'"),
        ("collector_name", "VARCHAR DEFAULT 'Senior Forensic Analyst Dr. Elena Vance'"),
        ("acquisition_time", "VARCHAR"),
        ("acquisition_notes", "TEXT"),
        ("media_category", "VARCHAR DEFAULT 'media_image'"),
        ("is_original_upload", "BOOLEAN DEFAULT 1"),
        ("parent_evidence_id", "VARCHAR"),
        ("tags_json", "TEXT DEFAULT '[]'")
    ]
    add_missing_columns("evidence_items", evidence_cols)

    coc_cols = [
        ("transferor_name", "VARCHAR"),
        ("transferee_name", "VARCHAR"),
        ("source_location", "VARCHAR"),
        ("dest_location", "VARCHAR"),
        ("reason", "VARCHAR"),
        ("before_hash", "VARCHAR(64)"),
        ("after_hash", "VARCHAR(64)"),
        ("previous_status", "VARCHAR"),
        ("resulting_status", "VARCHAR")
    ]
    add_missing_columns("chain_of_custody", coc_cols)

    case_cols = [
        ("lifecycle_stage", "VARCHAR DEFAULT 'reported'"),
        ("category", "VARCHAR DEFAULT 'financial_cybercrime'"),
        ("affected_assets", "TEXT"),
        ("primary_suspect", "VARCHAR"),
        ("suspect_identifiers", "TEXT DEFAULT '{}'"),
        ("complaint_reference_id", "VARCHAR"),
        ("leads", "TEXT DEFAULT '[]'"),
        ("findings", "TEXT DEFAULT '[]'"),
        ("recommendations", "TEXT DEFAULT '[]'"),
        ("containment_status", "VARCHAR DEFAULT 'none'"),
        ("containment_history", "TEXT DEFAULT '[]'"),
        ("investigation_status", "VARCHAR DEFAULT 'New'"),
        ("assigned_investigator", "VARCHAR"),
        ("assigned_investigator_id", "VARCHAR"),
        ("assigned_investigator_name", "VARCHAR"),
        ("assigned_by_id", "VARCHAR"),
        ("assigned_by_name", "VARCHAR"),
        ("assigned_at", "DATETIME"),
        ("acknowledgement_status", "VARCHAR DEFAULT 'pending'"),
        ("acknowledged_at", "DATETIME"),
        ("due_date", "VARCHAR"),
        ("incident_type", "VARCHAR DEFAULT 'Financial Cybercrime & Phishing'"),
        ("status_history", "TEXT DEFAULT '[]'"),
        ("checklist_tasks", "TEXT DEFAULT '[]'"),
        ("recon_results", "TEXT DEFAULT '[]'"),
        ("ai_analysis", "TEXT DEFAULT '{}'"),
        ("reports", "TEXT DEFAULT '[]'"),
        ("assigned_investigator_badge", "VARCHAR"),
        ("investigation_process_stages", "TEXT DEFAULT '{}'"),
        ("usb_acquisitions", "TEXT DEFAULT '[]'"),
        ("attack_path_graph", "TEXT DEFAULT '{}'"),
        ("port_scan_results", "TEXT DEFAULT '[]'"),
        ("vulnerability_findings", "TEXT DEFAULT '[]'"),
        ("evidence_correlation", "TEXT DEFAULT '{}'"),
        ("incident_timeline", "TEXT DEFAULT '[]'"),
        ("citizen_status", "VARCHAR DEFAULT 'Case Assigned'"),
        ("citizen_user_id", "VARCHAR")
    ]
    add_missing_columns("cases", case_cols)

    user_cols = [
        ("badge_number", "VARCHAR DEFAULT 'INV-001'"),
        ("department", "VARCHAR DEFAULT 'Cyber Defense Command'"),
        ("mobile_number", "VARCHAR"),
        ("designation", "VARCHAR"),
        ("specialization", "VARCHAR")
    ]
    add_missing_columns("users", user_cols)

    user_columns = get_existing_columns("users")
    if user_columns and "language" not in user_columns:
        add_missing_columns("users", [("language", "VARCHAR(2)")])
        if get_existing_columns("alert_subscriptions"):
            # People who already chose a language for their scam alerts keep it
            sync_conn.execute(text(
                "UPDATE users SET language = (SELECT s.language FROM alert_subscriptions s WHERE s.user_id = users.id)"))

    # public_safety was merged into citizen. Only accounts change: old audit entries are hash-chained.
    if get_existing_columns("users"):
        sync_conn.execute(text("UPDATE users SET role = 'citizen' WHERE role = 'public_safety'"))

    complaint_cols = [
        ("incident_date", "VARCHAR"),
        ("discovery_date", "VARCHAR"),
        ("crime_category", "VARCHAR DEFAULT 'upi_fraud'"),
        ("payment_mode", "VARCHAR"),
        ("transaction_id", "VARCHAR"),
        ("bank_name", "VARCHAR"),
        ("consent_declaration", "VARCHAR DEFAULT 'true'"),
        ("classification_result", "TEXT DEFAULT '{}'"),
        ("citizen_status", "VARCHAR DEFAULT 'Complaint Submitted'"),
        ("citizen_notifications", "TEXT DEFAULT '[]'"),
        ("routing_history", "TEXT DEFAULT '[]'"),
        ("citizen_user_id", "VARCHAR")
    ]
    add_missing_columns("citizen_complaints", complaint_cols)

    case_file_cols = [
        ("is_usb_evidence", "BOOLEAN DEFAULT 0"),
        ("device_id", "VARCHAR"),
        ("serial_number", "VARCHAR"),
        ("filesystem_type", "VARCHAR"),
        ("volume_label", "VARCHAR"),
        ("read_only_verified", "BOOLEAN DEFAULT 1"),
        ("extracted_indicators", "TEXT DEFAULT '[]'")
    ]
    add_missing_columns("case_files", case_file_cols)

    case_msg_cols = [
        ("message_type", "VARCHAR DEFAULT 'standard'"),
        ("is_read", "BOOLEAN DEFAULT 0"),
        ("read_at", "DATETIME"),
        ("attachments_json", "TEXT DEFAULT '[]'"),
        ("sender_id", "VARCHAR"),
        ("recipient_id", "VARCHAR")
    ]
    add_missing_columns("case_messages", case_msg_cols)

    audit_cols = [
        ("sequence_num", "INTEGER"),
        ("prev_hash", "VARCHAR(64)"),
        ("entry_hash", "VARCHAR(64)")
    ]
    add_missing_columns("audit_logs", audit_cols)


async def get_db():
    async with AsyncSessionLocal() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise
