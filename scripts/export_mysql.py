"""Export the AuthShield PostgreSQL stores as one MySQL/MariaDB SQL file."""

import argparse
import json
from datetime import date, datetime, timezone
from decimal import Decimal
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.dialects import mysql
from sqlalchemy.schema import CreateIndex, CreateTable

from app.db import MULTI_STORE, STORE_ENGINES
from app.db_layout import table_store
from app.models import Base


ROOT = Path(__file__).resolve().parents[1]


def quote(value):
    escapes = {
        "\\": "\\\\",
        "\0": "\\0",
        "\b": "\\b",
        "\n": "\\n",
        "\r": "\\r",
        "\t": "\\t",
        "\x1a": "\\Z",
        "'": "\\'",
    }
    return "'" + "".join(escapes.get(char, char) for char in value) + "'"


def mysql_literal(value):
    if value is None:
        return "NULL"
    if isinstance(value, bool):
        return "1" if value else "0"
    if isinstance(value, int):
        return str(value)
    if isinstance(value, Decimal):
        return str(value)
    if isinstance(value, float):
        return repr(value)
    if isinstance(value, datetime):
        if value.tzinfo is not None:
            value = value.astimezone(timezone.utc).replace(tzinfo=None)
        return quote(value.isoformat(sep=" "))
    if isinstance(value, date):
        return quote(value.isoformat())
    if isinstance(value, (bytes, bytearray, memoryview)):
        return "X'" + bytes(value).hex() + "'"
    if isinstance(value, (dict, list)):
        return quote(json.dumps(value, ensure_ascii=False, separators=(",", ":")))
    if isinstance(value, str):
        return quote(value)
    raise TypeError(f"Unsupported database value type: {type(value).__name__}")


def export_mysql(output):
    if not MULTI_STORE:
        raise RuntimeError(
            "The export source must be configured with all three PostgreSQL stores."
        )

    dialect = mysql.dialect()
    preparer = dialect.identifier_preparer
    lines = [
        "-- AuthShield consolidated MySQL/MariaDB dump; contains current database rows.",
        "-- Import into a MySQL 8+ or compatible MariaDB database using phpMyAdmin.",
        "CREATE DATABASE IF NOT EXISTS `authshield` "
        "CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;",
        "USE `authshield`;",
        "SET FOREIGN_KEY_CHECKS=0;",
    ]

    lock_table = (
        "CREATE TABLE `authshield_audit_chain_lock` "
        "(`id` TINYINT PRIMARY KEY) ENGINE=InnoDB "
        "DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;"
    )
    lines.extend(
        [
            lock_table,
            "INSERT INTO `authshield_audit_chain_lock` (`id`) VALUES (1);",
        ]
    )

    tables = Base.metadata.sorted_tables
    for table in tables:
        ddl = str(CreateTable(table).compile(dialect=dialect)).strip()
        ddl = ddl.rstrip(";")
        lines.append(
            ddl
            + " ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 "
            "COLLATE=utf8mb4_unicode_ci;"
        )
    for table in tables:
        for index in sorted(table.indexes, key=lambda item: item.name or ""):
            lines.append(str(CreateIndex(index).compile(dialect=dialect)).strip() + ";")

    lines.append("START TRANSACTION;")
    for table in tables:
        store_engine = STORE_ENGINES[table_store(table.name)]
        primary_key = list(table.primary_key.columns)
        query = select(table)
        if primary_key:
            query = query.order_by(*primary_key)
        with store_engine.connect() as connection:
            for row in connection.execute(query).mappings():
                columns = ", ".join(
                    preparer.quote(column.name) for column in table.columns
                )
                values = ", ".join(mysql_literal(row[column.name]) for column in table.columns)
                lines.append(
                    f"INSERT INTO {preparer.quote(table.name)} ({columns}) "
                    f"VALUES ({values});"
                )
    lines.extend(
        [
            "COMMIT;",
            "SET FOREIGN_KEY_CHECKS=1;",
            "CREATE TRIGGER authshield_audit_no_update "
            "BEFORE UPDATE ON audit_logs FOR EACH ROW "
            "SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'audit_logs is append-only';",
            "CREATE TRIGGER authshield_audit_no_delete "
            "BEFORE DELETE ON audit_logs FOR EACH ROW "
            "SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'audit_logs is append-only';",
        ]
    )
    output = Path(output)
    output.write_text("\n".join(lines) + "\n", encoding="utf-8")
    return output


def main():
    parser = argparse.ArgumentParser(
        description="Export the three configured PostgreSQL stores to one MySQL SQL file."
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=ROOT / "authshield-mysql.sql",
        help="Output file path (default: authshield-mysql.sql in the project root)",
    )
    args = parser.parse_args()
    try:
        output = export_mysql(args.output)
    except (OSError, RuntimeError, TypeError) as error:
        raise SystemExit(f"MySQL export failed: {error}") from None
    print(f"Created {output}")


if __name__ == "__main__":
    main()
