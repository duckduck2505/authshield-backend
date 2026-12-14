import base64
import hashlib
import hmac
import json
import os
from dataclasses import dataclass
from datetime import timedelta
from uuid import uuid4
import jwt
from argon2 import PasswordHasher
from argon2.exceptions import VerificationError, InvalidHashError
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from fastapi import Depends, Header, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select, or_, text
from .config import settings
from .db import get_db, now, aware
from . import models as m

passwords = PasswordHasher()
bearer = HTTPBearer(auto_error=False)
LEVEL = {"S1": 1, "S2": 2, "S3": 3}


def digest(value):
    return hashlib.sha256(
        value.encode() if isinstance(value, str) else value
    ).hexdigest()


def canonical(value):
    return json.dumps(
        value, sort_keys=True, ensure_ascii=False, separators=(",", ":"), default=str
    )


def encrypt(value):
    nonce = os.urandom(12)
    return nonce + AESGCM(
        base64.urlsafe_b64decode(settings().encryption_key.get_secret_value())
    ).encrypt(nonce, value.encode(), b"authshield")


def decrypt(value):
    return (
        AESGCM(base64.urlsafe_b64decode(settings().encryption_key.get_secret_value()))
        .decrypt(value[:12], value[12:], b"authshield")
        .decode()
    )


def hash_password(value):
    return passwords.hash(value + settings().password_pepper.get_secret_value())


def verify_password(value, hashed):
    try:
        return passwords.verify(
            hashed, value + settings().password_pepper.get_secret_value()
        )
    except (VerificationError, InvalidHashError):
        return False


def active_roles(db, user_id):
    return list(
        db.scalars(
            select(m.UserRoles).where(
                m.UserRoles.user_id == user_id,
                m.UserRoles.is_active.is_(True),
                m.UserRoles.valid_from <= now(),
                or_(m.UserRoles.valid_until.is_(None), m.UserRoles.valid_until > now()),
            )
        )
    )


def access_token(session):
    return jwt.encode(
        {
            "sub": session.user_id,
            "sid": session.id,
            "jti": session.access_token_jti,
            "scope": session.active_scope,
            "acr": session.current_acr,
            "iss": "authshield",
            "aud": "authshield-api",
            "iat": now(),
            "exp": now() + timedelta(minutes=settings().access_minutes),
        },
        settings().jwt_secret.get_secret_value(),
        algorithm="HS256",
    )


def rotate(session):
    session.access_token_jti = str(uuid4())
    return access_token(session)


@dataclass
class Actor:
    user: m.Users
    session: m.AuthSessions

    @property
    def scope(self):
        return self.session.active_scope


def current(
    credentials: HTTPAuthorizationCredentials = Depends(bearer),
    context: str | None = Header(None, alias="X-Workspace-Context"),
    db=Depends(get_db, scope="function"),
):
    try:
        if not credentials:
            raise ValueError()
        token = jwt.decode(
            credentials.credentials,
            settings().jwt_secret.get_secret_value(),
            algorithms=["HS256"],
            audience="authshield-api",
            issuer="authshield",
            options={"require": ["sub", "sid", "jti", "exp", "iat", "scope", "acr"]},
        )
        session = db.get(m.AuthSessions, token["sid"])
        if (
            not session
            or session.is_revoked
            or aware(session.expires_at) <= now()
            or session.access_token_jti != token["jti"]
            or session.user_id != token["sub"]
            or session.active_scope != token["scope"]
            or session.current_acr != token["acr"]
        ):
            raise ValueError()
        user = db.get(m.Users, session.user_id)
        if not user or user.account_status != "ACTIVE":
            raise ValueError()
    except (jwt.PyJWTError, ValueError, KeyError):
        raise HTTPException(
            401, "Invalid or expired session", headers={"WWW-Authenticate": "Bearer"}
        )
    if context != session.active_scope:
        raise HTTPException(403, "X-Workspace-Context must match current session")
    roles = active_roles(db, user.id)
    if "ROLE_" + session.active_scope not in [r.role_code for r in roles]:
        raise HTTPException(403, "Role expired or revoked")
    teacher = db.scalar(
        select(m.TeacherProfiles).where(m.TeacherProfiles.user_id == user.id)
    )
    if (
        session.active_scope == "TEACHER"
        and teacher
        and teacher.teacher_type == "VISITING"
        and teacher.contract_end_date
        and teacher.contract_end_date < now().date()
    ):
        raise HTTPException(403, "Teaching contract expired")
    if db.get_bind(mapper=m.AiKnowledgeChunks).dialect.name == "postgresql":
        db.execute(
            text(
                "SELECT set_config('authshield.actor_id', :user_id, true), set_config('authshield.scope', :scope, true)"
            ),
            {"user_id": user.id, "scope": session.active_scope},
            bind_arguments={"mapper": m.AiKnowledgeChunks},
        )
    return Actor(user, session)


def require(*scopes, acr="S2"):
    def check(actor: Actor = Depends(current)):
        if actor.user.must_change_password:
            raise HTTPException(403, "PASSWORD_CHANGE_REQUIRED")
        actual = actor.session.current_acr
        if actual == "S3" and (
            not actor.session.step_up_s3_expires_at
            or aware(actor.session.step_up_s3_expires_at) <= now()
        ):
            actual = "S2"
        if actor.scope not in scopes:
            raise HTTPException(403, "Workspace forbidden")
        if LEVEL[actual] < LEVEL[acr]:
            raise HTTPException(403, f"STEP_UP_REQUIRED:{acr}")
        return actor

    return check


def audit(db, actor, action, table, record_id, after=None, use_case="SYSTEM"):
    # Transaction lock serializes all chain writers, even when the log is empty.
    dialect = db.get_bind(mapper=m.AuditLogs).dialect.name
    if dialect == "postgresql":
        from sqlalchemy import text

        db.execute(
            text("SELECT pg_advisory_xact_lock(7843301)"),
            bind_arguments={"mapper": m.AuditLogs},
        )
    elif dialect == "mysql":
        from sqlalchemy import text

        db.execute(
            text(
                "SELECT id FROM authshield_audit_chain_lock WHERE id = 1 FOR UPDATE"
            ),
            bind_arguments={"mapper": m.AuditLogs},
        )
    previous = db.scalar(select(m.AuditLogs).order_by(m.AuditLogs.id.desc()).limit(1))
    record = m.AuditLogs(
        actor_user_id=actor.user.id if actor else None,
        actor_role=actor.scope if actor else "SYSTEM",
        acr_level=actor.session.current_acr if actor else "S1",
        subsystem_code="PH1_AUTH" if table in ("users", "auth_sessions") else "SCHOOL",
        use_case_code=use_case,
        action_type=action,
        target_table=table,
        target_record_id=str(record_id),
        after_state_json=after,
        client_ip=actor.session.client_ip if actor else "127.0.0.1",
        prev_hmac_hash=previous.entry_hmac_hash if previous else "0" * 64,
        entry_hmac_hash="pending-" + str(uuid4()),
        created_at=now(),
    )
    record.id = previous.id + 1 if previous else 1
    record.entry_hmac_hash = audit_hash(record)
    db.add(record)
    db.flush()
    return record.id


def audit_hash(record):
    payload = {
        key: getattr(record, key)
        for key in (
            "id",
            "actor_user_id",
            "actor_role",
            "acr_level",
            "subsystem_code",
            "use_case_code",
            "action_type",
            "target_table",
            "target_record_id",
            "before_state_json",
            "after_state_json",
            "digital_signatures_json",
            "client_ip",
            "prev_hmac_hash",
        )
    }
    payload["created_at"] = (
        aware(record.created_at).astimezone(now().tzinfo).isoformat()
    )
    return hmac.new(
        settings().audit_key.get_secret_value().encode(),
        canonical(payload).encode(),
        hashlib.sha256,
    ).hexdigest()


def get_record(db, model, identity):
    record = db.get(model, identity)
    if not record:
        raise HTTPException(404, "Record not found")
    return record


def profile(db, actor, kind):
    model = m.StudentProfiles if kind == "STUDENT" else m.TeacherProfiles
    value = db.scalar(select(model).where(model.user_id == actor.user.id))
    if not value:
        raise HTTPException(403, "Profile missing")
    return value


def class_scope(db, actor, class_id, subject_id=None, homeroom=False):
    classroom = get_record(db, m.Classes, class_id)
    if actor.scope == "BOARD":
        return classroom
    if actor.scope == "STUDENT":
        student = profile(db, actor, "STUDENT")
        enrolled = db.scalar(
            select(m.ClassEnrollments.id).where(
                m.ClassEnrollments.class_id == class_id,
                m.ClassEnrollments.student_id == student.id,
                m.ClassEnrollments.status == "ACTIVE",
            )
        )
        if enrolled:
            return classroom
    if actor.scope == "TEACHER":
        teacher = profile(db, actor, "TEACHER")
        if homeroom and classroom.homeroom_teacher_id == teacher.id:
            return classroom
        if not homeroom:
            query = select(m.TeachingAssignments.id).where(
                m.TeachingAssignments.class_id == class_id,
                m.TeachingAssignments.teacher_id == teacher.id,
                m.TeachingAssignments.approval_status == "APPROVED",
            )
            if subject_id:
                query = query.where(m.TeachingAssignments.subject_id == subject_id)
            if db.scalar(query):
                return classroom
    raise HTTPException(403, "Class ownership denied")


def public(record, exclude=()):
    hidden = {
        "password_hash",
        "totp_secret_enc",
        "pending_totp_enc",
        "refresh_token_hash",
        "secret_key_enc",
        "parent_phone_enc",
        "fido2_public_key",
    } | set(exclude)
    return {
        c.name: getattr(record, c.name)
        for c in record.__table__.columns
        if c.name not in hidden
    }
