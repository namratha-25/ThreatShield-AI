import os
from pathlib import Path
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from sqlalchemy.orm import declarative_base
from backend.app.config import settings

# Ensure data and uploads directories exist
Path(settings.DATA_DIR).mkdir(parents=True, exist_ok=True)
Path(settings.UPLOAD_DIR).mkdir(parents=True, exist_ok=True)

# Normalize database URL for async SQLAlchemy drivers
database_url = settings.DATABASE_URL

if database_url.startswith("postgres://"):
    database_url = database_url.replace(
        "postgres://", "postgresql+asyncpg://", 1
    )
elif database_url.startswith("postgresql://"):
    database_url = database_url.replace(
        "postgresql://", "postgresql+asyncpg://", 1
    )

# Create async database engine
engine = create_async_engine(
    database_url,
    echo=False,
    connect_args=(
        {"check_same_thread": False}
        if database_url.startswith("sqlite")
        else {}
    )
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
    Cross-database, non-destructive schema migrations.
    Supports SQLite and PostgreSQL.
    """
    import logging
    import re
    from sqlalchemy import inspect, text

    logger = logging.getLogger("threatshield.migrations")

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

    coc_cols = [
        ("transferor_name", "VARCHAR"),
        ("transferee_name", "VARCHAR"),
        ("source_location", "VARCHAR DEFAULT 'Forensic Vault A-1'"),
        ("dest_location", "VARCHAR DEFAULT 'Forensic Analysis Lab 04'"),
        ("reason", "VARCHAR DEFAULT 'Standard Forensic Acquisition & Analysis'"),
        ("before_hash", "VARCHAR(64)"),
        ("after_hash", "VARCHAR(64)"),
        ("previous_status", "VARCHAR DEFAULT 'In Storage'"),
        ("resulting_status", "VARCHAR DEFAULT 'Under Examination'")
    ]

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
        ("assigned_by_name", "VARCHAR DEFAULT 'Lead Supervisor Inspector Vikram Rathore'"),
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

    user_cols = [
        ("badge_number", "VARCHAR DEFAULT 'INV-001'"),
        ("department", "VARCHAR DEFAULT 'Cyber Defense Command'"),
        ("mobile_number", "VARCHAR")
    ]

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

    case_file_cols = [
        ("is_usb_evidence", "BOOLEAN DEFAULT 0"),
        ("device_id", "VARCHAR"),
        ("serial_number", "VARCHAR"),
        ("filesystem_type", "VARCHAR"),
        ("volume_label", "VARCHAR"),
        ("read_only_verified", "BOOLEAN DEFAULT 1"),
        ("extracted_indicators", "TEXT DEFAULT '[]'")
    ]

    case_msg_cols = [
        ("message_type", "VARCHAR DEFAULT 'standard'"),
        ("is_read", "BOOLEAN DEFAULT 0"),
        ("read_at", "DATETIME"),
        ("attachments_json", "TEXT DEFAULT '[]'"),
        ("sender_id", "VARCHAR"),
        ("recipient_id", "VARCHAR")
    ]

    profile_cols = [
        ("designation", "VARCHAR"),
        ("specialization", "VARCHAR")
    ]

    def add_missing_columns(table_name, columns):
        inspector = inspect(sync_conn)

        if not inspector.has_table(table_name):
            logger.info(
                f"Skipping {table_name}: table will be created by SQLAlchemy."
            )
            return

        existing = {
            column["name"]
            for column in inspector.get_columns(table_name)
        }

        for col_name, col_def in columns:
            if col_name in existing:
                continue

            definition = col_def

            if sync_conn.dialect.name == "postgresql":
                definition = re.sub(
                    r"\bBOOLEAN\s+DEFAULT\s+0\b",
                    "BOOLEAN DEFAULT FALSE",
                    definition,
                    flags=re.IGNORECASE,
                )
                definition = re.sub(
                    r"\bBOOLEAN\s+DEFAULT\s+1\b",
                    "BOOLEAN DEFAULT TRUE",
                    definition,
                    flags=re.IGNORECASE,
                )
                definition = re.sub(
                    r"\bDATETIME\b",
                    "TIMESTAMP",
                    definition,
                    flags=re.IGNORECASE,
                )

            sync_conn.execute(
                text(
                    f"ALTER TABLE {table_name} "
                    f"ADD COLUMN {col_name} {definition}"
                )
            )
            logger.info(
                f"Migrated {table_name}: added {col_name}"
            )

    migration_groups = [
        ("incidents", incident_cols),
        ("evidence_items", evidence_cols),
        ("chain_of_custody", coc_cols),
        ("cases", case_cols),
        ("users", user_cols + profile_cols),
        ("citizen_complaints", complaint_cols),
        ("case_files", case_file_cols),
        ("case_messages", case_msg_cols),
    ]

    for table_name, columns in migration_groups:
        try:
            add_missing_columns(table_name, columns)
        except Exception:
            logger.exception(
                f"Migration failed for table {table_name}"
            )
            raise

async def get_db():
    async with AsyncSessionLocal() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise
        finally:
            await session.close()
