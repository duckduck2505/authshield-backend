from datetime import datetime, timezone
from sqlalchemy import create_engine, event, inspect, text
from sqlalchemy.exc import UnboundExecutionError
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker
from sqlalchemy.sql import visitors
from sqlalchemy.sql.schema import Table
from .config import settings


def now():
    return datetime.now(timezone.utc)


def aware(value):
    return (
        value.replace(tzinfo=timezone.utc) if value and value.tzinfo is None else value
    )


class Base(DeclarativeBase):
    pass


store_urls = settings().store_urls()
MULTI_STORE = all(store_urls.values())
STORE_ENGINES = (
    {
        name: create_engine(
            dsn,
            pool_pre_ping=True,
            hide_parameters=True,
            native_inet_types=False,
            connect_args={"connect_timeout": 5},
        )
        for name, dsn in store_urls.items()
    }
    if MULTI_STORE
    else {}
)
engine = (
    STORE_ENGINES["school_db"]
    if MULTI_STORE
    else create_engine(
        settings().database_url,
        connect_args=(
            {"check_same_thread": False}
            if settings().database_url.startswith("sqlite")
            else {"connect_timeout": 5}
            if settings().database_url.startswith("mysql+pymysql")
            else {}
        ),
        pool_pre_ping=True,
    )
)
if engine.dialect.name == "sqlite":

    @event.listens_for(engine, "connect")
    def sqlite_setup(connection, _):
        connection.execute("PRAGMA foreign_keys=ON")
        connection.execute("PRAGMA busy_timeout=10000")


class StoreSession(Session):
    """Route statements to their store and reject accidental cross-database joins."""

    def get_bind(self, mapper=None, *, clause=None, bind=None, **kwargs):
        if not MULTI_STORE or bind is not None:
            return super().get_bind(mapper=mapper, clause=clause, bind=bind, **kwargs)
        from .db_layout import table_store

        tables = set()
        if mapper is not None:
            tables.add(inspect(mapper).local_table.name)
        if clause is not None:
            tables.update(
                node.name
                for node in visitors.iterate(clause)
                if isinstance(node, Table)
            )
        if not tables:
            raise UnboundExecutionError(
                "Raw SQL requires an explicit AuthShield database bind"
            )
        stores = {table_store(name) for name in tables}
        if len(stores) != 1:
            raise UnboundExecutionError(
                "Cross-database SQL is not supported; query each store separately"
            )
        return STORE_ENGINES[stores.pop()]


SessionLocal = sessionmaker(
    bind=None if MULTI_STORE else engine,
    class_=StoreSession,
    expire_on_commit=False,
    twophase=MULTI_STORE,
)


def get_db():
    with SessionLocal() as db:
        try:
            if engine.dialect.name == "sqlite":
                # Development SQLite has no SELECT FOR UPDATE. Serialize writes and their guards.
                db.execute(text("BEGIN IMMEDIATE"))
            yield db
            db.commit()
        except Exception:
            db.rollback()
            raise
