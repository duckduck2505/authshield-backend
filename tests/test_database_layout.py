import os
import re
from pathlib import Path
from uuid import uuid4

import pytest
from sqlalchemy import event, func, inspect, select, text
from sqlalchemy.dialects import postgresql
from sqlalchemy.exc import DBAPIError, UnboundExecutionError
from sqlalchemy.schema import CreateTable

from app import models as m
from app.db_layout import cross_store_foreign_keys, split_metadata, table_store


ROOT = Path(__file__).resolve().parents[1]


def test_project_tables_live_in_the_expected_stores():
    source = (ROOT / "migrations" / "source.dbml").read_text(encoding="utf-8")
    source_tables = set(re.findall(r"^Table (\w+) \{", source, re.MULTILINE))
    stores = split_metadata()
    tables = {store: set(metadata.tables) for store, metadata in stores.items()}

    assert tables["auth_db"] == {
        "users",
        "roles",
        "user_roles",
        "auth_sessions",
        "workspace_switch_logs",
        "step_up_challenges",
        "external_integrations",
        "security_state",
    }
    assert tables["worm_audit_db"] == {"audit_logs"}
    assert tables["school_db"] == (
        source_tables - tables["auth_db"] - tables["worm_audit_db"]
    ) | {"stored_files"}
    all_tables = set.union(*tables.values())
    assert sum(map(len, tables.values())) == len(all_tables)
    assert all_tables == set(m.Base.metadata.tables)


def test_local_constraints_remain_and_cross_store_references_are_reported():
    stores = split_metadata()
    missing_cross_store_references = set()
    for store, metadata in stores.items():
        for name, table in metadata.tables.items():
            original = m.Base.metadata.tables[name]
            assert table_store(name) == store
            assert list(table.columns.keys()) == list(original.columns.keys())

            expected_foreign_keys = set()
            for fk in original.foreign_keys:
                pair = (fk.parent.name, fk.target_fullname)
                if table_store(fk.column.table.name) == store:
                    expected_foreign_keys.add(pair)
                else:
                    missing_cross_store_references.add(
                        (name, fk.parent.name, fk.column.table.name, fk.column.name)
                    )
            assert {
                (fk.parent.name, fk.target_fullname) for fk in table.foreign_keys
            } == expected_foreign_keys

            # DDL compilation resolves all remaining targets without the other stores.
            ddl = str(CreateTable(table).compile(dialect=postgresql.dialect()))
            if name == "ai_knowledge_chunks":
                assert "VECTOR(1024)" in ddl.upper()
            elif name == "auth_sessions":
                assert "user_id UUID" in ddl
                assert "granted_roles_json JSONB" in ddl
                assert "client_ip INET" in ddl
            elif name == "grade_appeals":
                assert "CHECK (maker_id <> checker_id)" in ddl
            elif name == "ai_local_models":
                assert "CHECK (trained_by_maker_id <> approved_by_checker_id)" in ddl

    reported = {
        (item.source_table, item.source_column, item.target_table, item.target_column)
        for item in cross_store_foreign_keys()
    }
    assert missing_cross_store_references == reported
    assert ("grade_appeals", "worm_audit_id", "audit_logs", "id") in reported
    assert ("teacher_profiles", "user_id", "users", "id") in reported


def test_session_routes_statements_without_falling_back_to_another_store(monkeypatch):
    from app import db as db_module

    markers = {store: object() for store in split_metadata()}
    monkeypatch.setattr(db_module, "MULTI_STORE", True)
    monkeypatch.setattr(db_module, "STORE_ENGINES", markers)

    with db_module.StoreSession() as session:
        assert session.get_bind(mapper=m.Users) is markers["auth_db"]
        assert (
            session.get_bind(clause=select(func.count()).select_from(m.Classes))
            is markers["school_db"]
        )
        assert (
            session.get_bind(clause=select(m.AuditLogs.id)) is markers["worm_audit_db"]
        )
        with pytest.raises(UnboundExecutionError, match="explicit.*bind"):
            session.get_bind(clause=text("SELECT 1"))
        with pytest.raises(UnboundExecutionError, match="Cross-database"):
            session.get_bind(clause=select(m.Users.id, m.Classes.id))


@pytest.mark.skipif(
    os.environ.get("AUTHSHIELD_TEST_SPLIT") != "1",
    reason="Explicit opt-in for integration checks against provisioned PostgreSQL",
)
def test_postgres_split_store_placement_and_permissions():
    from app.db import MULTI_STORE, STORE_ENGINES

    assert MULTI_STORE
    assert set(STORE_ENGINES) == {"auth_db", "school_db", "worm_audit_db"}
    layout = split_metadata()
    for store, expected in layout.items():
        with STORE_ENGINES[store].connect() as conn:
            assert conn.execute(text("SELECT current_database()")).scalar_one() == store
            assert set(expected.tables) <= set(inspect(conn).get_table_names())
            other_tables = set.union(
                *(set(md.tables) for name, md in layout.items() if name != store)
            )
            assert other_tables.isdisjoint(inspect(conn).get_table_names())

    with STORE_ENGINES["school_db"].connect() as conn:
        assert conn.execute(
            text("SELECT EXISTS(SELECT 1 FROM pg_extension WHERE extname = 'vector')")
        ).scalar_one()
        assert conn.execute(
            text(
                "SELECT relrowsecurity AND relforcerowsecurity FROM pg_class "
                "WHERE oid = 'public.ai_knowledge_chunks'::regclass"
            )
        ).scalar_one()
        assert not conn.execute(
            text(
                "SELECT has_database_privilege(current_user, 'worm_audit_db', 'CONNECT')"
            )
        ).scalar_one()
    with STORE_ENGINES["worm_audit_db"].connect() as conn:
        assert not conn.execute(
            text("SELECT has_database_privilege(current_user, 'school_db', 'CONNECT')")
        ).scalar_one()
        assert conn.execute(
            text("SELECT has_table_privilege(current_user, 'audit_logs', 'INSERT')")
        ).scalar_one()
    with pytest.raises(DBAPIError) as exc:
        with STORE_ENGINES["worm_audit_db"].begin() as conn:
            conn.execute(text("DELETE FROM audit_logs WHERE false"))
    assert exc.value.orig.sqlstate == "42501"

    with pytest.raises(DBAPIError) as exc:
        with STORE_ENGINES["school_db"].begin() as conn:
            conn.execute(text("SELECT set_config('authshield.scope', 'ADMIN', true)"))
            conn.execute(text("UPDATE exam_grades SET status = status WHERE false"))
    assert exc.value.orig.sqlstate == "42501"
    assert "ADMIN workspace" in str(exc.value.orig)


@pytest.mark.skipif(
    os.environ.get("AUTHSHIELD_TEST_SPLIT") != "1",
    reason="Explicit opt-in for integration checks against provisioned PostgreSQL",
)
@pytest.mark.parametrize("failure_stage", ["request", "prepare"])
def test_split_store_failed_write_rolls_back_every_store(failure_stage):
    from app.db import MULTI_STORE, SessionLocal, STORE_ENGINES
    from app.security import audit

    assert MULTI_STORE

    class AbortTestWrite(Exception):
        pass

    prepare_calls = []

    def intercept_prepare(conn, xid):
        prepare_calls.append((conn.engine.url.database, xid))
        if len(prepare_calls) == 3:
            raise AbortTestWrite("simulated failure during third prepare")

    marker = "test-" + uuid4().hex[:11]
    if failure_stage == "prepare":
        for engine in STORE_ENGINES.values():
            event.listen(engine, "prepare_twophase", intercept_prepare)
    try:
        with pytest.raises(AbortTestWrite):
            with SessionLocal.begin() as db:
                user = m.Users(
                    username=marker,
                    email=f"{marker}@test.invalid",
                    password_hash="unused",
                )
                level = m.GradeLevels(
                    code=marker, name="Rollback probe", level_order=99
                )
                db.add_all([user, level])
                db.flush()
                level_id = level.id
                audit_id = audit(db, None, "ROLLBACK_PROBE", "grade_levels", level_id)
                assert db.get(m.AuditLogs, audit_id).target_record_id == level_id
                if failure_stage == "request":
                    raise AbortTestWrite("simulated request failure")
    finally:
        if failure_stage == "prepare":
            for engine in STORE_ENGINES.values():
                event.remove(engine, "prepare_twophase", intercept_prepare)

    if failure_stage == "prepare":
        assert {store for store, _ in prepare_calls} == set(STORE_ENGINES)
        with STORE_ENGINES["auth_db"].connect() as conn:
            leftovers = set(
                conn.execute(text("SELECT gid FROM pg_prepared_xacts")).scalars()
            )
            assert leftovers.isdisjoint(xid for _, xid in prepare_calls)

    with SessionLocal() as db:
        assert db.scalar(select(m.Users.id).where(m.Users.username == marker)) is None
        assert (
            db.scalar(select(m.GradeLevels.id).where(m.GradeLevels.code == marker))
            is None
        )
        assert (
            db.scalar(
                select(m.AuditLogs.id).where(m.AuditLogs.target_record_id == level_id)
            )
            is None
        )
