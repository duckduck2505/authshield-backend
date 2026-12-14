"""Create and verify the three local AuthShield PostgreSQL stores."""

import os
from pathlib import Path

import psycopg
from dotenv import dotenv_values
from psycopg import sql
from sqlalchemy import URL, create_engine
from sqlalchemy.exc import SQLAlchemyError


HOST = "127.0.0.1"
PORT = 55432
OWNER = "authshield_owner"
APP = "authshield_app"
AUDIT_WRITER = "authshield_audit_writer"
AUTH_STORE = "auth_db"
SCHOOL_STORE = "school_db"
AUDIT_STORE = "worm_audit_db"
STORE_ROLES = {AUTH_STORE: APP, SCHOOL_STORE: APP, AUDIT_STORE: AUDIT_WRITER}
URL_FIELDS = {
    AUTH_STORE: "AUTH_DATABASE_URL",
    SCHOOL_STORE: "SCHOOL_DATABASE_URL",
    AUDIT_STORE: "AUDIT_DATABASE_URL",
}
PASSWORD_FIELDS = {
    OWNER: "POSTGRES_PASSWORD",
    APP: "POSTGRES_APP_PASSWORD",
    AUDIT_WRITER: "POSTGRES_AUDIT_PASSWORD",
}
AUTH_MUTABLE = (
    "users",
    "user_roles",
    "auth_sessions",
    "step_up_challenges",
    "security_state",
)
SCHOOL_MUTABLE = (
    "academic_years",
    "semesters",
    "grade_levels",
    "subjects",
    "grading_policies",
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
    "learning_materials",
    "assignments",
    "assignment_submissions",
    "teacher_student_qa",
    "tuition_invoices",
    "facility_budget_requests",
    "school_announcements_feedbacks",
    "ai_agent_interaction_logs",
)
WORKSPACE_NAMES = {
    "ADMIN": "Quản trị viên",
    "BOARD": "Ban lãnh đạo",
    "TEACHER": "Giáo viên",
    "STUDENT": "Học sinh",
}


def _get_passwords(env_file: Path = Path(".env")) -> dict[str, str]:
    fields = dotenv_values(env_file)
    passwords = {}
    for role, key in PASSWORD_FIELDS.items():
        value = os.getenv(key, fields.get(key))
        if not value or len(value) < 24:
            raise ValueError(f"{key} must contain at least 24 characters.")
        passwords[role] = value
    if len(set(passwords.values())) != len(passwords):
        raise ValueError(
            "Use distinct PostgreSQL owner, app and audit writer passwords."
        )
    return passwords


def local_port(env_file: Path = Path(".env")) -> int:
    """Resolve the same loopback port used by Compose."""
    field = "AUTHSHIELD_DB_PORT"
    value = os.environ.get(field, dotenv_values(env_file).get(field)) or str(PORT)
    try:
        port = int(value)
    except ValueError:
        raise ValueError(f"{field} must be a TCP port from 1 to 65535.") from None
    if not 1 <= port <= 65535:
        raise ValueError(f"{field} must be a TCP port from 1 to 65535.")
    return port


def _url(database: str, user: str, password: str, *, port: int) -> URL:
    return URL.create(
        "postgresql+psycopg",
        username=user,
        password=password,
        host=HOST,
        port=port,
        database=database,
        query={"connect_timeout": "5"},
    )


def runtime_urls(env_file: Path = Path(".env")) -> dict[str, str]:
    """Return the three DSN values. They contain secrets, so never print them."""
    passwords = _get_passwords(env_file)
    port = local_port(env_file)
    return {
        URL_FIELDS[store]: _url(
            store, role, passwords[role], port=port
        ).render_as_string(hide_password=False)
        for store, role in STORE_ROLES.items()
    }


def _connect(
    database: str, user: str, password: str, *, port: int, autocommit: bool = False
):
    return psycopg.connect(
        host=HOST,
        port=port,
        dbname=database,
        user=user,
        password=password,
        connect_timeout=5,
        autocommit=autocommit,
    )


def _ensure_roles(conn, passwords):
    for role in (APP, AUDIT_WRITER):
        properties = conn.execute(
            """
            SELECT rolcanlogin AND NOT rolsuper AND NOT rolcreatedb AND NOT rolcreaterole
                   AND NOT rolreplication AND NOT rolbypassrls
                   AND NOT EXISTS (SELECT 1 FROM pg_auth_members WHERE member = r.oid)
            FROM pg_roles r WHERE rolname = %s
            """,
            (role,),
        ).fetchone()
        if properties is None:
            conn.execute(
                sql.SQL(
                    "CREATE ROLE {} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE "
                    "NOINHERIT NOREPLICATION NOBYPASSRLS PASSWORD {}"
                ).format(sql.Identifier(role), sql.Literal(passwords[role])),
            )
        elif not properties[0]:
            raise RuntimeError(
                f"Existing PostgreSQL role {role} has unexpected privileges."
            )


def _verify_owners(conn):
    for store in STORE_ROLES:
        owner = conn.execute(
            "SELECT pg_get_userbyid(datdba) FROM pg_database WHERE datname = %s",
            (store,),
        ).fetchone()
        if owner and owner[0] != OWNER:
            raise RuntimeError(f"Existing database {store} belongs to {owner[0]}.")


def _ensure_databases(conn):
    for store, role in STORE_ROLES.items():
        identifier = sql.Identifier(store)
        if not conn.execute(
            "SELECT 1 FROM pg_database WHERE datname = %s", (store,)
        ).fetchone():
            conn.execute(
                sql.SQL("CREATE DATABASE {} OWNER {} TEMPLATE template0").format(
                    identifier, sql.Identifier(OWNER)
                )
            )
        conn.execute(
            sql.SQL("REVOKE ALL ON DATABASE {} FROM PUBLIC, {}, {}").format(
                identifier, sql.Identifier(APP), sql.Identifier(AUDIT_WRITER)
            )
        )
        conn.execute(
            sql.SQL("GRANT CONNECT ON DATABASE {} TO {}").format(
                identifier, sql.Identifier(role)
            )
        )


def _grant_tables(conn, role, privileges, tables):
    conn.execute(
        sql.SQL("GRANT {} ON TABLE {} TO {}").format(
            sql.SQL(privileges),
            sql.SQL(", ").join(sql.Identifier("public", table) for table in tables),
            sql.Identifier(role),
        )
    )


def _configure_role(conn, store):
    role = STORE_ROLES[store]
    app_roles = sql.SQL(", ").join(sql.Identifier(r) for r in (APP, AUDIT_WRITER))
    conn.execute(
        sql.SQL("REVOKE ALL ON SCHEMA public FROM PUBLIC, {}").format(app_roles)
    )
    conn.execute(
        sql.SQL("REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC, {}").format(
            app_roles
        )
    )
    conn.execute(
        sql.SQL("REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM PUBLIC, {}").format(
            app_roles
        )
    )
    conn.execute(
        sql.SQL("GRANT USAGE ON SCHEMA public TO {}").format(sql.Identifier(role))
    )
    if store == AUDIT_STORE:
        _grant_tables(conn, role, "SELECT, INSERT", ("audit_logs",))
        return
    conn.execute(
        sql.SQL("GRANT SELECT ON ALL TABLES IN SCHEMA public TO {}").format(
            sql.Identifier(role)
        )
    )
    conn.execute(
        sql.SQL("GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO {}").format(
            sql.Identifier(role)
        )
    )
    if store == AUTH_STORE:
        _grant_tables(conn, role, "INSERT, UPDATE", AUTH_MUTABLE)
        _grant_tables(conn, role, "INSERT", ("workspace_switch_logs",))
        return
    _grant_tables(conn, role, "INSERT, UPDATE", SCHOOL_MUTABLE)
    _grant_tables(conn, role, "INSERT", ("stored_files",))
    _grant_tables(conn, role, "INSERT, DELETE", ("ai_knowledge_chunks",))


def _seed_roles(conn):
    for workspace, name in WORKSPACE_NAMES.items():
        conn.execute(
            """
            INSERT INTO roles (code, name, default_workspace, min_acr_level, description)
            VALUES (%s, %s, %s, %s, %s) ON CONFLICT (code) DO NOTHING
            """,
            (
                f"ROLE_{workspace}",
                name,
                workspace,
                "S1" if workspace == "STUDENT" else "S2",
                name,
            ),
        )


def _verify_runtime(store, role, password, *, port):
    # Connecting with the restricted credentials also checks reruns without rotating them.
    with _connect(store, role, password, port=port) as conn:
        if store == AUDIT_STORE:
            check = conn.execute(
                """
                SELECT has_table_privilege(current_user, 'audit_logs', 'SELECT')
                   AND has_table_privilege(current_user, 'audit_logs', 'INSERT')
                   AND NOT has_table_privilege(current_user, 'audit_logs', 'UPDATE, DELETE, TRUNCATE')
                """
            ).fetchone()
            if not check[0]:
                raise RuntimeError("Audit writer permissions are incorrect.")
            return
        if store == SCHOOL_STORE:
            check = conn.execute(
                "SELECT 1 FROM pg_extension WHERE extname = 'vector'"
            ).fetchone()
            if not check:
                raise RuntimeError("pgvector is missing from school_db.")
            conn.execute("SELECT 1 FROM ai_knowledge_chunks LIMIT 0")
            return
        count = conn.execute(
            "SELECT count(*) FROM roles WHERE code = ANY(%s)",
            ([f"ROLE_{workspace}" for workspace in WORKSPACE_NAMES],),
        ).fetchone()
        if count[0] != len(WORKSPACE_NAMES):
            raise RuntimeError("Core roles are missing from auth_db.")


def provision_cluster(env_file: Path = Path(".env")):
    """Create missing stores and verify access, without writing credentials or sample data."""
    from app.db_layout import create_store_schema

    passwords = _get_passwords(env_file)
    port = local_port(env_file)
    with _connect(
        "postgres", OWNER, passwords[OWNER], port=port, autocommit=True
    ) as cluster:
        if cluster.info.server_version // 10000 != 16:
            raise RuntimeError("AuthShield cluster requires PostgreSQL 16.")
        if int(cluster.execute("SHOW max_prepared_transactions").fetchone()[0]) < 3:
            raise RuntimeError(
                "Configure max_prepared_transactions before provisioning."
            )
        # Separate operators re-running provisioning on the same cluster serialize here.
        cluster.execute("SELECT pg_advisory_lock(42767016)")
        _verify_owners(cluster)
        _ensure_roles(cluster, passwords)
        _ensure_databases(cluster)
        for store in STORE_ROLES:
            engine = create_engine(
                _url(store, OWNER, passwords[OWNER], port=port), hide_parameters=True
            )
            try:
                create_store_schema(engine, store)
            finally:
                engine.dispose()
            with _connect(store, OWNER, passwords[OWNER], port=port) as conn:
                _configure_role(conn, store)
                if store == AUTH_STORE:
                    _seed_roles(conn)
        for store, role in STORE_ROLES.items():
            _verify_runtime(store, role, passwords[role], port=port)


def main():
    try:
        provision_cluster()
    except (psycopg.Error, SQLAlchemyError) as error:
        raise SystemExit(
            f"PostgreSQL provisioning failed ({type(error).__name__}). Check the local container, schema and configured credentials."
        ) from None
    except (ValueError, RuntimeError) as error:
        raise SystemExit(str(error)) from None
    print("Verified auth_db, school_db (pgvector), and worm_audit_db.")


if __name__ == "__main__":
    main()
