import base64
import os
from datetime import timedelta

import pyotp
import pytest
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat
from fastapi.testclient import TestClient
from sqlalchemy import select, text
from sqlalchemy.exc import DBAPIError

from app import models as m
from app.db import MULTI_STORE, SessionLocal, engine, now
from app.main import app
from app.security import canonical, digest
from scripts.manage import bootstrap_schema, seed_demo

pytestmark = pytest.mark.skipif(
    MULTI_STORE, reason="Sample-data workflows require an isolated single test database"
)


def ok(response, status=200):
    assert response.status_code == status, response.text
    return response.json() if response.content else None


@pytest.fixture(scope="module")
def client():
    bootstrap_schema()
    seed_demo()
    with TestClient(app) as client:
        yield client
    engine.dispose()


def login(client, name):
    return ok(
        client.post(
            "/api/auth/login",
            json={
                "username": name,
                "password": os.environ["AUTHSHIELD_BOOTSTRAP_PASSWORD"],
            },
        )
    )


def headers(session):
    return {
        "Authorization": "Bearer " + session["access_token"],
        "X-Workspace-Context": session["active_scope"],
    }


def staff_login(client, name):
    session = login(client, name)
    enrollment = ok(client.post("/api/auth/mfa/enroll", headers=headers(session)))
    code = pyotp.TOTP(enrollment["secret"]).now()
    old = session.copy()
    session.update(
        ok(
            client.post(
                "/api/auth/mfa/confirm", headers=headers(session), json={"code": code}
            )
        )
    )
    assert client.get("/api/auth/me", headers=headers(old)).status_code == 401
    assert (
        client.post(
            "/api/auth/step-up/s2", headers=headers(session), json={"code": code}
        ).status_code
        == 401
    )
    return session


def key_for(username):
    key = Ed25519PrivateKey.generate()
    with SessionLocal.begin() as db:
        user = db.scalar(select(m.Users).where(m.Users.username == username))
        user.fido2_public_key = (
            key.public_key()
            .public_bytes(Encoding.PEM, PublicFormat.SubjectPublicKeyInfo)
            .decode()
        )
    return key


def sign(client, session, key, action, payload):
    challenge = ok(
        client.post(
            "/api/auth/step-up/challenge",
            headers=headers(session),
            json={
                "action_context": action,
                "payload_digest_sha256": digest(canonical(payload)),
            },
        )
    )
    signature = base64.b64encode(key.sign(challenge["message"].encode())).decode()
    dto = {
        "challenge_id": challenge["challenge_id"],
        "nonce": challenge["nonce"],
        "signature": signature,
    }
    session.update(
        ok(client.post("/api/auth/step-up/s3", headers=headers(session), json=dto))
    )
    assert (
        client.post(
            "/api/auth/step-up/s3", headers=headers(session), json=dto
        ).status_code
        == 401
    )
    return challenge["challenge_id"]


def test_auth_grade_appeal_and_audit(client):
    teacher_key = key_for("demo-teacher")
    board_key = key_for("demo-board")
    admin_key = key_for("demo-admin")
    teacher = staff_login(client, "demo-teacher")
    board = staff_login(client, "demo-board")
    admin = staff_login(client, "demo-admin")

    previous = teacher.copy()
    teacher.update(
        ok(
            client.post(
                "/api/auth/switch-context",
                headers=headers(teacher),
                json={"target_workspace": "BOARD"},
            )
        )
    )
    assert client.get("/api/auth/me", headers=headers(previous)).status_code == 401
    teacher.update(
        ok(
            client.post(
                "/api/auth/switch-context",
                headers=headers(teacher),
                json={"target_workspace": "TEACHER"},
            )
        )
    )
    assert (
        client.post(
            "/api/auth/switch-context",
            headers=headers(teacher),
            json={"target_workspace": "ADMIN"},
        ).status_code
        == 403
    )
    assert (
        client.get(
            "/api/auth/me", headers=headers(teacher) | {"X-Workspace-Context": "ADMIN"}
        ).status_code
        == 403
    )

    sheet = ok(client.get("/api/v1/teacher/grade-sheets", headers=headers(teacher)))[
        "items"
    ][0]
    classic = {
        "student_code": "HS001",
        "class_id": "10A1",
        "tx1": 8,
        "tx2": None,
        "exempt_tx2": True,
        "midterm": 8,
        "final_exam": 8.1,
    }
    assert (
        ok(
            client.post(
                "/api/v1/grades/calculate", headers=headers(teacher), json=classic
            )
        )["average_score"]
        == 8.1
    )
    assert (
        client.put(
            "/api/v1/classes/10A1/grades", headers=headers(admin), json=classic
        ).status_code
        == 403
    )
    assert (
        ok(
            client.put(
                "/api/v1/classes/10A1/grades", headers=headers(teacher), json=classic
            )
        )["average_score"]
        == 8.1
    )
    paths = f"/api/v1/teacher/grade-sheets/{sheet['id']}"
    preview = ok(client.get(paths + "/signing-payload", headers=headers(teacher)))
    challenge = sign(
        client, teacher, teacher_key, preview["action_context"], preview["payload"]
    )
    assert (
        ok(
            client.post(
                paths + "/lock-s3",
                headers=headers(teacher),
                json={"challenge_id": challenge},
            )
        )["sheet_status"]
        == "LOCKED_S3"
    )
    assert (
        client.put(
            "/api/v1/classes/10A1/grades", headers=headers(teacher), json=classic
        ).status_code
        == 423
    )

    new_sheet = ok(
        client.get("/api/v1/grades/sheets/" + sheet["id"], headers=headers(teacher))
    )
    grade = new_sheet["grades"][0]
    evidence = ok(
        client.post(
            "/api/v1/files",
            headers=headers(teacher),
            files={
                "file": ("exam.pdf", b"%PDF-1.7\nsynthetic fixture", "application/pdf")
            },
        ),
        201,
    )
    request = {
        "exam_grade_id": grade["id"],
        "score_component": "FINAL_EXAM",
        "proposed_new_score": "9.0",
        "reason": "Điểm bổ sung từ bài làm đã đối chiếu",
        "evidence_file_id": evidence["id"],
    }
    challenge = sign(client, teacher, teacher_key, "APPEAL_CREATE_S3", request)
    appeal = ok(
        client.post(
            "/api/v1/grades/appeal/create",
            headers=headers(teacher),
            json=request | {"challenge_id": challenge},
        ),
        201,
    )
    approval = {"appeal_id": appeal["id"], "proposed_new_score": "9.00"}
    teacher.update(
        ok(
            client.post(
                "/api/auth/switch-context",
                headers=headers(teacher),
                json={"target_workspace": "BOARD"},
            )
        )
    )
    checker = sign(client, teacher, teacher_key, "APPEAL_APPROVE_S3", approval)
    approval_path = f"/api/v1/board/appeals/{appeal['id']}/approve"
    assert (
        client.post(
            approval_path, headers=headers(teacher), json={"challenge_id": checker}
        ).status_code
        == 403
    )
    checker = sign(client, board, board_key, "APPEAL_APPROVE_S3", approval)
    assert (
        ok(
            client.post(
                approval_path, headers=headers(board), json={"challenge_id": checker}
            )
        )["status"]
        == "APPROVED"
    )
    teacher.update(
        ok(
            client.post(
                "/api/auth/switch-context",
                headers=headers(teacher),
                json={"target_workspace": "TEACHER"},
            )
        )
    )
    correction = f"/api/v1/teacher/appeals/{appeal['id']}/apply"
    assert (
        float(ok(client.post(correction, headers=headers(teacher)))["final_exam_score"])
        == 9
    )
    assert client.post(correction, headers=headers(teacher)).status_code == 423
    sign(client, admin, admin_key, "AUDIT_READ", {})
    assert ok(client.get("/api/v1/admin/audit-logs/verify", headers=headers(admin)))[
        "valid"
    ]
    with pytest.raises(DBAPIError, match="append-only"), engine.begin() as conn:
        conn.execute(text("UPDATE audit_logs SET action_type = 'invalid' WHERE id = 1"))


def test_student_assignment_isolation_and_penalty(client):
    student = login(client, "demo-student")
    outsider = login(client, "demo-student2")
    with SessionLocal.begin() as db:
        assignment = db.scalar(select(m.Assignments))
        assignment.deadline = now() - timedelta(minutes=3)
        assignment.max_attempts = 1
        assignment_id = assignment.id
    path = f"/api/v1/student/assignments/{assignment_id}/submit"
    blob = b"%PDF-1.7\nsynthetic homework"
    file = ok(
        client.post(
            "/api/v1/files",
            headers=headers(student),
            files={"file": ("homework.pdf", blob, "application/pdf")},
        ),
        201,
    )
    assert client.get(
        f"/api/v1/files/{file['id']}", headers=headers(outsider)
    ).status_code in (403, 404)
    assert (
        client.post(
            path, headers=headers(outsider), json={"file_id": file["id"]}
        ).status_code
        == 403
    )
    submission = ok(
        client.post(path, headers=headers(student), json={"file_id": file["id"]})
    )
    assert submission["file_hash"] == digest(blob)
    assert submission["is_late"] and float(submission["penalty_percent"]) == 10
    assert client.post(
        path, headers=headers(student), json={"file_id": file["id"]}
    ).status_code in (400, 409)


def test_refresh_and_disabled_ai(client):
    student = login(client, "demo-student")
    assert (
        client.post(
            "/api/v1/ai/assist",
            headers=headers(student),
            json={"prompt": "Giải thích phân số"},
        ).status_code
        == 503
    )
    renewal = {"refresh_token": student["refresh_token"]}
    new_session = ok(client.post("/api/auth/refresh", json=renewal))
    assert client.post("/api/auth/refresh", json=renewal).status_code == 401
    assert client.get("/api/auth/me", headers=headers(student)).status_code == 401
    assert (
        client.post("/api/auth/logout", headers=headers(new_session)).status_code == 204
    )
    assert client.get("/api/auth/me", headers=headers(new_session)).status_code == 401
