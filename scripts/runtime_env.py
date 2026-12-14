"""Preserve existing local settings and fill only missing runtime variables."""

import os
import re
from pathlib import Path
from secrets import token_urlsafe
from tempfile import NamedTemporaryFile

from dotenv import dotenv_values

from .provision_cluster import PASSWORD_FIELDS, runtime_urls


def fill_empty_values(env_file: Path, updates: dict[str, str]):
    current = dotenv_values(env_file)
    updates = {key: value for key, value in updates.items() if not current.get(key)}
    if not updates:
        return
    lines = env_file.read_text(encoding="utf-8").splitlines()
    for index, line in enumerate(lines):
        match = re.match(r"\s*(?:export\s+)?([A-Z_]+)\s*=", line)
        if match and match[1] in updates:
            key = match[1]
            lines[index] = f"{key}={updates.pop(key)}"
    lines.extend(f"{key}={value}" for key, value in updates.items())
    with NamedTemporaryFile(
        mode="w",
        dir=env_file.parent,
        delete=False,
        encoding="utf-8",
        prefix=".env.authshield-",
    ) as temp:
        temp_path = Path(temp.name)
        temp.write("\n".join(lines) + "\n")
        temp.flush()
        os.fsync(temp.fileno())
    try:
        os.replace(temp_path, env_file)
    finally:
        temp_path.unlink(missing_ok=True)


def ensure_db_secrets(env_file: Path):
    fill_empty_values(
        env_file, {key: token_urlsafe(48) for key in PASSWORD_FIELDS.values()}
    )


def configure_runtime(env_file: Path, *, verify_only=False):
    expected = runtime_urls(env_file)
    current = dotenv_values(env_file)
    for key, value in expected.items():
        for existing in (current.get(key), os.environ.get(key)):
            if existing and existing != value:
                raise SystemExit(
                    f"{key} already targets a different configuration. Kept unchanged."
                )
    if not verify_only:
        fill_empty_values(env_file, expected)
