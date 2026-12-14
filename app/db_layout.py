"""PostgreSQL store layout derived from the supplied AuthShield DBML."""

from hashlib import sha256
from pathlib import Path
from typing import NamedTuple

from sqlalchemy import Index, MetaData, inspect, text
from sqlalchemy.engine import Engine

AUTH_TABLES = frozenset(
    {
        "users",
        "roles",
        "user_roles",
        "auth_sessions",
        "workspace_switch_logs",
        "step_up_challenges",
        "external_integrations",
        "security_state",
    }
)
SCHOOL_TABLES = frozenset(
    {
        "academic_years",
        "semesters",
        "grade_levels",
        "subjects",
        "grading_policies",
        "batch_import_export_jobs",
        "teacher_profiles",
        "student_profiles",
        "classes",
        "class_enrollments",
        "teaching_assignments",
        "class_logbooks",
        "period_attendances",
        "student_leave_requests",
        "conduct_and_contact_books",
        "exam_grade_sheets",
        "exam_grades",
        "grade_appeals",
        "digital_transcripts_diplomas",
        "learning_materials",
        "assignments",
        "assignment_submissions",
        "teacher_student_qa",
        "tuition_invoices",
        "tuition_payments",
        "facility_budget_requests",
        "school_announcements_feedbacks",
        "moet_sync_reports",
        "ai_knowledge_chunks",
        "ai_training_datasets",
        "ai_local_models",
        "ai_agent_interaction_logs",
        "stored_files",
    }
)
AUDIT_TABLES = frozenset({"audit_logs"})

STORE_TABLES = {
    "auth_db": AUTH_TABLES,
    "school_db": SCHOOL_TABLES,
    "worm_audit_db": AUDIT_TABLES,
}
TABLE_STORES = {
    table_name: store for store, tables in STORE_TABLES.items() for table_name in tables
}
MIGRATIONS = Path(__file__).resolve().parents[1] / "migrations"
SCHEMA_VERSION = 1
BASELINE_FILES = {
    "auth_db": ("db-auth-v1.sql",),
    "school_db": (
        "db-school-v1.sql",
        "db-school-constraints.sql",
        "vector-postgres.sql",
    ),
    "worm_audit_db": ("db-audit-v1.sql", "audit-postgres.sql"),
}


class CrossStoreForeignKey(NamedTuple):
    source_table: str
    source_column: str
    target_table: str
    target_column: str


def table_store(name: str) -> str:
    return TABLE_STORES[name]


def _model_metadata() -> MetaData:
    # Defer importing the mapped classes so the router can import STORE_TABLES.
    from . import models

    metadata = models.Base.metadata
    if set(metadata.tables) != set(TABLE_STORES):
        missing = sorted(set(TABLE_STORES) - set(metadata.tables))
        unassigned = sorted(set(metadata.tables) - set(TABLE_STORES))
        raise ValueError(
            f"DB layout mismatch: missing={missing}, unassigned={unassigned}"
        )
    return metadata


def cross_store_foreign_keys() -> tuple[CrossStoreForeignKey, ...]:
    """Report references that PostgreSQL cannot enforce across databases."""
    return tuple(
        sorted(
            CrossStoreForeignKey(
                table.name, fk.parent.name, fk.column.table.name, fk.column.name
            )
            for table in _model_metadata().tables.values()
            for fk in table.foreign_keys
            if table_store(table.name) != table_store(fk.column.table.name)
        )
    )


def split_metadata() -> dict[str, MetaData]:
    """Copy mapped DDL without changing the single-database development schema."""
    source = _model_metadata()
    stores = {name: MetaData() for name in STORE_TABLES}
    for table in source.tables.values():
        table.to_metadata(stores[table_store(table.name)])

    for store, metadata in stores.items():
        for table in metadata.tables.values():
            original = source.tables[table.name]
            cross_targets = {
                fk.target_fullname
                for fk in original.foreign_keys
                if table_store(fk.column.table.name) != store
            }
            for constraint in tuple(table.foreign_key_constraints):
                if not any(
                    fk.target_fullname in cross_targets for fk in constraint.elements
                ):
                    continue
                table.constraints.remove(constraint)
                for fk in constraint.elements:
                    table.foreign_keys.discard(fk)
                    fk.parent.foreign_keys.discard(fk)

    auth_sessions = stores["auth_db"].tables["auth_sessions"]
    audit_logs = stores["worm_audit_db"].tables["audit_logs"]
    Index(
        "idx_auth_sessions_user_active",
        auth_sessions.c.user_id,
        auth_sessions.c.is_revoked,
    )
    Index(
        "idx_worm_audit_time_sub", audit_logs.c.created_at, audit_logs.c.subsystem_code
    )
    Index(
        "idx_worm_audit_actor_uc",
        audit_logs.c.actor_user_id,
        audit_logs.c.use_case_code,
    )
    return stores


def create_store_schema(engine: Engine, name: str) -> None:
    """Create or verify one PostgreSQL store. Never removes application tables."""
    if name not in STORE_TABLES:
        raise ValueError(f"Unknown store: {name}")
    if engine.dialect.name != "postgresql":
        raise ValueError("Split stores require PostgreSQL.")

    scripts = [
        (MIGRATIONS / filename).read_text(encoding="utf-8")
        for filename in BASELINE_FILES[name]
    ]
    checksum = sha256("\n".join(scripts).encode("utf-8")).hexdigest()
    with engine.begin() as conn:
        actual = conn.exec_driver_sql("SELECT current_database()").scalar_one()
        if actual != name:
            raise ValueError(f"Expected database {name}, connected to {actual}")
        # Serialize provisioning so two bootstrap processes cannot race on DDL.
        conn.exec_driver_sql("SELECT pg_advisory_xact_lock(2039098503)")
        existing = set(inspect(conn).get_table_names(schema="public"))
        wrong_store = set(TABLE_STORES).intersection(existing) - STORE_TABLES[name]
        if wrong_store:
            raise ValueError(
                f"{name} contains tables assigned to other stores: {sorted(wrong_store)}"
            )

        conn.exec_driver_sql("CREATE SCHEMA IF NOT EXISTS authshield_internal")
        conn.exec_driver_sql(
            """
            CREATE TABLE IF NOT EXISTS authshield_internal.schema_migrations (
                version integer PRIMARY KEY,
                description varchar(200) NOT NULL,
                checksum_sha256 char(64) NOT NULL,
                applied_at timestamptz NOT NULL DEFAULT now()
            )
            """
        )
        ledger = conn.exec_driver_sql(
            "SELECT version, checksum_sha256 FROM authshield_internal.schema_migrations ORDER BY version"
        ).all()
        if ledger and ledger != [(SCHEMA_VERSION, checksum)]:
            raise ValueError(
                f"{name} migration history or checksum is incompatible with version {SCHEMA_VERSION}"
            )

        metadata = split_metadata()[name]
        if ledger:
            _validate_columns(conn, metadata)
            return

        for script in scripts:
            conn.exec_driver_sql(script)
        _validate_columns(conn, metadata)
        conn.execute(
            text(
                "INSERT INTO authshield_internal.schema_migrations (version, description, checksum_sha256) "
                "VALUES (:version, :description, :checksum)"
            ),
            {
                "version": SCHEMA_VERSION,
                "description": "AuthShield split-store baseline",
                "checksum": checksum,
            },
        )


def _validate_columns(conn, metadata: MetaData) -> None:
    """Do not mark an incomplete pre-existing schema as migrated."""
    inspector = inspect(conn)
    tables = set(inspector.get_table_names(schema="public"))
    for table in metadata.tables.values():
        actual = (
            {
                column["name"]: column
                for column in inspector.get_columns(table.name, schema="public")
            }
            if table.name in tables
            else {}
        )
        missing = sorted(set(table.columns.keys()) - actual.keys())
        if missing:
            raise ValueError(
                f"Missing columns on public.{table.name}: {', '.join(missing)}"
            )
        for column in table.columns:
            physical = actual[column.name]
            expected_type = column.type.compile(dialect=conn.dialect)
            actual_type = physical["type"].compile(dialect=conn.dialect)
            if actual_type != expected_type or physical["nullable"] != column.nullable:
                raise ValueError(
                    f"Column drift on public.{table.name}.{column.name}: "
                    f"expected {expected_type} nullable={column.nullable}, "
                    f"found {actual_type} nullable={physical['nullable']}"
                )


def verify_store_schema(engine: Engine, name: str) -> dict[str, object]:
    """Check identity and physical placement without exposing credentials or rows."""
    expected = STORE_TABLES[name]
    with engine.connect() as conn:
        actual = conn.exec_driver_sql("SELECT current_database()").scalar_one()
        actual_tables = set(inspect(conn).get_table_names(schema="public"))
        misplaced = sorted(set(TABLE_STORES).intersection(actual_tables) - expected)
        missing = sorted(expected - actual_tables)
        return {
            "database": actual,
            "tables_present": len(expected.intersection(actual_tables)),
            "missing_tables": missing,
            "misplaced_tables": misplaced,
            "ok": actual == name and not missing and not misplaced,
        }
