import argparse
import getpass
import os
from contextlib import nullcontext
from datetime import timedelta
from pathlib import Path
from secrets import token_urlsafe

from sqlalchemy import select, text
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey

from app import models as m
from app.config import settings
from app.db import Base, MULTI_STORE, SessionLocal, engine, now
from app.security import audit, encrypt, hash_password

ROLE_NAMES = {
    "ADMIN": "Quản trị viên",
    "BOARD": "Ban lãnh đạo",
    "TEACHER": "Giáo viên",
    "STUDENT": "Học sinh",
}


def bootstrap_schema():
    if MULTI_STORE:
        from .setup_db import main as setup_db

        setup_db()
        return
    with engine.begin() as conn:
        if engine.dialect.name == "postgresql":
            conn.exec_driver_sql("CREATE EXTENSION IF NOT EXISTS vector")
        Base.metadata.create_all(conn)
        if engine.dialect.name == "mysql":
            conn.exec_driver_sql(
                "CREATE TABLE IF NOT EXISTS authshield_audit_chain_lock "
                "(id TINYINT PRIMARY KEY)"
            )
            conn.exec_driver_sql(
                "INSERT IGNORE INTO authshield_audit_chain_lock (id) VALUES (1)"
            )
            triggers = {
                row[0]
                for row in conn.exec_driver_sql(
                    "SELECT TRIGGER_NAME FROM information_schema.TRIGGERS "
                    "WHERE TRIGGER_SCHEMA = DATABASE()"
                )
            }
            if "authshield_audit_no_update" not in triggers:
                conn.exec_driver_sql(
                    "CREATE TRIGGER authshield_audit_no_update "
                    "BEFORE UPDATE ON audit_logs FOR EACH ROW "
                    "SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'audit_logs is append-only'"
                )
            if "authshield_audit_no_delete" not in triggers:
                conn.exec_driver_sql(
                    "CREATE TRIGGER authshield_audit_no_delete "
                    "BEFORE DELETE ON audit_logs FOR EACH ROW "
                    "SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'audit_logs is append-only'"
                )
        if engine.dialect.name == "postgresql":
            for file in ("audit-postgres.sql", "vector-postgres.sql"):
                statements = (
                    Path(__file__).resolve().parents[1] / "migrations" / file
                ).read_text(encoding="utf-8")
                conn.exec_driver_sql(statements)
        else:
            for operation in ("UPDATE", "DELETE"):
                conn.execute(
                    text(
                        f"CREATE TRIGGER IF NOT EXISTS audit_block_{operation.lower()} BEFORE {operation} ON audit_logs BEGIN SELECT RAISE(ABORT,'audit_logs is append-only'); END"
                    )
                )
    with SessionLocal.begin() as db:
        for scope, name in ROLE_NAMES.items():
            code = "ROLE_" + scope
            if not db.get(m.Roles, code):
                db.add(
                    m.Roles(
                        code=code,
                        name=name,
                        default_workspace=scope,
                        min_acr_level="S1" if scope == "STUDENT" else "S2",
                        description=name,
                    )
                )


def password():
    value = os.environ.get("AUTHSHIELD_BOOTSTRAP_PASSWORD") or getpass.getpass(
        "Password (12+ characters): "
    )
    if not 12 <= len(value) <= 128:
        raise SystemExit("Password must be 12 to 128 characters.")
    return value


def create_account(db, username, email, hashed_password, scopes, assigned_by=None):
    user = m.Users(username=username, email=email, password_hash=hashed_password)
    db.add(user)
    db.flush()
    for index, scope in enumerate(scopes):
        db.add(
            m.UserRoles(
                user_id=user.id,
                role_code="ROLE_" + scope,
                is_primary_role=index == 0,
                assigned_by=assigned_by or user.id,
                assigned_s3_sig="OFFLINE_BOOTSTRAP",
            )
        )
    audit(db, None, "BOOTSTRAP_ACCOUNT", "users", user.id, {"roles": scopes})
    return user


def create_admin(args):
    with SessionLocal.begin() as db:
        if db.scalar(
            select(m.UserRoles.id).where(m.UserRoles.role_code == "ROLE_ADMIN").limit(1)
        ):
            raise SystemExit(
                "Admin already exists. Grant another admin through the signed API."
            )
        create_account(
            db, args.username, args.email, hash_password(password()), ["ADMIN"]
        )
    print(f"Admin {args.username} created. Set up TOTP on first login.")


def seed_demo(*, showcase=False):
    if settings().environment != "development":
        raise SystemExit("Demo data is only available in development.")
    if showcase:
        from .demo_data import add_showcase, showcase_storage

        storage_context = showcase_storage()
    else:
        storage_context = nullcontext()
    with storage_context as objects, SessionLocal.begin() as db:
        if db.scalar(select(m.Users.id).limit(1)):
            raise SystemExit("Demo seed requires an empty database.")
        demo_password = os.environ.get(
            "AUTHSHIELD_BOOTSTRAP_PASSWORD"
        ) or token_urlsafe(21)
        if not 12 <= len(demo_password) <= 128:
            raise SystemExit("Demo password must be 12 to 128 characters.")
        users = {
            name: create_account(
                db,
                name,
                f"{name}@example.invalid",
                hash_password(demo_password),
                scopes,
            )
            for name, scopes in [
                ("demo-admin", ["ADMIN"]),
                ("demo-board", ["BOARD"]),
                ("demo-teacher", ["TEACHER", "BOARD"]),
                ("demo-student", ["STUDENT"]),
                ("demo-student2", ["STUDENT"]),
            ]
        }
        teacher = m.TeacherProfiles(
            user_id=users["demo-teacher"].id,
            teacher_code="T001",
            full_name="Giáo viên mẫu",
            department_name="Toán",
        )
        students = [
            m.StudentProfiles(
                user_id=users[name].id,
                student_code=f"HS00{index}",
                full_name=f"Học sinh mẫu {index}",
                date_of_birth=now().date().replace(year=now().year - 16),
                gender="OTHER",
                parent_full_name="Phụ huynh mẫu",
                parent_phone_enc=encrypt(""),
            )
            for index, name in enumerate(("demo-student", "demo-student2"), 1)
        ]
        today = now().date()
        year = m.AcademicYears(
            code=f"{today.year}-{today.year + 1}",
            name="Năm học mẫu",
            start_date=today - timedelta(days=30),
            end_date=today + timedelta(days=240),
            year_lock_deadline=now() + timedelta(days=240),
            created_by=users["demo-admin"].id,
        )
        level = m.GradeLevels(code="K10", name="Khối 10", level_order=10)
        subject = m.Subjects(moet_subject_code="TOAN", name="Toán học")
        db.add_all([teacher, *students, year, level, subject])
        db.flush()
        semester = m.Semesters(
            academic_year_id=year.id,
            semester_no=1,
            name="Học kỳ I",
            start_date=year.start_date,
            end_date=today + timedelta(days=100),
            grade_entry_deadline=now() + timedelta(days=100),
        )
        classroom = m.Classes(
            academic_year_id=year.id,
            grade_level_id=level.id,
            class_code="10A1",
            class_name="Lớp 10A1",
            homeroom_teacher_id=teacher.id,
        )
        other = m.Classes(
            academic_year_id=year.id,
            grade_level_id=level.id,
            class_code="10A2",
            class_name="Lớp 10A2",
            homeroom_teacher_id=teacher.id,
        )
        db.add_all([semester, classroom, other])
        db.flush()
        db.add_all(
            [
                m.ClassEnrollments(
                    class_id=room.id,
                    student_id=student.id,
                    academic_year_id=year.id,
                    roll_number=1,
                )
                for room, student in zip((classroom, other), students)
            ]
        )
        db.add(
            m.GradingPolicies(
                academic_year_id=year.id,
                grade_level_id=level.id,
                updated_by=users["demo-admin"].id,
            )
        )
        schedule = m.TeachingAssignments(
            academic_year_id=year.id,
            semester_id=semester.id,
            class_id=classroom.id,
            subject_id=subject.id,
            teacher_id=teacher.id,
            day_of_week=2,
            period_slot=1,
            approval_status="APPROVED",
            approved_by=users["demo-board"].id,
            approved_at=now(),
        )
        db.add(schedule)
        db.flush()
        sheet = m.ExamGradeSheets(
            semester_id=semester.id,
            class_id=classroom.id,
            subject_id=subject.id,
            assigned_teacher_id=teacher.id,
        )
        db.add_all(
            [
                sheet,
                m.Assignments(
                    teaching_assignment_id=schedule.id,
                    class_id=classroom.id,
                    subject_id=subject.id,
                    teacher_id=teacher.id,
                    title="Bài tập mẫu",
                    instructions="Nộp lời giải dưới dạng tệp PDF.",
                    deadline=now() + timedelta(days=2),
                    late_close_at=now() + timedelta(days=4),
                ),
            ]
        )
        if showcase:
            db.flush()
            add_showcase(
                db,
                objects,
                users=users,
                teacher=teacher,
                students=students,
                year=year,
                semester=semester,
                classroom=classroom,
                other=other,
                subject=subject,
                slot=schedule,
                draft_sheet=sheet,
            )
    print("Demo accounts: " + ", ".join(users))
    if "AUTHSHIELD_BOOTSTRAP_PASSWORD" not in os.environ:
        print("Demo password (shown once): " + demo_password)


def enroll_key(username, pem):
    contents = Path(pem).read_bytes()
    if not isinstance(serialization.load_pem_public_key(contents), Ed25519PublicKey):
        raise SystemExit("Provide an Ed25519 public key PEM.")
    with SessionLocal.begin() as db:
        user = db.scalar(select(m.Users).where(m.Users.username == username))
        if not user:
            raise SystemExit("Unknown user.")
        user.fido2_public_key = contents.decode("ascii")
        for session in db.scalars(
            select(m.AuthSessions).where(m.AuthSessions.user_id == user.id)
        ):
            session.is_revoked = True
        for challenge in db.scalars(
            select(m.StepUpChallenges).where(
                m.StepUpChallenges.user_id == user.id,
                m.StepUpChallenges.status.in_(["PENDING", "VERIFIED"]),
            )
        ):
            challenge.status = "EXPIRED"
        audit(db, None, "SIGNING_KEY_ENROLLED", "users", user.id)
    print("Signing key enrolled. Sign in again.")


def main():
    parser = argparse.ArgumentParser(
        description="AuthShield database and offline account administration"
    )
    commands = parser.add_subparsers(dest="command", required=True)
    for name in ("init-db", "seed-demo", "seed-showcase"):
        commands.add_parser(name)
    admin = commands.add_parser("create-admin")
    admin.add_argument("username")
    admin.add_argument("email")
    enroll = commands.add_parser("enroll-signing-key")
    enroll.add_argument("username")
    enroll.add_argument("public_pem")
    args = parser.parse_args()
    if args.command == "init-db":
        bootstrap_schema()
    elif args.command == "create-admin":
        create_admin(args)
    elif args.command == "seed-demo":
        seed_demo()
    elif args.command == "seed-showcase":
        seed_demo(showcase=True)
    else:
        enroll_key(args.username, args.public_pem)


if __name__ == "__main__":
    main()
