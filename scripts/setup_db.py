"""Start, provision and configure the dedicated local PostgreSQL instance."""

import subprocess
from pathlib import Path

from dotenv import dotenv_values

from .init_env import main as init_env
from .provision_cluster import local_port, main as provision_cluster
from .runtime_env import configure_runtime, ensure_db_secrets


def main():
    env_file = Path(".env").resolve()
    if not env_file.exists():
        init_env()
    ensure_db_secrets(env_file)
    # Refuse mismatched preconfigured DSNs before starting a different database stack.
    try:
        port = local_port(env_file)
        configure_runtime(env_file, verify_only=True)
    except ValueError as error:
        raise SystemExit(str(error)) from None
    compose = Path(__file__).resolve().parents[1] / "compose.yaml"
    try:
        subprocess.run(
            [
                "docker",
                "compose",
                "--env-file",
                str(env_file),
                "-f",
                str(compose),
                "up",
                "-d",
                "--wait",
                "postgres",
            ],
            check=True,
        )
    except (FileNotFoundError, subprocess.CalledProcessError):
        raise SystemExit(
            f"Could not start PostgreSQL. Check Docker Desktop and port {port}."
        ) from None
    provision_cluster()
    configure_runtime(env_file)
    if not all(
        dotenv_values(env_file).get(key)
        for key in ("AUTH_DATABASE_URL", "SCHOOL_DATABASE_URL", "AUDIT_DATABASE_URL")
    ):
        raise SystemExit("Three-store application configuration is incomplete.")
    print(f"PostgreSQL ready at 127.0.0.1:{port}. Runtime URLs saved in .env.")


if __name__ == "__main__":
    main()
