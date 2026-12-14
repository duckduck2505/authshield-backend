from datetime import datetime, timezone

from sqlalchemy.dialects import mysql
from sqlalchemy.schema import CreateIndex, CreateTable

from app.models import AiKnowledgeChunks, Base
from scripts.export_mysql import mysql_literal


def test_mysql_ddl_compiles_for_all_tables_and_indexes():
    dialect = mysql.dialect()
    tables = Base.metadata.sorted_tables

    assert len(tables) == 42
    for table in tables:
        assert "CREATE TABLE" in str(CreateTable(table).compile(dialect=dialect))
        for index in table.indexes:
            assert "CREATE " in str(CreateIndex(index).compile(dialect=dialect))

    vector_ddl = str(
        CreateTable(AiKnowledgeChunks.__table__).compile(dialect=dialect)
    )
    assert "embedding_vector TEXT" in vector_ddl


def test_mysql_literal_escapes_text_bytes_and_timezone():
    assert mysql_literal("a'\\b\n") == "'a\\'\\\\b\\n'"
    assert mysql_literal(b"\x00\xff") == "X'00ff'"
    assert mysql_literal(
        datetime(2026, 1, 1, 7, tzinfo=timezone.utc)
    ) == "'2026-01-01 07:00:00'"
