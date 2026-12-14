"""Install and start the local AuthShield demo from its extracted folder."""

import argparse
import hashlib
import json
import msvcrt
import os
import re
import shutil
import signal
import socket
import subprocess
import sys
import time
import webbrowser
from contextlib import contextmanager
from pathlib import Path
from secrets import token_hex, token_urlsafe
from urllib.request import ProxyHandler, build_opener


ROOT = Path(__file__).resolve().parents[1]
FRONTEND = ROOT / "frontend"
STATE = ROOT / ".launcher"
VENV = ROOT / ".venv" / "Scripts" / "python.exe"
LOGIN_FILE = STATE / "thong-tin-demo.txt"
STORE_NAMES = {"auth_db", "school_db", "worm_audit_db"}
LOCAL_HTTP = build_opener(ProxyHandler({}))


class LaunchError(Exception):
    pass


def probe(command, *, timeout=12, env=None):
    try:
        result = subprocess.run(
            command,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=timeout,
            env=env,
        )
    except (OSError, subprocess.TimeoutExpired):
        return ""
    return result.stdout.strip() if result.returncode == 0 else ""


def prerequisites():
    issues = []
    node = shutil.which("node.exe")
    npm = shutil.which("npm.cmd")
    docker = shutil.which("docker.exe")
    if sys.version_info[:2] not in ((3, 12), (3, 13)) or sys.maxsize <= 2**32:
        issues.append(
            "Cần Python 3.12 hoặc 3.13 bản 64-bit: https://www.python.org/downloads/windows/"
        )
    if not node:
        issues.append("Thiếu Node.js. Cài Node.js 24 LTS: https://nodejs.org/")
    else:
        version = re.fullmatch(r"v(\d+)\.\d+\.\d+.*", probe([node, "--version"]))
        if not version or (int(version[1]) not in (18, 20) and int(version[1]) < 22):
            issues.append(
                "Node.js không tương thích. Hãy cài Node.js 24 LTS: https://nodejs.org/"
            )
    if not npm or not probe(["cmd.exe", "/d", "/c", "npm.cmd", "--version"]):
        issues.append(
            "Thiếu npm hoặc npm không chạy. Cài lại Node.js có kèm npm và mở lại file BAT."
        )
    if not docker:
        issues.append(
            "Thiếu Docker Desktop: https://www.docker.com/products/docker-desktop/"
        )
    else:
        if not probe([docker, "compose", "version", "--short"]):
            issues.append("Thiếu Docker Compose. Cài hoặc cập nhật Docker Desktop.")
        engine = probe([docker, "info", "--format", "{{.OSType}}"])
        if not engine:
            issues.append(
                "Docker Engine chưa sẵn sàng. Mở Docker Desktop, chờ khởi động xong rồi bấm lại."
            )
        elif engine != "linux":
            issues.append(
                "Docker đang dùng Windows containers. Hãy chuyển sang Linux containers."
            )
    if issues:
        raise LaunchError("\n".join(f"- {issue}" for issue in issues))
    print("[OK] Python, Node.js/npm và Docker Compose (Linux containers).", flush=True)
    return node


@contextmanager
def launcher_lock():
    STATE.mkdir(exist_ok=True)
    with (STATE / "launch.lock").open("a+b") as lock:
        lock.seek(0, os.SEEK_END)
        if lock.tell() == 0:
            lock.write(b"0")
            lock.flush()
        lock.seek(0)
        try:
            msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
        except OSError:
            raise LaunchError(
                "Bản này đang chạy trong một cửa sổ BAT khác. Hãy dùng địa chỉ hiện ở cửa sổ đó."
            ) from None
        try:
            yield
        finally:
            lock.seek(0)
            msvcrt.locking(lock.fileno(), msvcrt.LK_UNLCK, 1)


def run(command, step, *, cwd=ROOT, env=None, quiet=False):
    print(f"[>] {step}", flush=True)
    try:
        subprocess.run(
            command,
            cwd=cwd,
            env=env,
            check=True,
            stdout=subprocess.DEVNULL if quiet else None,
        )
    except (OSError, subprocess.CalledProcessError):
        raise LaunchError(
            f"Bước thất bại: {step}. Xem thông báo phía trên rồi thử lại."
        ) from None


def mark_dependencies(lock_path, marker, install, has_install):
    key = hashlib.sha256(lock_path.read_bytes()).hexdigest()
    if not (
        marker.exists()
        and marker.read_text(encoding="ascii").strip() == key
        and has_install()
    ):
        install()
        if not has_install():
            raise LaunchError(
                f"Thư viện cài chưa đủ. Kiểm tra {lock_path.name} và chạy lại BAT."
            )
        marker.write_text(key, encoding="ascii")


def install_dependencies(env):
    if not VENV.exists():
        run(
            [sys.executable, "-m", "venv", str(VENV.parents[1])],
            "Tạo môi trường Python riêng",
            env=env,
        )
    version = probe(
        [str(VENV), "-c", "import sys; print('.'.join(map(str,sys.version_info[:2])))"],
        env=env,
    )
    if version not in ("3.12", "3.13"):
        raise LaunchError(
            ".venv hiện tại không chạy được hoặc sai phiên bản. Dùng một thư mục giải nén mới."
        )
    requirements = ROOT / "requirements.lock.txt"
    mark_dependencies(
        requirements,
        STATE / "python-deps.sha256",
        lambda: run(
            [
                str(VENV),
                "-m",
                "pip",
                "install",
                "--disable-pip-version-check",
                "-r",
                str(requirements),
            ],
            "Cài thư viện Python (cần Internet lần đầu)",
            env=env,
        ),
        lambda: bool(
            probe(
                [
                    str(VENV),
                    "-c",
                    "import uvicorn, fastapi, psycopg, boto3, pgvector; print('OK')",
                ],
                env=env,
            )
        ),
    )
    mark_dependencies(
        FRONTEND / "package-lock.json",
        STATE / "node-deps.sha256",
        lambda: run(
            ["cmd.exe", "/d", "/c", "npm.cmd", "ci", "--include=dev", "--no-fund"],
            "Cài thư viện giao diện (cần Internet lần đầu)",
            cwd=FRONTEND,
            env=env,
        ),
        lambda: (
            (FRONTEND / "node_modules" / "vite" / "bin" / "vite.js").is_file()
            and (FRONTEND / "node_modules" / "react" / "package.json").is_file()
        ),
    )


def python_json(code, *args, env):
    try:
        result = subprocess.run(
            [str(VENV), "-c", code, *args],
            cwd=ROOT,
            env=env,
            capture_output=True,
            text=True,
            encoding="utf-8",
            timeout=30,
            check=True,
        )
        return json.loads(result.stdout)
    except (OSError, ValueError, subprocess.SubprocessError):
        raise LaunchError(
            "Không đọc được cấu hình hoặc dữ liệu PostgreSQL của thư mục này."
        ) from None


def free_port(start, *, exclude=()):
    for port in range(start, start + 40):
        if port in exclude:
            continue
        with socket.socket() as candidate:
            candidate.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
            try:
                candidate.bind(("127.0.0.1", port))
                return port
            except OSError:
                continue
    raise LaunchError(f"Không tìm được cổng trống trong khoảng {start}–{start + 39}.")


def local_database(env):
    if not (ROOT / ".env").exists():
        run([str(VENV), "-m", "scripts.init_env"], "Tạo cấu hình cục bộ", env=env)
    settings = python_json(
        "import json; from dotenv import dotenv_values; d=dotenv_values('.env'); "
        "print(json.dumps({'env':d.get('ENVIRONMENT','development'),"
        "'port':d.get('AUTHSHIELD_DB_PORT'),'project':d.get('COMPOSE_PROJECT_NAME'),"
        "'configured':any(d.get(x) for x in ('AUTH_DATABASE_URL','SCHOOL_DATABASE_URL','AUDIT_DATABASE_URL'))}))",
        env=env,
    )
    if settings["env"] != "development":
        raise LaunchError(
            "File BAT chỉ chạy bộ demo cục bộ. Cấu hình hiện tại không phải development."
        )
    if settings["port"] is not None and str(settings["port"]).strip():
        try:
            db_port = int(settings["port"])
        except ValueError:
            raise LaunchError(
                "AUTHSHIELD_DB_PORT trong .env phải là số cổng hợp lệ."
            ) from None
        if not 1 <= db_port <= 65535:
            raise LaunchError("AUTHSHIELD_DB_PORT trong .env phải từ 1 đến 65535.")
    elif settings["configured"]:
        db_port = 55432
    else:
        db_port = free_port(55432)
    project = settings["project"] or (
        "authshield-db" if settings["configured"] else f"authshield-demo-{token_hex(5)}"
    )
    if not re.fullmatch(r"[a-z0-9][a-z0-9_-]*", project):
        raise LaunchError("COMPOSE_PROJECT_NAME trong .env không hợp lệ.")
    python_json(
        "import json,sys; from pathlib import Path; from scripts.runtime_env import fill_empty_values; "
        "fill_empty_values(Path('.env'), {'AUTHSHIELD_DB_PORT':sys.argv[1], 'COMPOSE_PROJECT_NAME':sys.argv[2]}); print(json.dumps(True))",
        str(db_port),
        project,
        env=env,
    )
    env.update(AUTHSHIELD_DB_PORT=str(db_port), COMPOSE_PROJECT_NAME=project)
    run(
        [str(VENV), "-m", "scripts.setup_db"],
        f"Khởi động 3 kho PostgreSQL ở cổng {db_port}",
        env=env,
    )
    return project, db_port


def seed_if_empty(env):
    has_users = python_json(
        "import json; from sqlalchemy import select; from app.db import SessionLocal; from app.models import Users; "
        "db=SessionLocal(); print(json.dumps(bool(db.scalar(select(Users.id).limit(1))))); db.close()",
        env=env,
    )
    if not has_users:
        password = token_urlsafe(21)
        run(
            [str(VENV), "-m", "scripts.manage", "seed-showcase"],
            "Tạo các tài khoản và dữ liệu mẫu lần đầu",
            env=dict(env, AUTHSHIELD_BOOTSTRAP_PASSWORD=password),
        )
        LOGIN_FILE.write_text(
            "Tài khoản demo: demo-student, demo-teacher, demo-board, demo-admin, demo-student2\n"
            f"Mật khẩu demo: {password}\n"
            "Tài khoản nhân sự cần thiết lập TOTP ở lần đăng nhập đầu. Xem README hoặc PDF.\n",
            encoding="utf-8",
        )
    if LOGIN_FILE.exists():
        print(LOGIN_FILE.read_text(encoding="utf-8").rstrip(), flush=True)
        print(
            f"Đã lưu thông tin đăng nhập tại {LOGIN_FILE.relative_to(ROOT)}", flush=True
        )
    else:
        print(
            "DB đã có tài khoản. Hãy dùng thông tin đăng nhập đã được cấp.", flush=True
        )


def start_child(command, cwd, env, log_path):
    with log_path.open("wb") as log:
        return subprocess.Popen(
            command,
            cwd=cwd,
            env=env,
            stdout=log,
            stderr=subprocess.STDOUT,
            creationflags=subprocess.CREATE_NEW_PROCESS_GROUP,
        )


def wait_for_http(process, url, log, *, health=False, timeout=60):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if process.poll() is not None:
            raise LaunchError(f"Dịch vụ đã dừng khi khởi động. Xem {log}.")
        try:
            with LOCAL_HTTP.open(url, timeout=2) as response:
                if health:
                    result = json.load(response)
                    if (
                        isinstance(result, dict)
                        and result.get("status") == "ok"
                        and set(result.get("databases", [])) == STORE_NAMES
                    ):
                        return
                elif response.status == 200:
                    return
        except (OSError, ValueError):
            pass
        time.sleep(0.35)
    raise LaunchError(f"Quá thời gian chờ {url}. Xem {log}.")


def stop_child(process):
    if process.poll() is None:
        try:
            process.send_signal(signal.CTRL_BREAK_EVENT)
            process.wait(timeout=4)
        except (OSError, subprocess.TimeoutExpired):
            if process.poll() is None:
                process.terminate()
                process.wait(timeout=5)


def launch(node, *, open_browser):
    # The folder's .env owns demo configuration. Do not inherit other projects' credentials.
    isolated = {
        "COMPOSE_PROJECT_NAME",
        "AUTHSHIELD_DB_PORT",
        "STORAGE_PATH",
        "ENVIRONMENT",
        "AUTH_DATABASE_URL",
        "SCHOOL_DATABASE_URL",
        "AUDIT_DATABASE_URL",
        "DATABASE_URL",
        "POSTGRES_PASSWORD",
        "POSTGRES_APP_PASSWORD",
        "POSTGRES_AUDIT_PASSWORD",
        "JWT_SECRET",
        "ENCRYPTION_KEY",
        "AUDIT_KEY",
        "PASSWORD_PEPPER",
        "AUTHSHIELD_BOOTSTRAP_PASSWORD",
        "PYTHONPATH",
        "PYTHONHOME",
        "AUTHSHIELD_API_TARGET",
        "S3_ENDPOINT",
        "S3_ACCESS_KEY",
        "S3_SECRET_KEY",
        "S3_BUCKET",
        "AI_PROVIDER",
        "AI_API_KEY",
        "AI_BASE_URL",
        "AI_ALLOW_CLOUD",
    }
    env = {
        key: value for key, value in os.environ.items() if key.upper() not in isolated
    }
    with launcher_lock():
        state_file = STATE / "run.json"
        state_file.unlink(missing_ok=True)
        install_dependencies(env)
        project, db_port = local_database(env)
        seed_if_empty(env)
        backend_port = free_port(8000, exclude=(db_port,))
        frontend_port = free_port(8080, exclude=(db_port, backend_port))
        backend = f"http://127.0.0.1:{backend_port}"
        frontend = f"http://127.0.0.1:{frontend_port}"
        processes = []
        try:
            api_log = STATE / "backend.log"
            api = start_child(
                [
                    str(VENV),
                    "-m",
                    "uvicorn",
                    "app.main:app",
                    "--host",
                    "127.0.0.1",
                    "--port",
                    str(backend_port),
                ],
                ROOT,
                env,
                api_log,
            )
            processes.append(api)
            wait_for_http(api, backend + "/api/health", api_log, health=True)
            web_log = STATE / "frontend.log"
            web = start_child(
                [
                    node,
                    "node_modules/vite/bin/vite.js",
                    "--host",
                    "127.0.0.1",
                    "--port",
                    str(frontend_port),
                    "--strictPort",
                ],
                FRONTEND,
                dict(env, AUTHSHIELD_API_TARGET=backend),
                web_log,
            )
            processes.append(web)
            wait_for_http(web, frontend + "/api/health", web_log, health=True)
            wait_for_http(web, frontend + "/", web_log)
            state_file.write_text(
                json.dumps(
                    {
                        "frontend": frontend,
                        "backend": backend,
                        "db_port": db_port,
                        "project": project,
                    }
                ),
                encoding="utf-8",
            )
            print(f"\n[OK] Trang đăng nhập: {frontend}/", flush=True)
            print(
                "Giữ cửa sổ này mở. Nhấn Ctrl+C để dừng FE và BE. PostgreSQL giữ lại dữ liệu.",
                flush=True,
            )
            if open_browser:
                try:
                    if not webbrowser.open(frontend + "/"):
                        print(f"Hãy mở {frontend}/ bằng trình duyệt.", flush=True)
                except OSError:
                    print(f"Hãy mở {frontend}/ bằng trình duyệt.", flush=True)
            while all(process.poll() is None for process in processes):
                time.sleep(0.6)
            raise LaunchError(
                "Một dịch vụ đã dừng. Xem .launcher/backend.log hoặc .launcher/frontend.log."
            )
        finally:
            for process in reversed(processes):
                stop_child(process)
            state_file.unlink(missing_ok=True)


def interrupted(_number, _frame):
    raise KeyboardInterrupt


def main():
    parser = argparse.ArgumentParser(
        description="Khởi động demo AuthShield-LMS trên Windows"
    )
    parser.add_argument(
        "--check", action="store_true", help="chỉ kiểm tra phần mềm cần cài"
    )
    parser.add_argument(
        "--no-browser", action="store_true", help="khởi chạy mà không mở trình duyệt"
    )
    args = parser.parse_args()
    if hasattr(signal, "SIGBREAK"):
        signal.signal(signal.SIGBREAK, interrupted)
    try:
        node = prerequisites()
        if not args.check:
            launch(node, open_browser=not args.no_browser)
    except KeyboardInterrupt:
        print("\nĐã dừng phiên chạy demo.", flush=True)
    except (LaunchError, OSError) as error:
        print(
            f"\nKhông khởi động được AuthShield:\n{error}", file=sys.stderr, flush=True
        )
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
