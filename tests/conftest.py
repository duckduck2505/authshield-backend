from base64 import urlsafe_b64encode
import atexit
import os
from pathlib import Path
from secrets import token_urlsafe, token_bytes
from tempfile import TemporaryDirectory

test_dir = TemporaryDirectory(prefix="authshield-tests-", ignore_cleanup_errors=True)
atexit.register(test_dir.cleanup)
os.environ.update(
    {
        "DATABASE_URL": os.environ.get("AUTHSHIELD_TEST_DATABASE_URL")
        or "sqlite:///" + (Path(test_dir.name) / "test.db").as_posix(),
        "STORAGE_PATH": str(Path(test_dir.name) / "storage"),
        "ENVIRONMENT": "development",
        "JWT_SECRET": token_urlsafe(48),
        "AUDIT_KEY": token_urlsafe(48),
        "PASSWORD_PEPPER": token_urlsafe(48),
        "ENCRYPTION_KEY": urlsafe_b64encode(token_bytes(32)).decode(),
        "AI_PROVIDER": "disabled",
        "S3_ENDPOINT": "",
        "AUTHSHIELD_BOOTSTRAP_PASSWORD": token_urlsafe(24),
    }
)
if os.environ.get("AUTHSHIELD_TEST_SPLIT") != "1":
    # A normal pytest run must stay isolated even when .env points at real stores.
    for field in ("AUTH_DATABASE_URL", "SCHOOL_DATABASE_URL", "AUDIT_DATABASE_URL"):
        os.environ[field] = ""
