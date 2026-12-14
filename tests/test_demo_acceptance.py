"""Acceptance cases for timing boundaries and integrity with synthetic records."""

import os
from datetime import timedelta
from decimal import Decimal

import pyotp
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import URL, create_engine, event, select
from sqlalchemy.orm import sessionmaker

from app import auth, db, grading, school, school_files
from app import models as m
from app.config import settings
from app.main import app
from app.security import audit
from scripts import manage

pytestmark = pytest.mark.skipif(
    db.MULTI_STORE, reason="Demo acceptance writes only to an isolated SQLite database"
)


@pytest.fixture(scope="module")
def demo(tmp_path_factory):
    sandbox = tmp_path_factory.mktemp("demo-acceptance")
    engine = create_engine(
        URL.create("sqlite", database=(sandbox / "test.db").as_posix()),
        connect_args={"check_same_thread": False},
    )

    @event.listens_for(engine, "connect")
    def enable_foreign_keys(connection, _):
        connection.execute("PRAGMA foreign_keys=ON")

    sessions = sessionmaker(engine, expire_on_commit=False)
    try:
        with pytest.MonkeyPatch.context() as patch:
            for module in (db, manage):
                patch.setattr(module, "engine", engine)
                patch.setattr(module, "SessionLocal", sessions)
            patch.setattr(settings(), "storage_path", str(sandbox / "storage"))
            manage.bootstrap_schema()
            manage.seed_demo()
            with TestClient(app) as client:
                yield client, sessions
    finally:
        engine.dispose()


def login(client, username, password=None):
    return client.post(
        "/api/auth/login",
        json={
            "username": username,
            "password": password or os.environ["AUTHSHIELD_BOOTSTRAP_PASSWORD"],
        },
    )


def auth_headers(session, authorization_token=None):
    return {
        "Authorization": "Bearer " + (authorization_token or session["access_token"]),
        "X-Workspace-Context": session["active_scope"],
    }


def login_s2(client, username):
    response = login(client, username)
    assert response.status_code == 200, response.text
    session = response.json()
    for _ in range(2):
        response = client.post("/api/auth/mfa/enroll", headers=auth_headers(session))
        assert response.status_code == 200, response.text
        code = pyotp.TOTP(response.json()["secret"]).now()
        response = client.post(
            "/api/auth/mfa/confirm", headers=auth_headers(session), json={"code": code}
        )
        if response.status_code == 200:
            return auth_headers(session, response.json()["access_token"])
        # If the test crossed a TOTP time slice between requests, retry enrollment.
        assert response.status_code == 401, response.text
    pytest.fail("Could not confirm newly enrolled TOTP")


def upload_pdf(client, headers, content):
    response = client.post(
        "/api/v1/files",
        headers=headers,
        files={"file": ("synthetic.pdf", content, "application/pdf")},
    )
    assert response.status_code == 201, response.text
    return response.json()["id"]


def test_uc01_progressive_lockout_and_reset(demo, monkeypatch):
    client, sessions = demo
    username = "demo-student2"
    current = db.now()
    monkeypatch.setattr(auth, "now", lambda: current)

    for _ in range(5):
        response = login(client, username, "not-the-synthetic-test-password")
        assert response.status_code == 401, response.text
    assert login(client, username).status_code == 423

    with sessions() as session:
        account = session.scalar(select(m.Users).where(m.Users.username == username))
        assert account.failed_login_count == 5
        assert db.aware(account.locked_until) - current == timedelta(minutes=1)

    current += timedelta(minutes=1, seconds=1)
    assert login(client, username, "not-the-synthetic-test-password").status_code == 401
    assert login(client, username).status_code == 423
    with sessions() as session:
        account = session.scalar(select(m.Users).where(m.Users.username == username))
        assert db.aware(account.locked_until) - current == timedelta(minutes=2)

    current += timedelta(minutes=2, seconds=1)
    response = login(client, username)
    assert response.status_code == 200, response.text
    with sessions() as session:
        account = session.scalar(select(m.Users).where(m.Users.username == username))
        assert account.failed_login_count == 0
        assert account.locked_until is None


def test_uc_brd06_expired_appeal_does_not_change_grade(demo, monkeypatch):
    client, sessions = demo
    headers = login_s2(client, "demo-teacher")
    cutoff = db.now()
    monkeypatch.setattr(grading, "now", lambda: cutoff)
    with sessions.begin() as session:
        maker = session.scalar(
            select(m.Users).where(m.Users.username == "demo-teacher")
        )
        checker = session.scalar(
            select(m.Users).where(m.Users.username == "demo-board")
        )
        student = session.scalar(
            select(m.StudentProfiles).where(m.StudentProfiles.student_code == "HS001")
        )
        sheet = session.scalar(select(m.ExamGradeSheets))
        sheet.sheet_status = "UNLOCKED_FOR_EDIT"
        sheet.unlock_window_expires_at = cutoff
        grade = m.ExamGrades(
            grade_sheet_id=sheet.id,
            student_id=student.id,
            final_exam_score=Decimal("7.50"),
            semester_average=Decimal("7.50"),
            status="UNLOCKED_FOR_EDIT",
            unlock_expires_at=cutoff,
            last_modified_by=maker.id,
        )
        session.add(grade)
        session.flush()
        audit_id = audit(session, None, "TEST_FIXTURE", "exam_grades", grade.id)
        appeal = m.GradeAppeals(
            appeal_code="GA-FIXTURE-EXPIRY",
            exam_grade_id=grade.id,
            grade_sheet_id=sheet.id,
            student_id=student.id,
            score_component="FINAL_EXAM",
            old_score=Decimal("7.50"),
            proposed_new_score=Decimal("8.50"),
            reason="Dữ liệu kiểm thử hết hạn",
            evidence_file_uri="fixture://exam",
            maker_id=maker.id,
            maker_s3_sig="FIXTURE-MAKER",
            checker_id=checker.id,
            checker_s3_sig="FIXTURE-CHECKER",
            status="APPROVED",
            approved_at=cutoff - timedelta(hours=24),
            worm_audit_id=audit_id,
        )
        session.add(appeal)
        session.flush()
        grade_id, appeal_id = grade.id, appeal.id

    response = client.post(
        f"/api/v1/teacher/appeals/{appeal_id}/apply", headers=headers
    )
    assert response.status_code == 423, response.text
    with sessions() as session:
        assert session.get(m.ExamGrades, grade_id).final_exam_score == Decimal("7.50")
        action = session.scalar(
            select(m.AuditLogs.id).where(
                m.AuditLogs.action_type == "APPEAL_CORRECTION",
                m.AuditLogs.target_record_id == grade_id,
            )
        )
        assert action is None


def test_uc_stu07_submission_closes_after_late_window(demo, monkeypatch):
    client, sessions = demo
    response = login(client, "demo-student")
    assert response.status_code == 200, response.text
    headers = auth_headers(response.json())
    file_id = upload_pdf(client, headers, b"%PDF-1.7\nSynthetic assignment")

    with sessions() as session:
        assignment = session.scalar(select(m.Assignments))
        assignment_id = assignment.id
        after_close = db.aware(assignment.late_close_at) + timedelta(seconds=1)
    monkeypatch.setattr(school, "now", lambda: after_close)
    response = client.post(
        f"/api/v1/student/assignments/{assignment_id}/submit",
        headers=headers,
        json={"file_id": file_id},
    )
    assert response.status_code == 423, response.text
    with sessions() as session:
        assert (
            session.scalar(
                select(m.AssignmentSubmissions.id).where(
                    m.AssignmentSubmissions.assignment_id == assignment_id
                )
            )
            is None
        )


def test_attachment_sha256_rejects_same_size_corruption(demo):
    client, sessions = demo
    response = login(client, "demo-student")
    assert response.status_code == 200, response.text
    headers = auth_headers(response.json())
    content = b"%PDF-1.7\nOriginal sample"
    file_id = upload_pdf(client, headers, content)
    path = f"/api/v1/files/{file_id}"
    response = client.get(path, headers=headers)
    assert response.status_code == 200, response.text
    assert response.content == content

    with sessions() as session:
        record = session.get(m.StoredFile, file_id)
        school_files.local_path(record.object_key).write_bytes(content[:-1] + b"!")

    response = client.get(path, headers=headers)
    assert response.status_code == 503, response.text
    assert response.json()["detail"] == "File integrity verification failed"
